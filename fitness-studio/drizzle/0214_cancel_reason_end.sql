-- Sobotní lekce 12. 12. jsou zrušené (11. 12. 2026) – e-mail „Lekce se nekoná“ se vrací do podoby před 0213 (bez
-- „z důvodu nízké obsazenosti“): uložený text ze zálohy zaloha.zruseni.*, jinak výchozí text. Zálohy se smažou.
-- Jen když 0213 opravdu proběhla; opakované spuštění nic nezmění.

UPDATE "content" c SET "value" = b."value", "updated_at" = now()
FROM "content" b
WHERE b."key" = 'zaloha.zruseni.' || c."key"
  AND c."key" = 'emails.sessionCancelled.body'
  AND EXISTS (SELECT 1 FROM "content" h WHERE h."key" = 'zaloha.zruseni.hotovo');
--> statement-breakpoint
DELETE FROM "content" c
WHERE c."key" = 'emails.sessionCancelled.body'
  AND EXISTS (SELECT 1 FROM "content" h WHERE h."key" = 'zaloha.zruseni.hotovo')
  AND NOT EXISTS (SELECT 1 FROM "content" b WHERE b."key" = 'zaloha.zruseni.' || c."key");
--> statement-breakpoint
DELETE FROM "content" WHERE "key" LIKE 'zaloha.zruseni.%';
