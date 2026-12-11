-- Přání studia 11. 12. 2026: v pop-upu i v liště všechny tři akce najednou, přehledně.
-- 1) Pop-up do 20. 12.: tři karty pod sebou (Vánoční večírek 20. 12., Barre + Brunch 23. 1., Reformer Special 29. 1.) –
--    obrázek, název a datum z rozvrhu, věta o tom, co ti akce dá, a motivační tlačítko. Volná místa se neukazují.
--    Místo střídání po dnech s kombem (0213): kombo (druhé okno) naskočí samo až od 21. 12.
-- 2) Lišta do 20. 12.: tři tlačítka s daty; od 21. 12. zase lišta s brunchem a Reformerem (druhá lišta, už bez střídání).
-- Jen když je v prvním okně pořád pozvánka na večírek z 0213 a v druhém kombo. Předtím záloha do zaloha.tri.*.
-- Opakované spuštění nic nezmění.

INSERT INTO "content" ("key", "value", "updated_at")
SELECT 'zaloha.tri.' || "key", "value", now() FROM "content"
WHERE "key" IN (
  'popup.title', 'popup.text', 'popup.image', 'popup.imageMobile', 'popup.image2', 'popup.image3',
  'popup.buttonLabel', 'popup.buttonUrl', 'popup.buttonLabel2', 'popup.buttonUrl2', 'popup.buttonLabel3', 'popup.buttonUrl3',
  'popup.benefit', 'popup.benefit2', 'popup.benefit3',
  'popup.repeatDay', 'popup.showSpots', 'popup.until', 'popup.countdown',
  'popupNext.from', 'popupNext.alternate',
  'promoBar.text', 'promoBar.linkLabel', 'promoBar.linkUrl', 'promoBar.linkLabel2', 'promoBar.linkUrl2',
  'promoBar.linkLabel3', 'promoBar.linkUrl3', 'promoBar.until', 'promoBar.showSpots', 'promoBar.countdown',
  'promoBarNext.from', 'promoBarNext.alternate'
)
  AND NOT EXISTS (SELECT 1 FROM "content" h WHERE h."key" = 'zaloha.tri.hotovo')
  AND EXISTS (SELECT 1 FROM "content" x WHERE x."key" = 'popup.title' AND x."value" = '🎄 Vánoční večírek ve studiu')
  AND EXISTS (SELECT 1 FROM "content" x WHERE x."key" = 'popupNext.title' AND x."value" = 'Dvě akce, na které se budeš těšit ✨')
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "content" ("key", "value", "updated_at")
SELECT v."key", v."value", now() FROM (VALUES
  ('popup.title', 'Tři akce, na které se můžeš těšit ✨'),
  ('popup.text', 'Vyber si jednu, nebo si dopřej všechny tři. 💛'),
  ('popup.image', '/media/cb251bf3-77ea-490f-8be0-1b06c6da8787.webp'),
  ('popup.imageMobile', ''),
  ('popup.image2', coalesce(
    (SELECT nullif("value", '') FROM "content" WHERE "key" = 'popupNext.image'),
    (SELECT nullif("image_url", '') FROM "class_types" WHERE "slug" = 'fitness-brunch'),
    '')),
  ('popup.image3', coalesce(
    (SELECT nullif("value", '') FROM "content" WHERE "key" = 'popupNext.image2'),
    (SELECT nullif("image_url", '') FROM "class_types" WHERE "slug" = 'reformer-special'),
    '')),
  ('popup.buttonLabel', 'Jdu se vyřádit'),
  ('popup.buttonUrl', '/rozvrh/24b16ae5-9f78-4f4d-b5ce-2a03859ceb97'),
  ('popup.buttonLabel2', 'Dopřeju si brunch'),
  ('popup.buttonUrl2', '/rozvrh/e0e9f830-6fe0-4b03-94bc-b5bc33a22feb'),
  ('popup.buttonLabel3', 'Chci to zažít'),
  ('popup.buttonUrl3', '/rozvrh/22e83185-2450-44e8-b181-d68be9dcbdb5'),
  ('popup.benefit', 'Vytančíš ze sebe předvánoční shon a naladíš se na svátky.'),
  ('popup.benefit2', 'Zpevníš celé tělo u tyče a pak tě čeká společná snídaně.'),
  ('popup.benefit3', 'Pochopíš každý cvik a odneseš si skripta i dárek 🎁'),
  ('popup.repeatDay', ''),
  ('popup.showSpots', ''),
  ('popup.until', '2026-12-20'),
  ('popup.countdown', '2026-12-20 17:30 | 🎄 Vánoční večírek začíná za'),
  ('popupNext.from', '2026-12-21'),
  ('popupNext.alternate', ''),
  ('promoBar.text', 'Tři akce, na které se můžeš těšit:'),
  ('promoBar.linkLabel', '🎄 Večírek 20. 12.'),
  ('promoBar.linkUrl', '/rozvrh/24b16ae5-9f78-4f4d-b5ce-2a03859ceb97'),
  ('promoBar.linkLabel2', '🥐 Brunch 23. 1.'),
  ('promoBar.linkUrl2', '/rozvrh/e0e9f830-6fe0-4b03-94bc-b5bc33a22feb'),
  ('promoBar.linkLabel3', '✨ Reformer 29. 1.'),
  ('promoBar.linkUrl3', '/rozvrh/22e83185-2450-44e8-b181-d68be9dcbdb5'),
  ('promoBar.until', '2026-12-20'),
  ('promoBar.showSpots', ''),
  ('promoBar.countdown', ''),
  ('promoBarNext.from', '2026-12-21'),
  ('promoBarNext.alternate', ''),
  ('zaloha.tri.hotovo', 'ano')
) AS v("key", "value")
WHERE NOT EXISTS (SELECT 1 FROM "content" h WHERE h."key" = 'zaloha.tri.hotovo')
  AND EXISTS (SELECT 1 FROM "content" x WHERE x."key" = 'popup.title' AND x."value" = '🎄 Vánoční večírek ve studiu')
  AND EXISTS (SELECT 1 FROM "content" x WHERE x."key" = 'popupNext.title' AND x."value" = 'Dvě akce, na které se budeš těšit ✨')
ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updated_at" = now();
