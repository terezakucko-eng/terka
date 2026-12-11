import { isStudent } from "@/lib/student";
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, ne, gt, or, sql } from "drizzle-orm";
import type { DB, Executor } from "@/db";
import {
  bookings,
  classSessions,
  classTypes,
  entitlements,
  orders,
  passCardUses,
  products,
  sessionBundles,
  users,
  vacations,
  type Booking,
  type ClassSession,
  type Entitlement,
  type Order,
} from "@/db/schema";
import { addDays, dateKey, formatDate, formatDateTime, formatTime, mondayOf, pragueLocalToDate, weekRange, pragueHour } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { credits as creditsLabel, formatPrice } from "@/lib/money";
import { getSettings, type Settings } from "@/lib/settings";
import { changeCredits, creditExpired, dropInCredit } from "./wallet";
import { periodLabel, shiftPeriod } from "./membership-fees";
import { passOn, surchargeOn } from "@/lib/price-list";
import { sessionNameSql } from "@/lib/session-name";
import { vacationLabel } from "@/lib/vacation";

/** Statuses that take up a spot in the class. */
export const OCCUPYING = [
  "pending_payment",
  "confirmed",
  "attended",
  "no_show",
] as const;

export type Method = NonNullable<Booking["method"]>;

export type BookingOption = {
  method: Method;
  entitlementId?: string;
  label: string;
  detail: string;
  /** Reason the option can't be used right now (shown greyed out). */
  disabled?: string;
  /** drop_in at the student price (the client confirms she studies unless verified) */
  student?: boolean;
  /** drop_in for all lessons of the session's bundle at once, one payment at the bundle price */
  bundle?: boolean;
};

export type SessionState =
  | "bookable"
  | "full"
  | "past"
  | "cancelled"
  | "not_open"
  | "closed";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/**
 * How far ahead a client may book: whole calendar weeks ("this week + N more",
 * opening on Monday 00:00) or a rolling number of days when weeks are 0.
 */
export type BookingWindow = { kind: "weeks" | "days"; n: number };

export function windowOf(cfg: Settings, member: boolean): BookingWindow {
  if (cfg.bookingWindowWeeks > 0)
    return { kind: "weeks", n: member ? Math.max(cfg.memberBookingWindowWeeks, cfg.bookingWindowWeeks) : cfg.bookingWindowWeeks };
  return { kind: "days", n: member ? Math.max(cfg.memberBookingWindowDays, cfg.bookingWindowDays) : cfg.bookingWindowDays };
}

type OpensInput = Pick<ClassSession, "startsAt"> & { bookingOpensAt?: Date | null };

/** When booking opens for a class under the given window (a class can set its own date, e.g. a brunch). */
export function bookingOpensAt(s: OpensInput, w: BookingWindow) {
  if (s.bookingOpensAt) return s.bookingOpensAt;
  if (w.kind === "days") return new Date(s.startsAt.getTime() - w.n * DAY);
  return pragueLocalToDate(`${addDays(mondayOf(dateKey(s.startsAt)), -7 * w.n)}T00:00`);
}

/**
 * For a class this viewer can't book yet: when it opens for them, and whether
 * members can already book it (→ "Pro členy už teď · ostatní od 5. 10.").
 */
export function opensFor(s: OpensInput, mine: BookingWindow, cfg: Settings, now: Date) {
  const at = bookingOpensAt(s, mine);
  if (at <= now) return null;
  return { at, membersNow: bookingOpensAt(s, windowOf(cfg, true)) <= now };
}

/** First moment that is no longer bookable today (exclusive end of the window). */
export function windowEnd(w: BookingWindow, now: Date) {
  if (w.kind === "days") return new Date(now.getTime() + w.n * DAY);
  return pragueLocalToDate(`${addDays(mondayOf(dateKey(now)), 7 * (w.n + 1))}T00:00`);
}

const sameWindow = (a: BookingWindow, b: BookingWindow) => a.kind === b.kind && a.n === b.n;

export function sessionState(
  s: ClassSession,
  occupied: number,
  cfg: Settings,
  now: Date,
  window: BookingWindow = windowOf(cfg, false),
): SessionState {
  if (s.status === "cancelled") return "cancelled";
  if (s.startsAt <= now) return "past";
  if (s.startsAt.getTime() - cfg.bookingCutoffMinutes * MIN <= now.getTime())
    return "closed";
  if (bookingOpensAt(s, window) > now)
    return "not_open";
  if (occupied >= s.capacity) return "full";
  return "bookable";
}

/** The booking window of this client: members (active membership) get the longer one. */
export async function bookingWindowFor(tx: Executor, cfg: Settings, userId: string | null, now: Date): Promise<BookingWindow> {
  const regular = windowOf(cfg, false);
  const member = windowOf(cfg, true);
  if (!userId || sameWindow(regular, member)) return regular;
  const [m] = await tx
    .select({ id: entitlements.id })
    .from(entitlements)
    .where(
      and(
        eq(entitlements.userId, userId),
        eq(entitlements.kind, "membership"),
        eq(entitlements.status, "active"),
        lte(entitlements.validFrom, now),
        gt(entitlements.validUntil, now),
      ),
    )
    .limit(1);
  return m ? member : regular;
}

/** Members' window plus the priority weeks of a membership with lessons included (Členství Reformer). */
export function priorityWindow(cfg: Settings): BookingWindow {
  const m = windowOf(cfg, true);
  const extra = Math.max(0, cfg.includedPriorityWeeks);
  return m.kind === "weeks" ? { kind: "weeks", n: m.n + extra } : { kind: "days", n: m.n + 7 * extra };
}

type SessionKey = Pick<ClassSession, "classTypeId" | "startsAt">;

/** Memberships with this class included that apply to the session (valid then, from their starting month). */
async function includedMemberships(tx: Executor, userIds: string[], s: SessionKey) {
  if (!userIds.length) return [];
  const month = dateKey(s.startsAt).slice(0, 7);
  const rows = await tx
    .select({ userId: entitlements.userId, from: entitlements.includedFrom })
    .from(entitlements)
    .where(
      and(
        inArray(entitlements.userId, userIds),
        eq(entitlements.kind, "membership"),
        eq(entitlements.status, "active"),
        eq(entitlements.includedClassTypeId, await lessonOf(tx, s.classTypeId)),
        gt(entitlements.includedPerMonth, 0),
        lte(entitlements.validFrom, s.startsAt),
        gt(entitlements.validUntil, s.startsAt),
      ),
    );
  return rows.filter((r) => !r.from || r.from <= month).map((r) => r.userId);
}

/**
 * The viewer's booking window for each class: their usual one, and for a
 * class included in their membership (e.g. Reformer in Členství Reformer)
 * or one their pass is just for (Permanentka Reformer) the priority window –
 * they can book it a week before other members.
 */
export async function viewerWindows(tx: Executor, cfg: Settings, userId: string | null, now: Date) {
  const base = await bookingWindowFor(tx, cfg, userId, now);
  const none = { base, widest: base, forSession: ((): BookingWindow => base) as (s: SessionKey) => BookingWindow };
  if (!userId || cfg.includedPriorityWeeks <= 0) return none;
  const [included, passes] = await Promise.all([
    tx
      .select({ classTypeId: entitlements.includedClassTypeId, from: entitlements.includedFrom, validFrom: entitlements.validFrom, validUntil: entitlements.validUntil })
      .from(entitlements)
      .where(
        and(
          eq(entitlements.userId, userId),
          eq(entitlements.kind, "membership"),
          eq(entitlements.status, "active"),
          gt(entitlements.includedPerMonth, 0),
          gt(entitlements.validUntil, now),
        ),
      ),
    tx
      .select({ classTypeId: entitlements.classTypeId, validFrom: entitlements.validFrom, validUntil: entitlements.validUntil })
      .from(entitlements)
      .where(
        and(
          eq(entitlements.userId, userId),
          eq(entitlements.kind, "pass"),
          eq(entitlements.status, "active"),
          isNotNull(entitlements.classTypeId),
          gt(entitlements.validUntil, now),
          or(isNull(entitlements.entriesTotal), lt(entitlements.entriesUsed, entitlements.entriesTotal)),
        ),
      ),
  ]);
  const tiers = [...included, ...passes.map((p) => ({ ...p, from: null }))];
  if (!tiers.length) return none;
  const prio = priorityWindow(cfg);
  // a class counting as another one (Reformer Duo) opens as early as that one
  const countsAs = new Map(
    (await tx.select({ id: classTypes.id, base: classTypes.countsAsTypeId }).from(classTypes).where(isNotNull(classTypes.countsAsTypeId))).map((c) => [c.id, c.base!]),
  );
  return {
    base,
    widest: prio,
    forSession: (s: SessionKey) =>
      tiers.some(
        (t) =>
          t.classTypeId === (countsAs.get(s.classTypeId) ?? s.classTypeId) &&
          t.validFrom <= s.startsAt &&
          t.validUntil > s.startsAt &&
          (!t.from || t.from <= dateKey(s.startsAt).slice(0, 7)),
      )
        ? prio
        : base,
  };
}

/* ------------------------------------------- places kept for non-members */

/** Who of these clients has a membership valid at that moment. */
async function membersAt(tx: Executor, userIds: string[], at: Date) {
  if (!userIds.length) return new Set<string>();
  const rows = await tx
    .select({ userId: entitlements.userId })
    .from(entitlements)
    .where(
      and(
        inArray(entitlements.userId, userIds),
        eq(entitlements.kind, "membership"),
        eq(entitlements.status, "active"),
        lte(entitlements.validFrom, at),
        gt(entitlements.validUntil, at),
      ),
    );
  return new Set(rows.map((r) => r.userId));
}

/**
 * Places a class keeps for clients without a membership (e.g. one Reformer
 * place) until its release time (a week before by default): how many are
 * still held – not yet taken by a non-member – and when they're released.
 * Members see the class as full while a place is held for others.
 */
export async function nonMemberHold(tx: Executor, s: Pick<ClassSession, "id" | "classTypeId" | "startsAt">, now: Date) {
  const [ct] = await tx
    .select({ seats: classTypes.nonMemberSeats, hours: classTypes.nonMemberReleaseHours })
    .from(classTypes)
    .where(eq(classTypes.id, s.classTypeId));
  if (!ct || ct.seats <= 0) return { held: 0, releaseAt: null };
  const releaseAt = new Date(s.startsAt.getTime() - Math.max(0, ct.hours) * HOUR);
  if (releaseAt <= now) return { held: 0, releaseAt: null };
  const taken = await tx
    .select({ userId: bookings.userId, seats: bookings.seats })
    .from(bookings)
    .where(and(eq(bookings.sessionId, s.id), inArray(bookings.status, [...OCCUPYING]), eq(bookings.isHold, false)));
  const members = await membersAt(tx, taken.map((b) => b.userId), s.startsAt);
  const byOthers = taken.filter((b) => !members.has(b.userId)).reduce((n, b) => n + b.seats, 0);
  return { held: Math.max(0, ct.seats - byOthers), releaseAt };
}

/** How many places this client can book into: a member doesn't get the ones held for non-members. */
async function capacityFor(tx: Executor, s: ClassSession, userId: string | null, now: Date) {
  const hold = await nonMemberHold(tx, s, now);
  const member = !!userId && hold.held > 0 && (await membersAt(tx, [userId], s.startsAt)).has(userId);
  return { capacity: member ? s.capacity - hold.held : s.capacity, held: member ? hold.held : 0, releaseAt: hold.releaseAt };
}

const heldMessage = (held: number, releaseAt: Date) =>
  `${held === 1 ? "Poslední místo je" : "Poslední místa jsou"} do ${formatDateTime(releaseAt)} pro klienty bez členství. Zapiš se do pořadníku – když ${held === 1 ? "ho" : "je"} nikdo nezabere, dostaneš ho jako první.`;

/** Free cancellation up to this many hours before the class – the lesson's own (Reformer, brunch) or the studio default. */
export async function cancellationHoursFor(tx: Executor, s: Pick<ClassSession, "classTypeId">, cfg: Settings) {
  const [ct] = await tx
    .select({ hours: classTypes.cancellationHours })
    .from(classTypes)
    .where(eq(classTypes.id, s.classTypeId));
  return ct?.hours ?? cfg.cancellationHours;
}

/** " (u lekcí Reformer fusion a Fitness brunch 24 h)" – lessons cancellable on their own terms, for texts; "" when none. */
export function stornoExceptions(types: { name: string; cancellationHours: number | null }[], hours: number) {
  const byHours = new Map<number, string[]>();
  for (const t of types)
    if (t.cancellationHours !== null && t.cancellationHours !== hours)
      byHours.set(t.cancellationHours, [...(byHours.get(t.cancellationHours) ?? []), t.name]);
  const and = new Intl.ListFormat("cs", { type: "conjunction" });
  const parts = [...byHours]
    .sort(([a], [b]) => b - a)
    .map(([h, names]) => `${names.length > 1 ? "u lekcí" : "u lekce"} ${and.format(names)} ${h} h`);
  return parts.length ? ` (${parts.join(", ")})` : "";
}

