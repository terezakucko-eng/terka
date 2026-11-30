-- Nové texty všech lekcí (přání studia 30. 11. 2026): popis, „Co ti lekce dá“ a nově „Víš, že…?“ – čísla ze studií
-- a historky zakladatelů, každá se zdrojem. Psáno podle zdrojů přímo od zakladatelů (Zumba, STRONG, Joseph Pilates,
-- Lotte Berk, BOSU, BODYART/DeepWork, StrongFirst) a recenzovaných studií. Praktické věci (protiskluzové ponožky,
-- dvojice na Reformer special) zůstávají. Dosavadní popis a benefity se nejdřív uloží do Obsahu webu jako záloha
-- (klíče „zaloha.lekce.<slug>.popis“ a „.benefity“), takže se dají kdykoli vrátit. Zajímavosti jen tam, kde ještě žádné nejsou.

-- 1) Záloha dosavadních textů (jen poprvé).
INSERT INTO "content" ("key", "value", "updated_at")
SELECT 'zaloha.lekce.' || "slug" || '.popis', "description", now() FROM "class_types"
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "content" ("key", "value", "updated_at")
SELECT 'zaloha.lekce.' || "slug" || '.benefity', "benefits", now() FROM "class_types"
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
-- 2) Zumba fitness
UPDATE "class_types" SET
  "description" = $t$Zumba je párty, na které se mimochodem pořádně zapotíš. Latino a světové rytmy, kroky, které chytíš za pár minut, a parta, se kterou je radost se hýbat. Nikdo nekouká, jestli máš krok správně – počítá se, že se usmíváš. Odcházíš vyčištěná, nabitá a s pocitem, že jsi dneska udělala něco jen pro sebe.$t$,
  "benefits" = $t$Kondice, která přijde sama – tanec střídá klid a vrchol, ani to nepočítáš
Spálíš energii celého dne a vyčistíš si hlavu
Lepší koordinace, rytmus a jistota v pohybu
Kroky chytíš za pár minut, i když jsi nikdy netančila
Endorfiny a smích s holkami, které ti vydrží celý večer$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$Zumba vznikla omylem. Mladý lektor aerobiku Beto Pérez v Kolumbii zapomněl kazetu s hudbou, měl u sebe jen latino hity nahrané z rádia – a tak improvizoval. Lidem prý tvrdil, že tuhle lekci dlouho připravoval. | https://thenationalnews.com/lifestyle/wellbeing/guest-column-beto-perez-on-creating-zumba-and-the-importance-of-having-fun-1.10793
Ve studii Americké rady pro cvičení (ACE) spálily ženy za jednu lekci Zumby průměrně 369 kcal a tep se držel kolem 79 % maxima. | https://www.jssm.org/jssm-11-357.xml-Fulltext
Dnes Zumbu tančí přes 15 milionů lidí týdně ve 189 zemích. A její zakladatel říká: „Nikdy jsem Zumbu nevymyslel kvůli hubnutí, ale aby se lidi bavili.“ | https://www.prnewswire.com/news-releases/zumba-turns-25-and-the-party-spanned-the-globe-302759109.html$t$ ELSE "fun_facts" END
WHERE "slug" = 'zumba-fitness';
--> statement-breakpoint
-- 3) Zumba Toning
UPDATE "class_types" SET
  "description" = $t$Zumba Toning je Zumba s lehkými činkami v rukou. Tanec drží tep nahoře a malá zátěž k tomu přidá práci pro paže, ramena, střed těla i nohy. Kardio a posilování v jedné lekci – a pořád je to párty. Jen si druhý den o něco víc všimneš svých rukou. 💪$t$,
  "benefits" = $t$Kardio a posilování v jedné lekci – dvě mouchy jednou ranou
