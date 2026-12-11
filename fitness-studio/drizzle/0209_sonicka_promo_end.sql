-- Konec „Zumba pro Soničku“ v liště a pop-upu (po 7. 12. 2026 v 17:00, přání studia „pak po skončení vrať to, co tam
-- máme teď“): lišta i pop-up se vrátí přesně do stavu před 0208 ze záloh zaloha.sonicka.* – pole, která tehdy neměla
-- uloženou hodnotu (výchozí text), se smažou. Zálohy se pak smažou. Jen když 0208 opravdu proběhla; opakované
-- spuštění nic nezmění.

UPDATE "content" c SET "value" = b."value", "updated_at" = now()
FROM "content" b
WHERE b."key" = 'zaloha.sonicka.' || c."key"
  AND c."key" IN (
    'promoBar.text', 'promoBar.linkLabel', 'promoBar.linkUrl', 'promoBar.linkLabel2', 'promoBar.linkUrl2',
    'promoBar.until', 'promoBar.showSpots', 'promoBar.countdown', 'promoBarNext.from',
    'popup.title', 'popup.text', 'popup.image', 'popup.imageMobile', 'popup.image2',
    'popup.buttonLabel', 'popup.buttonUrl', 'popup.buttonLabel2', 'popup.buttonUrl2', 'popup.buttonLabel3', 'popup.buttonUrl3',
    'popup.repeatDay', 'popup.showSpots', 'popup.until', 'popup.countdown', 'popupNext.from'
  )
  AND EXISTS (SELECT 1 FROM "content" h WHERE h."key" = 'zaloha.sonicka.hotovo');
--> statement-breakpoint
DELETE FROM "content" c
WHERE c."key" IN (
    'promoBar.text', 'promoBar.linkLabel', 'promoBar.linkUrl', 'promoBar.linkLabel2', 'promoBar.linkUrl2',
    'promoBar.until', 'promoBar.showSpots', 'promoBar.countdown', 'promoBarNext.from',
    'popup.title', 'popup.text', 'popup.image', 'popup.imageMobile', 'popup.image2',
    'popup.buttonLabel', 'popup.buttonUrl', 'popup.buttonLabel2', 'popup.buttonUrl2', 'popup.buttonLabel3', 'popup.buttonUrl3',
    'popup.repeatDay', 'popup.showSpots', 'popup.until', 'popup.countdown', 'popupNext.from'
  )
  AND EXISTS (SELECT 1 FROM "content" h WHERE h."key" = 'zaloha.sonicka.hotovo')
  AND NOT EXISTS (SELECT 1 FROM "content" b WHERE b."key" = 'zaloha.sonicka.' || c."key");
--> statement-breakpoint
DELETE FROM "content" WHERE "key" LIKE 'zaloha.sonicka.%';