export function isLateCancel(s: ClassSession, hours: number, now: Date) {
  return now.getTime() > s.startsAt.getTime() - hours * HOUR;
}

async function lockSession(tx: Executor, id: string) {
  const [s] = await tx
    .select()
    .from(classSessions)
    .where(eq(classSessions.id, id))
    .for("update");
  if (!s) throw new UserError("Lekce neexistuje.");
  return s;
}

/** Occupied spots – a booking with a friend (+1) takes two. */
export const seatsTaken = sql<number>`coalesce(sum(${bookings.seats}), 0)::int`;

export async function occupancy(tx: Executor, sessionId: string) {
  const [r] = await tx
    .select({ n: seatsTaken })
    .from(bookings)
    .where(
      and(
        eq(bookings.sessionId, sessionId),
        inArray(bookings.status, [...OCCUPYING]),
      ),
    );
  return r.n;
}

/** Free spots on the given classes, by id – only upcoming, not cancelled ones are in the map. */
export async function seatsLeft(tx: Executor, sessionIds: string[], now = new Date()) {
  if (sessionIds.length === 0) return new Map<string, number>();
  const rows = await tx
    .select({ id: classSessions.id, capacity: classSessions.capacity, taken: seatsTaken })
    .from(classSessions)
    .leftJoin(bookings, and(eq(bookings.sessionId, classSessions.id), inArray(bookings.status, [...OCCUPYING])))
    .where(and(inArray(classSessions.id, sessionIds), eq(classSessions.status, "scheduled"), gt(classSessions.startsAt, now)))
    .groupBy(classSessions.id);
  return new Map(rows.map((r) => [r.id, Math.max(0, r.capacity - r.taken)]));
}

/** The classes still ahead – when they start and what they're called (cancelled and past ones are left out); the pop-up's event cards. */
export async function upcomingSessions(tx: Executor, sessionIds: string[], now = new Date()) {
  if (sessionIds.length === 0) return new Map<string, { startsAt: Date; name: string }>();
  const rows = await tx
    .select({ id: classSessions.id, startsAt: classSessions.startsAt, name: sessionNameSql })
    .from(classSessions)
    .innerJoin(classTypes, eq(classTypes.id, classSessions.classTypeId))
    .where(and(inArray(classSessions.id, sessionIds), eq(classSessions.status, "scheduled"), gt(classSessions.startsAt, now)));
  return new Map(rows.map((r) => [r.id, { startsAt: r.startsAt, name: r.name }]));
}

async function activeBooking(tx: Executor, userId: string, sessionId: string) {
  const [b] = await tx
    .select()
    .from(bookings)
    .where(
      and(
        eq(bookings.userId, userId),
        eq(bookings.sessionId, sessionId),
        ne(bookings.status, "cancelled"),
      ),
    );
  return b;
}

/**
 * Until when a drop-in paid by bank transfer holds its place before it's let go:
 * the client is asked to pay within 24 h, the place waits 48 h (reception
 * confirms the payment by hand), but at the latest X hours before the class.
 * Null = too late for a transfer – card only.
 */
export function transferDeadline(cfg: Settings, s: Pick<ClassSession, "startsAt">, now: Date) {
  let latest = s.startsAt.getTime() - cfg.transferCutoffHours * HOUR;
  // a morning class: the transfer has to be confirmed the afternoon before (17:00), later card only
  const eve = morningEve(cfg, s);
  if (eve) latest = Math.min(latest, eve.getTime());
  const until = cfg.transferGraceHours > 0 ? Math.min(now.getTime() + cfg.transferGraceHours * HOUR, latest) : latest;
  return until - now.getTime() >= 15 * MIN ? new Date(until) : null;
}

/** What the client is told: pay within N hours of booking (the place is let go only a while later). */
export function transferPayBy(cfg: Settings, o: { createdAt: Date; expiresAt: Date | null }) {
  const by = new Date(o.createdAt.getTime() + cfg.transferHoldHours * HOUR);
  return o.expiresAt && o.expiresAt < by ? o.expiresAt : by;
}

/** For a morning class: the hour of the day before after which it's card only (null = not a morning class). */
function morningEve(cfg: Settings, s: Pick<ClassSession, "startsAt">) {
  if (cfg.morningClassBeforeHour <= 0 || pragueHour(s.startsAt) >= cfg.morningClassBeforeHour) return null;
  return pragueLocalToDate(`${addDays(dateKey(s.startsAt), -1)}T${String(cfg.morningTransferUntilHour).padStart(2, "0")}:00`);
}

/** Why a transfer is no longer offered for this class (shown greyed out, or as the error). */
export function transferTooLate(cfg: Settings, s: Pick<ClassSession, "startsAt">) {
  return morningEve(cfg, s)
    ? `Na ranní lekci jde převodem platit jen do ${cfg.morningTransferUntilHour}:00 předchozího dne – teď už jen kartou.`
    : `Lekce začíná za méně než ${cfg.transferCutoffHours} h – převod by nestihl dorazit. Zaplať kartou.`;
}

/** The lessons drop-in orders hold places on (a bundle's: all of them), by time – for e-mails and the payment lists. */
export async function orderLessons(db: Executor, orderIds: string[]) {
  const map = new Map<string, { sessionId: string; name: string; startsAt: Date }[]>();
  if (!orderIds.length) return map;
  const rows = await db
    .select({ orderId: bookings.orderId, sessionId: classSessions.id, name: sessionNameSql, startsAt: classSessions.startsAt })
    .from(bookings)
    .innerJoin(classSessions, eq(bookings.sessionId, classSessions.id))
    .innerJoin(classTypes, eq(classSessions.classTypeId, classTypes.id))
    .where(inArray(bookings.orderId, orderIds))
    .orderBy(asc(classSessions.startsAt));
  for (const r of rows) {
    const list = map.get(r.orderId!) ?? [];
    if (!list.some((l) => l.sessionId === r.sessionId)) list.push({ sessionId: r.sessionId, name: r.name, startsAt: r.startsAt });
    map.set(r.orderId!, list);
  }
  return map;
}

/** One line per drop-in order in the lists: a bundle's lessons go under its first one, named together („Toning + fitness“). */
async function oneRowPerOrder<T extends { orderId: string | null; name: string }>(db: Executor, rows: T[], dropIn: (r: T) => boolean) {
  const lessons = await orderLessons(db, [...new Set(rows.filter(dropIn).map((r) => r.orderId!))]);
  const seen = new Set<string>();
  return rows.flatMap((r) => {
    if (!dropIn(r)) return [r];
    if (seen.has(r.orderId!)) return [];
    seen.add(r.orderId!);
    const all = lessons.get(r.orderId!) ?? [];
    return [all.length > 1 ? { ...r, name: all.map((l) => l.name).join(" + ") } : r];
  });
}

/**
 * Drop-ins by transfer whose payment didn't arrive in time: their place is
 * gone and the client hasn't been told yet (recent ones only).
 */
export async function unannouncedLapses(db: Executor, now: Date) {
  return db
    .select({ orderId: orders.id, userId: orders.userId, sessionId: orders.sessionId, amount: orders.amount })
    .from(orders)
    .where(
      and(
        eq(orders.kind, "drop_in"),
        eq(orders.provider, "transfer"),
        eq(orders.status, "expired"),
        isNull(orders.expiryNotifiedAt),
        gt(orders.expiresAt, new Date(now.getTime() - 2 * DAY)),
      ),
    );
}

export async function markLapseAnnounced(db: Executor, orderId: string, now: Date) {
  await db.update(orders).set({ expiryNotifiedAt: now }).where(eq(orders.id, orderId));
}

/**
 * What Můj účet says about drop-ins by transfer, whatever happens to the
 * e-mails: places waiting for payment (with the deadline) and places that
 * lapsed unpaid in the last week (unless booked again since).
 */
export async function dropInNotices(db: Executor, userId: string, now: Date) {
  const rows = await db
    .select({
      orderId: orders.id,
      status: orders.status,
      amount: orders.amount,
      number: orders.number,
      createdAt: orders.createdAt,
      expiresAt: orders.expiresAt,
      sessionId: classSessions.id,
      startsAt: classSessions.startsAt,
      name: sessionNameSql,
    })
    .from(orders)
    .innerJoin(classSessions, eq(orders.sessionId, classSessions.id))
    .innerJoin(classTypes, eq(classSessions.classTypeId, classTypes.id))
    .where(
      and(
        eq(orders.userId, userId),
        eq(orders.kind, "drop_in"),
        eq(orders.provider, "transfer"),
        or(
          and(eq(orders.status, "pending"), gt(classSessions.startsAt, now)),
          and(eq(orders.status, "expired"), gt(orders.expiresAt, new Date(now.getTime() - 7 * DAY))),
        ),
      ),
    )
    .orderBy(asc(classSessions.startsAt));
  const lapsed = rows.filter((r) => r.status === "expired");
  const booked = lapsed.length
    ? new Set(
        (
          await db
            .select({ sessionId: bookings.sessionId })
            .from(bookings)
            .where(and(eq(bookings.userId, userId), inArray(bookings.sessionId, lapsed.map((r) => r.sessionId)), inArray(bookings.status, [...OCCUPYING])))
        ).map((b) => b.sessionId),
      )
    : new Set<string>();
  const cfg = await getSettings(db);
  const lessons = await orderLessons(db, rows.map((r) => r.orderId));
  const withPayBy = (r: (typeof rows)[number]) => {
    const payBy = transferPayBy(cfg, r);
    const all = lessons.get(r.orderId) ?? [];
    return { ...r, ...(all.length > 1 ? { name: all.map((l) => l.name).join(" + ") } : {}), payBy, overdue: payBy <= now };
  };
  return {
    waiting: rows.filter((r) => r.status === "pending" && r.expiresAt).map(withPayBy),
    lapsed: lapsed.filter((r) => !booked.has(r.sessionId)).map(withPayBy),
  };
}

/**
 * Drop-ins waiting for a bank transfer the studio should check and mark paid
 * (Přehled and the pushes): who, which class, how much, VS and the deadline.
 */
/**
 * What a client still owes for a booking, for a reminder from reception: an unpaid
 * drop-in – waiting for its transfer (with the deadline), or an older one that got
 * the place before paying – or a member's surcharge. Throws when nothing is owed.
 */
export async function paymentDue(db: Executor, bookingId: string, now = new Date()) {
  const [row] = await db
    .select({ b: bookings, s: classSessions })
    .from(bookings)
    .innerJoin(classSessions, eq(bookings.sessionId, classSessions.id))
    .where(eq(bookings.id, bookingId));
  if (!row) throw new UserError("Rezervace nenalezena.");
  const { b, s } = row;
  if (s.status === "cancelled") throw new UserError("Lekce je zrušená.");
  if (b.status === "cancelled" || b.status === "waitlist") throw new UserError("Rezervace je zrušená nebo jen v pořadníku.");
  const past = s.startsAt <= now;
  const [o] = b.method === "drop_in" && b.orderId ? await db.select().from(orders).where(eq(orders.id, b.orderId)) : [];
  if (o?.status === "pending") {
    // waiting for the transfer: its place is let go at the deadline anyway
    if (b.status === "pending_payment") {
      if (past) throw new UserError("Lekce už začala.");
      const cfg = await getSettings(db);
      const payBy = o.provider === "transfer" && o.expiresAt ? transferPayBy(cfg, o) : null;
      return { booking: b, session: s, kind: "drop_in" as const, orderId: o.id, vs: o.number, amount: o.amount, past, payBy: payBy && payBy > now ? payBy : null, releaseAt: o.expiresAt };
    }
    return { booking: b, session: s, kind: "drop_in" as const, orderId: o.id, vs: o.number, amount: o.amount, past, payBy: null, releaseAt: null };
  }
  const [paidOrder] =
    b.surcharge > 0 && !b.surchargePaidAt
      ? await db.select({ id: orders.id }).from(orders).where(and(eq(orders.bookingId, b.id), eq(orders.kind, "surcharge"), eq(orders.status, "paid")))
      : [];
  if (b.status !== "pending_payment" && b.surcharge > 0 && !b.surchargePaidAt && !paidOrder)
    return { booking: b, session: s, kind: "surcharge" as const, orderId: null, vs: null, amount: b.surcharge, past, payBy: null, releaseAt: null };
  throw new UserError("Rezervace je zaplacená.");
}

/** The VS of a surcharge the client started to pay (its order still waits) – null when not started. */
export const surchargeVsSql = sql<number | null>`(select max(o2.number) from orders o2 where o2.booking_id = ${bookings.id} and o2.kind = 'surcharge' and o2.status = 'pending')`;

/** …and that waiting payment itself, so reception can confirm the transfer by it (and it's paired with the lesson). */
export const surchargeOrderIdSql = sql<string | null>`(select o2.id from orders o2 where o2.booking_id = ${bookings.id} and o2.kind = 'surcharge' and o2.status = 'pending' order by o2.number desc limit 1)`;

