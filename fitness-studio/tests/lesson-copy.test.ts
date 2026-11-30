import { readFileSync } from "node:fs";
import { eq, like, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { classTypes, content } from "@/db/schema";
import { benefitList } from "@/lib/benefits";
import { MAX_FUN_FACTS, funFactLines, funFactList } from "@/lib/fun-facts";
import { testDb } from "./helpers";

let h: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  h = await testDb();
});
afterAll(async () => h.close());

const run = async () => {
  for (const statement of readFileSync("drizzle/0197_lesson_copy_2027.sql", "utf8").split("--> statement-breakpoint")) await h.db.execute(sql.raw(statement));
};

describe("funFactList", () => {
  it("reads one fact per line with its source after „ | “, without bullets, blanks or repeats, at most three", () => {
    expect(funFactList("- Reformer má patent z roku 1927. | https://patents.google.com/patent/US1621477A/en\n\n• Bez zdroje\nBez zdroje | https://x.cz")).toEqual([
      { text: "Reformer má patent z roku 1927.", source: "https://patents.google.com/patent/US1621477A/en" },
      { text: "Bez zdroje", source: null },
    ]);
    // a bar that isn't followed by a web address stays part of the text
    expect(funFactList("Jin | jang")).toEqual([{ text: "Jin | jang", source: null }]);
    expect(funFactLines(Array.from({ length: 6 }, (_, i) => `Fakt ${i}`).join("\n"))).toHaveLength(MAX_FUN_FACTS);
    expect(funFactList("")).toEqual([]);
    expect(funFactList(null)).toEqual([]);
  });
});

describe("migration 0197: new texts for every lesson", () => {
  it("rewrites description and benefits, adds „Víš, že…?“ with sources – and keeps the old texts as a backup", async () => {
    // the studio's lessons as on the live site, with their old texts
    const add = async (name: string, slug: string) => {
      const old = { name, description: `Starý popis ${name}`, benefits: `Starý bod ${name}`, funFacts: "" };
      const [had] = await h.db.update(classTypes).set(old).where(eq(classTypes.slug, slug)).returning();
      return had?.id ?? (await h.db.insert(classTypes).values({ ...old, slug }).returning())[0].id;
    };
    const ids = {
      zumba: await add("Zumba fitness", "zumba-fitness"),
      toning: await add("Zumba Toning", "zumba-toning"),
      duo: await add("Reformer Duo", "reformer-duo"),
      fusion: await add("Reformer fusion", "reformer-fusion"),
      special: await add("Reformer special", "reformer-special"),
      strong: await add("Strong Nation", "strong-nation-60"),
      zdrave: await add("Zdravé tělo | silový trénink", "zdrave-telo-silovy-trenink"),
      cardio: await add("Zdravé tělo | cardio trénink", "zdrave-telo-cardio-trenink"),
      bosu: await add("BOSU", "bosu"),
      individual: await add("Individuální trénink", "individualni-trenink"),
      barre: await add("Barre", "barre"),
      deepwork: await add("DeepWork", "deepwork"),
      brunch: await add("Fitness brunch", "fitness-brunch"),
      kettlebell: await add("Kettlebell", "kettlebell"),
    };
    const other = await add("Pilates na podložce", "pilates");
    await h.db.delete(content).where(like(content.key, "zaloha.lekce.%"));

    await run();
    const lesson = async (id: string) => (await h.db.select().from(classTypes).where(eq(classTypes.id, id)))[0];
    const after = Object.fromEntries(await Promise.all(Object.entries(ids).map(async ([k, id]) => [k, await lesson(id)] as const)));
    for (const [k, t] of Object.entries(after)) {
      expect(t.description, k).not.toMatch(/^Starý popis/);
      expect(t.description.length, k).toBeGreaterThan(200);
      expect(benefitList(t.benefits), k).toHaveLength(5);
      const facts = funFactList(t.funFacts);
      expect(facts.length, k).toBeGreaterThanOrEqual(2);
      for (const f of facts.filter((f) => f.source)) expect(f.source, k).toMatch(/^https:\/\/\S+$/);
    }
    // the practical bits stay: socks on the reformers, pairs on Reformer special
    for (const k of ["fusion", "duo", "special"]) expect(after[k].description, k).toContain("protiskluzové ponožky");
    expect(after.special.description).toContain("Cvičí se ve dvojicích na šesti strojích");
    // Barre is not ballet
    expect(after.barre.description).toMatch(/^Barre není balet\./);
    expect(after.barre.description).not.toMatch(/tančí|tančíme/);
    expect(after.zdrave.description).toContain("veslo, SkiErg a činky");
    expect(after.cardio.description).toMatch(/^Zdravé tělo cardio/);
    expect(after.deepwork.description).toMatch(/^DeepWork/);
    // a lesson nobody wrote for stays as it was
    expect((await lesson(other)).description).toBe("Starý popis Pilates na podložce");

    // the old texts are kept in Obsah webu
    const backup = Object.fromEntries((await h.db.select().from(content).where(like(content.key, "zaloha.lekce.%"))).map((r) => [r.key, r.value]));
    expect(backup["zaloha.lekce.barre.popis"]).toBe("Starý popis Barre");
    expect(backup["zaloha.lekce.kettlebell.benefity"]).toBe("Starý bod Kettlebell");

    // a rerun keeps the first backup and the studio's own facts
    await h.db.update(classTypes).set({ funFacts: "Vlastní zajímavost studia" }).where(eq(classTypes.id, ids.barre));
    await run();
    expect((await h.db.select().from(content).where(eq(content.key, "zaloha.lekce.barre.popis")))[0].value).toBe("Starý popis Barre");
    expect((await lesson(ids.barre)).funFacts).toBe("Vlastní zajímavost studia");
    expect((await lesson(ids.zumba)).description).toBe(after.zumba.description);
  });
});
