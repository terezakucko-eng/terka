import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bookings, classSessions } from "@/db/schema";
import { SessionCard } from "@/components/session-card";
import type { ScheduleItem } from "@/lib/queries";
import { makeSession, makeUser, testDb } from "./helpers";

let h: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  h = await testDb();
});
afterAll(async () => h.close());

const run = async () => {
  for (const statement of readFileSync("drizzle/0211_christmas_schedule.sql", "utf8").split("--> statement-breakpoint"))
    await h.db.execute(sql.raw(statement));
};
const BARRE = "857ae77c-4280-43ef-891b-dc9cbd896f04";
const REFORMER = "aa507f93-497a-4315-ba78-2f046c05af72";
const ZUMBA = "1a49e566-4101-4a1c-92bf-06ab7557c261";
const at = (s: string) => new Date(s);
const party = async () => h.db.select().from(classSessions).where(eq(classSessions.startsAt, at("2026-12-20T16:30:00Z")));
const byId = async (id: string) => (await h.db.select().from(classSessions).where(eq(classSessions.id, id)))[0];

describe("0211: Christmas in the schedule", () => {
  it("labels the Barre on 24 Dec, adds the party priced like the Sunday Zumba and cancels the empty Sunday classes", async () => {
    await makeSession(h.db, { id: BARRE, startsAt: at("2026-12-24T07:30:00Z") });
    await makeSession(h.db, { id: REFORMER, startsAt: at("2026-12-20T16:00:00Z") });
    const zumba = await makeSession(h.db, {
      id: ZUMBA,
      startsAt: at("2026-12-20T17:00:00Z"),
      capacity: 18,
      creditCost: 220,
      dropInPrice: 25000,
      room: "Sál",
    });
    await run();
    expect((await byId(BARRE)).badge).toBe("🎄 Christmas edition");
    const [p] = await party();
    expect(p).toMatchObject({
      title: "Vánoční večírek",
      note: "Special dance party (Zumba, Toning & The Mix) + vánoční pokec ve studiu",
      classTypeId: zumba.classTypeId,
      durationMin: 60,
      capacity: 18,
      creditCost: 220,
      dropInPrice: 25000,
      room: "Sál",
      isFree: false,
      dropInOnly: false,
      status: "scheduled",
    });
    expect((await byId(REFORMER)).status).toBe("cancelled");
    expect((await byId(ZUMBA)).status).toBe("cancelled");
    // running again changes nothing
    await run();
    expect(await party()).toHaveLength(1);
  });

  it("leaves a class with people signed up for the studio to cancel (refunds, e-mails) and keeps a label set by hand", async () => {
    await h.db.delete(classSessions).where(inArray(classSessions.id, [BARRE, REFORMER, ZUMBA]));
    await h.db.delete(classSessions).where(eq(classSessions.startsAt, at("2026-12-20T16:30:00Z")));
    await makeSession(h.db, { id: BARRE, startsAt: at("2026-12-24T07:30:00Z"), badge: "Vlastní" });
    await makeSession(h.db, { id: REFORMER, startsAt: at("2026-12-20T16:00:00Z") });
    await makeSession(h.db, { id: ZUMBA, startsAt: at("2026-12-20T17:00:00Z") });
    const u = await makeUser(h.db, 10);
    await h.db.insert(bookings).values({ userId: u.id, sessionId: REFORMER, status: "confirmed", method: "credits" });
    await run();
    expect((await byId(BARRE)).badge).toBe("Vlastní");
    expect((await byId(REFORMER)).status).toBe("scheduled");
    expect((await byId(ZUMBA)).status).toBe("cancelled");
  });
});

describe("the label on a class", () => {
  const item = (over: Partial<ScheduleItem>) =>
    ({
      id: "x",
      startsAt: new Date("2030-12-24T07:30:00Z"),
      durationMin: 60,
      capacity: 10,
      occupied: 0,
      status: "scheduled",
      classType: { name: "Barre", color: "#e8559a", level: "Pro všechny" },
      ribbon: false,
      isFree: false,
      badge: null,
      myStatus: null,
      ...over,
    }) as unknown as ScheduleItem;
  const html = (over: Partial<ScheduleItem>) => renderToStaticMarkup(createElement(SessionCard, { s: item(over) }));

  it("shows in the schedule card, not on a cancelled class", () => {
    expect(html({ badge: "🎄 Christmas edition" })).toContain("🎄 Christmas edition");
    expect(html({ badge: "🎄 Christmas edition", status: "cancelled" })).not.toContain("Christmas");
    expect(html({})).not.toContain("Christmas");
  });
});