/** A surcharge whose payment came (card / transfer) – paid, whatever the booking's own mark says. */
const surchargeOrderPaidSql = sql<boolean>`exists (select 1 from orders o3 where o3.booking_id = ${bookings.id} and o3.kind = 'surcharge' and o3.status = 'paid')`;

/**
 * Brings the surcharges of upcoming unpaid bookings (membership, pass) in line with the
 * price list. A surcharge is fixed when the client books – a class booked before its
 * surcharge was set (or changed) would owe nothing. Lessons that a membership includes
 * (Členství Reformer…) are left as they are, and so is anything already paid; an open
 * payment follows the new amount. Returns the bookings that changed (or would, dryRun).
 */
export async function recomputeSurcharges(
  db: DB,
  opts: { classTypeId?: string; sessionId?: string; bookingId?: string; dryRun?: boolean } = {},
  now = new Date(),
) {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select({ b: bookings, s: classSessions, e: entitlements })
      .from(bookings)
      .innerJoin(classSessions, eq(bookings.sessionId, classSessions.id))
      .leftJoin(entitlements, eq(bookings.entitlementId, entitlements.id))
      .where(
        and(
          inArray(bookings.method, ["membership", "pass"]),
          eq(bookings.status, "confirmed"),
          isNull(bookings.surchargePaidAt),
          sql`not ${surchargeOrderPaidSql}`,
          gt(classSessions.startsAt, now),
          ne(classSessions.status, "cancelled"),
          opts.classTypeId ? eq(classSessions.classTypeId, opts.classTypeId) : undefined,
          opts.sessionId ? eq(classSessions.id, opts.sessionId) : undefined,
          opts.bookingId ? eq(bookings.id, opts.bookingId) : undefined,
        ),
      );
    const rulesOf = new Map<string, ClassRules>();
    const changed: Booking[] = [];
    for (const { b, s, e } of rows) {
      const month = dateKey(s.startsAt).slice(0, 7);
      const key = `${s.classTypeId}|${dateKey(s.startsAt)}`;
      if (!rulesOf.has(key)) rulesOf.set(key, await classRules(tx, s));
      const rules = rulesOf.get(key)!;
      const included =
        b.method === "membership" && !!e && e.includedClassTypeId === lessonIn(rules, s) && e.includedPerMonth > 0 && !(e.includedFrom && month < e.includedFrom);
      if (included) continue;
      const want = surchargeFor(b.method!, rules, s, b.seats, e);
      if (want === b.surcharge) continue;
      changed.push({ ...b, surcharge: want });
      if (opts.dryRun) continue;
      await tx.update(bookings).set({ surcharge: want }).where(eq(bookings.id, b.id));
      await tx
        .update(orders)
        .set(want > 0 ? { amount: want } : { status: "cancelled" })
        .where(and(eq(orders.kind, "surcharge"), eq(orders.bookingId, b.id), eq(orders.status, "pending")));
    }
    return changed;
  });
}

/**
 * Bookings still waiting for money: a drop-in whose payment hasn't come (incl. older
 * ones that got the place before paying) and members' unpaid surcharges.
 */
export async function unpaidBookings(db: Executor) {
  const rows = await db
    .select({
      bookingId: bookings.id,
      userId: users.id,
      userName: users.name,
      creditBalance: users.creditBalance,
      creditExpiresAt: users.creditExpiresAt,
      status: bookings.status,
      method: bookings.method,
      surcharge: bookings.surcharge,
      remindedAt: bookings.paymentRemindedAt,
      createdAt: bookings.createdAt,
      orderId: orders.id,
      orderStatus: orders.status,
      orderAmount: orders.amount,
      number: orders.number,
      surchargeVs: surchargeVsSql,
      expiresAt: orders.expiresAt,
      sessionId: classSessions.id,
      startsAt: classSessions.startsAt,
      name: sessionNameSql,
    })
    .from(bookings)
    .innerJoin(users, eq(bookings.userId, users.id))
    .innerJoin(classSessions, eq(bookings.sessionId, classSessions.id))
    .innerJoin(classTypes, eq(classSessions.classTypeId, classTypes.id))
    .leftJoin(orders, eq(bookings.orderId, orders.id))
    .where(
      and(
        ne(classSessions.status, "cancelled"),
        or(
          and(eq(bookings.method, "drop_in"), eq(orders.status, "pending"), inArray(bookings.status, ["pending_payment", "confirmed", "attended", "no_show"])),
          and(gt(bookings.surcharge, 0), isNull(bookings.surchargePaidAt), sql`not ${surchargeOrderPaidSql}`, inArray(bookings.status, ["confirmed", "attended", "no_show"])),
        ),
      ),
    )
    .orderBy(asc(classSessions.startsAt));
  return (await oneRowPerOrder(db, rows, (r) => r.method === "drop_in" && r.orderStatus === "pending")).map((r) => {
    const dropIn = r.method === "drop_in" && r.orderStatus === "pending";
    return {
      ...r,
      kind: dropIn ? ("drop_in" as const) : ("surcharge" as const),
      amount: dropIn ? r.orderAmount! : r.surcharge,
      // the variable symbol the payment comes with (a surcharge has one once the client started paying)
      vs: dropIn ? r.number : r.surchargeVs,
    };
  });
}

/** The booking a drop-in / surcharge order belongs to – for reminding from the order lists. */
export async function bookingOfOrder(db: Executor, orderId: string) {
  const [o] = await db.select({ kind: orders.kind, bookingId: orders.bookingId }).from(orders).where(eq(orders.id, orderId));
  if (o?.kind === "surcharge") return o.bookingId;
  const [b] = o?.kind === "drop_in" ? await db.select({ id: bookings.id }).from(bookings).where(eq(bookings.orderId, orderId)) : [];
  return b?.id ?? null;
}

export async function markPaymentReminded(db: Executor, bookingId: string, now = new Date()) {
  await db.update(bookings).set({ paymentRemindedAt: now }).where(eq(bookings.id, bookingId));
}

export async function transfersToCheck(db: Executor, now: Date) {
  const cfg = await getSettings(db);
  const rows = await db
    .select({
      orderId: orders.id,
      bookingId: bookings.id,
      clientRemindedAt: bookings.paymentRemindedAt,
      amount: orders.amount,
      number: orders.number,
      createdAt: orders.createdAt,
      expiresAt: orders.expiresAt,
      notifiedAt: orders.studioNotifiedAt,
      remindedAt: orders.studioRemindedAt,
      userName: users.name,
      sessionId: classSessions.id,
      startsAt: classSessions.startsAt,
      name: sessionNameSql,
    })
    .from(orders)
    .innerJoin(users, eq(orders.userId, users.id))
    .innerJoin(classSessions, eq(orders.sessionId, classSessions.id))
    .innerJoin(classTypes, eq(classSessions.classTypeId, classTypes.id))
    .leftJoin(bookings, eq(bookings.orderId, orders.id))
    .where(
      and(
        eq(orders.kind, "drop_in"),
        eq(orders.provider, "transfer"),
        eq(orders.status, "pending"),
        gt(orders.expiresAt, now),
      ),
    )
    .orderBy(asc(orders.expiresAt), asc(bookings.createdAt));
  return (await oneRowPerOrder(db, rows, () => true)).map((r) => ({ ...r, payBy: transferPayBy(cfg, r) }));
}

export async function markTransferNotice(db: Executor, orderId: string, kind: "new" | "reminder", now: Date) {
  await db
    .update(orders)
    .set(kind === "new" ? { studioNotifiedAt: now } : { studioRemindedAt: now })
    .where(eq(orders.id, orderId));
}

/** Releases spots held by unpaid drop-in orders whose time ran out. */
export async function expireStalePending(
  tx: Executor,
  now: Date,
  sessionId?: string,
) {
  const stale = await tx
    .select({ id: orders.id })
    .from(orders)
    .where(
      and(
        eq(orders.status, "pending"),
        lt(orders.expiresAt, now),
        // a bundle's order is on its first lesson – it holds places on the others too
        sessionId
          ? or(
              eq(orders.sessionId, sessionId),
              inArray(orders.id, tx.select({ id: sql<string>`${bookings.orderId}` }).from(bookings).where(and(eq(bookings.sessionId, sessionId), eq(bookings.status, "pending_payment"), isNotNull(bookings.orderId)))),
            )
          : undefined,
      ),
    );
  if (!stale.length) return 0;
  const ids = stale.map((o) => o.id);
  await tx.update(orders).set({ status: "expired" }).where(inArray(orders.id, ids));
  await tx
    .update(bookings)
    .set({ status: "cancelled", cancelledAt: now })
    .where(
      and(inArray(bookings.orderId, ids), eq(bookings.status, "pending_payment")),
    );
  return ids.length;
}

/* ------------------------------------------------------------- options */

async function weeklyUsage(tx: Executor, entitlementId: string, s: ClassSession) {
  const { start, end } = weekRange(s.startsAt);
  const [r] = await tx
    .select({ n: count() })
    .from(bookings)
    .innerJoin(classSessions, eq(bookings.sessionId, classSessions.id))
    .where(
      and(
        eq(bookings.entitlementId, entitlementId),
        inArray(bookings.status, [...OCCUPYING]),
        gte(classSessions.startsAt, start),
        lt(classSessions.startsAt, end),
      ),
    );
  return r.n;
}

/** The free lesson a client got with a Pošli to dál card. */
async function isPassCardEntry(tx: Executor, entitlementId: string) {
  const [use] = await tx.select({ id: passCardUses.id }).from(passCardUses).where(eq(passCardUses.entitlementId, entitlementId)).limit(1);
  return !!use;
}

/** Why an entitlement can't pay for this session, or null if it can. */
/** Per-class-type pricing rules (member / pass surcharge, first visit, free entry) – with the session's day, the pass terms of its price list. */
async function classRules(tx: Executor, s: Pick<ClassSession, "classTypeId"> & { startsAt?: Date }) {
  const [row] = await tx
    .select({
      memberSurcharge: classTypes.memberSurcharge,
      memberSurchargeFrom: classTypes.memberSurchargeFrom,
      memberSurchargeNext: classTypes.memberSurchargeNext,
      memberSurchargeNextFrom: classTypes.memberSurchargeNextFrom,
      passSurcharge: classTypes.passSurcharge,
      noFreeEntry: classTypes.noFreeEntry,
      passCardEntry: classTypes.passCardEntry,
      noPass: classTypes.noPass,
      noCredits: classTypes.noCredits,
      firstVisitPrice: classTypes.firstVisitPrice,
      firstVisitNewOnly: classTypes.firstVisitNewOnly,
      passEntries: classTypes.passEntries,
      passEntriesNext: classTypes.passEntriesNext,
      passSurchargeNext: classTypes.passSurchargeNext,
      duoPrice: classTypes.duoPrice,
      studentDropInPrice: classTypes.studentDropInPrice,
      countsAsTypeId: classTypes.countsAsTypeId,
      countsAsLessons: classTypes.countsAsLessons,
    })
    .from(classTypes)
    .where(eq(classTypes.id, s.classTypeId));
  const ct = row ?? { memberSurcharge: null, memberSurchargeFrom: null, memberSurchargeNext: null, memberSurchargeNextFrom: null, passSurcharge: null, noFreeEntry: false, passCardEntry: false, noPass: false, noCredits: false, firstVisitPrice: null, firstVisitNewOnly: false, passEntries: 1, passEntriesNext: null, passSurchargeNext: null, duoPrice: null, studentDropInPrice: null, countsAsTypeId: null, countsAsLessons: 1 };
  return s.startsAt ? { ...ct, ...passOn(ct, dateKey(s.startsAt)) } : ct;
}
type ClassRules = Awaited<ReturnType<typeof classRules>>;

/**
 * The lesson a class counts as for memberships with lessons included, gifts and passes
 * made for one class (Reformer Duo → Reformer fusion); a class on its own is itself.
 */
const lessonIn = (rules: Pick<ClassRules, "countsAsTypeId">, s: Pick<ClassSession, "classTypeId">) => rules.countsAsTypeId ?? s.classTypeId;
/** How many of that lesson's included or gifted lessons a booking of this class takes (Reformer Duo = 2). */
const weightOf = (rules: Pick<ClassRules, "countsAsLessons">) => Math.max(1, rules.countsAsLessons);
async function lessonOf(tx: Executor, classTypeId: string) {
  const [ct] = await tx.select({ base: classTypes.countsAsTypeId }).from(classTypes).where(eq(classTypes.id, classTypeId));
  return ct?.base ?? classTypeId;
}
/** That lesson and every class counting as it – their bookings share one allowance. */
async function classesOfLesson(tx: Executor, lesson: string) {
  const rows = await tx.select({ id: classTypes.id }).from(classTypes).where(eq(classTypes.countsAsTypeId, lesson));
  return [lesson, ...rows.map((r) => r.id)];
}

