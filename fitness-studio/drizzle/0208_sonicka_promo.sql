-- „Zumba pro Soničku“ (po 7. 12. 2026 v 18:00) v akční liště i v pop-upu do 7. 12. 17:00 (přání studia 6. 12. 2026).
-- Současný stav lišty a pop-upu se nejdřív uloží do klíčů zaloha.sonicka.* – v 17:00 ho další migrace vrátí přesně
-- tak, jak byl. Pojistka: lišta i pop-up mají „Zobrazovat do“ 7. 12. a kombo Barre + Brunch / Reformer Special se
-- vrátí samo od 8. 12., i kdyby vrácení v 17:00 neproběhlo. Po 7. 12. 17:00 se nespustí; opakované spuštění nic nezmění.

-- 1) Záloha toho, co je teď v liště a pop-upu (klíč bez řádku = výchozí text; ten si vrácení pozná podle chybějící zálohy).
INSERT INTO "content" ("key", "value", "updated_at")
SELECT 'zaloha.sonicka.' || "key", "value", now() FROM "content"
WHERE "key" IN (
  'promoBar.text', 'promoBar.linkLabel', 'promoBar.linkUrl', 'promoBar.linkLabel2', 'promoBar.linkUrl2',
  'promoBar.until', 'promoBar.showSpots', 'promoBar.countdown', 'promoBarNext.from',
  'popup.title', 'popup.text', 'popup.image', 'popup.imageMobile', 'popup.image2',
  'popup.buttonLabel', 'popup.buttonUrl', 'popup.buttonLabel2', 'popup.buttonUrl2', 'popup.buttonLabel3', 'popup.buttonUrl3',
  'popup.repeatDay', 'popup.showSpots', 'popup.until', 'popup.countdown', 'popupNext.from'
)
  AND now() < '2026-12-07 17:00:00+01'
  AND NOT EXISTS (SELECT 1 FROM "content" c WHERE c."key" = 'zaloha.sonicka.hotovo')
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
-- 2) Lišta a pop-up pro Soničku; kombo (Další lišta / Další pop-up) počká do 8. 12.
INSERT INTO "content" ("key", "value", "updated_at")
SELECT v."key", v."value", now() FROM (VALUES
  ('promoBar.text', '💗 **Zumba pro Soničku** · pondělí 7. 12. v 18:00 · celé vstupné jde na její léčbu'),
  ('promoBar.linkLabel', 'Jdu tančit'),
  ('promoBar.linkUrl', '/rozvrh/9ed16f85-b076-4f4c-957f-10cb52da3726'),
  ('promoBar.linkLabel2', ''),
  ('promoBar.linkUrl2', ''),
  ('promoBar.until', '2026-12-07'),
  ('promoBar.showSpots', 'ano'),
  ('promoBar.countdown', '2026-12-07 18:00 | Začínáme za'),
  ('promoBarNext.from', '2026-12-08'),
  ('popup.title', 'Zumba pro Soničku 💗'),
  ('popup.text', 'Sonička, krásná slovenská instruktorka Zumby, roky rozdávala radost, pořádala akce pro druhé a mnoha lidem změnila život. **Teď je řada na nás.**

**Pondělí 7. 12. v 18:00**, vstupné 150 Kč – **celé ho pošleme Soničce** na léčbu a rekonvalescenci. Přijď si zatančit pro dobrou věc a vezmi s sebou kamarádku. 💃

Platí se kartou nebo převodem, členství ani permanentky na tuhle lekci neplatí. Nemůžeš přijít? Přispět můžeš libovolnou částkou přes QR kód v našem příspěvku na Instagramu a Facebooku.'),
  ('popup.image', '/media/cb251bf3-77ea-490f-8be0-1b06c6da8787.webp'),
  ('popup.imageMobile', ''),
  ('popup.image2', ''),
  ('popup.buttonLabel', 'Rezervovat místo'),
  ('popup.buttonUrl', '/rozvrh/9ed16f85-b076-4f4c-957f-10cb52da3726'),
  ('popup.buttonLabel2', ''),
  ('popup.buttonUrl2', ''),
  ('popup.buttonLabel3', ''),
  ('popup.buttonUrl3', ''),
  ('popup.repeatDay', ''),
  ('popup.showSpots', 'ano'),
  ('popup.until', '2026-12-07'),
  ('popup.countdown', '2026-12-07 18:00 | Začínáme za'),
  ('popupNext.from', '2026-12-08'),
  ('zaloha.sonicka.hotovo', 'ano')
) AS v("key", "value")
WHERE now() < '2026-12-07 17:00:00+01'
  AND NOT EXISTS (SELECT 1 FROM "content" c WHERE c."key" = 'zaloha.sonicka.hotovo')
ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updated_at" = now();
