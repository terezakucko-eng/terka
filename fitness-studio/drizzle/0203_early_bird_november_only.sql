-- Dárek za včasnou rezervaci (4× Reformer bez doplatku) platil jen pro přihlášené do 30. 11. 2026, stejně jako Fitness
-- Ježíšek (rozhodnutí studia 1. 12. 2026). Opraví se obchodní podmínky, příspěvek na nástěnce a koncept e-mailu, které
-- uváděly „do 31. 12.“. Jen kde je původní znění; opakované spuštění nic nezmění.

-- 1) Obchodní podmínky (uložené v Obsahu webu – markdown i HTML mají stejnou větu).
UPDATE "content" SET "value" = replace("value",
  $o$Dárek za včasnou rezervaci: kdo si sjedná nové členství se závazkem s počátkem od 1. 11. 2026 do 1. 1. 2027 (i v předprodeji na rok 2027, včetně Členství Reformer), dostane 4 vstupy na Reformer fusion bez doplatku, platné od 1. 1. do 31. 12. 2027; kdo si ho sjedná do 30. 11. 2026, dostane v prosinci navíc dárek od Fitness Ježíška. Členství sjednaná dříve ani od ledna 2027 se dárku netýkají. Nevyužité vstupy propadají.$o$,
  $n$Dárek za včasnou rezervaci: kdo si do 30. 11. 2026 sjednal nové členství se závazkem s počátkem od 1. 11. 2026 do 1. 1. 2027 (i v předprodeji na rok 2027, včetně Členství Reformer), dostane 4 vstupy na Reformer fusion bez doplatku, platné od 1. 1. do 31. 12. 2027, a v prosinci navíc dárek od Fitness Ježíška. Členství sjednaná od 1. 12. 2026 se dárku netýkají, stejně jako členství s dřívějším počátkem nebo s počátkem až po 1. 1. 2027. Nevyužité vstupy propadají.$n$),
  "updated_at" = now()
WHERE "key" = 'terms.body' AND "value" LIKE '%kdo si sjedná nové členství se závazkem s počátkem od 1. 11. 2026%';
--> statement-breakpoint
-- 2) Příspěvek na nástěnce „Členství 2027: dárky za včasné přihlášení…“.
UPDATE "announcements" SET "body" = replace(replace(replace("body",
    '4 lekce Reformer bez doplatku – do 31. 12.', '4 lekce Reformer bez doplatku – do 30. 11.'),
    'Kdo si do 31. 12. 2026 sjedná nové členství se závazkem na rok 2027', 'Kdo si do 30. 11. 2026 sjednal nové členství se závazkem na rok 2027'),
    'Kdo se přihlásí až v lednu, dárek už nedostane.', 'Kdo se přihlásí až v prosinci, dárek už nedostane.')
WHERE "id" = 'ec9596c8-12e0-4cf2-97ff-d54610740a2d' AND "body" LIKE '%Kdo si do 31. 12. 2026 sjedná%';
--> statement-breakpoint
-- 3) Koncept e-mailu o členství 2027 (neodeslaný) – stejně.
UPDATE "campaigns" SET "body" = replace(replace(replace("body",
    '4 lekce Reformer bez doplatku – do 31. 12.', '4 lekce Reformer bez doplatku – do 30. 11.'),
    'Kdo si do 31. 12. 2026 sjedná nové členství se závazkem na rok 2027', 'Kdo si do 30. 11. 2026 sjednal nové členství se závazkem na rok 2027'),
    'Kdo se přihlásí až v lednu, dárek už nedostane.', 'Kdo se přihlásí až v prosinci, dárek už nedostane.')
WHERE "id" = '1b19f3f2-85a4-450e-a725-1e2a51640f4f' AND "status"::text = 'draft' AND "body" LIKE '%Kdo si do 31. 12. 2026 sjedná%';