/** Member surcharge that applies to this session (0 = none) – by the price list of its day. */
export function memberSurchargeFor(rules: Parameters<typeof surchargeOn>[0], s: Pick<ClassSession, "startsAt">) {
  return surchargeOn(rules, dateKey(s.startsAt));
}

type Included = Pick<Entitlement, "id" | "includedClassTypeId" | "includedPerMonth" | "includedFrom">;

/**
 * Lessons included in a membership (e.g. 4× Reformer a month with no member
 * surcharge): how many are left in the session's month, or null when the
 * membership includes none of this class then. Bookings within the allowance
 * are the ones without a surcharge; a late cancellation uses one up too.
 */
export async function includedLeft(tx: Executor, e: Included, s: Pick<ClassSession, "startsAt" | "classTypeId">, rules: ClassRules, exceptBookingId?: string) {
  if (!e.includedClassTypeId || e.includedPerMonth <= 0 || e.includedClassTypeId !== lessonIn(rules, s)) return null;
  const month = dateKey(s.startsAt).slice(0, 7);
  if (e.includedFrom && month < e.includedFrom) return null;
  // only lessons that would otherwise cost a surcharge count – a lesson for two as two
  const from = [`${month}-01`, rules.memberSurchargeFrom ?? ""].sort().at(-1)!;
  const [r] = await tx
    .select({ n: sql<number>`coalesce(sum(${classTypes.countsAsLessons}), 0)`.mapWith(Number) })
    .from(bookings)
    .innerJoin(classSessions, eq(bookings.sessionId, classSessions.id))
    .innerJoin(classTypes, eq(classSessions.classTypeId, classTypes.id))
    .where(
      and(
        eq(bookings.entitlementId, e.id),
        inArray(classSessions.classTypeId, await classesOfLesson(tx, e.includedClassTypeId)),
        gte(classSessions.startsAt, pragueLocalToDate(`${from}T00:00`)),
        lt(classSessions.startsAt, pragueLocalToDate(`${shiftPeriod(month, 1)}-01T00:00`)),
        eq(bookings.surcharge, 0),
        or(inArray(bookings.status, [...OCCUPYING]), and(eq(bookings.status, "cancelled"), eq(bookings.lateCancel, true))),
        exceptBookingId ? ne(bookings.id, exceptBookingId) : undefined,
      ),
    );
  return Math.max(0, e.includedPerMonth - r.n);
}

/**
 * Lessons included in these memberships for Můj účet: class name, how many a
 * month, from which month (a switch takes effect later) and how many are
 * left this month (null while no surcharge applies, so nothing is counted).
 */
export async function includedSummary(tx: Executor, ents: Entitlement[], now = new Date()) {
  const out = new Map<string, { className: string; perMonth: number; from: string | null; left: number | null }>();
  const month = dateKey(now).slice(0, 7);
  for (const e of ents) {
    if (e.kind !== "membership" || !e.includedClassTypeId || e.includedPerMonth <= 0) continue;
    const [ct] = await tx.select({ name: classTypes.name }).from(classTypes).where(eq(classTypes.id, e.includedClassTypeId));
    if (!ct) continue;
    const later = !!e.includedFrom && e.includedFrom > month;
    const at = { startsAt: now, classTypeId: e.includedClassTypeId };
    const rules = await classRules(tx, at);
    const left = later || !memberSurchargeFor(rules, at) ? null : await includedLeft(tx, e, at, rules);
    out.set(e.id, { className: ct.name, perMonth: e.includedPerMonth, from: later ? e.includedFrom : null, left });
  }
  return out;
}

/** The membership on offer that includes this class (e.g. Členství Reformer for Reformer) – sold on that day – for the class page. */
export async function membershipIncluding(tx: Executor, classTypeId: string, at = new Date()) {
  const [p] = await tx
    .select({ name: products.name, perMonth: products.includedPerMonth })
    .from(products)
    .where(
      and(
        eq(products.kind, "membership"),
        eq(products.isActive, true),
        eq(products.linkOnly, false),
        isNull(products.archivedAt),
        eq(products.includedClassTypeId, await lessonOf(tx, classTypeId)),
        gt(products.includedPerMonth, 0),
        or(isNull(products.saleFrom), lte(products.saleFrom, at)),
        or(isNull(products.saleUntil), gt(products.saleUntil, at)),
      ),
    )
    .orderBy(sql`${products.commitmentMonths} = 0`, asc(products.sortOrder))
    .limit(1);
  return p ?? null;
}

/** "na listopad zbývají 3" */
function includedNote(left: number, s: Pick<ClassSession, "startsAt">) {
  const month = periodLabel(dateKey(s.startsAt).slice(0, 7)).split(" ")[0];
  return left === 1 ? `na ${month} zbývá 1` : left < 5 ? `na ${month} zbývají ${left}` : `na ${month} zbývá ${left}`;
}

/** Surcharge for booking with a pass – per seat, on top of the entries (0 = none). */
export const passSurchargeFor = (rules: Pick<ClassRules, "passSurcharge">, seats = 1) => (rules.passSurcharge ?? 0) * seats;

/** What a booking paid with this method costs on top (members' and pass holders' surcharge) – none with a pass just for this class. */
function surchargeFor(method: Method, rules: ClassRules, s: Pick<ClassSession, "startsAt">, seats: number, e?: Pick<Entitlement, "classTypeId"> | null) {
  if (method === "membership") return memberSurchargeFor(rules, s);
  if (method === "pass") return e?.classTypeId ? 0 : passSurchargeFor(rules, seats);
  return 0;
}

/**
 * Entries a booking takes from this entitlement: passes may cost more (Reformer Duo = 2), a friend doubles it (free entries too).
 * A pass or entries just for one lesson (Permanentka Reformer, a Reformer gift) take one a lesson – two for a lesson for two.
 */
function entriesFor(e: Pick<Entitlement, "kind" | "classTypeId">, rules: Pick<ClassRules, "passEntries" | "countsAsLessons">, seats = 1) {
  if (e.classTypeId) return weightOf(rules) * seats;
  return (e.kind === "pass" ? Math.max(1, rules.passEntries) : 1) * seats;
}

/** A friend (+1) can come along only to group classes, not to individual ones. */
export const guestAllowed = (s: Pick<ClassSession, "capacity">) => s.capacity > 2;

/* -------------------------------------------------------------- bundles */

/** The lessons of this session's bundle that still take place, by time – null when it's in none (or the others are gone). */
async function bundleOf(tx: Executor, s: Pick<ClassSession, "bundleId">) {
  if (!s.bundleId) return null;
  const [bundle] = await tx.select().from(sessionBundles).where(eq(sessionBundles.id, s.bundleId));
  if (!bundle) return null;
  const sessions = await tx
    .select({ s: classSessions, name: sessionNameSql })
    .from(classSessions)
    .innerJoin(classTypes, eq(classSessions.classTypeId, classTypes.id))
    .where(and(eq(classSessions.bundleId, bundle.id), eq(classSessions.status, "scheduled")))
    .orderBy(asc(classSessions.startsAt));
  return sessions.length > 1 ? { bundle, sessions } : null;
}

/** Locks every lesson of the bundle in one order – two clients booking it from different lessons never wait on each other. */
async function lockBundle(tx: Executor, sessionId: string) {
  const [one] = await tx.select({ bundleId: classSessions.bundleId }).from(classSessions).where(eq(classSessions.id, sessionId));
  if (one?.bundleId)
    await tx.select({ id: classSessions.id }).from(classSessions).where(eq(classSessions.bundleId, one.bundleId)).orderBy(asc(classSessions.id)).for("update");
}

/** Why the client can't have this other lesson of the bundle right now – null when she can. */
async function bundlePartnerProblem(tx: Executor, cfg: Settings, userId: string, p: ClassSession, name: string, now: Date) {
  const mine = await activeBooking(tx, userId, p.id);
  if (mine && mine.status !== "waitlist") return `Na lekci ${name} už jsi přihlášená/ý – tuhle si zaplať zvlášť.`;
  const window = (await viewerWindows(tx, cfg, userId, now)).forSession(p);
  const cap = await capacityFor(tx, p, userId, now);
  const state = sessionState({ ...p, capacity: cap.capacity }, await occupancy(tx, p.id), cfg, now, window);
  if (state === "full") return `Lekce ${name} je už plná – tuhle si zaplať zvlášť.`;
  if (state !== "bookable") return `${name}: ${stateMessage[state]}`;
  return null;
}

/** All lessons of the bundle by one payment (card or transfer) at the bundle price – offered on each of them. */
async function bundleOption(tx: Executor, userId: string, s: ClassSession, now: Date): Promise<BookingOption | null> {
  const b = await bundleOf(tx, s);
  if (!b) return null;
  const cfg = await getSettings(tx);
  let problem: string | null = null;
  for (const p of b.sessions) if (p.s.id !== s.id) problem ??= await bundlePartnerProblem(tx, cfg, userId, p.s, p.name, now);
  const n = b.sessions.length;
  return {
    method: "drop_in",
    bundle: true,
    label: `${n === 2 ? "Obě lekce" : n < 5 ? `Všechny ${n} lekce` : `Všech ${n} lekcí`} (${b.sessions.map((p) => formatTime(p.s.startsAt)).join(" + ")}) za ${formatPrice(b.bundle.price)}`,
    detail: `${listNames(b.sessions.map((p) => p.name))} jednou platbou.`,
    ...(problem ? { disabled: problem } : {}),
  };
}

/** „A i B“, „A, B a C“ */
const listNames = (names: string[]) => (names.length === 2 ? names.join(" i ") : `${names.slice(0, -1).join(", ")} a ${names.at(-1)}`);

/** Books every lesson of the bundle at once: one order at the bundle price holds all the places until it's paid. */
async function bookBundle(tx: Executor, cfg: Settings, input: BookInput, s: ClassSession, now: Date) {
  const b = await bundleOf(tx, s);
  if (!b) throw new UserError("Tahle lekce už v balíčku není – vyber prosím jiný způsob platby.");
  for (const p of b.sessions) {
    if (p.s.id === s.id) continue;
    await assertNotOnVacation(tx, input.userId, p.s);
    await expireStalePending(tx, now, p.s.id);
    const problem = await bundlePartnerProblem(tx, cfg, input.userId, p.s, p.name, now);
    if (problem) throw new UserError(problem);
  }
  // the payment is due by the first lesson's deadline
  const first = b.sessions[0].s;
  let expiresAt = new Date(now.getTime() + cfg.pendingPaymentMinutes * MIN);
  if (input.payLater) {
    const until = transferDeadline(cfg, first, now);
    if (!until && input.cardAvailable !== false) throw new UserError(transferTooLate(cfg, first));
    expiresAt = until ?? first.startsAt;
  }
  const [order] = await tx
    .insert(orders)
    .values({ userId: input.userId, kind: "drop_in", sessionId: first.id, description: b.bundle.name, amount: b.bundle.price, createdAt: now, provider: "pending", expiresAt })
    .returning();
  let booking: Booking | undefined;
  for (const p of b.sessions) {
    // a place on the other lesson's waitlist becomes the booking
    const waiting = p.s.id === s.id ? null : await activeBooking(tx, input.userId, p.s.id);
    if (waiting?.status === "waitlist") await tx.update(bookings).set({ status: "cancelled", cancelledAt: now }).where(eq(bookings.id, waiting.id));
    const [row] = await tx
      .insert(bookings)
      .values({ userId: input.userId, sessionId: p.s.id, status: "pending_payment", method: "drop_in", orderId: order.id, seats: 1 })
      .returning();
    if (p.s.id === s.id) booking = row;
  }
  return { booking: booking!, order };
}

/**
 * An unpaid drop-in is called off: its order won't be paid and – a bundle holds more than one
 * place – the other places it held go too. Returns those other bookings.
 */
async function callOffDropIn(tx: Executor, orderId: string, bookingId: string, now: Date) {
  const [o] = await tx
    .update(orders)
    .set({ status: "cancelled" })
    .where(and(eq(orders.id, orderId), eq(orders.status, "pending")))
    .returning({ id: orders.id });
  if (!o) return [];
  return tx
    .update(bookings)
    .set({ status: "cancelled", cancelledAt: now })
    .where(and(eq(bookings.orderId, orderId), ne(bookings.id, bookingId), eq(bookings.status, "pending_payment")))
    .returning();
}

/** Locks the lessons a drop-in order holds places on, in one order (see lockBundle). */
async function lockOrderSessions(tx: Executor, orderId: string) {
  await tx
    .select({ id: classSessions.id })
    .from(classSessions)
    .where(inArray(classSessions.id, tx.select({ id: bookings.sessionId }).from(bookings).where(eq(bookings.orderId, orderId))))
    .orderBy(asc(classSessions.id))
    .for("update");
}

/** A drop-in order for more lessons (a bundle) still waiting for its payment. */
async function unpaidBundle(tx: Executor, orderId: string) {
  const [o] = await tx.select({ status: orders.status }).from(orders).where(eq(orders.id, orderId));
  if (o?.status !== "pending") return false;
  const [r] = await tx.select({ n: count() }).from(bookings).where(eq(bookings.orderId, orderId));
  return (r?.n ?? 0) > 1;
}

