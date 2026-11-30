-- Od 1. 12. 2026 (přání studia 30. 11.): kombo Barre + Brunch a Reformer Special se po dnech střídá se členstvím 2027
-- (4× Reformer bez doplatku do 31. 12.) – v pop-upu i v liště, a to obráceně: den, kdy pop-up ukazuje kombo, je v liště
-- členství, a druhý den naopak. Dnes ještě dojede Fitness Ježíšek. Jen dokud je v Obsahu webu dnešní stav – co studio
-- mezitím změnilo, zůstane. Opakované spuštění nic nezmění.

-- 1) Členský pop-up se přesune do prvního okna – beze změny.
INSERT INTO "content" ("key", "value", "updated_at")
SELECT 'popup.' || f.k, COALESCE((SELECT c."value" FROM "content" c WHERE c."key" = 'popupNext.' || f.k), f.def), now()
FROM (VALUES ('title', ''), ('text', ''), ('image', ''), ('imageMobile', ''), ('buttonLabel', 'Chci to'), ('buttonUrl', '/cenik'),
             ('buttonLabel2', ''), ('buttonUrl2', ''), ('buttonLabel3', ''), ('buttonUrl3', ''), ('repeatDay', ''), ('showSpots', ''),
             ('until', ''), ('countdown', '')) AS f(k, def)
WHERE EXISTS (SELECT 1 FROM "content" x WHERE x."key" = 'popupNext.title' AND x."value" = '🎁 Dárky pro členy na rok 2027')
ON CONFLICT ("key") DO UPDATE SET "value" = excluded."value", "updated_at" = now();
--> statement-breakpoint
-- 1b) …a text na prosinec: Ježíšek dnes končí, platí 4 lekce Reformer bez doplatku do konce roku (odpočet v okně se přepne sám).
UPDATE "content" SET "value" = 'Přihlas se ke členství na rok 2027 do konce roku a dostaneš 4 lekce Reformer bez doplatku. A novinka: dvakrát ročně si můžeš zmrazit členství na týden. Jako členka máš navíc spoustu výhod – infrasaunu zdarma, levnější masáže, slevy na akce a další.', "updated_at" = now()
WHERE "key" = 'popup.text'
  AND "value" = 'Přihlas se ke členství na rok 2027 do 30. 11. a v prosinci tě navštíví Fitness Ježíšek 🎅. Kdo se přihlásí do konce roku, dostane 4 lekce Reformer bez doplatku. A novinka: dvakrát ročně si můžeš zmrazit členství na týden. Jako členka máš navíc spoustu výhod – infrasaunu zdarma, levnější masáže, slevy na akce a další.';
--> statement-breakpoint
-- 2) Do „Dalšího vyskakovacího okna“ kombo od 1. 12., střídá se se členským po dnech (do Reformer Special 29. 1.).
INSERT INTO "content" ("key", "value", "updated_at")
SELECT 'popupNext.' || f.k, f.v, now()
FROM (VALUES
  ('from', '2026-12-01'),
  ('alternate', 'ano'),
  ('title', 'Dvě akce, na které se budeš těšit ✨'),
  ('text', $t$🥐 Barre + Brunch · soboty 12. 12. a 23. 1. v 8:30
Nejdřív Barre u tyče – zpevníš celé tělo a narovnáš se. Pak spolu usedneme ke snídani: čerstvé dobroty, matcha a výběrová káva. Baletní průprava ani tutu potřeba nejsou.

✨ Reformer Special · pátek 29. 1. v 16:00
Tři hodiny jen ty, reformer a lektorka, která ti vyladí techniku přesně na tvoje tělo. Domů si odneseš skripta, dárek a jistotu, že ti každá další lekce půjde líp.$t$),
  ('image', COALESCE((SELECT t."image_url" FROM "class_types" t WHERE t."slug" = 'fitness-brunch'), '')),
  ('imageMobile', ''),
  ('buttonLabel', 'Chci na Barre + Brunch'),
  ('buttonUrl', '/lekce/fitness-brunch'),
  ('buttonLabel2', 'Chci na Reformer Special'),
  ('buttonUrl2', '/lekce/reformer-special'),
  ('buttonLabel3', ''),
  ('buttonUrl3', ''),
  ('repeatDay', ''),
  ('showSpots', ''),
  ('until', '2027-01-29'),
  ('countdown', $c$2026-12-12 08:30 | 🥐 Barre + Brunch začíná za
2027-01-23 08:30 | 🥐 Další Barre + Brunch začíná za
2027-01-29 16:00 | ✨ Reformer Special začíná za$c$)
) AS f(k, v)
WHERE EXISTS (SELECT 1 FROM "content" x WHERE x."key" = 'popupNext.title' AND x."value" = '🎁 Dárky pro členy na rok 2027')
ON CONFLICT ("key") DO UPDATE SET "value" = excluded."value", "updated_at" = now();
--> statement-breakpoint
-- 3) Členská lišta platí do konce roku: dnes večer odpočet na Ježíška, od zítřka na 4× Reformer do 31. 12.
--    (lišta se tím ukáže znovu i těm, kdo ji zavřeli – dnes je stejně poslední den Ježíška).
UPDATE "content" SET "value" = CASE "key"
    WHEN 'promoBar.text' THEN '🎁 Členství 2027: přihlas se do konce roku a máš 4× Reformer bez doplatku'
    WHEN 'promoBar.until' THEN '2026-12-31'
    WHEN 'promoBar.countdown' THEN $c$2026-11-30 | 🎅 Fitness Ježíšek už jen
2026-12-31 | zbývá$c$
    END, "updated_at" = now()
WHERE "key" IN ('promoBar.text', 'promoBar.until', 'promoBar.countdown')
  AND EXISTS (SELECT 1 FROM "content" c WHERE c."key" = 'promoBar.text'
    AND c."value" = '🎅 Fitness Ježíšek už balí dárky pro členky 2027 – přihlas se do 30. 11.')
  AND EXISTS (SELECT 1 FROM "content" c WHERE c."key" = 'promoBar.until' AND c."value" = '2026-11-30');
--> statement-breakpoint
-- 4) Naplánovaná lišta: kombo od 2. 12., střídá se se členskou po dnech (opačně než pop-up). Jen když další lišta ještě není.
INSERT INTO "content" ("key", "value", "updated_at")
SELECT 'promoBarNext.' || f.k, f.v, now()
FROM (VALUES
  ('from', '2026-12-02'),
  ('alternate', 'ano'),
  ('text', 'Udělej si radost: 🥐 Barre + Brunch a ✨ Reformer Special – přihlašování běží'),
  ('linkLabel', 'Na brunch'),
  ('linkUrl', '/lekce/fitness-brunch'),
  ('linkLabel2', 'Na reformer'),
  ('linkUrl2', '/lekce/reformer-special'),
  ('until', '2027-01-29'),
  ('showSpots', ''),
  ('countdown', '')
) AS f(k, v)
WHERE NOT EXISTS (SELECT 1 FROM "content" x WHERE x."key" = 'promoBarNext.text' AND x."value" <> '')
ON CONFLICT ("key") DO NOTHING;
