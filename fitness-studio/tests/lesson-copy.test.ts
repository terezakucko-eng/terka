import { readFileSync } from "node:fs";
import { eq, like, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { classTypes, content } from "@/db/schema";
import { benefitList } from "@/lib/benefits";
import { MAX_FUN_FACTS, factTeaser, funFactLines, funFactList } from "@/lib/fun-facts";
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

describe("migration 0199: the 0197 texts tidied up", () => {
  it("replaces the clumsy lines where the 0197 text is still there, leaves the studio's own edits alone", async () => {
    const polish = async () => {
      for (const statement of readFileSync("drizzle/0199_lesson_copy_polish.sql", "utf8").split("--> statement-breakpoint")) await h.db.execute(sql.raw(statement));
    };
    const bySlug = async (slug: string) => (await h.db.select().from(classTypes).where(eq(classTypes.slug, slug)))[0];
    await run();
    // the studio rewrote Kettlebell's description in admin meanwhile
    await h.db.update(classTypes).set({ description: "Vlastní popis kettlebellu" }).where(eq(classTypes.slug, "kettlebell"));
    await polish();
    await polish();
    const all = (await h.db.select().from(classTypes)).map((t) => `${t.description}\n${t.benefits}`).join("\n");
    for (const clumsy of ["Kondice, která přijde sama", "u stolu i v zrcadle", "Nejjistější start", "které s věkem neubývají", "Inspirace na zdravé dobroty", "Jen si druhý den o něco víc všimneš svých rukou"])
      expect(all).not.toContain(clumsy);
    expect(benefitList((await bySlug("reformer-fusion")).benefits)).toContain("Vzpřímené držení těla – i po dni u počítače");
    expect(benefitList((await bySlug("zumba-fitness")).benefits)[0]).toBe("Kondice roste, aniž bys myslela na cvičení – prostě tančíš");
    expect((await bySlug("kettlebell")).description).toBe("Vlastní popis kettlebellu");
    expect(benefitList((await bySlug("kettlebell")).benefits)).toContain("Vydatný trénink, po kterém se cítíš silná");
  });
});

describe("migration 0200: Zdravé tělo shows off the kit", () => {
  it("names the equipment and the handstand where the earlier text is still there", async () => {
    const bySlug = async (slug: string) => (await h.db.select().from(classTypes).where(eq(classTypes.slug, slug)))[0];
    await run();
    for (const statement of readFileSync("drizzle/0199_lesson_copy_polish.sql", "utf8").split("--> statement-breakpoint")) await h.db.execute(sql.raw(statement));
    for (let i = 0; i < 2; i++)
      for (const statement of readFileSync("drizzle/0200_zdrave_telo_equipment.sql", "utf8").split("--> statement-breakpoint")) await h.db.execute(sql.raw(statement));
    const strength = await bySlug("zdrave-telo-silovy-trenink");
    for (const kit of ["posilovací klec s kladkami", "olympijské osy", "GHD", "žebřiny a hrazdy", "slam bally", "medicinbaly", "BikeErg", "airbike", "běžecký pás", "eliptický trenažér", "rotoped", "stojku"])
      expect(strength.description).toContain(kit);
    expect(benefitList(strength.benefits)).toHaveLength(5);
    expect((await bySlug("zdrave-telo-cardio-trenink")).description).toContain("BikeErg, airbike, běžecký pás");
  });
});

describe("migration 0201: the texts edited by a native speaker", () => {
  it("rewrites descriptions, benefits and facts where the earlier texts are still there, keeps the studio's own edits", async () => {
    // start from what the live site has: 0197, then 0199 and 0200 (facts back to none, so 0197 fills them in)
    await h.db.update(classTypes).set({ funFacts: "" });
    await run();
    const file = (name: string) => readFileSync(`drizzle/${name}.sql`, "utf8").split("--> statement-breakpoint");
    for (const name of ["0199_lesson_copy_polish", "0200_zdrave_telo_equipment"]) for (const statement of file(name)) await h.db.execute(sql.raw(statement));
    // the studio rewrote Barre's benefits in admin meanwhile
    await h.db.update(classTypes).set({ benefits: "Vlastní body studia" }).where(eq(classTypes.slug, "barre"));
    for (let i = 0; i < 2; i++) for (const statement of file("0201_lesson_copy_fixes")) await h.db.execute(sql.raw(statement));

    const all = await h.db.select().from(classTypes);
    const texts = all.map((t) => `${t.description}\n${t.benefits}`).join("\n");
    const facts = all.map((t) => t.funFacts).join("\n");
    for (const clumsy of ["šly samy", "pro skutečný život", "pár centimetrů a hodně smíchu", "v hlavě úplně čistá", "se kterou se švihá, dřepuje a zvedá", "rozproudí kondici", "nehraje jen do počtu", "drží tep nahoře", "beat"])
      expect(texts, clumsy).not.toContain(clumsy);
    for (const clumsy of ["tyčink", "jak moc tě omezuje", "My tě pošleme jen domů", "ani si nesundala klobouk", "vyvedli z fitness kongresu", "Silákům se pak říkalo", "sílu stisku", "„jen na oko“"])
      expect(facts, clumsy).not.toContain(clumsy);
    expect(texts).toContain("abys nákup unesla levou zadní, dítě zvedla, aniž by tě bolela záda, a do schodů vyšla bez zastávky");
    expect(texts).toContain("Na konci relaxace, ze které odcházíš jako znovuzrozená");
    expect(facts).toContain("My nikoho nenutíme, ale studená voda u nás teče – kdyby se ti chtělo. 😉");
    expect(facts).toContain("Barbra Streisand ale přišla jen jednou a celou lekci cvičila v klobouku.");
    const bySlug = (slug: string) => all.find((t) => t.slug === slug)!;
    expect(funFactList(bySlug("zumba-toning").funFacts)[0].source).toBe("https://doi.org/10.1519/JSC.0000000000002200");
    // what the studio wrote stays
    expect(bySlug("barre").benefits).toBe("Vlastní body studia");
    expect(bySlug("barre").description).toMatch(/^Barre není balet\./);
    for (const t of all.filter((t) => t.slug !== "barre" && t.slug !== "pilates")) {
      expect(benefitList(t.benefits), t.slug).toHaveLength(5);
      expect(funFactList(t.funFacts).length, t.slug).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("migration 0204: Balanchine, said so it makes sense", () => {
  it("tells the story of the dancer he sent to Pilates instead of the signing-in detail", async () => {
    await h.db.update(classTypes).set({ funFacts: "" });
    await run();
    const file = (name: string) => readFileSync(`drizzle/${name}.sql`, "utf8").split("--> statement-breakpoint");
    for (const name of ["0199_lesson_copy_polish", "0200_zdrave_telo_equipment", "0201_lesson_copy_fixes", "0204_fact_balanchine", "0204_fact_balanchine"])
      for (const statement of file(name)) await h.db.execute(sql.raw(statement));
    const [special] = await h.db.select().from(classTypes).where(eq(classTypes.slug, "reformer-special"));
    expect(special.funFacts).not.toContain("nemusel zapisovat");
    expect(special.funFacts).toContain("posílal k Pilatesovi i své tanečnice – třeba mladou Romanu Kryzanowskou se slabými kotníky");
    expect(funFactList(special.funFacts)).toHaveLength(3);
  });
});

describe("factTeaser", () => {
  it("takes the first sentence, marks that more follows, cuts a long one at a word", () => {
    expect(factTeaser("Zumba vznikla omylem. Mladý lektor zapomněl kazetu.")).toBe("Zumba vznikla omylem. …");
    expect(factTeaser("Posilování pomáhá i hlavě.")).toBe("Posilování pomáhá i hlavě.");
    expect(factTeaser("„Fyzická zdatnost je prvním předpokladem štěstí,“ napsal Joseph Pilates.")).toBe("„Fyzická zdatnost je prvním předpokladem štěstí,“ napsal Joseph Pilates.");
    const long = factTeaser("Slovo ".repeat(40).trim() + ".");
    expect(long.length).toBeLessThanOrEqual(141);
    expect(long.endsWith("…")).toBe(true);
  });
});

describe("migration 0205: dancing, memory and happiness", () => {
  it("adds the dementia and silent-disco studies to Zumba, moves the calories to Toning", async () => {
    await h.db.update(classTypes).set({ funFacts: "" });
    await run();
    const file = (name: string) => readFileSync(`drizzle/${name}.sql`, "utf8").split("--> statement-breakpoint");
    for (const name of ["0199_lesson_copy_polish", "0200_zdrave_telo_equipment", "0201_lesson_copy_fixes", "0205_dance_memory_happiness", "0205_dance_memory_happiness"])
      for (const statement of file(name)) await h.db.execute(sql.raw(statement));
    const bySlug = async (slug: string) => funFactList((await h.db.select().from(classTypes).where(eq(classTypes.slug, slug)))[0].funFacts);
    const zumba = await bySlug("zumba-fitness");
    expect(zumba.map((f) => f.source)).toEqual([
      "https://thenationalnews.com/lifestyle/wellbeing/guest-column-beto-perez-on-creating-zumba-and-the-importance-of-having-fun-1.10793",
      "https://doi.org/10.1056/NEJMoa022252",
      "https://doi.org/10.1016/j.evolhumbehav.2016.02.004",
    ]);
    expect(zumba[1].text).toContain("tanec byl jediný pohyb, který souvisel s výrazně nižším rizikem demence");
    const toning = await bySlug("zumba-toning");
    expect(toning).toHaveLength(3);
    expect(toning[2].text).toContain("369 kcal");
  });
});

