import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, lte, max, ne, or } from "drizzle-orm";
import type { DB } from "@/db";
import {
  announcements,
  bookings,
  classSessions,
  classTypes,
  instructors,
  products,
} from "@/db/schema";
import { OCCUPYING, seatsTaken } from "@/domain/booking";
import { sessionName } from "./session-name";

export type ScheduleItem = Awaited<ReturnType<typeof listSessions>>[number];

/** Start of the latest class opened for booking early (brunch…) that lies beyond `from`; null when none. */
export async function lastEarlyOpenStart(db: DB, from: Date, now = new Date()) {
  const [r] = await db
    .select({ last: max(classSessions.startsAt) })
    .from(classSessions)
    .where(and(eq(classSessions.status, "scheduled"), lte(classSessions.bookingOpensAt, now), gte(classSessions.startsAt, from)));
  return r?.last ?? null;
}

/**
 * A lesson's own page: its classes in the next `days` days, plus later ones whose booking is open already
 * (an event such as Reformer special) – so they can be booked straight from the page.
 */
export async function upcomingForType(db: DB, classTypeId: string, now = new Date(), days = 21) {
  const soon = new Date(now.getTime() + days * 86_400_000);
  const early = await lastEarlyOpenStart(db, soon, now);
  const to = early && early >= soon ? new Date(early.getTime() + 1) : soon;
  return (await listSessions(db, now, to, { classTypeId, includeCancelled: false })).filter(
    (s) => s.startsAt < soon || (s.bookingOpensAt !== null && s.bookingOpensAt <= now),
  );
}

/**
 * Classes whose booking opened early (an event such as Reformer special), starting from `from` on –
 * the schedule shows them up front, so nobody has to click through weeks to find them.
 */
export async function earlyOpenSessions(db: DB, from: Date, now = new Date(), opts: { classTypeId?: string; userId?: string | null } = {}) {
  const last = await lastEarlyOpenStart(db, from, now);
  if (!last) return [];
  return (await listSessions(db, from, new Date(last.getTime() + 1), { ...opts, includeCancelled: false })).filter(
    (s) => s.bookingOpensAt !== null && s.bookingOpensAt <= now,
  );
}

/** Sessions in [from, to) with class, instructor, occupancy and my booking. */
export async function listSessions(
  db: DB,
  from: Date,
  to: Date,
  opts: { classTypeId?: string; userId?: string | null; includeCancelled?: boolean } = {},
) {
  const rows = await db
    .select({ s: classSessions, ct: classTypes, ins: instructors })
    .from(classSessions)
    .innerJoin(classTypes, eq(classSessions.classTypeId, classTypes.id))
    .leftJoin(instructors, eq(classSessions.instructorId, instructors.id))
    .where(
      and(
        gte(classSessions.startsAt, from),
        lt(classSessions.startsAt, to),
        opts.classTypeId ? eq(classSessions.classTypeId, opts.classTypeId) : undefined,
        opts.includeCancelled === false ? eq(classSessions.status, "scheduled") : undefined,
      ),
    )
    .orderBy(asc(classSessions.startsAt));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.s.id);

  const occ = await db
    .select({ id: bookings.sessionId, n: seatsTaken })
    .from(bookings)
    .where(and(inArray(bookings.sessionId, ids), inArray(bookings.status, [...OCCUPYING])))
    .groupBy(bookings.sessionId);
  const occMap = new Map(occ.map((o) => [o.id, o.n]));

  const mine = opts.userId
    ? await db
        .select({ id: bookings.sessionId, status: bookings.status })
        .from(bookings)
        .where(
          and(
            inArray(bookings.sessionId, ids),
            eq(bookings.userId, opts.userId),
            ne(bookings.status, "cancelled"),
          ),
        )
    : [];
  const mineMap = new Map(mine.map((m) => [m.id, m.status]));

  return rows.map((r) => ({
    ...r.s,
    classType: { ...r.ct, name: sessionName(r.s, r.ct) },
    instructor: r.ins,
    occupied: occMap.get(r.s.id) ?? 0,
    myStatus: mineMap.get(r.s.id) ?? null,
  }));
}

export async function sessionDetail(db: DB, id: string) {
  const [r] = await db
    .select({ s: classSessions, ct: classTypes, ins: instructors })
    .from(classSessions)
    .innerJoin(classTypes, eq(classSessions.classTypeId, classTypes.id))
    .leftJoin(instructors, eq(classSessions.instructorId, instructors.id))
    .where(eq(classSessions.id, id));
  return r ? { ...r, ct: { ...r.ct, name: sessionName(r.s, r.ct) } } : null;
}

export const activeClassTypes = (db: DB) =>
  db.select().from(classTypes).where(eq(classTypes.isActive, true)).orderBy(asc(classTypes.sortOrder), asc(classTypes.name));

export const activeInstructors = (db: DB) =>
  db.select().from(instructors).where(eq(instructors.isActive, true)).orderBy(asc(instructors.sortOrder), asc(instructors.name));

/** Within its sale dates (a price list for next year is shown, but sold from 1 January – or earlier in presale). */
export const onSaleNow = (now = new Date()) =>
  and(
    or(isNull(products.saleFrom), lte(products.saleFrom, now), lte(products.presaleFrom, now)),
    or(isNull(products.saleUntil), gt(products.saleUntil, now)),
  );

/** The price list as on sale today. */
export const activeProducts = (db: DB, now = new Date()) =>
  db
    .select()
    .from(products)
    .where(and(eq(products.isActive, true), eq(products.linkOnly, false), onSaleNow(now)))
    .orderBy(asc(products.sortOrder), asc(products.price));

/** Everything in the price lists, this year's and next year's (Ceník page). */
export const priceListProducts = (db: DB) =>
  db
    .select()
    .from(products)
    .where(and(eq(products.isActive, true), eq(products.linkOnly, false)))
    .orderBy(asc(products.sortOrder), asc(products.price));

/** Everything the reception can sell, including link-only products. */
export const sellableProducts = (db: DB, now = new Date()) =>
  db.select().from(products).where(and(eq(products.isActive, true), onSaleNow(now))).orderBy(asc(products.sortOrder), asc(products.price));

/** When the newest published board posts went up (for the "new posts" badge in the menu). */
export async function boardPostTimes(db: DB, limit = 20) {
  const rows = await db
    .select({ at: announcements.createdAt })
    .from(announcements)
    .where(eq(announcements.isPublished, true))
    .orderBy(desc(announcements.createdAt))
    .limit(limit);
  return rows.map((r) => new Date(r.at).toISOString());
}

export const publishedAnnouncements = (db: DB, limit = 3) =>
  db
    .select()
    .from(announcements)
    .where(eq(announcements.isPublished, true))
    .orderBy(desc(announcements.isPinned), desc(announcements.createdAt))
    .limit(limit);
