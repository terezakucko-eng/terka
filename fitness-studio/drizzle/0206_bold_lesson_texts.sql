-- Tučně důležitá slova v textech lekcí (přání studia 1. 12.: „Na celém webu důležitá slova vytučni v textech“).
-- **takhle** se na webu ukáže tučně (komponenta Em). Popis, „Co ti lekce dá“ i „Víš, že…?“ u všech 14 lekcí – vždy jen
-- tam, kde je pořád dnešní text (0201/0204/0205); co studio upravilo, zůstane. Opakované spuštění nic nezmění.
-- Zumba fitness: popis
UPDATE "class_types" SET "description" = $t$Zumba je **párty**, na které se mimochodem **pořádně zapotíš**. Latinskoamerické a světové rytmy, jednoduché kroky a parta, se kterou je radost tančit. Nikdo nekouká, jestli ti to jde přesně – **hlavně, že se usmíváš**. Domů odcházíš nabitá energií a s pocitem, že sis dneska udělala radost.$t$
WHERE ("slug" = 'zumba-fitness') AND "description" = $t$Zumba je párty, na které se mimochodem pořádně zapotíš. Latinskoamerické a světové rytmy, jednoduché kroky a parta, se kterou je radost tančit. Nikdo nekouká, jestli ti to jde přesně – hlavně, že se usmíváš. Domů odcházíš nabitá energií a s pocitem, že sis dneska udělala radost.$t$;
--> statement-breakpoint
-- Zumba fitness: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$**Lepší kondice** bez pocitu, že cvičíš
Hodina, kdy **starosti počkají za dveřmi**
Lepší koordinace a **cit pro rytmus**
Kroky chytíš **za pár minut**, i když jsi nikdy netančila
**Dobrá nálada**, která ti vydrží celý večer$t$
WHERE ("slug" = 'zumba-fitness') AND "benefits" = $t$Lepší kondice bez pocitu, že cvičíš
Hodina, kdy starosti počkají za dveřmi
Lepší koordinace a cit pro rytmus
Kroky chytíš za pár minut, i když jsi nikdy netančila
Dobrá nálada, která ti vydrží celý večer$t$;
--> statement-breakpoint
-- Zumba fitness: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$**Zumba vznikla omylem.** Mladý kolumbijský lektor aerobiku Beto Pérez si jednou zapomněl kazetu s hudbou. Měl u sebe jen latinskoamerické hity nahrané z rádia, a tak začal improvizovat. Na lekci pak prý tvrdil, že ji připravoval dlouho. | https://thenationalnews.com/lifestyle/wellbeing/guest-column-beto-perez-on-creating-zumba-and-the-importance-of-having-fun-1.10793
Tanec prospívá i paměti. Slavná studie sledovala 469 lidí nad 75 let po dobu pěti let – a tanec byl **jediný pohyb, který souvisel s výrazně nižším rizikem demence**. | https://doi.org/10.1056/NEJMoa022252
Tanec do společného rytmu dělá šťastnějším: ve studii „tichá diskotéka“ měli lidé, kteří tančili synchronně, **vyšší práh bolesti díky endorfinům** – a cítili se si bližší, i když se předtím neznali. | https://doi.org/10.1016/j.evolhumbehav.2016.02.004$t$
WHERE ("slug" = 'zumba-fitness') AND "fun_facts" = $t$Zumba vznikla omylem. Mladý kolumbijský lektor aerobiku Beto Pérez si jednou zapomněl kazetu s hudbou. Měl u sebe jen latinskoamerické hity nahrané z rádia, a tak začal improvizovat. Na lekci pak prý tvrdil, že ji připravoval dlouho. | https://thenationalnews.com/lifestyle/wellbeing/guest-column-beto-perez-on-creating-zumba-and-the-importance-of-having-fun-1.10793
Tanec prospívá i paměti. Slavná studie sledovala 469 lidí nad 75 let po dobu pěti let – a tanec byl jediný pohyb, který souvisel s výrazně nižším rizikem demence. | https://doi.org/10.1056/NEJMoa022252
Tanec do společného rytmu dělá šťastnějším: ve studii „tichá diskotéka“ měli lidé, kteří tančili synchronně, vyšší práh bolesti díky endorfinům – a cítili se si bližší, i když se předtím neznali. | https://doi.org/10.1016/j.evolhumbehav.2016.02.004$t$;
--> statement-breakpoint
-- Zumba Toning: popis
UPDATE "class_types" SET "description" = $t$Zumba Toning je Zumba **s lehkými činkami v rukou**. Tančíš na stejně skvělou hudbu, jen malá zátěž navíc zapojí **paže, ramena, břicho i nohy**. Pořád je to párty – jen druhý den o něco víc ucítíš ruce. 💪$t$
WHERE ("slug" = 'zumba-toning') AND "description" = $t$Zumba Toning je Zumba s lehkými činkami v rukou. Tančíš na stejně skvělou hudbu, jen malá zátěž navíc zapojí paže, ramena, břicho i nohy. Pořád je to párty – jen druhý den o něco víc ucítíš ruce. 💪$t$;
--> statement-breakpoint
-- Zumba Toning: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$**Kardio a posilování** v jedné lekci – dvě mouchy jednou ranou
**Pevnější paže**, ramena i břicho
Lehké činky, hodně opakování – **šetrné ke kloubům**, a přesto to cítíš
**Do rytmu** se posiluje mnohem snáz než v tichu posilovny
**Silnější ruce** na tašky, kočárek i kufr$t$
WHERE ("slug" = 'zumba-toning') AND "benefits" = $t$Kardio a posilování v jedné lekci – dvě mouchy jednou ranou
Pevnější paže, ramena i břicho
Lehké činky, hodně opakování – šetrné ke kloubům, a přesto to cítíš
Do rytmu se posiluje mnohem snáz než v tichu posilovny
Silnější ruce na tašky, kočárek i kufr$t$;
--> statement-breakpoint
-- Zumba Toning: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$Lehké činky nejsou jen na okrasu. Podle přehledu 21 studií **rostou svaly s lehkou zátěží podobně jako s těžkou** – stačí opakovat, dokud to jde. | https://doi.org/10.1519/JSC.0000000000002200
Ve studii se 44 ženami stačilo osm týdnů Zumby třikrát týdně: zlepšila se jim kondice a **cítily se o 16 % silnější**. | https://doi.org/10.1123/jpah.2014-0535
Ve studii americké organizace ACE spálily ženy za jednu lekci Zumby v průměru **369 kcal**. Tep se jim přitom držel kolem 79 % maxima. | https://www.jssm.org/jssm-11-357.xml-Fulltext$t$
WHERE ("slug" = 'zumba-toning') AND "fun_facts" = $t$Lehké činky nejsou jen na okrasu. Podle přehledu 21 studií rostou svaly s lehkou zátěží podobně jako s těžkou – stačí opakovat, dokud to jde. | https://doi.org/10.1519/JSC.0000000000002200
Ve studii se 44 ženami stačilo osm týdnů Zumby třikrát týdně: zlepšila se jim kondice a cítily se o 16 % silnější. | https://doi.org/10.1123/jpah.2014-0535
Ve studii americké organizace ACE spálily ženy za jednu lekci Zumby v průměru 369 kcal. Tep se jim přitom držel kolem 79 % maxima. | https://www.jssm.org/jssm-11-357.xml-Fulltext$t$;
--> statement-breakpoint
-- Strong Nation: popis
UPDATE "class_types" SET "description" = $t$STRONG Nation **není tanec**, ale intervalový trénink, kde hudba není jen kulisa. **Každá skladba je složená přesně na cviky**, takže tě rytmus potáhne do dřepu, výpadu i sprintu zrovna ve chvíli, kdy by ses jinak vzdala. Odcházíš zpocená, hrdá na sebe a s pocitem, že **zvládneš víc, než sis myslela**.$t$
WHERE (("slug" = 'strong-nation' OR "name" ILIKE 'Strong Nation%')) AND "description" = $t$STRONG Nation není tanec, ale intervalový trénink, kde hudba není jen kulisa. Každá skladba je složená přesně na cviky, takže tě rytmus potáhne do dřepu, výpadu i sprintu zrovna ve chvíli, kdy by ses jinak vzdala. Odcházíš zpocená, hrdá na sebe a s pocitem, že zvládneš víc, než sis myslela.$t$;
--> statement-breakpoint
-- Strong Nation: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$**Kondice a síla** v jednom svižném tréninku
Pevné nohy, zadek i břicho – **jen s vahou vlastního těla**
**Hudba tě potáhne**, i když už ti dochází dech
Náročnost si upravíš **podle sebe**
Zjistíš, **kolik síly v sobě máš**$t$
WHERE (("slug" = 'strong-nation' OR "name" ILIKE 'Strong Nation%')) AND "benefits" = $t$Kondice a síla v jednom svižném tréninku
Pevné nohy, zadek i břicho – jen s vahou vlastního těla
Hudba tě potáhne, i když už ti dochází dech
Náročnost si upravíš podle sebe
Zjistíš, kolik síly v sobě máš$t$;
--> statement-breakpoint
-- Strong Nation: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$U STRONG Nation vzniká **nejdřív choreografie a teprve pak hudba**. Skladatelé, mezi nimi i DJ Steve Aoki, ji píšou přesně na každý pohyb. Aoki přiznal, že něco takového u fitness značky ještě nezažil. | https://www.prnewswire.com/news-releases/superstar-dj-steve-aoki-scores-exclusive-music-for-non-dance-high-intensity-program-strong-by-zumba-300518826.html
Zakladatel Zumby Beto Pérez o STRONG Nation říká, že je pro ty, **kdo moc netančí, ale rádi makají**. Prý je to jeho nové miminko. | https://www.paychex.com/sites/default/files/2021-10/THRIVE_S3Ep2_Transcript_101221.pdf
Podle přehledu 139 studií (3 599 lidí) hudba při cvičení zlepšuje náladu, zvyšuje výkon a **dřina se s ní zdá menší**. Proto tě dotáhne dál, než bys došla sama. | https://doi.org/10.1037/bul0000216$t$
WHERE (("slug" = 'strong-nation' OR "name" ILIKE 'Strong Nation%')) AND "fun_facts" = $t$U STRONG Nation vzniká nejdřív choreografie a teprve pak hudba. Skladatelé, mezi nimi i DJ Steve Aoki, ji píšou přesně na každý pohyb. Aoki přiznal, že něco takového u fitness značky ještě nezažil. | https://www.prnewswire.com/news-releases/superstar-dj-steve-aoki-scores-exclusive-music-for-non-dance-high-intensity-program-strong-by-zumba-300518826.html
Zakladatel Zumby Beto Pérez o STRONG Nation říká, že je pro ty, kdo moc netančí, ale rádi makají. Prý je to jeho nové miminko. | https://www.paychex.com/sites/default/files/2021-10/THRIVE_S3Ep2_Transcript_101221.pdf
Podle přehledu 139 studií (3 599 lidí) hudba při cvičení zlepšuje náladu, zvyšuje výkon a dřina se s ní zdá menší. Proto tě dotáhne dál, než bys došla sama. | https://doi.org/10.1037/bul0000216$t$;
--> statement-breakpoint
-- Reformer fusion: popis
UPDATE "class_types" SET "description" = $t$Reformer vypadá jako mučidlo, ale **odcházíš z něj jako znovuzrozená**. Pružiny kladou odpor po celou dobu pohybu, takže zaberou i **hluboké svaly**, na které se jinak těžko dostaneš. **V malé skupince** lektorka vidí každý tvůj pohyb a opraví ho dřív, než si na chybu zvykneš. Přijď si srovnat a posílit osobnost… nebo osobu? Doporučujeme protiskluzové ponožky – když je nemáš, koupíš si je u nás na recepci. 🧦$t$
WHERE ("slug" = 'reformer-fusion') AND "description" = $t$Reformer vypadá jako mučidlo, ale odcházíš z něj jako znovuzrozená. Pružiny kladou odpor po celou dobu pohybu, takže zaberou i hluboké svaly, na které se jinak těžko dostaneš. V malé skupince lektorka vidí každý tvůj pohyb a opraví ho dřív, než si na chybu zvykneš. Přijď si srovnat a posílit osobnost… nebo osobu? Doporučujeme protiskluzové ponožky – když je nemáš, koupíš si je u nás na recepci. 🧦$t$;
--> statement-breakpoint
-- Reformer fusion: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$**Pevný střed těla** – rozdíl ucítíš už po pár lekcích
**Šetrné ke kloubům**, a přesto zabere každý sval
**Rovná záda** i po celém dni u počítače
Hodina jen pro tebe – **hlava vypne, tělo pracuje**
**Pokaždé trochu jiná lekce** – s overballem, pilates boxem nebo jumpboardem$t$
WHERE ("slug" = 'reformer-fusion') AND "benefits" = $t$Pevný střed těla – rozdíl ucítíš už po pár lekcích
Šetrné ke kloubům, a přesto zabere každý sval
Rovná záda i po celém dni u počítače
Hodina jen pro tebe – hlava vypne, tělo pracuje
Pokaždé trochu jiná lekce – s overballem, pilates boxem nebo jumpboardem$t$;
--> statement-breakpoint
-- Reformer fusion: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$Joseph Pilates si reformer nechal patentovat **v roce 1927** jako „gymnastický přístroj“ s vozíkem, na kterém se cvičí vleže. Historka, že první verzi smontoval za první světové války v internačním táboře z pružin nemocničních postelí, je krásná – jen se nedá doložit. | https://patents.google.com/patent/US1621477A/en
Velký přehled 118 studií (9 710 lidí) porovnal různá cvičení na bolest zad. **Nejlépe vyšel pilates**: nejvíc ulevil od bolesti a záda pak lidi nejméně omezovala v běžném životě. | https://doi.org/10.2519/jospt.2022.10671
Joseph Pilates trénoval jen v černých šortkách a plátěných cvičkách – a podle životopisu jeho nejvěrnější žačky **s doutníkem v jedné ruce a sklenkou whisky v druhé**. Po lekci posílal všechny pod studenou sprchu. My nikoho nenutíme, ale studená voda u nás teče – kdyby se ti chtělo. 😉 | https://www.nybooks.com/articles/2025/08/21/bodies-by-joe-joseph-pilates-romana-kryzanowska/$t$
WHERE ("slug" = 'reformer-fusion') AND "fun_facts" = $t$Joseph Pilates si reformer nechal patentovat v roce 1927 jako „gymnastický přístroj“ s vozíkem, na kterém se cvičí vleže. Historka, že první verzi smontoval za první světové války v internačním táboře z pružin nemocničních postelí, je krásná – jen se nedá doložit. | https://patents.google.com/patent/US1621477A/en
Velký přehled 118 studií (9 710 lidí) porovnal různá cvičení na bolest zad. Nejlépe vyšel pilates: nejvíc ulevil od bolesti a záda pak lidi nejméně omezovala v běžném životě. | https://doi.org/10.2519/jospt.2022.10671
Joseph Pilates trénoval jen v černých šortkách a plátěných cvičkách – a podle životopisu jeho nejvěrnější žačky s doutníkem v jedné ruce a sklenkou whisky v druhé. Po lekci posílal všechny pod studenou sprchu. My nikoho nenutíme, ale studená voda u nás teče – kdyby se ti chtělo. 😉 | https://www.nybooks.com/articles/2025/08/21/bodies-by-joe-joseph-pilates-romana-kryzanowska/$t$;
--> statement-breakpoint
-- Reformer Duo: popis
UPDATE "class_types" SET "description" = $t$Reformer Duo je **lekce jen pro dva**. Lektorka má čas na každý tvůj pohyb, vyladí ho přímo na tvoje tělo a **rozdíl ucítíš hned**. Vezmi kamarádku, mámu nebo partnera – nebo **přijď sama** a užij si klid a pozornost, jakou ve velké skupině nezažiješ. Doporučujeme protiskluzové ponožky – když je nemáš, koupíš si je u nás na recepci. 🧦$t$
WHERE (("id" = 'd2f6a8c4-3b17-4e59-9a0d-7c1e5b8f2a46' OR "slug" = 'reformer-duo')) AND "description" = $t$Reformer Duo je lekce jen pro dva. Lektorka má čas na každý tvůj pohyb, vyladí ho přímo na tvoje tělo a rozdíl ucítíš hned. Vezmi kamarádku, mámu nebo partnera – nebo přijď sama a užij si klid a pozornost, jakou ve velké skupině nezažiješ. Doporučujeme protiskluzové ponožky – když je nemáš, koupíš si je u nás na recepci. 🧦$t$;
--> statement-breakpoint
-- Reformer Duo: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Lektorka celou hodinu **jen pro vás dva**
**Klid, soukromí** a žádný shon
**Přesnější pohyb**, pevnější střed těla a rovnější záda
**Společný zážitek**, nebo hodina jen pro tebe
**Ideální start**, když jsi na reformeru poprvé$t$
WHERE (("id" = 'd2f6a8c4-3b17-4e59-9a0d-7c1e5b8f2a46' OR "slug" = 'reformer-duo')) AND "benefits" = $t$Lektorka celou hodinu jen pro vás dva
Klid, soukromí a žádný shon
Přesnější pohyb, pevnější střed těla a rovnější záda
Společný zážitek, nebo hodina jen pro tebe
Ideální start, když jsi na reformeru poprvé$t$;
--> statement-breakpoint
-- Reformer Duo: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$Ženy s nadváhou, které osm týdnů cvičily na reformeru třikrát týdně, si zlepšily složení těla, sílu v rukou i vytrvalost – a **ubylo jim úzkosti i smutku**. | https://doi.org/10.1038/s41598-025-09683-8
Ve studii s 98 lidmi s bolavými zády se **rychleji zlepšovali ti, kdo cvičili pilates na strojích**, než ti na podložce. Podle autorů za to může to, že stroj sám dává najevo, jestli pohyb děláš dobře. | https://doi.org/10.1016/j.ctim.2017.06.004
Joseph Pilates psal, že jeho cvičení má udělat tělo „**pružné jako u kočky**, ne svalnaté jako u koně, který tahá pivovarský vůz“. | https://pmc.ncbi.nlm.nih.gov/articles/PMC5022134/$t$
WHERE (("id" = 'd2f6a8c4-3b17-4e59-9a0d-7c1e5b8f2a46' OR "slug" = 'reformer-duo')) AND "fun_facts" = $t$Ženy s nadváhou, které osm týdnů cvičily na reformeru třikrát týdně, si zlepšily složení těla, sílu v rukou i vytrvalost – a ubylo jim úzkosti i smutku. | https://doi.org/10.1038/s41598-025-09683-8
Ve studii s 98 lidmi s bolavými zády se rychleji zlepšovali ti, kdo cvičili pilates na strojích, než ti na podložce. Podle autorů za to může to, že stroj sám dává najevo, jestli pohyb děláš dobře. | https://doi.org/10.1016/j.ctim.2017.06.004
Joseph Pilates psal, že jeho cvičení má udělat tělo „pružné jako u kočky, ne svalnaté jako u koně, který tahá pivovarský vůz“. | https://pmc.ncbi.nlm.nih.gov/articles/PMC5022134/$t$;
--> statement-breakpoint
-- Reformer special: popis
UPDATE "class_types" SET "description" = $t$Reformer special je odpoledne, kdy zpomalíme a **jdeme do hloubky**. Ukážeme si, proč každý pohyb děláme právě takhle, a vyladíme ho na tvoje tělo – na dalších lekcích pak ucítíš, o kolik líp ti to jde. **Cvičí se ve dvojicích na šesti strojích**, tak přijď ideálně se svou parťačkou (nebo tě s někým spárujeme). Prozradíme ti taky, jak cvičit doma bez reformeru skoro jako na něm. Odneseš si **tištěná skripta se cviky a malý dárek** 🎁 a mezi cvičením na tebe čeká občerstvení. Doporučujeme protiskluzové ponožky – když je nemáš, koupíš si je u nás na recepci. 🧦$t$
WHERE (("id" = '907efc90-899b-47a0-906f-6e4b41357c27' OR "slug" = 'reformer-special')) AND "description" = $t$Reformer special je odpoledne, kdy zpomalíme a jdeme do hloubky. Ukážeme si, proč každý pohyb děláme právě takhle, a vyladíme ho na tvoje tělo – na dalších lekcích pak ucítíš, o kolik líp ti to jde. Cvičí se ve dvojicích na šesti strojích, tak přijď ideálně se svou parťačkou (nebo tě s někým spárujeme). Prozradíme ti taky, jak cvičit doma bez reformeru skoro jako na něm. Odneseš si tištěná skripta se cviky a malý dárek 🎁 a mezi cvičením na tebe čeká občerstvení. Doporučujeme protiskluzové ponožky – když je nemáš, koupíš si je u nás na recepci. 🧦$t$;
--> statement-breakpoint
-- Reformer special: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Konečně pochopíš, **co přesně u každého cviku posiluješ**
Jistota, že **každý cvik děláš správně**
Tipy na **cvičení doma bez stroje**
**Tištěná skripta** se cviky a malý dárek 🎁 na památku
Ve dvojici a s občerstvením – **víc smíchu i motivace**$t$
WHERE (("id" = '907efc90-899b-47a0-906f-6e4b41357c27' OR "slug" = 'reformer-special')) AND "benefits" = $t$Konečně pochopíš, co přesně u každého cviku posiluješ
Jistota, že každý cvik děláš správně
Tipy na cvičení doma bez stroje
Tištěná skripta se cviky a malý dárek 🎁 na památku
Ve dvojici a s občerstvením – víc smíchu i motivace$t$;
--> statement-breakpoint
-- Reformer special: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$**„Fyzická zdatnost je prvním předpokladem štěstí,“** napsal Joseph Pilates ve své knize Return to Life z roku 1945. | https://pmc.ncbi.nlm.nih.gov/articles/PMC5022134/
Do Pilatesova newyorského studia chodily i hvězdy tance. Slavný choreograf George Balanchine tam občas cvičil sám a posílal k Pilatesovi i své tanečnice – třeba mladou **Romanu Kryzanowskou se slabými kotníky**. Z ní se pak stala Pilatesova nejvěrnější žačka. | https://www.nybooks.com/articles/2025/08/21/bodies-by-joe-joseph-pilates-romana-kryzanowska/
Slavná věta „po 10 lekcích to ucítíš, po 20 uvidíš a po 30 budeš mít nové tělo“ **se Pilatesovi jen připisuje** – v jeho knize ji nikdo nenašel. Na tom, že s každou lekcí to jde líp, ale něco je. 😉$t$
WHERE (("id" = '907efc90-899b-47a0-906f-6e4b41357c27' OR "slug" = 'reformer-special')) AND "fun_facts" = $t$„Fyzická zdatnost je prvním předpokladem štěstí,“ napsal Joseph Pilates ve své knize Return to Life z roku 1945. | https://pmc.ncbi.nlm.nih.gov/articles/PMC5022134/
Do Pilatesova newyorského studia chodily i hvězdy tance. Slavný choreograf George Balanchine tam občas cvičil sám a posílal k Pilatesovi i své tanečnice – třeba mladou Romanu Kryzanowskou se slabými kotníky. Z ní se pak stala Pilatesova nejvěrnější žačka. | https://www.nybooks.com/articles/2025/08/21/bodies-by-joe-joseph-pilates-romana-kryzanowska/
Slavná věta „po 10 lekcích to ucítíš, po 20 uvidíš a po 30 budeš mít nové tělo“ se Pilatesovi jen připisuje – v jeho knize ji nikdo nenašel. Na tom, že s každou lekcí to jde líp, ale něco je. 😉$t$;
--> statement-breakpoint
-- Zdravé tělo: popis
UPDATE "class_types" SET "description" = $t$Zdravé tělo je **posilování pro běžný život** – abys nákup unesla levou zadní, dítě zvedla, aniž by tě bolela záda, a do schodů vyšla bez zastávky. **Vybavené jsme jako velká posilovna**: posilovací klec s kladkami, olympijské osy, kettlebelly, činky, GHD, žebřiny a hrazdy, expandery, zátěžové míče, slam bally i medicinbaly. Na kondici čeká veslo, SkiErg, BikeErg, airbike, běžecký pás, eliptický trenažér i rotoped. Lektorka ti pohlídá techniku, náročnost si upravíš podle sebe – a když se odvážíš, **zkusíme spolu i stojku**. 🤸‍♀️$t$
WHERE ("name" ILIKE 'Zdravé tělo%' AND "name" NOT ILIKE '%cardio%') AND "description" = $t$Zdravé tělo je posilování pro běžný život – abys nákup unesla levou zadní, dítě zvedla, aniž by tě bolela záda, a do schodů vyšla bez zastávky. Vybavené jsme jako velká posilovna: posilovací klec s kladkami, olympijské osy, kettlebelly, činky, GHD, žebřiny a hrazdy, expandery, zátěžové míče, slam bally i medicinbaly. Na kondici čeká veslo, SkiErg, BikeErg, airbike, běžecký pás, eliptický trenažér i rotoped. Lektorka ti pohlídá techniku, náročnost si upravíš podle sebe – a když se odvážíš, zkusíme spolu i stojku. 🤸‍♀️$t$;
--> statement-breakpoint
-- Zdravé tělo: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$**Pevné celé tělo** a zdravá záda
**Vybavení jako ve velké posilovně** – a lektorka, která tě v něm provede
Pokaždé jiný trénink, **nuda nehrozí**
Silné svaly a **pevné kosti** i v pozdějším věku
A občas i **stojka** – pro radost a odvahu 🤸‍♀️$t$
WHERE ("name" ILIKE 'Zdravé tělo%' AND "name" NOT ILIKE '%cardio%') AND "benefits" = $t$Pevné celé tělo a zdravá záda
Vybavení jako ve velké posilovně – a lektorka, která tě v něm provede
Pokaždé jiný trénink, nuda nehrozí
Silné svaly a pevné kosti i v pozdějším věku
A občas i stojka – pro radost a odvahu 🤸‍♀️$t$;
--> statement-breakpoint
-- Zdravé tělo: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$Posilování pomáhá i hlavě. Přehled 33 studií (1 877 lidí) ukázal, že **výrazně zmírňuje příznaky deprese** – a to bez ohledu na to, jak dlouho a jak těžce kdo cvičil. | https://doi.org/10.1001/jamapsychiatry.2018.0572
Ženy po přechodu, které osm měsíců posilovaly dvakrát týdně po půl hodině s těžší zátěží, měly pevnější kosti v páteři (o 2,9 %) a dokonce **o 2 milimetry vyrostly**. Ženám, které cvičily jen lehce, kosti dál řídly. | https://doi.org/10.1002/jbmr.3284
Stačí 30–60 minut posilování týdně. Podle 16 velkých studií mají lidé, kteří tolik posilují, **o 10–17 % nižší riziko předčasného úmrtí**, nemocí srdce i rakoviny. | https://doi.org/10.1136/bjsports-2021-105061$t$
WHERE ("name" ILIKE 'Zdravé tělo%' AND "name" NOT ILIKE '%cardio%') AND "fun_facts" = $t$Posilování pomáhá i hlavě. Přehled 33 studií (1 877 lidí) ukázal, že výrazně zmírňuje příznaky deprese – a to bez ohledu na to, jak dlouho a jak těžce kdo cvičil. | https://doi.org/10.1001/jamapsychiatry.2018.0572
Ženy po přechodu, které osm měsíců posilovaly dvakrát týdně po půl hodině s těžší zátěží, měly pevnější kosti v páteři (o 2,9 %) a dokonce o 2 milimetry vyrostly. Ženám, které cvičily jen lehce, kosti dál řídly. | https://doi.org/10.1002/jbmr.3284
Stačí 30–60 minut posilování týdně. Podle 16 velkých studií mají lidé, kteří tolik posilují, o 10–17 % nižší riziko předčasného úmrtí, nemocí srdce i rakoviny. | https://doi.org/10.1136/bjsports-2021-105061$t$;
--> statement-breakpoint
-- Zdravé tělo cardio: popis
UPDATE "class_types" SET "description" = $t$Zdravé tělo cardio je **kondiční trénink pro srdce, plíce i dobrou náladu**. V intervalech se střídá veslo, SkiErg, BikeErg, airbike, běžecký pás, eliptický trenažér i rotoped a k tomu slam bally, medicinbaly a kettlebelly, takže **nuda nehrozí**. Pořádně se zadýcháš, ale vždycky přijde chvilka na vydechnutí. Domů odcházíš s červenými tvářemi a čistou hlavou.$t$
WHERE ("name" ILIKE 'Zdravé tělo%' AND "name" ILIKE '%cardio%') AND "description" = $t$Zdravé tělo cardio je kondiční trénink pro srdce, plíce i dobrou náladu. V intervalech se střídá veslo, SkiErg, BikeErg, airbike, běžecký pás, eliptický trenažér i rotoped a k tomu slam bally, medicinbaly a kettlebelly, takže nuda nehrozí. Pořádně se zadýcháš, ale vždycky přijde chvilka na vydechnutí. Domů odcházíš s červenými tvářemi a čistou hlavou.$t$;
--> statement-breakpoint
-- Zdravé tělo cardio: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$Lepší kondice – **schody vyběhneš bez funění**
**Silné srdce a plíce**, víc energie na celý den
Intervaly, při kterých **nestihneš myslet na hodinky**
**Sedm kardio strojů** – každý zapojí tělo trochu jinak
**Tempo si řídíš sama**, na stroji jedeš svoje$t$
WHERE ("name" ILIKE 'Zdravé tělo%' AND "name" ILIKE '%cardio%') AND "benefits" = $t$Lepší kondice – schody vyběhneš bez funění
Silné srdce a plíce, víc energie na celý den
Intervaly, při kterých nestihneš myslet na hodinky
Sedm kardio strojů – každý zapojí tělo trochu jinak
Tempo si řídíš sama, na stroji jedeš svoje$t$;
--> statement-breakpoint
-- Zdravé tělo cardio: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$Na veslařském trenažéru pracuje při každém záběru skoro celé tělo – nohy, záda, paže i střed těla. Oblíbené číslo **„86 % svalů“ je ale mýtus**, nikdo ho nikdy nezměřil. | https://doi.org/10.1007/s00421-020-04429-y
SkiErg posiluje **hlavně horní polovinu těla a trup**. Ukázala to česká studie, která měřila svalovou aktivitu deseti špičkových běžkařů. | https://doi.org/10.33607/bjshs.v2i101.53$t$
WHERE ("name" ILIKE 'Zdravé tělo%' AND "name" ILIKE '%cardio%') AND "fun_facts" = $t$Na veslařském trenažéru pracuje při každém záběru skoro celé tělo – nohy, záda, paže i střed těla. Oblíbené číslo „86 % svalů“ je ale mýtus, nikdo ho nikdy nezměřil. | https://doi.org/10.1007/s00421-020-04429-y
SkiErg posiluje hlavně horní polovinu těla a trup. Ukázala to česká studie, která měřila svalovou aktivitu deseti špičkových běžkařů. | https://doi.org/10.33607/bjshs.v2i101.53$t$;
--> statement-breakpoint
-- BOSU: popis
UPDATE "class_types" SET "description" = $t$BOSU je půlka míče, která tě **naučí stát pevně na nohou**. Na vratké ploše se zapojí každý malý sval, který tě drží v rovnováze – od kotníků až po střed těla. Střídáme kardio a posilování, takže se zapotíš, zpevníš a k tomu získáš **jistotu v každém kroku**. Neboj, **BOSU je nízké** – a rovnováhu chytíš rychleji, než čekáš.$t$
WHERE (("slug" ILIKE 'bosu%' OR "name" ILIKE 'BOSU%')) AND "description" = $t$BOSU je půlka míče, která tě naučí stát pevně na nohou. Na vratké ploše se zapojí každý malý sval, který tě drží v rovnováze – od kotníků až po střed těla. Střídáme kardio a posilování, takže se zapotíš, zpevníš a k tomu získáš jistotu v každém kroku. Neboj, BOSU je nízké – a rovnováhu chytíš rychleji, než čekáš.$t$;
--> statement-breakpoint
-- BOSU: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$**Lepší rovnováha** – hodí se i na náledí a v lodičkách
Silnější **kotníky, kolena i střed těla**
**Kardio i posilování** v jedné lekci
Trénuješ i **koordinaci a soustředění**
**Hravý trénink**, u kterého čas letí$t$
WHERE (("slug" ILIKE 'bosu%' OR "name" ILIKE 'BOSU%')) AND "benefits" = $t$Lepší rovnováha – hodí se i na náledí a v lodičkách
Silnější kotníky, kolena i střed těla
Kardio i posilování v jedné lekci
Trénuješ i koordinaci a soustředění
Hravý trénink, u kterého čas letí$t$;
--> statement-breakpoint
-- BOSU: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$Vynálezce David Weck měl bolavá záda a pořád padal z velkého gymnastického míče. V roce 1999 ho tak rozřízl napůl a podložil kartonem. Původně mu chtěl říkat **„Balance Turtle“**, tedy balanční želva – jenže to mu úřady nepovolily. | https://www.thestar.com.my/lifestyle/health/fitness/2013/12/15/a-ball-for-working-the-body-and-mind
Název BOSU původně znamenal **„Both Sides Up“**, tedy „obě strany nahoru“ – cvičit se dá kopulí nahoru i dolů. | https://www.bosu.com/about-us
Už jen stát na BOSU **zrychlí tep i dech**. Ve studii s 88 lidmi ho vnímali jako nejméně stabilní ze všech povrchů, na kterých stáli. | https://doi.org/10.1080/02701367.2021.1953691$t$
WHERE (("slug" ILIKE 'bosu%' OR "name" ILIKE 'BOSU%')) AND "fun_facts" = $t$Vynálezce David Weck měl bolavá záda a pořád padal z velkého gymnastického míče. V roce 1999 ho tak rozřízl napůl a podložil kartonem. Původně mu chtěl říkat „Balance Turtle“, tedy balanční želva – jenže to mu úřady nepovolily. | https://www.thestar.com.my/lifestyle/health/fitness/2013/12/15/a-ball-for-working-the-body-and-mind
Název BOSU původně znamenal „Both Sides Up“, tedy „obě strany nahoru“ – cvičit se dá kopulí nahoru i dolů. | https://www.bosu.com/about-us
Už jen stát na BOSU zrychlí tep i dech. Ve studii s 88 lidmi ho vnímali jako nejméně stabilní ze všech povrchů, na kterých stáli. | https://doi.org/10.1080/02701367.2021.1953691$t$;
--> statement-breakpoint
-- Individuální trénink: popis
UPDATE "class_types" SET "description" = $t$Individuální trénink je hodina, kdy **se lektorka věnuje jen tobě**. Řekneš, čeho chceš dosáhnout – zpevnit se, zesílit, posílit záda nebo se vrátit po pauze – a lektorka ti sestaví **plán přímo na míru**. Hlídá techniku, přidá, když máš na víc, a ubere, když je potřeba. Rychlejší pokrok a **jistota, že cvičíš správně**.$t$
WHERE (("slug" ILIKE 'individual%' OR "name" ILIKE 'Individuální%')) AND "description" = $t$Individuální trénink je hodina, kdy se lektorka věnuje jen tobě. Řekneš, čeho chceš dosáhnout – zpevnit se, zesílit, posílit záda nebo se vrátit po pauze – a lektorka ti sestaví plán přímo na míru. Hlídá techniku, přidá, když máš na víc, a ubere, když je potřeba. Rychlejší pokrok a jistota, že cvičíš správně.$t$;
--> statement-breakpoint
-- Individuální trénink: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$**Plán ušitý na míru** tvému cíli i tělu
**Správná technika** pod dohledem – každé opakování se počítá
S lektorkou si **troufneš na víc**
**Bezpečný start** i návrat po pauze
Podpora a motivace jen pro tebe, **termín podle tebe**$t$
WHERE (("slug" ILIKE 'individual%' OR "name" ILIKE 'Individuální%')) AND "benefits" = $t$Plán ušitý na míru tvému cíli i tělu
Správná technika pod dohledem – každé opakování se počítá
S lektorkou si troufneš na víc
Bezpečný start i návrat po pauze
Podpora a motivace jen pro tebe, termín podle tebe$t$;
--> statement-breakpoint
-- Individuální trénink: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$Ženy, které posilovaly s trenérem, **si troufly na větší zátěž** (asi 51 % svého maxima, bez trenéra jen 42 %) a byly silnější. | https://doi.org/10.1519/jsc.0b013e31815f29cc
Ve dvanáctitýdenní studii cvičily dvě skupiny podle stejného plánu. Ta, na kterou dohlížel trenér, **přidávala zátěž rychleji a skončila silnější**. | https://doi.org/10.1097/00005768-200006000-00023$t$
WHERE (("slug" ILIKE 'individual%' OR "name" ILIKE 'Individuální%')) AND "fun_facts" = $t$Ženy, které posilovaly s trenérem, si troufly na větší zátěž (asi 51 % svého maxima, bez trenéra jen 42 %) a byly silnější. | https://doi.org/10.1519/jsc.0b013e31815f29cc
Ve dvanáctitýdenní studii cvičily dvě skupiny podle stejného plánu. Ta, na kterou dohlížel trenér, přidávala zátěž rychleji a skončila silnější. | https://doi.org/10.1097/00005768-200006000-00023$t$;
--> statement-breakpoint
-- Barre: popis
UPDATE "class_types" SET "description" = $t$**Barre není balet.** Je to chytré posilování inspirované baletní technikou, pilates a zdravotním cvičením s prvky DNS, metody českého profesora Pavla Koláře. Cvičíš u tyče se zátěžovými míčky, gumičkou a jógovými bločky. Pohyby jsou drobné a přesné, opakování hodně – a rozpálí i **svaly, o kterých jsi ani nevěděla, že je máš**. Narovnáš se a odcházíš, jako bys povyrostla. **Tutu ani baletní průprava potřeba nejsou**.$t$
WHERE (("slug" = 'barre' OR lower("name") = 'barre')) AND "description" = $t$Barre není balet. Je to chytré posilování inspirované baletní technikou, pilates a zdravotním cvičením s prvky DNS, metody českého profesora Pavla Koláře. Cvičíš u tyče se zátěžovými míčky, gumičkou a jógovými bločky. Pohyby jsou drobné a přesné, opakování hodně – a rozpálí i svaly, o kterých jsi ani nevěděla, že je máš. Narovnáš se a odcházíš, jako bys povyrostla. Tutu ani baletní průprava potřeba nejsou.$t$;
--> statement-breakpoint
-- Barre: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$**Pevný zadek**, stehna i bříško
**Rovná záda** a ladnější držení těla – všimne si i okolí
Hluboké svaly břicha, které **drží jako korzet**
**Šetrné ke kloubům**, a přesto to pořádně zahřeje
**Zvládne každá** – bez ohledu na věk a kondici$t$
WHERE (("slug" = 'barre' OR lower("name") = 'barre')) AND "benefits" = $t$Pevný zadek, stehna i bříško
Rovná záda a ladnější držení těla – všimne si i okolí
Hluboké svaly břicha, které drží jako korzet
Šetrné ke kloubům, a přesto to pořádně zahřeje
Zvládne každá – bez ohledu na věk a kondici$t$;
--> statement-breakpoint
-- Barre: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$Barre vymyslela **v roce 1959 tanečnice Lotte Berk**. Po výhřezu ploténky si s ortopedem sestavila cviky u baletní tyče. Začínala v londýnském sklepě a jen se ženami. | https://healthclubmanagement.co.uk/health-club-management-features/Esther-Fairfax/36992
Lotte Berk měla smysl pro humor: podsazení pánve říkala **„poloha milování“**. Chodily k ní i hvězdy – Barbra Streisand ale přišla jen jednou a celou lekci cvičila v klobouku. | https://www.lotte-berk.com/lotteberk.php
Ženám z kanceláří (30–45 let) stačilo osm týdnů barre třikrát týdně a měly **výrazně silnější nohy i střed těla**. | https://he02.tci-thaijo.org/index.php/spsc_journal/article/view/266324$t$
WHERE (("slug" = 'barre' OR lower("name") = 'barre')) AND "fun_facts" = $t$Barre vymyslela v roce 1959 tanečnice Lotte Berk. Po výhřezu ploténky si s ortopedem sestavila cviky u baletní tyče. Začínala v londýnském sklepě a jen se ženami. | https://healthclubmanagement.co.uk/health-club-management-features/Esther-Fairfax/36992
Lotte Berk měla smysl pro humor: podsazení pánve říkala „poloha milování“. Chodily k ní i hvězdy – Barbra Streisand ale přišla jen jednou a celou lekci cvičila v klobouku. | https://www.lotte-berk.com/lotteberk.php
Ženám z kanceláří (30–45 let) stačilo osm týdnů barre třikrát týdně a měly výrazně silnější nohy i střed těla. | https://he02.tci-thaijo.org/index.php/spsc_journal/article/view/266324$t$;
--> statement-breakpoint
-- DeepWork: popis
UPDATE "class_types" SET "description" = $t$DeepWork je funkční trénink postavený na **principu jin a jang** – napětí a uvolnění, síla a klid. Lekce plyne v několika fázích: nejdřív se rozehřeješ, pak přijde náročný vrchol pro celé tělo a nakonec se zklidníš a vydechneš. **Cvičí se jen s vahou vlastního těla** a tempo si řídíš sama. Odcházíš **příjemně unavená a s čistou hlavou**.$t$
WHERE (("slug" ILIKE 'deep%work%' OR "name" ILIKE 'Deep%work%')) AND "description" = $t$DeepWork je funkční trénink postavený na principu jin a jang – napětí a uvolnění, síla a klid. Lekce plyne v několika fázích: nejdřív se rozehřeješ, pak přijde náročný vrchol pro celé tělo a nakonec se zklidníš a vydechneš. Cvičí se jen s vahou vlastního těla a tempo si řídíš sama. Odcházíš příjemně unavená a s čistou hlavou.$t$;
--> statement-breakpoint
-- DeepWork: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$**Silný střed těla** a lepší kondice – bez jediné pomůcky
Lepší **koordinace a rovnováha**
**Napětí střídá uvolnění** – tělo i hlava se naučí vypnout
Cvičení, které zvládneš **v každém věku**
Na konci relaxace, ze které odcházíš **jako znovuzrozená**$t$
WHERE (("slug" ILIKE 'deep%work%' OR "name" ILIKE 'Deep%work%')) AND "benefits" = $t$Silný střed těla a lepší kondice – bez jediné pomůcky
Lepší koordinace a rovnováha
Napětí střídá uvolnění – tělo i hlava se naučí vypnout
Cvičení, které zvládneš v každém věku
Na konci relaxace, ze které odcházíš jako znovuzrozená$t$;
--> statement-breakpoint
-- DeepWork: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$Autor DeepWorku Robert Steinbacher zkoušel cviky nejdřív **na své babičce**: když to zvládla ona, zvládnou to prý i ostatní babičky a dědové. | https://international.bodyart-training.com/about-us/history-of-concepts
Jeho cviky byly na svou dobu tak neobvyklé, že ho kdysi **vykázali z fitness kongresu** v Lausanne. | https://international.bodyart-training.com/about-us/history-of-concepts
Lekce má **pět fází podle pěti živlů** – země, dřeva, ohně, kovu a vody. | https://sport.unibe.ch/sports_program/a_z_of_sports/deepwork/index_eng.html$t$
WHERE (("slug" ILIKE 'deep%work%' OR "name" ILIKE 'Deep%work%')) AND "fun_facts" = $t$Autor DeepWorku Robert Steinbacher zkoušel cviky nejdřív na své babičce: když to zvládla ona, zvládnou to prý i ostatní babičky a dědové. | https://international.bodyart-training.com/about-us/history-of-concepts
Jeho cviky byly na svou dobu tak neobvyklé, že ho kdysi vykázali z fitness kongresu v Lausanne. | https://international.bodyart-training.com/about-us/history-of-concepts
Lekce má pět fází podle pěti živlů – země, dřeva, ohně, kovu a vody. | https://sport.unibe.ch/sports_program/a_z_of_sports/deepwork/index_eng.html$t$;
--> statement-breakpoint
-- Fitness brunch: popis
UPDATE "class_types" SET "description" = $t$Fitness brunch je **sobotní dopoledne jen pro tebe**. Nejdřív Barre u tyče – zpevníš celé tělo a narovnáš se – a pak spolu usedneme ke **zdravé snídani přímo ve studiu**: čerstvé dobroty, matcha a výběrová káva. Pohyb, jídlo a holky, se kterými se dobře povídá. Přijď sama, nebo vezmi kamarádku.$t$
WHERE ("slug" = 'fitness-brunch') AND "description" = $t$Fitness brunch je sobotní dopoledne jen pro tebe. Nejdřív Barre u tyče – zpevníš celé tělo a narovnáš se – a pak spolu usedneme ke zdravé snídani přímo ve studiu: čerstvé dobroty, matcha a výběrová káva. Pohyb, jídlo a holky, se kterými se dobře povídá. Přijď sama, nebo vezmi kamarádku.$t$;
--> statement-breakpoint
-- Fitness brunch: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$**Pohyb a zdravá snídaně** v jednom dopoledni
Ranní pohyb, po kterém ti snídaně **chutná dvakrát tolik**
**Nové kamarádky** a dobrá nálada
Čas pro sebe – **bez spěchu a bez nádobí**
Víkend, který začne **s energií a úsměvem**$t$
WHERE ("slug" = 'fitness-brunch') AND "benefits" = $t$Pohyb a zdravá snídaně v jednom dopoledni
Ranní pohyb, po kterém ti snídaně chutná dvakrát tolik
Nové kamarádky a dobrá nálada
Čas pro sebe – bez spěchu a bez nádobí
Víkend, který začne s energií a úsměvem$t$;
--> statement-breakpoint
-- Fitness brunch: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$Kdo častěji jí s ostatními, je podle průzkumu mezi 2 000 Brity **šťastnější, spokojenější se životem** a má víc přátel, o které se může opřít. | https://doi.org/10.1007/s40750-017-0061-4
Studenti medicíny, kteří cvičili ve skupině, měli **méně stresu a lepší kvalitu života** – ti, kdo cvičili sami, si tolik nepolepšili. | https://doi.org/10.7556/jaoa.2017.140$t$
WHERE ("slug" = 'fitness-brunch') AND "fun_facts" = $t$Kdo častěji jí s ostatními, je podle průzkumu mezi 2 000 Brity šťastnější, spokojenější se životem a má víc přátel, o které se může opřít. | https://doi.org/10.1007/s40750-017-0061-4
Studenti medicíny, kteří cvičili ve skupině, měli méně stresu a lepší kvalitu života – ti, kdo cvičili sami, si tolik nepolepšili. | https://doi.org/10.7556/jaoa.2017.140$t$;
--> statement-breakpoint
-- Kettlebell: popis
UPDATE "class_types" SET "description" = $t$Naše knedlíčky s ušima z tebe vyrobí **superhrdinku**. **Při jediném švihu** pracuje zadek, záda, břicho i ruce najednou. Krátké intervaly tě pořádně zahřejí a lektorka ohlídá techniku, aby tvoje záda byla v bezpečí. Sem tam švih, sem tam dřep… a **nákup pak poneseš malíčkem**.$t$
WHERE ("slug" = 'kettlebell') AND "description" = $t$Naše knedlíčky s ušima z tebe vyrobí superhrdinku. Při jediném švihu pracuje zadek, záda, břicho i ruce najednou. Krátké intervaly tě pořádně zahřejí a lektorka ohlídá techniku, aby tvoje záda byla v bezpečí. Sem tam švih, sem tam dřep… a nákup pak poneseš malíčkem.$t$;
--> statement-breakpoint
-- Kettlebell: Co ti lekce dá
UPDATE "class_types" SET "benefits" = $t$**Celé tělo** v jednom pohybu
**Síla a kondice** v jednom tréninku
Silnější záda – a **méně bolesti za krkem i v kříži**
**Pořádná dávka endorfinů** a pocit, že zvládneš cokoli
Trénink, na který ti stačí **jedna koule s uchem**$t$
WHERE ("slug" = 'kettlebell') AND "benefits" = $t$Celé tělo v jednom pohybu
Síla a kondice v jednom tréninku
Silnější záda – a méně bolesti za krkem i v kříži
Pořádná dávka endorfinů a pocit, že zvládneš cokoli
Trénink, na který ti stačí jedna koule s uchem$t$;
--> statement-breakpoint
-- Kettlebell: Víš, že…?
UPDATE "class_types" SET "fun_facts" = $t$V Rusku se kettlebellu říká **girja**. Původně to bylo závaží na tržištích, a kdo s ním cvičil, byl „girevik“. Klasických 16 kg odpovídá staré ruské váze – jednomu pudu. | https://us.humankinetics.com/blogs/excerpt/history-of-kettlebell-and-kettlebell-sport
Na Západ je přivezl Pavel Tsatsouline. Jeho první článek o nich z roku 1998 se jmenoval **„Vodka, okurkový lák, kettlebelly a další ruské kratochvíle“**. | https://www.strongfirst.com/about/history/
Ve studii se 40 lidmi z profesí, kde záda bolí často (85 % byly ženy), stačilo osm týdnů kettlebellů třikrát týdně. Bolest za krkem a v ramenou **klesla o 2 body** a v kříži o 1,4 bodu z deseti. | https://doi.org/10.5271/sjweh.3136$t$
WHERE ("slug" = 'kettlebell') AND "fun_facts" = $t$V Rusku se kettlebellu říká girja. Původně to bylo závaží na tržištích, a kdo s ním cvičil, byl „girevik“. Klasických 16 kg odpovídá staré ruské váze – jednomu pudu. | https://us.humankinetics.com/blogs/excerpt/history-of-kettlebell-and-kettlebell-sport
Na Západ je přivezl Pavel Tsatsouline. Jeho první článek o nich z roku 1998 se jmenoval „Vodka, okurkový lák, kettlebelly a další ruské kratochvíle“. | https://www.strongfirst.com/about/history/
Ve studii se 40 lidmi z profesí, kde záda bolí často (85 % byly ženy), stačilo osm týdnů kettlebellů třikrát týdně. Bolest za krkem a v ramenou klesla o 2 body a v kříži o 1,4 bodu z deseti. | https://doi.org/10.5271/sjweh.3136$t$;
