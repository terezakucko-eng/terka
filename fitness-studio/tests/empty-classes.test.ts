import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bookings, classSessions, settings } from "@/db/schema";
import { SWEEP_KEY, sweepEmptyClasses } from "@/domain/empty-classes";
import { pragueLocalToDate } from "@/lib/dates";
import { defaultSettings } from "@/lib/settings";
import { makeSession, makeUser, testDb } from "./helpers";

let h: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  h = await testDb();
});
afterAll(async () => h.close());

const at = (local: string) => pragueLocalToDate(local);
const exists = async (id: string) => (await h.db.select().from(classSessions).where(eq(classSessions.id, id))).length === 1;
const book = async (sessionId: string, status: typeof bookings.$inferInsert.status, extra: Partial<typeof bookings.$inferInsert> = {}) => {
  const u = await makeUser(h.db);
  await h.db.insert(bookings).values({ userId: u.id, sessionId, status, ...extra });
};

describe("morning clean-up of empty lessons", () => {
  it("is on at 5:00 by default", () => {
    expect(defaultSettings.emptyClassSweepHour).toBe(5);
  });

  it("removes today's lessons nobody is booked on – once a day, at the set hour", async () => {
    const empty = await makeSession(h.db, { startsAt: at("2026-11-30T06:30") });
    const onlyCancelled = await makeSession(h.db, { startsAt: at("2026-11-30T18:00") });
    await book(onlyCancelled.id, "cancelled");
    const booked = await makeSession(h.db, { startsAt: at("2026-11-30T17:00") });
    await book(booked.id, "confirmed");
    const waiting = await makeSession(h.db, { startsAt: at("2026-11-30T19:00") });
    await book(waiting.id, "waitlist");
    const unpaid = await makeSession(h.db, { startsAt: at("2026-11-30T16:00") });
    await book(unpaid.id, "pending_payment");
    const held = await makeSession(h.db, { startsAt: at("2026-11-30T15:00") });
    await book(held.id, "confirmed", { isHold: true });
    const cancelledClass = await makeSession(h.db, { startsAt: at("2026-11-30T20:00"), status: "cancelled" });
    const tomorrow = await makeSession(h.db, { startsAt: at("2026-12-01T06:30") });
    const earlier = await makeSession(h.db, { startsAt: at("2026-11-30T04:30") });

    // not yet before the hour, nothing when switched off
    expect(await sweepEmptyClasses(h.db, 5, at("2026-11-30T04:59"))).toEqual([]);
    expect(await sweepEmptyClasses(h.db, 0, at("2026-11-30T05:00"))).toEqual([]);
    expect(await exists(empty.id)).toBe(true);

    const removed = await sweepEmptyClasses(h.db, 5, at("2026-11-30T05:00"));
    expect(removed.map((s) => s.id).sort()).toEqual([empty.id, onlyCancelled.id].sort());
    expect(await exists(empty.id)).toBe(false);
    expect(await exists(onlyCancelled.id)).toBe(false);
    for (const s of [booked, waiting, unpaid, held, cancelledClass, tomorrow, earlier]) expect(await exists(s.id)).toBe(true);
    expect(await h.db.select().from(bookings).where(inArray(bookings.sessionId, [onlyCancelled.id]))).toHaveLength(0);

    // a lesson added later that day stays – the clean-up ran already
    const added = await makeSession(h.db, { startsAt: at("2026-11-30T19:30") });
    expect(await sweepEmptyClasses(h.db, 5, at("2026-11-30T05:15"))).toEqual([]);
    expect(await exists(added.id)).toBe(true);
    expect((await h.db.select().from(settings).where(eq(settings.key, SWEEP_KEY)))[0].value).toBe("2026-11-30");

    // the next morning: a missed 5:00 run still happens by 7:00, not later
    const next = await makeSession(h.db, { startsAt: at("2026-12-01T18:00") });
    expect(await sweepEmptyClasses(h.db, 5, at("2026-12-01T07:10"))).toEqual([]);
    expect(await exists(next.id)).toBe(true);
    const r2 = await sweepEmptyClasses(h.db, 5, at("2026-12-01T06:40"));
    expect(r2.map((s) => s.id)).toEqual([next.id]);
    expect(await exists(next.id)).toBe(false);
    // tomorrow's 6:30 lesson had already started by 6:40 – it stays
    expect(await exists(tomorrow.id)).toBe(true);
  });
});
