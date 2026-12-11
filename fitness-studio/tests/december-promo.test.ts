import { readFileSync } from "node:fs";
import { eq, like, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { classTypes, content } from "@/db/schema";
import { popupDue, popupOver, popupSlot, seenValue } from "@/lib/popup-seen";
import { barSlot, closeBar, closedBars } from "@/lib/promo";
import { testDb } from "./helpers";

let h: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  h = await testDb();
});
afterAll(async () => h.close());

const run = async () => {
  for (const file of ["0194_december_promo_rotation", "0195_combo_popup_pairs", "0198_combo_popup_two_pictures"])
    for (const statement of readFileSync(`drizzle/${file}.sql`, "utf8").split("--> statement-breakpoint")) await h.db.execute(sql.raw(statement));
};
const set = async (rows: Record<string, string>) => {
  for (const [key, value] of Object.entries(rows)) await h.db.insert(content).values({ key, value }).onConflictDoUpdate({ target: content.key, set: { value } });
};
const get = async (key: string) => (await h.db.select().from(content).where(eq(content.key, key)))[0]?.value ?? "";
const MEMBER_TEXT =
  "Přihlas se ke členství na rok 2027 do 30. 11. a v prosinci tě navštíví Fitness Ježíšek 🎅. Kdo se přihlásí do konce roku, dostane 4 lekce Reformer bez doplatku. A novinka: dvakrát ročně si můžeš zmrazit členství na týden. Jako členka máš navíc spoustu výhod – infrasaunu zdarma, levnější masáže, slevy na akce a další.";

/** The live state on 30 Nov: the membership pop-up in the planned slot, an old one in the first; the Ježíšek bar. */
const live = async () => {
  await h.db.delete(content).where(like(content.key, "promoBarNext.%"));
  await h.db.delete(content).where(like(content.key, "popupNext.%"));
  await set({
    "popup.title": "Zumba Toning", "popup.until": "2026-10-31", "popup.buttonLabel2": "Stará",
    "popupNext.from": "2026-11-16", "popupNext.title": "🎁 Dárky pro členy na rok 2027", "popupNext.text": MEMBER_TEXT,
    "popupNext.buttonLabel": "Chci vědět víc", "popupNext.buttonUrl": "/nastenka", "popupNext.until": "2026-12-31",
    "popupNext.countdown": "2026-11-30 | 🎅 Přihlášky pro Fitness Ježíška končí za\n2026-12-31 | 🎁 4× Reformer bez doplatku – přihlášky končí za",
    "promoBar.text": "🎅 Fitness Ježíšek už balí dárky pro členky 2027 – přihlas se do 30. 11.", "promoBar.linkLabel": "Chci členství",
    "promoBar.linkUrl": "/cenik?rok=2027", "promoBar.until": "2026-11-30", "promoBar.countdown": "2026-11-30 | zbývá",
  });
};
const days = (from: string, n: number) =>
  Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));