/** The part of a drop-in order one booking paid for – a bundle's price split evenly between its lessons. */
export async function orderShare(tx: Executor, o: Pick<Order, "id" | "amount">) {
  const [r] = await tx.select({ n: count() }).from(bookings).where(eq(bookings.orderId, o.id));
  return Math.round(o.amount / Math.max(1, r?.n ?? 1));
}

/** Drop-in price for the client and a friend: the class type's price for two when it saves them money, else both single prices. */
async function duoDropInPriceFor(tx: Executor, userId: string, s: ClassSession, rules: ClassRules) {
  const single = await dropInPriceFor(tx, userId, s, rules);
  if (!single || s.dropInPrice === null) return null;
  const both = single.price + s.dropInPrice;
  const duo = s.dropInOnly ? null : rules.duoPrice;
  return duo !== null && duo < both ? duo : both;
}

/** Drop-in price for this client – the intro price if they've never had this class (or, newcomers only, any class); a special or charity class has none. */
async function dropInPriceFor(tx: Executor, userId: string, s: ClassSession, rules: ClassRules) {
  if (rules.firstVisitPrice !== null && !s.noFreeEntry && !s.dropInOnly) {
    const [before] = await tx
      .select({ id: bookings.id })
      .from(bookings)
      .innerJoin(classSessions, eq(bookings.sessionId, classSessions.id))
      .where(
        and(
          eq(bookings.userId, userId),
          rules.firstVisitNewOnly ? undefined : eq(classSessions.classTypeId, s.classTypeId),
          inArray(bookings.status, ["confirmed", "attended", "no_show", "pending_payment"]),
        ),
      )
      .limit(1);
    if (!before) return { price: rules.firstVisitPrice, intro: true };
  }
  return s.dropInPrice === null ? null : { price: s.dropInPrice, intro: false };
}

async function entitlementProblem(
  tx: Executor,
  e: Entitlement,
  s: ClassSession,
  seats = 1,
  now = new Date(),
): Promise<string | null> {
  if (e.status !== "active") return "Oprávnění není aktivní.";
  if (seats > 1 && e.kind === "membership")
    return "Kamarádku můžeš vzít s permanentkou, vstupem zdarma, kreditem nebo jednorázově.";
  // a pass just for this class (Permanentka Reformer) is made for it
  if (e.kind === "pass" && !e.classTypeId && (await classRules(tx, s)).noPass)
    return "Permanentka na tuhle lekci neplatí.";
  if (e.classTypeId && e.classTypeId !== (await lessonOf(tx, s.classTypeId))) return "Platí jen na jinou lekci.";
  if (e.beforeHour !== null && pragueHour(s.startsAt) >= e.beforeHour) return `Platí jen na lekce začínající do ${e.beforeHour}:00.`;
  if (e.sameDayOnly && dateKey(s.startsAt) !== dateKey(now)) return "Platí jen v den lekce, když zbývá volné místo.";
  // a special class (guests, an event) is always paid for – no welcome lesson, card lesson or other free entry
  if (e.kind === "free" && s.noFreeEntry) return "Na tuhle speciální lekci vstup zdarma použít nejde.";
  // a free entry given for this very class counts even where intro entries don't; so does a Pošli to dál card's lesson where the class lets it
  if (e.kind === "free" && !e.classTypeId) {
    const rules = await classRules(tx, s);
    if (rules.noFreeEntry && !(rules.passCardEntry && (await isPassCardEntry(tx, e.id))))
      return "Úvodní vstup zdarma na tuhle lekci použít nejde.";
  }
  if (e.validFrom > s.startsAt) return `Platí až od ${formatDate(e.validFrom)}.`;
  if (e.validUntil <= s.startsAt) return "Na datum lekce už neplatí.";
  if (e.entriesTotal !== null) {
    const need = entriesFor(e, await classRules(tx, s), seats);
    if (e.entriesUsed + need > e.entriesTotal)
      return e.entriesUsed >= e.entriesTotal
        ? "Vyčerpané vstupy."
        : `Na tuhle lekci potřebuješ ${need} vstupy, zbývá ti ${e.entriesTotal - e.entriesUsed}.`;
  }
  if (e.weeklyLimit !== null) {
    const used = await weeklyUsage(tx, e.id, s);
    if (used >= e.weeklyLimit)
      return `Týdenní limit ${e.weeklyLimit} lekcí je vyčerpán.`;
  }
  return null;
}

/** Entitlements usable for classes (solarium minutes and massage passes are not). */
type ClassKind = Exclude<Entitlement["kind"], "solarium" | "massage_pass">;
const methodForKind = {
  membership: "membership",
  pass: "pass",
  free: "free",
} as const satisfies Record<ClassKind, Method>;
const isClassKind = (k: Entitlement["kind"]): k is ClassKind =>
  k !== "solarium" && k !== "massage_pass";

/** All ways the client could pay for the session, best first. */
export async function bookingOptions(
  tx: Executor,
  userId: string,
  s: ClassSession,
  seats = 1,
  now = new Date(),
): Promise<BookingOption[]> {
  if (s.isFree) {
    return [
      {
        method: "free_class",
        label: "Lekce zdarma",
        detail: seats > 1 ? "Tahle lekce je zdarma pro tebe i kamarádku." : "Tahle lekce je pro všechny zdarma.",
      },
    ];
  }

  const opts: BookingOption[] = [];
  // a class paid only by card or transfer (a charity class): no membership, pass, free entry or credit
  const ents = s.dropInOnly ? [] : await tx
    .select()
    .from(entitlements)
    .where(
      and(
        eq(entitlements.userId, userId),
        eq(entitlements.status, "active"),
        ne(entitlements.kind, "solarium"),
        lte(entitlements.validFrom, s.startsAt),
        gt(entitlements.validUntil, s.startsAt),
      ),
    )
    .orderBy(asc(entitlements.validUntil));

  const rules = await classRules(tx, s);
  const rank: Record<ClassKind, number> = { membership: 0, pass: 1, free: 2 };
  // entries tied to another class (e.g. a free Reformer entry) aren't offered here at all
  const classEnts = ents.flatMap((e) =>
    isClassKind(e.kind) && (!e.classTypeId || e.classTypeId === lessonIn(rules, s)) ? [{ ...e, kind: e.kind }] : [],
  );
  // one just for this class (a Reformer gift or pass) goes first – it costs no surcharge
  const order = (e: (typeof classEnts)[number]) => (e.classTypeId ? -1 : rank[e.kind]);
  classEnts.sort((a, b) => order(a) - order(b));
  const [credit] = await tx.select({ creditBalance: users.creditBalance, creditExpiresAt: users.creditExpiresAt }).from(users).where(eq(users.id, userId));
  for (const e of classEnts) {
    const problem = await entitlementProblem(tx, e, s, seats, now);
    const need = entriesFor(e, rules, seats);
    const left =
      e.entriesTotal === null
        ? "neomezeně"
        : `zbývá ${e.entriesTotal - e.entriesUsed} z ${e.entriesTotal}` +
          (need > 1 ? ` · strhnou se ${need} vstupy` : "");
    let extra = surchargeFor(methodForKind[e.kind], rules, s, seats, e);
    let included = "";
    if (e.kind === "membership" && extra > 0) {
      const n = await includedLeft(tx, e, s, rules);
      const weight = weightOf(rules);
      if (n !== null && n >= weight) {
        extra = 0;
        included = ` · v ceně členství${weight > 1 ? ` (počítá se za ${weight} lekce)` : ""}, ${includedNote(n, s)}`;
      } else if (n === 0) included = ", lekce v ceně na tento měsíc jsou vyčerpané";
      else if (n !== null) included = `, tahle lekce se počítá za ${weight} lekce v ceně a ${includedNote(n, s)}`;
    }
    opts.push({
      method: methodForKind[e.kind],
      entitlementId: e.id,
      label: e.name,
      detail: extra
        ? `${left} · doplatek ${formatPrice(extra)} (${credit && usableCredit(credit, now) >= surchargeCredits(extra) ? `strhneme z kreditu, ${creditsLabel(surchargeCredits(extra))}` : "kartou nebo převodem"})${included}`
        : left + included,
      ...(problem ? { disabled: problem } : {}),
    });
  }

  const [u] = await tx
    .select({ balance: users.creditBalance, creditExpiresAt: users.creditExpiresAt })
    .from(users)
    .where(eq(users.id, userId));
  const balance = u?.balance ?? 0;
  const expired = !!u && creditExpired(u);
  const cost = s.creditCost * seats;
  // a class credits don't pay for (Reformer special): members with the surcharge, the others pay by card or transfer
  if (!s.dropInOnly && !rules.noCredits) opts.push({
    method: "credits",
    label: `Zaplatit kreditem (${creditsLabel(cost)}${seats > 1 ? " za obě místa" : ""})`,
    detail: `Na účtu máš ${creditsLabel(balance)}.`,
    ...(expired
      ? { disabled: "Platnost kreditu vypršela." }
      : balance < cost
        ? { disabled: "Nedostatek kreditu." }
        : {}),
  });

  if (seats > 1) {
    const duo = await duoDropInPriceFor(tx, userId, s, rules);
    if (duo !== null)
      opts.push({
        method: "drop_in",
        label: `Jednorázově pro dva ${formatPrice(duo)}`,
        detail: "Zaplatíš převodem.",
      });
    return opts;
  }
  // all lessons of the bundle (an event with more of them) for one price – before the single drop-in, it's the better deal;
  // members have them in the membership, nothing to pay
  const member = opts.some((o) => o.method === "membership" && !o.disabled);
  const bundle = member ? null : await bundleOption(tx, userId, s, now);
  if (bundle) opts.push(bundle);
  const dropIn = await dropInPriceFor(tx, userId, s, rules);
  if (dropIn) {
    opts.push({
      method: "drop_in",
      // next to the bundle it's clear this one is for the single lesson
      label: dropIn.intro ? `První lekce ${formatPrice(dropIn.price)}` : `${bundle ? "Jen tahle lekce" : "Jednorázový vstup"} ${formatPrice(dropIn.price)}`,
      detail: "Zaplatíš online kartou.",
    });
  }
  // cheaper than the regular drop-in only – a student's first lesson may already cost less
  if (rules.studentDropInPrice !== null && !s.dropInOnly && (!dropIn || rules.studentDropInPrice < dropIn.price)) {
    opts.push({
      method: "drop_in",
      student: true,
      label: `Studentský vstup ${formatPrice(rules.studentDropInPrice)}`,
      detail: "S ISIC nebo potvrzením o studiu.",
    });
  }
  return opts;
}

/** Picks the first option usable without the client's input (for waitlist / admin). */
function autoOption(opts: BookingOption[]) {
  return opts.find((o) => !o.disabled && o.method !== "drop_in");
}

/* -------------------------------------------------------------- charge */

export const DROP_IN_ONLY = "Tuhle lekci jde zaplatit jen kartou nebo převodem – členství, permanentky, kredity ani vstupy zdarma na ni neplatí.";
export const NO_CREDITS = "Kredity na tuhle lekci neplatí – zaplať kartou nebo převodem.";

async function charge(
  tx: Executor,
  booking: Booking,
  s: ClassSession,
  method: Method,
  entitlementId: string | undefined,
  now = new Date(),
) {
  let creditsCharged = 0;
  let entriesCharged = 0;
  let entId: string | null = null;
  let ent: Entitlement | null = null;
  if (s.dropInOnly && method !== "admin") throw new UserError(DROP_IN_ONLY);
  if (method === "credits" && (await classRules(tx, s)).noCredits) throw new UserError(NO_CREDITS);

  switch (method) {
    case "free_class":
      if (!s.isFree) throw new UserError("Tahle lekce není zdarma.");
      break;
    case "credits":
      creditsCharged = s.creditCost * booking.seats;
      await changeCredits(tx, {
        userId: booking.userId,
        delta: -creditsCharged,
        reason: "booking",
        bookingId: booking.id,
      });
      break;
    case "membership":
    case "pass":
    case "free": {
      if (!entitlementId) throw new UserError("Vyber permanentku.");
      const [e] = await tx
        .select()
        .from(entitlements)
        .where(eq(entitlements.id, entitlementId))
        .for("update");
      if (!e || e.userId !== booking.userId || !isClassKind(e.kind) || methodForKind[e.kind] !== method)
        throw new UserError("Permanentka nenalezena.");
      const problem = await entitlementProblem(tx, e, s, booking.seats, now);
      if (problem) throw new UserError(problem);
      if (e.entriesTotal !== null) {
        entriesCharged = entriesFor(e, await classRules(tx, s), booking.seats);
        await tx
          .update(entitlements)
          .set({ entriesUsed: e.entriesUsed + entriesCharged })
          .where(eq(entitlements.id, e.id));
      }
      entId = e.id;
      ent = e;
      break;
    }
    case "admin":
      break;
    case "drop_in":
      throw new Error("drop_in is charged through an order");
  }

  const rules = await classRules(tx, s);
  let surcharge = surchargeFor(method, rules, s, booking.seats, ent);
  // lessons included in the membership (e.g. 4× Reformer a month) need no surcharge
  if (surcharge > 0 && method === "membership" && ent && ((await includedLeft(tx, ent, s, rules, booking.id)) ?? 0) >= weightOf(rules)) surcharge = 0;
  // credit on the account (bought for surcharges) pays it right away – no transfer, no VS; 1 Kč = 1 kredit
  let surchargePaidAt: Date | null = null;
  if (surcharge > 0) {
    const [u] = await tx.select({ creditBalance: users.creditBalance, creditExpiresAt: users.creditExpiresAt }).from(users).where(eq(users.id, booking.userId));
    if (u && usableCredit(u, now) >= surchargeCredits(surcharge)) {
      await changeCredits(tx, {
        userId: booking.userId,
        delta: -surchargeCredits(surcharge),
        reason: "booking",
        bookingId: booking.id,
        note: `Doplatek ${formatPrice(surcharge)} zaplacen z kreditu`,
      });
      surchargePaidAt = now;
    }
  }
  await tx
    .update(bookings)
    .set({
      creditsCharged,
      entriesCharged,
      entitlementId: entId,
      method,
      surcharge,
      surchargePaidAt,
    })
    .where(eq(bookings.id, booking.id));
}

