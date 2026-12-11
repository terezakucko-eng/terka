-- Zdravé tělo a Zdravé tělo cardio (přání studia 30. 11.): vypíchnout vybavení – posilovací klec s kladkami, olympijské
-- osy, GHD, kettlebelly, činky, žebřiny, hrazdy, expandery, zátěžové míče, slam bally, medicinbaly, veslo, SkiErg, BikeErg,
-- airbike, běžecký pás, eliptický trenažér, rotoped – a že se občas mrkneme na stojku. Jen tam, kde je pořád text
-- z 0197/0199; co studio mezitím upravilo v administraci, zůstane. Opakované spuštění nic nezmění.
-- Zdravé tělo: popis
UPDATE "class_types" SET "description" = $t$Zdravé tělo je posilování pro skutečný život – aby nákup, děti, schody i zahrada šly samy. A vybavené jsme jako velká posilovna: posilovací klec s kladkami, olympijské osy, kettlebelly, činky, GHD, žebřiny a hrazdy, expandery, zátěžové míče, slam bally i medicinbaly. Na kondici čeká veslo, SkiErg, BikeErg, airbike, běžecký pás, eliptický trenažér i rotoped. Lektorka ti pohlídá techniku a náročnost si upravíš podle sebe – a když se odvážíš, mrkneme se spolu i na stojku. 🤸‍♀️ Odcházíš silnější, než jsi přišla.$t$
WHERE ("name" ILIKE 'Zdravé tělo%' AND "name" NOT ILIKE '%cardio%') AND "description" = $t$Zdravé tělo je posilování pro skutečný život – aby nákup, děti, schody i zahrada šly samy. Střídáme stroje, veslo, SkiErg a činky, takže posílíš celé tělo a přidáš i kondici. Lektorka ti pohlídá techniku a náročnost si upravíš podle sebe: začínáš tam, kde jsi dnes. A odcházíš silnější, než jsi přišla.$t$;
--> statement-breakpoint
-- Zdravé tělo: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Síla do běžného života – nákupy, děti, schody i zahrada
Vybavení jako ve velké posilovně – klec s kladkami, olympijské osy, GHD i kettlebelly
Pokaždé jinak: veslo, SkiErg, airbike, běžecký pás i slam bally
Silné svaly a pevné kosti i v pozdějším věku
Techniku pohlídá lektorka – a občas si dáme i stojku 🤸‍♀️$t$
WHERE ("name" ILIKE 'Zdravé tělo%' AND "name" NOT ILIKE '%cardio%') AND "benefits" = $t$Síla do běžného života – nákupy, děti, schody i zahrada
Pevné celé tělo a zdravá záda
Silné svaly a pevné kosti i v pozdějším věku
Kondice z vesla a SkiErgu – bez nudného běhání
Náročnost podle sebe, techniku pohlídá lektorka$t$;
--> statement-breakpoint
-- Zdravé tělo cardio: popis
UPDATE "class_types" SET "description" = $t$Zdravé tělo cardio je kondiční trénink pro srdce, plíce i dobrou náladu. V intervalech se střídá veslo, SkiErg, BikeErg, airbike, běžecký pás, eliptický trenažér i rotoped, k tomu slam bally, medicinbaly a kettlebelly – nuda tu nemá šanci. Pořádně se zadýcháš a vždycky přijde chvilka na vydechnutí. Odcházíš s červenými tvářemi a čistou hlavou.$t$
WHERE ("name" ILIKE 'Zdravé tělo%' AND "name" ILIKE '%cardio%') AND "description" = $t$Zdravé tělo cardio je kondiční trénink pro srdce, plíce i dobrou náladu. V intervalech střídáme veslo, SkiErg a další cviky, takže se pořádně zadýcháš – a vždycky přijde chvilka na vydechnutí. Odcházíš s červenými tvářemi a čistou hlavou.$t$;
--> statement-breakpoint
-- Zdravé tělo cardio: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Lepší kondice – schody vyběhneš bez funění
Silné srdce a plíce, víc energie na celý den
Intervaly: zadýcháš se, vydechneš a jedeš znova – čas letí
Sedm kardio strojů – každý zapojí tělo trochu jinak
Tempo si řídíš sama, na stroji jedeš svoje$t$
WHERE ("name" ILIKE 'Zdravé tělo%' AND "name" ILIKE '%cardio%') AND "benefits" = $t$Lepší kondice – schody vyběhneš bez funění
Silné srdce a plíce, víc energie na celý den
Intervaly: zadýcháš se, vydechneš a jedeš znova – čas letí
Šetrné ke kloubům – veslo ani SkiErg nedupou jako běh
Tempo si řídíš sama, na stroji jedeš svoje$t$;