Pevnější paže, ramena a střed těla
Lehká zátěž a hodně opakování – šetrné ke kloubům, a přesto to cítíš
Do rytmu se posiluje mnohem snáz než v tichu posilovny
Ladnější pohyb a víc jistoty v těle$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$Originální Zumba Toning se cvičí s tyčinkami plněnými pískem. Vypadají jako maracas, chrastí do rytmu a každá váží asi půl kila. | https://www.zumba.com/en-US/party/classes/class-zumba-toning
V osmitýdenní studii se 44 ženami, které chodily na Zumbu třikrát týdně, stoupla kondice a ženy se cítily o 16 % silnější. | https://doi.org/10.1123/jpah.2014-0535$t$ ELSE "fun_facts" END
WHERE "slug" = 'zumba-toning';
--> statement-breakpoint
-- 4) Strong Nation
UPDATE "class_types" SET
  "description" = $t$STRONG Nation není tanec, ale intervalový trénink (HIIT), ve kterém hudba nehraje jen do počtu. Skladby jsou složené přesně na jednotlivé cviky, takže tě beat potáhne do dřepu, výpadu i sprintu právě ve chvíli, kdy by ses jinak vzdala. Odcházíš zpocená, hrdá na sebe a s pocitem, že zvládneš víc, než sis myslela.$t$,
  "benefits" = $t$Kondice a síla v jednom svižném tréninku
Pevné nohy, hýždě a střed těla – s vlastní vahou
Hudba složená na míru cvikům tě potáhne, i když dochází dech
Náročnost si upravíš podle sebe
Zjistíš, kolik síly v sobě máš$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$Ve STRONG Nation vzniká nejdřív choreografie a teprve potom hudba. Skladatelé – mezi nimi i DJ Steve Aoki – ji skládají přesně na každý pohyb. Aoki řekl, že něco takového u fitness značky viděl poprvé. | https://www.prnewswire.com/news-releases/superstar-dj-steve-aoki-scores-exclusive-music-for-non-dance-high-intensity-program-strong-by-zumba-300518826.html
Zakladatel Zumby Beto Pérez o STRONG Nation říká, že je pro ty, kdo nemilují tanec, ale milují pořádnou práci. Prý jeho nejmladší „dítě“. | https://www.paychex.com/sites/default/files/2021-10/THRIVE_S3Ep2_Transcript_101221.pdf
Přehled 139 studií (3 599 lidí) ukázal, že hudba při cvičení zlepšuje náladu, zvedá výkon a snižuje pocit námahy. Proto tě beat dotáhne dál, než bys došla sama. | https://doi.org/10.1037/bul0000216$t$ ELSE "fun_facts" END
WHERE ("slug" = 'strong-nation' OR "name" ILIKE 'Strong Nation%');
--> statement-breakpoint
-- 5) Reformer fusion
UPDATE "class_types" SET
  "description" = $t$Reformer vypadá jako mučidlo, ale odcházíš z něj jako znovuzrozená. Pružiny a pojízdný vozík kladou odpor po celou dobu pohybu, takže pracují i hluboké svaly, na které se jinak těžko dostaneš. V malé skupince lektorka vidí každý tvůj pohyb a opraví ho dřív, než si na chybu zvykneš. A pokaždé je to trochu jiné – overball, pilates box nebo jumpboard. Přijď si srovnat a posílit osobnost… nebo osobu? Doporučujeme protiskluzové ponožky – když je nemáš, koupíš si je u nás na recepci. 🧦$t$,
  "benefits" = $t$Pevný střed těla a silná záda – rozdíl ucítíš už po pár lekcích
Pružiny pracují s tebou: šetrné ke kloubům, a přesto cítíš každý sval
Rovnější držení těla – u stolu i v zrcadle
Malá skupinka – lektorka vidí a opraví každý tvůj pohyb
Pokaždé jiná lekce – overball, pilates box nebo jumpboard$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$Reformer si Joseph Pilates nechal patentovat v roce 1927 jako „gymnastický přístroj“ s vozíkem, na kterém se cvičí vleže. Historka, že první verzi smontoval z pružin nemocničních postelí v internačním táboře za 1. světové války, je krásná – jen doložená není. | https://patents.google.com/patent/US1621477A/en
Ve velkém přehledu 118 studií (9 710 lidí) skončil pilates na prvním místě mezi cvičeními na bolest zad – na bolest i na to, jak moc tě omezuje. | https://doi.org/10.2519/jospt.2022.10671
Joseph Pilates trénoval klienty jen v černých šortkách a plátěných cvičkách, prý s doutníkem v jedné ruce a sklenkou whisky v druhé. Po lekci posílal všechny pod studenou sprchu. My tě pošleme jen domů. 😉 | https://www.nybooks.com/articles/2025/08/21/bodies-by-joe-joseph-pilates-romana-kryzanowska/$t$ ELSE "fun_facts" END
WHERE "slug" = 'reformer-fusion';
--> statement-breakpoint
-- 6) Reformer Duo
UPDATE "class_types" SET
  "description" = $t$Reformer Duo je hodina, kdy se lektorka věnuje jen dvěma lidem. Každý pohyb vyladí na tvoje tělo, takže technika naskočí rychleji než ve skupině a rozdíl ucítíš hned. Vezmi kamarádku, mámu nebo partnera – nebo přijď sama a užij si klid, soukromí a pozornost, jaké ve velké skupině nezažiješ. Nejjistější start, když jsi na reformeru poprvé. Doporučujeme protiskluzové ponožky – když je nemáš, koupíš si je u nás na recepci. 🧦$t$,
  "benefits" = $t$Lektorka se celou hodinu věnuje jen dvěma – každý pohyb na míru
