import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { upcomingStarts } from "@/domain/booking";
import { SECTIONS } from "@/content/definitions";
import { formatEventWhen } from "@/lib/dates";
import { popupEvents } from "@/lib/popup-events";
import { NOW, hours, makeSession, testDb } from "./helpers";

let h: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  h = await testDb();
});
afterAll(async () => h.close());

const A = "24b16ae5-9f78-4f4d-b5ce-2a03859ceb97";
const B = "e0e9f830-6fe0-4b03-94bc-b5bc33a22feb";
const cards = [
  { label: "🎄 Vánoční večírek", url: `/rozvrh/${A}`, image: "/media/a.webp" },
  { label: "🥐 Barre + Brunch", url: `/rozvrh/${B}`, image: "/media/b.webp" },
  { label: "✨ Reformer Special", url: "/lekce/reformer-special", image: "/media/c.webp" },
];

describe("pop-up with three events: one card each", () => {
  it("a class card gets its date and time in Prague time", () => {
    expect(formatEventWhen(new Date("2026-12-20T16:30:00Z"))).toBe("ne 20. 12. · 17:30");
    const starts = new Map([
      [A, new Date("2026-12-20T16:30:00Z")],
      [B, new Date("2027-01-23T07:30:00Z")],
    ]);
    const events = popupEvents(cards, starts, new Map([[A, 3]]));
    expect(events.map((e) => [e.label, e.when, e.left])).toEqual([
      ["🎄 Vánoční večírek", "ne 20. 12. · 17:30", 3],
      ["🥐 Barre + Brunch", "so 23. 1. · 08:30", undefined],
      // not a link to one class – no date, but it stays
      ["✨ Reformer Special", undefined, undefined],
    ]);
  });

  it("a class that has started or was cancelled drops out; a failed lookup keeps all cards", () => {
    const starts = new Map([[B, new Date("2027-01-23T07:30:00Z")]]);
    expect(popupEvents(cards, starts, new Map()).map((e) => e.label)).toEqual(["🥐 Barre + Brunch", "✨ Reformer Special"]);
    expect(popupEvents(cards, null, new Map()).map((e) => [e.label, e.when])).toEqual([
      ["🎄 Vánoční večírek", undefined],
      ["🥐 Barre + Brunch", undefined],
      ["✨ Reformer Special", undefined],
    ]);
  });

  it("a card without a name, link or picture is left out", () => {
    const half = [{ ...cards[2], image: "" }, { ...cards[2], label: "" }, cards[2]];
    expect(popupEvents(half, null, new Map())).toHaveLength(1);
  });

  it("looks up only the classes still ahead", async () => {
    const ahead = await makeSession(h.db);
    const past = await makeSession(h.db, { startsAt: hours(-1) });
    const cancelled = await makeSession(h.db, { status: "cancelled" });
    const starts = await upcomingStarts(h.db, [ahead.id, past.id, cancelled.id], NOW);
    expect([...starts.keys()]).toEqual([ahead.id]);
    expect(starts.get(ahead.id)?.getTime()).toBe(ahead.startsAt.getTime());
    expect((await upcomingStarts(h.db, [], NOW)).size).toBe(0);
  });

  it("the admin offers a third picture in both pop-ups and a third link in both bars", () => {
    for (const k of ["popup", "popupNext"] as const) expect(Object.keys(SECTIONS[k].fields)).toContain("image3");
    for (const k of ["promoBar", "promoBarNext"] as const) {
      expect(Object.keys(SECTIONS[k].fields)).toEqual(expect.arrayContaining(["linkLabel3", "linkUrl3"]));
    }
  });
});
