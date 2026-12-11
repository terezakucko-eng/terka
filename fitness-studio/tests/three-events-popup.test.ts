import { readFileSync } from "node:fs";
import { eq, like, or, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { classTypes, content } from "@/db/schema";
import { fieldDef } from "@/content/definitions";
import { popupOver, popupSlot } from "@/lib/popup-seen";
import { barSlot } from "@/lib/promo";
import { makeSession, testDb, withoutThreeEvents } from "./helpers";

let h: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  h = await testDb();
});
afterAll(async () => h.close());

const run = async () => {
  for (const statement of readFileSync("drizzle/0215_three_events.sql", "utf8").split("--> statement-breakpoint")) {
    await h.db.execute(sql.raw(statement));
  }
};
const PARTY = "24b16ae5-9f78-4f4d-b5ce-2a03859ceb97";
const BRUNCH = "e0e9f830-6fe0-4b03-94bc-b5bc33a22feb";
const REFORMER = "22e83185-2450-44e8-b181-d68be9dcbdb5";
/** The live state on 11 Dec: the party in the first window taking turns with the combo, the combo bar every day. */
const BEFORE: Record<string, string> = {
  "popup.title": "🎄 Vánoční večírek ve studiu",
  "popup.text": "**Neděle 20. 12. v 17:30** – Special dance party.",
  "popup.image": "/media/cb251bf3-77ea-490f-8be0-1b06c6da8787.webp",
  "popup.buttonLabel": "Chci na večírek",
  "popup.buttonUrl": `/rozvrh/${PARTY}`,
  "popup.showSpots": "ano",
  "popup.until": "2026-12-20",
  "popup.countdown": "2026-12-20 17:30 | 🎄 Vánoční večírek začíná za",
  "popupNext.title": "Dvě akce, na které se budeš těšit ✨",
  "popupNext.from": "2026-12-01",
  "popupNext.alternate": "ano",
  "popupNext.until": "2027-01-29",
  "popupNext.image": "/media/brunch.webp",
  "popupNext.image2": "/media/reformer.webp",
  "promoBar.text": "Členství 2027 – dárky pro členy",
  "promoBar.until": "2026-11-30",
  "promoBarNext.text": "Udělej si radost: **🥐 Barre + Brunch** a **✨ Reformer Special** – přihlašování běží",
  "promoBarNext.from": "2026-12-01",
  "promoBarNext.alternate": "ano",
  "promoBarNext.until": "2027-01-29",
};
const scope = or(like(content.key, "popup%"), like(content.key, "promoBar%"), like(content.key, "zaloha.%"));
const reset = async (over: Record<string, string> = {}) => {
  await h.db.delete(content).where(scope);
  for (const [key, value] of Object.entries({ ...BEFORE, ...over })) await h.db.insert(content).values({ key, value });
};
const rows = async () => Object.fromEntries((await h.db.select().from(content).where(scope)).map((r) => [r.key, r.value]));
const val = (s: Record<string, string>, key: string) => s[key] ?? fieldDef(key)?.default ?? "";
const popupOn = (s: Record<string, string>, today: string) => {
  const slot = popupSlot(
    { title: val(s, "popupNext.title"), from: val(s, "popupNext.from"), alternate: val(s, "popupNext.alternate"), until: val(s, "popupNext.until") },
    today,
    { title: val(s, "popup.title"), until: val(s, "popup.until") },
  );
  return popupOver(val(s, `${slot}.until`), today) ? null : slot;
};
const barOn = (s: Record<string, string>, today: string) =>
  barSlot(
    { text: val(s, "promoBarNext.text"), from: val(s, "promoBarNext.from"), alternate: val(s, "promoBarNext.alternate"), until: val(s, "promoBarNext.until") },
    today,
    { text: val(s, "promoBar.text"), until: val(s, "promoBar.until") },
  );

describe("0215: three events at once in the pop-up and the bar until 20 Dec", () => {
  it("shows the three event cards and three bar buttons every day until the party, then the combo alone", async () => {
    await reset();
    await run();
    const s = await rows();
    expect(s["popup.title"]).toBe("Tři akce, na které se můžeš těšit ✨");
    // three pictures – the party photo, then the combo's brunch and reformer pictures
    expect([s["popup.image"], s["popup.image2"], s["popup.image3"]]).toEqual([
      "/media/cb251bf3-77ea-490f-8be0-1b06c6da8787.webp",
      "/media/brunch.webp",
      "/media/reformer.webp",
    ]);
    expect([s["popup.buttonUrl"], s["popup.buttonUrl2"], s["popup.buttonUrl3"]]).toEqual([
      `/rozvrh/${PARTY}`,
      `/rozvrh/${BRUNCH}`,
      `/rozvrh/${REFORMER}`,
    ]);
    expect([s["popup.buttonLabel"], s["popup.buttonLabel2"], s["popup.buttonLabel3"]]).toEqual(["Jdu se vyřádit", "Dopřeju si brunch", "Chci to zažít"]);
    expect([s["popup.benefit"], s["popup.benefit2"], s["popup.benefit3"]].every((b) => b.length > 10)).toBe(true);
    // no free places – the studio doesn't want them here
    expect(s["popup.showSpots"]).toBe("");
    expect([s["promoBar.linkUrl"], s["promoBar.linkUrl2"], s["promoBar.linkUrl3"]]).toEqual([
      `/rozvrh/${PARTY}`,
      `/rozvrh/${BRUNCH}`,
      `/rozvrh/${REFORMER}`,
    ]);
    // every day until the party (no more taking turns), from Monday the combo pop-up and bar
    for (const day of ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-20"]) {
      expect(popupOn(s, day)).toBe("popup");
      expect(barOn(s, day)).toBe("promoBar");
    }
    expect(popupOn(s, "2026-12-21")).toBe("popupNext");
    expect(barOn(s, "2026-12-21")).toBe("promoBarNext");
    expect(popupOn(s, "2027-01-29")).toBe("popupNext");
  });

  it("runs once: a second run or a later edit in the admin stays as it is", async () => {
    await reset();
    await run();
    await h.db.update(content).set({ value: "Můj nadpis" }).where(eq(content.key, "popup.title"));
    await run();
    expect((await rows())["popup.title"]).toBe("Můj nadpis");
  });

  it("leaves the pop-up and bar alone when the party invitation is no longer in the first window", async () => {
    await reset({ "popup.title": "Něco jiného" });
    const before = await rows();
    await run();
    expect(await rows()).toEqual(before);
  });

  it("takes the lesson pictures when the combo has none, and can be undone from the backup", async () => {
    const s = await makeSession(h.db);
    await h.db.update(classTypes).set({ slug: "fitness-brunch", imageUrl: "/media/lekce-brunch.webp" }).where(eq(classTypes.id, s.classTypeId));
    await reset({ "popupNext.image": "" });
    const before = await rows();
    await run();
    expect((await rows())["popup.image2"]).toBe("/media/lekce-brunch.webp");
    await withoutThreeEvents(h.db);
    expect(await rows()).toEqual(before);
  });
});
