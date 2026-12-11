-- Vánoce v rozvrhu (přání studia 9. 12. 2026):
-- 1) Barre ve čtvrtek 24. 12. v 8:30 dostane štítek „🎄 Christmas edition“ (jen když termín ještě žádný štítek nemá).
-- 2) Neděle 20. 12.: nový termín „Vánoční večírek“ 17:30–18:30 – Special dance party (Zumba, Toning & The Mix)
--    + vánoční pokec ve studiu. Platí se jako běžná Zumba: lekce, cena, kapacita, lektor i sál se převezmou z nedělní
--    Zumby fitness v 18:00 téhož dne. Jen jednou.
-- 3) Nedělní Reformer fusion v 17:00 a Zumba fitness v 18:00 se zruší – ale jen když na nich nikdo není přihlášený
--    (zrušení s přihlášenými vrací vstupy a posílá e-maily, to udělá studio v administraci).
-- Opakované spuštění nic nezmění.

UPDATE "class_sessions" SET "badge" = '🎄 Christmas edition'
WHERE "id" = '857ae77c-4280-43ef-891b-dc9cbd896f04'
  AND "starts_at" = '2026-12-24 08:30:00+01'
  AND "badge" IS NULL;
--> statement-breakpoint
INSERT INTO "class_sessions" ("class_type_id", "instructor_id", "starts_at", "duration_min", "capacity", "credit_cost", "drop_in_price",
  "is_free", "no_free_entry", "drop_in_only", "ribbon", "room", "title", "note", "status")
SELECT z."class_type_id", z."instructor_id", '2026-12-20 17:30:00+01', 60, z."capacity", z."credit_cost", z."drop_in_price",
  false, false, false, false, z."room", 'Vánoční večírek', 'Special dance party (Zumba, Toning & The Mix) + vánoční pokec ve studiu', 'scheduled'
FROM "class_sessions" z
WHERE z."id" = '1a49e566-4101-4a1c-92bf-06ab7557c261'
  AND z."starts_at" = '2026-12-20 18:00:00+01'
  AND NOT EXISTS (SELECT 1 FROM "class_sessions" v WHERE v."starts_at" = '2026-12-20 17:30:00+01' AND v."title" = 'Vánoční večírek');
--> statement-breakpoint
UPDATE "class_sessions" s SET "status" = 'cancelled'
WHERE s."id" IN ('aa507f93-497a-4315-ba78-2f046c05af72', '1a49e566-4101-4a1c-92bf-06ab7557c261')
  AND s."starts_at" IN ('2026-12-20 17:00:00+01', '2026-12-20 18:00:00+01')
  AND s."status"::text = 'scheduled'
  AND EXISTS (SELECT 1 FROM "class_sessions" v WHERE v."starts_at" = '2026-12-20 17:30:00+01' AND v."title" = 'Vánoční večírek')
  AND NOT EXISTS (SELECT 1 FROM "bookings" b WHERE b."session_id" = s."id" AND b."status"::text <> 'cancelled');
