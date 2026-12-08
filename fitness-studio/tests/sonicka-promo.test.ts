import { readFileSync } from "node:fs";
import { like, or, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { content } from "@/db/schema";
import { fieldDef } from "@/content/definitions";
import { popupOver, popupSlot } from "@/lib/popup-seen";
import { barSlot } from "@/lib/promo";
import { testDb, withoutSonicka } from "./helpers";

let h: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  h = await testDb();
});
afterAll(async () => h.close());

const CUTOFF = "now() < '2026-12-07 17:00:00+01'";
const ON = readFileSync("drizzle/0208_sonicka_promo.sql", "utf8");
const OFF = readFileSync("drizzle/0209_sonicka_promo_end.sql", "utf8");
const end = async () => {
  for (const statement of OFF.split("--> statement-breakpoint")) await h.db.execute(sql.raw(statement));
};
/** Runs the migration as if it were before (true) or after (false) Monday 17:00. */
const apply = async (beforeCutoff: boolean) => {
  for (const statement of ON.replaceAll(CUTOFF, String(beforeCutoff)).split("--> statement-breakpoint")) await h.db.execute(sql.raw(statement));
};

/** Roughly the live state on 6 Dec: the membership bar and pop-up ended, the combo shows from 1 Dec. */
const BEFORE: Record<string, string> = {
  "promoBar.text": "🎁 Členství 2027: přihlas se do konce roku a máš 4× Reformer bez doplatku",
  "promoBar.linkLabel": "Chci členství",
  "promoBar.linkUrl": "/cenik?rok=2027",
  "promoBar.until": "2026-11-30",
  "promoBar.countdown": "2026-11-30 | zbývá",
  "promoBarNext.text": "Udělej si radost: 🥐 Barre + Brunch a ✨ Reformer Special – přihlašování běží",
  "promoBarNext.from": "2026-12-01",
  "promoBarNext.alternate": "ano",
  "popup.title": "🎁 Dárky pro členy na rok 2027",
  "popup.text": "Členství…",
  "popup.until": "2026-11-30",
  "popupNext.title": "Udělej si radost",
  "popupNext.from": "2026-12-01",
  "popupNext.alternate": "ano",
  "popupNext.until": "2027-01-29",
};
const reset = async () => {
  await h.db
    .delete(content)
    .where(or(like(content.key, "promoBar%"), like(content.key, "popup%"), like(content.key, "zaloha.sonicka.%")));
  for (const [key, value] of Object.entries(BEFORE)) await h.db.insert(content).values({ key, value });
};
const rows = async () => {
  const all = await h.db
    .select()
    .from(content)
    .where(or(like(content.key, "promoBar%"), like(content.key, "popup%"), like(content.key, "zaloha.sonicka.%")));
  return Object.fromEntries(all.map((r) => [r.key, r.value]));
};
const val = (state: Record<string, string>, key: string) => state[key] ?? fieldDef(key)?.default ?? "";
const bar = (state: Record<string, string>, today: string) =>
  barSlot(
    { text: val(state, "promoBarNext.text"), from: val(state, "promoBarNext.from"), alternate: val(state, "promoBarNext.alternate"), until: val(state, "promoBarNext.until") },
    today,
    { text: val(state, "promoBar.text"), until: val(state, "promoBar.until") },
  );
const popup = (state: Record<string, string>, today: string) =>
  popupSlot(
    { title: val(state, "popupNext.title"), from: val(state, "popupNext.from"), alternate: val(state, "popupNext.alternate"), until: val(state, "popupNext.until") },
    today,
    { title: val(state, "popup.title"), until: val(state, "popup.until") },
  );

describe("Zumba pro Soničku in the bar and the pop-up", () => {
  it("takes over both until Monday – the combo comes back by itself from Tuesday", async () => {
    await reset();
    expect(bar(BEFORE, "2026-12-06")).toBe("promoBarNext");
    await apply(true);
    const s = await rows();
    expect(s["promoBar.text"]).toContain("Zumba pro Soničku");
    expect(s["promoBar.linkUrl"]).toBe("/rozvrh/9ed16f85-b076-4f4c-957f-10cb52da3726");
    expect(s["popup.title"]).toBe("Zumba pro Soničku 💗");
    expect(s["popup.buttonUrl"]).toBe("/rozvrh/9ed16f85-b076-4f4c-957f-10cb52da3726");
    for (const day of ["2026-12-06", "2026-12-07"]) {
      expect(bar(s, day)).toBe("promoBar");
      expect(popup(s, day)).toBe("popup");
      expect(popupOver(s["popup.until"], day)).toBe(false);
    }
    // the safety net: on Tuesday the charity has ended and the combo shows again
    expect(bar(s, "2026-12-08")).toBe("promoBarNext");
    expect(popup(s, "2026-12-08")).toBe("popupNext");
  });

  it("keeps exactly what was there for the way back; running again changes nothing", async () => {
    await reset();
    await apply(true);
    const s = await rows();
    for (const [key, value] of Object.entries(BEFORE))
      if (!key.includes("Next.") || key.endsWith(".from")) expect(s[`zaloha.sonicka.${key}`]).toBe(value);
    // fields that were empty (default) have no backup – going back deletes them
    expect(s["zaloha.sonicka.promoBar.linkLabel2"]).toBeUndefined();
    expect(s["zaloha.sonicka.hotovo"]).toBe("ano");
    await apply(true);
    expect(await rows()).toEqual(s);
  });

  it("the undo at 17:00 brings back exactly what was there before", async () => {
    await reset();
    await apply(true);
    await withoutSonicka(h.db);
    expect(await rows()).toEqual(BEFORE);
  });

  it("0209 at 17:00 brings back exactly what was there before – and changes nothing when run again or without 0208", async () => {
    await reset();
    await apply(true);
    await end();
    expect(await rows()).toEqual(BEFORE);
    await end();
    expect(await rows()).toEqual(BEFORE);
    await reset();
    await end();
    expect(await rows()).toEqual(BEFORE);
  });

  it("doesn't run after Monday 17:00", async () => {
    await reset();
    await apply(false);
    expect(await rows()).toEqual(BEFORE);
  });
});
