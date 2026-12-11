import { readFileSync } from "node:fs";
import { eq, like, or, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { classSessions, content } from "@/db/schema";
import { fieldDef } from "@/content/definitions";
import { composeEmail } from "@/lib/email-templates";
import { popupOver, popupSlot } from "@/lib/popup-seen";
import { makeSession, testDb, withoutCancelReason, withoutChristmasPopup } from "./helpers";

vi.mock("server-only", () => ({}));

let h: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  h = await testDb();
});
afterAll(async () => h.close());

const migrate = async (file: string) => {
  for (const statement of readFileSync(`drizzle/${file}.sql`, "utf8").split("--> statement-breakpoint")) await h.db.execute(sql.raw(statement));
};
const run = () => migrate("0213_christmas_party_popup");
const PARTY = "24b16ae5-9f78-4f4d-b5ce-2a03859ceb97";
const COMBO_TEXT = `**🥐 Barre + Brunch · soboty 12. 12. a 23. 1. v 8:30**
Nejdřív Barre u tyče – zpevníš celé tělo a narovnáš se.

**✨ Reformer Special · pátek 29. 1. v 16:00**
Tři hodiny s lektorkou.`;
const COMBO_COUNTDOWN = `2026-12-12 08:30 | 🥐 Barre + Brunch začíná za
2027-01-23 08:30 | 🥐 Další Barre + Brunch začíná za
2027-01-29 16:00 | ✨ Reformer Special začíná za`;
/** The live state on 11 Dec: the membership pop-up ended in the first window, the combo in the second. */
const BEFORE: Record<string, string> = {
  "popup.title": "🎁 Dárky pro členy na rok 2027",
  "popup.text": "Členství…",
  "popup.until": "2026-11-30",
  "popupNext.title": "Dvě akce, na které se budeš těšit ✨",
  "popupNext.from": "2026-12-01",
  "popupNext.alternate": "ano",
  "popupNext.until": "2027-01-29",
  "popupNext.text": COMBO_TEXT,
  "popupNext.countdown": COMBO_COUNTDOWN,
};
const scope = or(like(content.key, "popup%"), like(content.key, "zaloha.%"), like(content.key, "emails.%"));
const reset = async (over: Record<string, string> = {}) => {
  await h.db.delete(content).where(scope);
  for (const [key, value] of Object.entries({ ...BEFORE, ...over })) await h.db.insert(content).values({ key, value });
};
const rows = async () => Object.fromEntries((await h.db.select().from(content).where(scope)).map((r) => [r.key, r.value]));
const val = (s: Record<string, string>, key: string) => s[key] ?? fieldDef(key)?.default ?? "";
const slot = (s: Record<string, string>, today: string) =>
  popupSlot(
    { title: val(s, "popupNext.title"), from: val(s, "popupNext.from"), alternate: val(s, "popupNext.alternate"), until: val(s, "popupNext.until") },
    today,
    { title: val(s, "popup.title"), until: val(s, "popup.until") },
  );
const fillVars = (t: string, v: Record<string, string>) => t.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? "");

describe("0213: Vánoční večírek in the pop-up, Saturday brunch gone", () => {
  it("gives the party its own description, drops 12 Dec from the combo and takes turns with it until the party", async () => {
    await h.db.delete(classSessions).where(eq(classSessions.id, PARTY));
    await makeSession(h.db, { id: PARTY, title: "Vánoční večírek", startsAt: new Date("2026-12-20T16:30:00Z") });
    await reset();
    await run();
    const [party] = await h.db.select().from(classSessions).where(eq(classSessions.id, PARTY));
    expect(party.description).toContain("tři dvacetiminutové části");
    expect(party.description).toContain("netanečníci i tanečníci");

    const s = await rows();
    expect(s["popupNext.text"]).toContain("**🥐 Barre + Brunch · sobota 23. 1. v 8:30**");
    expect(s["popupNext.text"]).not.toContain("12. 12.");
    expect(s["popupNext.countdown"]).not.toContain("2026-12-12");
    expect(s["popup.title"]).toBe("🎄 Vánoční večírek ve studiu");
    expect(s["popup.buttonUrl"]).toBe(`/rozvrh/${PARTY}`);
    // the combo today (11 Dec), the party tomorrow, day by day – the party on its own Sunday too
    expect(slot(s, "2026-12-11")).toBe("popupNext");
    expect(slot(s, "2026-12-12")).toBe("popup");
    expect(slot(s, "2026-12-13")).toBe("popupNext");
    expect(slot(s, "2026-12-20")).toBe("popup");
    expect(popupOver(s["popup.until"], "2026-12-20")).toBe(false);
    // from Monday only the combo
    expect(slot(s, "2026-12-21")).toBe("popupNext");

    await run();
    expect(await rows()).toEqual(s);
  });

  it("puts the reason in the cancellation e-mail for the weekend – and both come back as before", async () => {
    await reset();
    await run();
    const s = await rows();
    const mail = composeEmail(
      "sessionCancelled",
      { osloveni: "Ahoj", lekce: "Barre + Brunch – sobota 12. prosince v 8:30", vraceni: "Vstup/kredit jsme ti vrátili na účet.", odkaz: "https://octopush.fit/rozvrh" },
      new Map(Object.entries(s)),
      fillVars,
    );
    expect(mail.text).toContain("z důvodu nízké obsazenosti rušíme lekci Barre + Brunch – sobota 12. prosince v 8:30.");
    await withoutChristmasPopup(h.db);
    await withoutCancelReason(h.db);
    expect(await rows()).toEqual(BEFORE);
  });

  it("0214 brings the cancellation e-mail back – the default one, or the studio's own text", async () => {
    await reset();
    await run();
    await migrate("0214_cancel_reason_end");
    const s = await rows();
    expect(s["emails.sessionCancelled.body"]).toBeUndefined();
    expect(Object.keys(s).filter((k) => k.startsWith("zaloha.zruseni."))).toEqual([]);
    await migrate("0214_cancel_reason_end");
    expect(await rows()).toEqual(s);

    await reset({ "emails.sessionCancelled.body": "Vlastní text studia {{lekce}}" });
    await run();
    expect((await rows())["emails.sessionCancelled.body"]).toContain("nízké obsazenosti");
    await migrate("0214_cancel_reason_end");
    expect((await rows())["emails.sessionCancelled.body"]).toBe("Vlastní text studia {{lekce}}");
  });

  it("leaves a pop-up the studio has running in the first window alone", async () => {
    await reset({ "popup.title": "Vlastní akce", "popup.until": "2026-12-31" });
    await run();
    const s = await rows();
    expect(s["popup.title"]).toBe("Vlastní akce");
  });
});