describe("migrations 0194, 0195, 0198: Barre + Brunch & Reformer Special take turns with the membership from 1 December", () => {
  it("moves the membership pop-up, plans the combo in the pop-up and the bar, keeps the membership bar to the end of the year", async () => {
    await live();
    const [brunch] = await h.db.select().from(classTypes).where(eq(classTypes.slug, "fitness-brunch"));
    const [special] = await h.db.select().from(classTypes).where(eq(classTypes.slug, "reformer-special"));
    await run();
    await run();

    // the membership pop-up, now in the first slot – the text for December, the rest as it was
    expect(await get("popup.title")).toBe("🎁 Dárky pro členy na rok 2027");
    expect(await get("popup.text")).toContain("do konce roku a dostaneš 4 lekce Reformer bez doplatku");
    expect(await get("popup.text")).not.toContain("30. 11.");
    expect(await get("popup.until")).toBe("2026-12-31");
    expect(await get("popup.buttonLabel")).toBe("Chci vědět víc");
    expect(await get("popup.buttonLabel2")).toBe("");
    expect(await get("popup.countdown")).toContain("4× Reformer");
    // the combo, planned from 1 Dec
    expect(await get("popupNext.title")).toBe("Dvě akce, na které se budeš těšit ✨");
    expect(await get("popupNext.text")).toMatch(/Barre \+ Brunch[\s\S]*Baletní průprava ani tutu[\s\S]*Reformer Special · pátek 29\. 1\. v 16:00/);
    // 0195: Reformer Special is done in pairs
    expect(await get("popupNext.text")).toContain("Cvičí se ve dvojicích – vezmi parťačku, nebo tě s někým spárujeme.");
    expect(await get("popupNext.text")).not.toContain("jen ty, reformer a lektorka");
    expect([await get("popupNext.buttonUrl"), await get("popupNext.buttonUrl2")]).toEqual(["/lekce/fitness-brunch", "/lekce/reformer-special"]);
    expect(await get("popupNext.image")).toBe(brunch?.imageUrl ?? "");
    // 0198: two pictures side by side, short equal buttons
    expect(await get("popupNext.image2")).toBe(special?.imageUrl || "");
    expect([await get("popupNext.buttonLabel"), await get("popupNext.buttonLabel2")]).toEqual(["Barre + Brunch", "Reformer Special"]);
    expect(await get("popupNext.until")).toBe("2027-01-29");
    // the bar: membership to the end of the year (Ježíšek tonight), the combo planned
    expect(await get("promoBar.text")).toBe("🎁 Členství 2027: přihlas se do konce roku a máš 4× Reformer bez doplatku");
    expect([await get("promoBar.linkLabel"), await get("promoBar.until")]).toEqual(["Chci členství", "2026-12-31"]);
    expect(await get("promoBar.countdown")).toBe("2026-11-30 | 🎅 Fitness Ježíšek už jen\n2026-12-31 | zbývá");
    expect(await get("promoBarNext.text")).toContain("Barre + Brunch a ✨ Reformer Special");
    expect([await get("promoBarNext.linkUrl"), await get("promoBarNext.linkUrl2")]).toEqual(["/lekce/fitness-brunch", "/lekce/reformer-special"]);

    // tonight the membership everywhere; in December the two take turns – the bar the other way round than the pop-up
    const pop = { title: await get("popupNext.title"), from: await get("popupNext.from"), alternate: await get("popupNext.alternate"), until: await get("popupNext.until") };
    const popCur = { title: await get("popup.title"), until: await get("popup.until") };
    const bar = { text: await get("promoBarNext.text"), from: await get("promoBarNext.from"), alternate: await get("promoBarNext.alternate"), until: await get("promoBarNext.until") };
    const barCur = { text: await get("promoBar.text"), until: await get("promoBar.until") };
    expect(popupSlot(pop, "2026-11-30", popCur)).toBe("popup");
    expect(barSlot(bar, "2026-11-30", barCur)).toBe("promoBar");
    expect(days("2026-12-01", 4).map((d) => popupSlot(pop, d, popCur))).toEqual(["popupNext", "popup", "popupNext", "popup"]);
    for (const d of days("2026-12-01", 31)) expect(popupSlot(pop, d, popCur) === "popupNext").toBe(barSlot(bar, d, barCur) === "promoBar");
    // once the membership offer ends, the combo every day – until Reformer Special
    for (const d of days("2027-01-01", 29)) {
      expect(popupSlot(pop, d, popCur)).toBe("popupNext");
      expect(barSlot(bar, d, barCur)).toBe("promoBarNext");
    }
    expect(popupOver(pop.until, "2027-01-29")).toBe(false);
    expect(popupOver(pop.until, "2027-01-30")).toBe(true);

    // what the studio changes afterwards stays
    await set({ "popupNext.title": "Vlastní okno", "promoBarNext.text": "Vlastní lišta", "promoBar.text": "Vlastní lišta studia" });
    await run();
    expect(await get("popupNext.title")).toBe("Vlastní okno");
    expect(await get("promoBarNext.text")).toBe("Vlastní lišta");
    expect(await get("promoBar.text")).toBe("Vlastní lišta studia");
    expect(await get("popup.title")).toBe("🎁 Dárky pro členy na rok 2027");
  });

  it("without „ano“ the planned one simply takes over, as before", () => {
    expect(popupSlot({ title: "B", from: "2026-12-01" }, "2026-12-02", { title: "A", until: "2026-12-31" })).toBe("popupNext");
    expect(popupSlot({ title: "B", from: "2026-12-01", alternate: "" }, "2026-12-02", { title: "A", until: "2026-12-31" })).toBe("popupNext");
    expect(barSlot({ text: "B", from: "2026-12-01" }, "2026-12-02", { text: "A", until: "2026-12-31" })).toBe("promoBarNext");
    expect(barSlot({ text: "B", from: "2026-12-01" }, "2026-11-30")).toBe("promoBar");
    // taking turns, but the first one is empty – the planned one every day
    expect(popupSlot({ title: "B", from: "2026-12-01", alternate: "ano" }, "2026-12-02", { title: "", until: "" })).toBe("popupNext");
    expect(barSlot({ text: "B", from: "2026-12-01", alternate: "Ano" }, "2026-12-02", { text: " ", until: "" })).toBe("promoBarNext");
  });

  it("two taking turns are each closed just once – the pop-up and the bar remember the last few", () => {
    const now = new Date(2026, 11, 1, 10);
    let stored: string | null = null;
    expect(popupDue(stored, "combo", null, now)).toBe(true);
    stored = seenValue("combo", now, stored);
    expect(popupDue(stored, "member", null, now)).toBe(true);
    stored = seenValue("member", now, stored);
    expect(popupDue(stored, "combo", null, now)).toBe(false);
    expect(popupDue(stored, "member", null, now)).toBe(false);
    expect(popupDue(stored, "new", null, now)).toBe(true);
    // what older visits stored still counts
    expect(popupDue("old-id", "old-id", null, now)).toBe(false);
    expect(popupDue(JSON.stringify({ id: "old", on: "2026-11-20" }), "old", null, now)).toBe(false);
    expect(popupDue(seenValue("x", now, JSON.stringify({ id: "old", on: "2026-11-20" })), "old", null, now)).toBe(false);
    // only the last six
    for (const id of ["1", "2", "3", "4", "5", "6"]) stored = seenValue(id, now, stored);
    expect(popupDue(stored, "member", null, now)).toBe(true);

    let cookie: string | undefined;
    cookie = closeBar(cookie, "abc");
    cookie = closeBar(cookie, "xyz");
    expect(closedBars(cookie)).toEqual(["xyz", "abc"]);
    expect(closedBars(closeBar(cookie, "abc"))).toEqual(["abc", "xyz"]);
    // an older cookie held just one id
    expect(closedBars("abc")).toEqual(["abc"]);
    expect(closedBars(undefined)).toEqual([]);
  });
});