/**
 * A lesson included in the membership was cancelled in time – the allowance
 * goes to the client's next unpaid surcharged booking of that month, if any.
 */
async function passIncludedOn(tx: Executor, b: Booking, s: ClassSession) {
  if (b.method !== "membership" || b.surcharge !== 0 || !b.entitlementId) return;
  const [e] = await tx.select().from(entitlements).where(eq(entitlements.id, b.entitlementId));
  if (!e?.includedClassTypeId) return;
  const rules = await classRules(tx, s);
  if (e.includedClassTypeId !== lessonIn(rules, s)) return;
  if (!memberSurchargeFor(rules, s)) return;
  const left = await includedLeft(tx, e, s, rules);
  if (!left) return;
  const month = dateKey(s.startsAt).slice(0, 7);
  const [next] = await tx
    .select({ id: bookings.id, userId: bookings.userId, surcharge: bookings.surcharge, surchargePaidAt: bookings.surchargePaidAt })
    .from(bookings)
    .innerJoin(classSessions, eq(bookings.sessionId, classSessions.id))
    .innerJoin(classTypes, eq(classSessions.classTypeId, classTypes.id))
    .where(
      and(
        eq(bookings.entitlementId, e.id),
        eq(bookings.status, "confirmed"),
        gt(bookings.surcharge, 0),
        inArray(classSessions.classTypeId, await classesOfLesson(tx, e.includedClassTypeId)),
        // a lesson for two needs two of them
        lte(classTypes.countsAsLessons, left),
        ne(classSessions.status, "cancelled"),
        gte(classSessions.startsAt, pragueLocalToDate(`${month}-01T00:00`)),
        lt(classSessions.startsAt, pragueLocalToDate(`${shiftPeriod(month, 1)}-01T00:00`)),
      ),
    )
    // an unpaid surcharge first (nothing to give back), else the paid one comes back as credit
    .orderBy(sql`${bookings.surchargePaidAt} is not null`, asc(classSessions.startsAt))
    .limit(1);
  if (!next) return;
  await tx.update(bookings).set({ surcharge: 0, surchargePaidAt: null }).where(eq(bookings.id, next.id));
  if (next.surchargePaidAt)
    await changeCredits(tx, {
      userId: next.userId,
      delta: Math.round(next.surcharge / 100),
      reason: "refund",
      bookingId: next.id,
      note: `Lekce v ceně členství uvolněná zrušením – doplatek ${formatPrice(next.surcharge)} vrácen jako kredit`,
    });
  await callOffSurcharge(tx, next.id);
}

/** Gives back whatever the booking cost. */
async function refund(tx: Executor, b: Booking, s: ClassSession, note: string) {
  switch (b.method) {
    case "credits":
      if (b.creditsCharged > 0)
        await changeCredits(tx, {
          userId: b.userId,
          delta: b.creditsCharged,
          reason: "refund",
          bookingId: b.id,
          note,
        });
      break;
    case "drop_in": {
      const [o] = b.orderId ? await tx.select().from(orders).where(eq(orders.id, b.orderId)) : [];
      // Not paid (bank transfer pending, order deleted at reception) – nothing comes back, the payment is called off.
      if (!o || o.status !== "paid") {
        if (o?.status === "pending") await tx.update(orders).set({ status: "cancelled" }).where(eq(orders.id, o.id));
        break;
      }
      // What was paid comes back as credit – never more than the class costs (a free first visit gives nothing);
      // a bundle's lesson gets back its share of the bundle price.
      const credit = dropInCredit(await orderShare(tx, o), s.creditCost, b.seats);
      if (credit > 0)
        await changeCredits(tx, {
          userId: b.userId,
          delta: credit,
          reason: "refund",
          bookingId: b.id,
          note: `${note} (jednorázový vstup vrácen jako kredit)`,
        });
      break;
    }
    case "pass":
    case "free":
    case "membership": {
      if (!b.entitlementId) break;
      const [e] = await tx
        .select()
        .from(entitlements)
        .where(eq(entitlements.id, b.entitlementId))
        .for("update");
      if (e && e.entriesTotal !== null && e.entriesUsed > 0) {
        // older bookings didn't record it – those always took one entry
        const back = Math.min(e.entriesUsed, b.entriesCharged || 1);
        await tx
          .update(entitlements)
          .set({ entriesUsed: e.entriesUsed - back })
          .where(eq(entitlements.id, e.id));
      }
      break;
    }
    default:
      break;
  }
  // the member's / pass holder's surcharge paid on top (Reformer…) comes back as credit, 1 Kč = 1 kredit
  if (b.surcharge > 0 && b.surchargePaidAt)
    await changeCredits(tx, {
      userId: b.userId,
      delta: Math.round(b.surcharge / 100),
      reason: "refund",
      bookingId: b.id,
      note: `${note} (doplatek ${formatPrice(b.surcharge)} vrácen jako kredit)`,
    });
  await callOffSurcharge(tx, b.id);
}

/**
 * Reception marks a surcharge paid at the desk (the online payment is then
 * called off) or takes its own mark back – a surcharge paid by card or
 * transfer can only be undone by deleting that order.
 */
export async function setSurchargePaid(db: DB, input: { bookingId: string; paid: boolean; isAdmin: boolean }, now = new Date()) {
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, input.bookingId)).for("update");
    if (!b || b.surcharge === 0) throw new UserError("Rezervace nemá doplatek.");
    if (input.paid) {
      if (b.surchargePaidAt) return;
      await tx.update(bookings).set({ surchargePaidAt: now }).where(eq(bookings.id, b.id));
      await callOffSurcharge(tx, b.id);
      return;
    }
    if (!b.surchargePaidAt) return;
    if (!input.isAdmin) throw new UserError("Zaplacení doplatku může vrátit jen administrátor/ka.");
    const [online] = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.kind, "surcharge"), eq(orders.bookingId, b.id), eq(orders.status, "paid")));
    if (online) throw new UserError("Doplatek je zaplacený kartou nebo převodem – vrátit se dá jen smazáním té platby v Platby a objednávky.");
    await tx.update(bookings).set({ surchargePaidAt: null }).where(eq(bookings.id, b.id));
  });
}

/** Credits a surcharge costs when paid from the client's credit – 1 Kč = 1 kredit, as it comes back on a cancel. */
export const surchargeCredits = (surcharge: number) => Math.round(surcharge / 100);

/** Credit the client can pay a surcharge with right now (0 when it has run out). */
export const usableCredit = (u: { creditBalance: number; creditExpiresAt: Date | null }, now = new Date()) =>
  creditExpired(u, now) ? 0 : u.creditBalance;

/**
 * A member / pass holder pays the surcharge from their credit (or reception does it
 * for them): the credit goes down, the surcharge is paid and an open card / transfer
 * payment of it is called off. `userId` = only the client's own booking.
 */
export async function paySurchargeWithCredits(db: DB, input: { bookingId: string; userId?: string; actorId?: string }, now = new Date()) {
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, input.bookingId)).for("update");
    if (!b || (input.userId && b.userId !== input.userId)) throw new UserError("Rezervace nenalezena.");
    if (!["confirmed", "attended", "no_show"].includes(b.status)) throw new UserError("Rezervace je zrušená.");
    const [paidOrder] = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.bookingId, b.id), eq(orders.kind, "surcharge"), eq(orders.status, "paid")));
    if (b.surcharge <= 0) throw new UserError("K téhle rezervaci se nic nedoplácí.");
    if (b.surchargePaidAt || paidOrder) throw new UserError("Doplatek už je zaplacený.");
    const credits = surchargeCredits(b.surcharge);
    await changeCredits(tx, {
      userId: b.userId,
      delta: -credits,
      reason: "booking",
      bookingId: b.id,
      note: `Doplatek ${formatPrice(b.surcharge)} zaplacen z kreditu`,
      createdBy: input.actorId ?? null,
    });
    await tx.update(bookings).set({ surchargePaidAt: now }).where(eq(bookings.id, b.id));
    await callOffSurcharge(tx, b.id);
    return { booking: b, credits };
  });
}

/** A surcharge not paid yet is called off – nothing is owed for a cancelled class. */
async function callOffSurcharge(tx: Executor, bookingId: string) {
  await tx
    .update(orders)
    .set({ status: "cancelled" })
    .where(and(eq(orders.kind, "surcharge"), eq(orders.bookingId, bookingId), eq(orders.status, "pending")));
}

/* ------------------------------------------------------------ commands */

export type BookInput = {
  userId: string;
  sessionId: string;
  method: Method;
  entitlementId?: string;
  /** Drop-in paid by bank transfer: the place waits for the payment until transferDeadline. */
  payLater?: boolean;
  /** Without a card gateway a last-minute transfer still holds the place until the class starts. */
  cardAvailable?: boolean;
  /** A friend without an account coming along (+1) – takes a second spot. */
  guestName?: string;
  /** drop_in at the student price… */
  student?: boolean;
  /** …which a client not verified yet confirms she studies for (undefined = reception) */
  studentConfirmed?: boolean;
  /** drop_in for every lesson of the session's bundle – one order at the bundle price */
  bundle?: boolean;
};

/** Zmražení členství: no classes in the member's frozen week. */
async function assertNotOnVacation(tx: Executor, userId: string, s: Pick<ClassSession, "startsAt">) {
  const day = dateKey(s.startsAt);
  const [v] = await tx
    .select()
    .from(vacations)
    .where(and(eq(vacations.userId, userId), isNull(vacations.cancelledAt), lte(vacations.startsOn, day), gte(vacations.endsOn, day)))
    .limit(1);
  if (v)
    throw new UserError(
      `Máš zmražené členství (${vacationLabel(v.startsOn, v.endsOn)}) – v tom týdnu se na lekce přihlásit nejde. Změnily se plány? Do začátku zmražení ho zrušíš v Můj účet, potom nám napiš.`,
    );
}

