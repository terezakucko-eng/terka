-- Lišta a pop-up se členstvím 2027 (4× Reformer bez doplatku) končí už 30. 11. (přání studia 1. 12. 2026) – místo
-- střídání se od dneška každý den ukazuje jen kombo Barre + Brunch a Reformer Special. Jen dokud je v Obsahu webu
-- stav z 0194; co studio mezitím změnilo, zůstane. Opakované spuštění nic nezmění.

-- 1) Členská lišta skončila 30. 11.
UPDATE "content" SET "value" = '2026-11-30', "updated_at" = now()
WHERE "key" = 'promoBar.until' AND "value" = '2026-12-31'
  AND EXISTS (SELECT 1 FROM "content" c WHERE c."key" = 'promoBar.text'
    AND c."value" = '🎁 Členství 2027: přihlas se do konce roku a máš 4× Reformer bez doplatku');
--> statement-breakpoint
-- 2) Lišta s kombem už od dneška (ne až od 2. 12.).
UPDATE "content" SET "value" = '2026-12-01', "updated_at" = now()
WHERE "key" = 'promoBarNext.from' AND "value" = '2026-12-02'
  AND EXISTS (SELECT 1 FROM "content" c WHERE c."key" = 'promoBarNext.text'
    AND c."value" = 'Udělej si radost: 🥐 Barre + Brunch a ✨ Reformer Special – přihlašování běží');
--> statement-breakpoint
-- 3) Členský pop-up skončil 30. 11. – kombo se tak ukazuje každý den.
UPDATE "content" SET "value" = '2026-11-30', "updated_at" = now()
WHERE "key" = 'popup.until' AND "value" = '2026-12-31'
  AND EXISTS (SELECT 1 FROM "content" c WHERE c."key" = 'popup.title' AND c."value" = '🎁 Dárky pro členy na rok 2027');
