-- "Co ti lekce dá": four short benefits for every lesson on the web, one per line.
-- Only where the studio hasn't written its own yet (benefits = ''), so a rerun or a later edit in admin is safe.
UPDATE "class_types" SET "benefits" = 'Kondice bez dřiny – tančíš a ani nevíš, že cvičíš
Lepší koordinace a cit pro rytmus
Spálíš spoustu energie a vyčistíš si hlavu
Dobrá nálada, která ti vydrží celý večer'
WHERE "slug" = 'zumba-fitness' AND "benefits" = '';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Zpevníš paže, střed těla, hýždě i stehna
Kardio a posilování v jedné lekci
Lepší souhra celého těla
Taneční radost i s lehkými činkami v ruce'
WHERE "slug" = 'zumba-toning' AND "benefits" = '';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Lektorka celou hodinu jen pro vás dva – každý pohyb na míru
Posílíš hluboké svaly a srovnáš držení těla
Šetrné ke kloubům i zádům
Společný zážitek s kamarádkou, mámou nebo partnerem'
WHERE ("id" = 'd2f6a8c4-3b17-4e59-9a0d-7c1e5b8f2a46' OR "slug" = 'reformer-duo') AND "benefits" = '';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Pevný střed těla a silné hluboké svaly
Lepší držení těla a zdravá záda
Protažení a pružnost šetrně ke kloubům
Pokaždé něco nového – overball, pilates box nebo jumpboard'
WHERE "slug" = 'reformer-fusion' AND "benefits" = '';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Vyladíš techniku, takže ti každá další lekce půjde líp
Pochopíš, proč každý pohyb děláme právě takhle
Naučíš se cvičit i doma bez reformeru
Skripta, malý dárek a občerstvení k tomu'
WHERE ("id" = '907efc90-899b-47a0-906f-6e4b41357c27' OR "slug" = 'reformer-special') AND "benefits" = '';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Kondice a síla v jednom svižném tréninku
Zpevníš nohy, hýždě i střed těla
Hudba tě potáhne, i když dochází dech
Objevíš, kolik síly v sobě máš'
WHERE ("slug" = 'strong-nation' OR "name" ILIKE 'Strong Nation%') AND "benefits" = '';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Síla do běžného života – nákupy, děti i schody
Pevné celé tělo a zdravá záda
Lepší kondice a stabilita
Náročnost si upravíš podle sebe'
WHERE "name" ILIKE 'Zdravé tělo%' AND "name" NOT ILIKE '%cardio%' AND "benefits" = '';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Lepší rovnováha a stabilní klouby
Posílíš hluboké svaly a střed těla
Kardio i posilování v jedné lekci
Pestrý trénink, který rozproudí celé tělo'
WHERE ("slug" ILIKE 'bosu%' OR "name" ILIKE 'BOSU%') AND "benefits" = '';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Plán ušitý na míru tvému cíli
Správná technika pod dohledem lektorky
Bezpečný start i návrat po pauze
Podpora a motivace jen pro tebe'
WHERE ("slug" ILIKE 'individual%' OR "name" ILIKE 'Individuální%') AND "benefits" = '';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Zpevníš hýždě, stehna a střed těla
Rovnější držení těla a ladnější pohyb
Šetrné ke kloubům, a přesto pořádně zabere
Lepší rovnováha a souhra celého těla'
WHERE ("slug" = 'barre' OR lower("name") = 'barre') AND "benefits" = '';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Silný střed těla a lepší kondice
Koordinace a rovnováha v pohybu
Tempo si řídíš sama
Na konci relaxace, ze které odcházíš jako nová'
WHERE ("slug" ILIKE 'deep%work%' OR "name" ILIKE 'Deep%work%') AND "benefits" = '';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Pohyb a zdravá snídaně v jednom dopoledni
Inspirace na zdravé dobroty, matcha a výběrová káva
Čas pro sebe nebo s kamarádkou
Víkend, který začne s energií a úsměvem'
WHERE "slug" = 'fitness-brunch' AND "benefits" = '';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Pevný zadek, záda, střed těla i ruce
Síla a kondice v jednom tréninku
Správná technika pod dohledem lektorky
Nákup pak poneseš malíčkem'
WHERE "slug" = 'kettlebell' AND "benefits" = '';
