-- The three Reformer lessons sell themselves better: what you feel and take home, the small group,
-- and Reformer Duo also for whoever comes alone (the calm of a class for just two).
-- Only the texts 0192 wrote are replaced; whatever the studio already changed in admin stays.
UPDATE "class_types" SET "benefits" = 'Vypadá to jako mučidlo, odcházíš jako znovuzrozená
Pevný střed těla a silná záda – rozdíl ucítíš už po pár lekcích
Šetrné ke kloubům, a přesto cítíš každý sval
Malá skupina – lektorka vidí každý tvůj pohyb
Pokaždé jiná lekce – overball, pilates box nebo jumpboard'
WHERE "slug" = 'reformer-fusion'
  AND "benefits" = 'Pevný střed těla a silné hluboké svaly
Lepší držení těla a zdravá záda
Protažení a pružnost šetrně ke kloubům
Pokaždé něco nového – overball, pilates box nebo jumpboard';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Tři hodiny jen pro tebe a reformer – technika doladěná na tvoje tělo
Na každé další lekci ucítíš, o kolik líp ti to jde
Naučíš se cvičit i doma bez stroje – skoro jako na něm
Odneseš si skripta se cviky a malý dárek 🎁
Mezi cvičením občerstvení a pokec s holkami'
WHERE ("id" = '907efc90-899b-47a0-906f-6e4b41357c27' OR "slug" = 'reformer-special')
  AND "benefits" = 'Vyladíš techniku, takže ti každá další lekce půjde líp
Pochopíš, proč každý pohyb děláme právě takhle
Naučíš se cvičit i doma bez reformeru
Skripta, malý dárek a občerstvení k tomu';
--> statement-breakpoint
UPDATE "class_types" SET "benefits" = 'Lektorka se celou hodinu věnuje jen dvěma – každý pohyb na míru
Jen dvě místa – klid, soukromí a žádný shon
Rozdíl ucítíš hned: přesnější technika, pevnější střed těla, rovnější záda
Vezmi kamarádku, mámu nebo partnera – nebo přijď sama a užij si hodinu pro sebe
Ideální start, když jsi na reformeru poprvé'
WHERE ("id" = 'd2f6a8c4-3b17-4e59-9a0d-7c1e5b8f2a46' OR "slug" = 'reformer-duo')
  AND "benefits" = 'Lektorka celou hodinu jen pro vás dva – každý pohyb na míru
Posílíš hluboké svaly a srovnáš držení těla
Šetrné ke kloubům i zádům
Společný zážitek s kamarádkou, mámou nebo partnerem';
