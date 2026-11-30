import { readFileSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { classTypes } from "@/db/schema";
import { benefitList } from "@/lib/benefits";
import { testDb } from "./helpers";

let h: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  h = await testDb();
});
afterAll(async () => h.close());

const run = async (file: string) => {
  for (const statement of readFileSync(file, "utf8").split("--> statement-breakpoint")) await h.db.execute(sql.raw(statement));
};
// start each lesson from an empty list, as on the live site before 0192
const lesson = async (name: string, slug: string) => {
  const [had] = await h.db.update(classTypes).set({ name, benefits: "" }).where(eq(classTypes.slug, slug)).returning();
  return had?.id ?? (await h.db.insert(classTypes).values({ name, slug }).returning())[0].id;
};
const benefits = async (id: string) => (await h.db.select().from(classTypes).where(eq(classTypes.id, id)))[0].benefits;

describe("migration 0193: the three Reformer lessons sell themselves better", () => {
  it("replaces the first texts once and leaves the studio's own wording alone", async () => {
    const fusion = await lesson("Reformer fusion", "reformer-fusion");
    const special = await lesson("Reformer special", "reformer-special");
    const duo = await lesson("Reformer Duo", "reformer-duo");

    await run("drizzle/0192_class_benefits_texts.sql");
    expect(await benefits(duo)).toContain("Společný zážitek");
    await run("drizzle/0193_reformer_benefits.sql");
    await run("drizzle/0193_reformer_benefits.sql");

    expect(benefitList(await benefits(fusion))[0]).toBe("Vypadá to jako mučidlo, odcházíš jako znovuzrozená");
    expect(await benefits(fusion)).toContain("Malá skupina");
    expect(await benefits(special)).toContain("Tři hodiny jen pro tebe");
    const d = benefitList(await benefits(duo));
    expect(d).toHaveLength(5);
    expect(d.join(" ")).toContain("Jen dvě místa");
    expect(d.join(" ")).toContain("nebo přijď sama");
    for (const id of [fusion, special, duo]) expect(benefitList(await benefits(id)).length).toBeLessThanOrEqual(6);

    await h.db.update(classTypes).set({ benefits: "Vlastní text" }).where(eq(classTypes.id, fusion));
    await run("drizzle/0193_reformer_benefits.sql");
    expect(await benefits(fusion)).toBe("Vlastní text");
  });
});
