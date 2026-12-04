import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { classSessions, classTypes, settings } from "@/db/schema";
import { addDays, dateKey, pragueHour, pragueLocalToDate } from "@/lib/dates";
import { sessionNameSql } from "@/lib/session-name";
import { purgeSession } from "./cleanup";

/** Settings row remembering the day the morning clean-up last ran (it runs once a day). */
export const SWEEP_KEY = "emptyClassesSweptOn";
/** A run missed at the set hour still happens within this many hours – later lessons added that day are left alone. */
const CATCH_UP_HOURS = 2;

/**
 * Ráno v nastavenou hodinu (Nastavení → „Prázdné lekce“, 0 = vypnuto) zmizí z rozvrhu dnešní lekce,
 * na které není nikdo přihlášený – ani klient, ani pořadník, ani místo, které si drží studio.
 * Jen naplánované lekce, které ještě nezačaly; zrušené zůstávají (klienti mají vidět, že se nekonají).
 * Jednou za den: co studio přidá později ten den, zůstane. Vrátí smazané lekce (pro e-mail studiu).
 */
export async function sweepEmptyClasses(db: DB, hour: number, now = new Date()) {
  if (!Number.isInteger(hour) || hour < 1 || hour > 23) return [];
  const h = pragueHour(now);
  if (h < hour || h >= hour + CATCH_UP_HOURS) return [];
  const today = dateKey(now);
  // claim today's run, so two overlapping cron runs don't both do it
  const claimed = await db
    .insert(settings)
    .values({ key: SWEEP_KEY, value: today })
    .onConflictDoUpdate({ target: settings.key, set: { value: today }, setWhere: sql`${settings.value} <> ${JSON.stringify(today)}::jsonb` })
    .returning({ key: settings.key });
  if (!claimed.length) return [];
  const empty = await db
    .select({ id: classSessions.id, startsAt: classSessions.startsAt, name: sessionNameSql })
    .from(classSessions)
    .innerJoin(classTypes, eq(classSessions.classTypeId, classTypes.id))
    .where(
      and(
        sql`${classSessions.status}::text = 'scheduled'`,
        gte(classSessions.startsAt, now),
        lt(classSessions.startsAt, pragueLocalToDate(addDays(today, 1))),
        sql`not exists (select 1 from bookings b where b.session_id = ${classSessions.id} and b.status::text not in ('cancelled', 'no_show'))`,
      ),
    )
    .orderBy(asc(classSessions.startsAt));
  for (const s of empty) await purgeSession(db, s.id);
  return empty;
}
