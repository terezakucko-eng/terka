-- Přání studia 11. 12. 2026:
-- 1) Vánoční večírek (ne 20. 12. 17:30) dostane vlastní popis místo popisu Zumby: tři dvacetiminutové části, na své si
--    přijdou netanečníci i tanečníci. Jen když termín vlastní popis ještě nemá.
-- 2) Zítřejší Barre + Brunch (so 12. 12.) se ruší – v kombo pop-upu zůstane jen sobota 23. 1. a odpočet na ni.
-- 3) Do 20. 12. se v pop-upu po dnech střídá kombo s pozvánkou na Vánoční večírek (první okno, „Do“ 20. 12.); od 21. 12.
--    je zase jen kombo. Jen když je první okno volné (prázdné nebo skončené) a v druhém je kombo.
-- 4) E-mail „Lekce se nekoná“ dočasně s důvodem „z důvodu nízké obsazenosti“ – na zrušení sobotních lekcí. Původní text
--    se uloží do zaloha.zruseni.* a další migrace ho vrátí. Opakované spuštění nic nezmění.

-- 0) Záloha pop-upu (obě okna, která se tu mění) do zaloha.vecirek.* – kdyby se to mělo vrátit. Jen jednou.
INSERT INTO "content" ("key", "value", "updated_at")
SELECT 'zaloha.vecirek.' || "key", "value", now() FROM "content"
WHERE "key" IN (
  'popup.title', 'popup.text', 'popup.image', 'popup.imageMobile', 'popup.image2',
  'popup.buttonLabel', 'popup.buttonUrl', 'popup.buttonLabel2', 'popup.buttonUrl2', 'popup.buttonLabel3',
  'popup.buttonUrl3', 'popup.repeatDay', 'popup.showSpots', 'popup.until', 'popup.countdown',
  'popupNext.text', 'popupNext.countdown', 'popupNext.alternate'
)
  AND NOT EXISTS (SELECT 1 FROM "content" h WHERE h."key" = 'zaloha.vecirek.hotovo')
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
UPDATE "class_sessions"
SET "description" = 'Večírek má **tři dvacetiminutové části**: Zumbu, Toning a The Mix. Na své si přijdou **netanečníci i tanečníci** – stačí chuť se hýbat a dobrá nálada. 🎄'
WHERE "id" = '24b16ae5-9f78-4f4d-b5ce-2a03859ceb97' AND "title" = 'Vánoční večírek' AND "description" IS NULL;
--> statement-breakpoint
UPDATE "content"
SET "value" = replace("value", '**🥐 Barre + Brunch · soboty 12. 12. a 23. 1. v 8:30**', '**🥐 Barre + Brunch · sobota 23. 1. v 8:30**'), "updated_at" = now()
WHERE "key" = 'popupNext.text' AND strpos("value", '**🥐 Barre + Brunch · soboty 12. 12. a 23. 1. v 8:30**') > 0;
--> statement-breakpoint
UPDATE "content"
SET "value" = $c$2027-01-23 08:30 | 🥐 Barre + Brunch začíná za
2027-01-29 16:00 | ✨ Reformer Special začíná za$c$, "updated_at" = now()
WHERE "key" = 'popupNext.countdown' AND "value" = $c$2026-12-12 08:30 | 🥐 Barre + Brunch začíná za
2027-01-23 08:30 | 🥐 Další Barre + Brunch začíná za
2027-01-29 16:00 | ✨ Reformer Special začíná za$c$;
--> statement-breakpoint
INSERT INTO "content" ("key", "value", "updated_at")
SELECT v."key", v."value", now() FROM (VALUES
  ('popup.title', '🎄 Vánoční večírek ve studiu'),
  ('popup.text', $t$**Neděle 20. 12. v 17:30** – Special dance party ve třech dvacetiminutových částech: Zumba, Toning a The Mix. Na své si přijdou **netanečníci i tanečníci**. A k tomu vánoční pokec ve studiu. 💃

Platíš stejně jako na běžnou Zumbu.$t$),
  ('popup.image', '/media/cb251bf3-77ea-490f-8be0-1b06c6da8787.webp'),
  ('popup.imageMobile', ''),
  ('popup.image2', ''),
  ('popup.buttonLabel', 'Chci na večírek'),
  ('popup.buttonUrl', '/rozvrh/24b16ae5-9f78-4f4d-b5ce-2a03859ceb97'),
  ('popup.buttonLabel2', ''),
  ('popup.buttonUrl2', ''),
  ('popup.buttonLabel3', ''),
  ('popup.buttonUrl3', ''),
  ('popup.repeatDay', ''),
  ('popup.showSpots', 'ano'),
  ('popup.until', '2026-12-20'),
  ('popup.countdown', '2026-12-20 17:30 | 🎄 Vánoční večírek začíná za'),
  ('popupNext.alternate', 'ano'),
  ('zaloha.vecirek.hotovo', 'ano')
) AS v("key", "value")
WHERE EXISTS (SELECT 1 FROM "content" x WHERE x."key" = 'popupNext.title' AND x."value" = 'Dvě akce, na které se budeš těšit ✨')
  AND (NOT EXISTS (SELECT 1 FROM "content" x WHERE x."key" = 'popup.title' AND x."value" <> '')
    OR EXISTS (SELECT 1 FROM "content" x WHERE x."key" = 'popup.until' AND x."value" ~ '^\d{4}-\d{2}-\d{2}$' AND x."value" < '2026-12-11'))
ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updated_at" = now();
--> statement-breakpoint
INSERT INTO "content" ("key", "value", "updated_at")
SELECT 'zaloha.zruseni.' || "key", "value", now() FROM "content"
WHERE "key" = 'emails.sessionCancelled.body'
  AND NOT EXISTS (SELECT 1 FROM "content" h WHERE h."key" = 'zaloha.zruseni.hotovo')
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "content" ("key", "value", "updated_at")
SELECT v."key", v."value", now() FROM (VALUES
  ('emails.sessionCancelled.body', $b$Ahoj {{osloveni}},

moc se omlouváme, ale z důvodu nízké obsazenosti rušíme lekci {{lekce}}. {{vraceni}}

Těšíme se na tebe na některé z dalších lekcí: {{odkaz}}$b$),
  ('zaloha.zruseni.hotovo', 'ano')
) AS v("key", "value")
WHERE NOT EXISTS (SELECT 1 FROM "content" h WHERE h."key" = 'zaloha.zruseni.hotovo')
ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updated_at" = now();
