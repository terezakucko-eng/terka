import { readFileSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { announcements, campaigns, content } from "@/db/schema";
import { testDb } from "./helpers";

let h: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  h = await testDb();
});
afterAll(async () => h.close());

const run = async () => {
  for (const statement of readFileSync("drizzle/0203_early_bird_november_only.sql", "utf8").split("--> statement-breakpoint")) await h.db.execute(sql.raw(statement));
};
const OLD =
  "Dárek za včasnou rezervaci: kdo si sjedná nové členství se závazkem s počátkem od 1. 11. 2026 do 1. 1. 2027 (i v předprodeji na rok 2027, včetně Členství Reformer), dostane 4 vstupy na Reformer fusion bez doplatku, platné od 1. 1. do 31. 12. 2027; kdo si ho sjedná do 30. 11. 2026, dostane v prosinci navíc dárek od Fitness Ježíška. Členství sjednaná dříve ani od ledna 2027 se dárku netýkají. Nevyužité vstupy propadají.";

describe("migration 0203: the 4× Reformer gift was only for those signed up by 30 Nov", () => {
  it("fixes the saved terms, the board post and the e-mail draft, once", async () => {
    await h.db.insert(content).values({ key: "terms.body", value: `## 4. Členství\n- ${OLD}\n\n## 5. Platby` }).onConflictDoUpdate({ target: content.key, set: { value: `## 4. Členství\n- ${OLD}\n\n## 5. Platby` } });
    await run();
    await run();
    const terms = (await h.db.select().from(content).where(eq(content.key, "terms.body")))[0].value;
    expect(terms).toContain("kdo si do 30. 11. 2026 sjednal nové členství");
    expect(terms).toContain("Členství sjednaná od 1. 12. 2026 se dárku netýkají");
    expect(terms).not.toContain("kdo si sjedná nové členství");

    const [post] = await h.db.select().from(announcements).where(eq(announcements.id, "ec9596c8-12e0-4cf2-97ff-d54610740a2d"));
    const [mail] = await h.db.select().from(campaigns).where(eq(campaigns.id, "1b19f3f2-85a4-450e-a725-1e2a51640f4f"));
    for (const body of [post.body, mail.body]) {
      expect(body).toContain("4 lekce Reformer bez doplatku – do 30. 11.");
      expect(body).toContain("Kdo si do 30. 11. 2026 sjednal nové členství se závazkem na rok 2027");
      expect(body).toContain("Kdo se přihlásí až v prosinci, dárek už nedostane.");
      expect(body).not.toContain("31. 12. 2026");
    }
  });

  it("leaves terms the studio wrote itself alone", async () => {
    await h.db.update(content).set({ value: "Vlastní podmínky studia" }).where(eq(content.key, "terms.body"));
    await run();
    expect((await h.db.select().from(content).where(eq(content.key, "terms.body")))[0].value).toBe("Vlastní podmínky studia");
  });
});