export async function bookSession(db: DB, input: BookInput, now = new Date()) {
  return db.transaction(async (tx) => {
    const cfg = await getSettings(tx);
    if (input.bundle) await lockBundle(tx, input.sessionId);
    const s = await lockSession(tx, input.sessionId);
    await assertNotOnVacation(tx, input.userId, s);
    await expireStalePending(tx, now, s.id);

    const window = (await viewerWindows(tx, cfg, input.userId, now)).forSession(s);
    const occupied = await occupancy(tx, s.id);
    const cap = await capacityFor(tx, s, input.userId, now);
    const state = sessionState({ ...s, capacity: cap.capacity }, occupied, cfg, now, window);
    if (state === "full")
      throw new UserError(
        cap.held && cap.releaseAt && occupied < s.capacity ? heldMessage(cap.held, cap.releaseAt) : "Lekce je plná – můžeš se zapsat do pořadníku.",
      );
    if (state !== "bookable") throw new UserError(stateMessage[state]);
    if (input.method === "admin") throw new UserError("Nepovolená platba.");
    const guestName = input.guestName?.trim().slice(0, 80) || null;
    const seats = guestName ? 2 : 1;
    if (guestName && !guestAllowed(s))
      throw new UserError("Na individuální lekci kamarádku vzít nejde.");
    if (occupied + seats > cap.capacity)
      throw new UserError("Pro dva už tu není místo – zbývá jen jedno.");
    if (s.isFree !== (input.method === "free_class"))
      throw new UserError("Zvol prosím jiný způsob platby.");

    const existing = await activeBooking(tx, input.userId, s.id);
    if (existing?.status === "waitlist") {
      await tx
        .update(bookings)
        .set({ status: "cancelled", cancelledAt: now })
        .where(eq(bookings.id, existing.id));
    } else if (existing) {
      throw new UserError("Na tuhle lekci už jsi přihlášená/ý.");
    }

    if (input.method === "drop_in" && input.bundle) {
      if (guestName || input.student) throw new UserError("Balíček lekcí je jen pro tebe – kamarádka i studentský vstup se platí zvlášť.");
      return bookBundle(tx, cfg, input, s, now);
    }
    if (input.method === "drop_in") {
      const rules = await classRules(tx, s);
      const student = !!input.student && !guestName;
      if (student) {
        if (rules.studentDropInPrice === null || s.dropInOnly) throw new UserError("Na tuhle lekci studentský vstup není.");
        const [u] = await tx.select({ studentUntil: users.studentUntil }).from(users).where(eq(users.id, input.userId));
        if (input.studentConfirmed === false && !isStudent(u, now))
          throw new UserError("Studentský vstup: potvrď prosím, že studuješ. ISIC nebo potvrzení o studiu pak ukážeš ve studiu.");
      }
      const dropIn = student
        ? { price: rules.studentDropInPrice!, intro: false }
        : guestName
          ? await duoDropInPriceFor(tx, input.userId, s, rules).then((price) => price === null ? null : { price, intro: false })
          : await dropInPriceFor(tx, input.userId, s, rules);
      if (!dropIn) throw new UserError("Na tuto lekci nelze koupit jednorázový vstup.");
      // the place is the client's only once paid – until then it's held: a short while
      // for a card, for a transfer until the deadline (reception confirms it by hand)
      let expiresAt = new Date(now.getTime() + cfg.pendingPaymentMinutes * MIN);
      if (input.payLater) {
        const until = transferDeadline(cfg, s, now);
        if (!until && input.cardAvailable !== false) throw new UserError(transferTooLate(cfg, s));
        expiresAt = until ?? s.startsAt;
      }
      const free = dropIn.price === 0;
      const [order] = await tx
        .insert(orders)
        .values({
          userId: input.userId,
          kind: "drop_in",
          sessionId: s.id,
          description: guestName ? "Jednorázový vstup pro dva" : student ? "Studentský vstup" : dropIn.intro ? "První lekce" : "Jednorázový vstup",
          amount: dropIn.price,
          // the "pay within 24 h" counts from here
          createdAt: now,
          ...(free ? { status: "paid" as const, provider: "free", paidAt: now } : { provider: "pending", expiresAt }),
        })
        .returning();
      const [booking] = await tx
        .insert(bookings)
        .values({
          userId: input.userId,
          sessionId: s.id,
          status: free ? "confirmed" : "pending_payment",
          method: "drop_in",
          orderId: order.id,
          guestName,
          seats,
        })
        .returning();
      return { booking, order };
    }

    const [booking] = await tx
      .insert(bookings)
      .values({
        userId: input.userId,
        sessionId: s.id,
        status: "confirmed",
        method: input.method,
        guestName,
        seats,
      })
      .returning();
    await charge(tx, booking, s, input.method, input.entitlementId, now);
    return { booking, order: null };
  });
}

export const stateMessage: Record<SessionState, string> = {
  bookable: "Volno",
  full: "Lekce je plná.",
  past: "Lekce už proběhla.",
  cancelled: "Lekce byla zrušena.",
  not_open: "Rezervace na tuto lekci ještě nejsou otevřené.",
  closed: "Rezervace na tuto lekci jsou už uzavřené.",
};

/** A class paid only by card or transfer has no waitlist: a freed place can't be paid for automatically. */
export const WAITLIST_DROP_IN_ONLY = "Na tuhle lekci pořadník není – platí se jen kartou nebo převodem. Když někdo zruší, místo se v rozvrhu zase objeví a můžeš si ho hned zarezervovat.";

export async function joinWaitlist(
  db: DB,
  input: { userId: string; sessionId: string },
  now = new Date(),
) {
  return db.transaction(async (tx) => {
    const cfg = await getSettings(tx);
    const s = await lockSession(tx, input.sessionId);
    await assertNotOnVacation(tx, input.userId, s);
    await expireStalePending(tx, now, s.id);
    const window = (await viewerWindows(tx, cfg, input.userId, now)).forSession(s);
    const cap = await capacityFor(tx, s, input.userId, now);
    const state = sessionState({ ...s, capacity: cap.capacity }, await occupancy(tx, s.id), cfg, now, window);
    if (state === "bookable")
      throw new UserError("Na lekci je volné místo – rezervuj rovnou.");
    if (state !== "full") throw new UserError(stateMessage[state]);
    if (s.dropInOnly) throw new UserError(WAITLIST_DROP_IN_ONLY);
    if (await activeBooking(tx, input.userId, s.id))
      throw new UserError("Na tuhle lekci už jsi přihlášená/ý.");
    const [b] = await tx
      .insert(bookings)
      .values({ userId: input.userId, sessionId: s.id, status: "waitlist" })
      .returning();
    return b;
  });
}

/**
 * The waitlist in the order it is served: clients with an active membership
 * at the time of the class first (the membership perk), then everyone else;
 * within each group whoever joined earlier.
 */
export async function waitlistQueue(tx: Executor, s: ClassSession) {
  const waiting = await tx
    .select()
    .from(bookings)
    .where(and(eq(bookings.sessionId, s.id), eq(bookings.status, "waitlist")))
    .orderBy(asc(bookings.createdAt));
  if (!waiting.length) return waiting;
  const members = await membersAt(tx, waiting.map((w) => w.userId), s.startsAt);
  // a membership with this class included (Členství Reformer) goes first – the priority perk
  const tier = new Set(await includedMemberships(tx, [...members], s));
  const rank = (userId: string) => (tier.has(userId) ? 2 : members.has(userId) ? 1 : 0);
  // stable sort keeps the join order inside each group
  return [...waiting].sort((a, b) => rank(b.userId) - rank(a.userId));
}

/** Fills free spots from the waitlist, charging each client automatically. */
async function promoteWaitlist(tx: Executor, s: ClassSession, now: Date) {
  const promoted: Booking[] = [];
  if (s.status !== "scheduled" || s.startsAt <= now) return promoted;

  const waiting = await waitlistQueue(tx, s);

  let free = s.capacity - (await occupancy(tx, s.id));
  for (const w of waiting) {
    if (free <= 0) break;
    // a place held for non-members waits for one of them (or for its release)
    const { held } = await nonMemberHold(tx, s, now);
    if (held > 0 && free <= held && (await membersAt(tx, [w.userId], s.startsAt)).has(w.userId)) continue;
    const opt = autoOption(await bookingOptions(tx, w.userId, s));
    if (!opt) continue;
    await tx
      .update(bookings)
      .set({ status: "confirmed" })
      .where(eq(bookings.id, w.id));
    await charge(tx, w, s, opt.method, opt.entitlementId);
    promoted.push({ ...w, status: "confirmed", method: opt.method });
    free--;
  }
  return promoted;
}

/** Moves the waitlist up now (e.g. when places held for non-members are released). */
export async function fillFromWaitlist(db: DB, sessionId: string, now = new Date()) {
  return db.transaction(async (tx) => promoteWaitlist(tx, await lockSession(tx, sessionId), now));
}

/** Upcoming classes whose places for non-members are already released and that still have a waitlist. */
export async function releasedHoldsWithWaitlist(db: Executor, now = new Date()) {
  const rows = await db
    .select({ id: classSessions.id, startsAt: classSessions.startsAt, hours: classTypes.nonMemberReleaseHours })
    .from(classSessions)
    .innerJoin(classTypes, eq(classSessions.classTypeId, classTypes.id))
    .where(
      and(
        eq(classSessions.status, "scheduled"),
        gt(classSessions.startsAt, now),
        lt(classSessions.startsAt, new Date(now.getTime() + 60 * DAY)),
        gt(classTypes.nonMemberSeats, 0),
        sql`exists (select 1 from ${bookings} b where b.session_id = ${classSessions.id} and b.status = 'waitlist')`,
      ),
    );
  return rows.filter((r) => r.startsAt.getTime() - r.hours * HOUR <= now.getTime()).map((r) => r.id);
}

export async function cancelBooking(
  db: DB,
  input: {
    bookingId: string;
    actorId: string;
    isAdmin?: boolean;
    /** Admin override – refund even after the free-cancellation window. */
    refund?: boolean;
    /** An instructor, not an admin: no refunds once the class has started. */
    instructor?: boolean;
  },
  now = new Date(),
) {
  return db.transaction(async (tx) => {
    const cfg = await getSettings(tx);
    const [b] = await tx
      .select()
      .from(bookings)
      .where(eq(bookings.id, input.bookingId))
      .for("update");
    if (!b || (!input.isAdmin && b.userId !== input.actorId))
      throw new UserError("Rezervace nenalezena.");
    if (b.status === "cancelled") throw new UserError("Rezervace už je zrušená.");
    // an unpaid bundle lets go of all its lessons – locked in one order, like when it was booked
    if (b.status === "pending_payment" && b.orderId) await lockOrderSessions(tx, b.orderId);
    const s = await lockSession(tx, b.sessionId);
    if (!input.isAdmin && s.startsAt <= now)
      throw new UserError("Lekce už začala, rezervaci nelze zrušit.");
    if (!input.isAdmin && (b.status === "attended" || b.status === "no_show"))
      throw new UserError("Rezervaci už nelze zrušit.");
    if (input.instructor && input.refund && (s.startsAt <= now || b.status === "attended" || b.status === "no_show"))
      throw new UserError("Vrátit vstup po začátku lekce může jen administrátor/ka.");

    const late = isLateCancel(s, await cancellationHoursFor(tx, s, cfg), now);
    let refunded = false;
    let released: Booking[] = [];

    if (b.status === "pending_payment" && b.orderId) {
      released = await callOffDropIn(tx, b.orderId, b.id, now);
    } else if (b.status !== "waitlist") {
      refunded = input.isAdmin ? (input.refund ?? true) : !late;
      // a late cancel keeps what was paid (entry, surcharge) – an unpaid surcharge is just called off
      if (refunded) await refund(tx, b, s, "Storno rezervace");
      else await callOffSurcharge(tx, b.id);
    }

    await tx
      .update(bookings)
      .set({
        status: "cancelled",
        cancelledAt: now,
        lateCancel: b.status === "confirmed" && late && !refunded,
      })
      .where(eq(bookings.id, b.id));
    if (refunded) await passIncludedOn(tx, b, s);

    const promoted =
      b.status === "waitlist" ? [] : await promoteWaitlist(tx, s, now);
    // the other lessons of the unpaid bundle came free too
    for (const r of released) promoted.push(...(await promoteWaitlist(tx, await lockSession(tx, r.sessionId), now)));
    return { booking: b, session: s, refunded, late, promoted, released };
  });
}

/**
 * Staff keeps spots on a class for themselves (e.g. 10 places for their own guests).
 * Setting the same session again changes the number; 0 releases the spots
 * and lets the waitlist move up.
 */
export async function holdSeats(
  db: DB,
  input: { sessionId: string; userId: string; seats: number; note?: string },
  now = new Date(),
) {
  return db.transaction(async (tx) => {
    const s = await lockSession(tx, input.sessionId);
    if (s.status === "cancelled") throw new UserError("Lekce je zrušená.");
    const seats = Math.floor(input.seats);
    if (!(seats >= 0) || seats > 200) throw new UserError("Zadej počet míst.");
    const existing = await activeBooking(tx, input.userId, s.id);
    if (existing && !existing.isHold)
      throw new UserError("Na lekci už jsi přihlášená jako klientka – zruš tu rezervaci, nebo místa drž přes jiný účet.");
    const note = input.note?.trim().slice(0, 80) || null;

    if (seats === 0) {
      if (!existing) throw new UserError("Na téhle lekci žádná místa nedržíš.");
      await tx.update(bookings).set({ status: "cancelled", cancelledAt: now }).where(eq(bookings.id, existing.id));
      const promoted = await promoteWaitlist(tx, s, now);
      return { booking: null, promoted };
    }

    const free = s.capacity - ((await occupancy(tx, s.id)) - (existing?.seats ?? 0));
    if (seats > free)
      throw new UserError(free > 0 ? `Volných míst je jen ${free}.` : "Lekce je plná.");

    let booking: Booking;
    if (existing) {
      [booking] = await tx.update(bookings).set({ seats, guestName: note }).where(eq(bookings.id, existing.id)).returning();
    } else {
      [booking] = await tx
        .insert(bookings)
        .values({ userId: input.userId, sessionId: s.id, status: "confirmed", method: "admin", seats, guestName: note, isHold: true })
        .returning();
    }
    // fewer spots held than before → others on the waitlist can move up
    const promoted = existing && existing.seats > seats ? await promoteWaitlist(tx, s, now) : [];
    return { booking, promoted };
  });
}

/** For loops cancelling a client's bookings one by one: cancelling an unpaid bundle's lesson takes its other lessons along. */
export async function alreadyCancelled(db: Executor, bookingId: string) {
  const [b] = await db.select({ status: bookings.status }).from(bookings).where(eq(bookings.id, bookingId));
  return !b || b.status === "cancelled";
}

