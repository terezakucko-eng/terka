import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { earlyOpenSessions, upcomingForType } from "@/lib/queries";
import { pragueLocalToDate } from "@/lib/dates";
import { makeSession, testDb } from "./helpers";

let h: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  h = await testDb();
});
afterAll(async () => h.close());

const at = (local: string) => pragueLocalToDate(local);
const NOW = at("2026-11-30T20:00");

describe("events opened early in the schedule", () => {
  it("lists far-ahead classes whose booking is open already – not the ones still closed or cancelled", async () => {
    const special = await makeSession(h.db, { startsAt: at("2027-01-29T16:00"), bookingOpensAt: at("2026-11-23T00:00"), durationMin: 180 });
    const closed = await makeSession(h.db, { startsAt: at("2027-01-30T09:00"), bookingOpensAt: at("2027-01-10T00:00") });
    const plain = await makeSession(h.db, { startsAt: at("2027-01-28T17:00") });
    const cancelled = await makeSession(h.db, { startsAt: at("2027-02-05T16:00"), bookingOpensAt: at("2026-11-23T00:00"), status: "cancelled" });

    const ids = (await earlyOpenSessions(h.db, at("2026-12-07T00:00"), NOW)).map((s) => s.id);
    expect(ids).toContain(special.id);
    for (const id of [closed.id, plain.id, cancelled.id]) expect(ids).not.toContain(id);
    // only one lesson when the schedule is filtered
    expect((await earlyOpenSessions(h.db, at("2026-12-07T00:00"), NOW, { classTypeId: plain.classTypeId })).map((s) => s.id)).toEqual([]);
    expect((await earlyOpenSessions(h.db, at("2026-12-07T00:00"), NOW, { classTypeId: special.classTypeId })).map((s) => s.id)).toEqual([special.id]);
    // nothing open early after the event
    expect(await earlyOpenSessions(h.db, at("2027-02-01T00:00"), NOW)).toEqual([]);

    // the lesson's own next class – what the schedule jumps to from the lesson page
    expect((await upcomingForType(h.db, special.classTypeId, NOW, 15)).map((s) => s.id)).toEqual([special.id]);
  });
});