Jen dvě místa: klid, soukromí a žádný shon
Technika naskočí rychleji – přesnější pohyb, pevnější střed těla, rovnější záda
Společný zážitek s kamarádkou, mámou nebo partnerem – nebo hodina jen pro tebe
Nejjistější start, když jsi na reformeru poprvé$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$Ženy s nadváhou, které osm týdnů cvičily na reformeru třikrát týdně, zlepšily složení těla, sílu stisku i vytrvalost – a ubylo jim úzkosti i smutku. | https://doi.org/10.1038/s41598-025-09683-8
Ve studii s 98 lidmi s bolestí zad se pilates na strojích zlepšoval rychleji než na podložce. Autoři to vysvětlují tím, že stroj ti sám dává zpětnou vazbu, jestli pohyb děláš dobře. | https://doi.org/10.1016/j.ctim.2017.06.004
Joseph Pilates psal, že jeho metoda má udělat tělo „pružné jako u kočky, a ne svalnaté jako u koně, který tahá vůz s pivem“. | https://pmc.ncbi.nlm.nih.gov/articles/PMC5022134/$t$ ELSE "fun_facts" END
WHERE ("id" = 'd2f6a8c4-3b17-4e59-9a0d-7c1e5b8f2a46' OR "slug" = 'reformer-duo');
--> statement-breakpoint
-- 7) Reformer special
UPDATE "class_types" SET
  "description" = $t$Reformer special je odpoledne, kdy zpomalíme a jdeme do hloubky. Ukážeme si, proč každý pohyb děláme právě takhle, a vyladíme ho na tvoje tělo – na dalších lekcích pak ucítíš, o kolik líp ti to jde. Cvičí se ve dvojicích na šesti strojích, tak přijď ideálně se svou parťačkou (nebo tě s někým spárujeme). Prozradíme ti taky, jak cvičit doma bez reformeru skoro jako na něm. Odneseš si tištěná skripta se cviky a malý dárek 🎁 a mezi cvičením na tebe čeká občerstvení. Doporučujeme protiskluzové ponožky – když je nemáš, koupíš si je u nás na recepci. 🧦$t$,
  "benefits" = $t$Konečně víš proč – každý pohyb vysvětlený a vyladěný na tvoje tělo
Na každé další lekci ucítíš, o kolik líp ti to jde
Naučíš se cvičit i doma bez stroje – skoro jako na něm
Tištěná skripta se cviky a malý dárek 🎁 na památku
Ve dvojici a s občerstvením – víc smíchu i motivace$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$„Fyzická kondice je prvním předpokladem štěstí.“ Tak píše Joseph Pilates ve své knize Return to Life z roku 1945. | https://pmc.ncbi.nlm.nih.gov/articles/PMC5022134/
Do Pilatesova newyorského studia chodily i hvězdy tance, mimo jiné choreograf George Balanchine – a ten se prý nikdy nemusel zapisovat. | https://www.nybooks.com/articles/2025/08/21/bodies-by-joe-joseph-pilates-romana-kryzanowska/
Slavná věta „po 10 lekcích to ucítíš, po 20 uvidíš a po 30 budeš mít nové tělo“ se Pilatesovi jen připisuje – v jeho knize ji nikdo nenašel. Na tom, že s každou lekcí to jde líp, ale něco je. 😉$t$ ELSE "fun_facts" END
WHERE ("id" = '907efc90-899b-47a0-906f-6e4b41357c27' OR "slug" = 'reformer-special');
--> statement-breakpoint
-- 8) Zdravé tělo
UPDATE "class_types" SET
  "description" = $t$Zdravé tělo je posilování pro skutečný život – aby nákup, děti, schody i zahrada šly samy. Střídáme stroje, veslo, SkiErg a činky, takže posílíš celé tělo a přidáš i kondici. Lektorka ti pohlídá techniku a náročnost si upravíš podle sebe: začínáš tam, kde jsi dnes. A odcházíš silnější, než jsi přišla.$t$,
  "benefits" = $t$Síla do běžného života – nákupy, děti, schody i zahrada