/** Studio cancels a class – everyone gets their entry back. */
export async function cancelSession(db: DB, sessionId: string, now = new Date()) {
  return db.transaction(async (tx) => {
    const s = await lockSession(tx, sessionId);
    if (s.status === "cancelled") throw new UserError("Lekce už je zrušená.");
    await tx
      .update(classSessions)
      .set({ status: "cancelled" })
      .where(eq(classSessions.id, s.id));

    const affected = await tx
      .select()
      .from(bookings)
      .where(and(eq(bookings.sessionId, s.id), ne(bookings.status, "cancelled")))
      .for("update");
    const released: Booking[] = [];
    for (const b of affected) {
      if (b.status === "pending_payment" && b.orderId) {
        // an unpaid bundle goes as a whole – its other lessons' places come free
        released.push(...(await callOffDropIn(tx, b.orderId, b.id, now)));
      } else if (b.status !== "waitlist") {
        await refund(tx, b, s, "Lekce zrušena studiem");
      }
      await tx
        .update(bookings)
        .set({ status: "cancelled", cancelledAt: now })
        .where(eq(bookings.id, b.id));
      // a lesson included in the membership isn't lost – it goes to the next surcharged one that month
      if (b.status === "confirmed") await passIncludedOn(tx, b, s);
    }
    return { session: s, affected, released };
  });
}

/** Reception adds a client – may overbook. `auto` charges like a normal booking. */
/** How reception pays for a booking it makes: pick automatically, don't charge, or a chosen option. */
export type AdminPay = "auto" | "admin" | { method: Method; entitlementId?: string };

/**
 * Reception changes how a booking is paid – e.g. a drop-in waiting for a transfer → the membership
 * the client has just bought. What it cost comes back as on an in-time cancel (entry, credit, an
 * unpaid transfer called off), then the new payment is charged – in one go, so the place stays the
 * client's and the waitlist doesn't move. When the new one can't be charged, nothing changes.
 */
export async function changeBookingPayment(
  db: DB,
  input: { bookingId: string; pay: Exclude<AdminPay, "auto">; isAdmin: boolean },
  now = new Date(),
) {
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, input.bookingId)).for("update");
    if (!b || b.isHold) throw new UserError("Rezervace nenalezena.");
    if (!["pending_payment", "confirmed", "attended", "no_show"].includes(b.status)) throw new UserError("Platbu jde změnit jen u platné rezervace.");
    const s = await lockSession(tx, b.sessionId);
    if (!input.isAdmin && s.startsAt <= now) throw new UserError("Po začátku lekce může platbu změnit jen administrátor/ka.");
    const pay = input.pay;
    if (pay === "admin" && !input.isAdmin) throw new UserError("Bez platby může klienta přidat jen administrátor.");
    const method: Method = pay === "admin" ? "admin" : pay.method;
    const entitlementId = pay === "admin" ? undefined : pay.entitlementId;
    if (method === "drop_in") throw new UserError("Vyber, z čeho se má strhnout.");
    if (method === b.method && (entitlementId ?? null) === b.entitlementId) throw new UserError("Rezervace už je placená takhle.");
    if (b.method === "drop_in" && b.orderId && (await unpaidBundle(tx, b.orderId)))
      throw new UserError("Rezervace je v balíčku s další lekcí, který čeká na jednu platbu. Zruš nejdřív celou nezaplacenou platbu (u klienta v Platby) a lekce pak přidej znovu.");

    await refund(tx, b, s, "Změna platby");
    // the old payment is gone: no order (a transfer paid anyway comes back as credit), nothing charged
    const cleared = { status: b.status === "pending_payment" ? ("confirmed" as const) : b.status, orderId: null, entitlementId: null, creditsCharged: 0, entriesCharged: 0, surcharge: 0, surchargePaidAt: null };
    await tx.update(bookings).set(cleared).where(eq(bookings.id, b.id));
    await charge(tx, { ...b, ...cleared }, s, method, entitlementId, now);
    // a lesson included in the membership freed up – the next surcharged one that month gets it
    await passIncludedOn(tx, b, s);
    const [after] = await tx.select().from(bookings).where(eq(bookings.id, b.id));
    return { before: b, booking: after };
  });
}

export async function adminAddBooking(
  db: DB,
  input: {
    sessionId: string;
    userId: string;
    /** @deprecated use `pay` */
    mode?: "auto" | "admin";
    pay?: AdminPay;
    /** A friend coming along (+1) – takes a second spot and is charged too. */
    guestName?: string;
    /** An instructor at reception – may not add a client without payment, only an admin can */
    instructor?: boolean;
  },
  now = new Date(),
) {
  if ((input.pay ?? input.mode) === "admin" && input.instructor) throw new UserError("Bez platby může klienta přidat jen administrátor.");
  return db.transaction(async (tx) => {
    const s = await lockSession(tx, input.sessionId);
    if (s.status === "cancelled") throw new UserError("Lekce je zrušená.");
    const existing = await activeBooking(tx, input.userId, s.id);
    if (existing && existing.status !== "waitlist")
      throw new UserError("Klient už je na lekci přihlášen.");
    const guestName = input.guestName?.trim().slice(0, 80) || null;
    const seats = guestName ? 2 : 1;
    if (guestName && !guestAllowed(s)) throw new UserError("Na individuální lekci kamarádku přidat nejde.");

    const pay = input.pay ?? input.mode ?? "auto";
    let method: Method = "admin";
    let entitlementId: string | undefined;
    if (pay === "auto") {
      const opt = autoOption(await bookingOptions(tx, input.userId, s, seats));
      if (!opt)
        throw new UserError(
          s.dropInOnly
            ? "Tahle lekce se platí jen kartou nebo převodem – klient si ji zarezervuje sám/sama, nebo ho přidej bez platby."
            : guestName
            ? "Klient nemá čím zaplatit za dva (permanentka, vstupy zdarma nebo kredit)."
            : "Klient nemá čím zaplatit (kredit, permanentku ani členství).",
        );
      method = opt.method;
      entitlementId = opt.entitlementId;
    } else if (pay !== "admin") {
      if (pay.method === "drop_in" || pay.method === "admin") throw new UserError("Vyber, z čeho se má strhnout.");
      if (pay.method === "free_class" && !s.isFree) throw new UserError("Tahle lekce není zdarma.");
      method = pay.method;
      entitlementId = pay.entitlementId;
    }

    if (existing) {
      await tx
        .update(bookings)
        .set({ status: "cancelled", cancelledAt: now })
        .where(eq(bookings.id, existing.id));
    }
    const [booking] = await tx
      .insert(bookings)
      .values({ userId: input.userId, sessionId: s.id, status: "confirmed", method, guestName, seats })
      .returning();
    await charge(tx, booking, s, method, entitlementId);
    return booking;
  });
}

/** Attendance can be ticked from an hour before the class (people arrive early); "didn't come" only once it started. */
const ATTENDANCE_EARLY_MS = 60 * MIN;

export async function setAttendance(
  db: DB,
  bookingId: string,
  status: "attended" | "no_show" | "confirmed",
  now = new Date(),
) {
  const [row] = await db
    .select({ b: bookings, startsAt: classSessions.startsAt })
    .from(bookings)
    .innerJoin(classSessions, eq(bookings.sessionId, classSessions.id))
    .where(eq(bookings.id, bookingId));
  if (row && status === "attended" && row.startsAt.getTime() - ATTENDANCE_EARLY_MS > now.getTime())
    throw new UserError("Docházku jde zapsat nejdřív hodinu před lekcí.");
  if (row && status === "no_show" && row.startsAt > now) throw new UserError("„Nepřišel“ jde označit až po začátku lekce.");
  const [b] = await db
    .update(bookings)
    .set({ status })
    .where(
      and(
        eq(bookings.id, bookingId),
        inArray(bookings.status, ["confirmed", "attended", "no_show"]),
      ),
    )
    .returning();
  if (!b) throw new UserError("Rezervaci nelze upravit.");
  return { ...b, was: row?.b.status };
}

/** Everything the session detail page needs about one client and one class. */
export async function sessionForUser(
  db: DB,
  sessionId: string,
  userId: string | null,
  now = new Date(),
  /** 2 = the client wants to bring a friend (+1) */
  seats = 1,
) {
  const cfg = await getSettings(db);
  const [s] = await db
    .select()
    .from(classSessions)
    .where(eq(classSessions.id, sessionId));
  if (!s) return null;
  const occupied = await occupancy(db, s.id);
  const cancellationHours = await cancellationHoursFor(db, s, cfg);
  const window = (await viewerWindows(db, cfg, userId, now)).forSession(s);
  const cap = await capacityFor(db, s, userId, now);
  const state = sessionState({ ...s, capacity: cap.capacity }, occupied, cfg, now, window);
  // +1 only for group classes with two spots left
  const canBringFriend = guestAllowed(s) && cap.capacity - occupied >= 2;
  const withFriend = seats > 1 && canBringFriend;

  let myBooking: Booking | undefined;
  let waitlistPosition: number | null = null;
  let options: BookingOption[] = [];
  let unpaid: { id: string; createdAt: Date; expiresAt: Date | null; provider: string; payBy?: Date; overdue?: boolean; lessons?: number } | undefined;
  let lapsedPayBy: Date | null = null;
  const transferUntil = transferDeadline(cfg, s, now);
  if (userId) {
    myBooking = await activeBooking(db, userId, s.id);
    if (myBooking?.status === "waitlist") {
      const queue = await waitlistQueue(db, s);
      waitlistPosition = queue.findIndex((b) => b.id === myBooking!.id) + 1 || null;
    }
    if (state === "bookable" && (!myBooking || myBooking.status === "waitlist"))
      options = await bookingOptions(db, userId, s, withFriend ? 2 : 1);
    if (myBooking?.status === "pending_payment" && myBooking.orderId)
      [unpaid] = await db
        .select({ id: orders.id, createdAt: orders.createdAt, expiresAt: orders.expiresAt, provider: orders.provider })
        .from(orders)
        .where(and(eq(orders.id, myBooking.orderId), eq(orders.status, "pending")));
    if (unpaid?.provider === "transfer") {
      unpaid.payBy = transferPayBy(cfg, unpaid);
      unpaid.overdue = unpaid.payBy <= now;
    }
    // a bundle's payment holds places on more lessons – cancelling lets go of all of them
    if (unpaid) unpaid.lessons = (await orderLessons(db, [unpaid.id])).get(unpaid.id)?.length ?? 1;
    // an earlier drop-in here whose transfer didn't arrive in time – said on the page, not just by e-mail
    if (!myBooking || myBooking.status === "waitlist") {
      const [l] = await db
        .select({ createdAt: orders.createdAt, expiresAt: orders.expiresAt })
        .from(orders)
        .where(and(eq(orders.userId, userId), eq(orders.sessionId, s.id), eq(orders.kind, "drop_in"), eq(orders.provider, "transfer"), eq(orders.status, "expired")))
        .orderBy(desc(orders.expiresAt))
        .limit(1);
      lapsedPayBy = l ? transferPayBy(cfg, l) : null;
    }
  }
  const b = await bundleOf(db, s);
  return {
    session: s,
    /** the lessons booked together at one price (all of them, this one too) */
    bundle: b && { price: b.bundle.price, sessions: b.sessions.map((p) => ({ id: p.s.id, name: p.name, startsAt: p.s.startsAt })) },
    occupied,
    state,
    canBringFriend,
    withFriend,
    myBooking,
    /** the drop-in this client hasn't paid yet – and until when its place is held */
    unpaid,
    /** this client's drop-in here lapsed unpaid – it was to be paid by… (no booking now) */
    lapsedPayBy,
    waitlistPosition,
    options,
    /** a drop-in paid by transfer is to be paid by then; null = card only now (and why) */
    transferPayBy: transferUntil && transferPayBy(cfg, { createdAt: now, expiresAt: transferUntil }),
    /** …and that's the full "within 24 hours" (not cut short by the class being soon) */
    transferPayFull: !!transferUntil && transferUntil.getTime() >= now.getTime() + cfg.transferHoldHours * HOUR,
    transferTooLate: transferTooLate(cfg, s),
    lateCancel: isLateCancel(s, cancellationHours, now),
    cancellationHours,
    /** a member sees it full while the last place is kept for non-members – until then */
    heldForOthersUntil: cap.held > 0 && occupied < s.capacity ? cap.releaseAt : null,
    cfg,
    /** not_open: when this viewer can book; members' earlier start when they have a longer window */
    opensAt: bookingOpensAt(s, window),
    memberOpensAt:
      s.bookingOpensAt || sameWindow(windowOf(cfg, true), windowOf(cfg, false)) ? null : bookingOpensAt(s, windowOf(cfg, true)),
    isMemberWindow: !sameWindow(windowOf(cfg, true), windowOf(cfg, false)) && sameWindow(window, windowOf(cfg, true)),
  };
}
