-- Učesané texty lekcí z 0197 (přání studia 30. 11.): pryč s kostrbatými větami („Kondice, která přijde sama…“,
-- „u stolu i v zrcadle“…), opakováním a nepřesnostmi. Jen tam, kde je pořád text z 0197 – co studio mezitím upravilo
-- v administraci, zůstane. Opakované spuštění nic nezmění.
-- Zumba fitness: popis
UPDATE "class_types" SET "description" = $t$Zumba je párty, na které se mimochodem pořádně zapotíš. Latino a světové rytmy, kroky, které chytíš za pár minut, a parta, se kterou je radost se hýbat. Nikdo nekouká, jestli máš krok správně – počítá se, že se usmíváš. Odcházíš s čistou hlavou, plná energie a s pocitem, že jsi dneska udělala něco jen pro sebe.$t$
WHERE ("slug" = 'zumba-fitness') AND "description" = $t$Zumba je párty, na které se mimochodem pořádně zapotíš. Latino a světové rytmy, kroky, které chytíš za pár minut, a parta, se kterou je radost se hýbat. Nikdo nekouká, jestli máš krok správně – počítá se, že se usmíváš. Odcházíš vyčištěná, nabitá a s pocitem, že jsi dneska udělala něco jen pro sebe.$t$;
--> statement-breakpoint
-- Zumba fitness: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Kondice roste, aniž bys myslela na cvičení – prostě tančíš
Pořádně se vypotíš a vyčistíš si hlavu
Lepší koordinace, rytmus a jistota v pohybu
Kroky chytíš za pár minut, i když jsi nikdy netančila
Dobrá nálada z endorfinů a smíchu, která ti vydrží celý večer$t$
WHERE ("slug" = 'zumba-fitness') AND "benefits" = $t$Kondice, která přijde sama – tanec střídá klid a vrchol, ani to nepočítáš
Spálíš energii celého dne a vyčistíš si hlavu
Lepší koordinace, rytmus a jistota v pohybu
Kroky chytíš za pár minut, i když jsi nikdy netančila
Endorfiny a smích s holkami, které ti vydrží celý večer$t$;
--> statement-breakpoint
-- Zumba Toning: popis
UPDATE "class_types" SET "description" = $t$Zumba Toning je Zumba s lehkými činkami v rukou. Tanec drží tep nahoře a malá zátěž k tomu přidá práci pro paže, ramena, střed těla i nohy. Pořád je to párty – jen si druhý den o něco víc všimneš svých rukou. 💪$t$
WHERE ("slug" = 'zumba-toning') AND "description" = $t$Zumba Toning je Zumba s lehkými činkami v rukou. Tanec drží tep nahoře a malá zátěž k tomu přidá práci pro paže, ramena, střed těla i nohy. Kardio a posilování v jedné lekci – a pořád je to párty. Jen si druhý den o něco víc všimneš svých rukou. 💪$t$;
--> statement-breakpoint
-- Zumba Toning: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Kardio a posilování v jedné lekci – dvě mouchy jednou ranou
Pevnější paže, ramena a střed těla
Lehká zátěž a hodně opakování – šetrné ke kloubům, a přesto to cítíš
Do rytmu se posiluje mnohem snáz než v tichu posilovny
Silnější ruce na všední den – tašky, kočárek i kufr$t$
WHERE ("slug" = 'zumba-toning') AND "benefits" = $t$Kardio a posilování v jedné lekci – dvě mouchy jednou ranou
Pevnější paže, ramena a střed těla
Lehká zátěž a hodně opakování – šetrné ke kloubům, a přesto to cítíš
Do rytmu se posiluje mnohem snáz než v tichu posilovny
Ladnější pohyb a víc jistoty v těle$t$;
--> statement-breakpoint
-- Reformer fusion: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Pevný střed těla a silná záda – rozdíl ucítíš už po pár lekcích
Šetrné ke kloubům, a přesto zabere každý sval
Vzpřímené držení těla – i po dni u počítače
Malá skupinka – lektorka vidí a opraví každý tvůj pohyb
Pokaždé jiná lekce – overball, pilates box nebo jumpboard$t$
WHERE ("slug" = 'reformer-fusion') AND "benefits" = $t$Pevný střed těla a silná záda – rozdíl ucítíš už po pár lekcích
Pružiny pracují s tebou: šetrné ke kloubům, a přesto cítíš každý sval
Rovnější držení těla – u stolu i v zrcadle
Malá skupinka – lektorka vidí a opraví každý tvůj pohyb
Pokaždé jiná lekce – overball, pilates box nebo jumpboard$t$;
--> statement-breakpoint
-- Reformer Duo: popis
UPDATE "class_types" SET "description" = $t$Reformer Duo je hodina, kdy se lektorka věnuje jen dvěma lidem. Každý pohyb vyladí na tvoje tělo, takže technika naskočí rychleji než ve skupině a rozdíl ucítíš hned. Vezmi kamarádku, mámu nebo partnera – nebo přijď sama a užij si klid, soukromí a pozornost, jaké ve velké skupině nezažiješ. Ideální, pokud jsi na reformeru ještě nikdy necvičila. Doporučujeme protiskluzové ponožky – když je nemáš, koupíš si je u nás na recepci. 🧦$t$
WHERE (("id" = 'd2f6a8c4-3b17-4e59-9a0d-7c1e5b8f2a46' OR "slug" = 'reformer-duo')) AND "description" = $t$Reformer Duo je hodina, kdy se lektorka věnuje jen dvěma lidem. Každý pohyb vyladí na tvoje tělo, takže technika naskočí rychleji než ve skupině a rozdíl ucítíš hned. Vezmi kamarádku, mámu nebo partnera – nebo přijď sama a užij si klid, soukromí a pozornost, jaké ve velké skupině nezažiješ. Nejjistější start, když jsi na reformeru poprvé. Doporučujeme protiskluzové ponožky – když je nemáš, koupíš si je u nás na recepci. 🧦$t$;
--> statement-breakpoint
-- Reformer Duo: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Lektorka se celou hodinu věnuje jen dvěma – každý pohyb na míru
Jen dvě místa: klid, soukromí a žádný shon
Technika naskočí rychleji – přesnější pohyb, pevnější střed těla, rovnější záda
Společný zážitek s kamarádkou, mámou nebo partnerem – nebo hodina jen pro tebe
Ideální start, když jsi na reformeru poprvé$t$
WHERE (("id" = 'd2f6a8c4-3b17-4e59-9a0d-7c1e5b8f2a46' OR "slug" = 'reformer-duo')) AND "benefits" = $t$Lektorka se celou hodinu věnuje jen dvěma – každý pohyb na míru
Jen dvě místa: klid, soukromí a žádný shon
Technika naskočí rychleji – přesnější pohyb, pevnější střed těla, rovnější záda
Společný zážitek s kamarádkou, mámou nebo partnerem – nebo hodina jen pro tebe
Nejjistější start, když jsi na reformeru poprvé$t$;
--> statement-breakpoint
-- Reformer special: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Konečně pochopíš, co přesně u každého cviku posiluješ
Na každé další lekci ucítíš, o kolik líp ti to jde
Naučíš se cvičit i doma bez stroje – skoro jako na něm
Tištěná skripta se cviky a malý dárek 🎁 na památku
Ve dvojici a s občerstvením – víc smíchu i motivace$t$
WHERE (("id" = '907efc90-899b-47a0-906f-6e4b41357c27' OR "slug" = 'reformer-special')) AND "benefits" = $t$Konečně víš proč – každý pohyb vysvětlený a vyladěný na tvoje tělo
Na každé další lekci ucítíš, o kolik líp ti to jde
Naučíš se cvičit i doma bez stroje – skoro jako na něm
Tištěná skripta se cviky a malý dárek 🎁 na památku
Ve dvojici a s občerstvením – víc smíchu i motivace$t$;
--> statement-breakpoint
-- Zdravé tělo: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Síla do běžného života – nákupy, děti, schody i zahrada
Pevné celé tělo a zdravá záda
Silné svaly a pevné kosti i v pozdějším věku
Kondice z vesla a SkiErgu – bez nudného běhání
Náročnost podle sebe, techniku pohlídá lektorka$t$
WHERE ("name" ILIKE 'Zdravé tělo%' AND "name" NOT ILIKE '%cardio%') AND "benefits" = $t$Síla do běžného života – nákupy, děti, schody i zahrada
Pevné celé tělo a zdravá záda
Silnější svaly i kosti, které s věkem neubývají
Kondice z vesla a SkiErgu – bez nudného běhání
Náročnost podle sebe, techniku pohlídá lektorka$t$;
--> statement-breakpoint
-- Zdravé tělo cardio: popis
UPDATE "class_types" SET "description" = $t$Zdravé tělo cardio je kondiční trénink pro srdce, plíce i dobrou náladu. V intervalech střídáme veslo, SkiErg a další cviky, takže se pořádně zadýcháš – a vždycky přijde chvilka na vydechnutí. Odcházíš s červenými tvářemi a čistou hlavou.$t$
WHERE ("name" ILIKE 'Zdravé tělo%' AND "name" ILIKE '%cardio%') AND "description" = $t$Zdravé tělo cardio je kondiční trénink pro srdce, plíce i dobrou náladu. V intervalech střídáme veslo, SkiErg a další cviky, takže se pořádně zadýcháš – a vždycky přijde chvilka na vydechnutí. Tempo si řídíš sama, na stroji jedeš svoje. Odcházíš s červenými tvářemi, čistou hlavou a energií na celý den.$t$;
--> statement-breakpoint
-- BOSU: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Lepší rovnováha a jistota v každém kroku
Stabilní kotníky a kolena, silný hluboký střed těla
Kardio i posilování v jedné lekci
Tělo i hlava spolupracují – trénuješ koordinaci a soustředění
Hravý trénink, u kterého čas letí$t$
WHERE (("slug" ILIKE 'bosu%' OR "name" ILIKE 'BOSU%')) AND "benefits" = $t$Lepší rovnováha a jistota v každém kroku
Pevné kotníky, kolena a hluboké svaly středu těla
Kardio i posilování v jedné lekci
Tělo i hlava spolupracují – trénuješ koordinaci a soustředění
Hravý trénink, u kterého čas letí$t$;
--> statement-breakpoint
-- Individuální trénink: popis
UPDATE "class_types" SET "description" = $t$Individuální trénink je hodina, kdy se lektorka věnuje jen tobě. Řekneš nám, kam chceš dojít – zpevnit se, zesílit, posílit záda nebo se vrátit po pauze – a lektorka ti postaví plán přesně na míru. Hlídá techniku, přidá, když máš na víc, a ubere, když je potřeba. Rychlejší pokrok a jistota, že cvičíš správně.$t$
WHERE (("slug" ILIKE 'individual%' OR "name" ILIKE 'Individuální%')) AND "description" = $t$Individuální trénink je hodina, kdy je lektorka celá tvoje. Řekneš nám, kam chceš dojít – zpevnit se, zesílit, posílit záda nebo se vrátit po pauze – a lektorka ti postaví plán přesně na míru. Hlídá techniku, přidá, když máš na víc, a ubere, když je potřeba. Rychlejší pokrok a jistota, že cvičíš správně.$t$;
--> statement-breakpoint
-- Barre: popis
UPDATE "class_types" SET "description" = $t$Barre není balet. Je to chytré posilování inspirované baletní technikou, pilates a zdravotním cvičením s prvky DNS – metody českého profesora Pavla Koláře. Cvičíš u tyče se zátěžovými míčky, gumičkou i jógovými bločky: drobné přesné pohyby, hodně opakování a svaly, o kterých jsi ani nevěděla, že je máš. Zpevníš hýždě, stehna i bříško, narovnáš záda a odcházíš, jako bys povyrostla. Tutu ani baletní průprava potřeba nejsou.$t$
WHERE (("slug" = 'barre' OR lower("name") = 'barre')) AND "description" = $t$Barre není balet. Je to chytré posilování inspirované baletní technikou, pilates a zdravotním cvičením s prvky DNS – metody českého profesora Pavla Koláře. Cvičíš u tyče se zátěžovými míčky, gumičkou i jógovými bločky: drobné přesné pohyby, hodně opakování a svaly, o kterých jsi ani nevěděla. Zpevníš hýždě, stehna i bříško, narovnáš záda a odcházíš, jako bys povyrostla. Tutu ani baletní průprava potřeba nejsou.$t$;
--> statement-breakpoint
-- Fitness brunch: popis
UPDATE "class_types" SET "description" = $t$Fitness brunch je sobotní dopoledne jen pro tebe. Nejdřív Barre u tyče – zpevníš celé tělo a narovnáš se – a pak spolu usedneme ke zdravé snídani přímo ve studiu: čerstvé dobroty, matcha a výběrová káva. Pohyb, jídlo a holky, se kterými se dobře povídá. Přijď sama, nebo vezmi kamarádku.$t$
WHERE ("slug" = 'fitness-brunch') AND "description" = $t$Fitness brunch je sobotní dopoledne jen pro tebe. Nejdřív Barre u tyče – zpevníš celé tělo a narovnáš se – a pak spolu usedneme ke zdravé snídani přímo ve studiu: čerstvé dobroty, matcha a výběrová káva. Pohyb, jídlo a holky, se kterými se dobře povídá. Přijď sama, nebo vezmi kamarádku – víkend pak začne s energií a úsměvem.$t$;
--> statement-breakpoint
-- Fitness brunch: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Pohyb a zdravá snídaně v jednom dopoledni
Barre, po kterém stojíš rovněji a cítíš celé tělo
Zdravé dobroty, matcha a výběrová káva – a inspirace domů
Čas pro sebe nebo s kamarádkou – bez spěchu
Víkend, který začne s energií a úsměvem$t$
WHERE ("slug" = 'fitness-brunch') AND "benefits" = $t$Pohyb a zdravá snídaně v jednom dopoledni
Barre, po kterém stojíš rovněji a cítíš celé tělo
Inspirace na zdravé dobroty, matcha a výběrová káva
Čas pro sebe nebo s kamarádkou – bez spěchu
Víkend, který začne s energií a úsměvem$t$;
--> statement-breakpoint
-- Kettlebell: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Pevný zadek, záda, střed těla i ruce – celé tělo v jednom pohybu
Síla a kondice v jednom tréninku
Silnější záda – a méně bolesti za krkem i v kříži
Správná technika pod dohledem lektorky
Vydatný trénink, po kterém se cítíš silná$t$
WHERE ("slug" = 'kettlebell') AND "benefits" = $t$Pevný zadek, záda, střed těla i ruce – celé tělo v jednom pohybu
Síla a kondice v jednom tréninku
Silnější záda, která tolik nebolí
Správná technika pod dohledem lektorky
Nákup pak poneseš malíčkem$t$;
