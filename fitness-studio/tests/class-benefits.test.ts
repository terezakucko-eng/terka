import { readFileSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { classTypes } from "@/db/schema";
import { benefitList, MAX_BENEFITS } from "@/lib/benefits";
import { testDb } from "./helpers";

let h: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  h = await testDb();
});
afterAll(async () => h.close());

const run = async () => {
  for (const statement of readFileSync("drizzle/0192_class_benefits_texts.sql", "utf8").split("--> statement-breakpoint")) await h.db.execute(sql.raw(statement));
};

describe("benefitList", () => {
  it("reads one benefit per line, without bullets, blanks or repeats", () => {
    expect(benefitList("- Pevný střed těla\n\n• Lepší kondice\r\n  * zdravá záda  \nLepší kondice\n– Dobrá nálada")).toEqual([
      "Pevný střed těla",
      "Lepší kondice",
      "zdravá záda",
      "Dobrá nálada",
    ]);
    expect(benefitList("")).toEqual([]);
    expect(benefitList(null)).toEqual([]);
    expect(benefitList(Array.from({ length: 10 }, (_, i) => `Bod ${i}`).join("\n"))).toHaveLength(MAX_BENEFITS);
  });
});

describe("migration 0192: benefits for every lesson", () => {
  it("gives each of the studio's lessons four benefits once and keeps what the studio wrote itself", async () => {
    // some lessons already come from earlier migrations – start them from an empty list like on the live site
    const add = async (name: string, slug: string, benefits = "") => {
      const [had] = await h.db.update(classTypes).set({ name, benefits }).where(eq(classTypes.slug, slug)).returning();
      return had?.id ?? (await h.db.insert(classTypes).values({ name, slug, benefits }).returning())[0].id;
    };
    const ids = {
      zumba: await add("Zumba fitness", "zumba-fitness"),
      toning: await add("Zumba Toning", "zumba-toning"),
      duo: await add("Reformer Duo", "reformer-duo"),
      fusion: await add("Reformer fusion", "reformer-fusion"),
      special: await add("Reformer special", "reformer-special"),
      strong: await add("Strong Nation", "strong-nation-60"),
      zdrave: await add("Zdravé tělo | silový trénink", "zdrave-telo-silovy-trenink"),
      bosu: await add("BOSU", "bosu"),
      individual: await add("Individuální trénink", "individualni-trenink"),
      barre: await add("Barre", "barre"),
      deepwork: await add("DeepWork", "deepwork"),
      brunch: await add("Fitness brunch", "fitness-brunch"),
      kettlebell: await add("Kettlebell", "kettlebell"),
    };
    const cardio = await add("Zdravé tělo | cardio trénink", "zdrave-telo-cardio-trenink");
    const own = await add("Pilates", "pilates", "Vlastní text studia");

    await run();

    const benefits = async (id: string) => (await h.db.select().from(classTypes).where(eq(classTypes.id, id)))[0].benefits;
    for (const [k, id] of Object.entries(ids)) expect(benefitList(await benefits(id)), k).toHaveLength(4);
    expect(await benefits(ids.kettlebell)).toContain("malíčkem");
    expect(await benefits(ids.duo)).toContain("jen pro vás dva");
    expect(await benefits(cardio)).toBe("");
    expect(await benefits(own)).toBe("Vlastní text studia");

    await h.db.update(classTypes).set({ benefits: "Upraveno v adminu" }).where(eq(classTypes.id, ids.barre));
    await run();
    expect(await benefits(ids.barre)).toBe("Upraveno v adminu");
    expect(benefitList(await benefits(ids.zumba))).toHaveLength(4);
  });
});