Pevné celé tělo a zdravá záda
Silnější svaly i kosti, které s věkem neubývají
Kondice z vesla a SkiErgu – bez nudného běhání
Náročnost podle sebe, techniku pohlídá lektorka$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$Posilování je i lék na hlavu: přehled 33 studií (1 877 lidí) ukázal, že výrazně ubírá příznaky deprese – bez ohledu na to, jak dlouho a jak těžce kdo cvičil. | https://doi.org/10.1001/jamapsychiatry.2018.0572
Ženy po menopauze, které osm měsíců dvakrát týdně půl hodiny posilovaly s těžší zátěží, měly hustší kosti v bederní páteři (+2,9 %) a dokonce o 2 milimetry vyrostly. Ženám s lehkým cvičením kosti dál řídly. | https://doi.org/10.1002/jbmr.3284
Stačí 30–60 minut posilování týdně: podle 16 velkých studií s ním souvisí o 10–17 % nižší riziko úmrtí, nemocí srdce i rakoviny. | https://doi.org/10.1136/bjsports-2021-105061$t$ ELSE "fun_facts" END
WHERE "name" ILIKE 'Zdravé tělo%' AND "name" NOT ILIKE '%cardio%';
--> statement-breakpoint
-- 9) Zdravé tělo cardio
UPDATE "class_types" SET
  "description" = $t$Zdravé tělo cardio je kondiční trénink pro srdce, plíce i dobrou náladu. V intervalech střídáme veslo, SkiErg a další cviky, takže se pořádně zadýcháš – a vždycky přijde chvilka na vydechnutí. Tempo si řídíš sama, na stroji jedeš svoje. Odcházíš s červenými tvářemi, čistou hlavou a energií na celý den.$t$,
  "benefits" = $t$Lepší kondice – schody vyběhneš bez funění
Silné srdce a plíce, víc energie na celý den
Intervaly: zadýcháš se, vydechneš a jedeš znova – čas letí
Šetrné ke kloubům – veslo ani SkiErg nedupou jako běh
Tempo si řídíš sama, na stroji jedeš svoje$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$Na veslařském trenažéru pracuje při každém záběru skoro celé tělo – nohy, záda, paže i střed těla. Oblíbené „86 % všech svalů“ je ale mýtus, tohle číslo nikdo nezměřil. | https://doi.org/10.1007/s00421-020-04429-y
SkiErg posiluje hlavně horní polovinu těla a trup. Ukázala to česká studie, která měřila svalovou aktivitu deseti špičkových běžkařů. | https://doi.org/10.33607/bjshs.v2i101.53$t$ ELSE "fun_facts" END
WHERE "name" ILIKE 'Zdravé tělo%' AND "name" ILIKE '%cardio%';
--> statement-breakpoint
-- 10) BOSU
UPDATE "class_types" SET
  "description" = $t$BOSU je půlka míče, která tě naučí stát pevně na nohou. Na nestabilní ploše se zapne každý malý sval, který tě drží v rovnováze – od kotníků až po střed těla. Střídáme kardio a posilování, takže se zapotíš, zpevníš a k tomu získáš jistotu v každém kroku. Žádný strach: když ztratíš balanc, je to jen pár centimetrů a hodně smíchu.$t$,
  "benefits" = $t$Lepší rovnováha a jistota v každém kroku
