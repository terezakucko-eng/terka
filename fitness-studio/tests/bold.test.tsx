import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { classTypes, content } from "@/db/schema";
import { Em } from "@/components/em";
import { stripEm } from "@/lib/em";
import { factTeaser, funFactList } from "@/lib/fun-facts";
import { testDb } from "./helpers";

let h: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  h = await testDb();
});
afterAll(async () => h.close());

const statements = (name: string) => readFileSync(`drizzle/${name}.sql`, "utf8").split("--> statement-breakpoint");
const run = async (...names: string[]) => {
  for (const name of names) for (const statement of statements(name)) await h.db.execute(sql.raw(statement));
};

describe("Em: **bold** words in plain texts", () => {
  it("renders the marked words in bold, drops a lone mark, keeps the typography", () => {
    expect(renderToStaticMarkup(<Em text="Barre **není balet**. Tutu potřeba nejsou." />)).toBe(
      'Barre <strong class="font-semibold text-les">není balet</strong>. Tutu potřeba nejsou.',
    );
    expect(renderToStaticMarkup(<Em text="Jen ** jedna" />)).toBe("Jen  jedna");
    expect(renderToStaticMarkup(<Em text="" />)).toBe("");
    expect(stripEm("**Zumba** vznikla **omylem**.")).toBe("Zumba vznikla omylem.");
  });

  it("a teaser ends after a sentence closed inside the bold marks", () => {
    expect(factTeaser("**Zumba vznikla omylem.** Mladý lektor zapomněl kazetu.")).toBe("**Zumba vznikla omylem.** …");
  });
});

describe("migration 0206: important words in the lesson texts", () => {
  it("marks them where today's texts are, leaves the studio's own ones, once", async () => {
    // the studio's lessons as on the live site
    const add = async (name: string, slug: string) => {
      const [had] = await h.db.update(classTypes).set({ name, funFacts: "" }).where(eq(classTypes.slug, slug)).returning();
      if (!had) await h.db.insert(classTypes).values({ name, slug });
    };
    for (const [name, slug] of [
      ["Zumba fitness", "zumba-fitness"], ["Zumba Toning", "zumba-toning"], ["Reformer Duo", "reformer-duo"], ["Reformer fusion", "reformer-fusion"],
      ["Reformer special", "reformer-special"], ["Strong Nation", "strong-nation-60"], ["Zdravé tělo | silový trénink", "zdrave-telo-silovy-trenink"],
      ["Zdravé tělo | cardio trénink", "zdrave-telo-cardio-trenink"], ["BOSU", "bosu"], ["Individuální trénink", "individualni-trenink"],
      ["Barre", "barre"], ["DeepWork", "deepwork"], ["Fitness brunch", "fitness-brunch"], ["Kettlebell", "kettlebell"],
    ])
      await add(name, slug);
    await h.db.update(classTypes).set({ funFacts: "" });
    await run("0197_lesson_copy_2027", "0199_lesson_copy_polish", "0200_zdrave_telo_equipment", "0201_lesson_copy_fixes", "0204_fact_balanchine", "0205_dance_memory_happiness");
    await h.db.update(classTypes).set({ description: "Vlastní popis" }).where(eq(classTypes.slug, "kettlebell"));
    const before = Object.fromEntries((await h.db.select().from(classTypes)).map((t) => [t.slug, t]));
    await run("0206_bold_lesson_texts", "0206_bold_lesson_texts");
    const after = Object.fromEntries((await h.db.select().from(classTypes)).map((t) => [t.slug, t]));
    expect(after.barre.description).toMatch(/^\*\*Barre není balet\.\*\* Je to chytré posilování/);
    expect(after["zumba-fitness"].benefits.split("\n")[0]).toBe("**Lepší kondice** bez pocitu, že cvičíš");
    expect(funFactList(after["zumba-fitness"].funFacts)[0].text).toMatch(/^\*\*Zumba vznikla omylem\.\*\*/);
    // the texts are the same apart from the marks
    for (const slug of ["barre", "zumba-fitness", "reformer-special", "bosu"]) {
      expect(stripEm(after[slug].description)).toBe(before[slug].description);
      expect(stripEm(after[slug].benefits)).toBe(before[slug].benefits);
      expect(stripEm(after[slug].funFacts)).toBe(before[slug].funFacts);
    }
    expect(after.kettlebell.description).toBe("Vlastní popis");
    expect(after.kettlebell.benefits).toContain("**Celé tělo**");
  });
});

describe("migration 0207: important words on the home page, the lessons intro, the pop-up and the bar", () => {
  it("bolds the phrases where they are, fixes the tour's typo, once – the rest of the text stays", async () => {
    const tour =
      "Sál na skupinové lekce s podiem. Reformery, kettlebelly, spousta dalšího nářadí, cardio zóna i mini-posilovna. Nápoje na lekce zdarma. Deodorant najdeš v koupelně spoku s dalšími drobnostmi.";
    const rows: Record<string, string> = {
      "homeCharacter.lead": "Co ti dnes chybí? Energie, síla, rovnováha nebo chvíle pro sebe? Vyber si.",
      "site.claim": "Nemusíš nikomu nic dokazovat. Tenhle čas je tvůj. Prožij ho po svém.",
      "homeTour.text": tour,
      "homeSteps.s1Text": "Účet máš za minutu – a první lekci od nás dostaneš zdarma!",
      "homeSteps.s2Text": "Plno? Zapiš se do pořadníku – uvolněné místo ti přidělíme.",
      "homeSteps.s3Text": "Kredit nebo členství. Storno zdarma do 12 h před lekcí.",
      "classes.intro": "Tanec, síla i relaxace. Vyber si podle nálady!",
      "promoBarNext.text": "Udělej si radost: 🥐 Barre + Brunch a ✨ Reformer Special – přihlašování běží",
      "site.description": "Tenhle čas je tvůj.",
    };
    for (const [key, value] of Object.entries(rows)) await h.db.insert(content).values({ key, value }).onConflictDoUpdate({ target: content.key, set: { value } });
    await run("0207_bold_site_texts", "0207_bold_site_texts");
    const v = Object.fromEntries((await h.db.select().from(content).where(inArray(content.key, Object.keys(rows)))).map((r) => [r.key, r.value]));
    expect(v["homeCharacter.lead"]).toBe("Co ti dnes chybí? **Energie, síla, rovnováha nebo chvíle pro sebe**? Vyber si.");
    expect(v["site.claim"]).toBe("Nemusíš nikomu nic dokazovat. **Tenhle čas je tvůj.** Prožij ho po svém.");
    expect(v["homeTour.text"]).toContain("**Reformery, kettlebelly, spousta dalšího nářadí, cardio zóna i mini-posilovna**. **Nápoje na lekce zdarma.**");
    expect(v["homeTour.text"]).toContain("spolu s dalšími drobnostmi");
    expect(v["homeSteps.s1Text"]).toContain("**první lekci od nás dostaneš zdarma**!");
    expect(v["homeSteps.s2Text"]).toContain("**Zapiš se do pořadníku**");
    expect(v["homeSteps.s3Text"]).toContain("**Storno zdarma do 12 h před lekcí**");
    expect(v["classes.intro"]).toBe("Tanec, síla i relaxace. **Vyber si podle nálady!**");
    expect(v["promoBarNext.text"]).toBe("Udělej si radost: 🥐 **Barre + Brunch** a ✨ **Reformer Special** – přihlašování běží");
    // other keys (e.g. the description for Google) are left alone
    expect(v["site.description"]).toBe("Tenhle čas je tvůj.");
  });
});