describe("migration 0202: the membership bar and pop-up end on 30 Nov", () => {
  it("from 1 Dec only the combo shows, in the bar and the pop-up, every day", async () => {
    await live();
    await run();
    for (let i = 0; i < 2; i++)
      for (const statement of readFileSync("drizzle/0202_membership_promo_off.sql", "utf8").split("--> statement-breakpoint")) await h.db.execute(sql.raw(statement));
    expect([await get("promoBar.until"), await get("popup.until"), await get("promoBarNext.from")]).toEqual(["2026-11-30", "2026-11-30", "2026-12-01"]);
    const pop = { title: await get("popupNext.title"), from: await get("popupNext.from"), alternate: await get("popupNext.alternate"), until: await get("popupNext.until") };
    const popCur = { title: await get("popup.title"), until: await get("popup.until") };
    const bar = { text: await get("promoBarNext.text"), from: await get("promoBarNext.from"), alternate: await get("promoBarNext.alternate"), until: await get("promoBarNext.until") };
    const barCur = { text: await get("promoBar.text"), until: await get("promoBar.until") };
    for (const d of days("2026-12-01", 60)) {
      expect(popupSlot(pop, d, popCur), d).toBe("popupNext");
      expect(barSlot(bar, d, barCur), d).toBe("promoBarNext");
    }
    // the membership texts themselves stay in Obsah webu (just ended), nothing else changes
    expect(await get("promoBar.text")).toContain("4× Reformer");
    expect(await get("popupNext.title")).toBe("Dvě akce, na které se budeš těšit ✨");
  });
});

