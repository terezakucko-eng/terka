import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { createDb, runMigrations } from "@/db";
import {
  classSessions,
  classTypes,
  products,
  users,
  type ClassSession,
} from "@/db/schema";
import { saveSettings } from "@/lib/settings";

export async function testDb() {
  const h = createDb("pglite://memory");
  await runMigrations(h);
  // deterministic rules for tests
  await saveSettings(h.db, {
    cancellationHours: 12,
    bookingWindowDays: 30,
    welcomeFreeEntries: 1,
  });
  return h;
}

export const NOW = new Date("2026-10-05T08:00:00Z");
export const hours = (h: number) => new Date(NOW.getTime() + h * 3_600_000);

let n = 0;
export async function makeUser(db: Awaited<ReturnType<typeof testDb>>["db"], credits = 0) {
  const [u] = await db
    .insert(users)
    .values({
      email: `u${++n}@test.cz`,
      name: `Klient ${n}`,
      passwordHash: "x",
      creditBalance: credits,
    })
    .returning();
  return u;
}

export async function makeSession(
  db: Awaited<ReturnType<typeof testDb>>["db"],
  over: Partial<typeof classSessions.$inferInsert> = {},
): Promise<ClassSession> {
  const [ct] = await db
    .insert(classTypes)
    .values({ name: "Pilates", slug: `pilates-${++n}` })
    .returning();
  const [s] = await db
    .insert(classSessions)
    .values({
      classTypeId: ct.id,
      startsAt: hours(48),
      durationMin: 60,
      capacity: 2,
      creditCost: 1,
      dropInPrice: 25000,
      ...over,
    })
    .returning();
  return s;
}

export async function makeProduct(
  db: Awaited<ReturnType<typeof testDb>>["db"],
  over: Partial<typeof products.$inferInsert> & Pick<typeof products.$inferInsert, "kind">,
) {
  const [p] = await db
    .insert(products)
    .values({ name: "Produkt", price: 100000, ...over })
    .returning();
  return p;
}

/**
 * Runs again the statements of an older migration that contain `match` (all of them without it) – to rebuild the
 * content a later migration has since replaced (e.g. the pop-up as it was in November).
 */
export async function replay(db: Awaited<ReturnType<typeof testDb>>["db"], file: string, match = "") {
  for (const statement of readFileSync(`drizzle/${file}`, "utf8").split("--> statement-breakpoint"))
    if (statement.includes(match)) await db.execute(sql.raw(statement));
}

/** The bar and pop-up fields 0208 (Zumba pro Soničku, until Mon 7 Dec 17:00) takes over and backs up. */
export const SONICKA_KEYS = [
  "promoBar.text", "promoBar.linkLabel", "promoBar.linkUrl", "promoBar.linkLabel2", "promoBar.linkUrl2",
  "promoBar.until", "promoBar.showSpots", "promoBar.countdown", "promoBarNext.from",
  "popup.title", "popup.text", "popup.image", "popup.imageMobile", "popup.image2",
  "popup.buttonLabel", "popup.buttonUrl", "popup.buttonLabel2", "popup.buttonUrl2", "popup.buttonLabel3", "popup.buttonUrl3",
  "popup.repeatDay", "popup.showSpots", "popup.until", "popup.countdown", "popupNext.from",
];

/** Puts the content keys back from the backups a migration made under `prefix` (missing backup = the field was empty). */
async function restoreBackup(db: Awaited<ReturnType<typeof testDb>>["db"], prefix: string, list: string[]) {
  const keys = list.map((k) => `'${k}'`).join(", ");
  const done = `EXISTS (SELECT 1 FROM "content" h WHERE h."key" = '${prefix}hotovo')`;
  await db.execute(
    sql.raw(`UPDATE "content" c SET "value" = b."value" FROM "content" b WHERE b."key" = '${prefix}' || c."key" AND c."key" IN (${keys}) AND ${done}`),
  );
  await db.execute(
    sql.raw(`DELETE FROM "content" c WHERE c."key" IN (${keys}) AND ${done} AND NOT EXISTS (SELECT 1 FROM "content" b WHERE b."key" = '${prefix}' || c."key")`),
  );
  await db.execute(sql.raw(`DELETE FROM "content" WHERE "key" LIKE '${prefix}%'`));
}

/**
 * Puts the bar and the pop-up back as they were before 0208, the way its 17:00 undo does – tests of older
 * migrations then see their state whether or not 0208 ran (it only runs before Mon 7 Dec 17:00).
 */
export async function withoutSonicka(db: Awaited<ReturnType<typeof testDb>>["db"]) {
  await restoreBackup(db, "zaloha.sonicka.", SONICKA_KEYS);
}

/** The pop-up fields 0213 (Vánoční večírek taking turns with the combo until 20 Dec) changes and backs up. */
export const VECIREK_KEYS = [
  "popup.title", "popup.text", "popup.image", "popup.imageMobile", "popup.image2",
  "popup.buttonLabel", "popup.buttonUrl", "popup.buttonLabel2", "popup.buttonUrl2", "popup.buttonLabel3", "popup.buttonUrl3",
  "popup.repeatDay", "popup.showSpots", "popup.until", "popup.countdown",
  "popupNext.text", "popupNext.countdown", "popupNext.alternate",
];

/** The pop-up as before 0213 – for tests of older promo migrations. */
export async function withoutChristmasPopup(db: Awaited<ReturnType<typeof testDb>>["db"]) {
  await restoreBackup(db, "zaloha.vecirek.", VECIREK_KEYS);
}

/** The pop-up and bar fields 0215 (three events at once until 20 Dec) changes and backs up. */
export const TRI_KEYS = [
  "popup.title", "popup.text", "popup.image", "popup.imageMobile", "popup.image2", "popup.image3",
  "popup.buttonLabel", "popup.buttonUrl", "popup.buttonLabel2", "popup.buttonUrl2", "popup.buttonLabel3", "popup.buttonUrl3",
  "popup.benefit", "popup.benefit2", "popup.benefit3",
  "popup.repeatDay", "popup.showSpots", "popup.until", "popup.countdown",
  "popupNext.from", "popupNext.alternate",
  "promoBar.text", "promoBar.linkLabel", "promoBar.linkUrl", "promoBar.linkLabel2", "promoBar.linkUrl2",
  "promoBar.linkLabel3", "promoBar.linkUrl3", "promoBar.until", "promoBar.showSpots", "promoBar.countdown",
  "promoBarNext.from", "promoBarNext.alternate",
];

/** The pop-up and bar as before 0215 – for tests of older promo migrations (call it before withoutChristmasPopup). */
export async function withoutThreeEvents(db: Awaited<ReturnType<typeof testDb>>["db"]) {
  await restoreBackup(db, "zaloha.tri.", TRI_KEYS);
}

/** The cancellation e-mail as before 0213 (which adds „z důvodu nízké obsazenosti“ for one weekend). */
export async function withoutCancelReason(db: Awaited<ReturnType<typeof testDb>>["db"]) {
  await restoreBackup(db, "zaloha.zruseni.", ["emails.sessionCancelled.body"]);
}