Pevné kotníky, kolena a hluboké svaly středu těla
Kardio i posilování v jedné lekci
Tělo i hlava spolupracují – trénuješ koordinaci a soustředění
Hravý trénink, u kterého čas letí$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$Vynálezce David Weck měl bolavá záda a pořád padal z velkého gymnastického míče. V roce 1999 ho tedy rozřízl napůl a podložil kartonem. Chtěl mu říkat „Balance Turtle“ (balanční želva), jenže to mu úřady nepovolily. | https://www.thestar.com.my/lifestyle/health/fitness/2013/12/15/a-ball-for-working-the-body-and-mind
BOSU původně znamenalo „Both Sides Up“ – cvičit se dá na obou stranách, kopulí nahoru i dolů. | https://www.bosu.com/about-us
Už jen stát na BOSU zvedá tep i dech: ve studii s 88 lidmi ho vnímali jako nejméně stabilní ze všech ploch, na kterých stáli. | https://doi.org/10.1080/02701367.2021.1953691$t$ ELSE "fun_facts" END
WHERE ("slug" ILIKE 'bosu%' OR "name" ILIKE 'BOSU%');
--> statement-breakpoint
-- 11) Individuální trénink
UPDATE "class_types" SET
  "description" = $t$Individuální trénink je hodina, kdy je lektorka celá tvoje. Řekneš nám, kam chceš dojít – zpevnit se, zesílit, posílit záda nebo se vrátit po pauze – a lektorka ti postaví plán přesně na míru. Hlídá techniku, přidá, když máš na víc, a ubere, když je potřeba. Rychlejší pokrok a jistota, že cvičíš správně.$t$,
  "benefits" = $t$Plán ušitý na míru tvému cíli i tělu
Správná technika pod dohledem – každé opakování se počítá
Rychlejší pokrok: s lektorkou si troufneš na víc
Bezpečný start i návrat po pauze
Podpora a motivace jen pro tebe, termín podle tebe$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$Ženy, které posilovaly s trenérem, si volily účinnější zátěž (asi 51 % svého maxima, samy jen 42 %) a byly silnější. | https://doi.org/10.1519/jsc.0b013e31815f29cc
Ve dvanáctitýdenní studii měli cvičenci se stejným plánem lepší výsledky, když na ně dohlížel trenér – zátěž přidávali rychleji a skončili silnější. | https://doi.org/10.1097/00005768-200006000-00023$t$ ELSE "fun_facts" END
WHERE ("slug" ILIKE 'individual%' OR "name" ILIKE 'Individuální%');
--> statement-breakpoint
-- 12) Barre
UPDATE "class_types" SET
  "description" = $t$Barre není balet. Je to chytré posilování inspirované baletní technikou, pilates a zdravotním cvičením s prvky DNS – metody českého profesora Pavla Koláře. Cvičíš u tyče se zátěžovými míčky, gumičkou i jógovými bločky: drobné přesné pohyby, hodně opakování a svaly, o kterých jsi ani nevěděla. Zpevníš hýždě, stehna i bříško, narovnáš záda a odcházíš, jako bys povyrostla. Tutu ani baletní průprava potřeba nejsou.$t$,
  "benefits" = $t$Pevné hýždě, stehna i bříško – drobné pohyby, velký efekt
Rovná záda a ladnější držení těla – všimne si i okolí
Hluboký střed těla, který drží jako korzet
Šetrné ke kloubům, a přesto to pořádně zahřeje
Baletní průprava ani tutu nejsou potřeba – zvládne každá$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$Barre vymyslela v roce 1959 tanečnice Lotte Berk. Po výhřezu ploténky si s ortopedem sestavila cvičení u baletní tyče – začínala v londýnském sklepě a jen pro ženy. | https://healthclubmanagement.co.uk/health-club-management-features/Esther-Fairfax/36992
Lotte Berk měla smysl pro humor: podsazení pánve říkala „poloha milování“. A Barbra Streisand u ní vydržela jedinou lekci – a ani si nesundala klobouk. | https://www.lotte-berk.com/lotteberk.php
Ve studii s ženami z kanceláří (30–45 let) stačilo osm týdnů barre třikrát týdně a výrazně jim zesílily nohy i střed těla. | https://he02.tci-thaijo.org/index.php/spsc_journal/article/view/266324$t$ ELSE "fun_facts" END
WHERE ("slug" = 'barre' OR lower("name") = 'barre');
--> statement-breakpoint
-- 13) DeepWork
UPDATE "class_types" SET
  "description" = $t$DeepWork je funkční trénink postavený na principu jin a jang – napětí a uvolnění, síla a klid. Lekce plyne v energetických fázích: rozehřeje tě, pak přijde náročný vrchol, kde zapojíš celé tělo i kondici, a nakonec se zklidníš a vydechneš. Cvičí se jen s vlastním tělem a tempo si řídíš sama. Odcházíš unavená tak akorát a v hlavě úplně čistá.$t$,
  "benefits" = $t$Silný střed těla a lepší kondice – bez jediné pomůcky
