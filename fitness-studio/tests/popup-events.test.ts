import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { upcomingSessions } from "@/domain/booking";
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
  { label: "Jdu se vyřádit", url: `/rozvrh/${A}`, image: "/media/a.webp", benefit: "Vytančíš ze sebe předvánoční shon." },
  { label: "Dopřeju si brunch", url: `/rozvrh/${B}`, image: "/media/b.webp" },
  { label: "Chci to zažít", url: "/lekce/reformer-special", image: "/media/c.webp" },
];
const at = (startsAt: string, name: string) => ({ startsAt: new Date(startsAt), name });

describe("pop-up with three events: one card each", () => {
  it("a class card gets its name from the schedule and its date in Prague time; the button text is the call to come", () => {
    expect(formatEventWhen(new Date("2026-12-20T16:30:00Z"))).toBe("ne 20. 12. · 17:30");
    const sessions = new Map([
      [A, at("2026-12-20T16:30:00Z", "Vánoční večírek")],
      [B, at("2027-01-23T07:30:00Z", "Barre + Brunch")],
    ]);
    const events = popupEvents(cards, sessions, new Map([[A, 3]]));
    expect(events.map((e) => [e.name, e.when, e.benefit, e.label, e.left])).toEqual([
      ["Vánoční večírek", "ne 20. 12. · 17:30", "Vytančíš ze sebe předvánoční shon.", "Jdu se vyřádit", 3],
      ["Barre + Brunch", "so 23. 1. · 08:30", undefined, "Dopřeju si brunch", undefined],
      // not a link to one class – no name or date, but it stays with its button
      [undefined, undefined, undefined, "Chci to zažít", undefined],
    ]);
  });

  it("a class that has started or was cancelled drops out; a failed lookup keeps all cards", () => {
    const sessions = new Map([[B, at("2027-01-23T07:30:00Z", "Barre + Brunch")]]);
    expect(popupEvents(cards, sessions, new Map()).map((e) => e.label)).toEqual(["Dopřeju si brunch", "Chci to zažít"]);
    expect(popupEvents(cards, null, new Map()).map((e) => [e.label, e.when])).toEqual([
      ["Jdu se vyřádit", undefined],
      ["Dopřeju si brunch", undefined],
      ["Chci to zažít", undefined],
    ]);
  });

  it("a card without a button text, link or picture is left out", () => {
    const half = [{ ...cards[2], image: "" }, { ...cards[2], label: "" }, cards[2]];
    expect(popupEvents(half, null, new Map())).toHaveLength(1);
  });

  it("looks up only the classes still ahead, with their own title or the lesson name", async () => {
    const ahead = await makeSession(h.db);
    const titled = await makeSession(h.db, { title: "Vánoční večírek" });
    const past = await makeSession(h.db, { startsAt: hours(-1) });
    const cancelled = await makeSession(h.db, { status: "cancelled" });
    const found = await upcomingSessions(h.db, [ahead.id, titled.id, past.id, cancelled.id], NOW);
    expect(new Set(found.keys())).toEqual(new Set([ahead.id, titled.id]));
    expect(found.get(ahead.id)).toEqual({ startsAt: ahead.startsAt, name: "Pilates" });
    expect(found.get(titled.id)?.name).toBe("Vánoční večírek");
    expect((await upcomingSessions(h.db, [], NOW)).size).toBe(0);
  });

  it("the admin offers a third picture and the cards' benefits in both pop-ups and a third link in both bars", () => {
    for (const k of ["popup", "popupNext"] as const) {
      expect(Object.keys(SECTIONS[k].fields)).toEqual(expect.arrayContaining(["image3", "benefit", "benefit2", "benefit3"]));
    }
    for (const k of ["promoBar", "promoBarNext"] as const) {
      expect(Object.keys(SECTIONS[k].fields)).toEqual(expect.arrayContaining(["linkLabel3", "linkUrl3"]));
    }
  });
});