Koordinace a rovnováha v plynulém pohybu
Napětí střídá uvolnění – tělo i hlava se naučí vypnout
Tempo i náročnost si řídíš sama
Na konci relaxace, ze které odcházíš jako nová$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$Autor DeepWorku Robert Steinbacher zkoušel cviky nejdřív na své babičce: když to zvládla ona, zvládnou to prý i ostatní babičky a dědové. | https://international.bodyart-training.com/about-us/history-of-concepts
Za své nápady ho kdysi vyvedli z fitness kongresu v Lausanne – podle tehdejších pravidel se tohle ve fitness „nedělalo“. | https://international.bodyart-training.com/about-us/history-of-concepts
Lekce je rozdělená do pěti energetických fází podle živlů – země, dřevo, oheň, kov a voda. | https://sport.unibe.ch/sports_program/a_z_of_sports/deepwork/index_eng.html$t$ ELSE "fun_facts" END
WHERE ("slug" ILIKE 'deep%work%' OR "name" ILIKE 'Deep%work%');
--> statement-breakpoint
-- 14) Fitness brunch
UPDATE "class_types" SET
  "description" = $t$Fitness brunch je sobotní dopoledne jen pro tebe. Nejdřív Barre u tyče – zpevníš celé tělo a narovnáš se – a pak spolu usedneme ke zdravé snídani přímo ve studiu: čerstvé dobroty, matcha a výběrová káva. Pohyb, jídlo a holky, se kterými se dobře povídá. Přijď sama, nebo vezmi kamarádku – víkend pak začne s energií a úsměvem.$t$,
  "benefits" = $t$Pohyb a zdravá snídaně v jednom dopoledni
Barre, po kterém stojíš rovněji a cítíš celé tělo
Inspirace na zdravé dobroty, matcha a výběrová káva
Čas pro sebe nebo s kamarádkou – bez spěchu
Víkend, který začne s energií a úsměvem$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$Kdo častěji jí s ostatními, je podle průzkumu mezi 2 000 Brity šťastnější, spokojenější se životem a má víc přátel, o které se může opřít. | https://doi.org/10.1007/s40750-017-0061-4
Po skupinovém cvičení klesl stres a stoupla kvalita života víc než u těch, kdo cvičili sami. | https://doi.org/10.7556/jaoa.2017.140$t$ ELSE "fun_facts" END
WHERE "slug" = 'fitness-brunch';
--> statement-breakpoint
-- 15) Kettlebell
UPDATE "class_types" SET
  "description" = $t$Naše knedlíčky s ušima z tebe vyrobí superhrdinku. Kettlebell je koule s uchem, se kterou se švihá, dřepuje a zvedá – a právě švih zapojí zadek, záda, střed těla i ruce najednou. Krátké intervaly rozproudí kondici a technika pod dohledem lektorky chrání záda. Sem tam švih, sem tam dřep… a nákup pak poneseš malíčkem.$t$,
  "benefits" = $t$Pevný zadek, záda, střed těla i ruce – celé tělo v jednom pohybu
Síla a kondice v jednom tréninku
Silnější záda, která tolik nebolí
Správná technika pod dohledem lektorky
Nákup pak poneseš malíčkem$t$,
  "fun_facts" = CASE WHEN "fun_facts" = '' THEN $t$V Rusku se kettlebellům říká girja – původně to byla závaží na tržištích. Silákům se pak říkalo „girevik“ a klasických 16 kg odpovídá staré ruské míře, jednomu pudu. | https://us.humankinetics.com/blogs/excerpt/history-of-kettlebell-and-kettlebell-sport
Na Západ je přivezl Pavel Tsatsouline. Jeho první článek o nich z roku 1998 se jmenoval „Vodka, okurkový lák, kettlebelly a další ruské kratochvíle“. | https://www.strongfirst.com/about/history/
Ve studii se 40 lidmi z profesí, kde často bolí záda (85 % žen), stačilo osm týdnů kettlebellů třikrát týdně: bolest za krkem a v ramenou klesla o 2 body a v kříži o 1,4 bodu na desetibodové škále. | https://doi.org/10.5271/sjweh.3136$t$ ELSE "fun_facts" END
WHERE "slug" = 'kettlebell';
