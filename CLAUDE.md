# Růžový slon – paměť pro Claude

Odpovídej Tereze česky. Pravidla značky a texty: `brand-radce/CLAUDE.md`. Kontrola grafiky: skill `kontrola-grafiky`.

## Ochrana dat – platí vždy (zavedeno 6. 12. 2026)

Podrobnosti, matice agentů a postup při úniku: `ochrana-dat/README.md`.
- **Červená data nikdy do Claude:** e-maily, telefony, adresy a objednávky zákazníků, smlouvy, marže, nákupní ceny, hesla, tokeny, rodná čísla, karty. Oranžová (výsledky kampaní, tržby) jen agregovaně a bez jmen. Zelená (visualbook, texty kampaní, veřejný web) smí všude.
- **Tokeny jako `<EMAIL_1>`, `<OSOBA_2>`, `[UTAJENO:…]` jsou záměr** (hooky v `.claude/hooks/ochrana.py`). Nesnaž se je „opravit“ ani odhadnout původní hodnotu. Do konceptů e-mailů a na Disk je piš tak, jak jsou, hook je při volání nástroje vrátí na skutečné hodnoty.
- Jména osob se zachytí i bez seznamu: dvojice „Křestní Příjmení“ (veřejný seznam křestních jmen) a otisky příjmení z proměnné `OCHRANA_JMENA_HASHE`. Otisky vyrábí stránka `ochrana-dat/hash-jmen.html`, jména se nikdy nepíšou do chatu. Samotné křestní jméno, příjmení bez křestního jména mimo otisky a jména na obrázcích zůstávají nezachycená.
- Nečti `ochrana-dat/.mapa/` ani `ochrana-dat/pravidla.local.json` a nikam je nevypisuj.
- Jména, e-maily ani čísla zákazníků nezapisuj do souborů v repozitáři, do commitů, PR ani do Basecampu. Exporty se zákazníky patří do `data-private/` (mimo git).
- **Nic se neodesílá (Tereza, 11. 12. 2026).** Žádnou zprávu (e-mail, odpověď, přeposlání, pozvánka, komentář, příspěvek v Basecampu) neodesílej ani po jejím „pošli“. Vždy vytvoř **koncept** a řekni, kde ho najde: e-mail jako koncept v Gmailu (`create_draft`), Basecamp jako text k vložení. Odešle ho Tereza sama v mailu nebo v Basecampu. Hook `ochrana.py` odesílací nástroje Gmailu a odpovědi na pozvánky blokuje, v `.claude/settings.json` jsou v `deny`. Do Basecampu se nepíše přes API (komentáře, zprávy, úkoly), jen se připraví text. Sdílení a mazání (Disk) dál potvrzuje Tereza.
- Když hook blokuje zbytečně nebo něco nechytá, neobcházej to. Řekni to Tereze, doplní se pravidlo a test.
- **Riziko oznamuj vždy a hned, na začátku odpovědi, česky a stručně.** Riziko je: zpráva „RIZIKO – ochrana dat“, zablokovaná akce, tajný údaj (heslo, klíč, karta, rodné číslo), selhání hooku (ochrana tehdy neproběhla), oslabená ochrana při startu (režim není „blokuj“, chybí `pravidla.local.json`). Napiš, co se stalo, co se nestalo a co má Tereza udělat. Nikdy to nezamlčuj ani nezlehčuj a po chybě hooku nepokračuj s citlivými daty. Běžné maskování osobního údaje stačí zmínit jednou větou.
- Exporty z e-shopu nejdřív očisti: `python3 ochrana-dat/exporty.py data-private/<soubor>.csv`, pracuj jen s výsledkem v `data-cisty/`.
- **Finanční čísla (tržby, náklady, marže, profity) jen jako poměry z brány** (Tereza, 11. 12. 2026: „musí to být absolutně zabezpečeno pro Claude i Claude Code“). Analýzy, reporty a dashboardy dělat nad tabulkou brány (plnění v %, meziročí, PNO, podíly), ne nad surovými tabulkami. Surové tabulky číst jen kvůli vzorcům; čísla v nich jsou tokeny `<CISLO_n>`, `<CASTKA_n>`, `<PROCENTO_n>`, neodhadovat je a nepočítat s nimi. Marže v procentech nikdy. Podrobnosti: `ochrana-dat/README.md`, kapitola 8.
- Když chceš zjistit, jestli se něco dělo: `python3 ochrana-dat/prehled.py`.
- Soukromí (nastaveno v `.claude/settings.json`): telemetrie, hlášení chyb, `/feedback`, `/share` a průzkumy jsou vypnuté. Transkripty nikam neposílej a neuváděj je v PR ani v Basecampu.

## Marketingový tým (agenti)

21 seniorních specialistů je v `.claude/agents/`, společná pravidla v `marketing-tym/ZAKLAD.md`, přehled a použití v `marketing-tym/README.md`. Úkol přes víc oborů dávej `head-marketingu`. Agenti jen čtou a navrhují, nic neodesílají a nemají Gmail ani zápis.

## Maskot slon (visualbook, aktualizováno 30. 11. 2026)

Zdroj: https://ruzovyslon.visualbook.pro/graficke-prvky a /strategie-znacky. Platí přednostně před starším textem v `brand-radce/`.
- Oficiální označení je jen „slon“. Slovo „džin“ je zakázané ve všech materiálech (i v popiscích a názvech souborů pro tým).
- Používáme jen oficiální SVG z visualbooku: „Slon v základní variantě“ (`spravna_var.svg`) a „Slon s pomůckou“ (`spravna_var_2.svg`), obě s lampou. Pózu, chobot ani tělo neupravujeme a nic mu nepřidáváme (dárek na chobot, kuličky na pás apod.). Rekvizity (dárek, pomůcka) jen jako samostatné prvky vedle něj.
- **Kouř jen tam, kde je lampa.** Bez lampy kouř nezobrazujeme. Kouř nikdy za hlavu ani uši.
- Max. jeden slon na výstup. Nikdy není hlavním hrdinou, doplňuje sdělení (dárky, plnění přání). Lampa patří ke sdělením o plnění přání.
- Brand kódy jsou nově 13 (mj. 3 Maskot: Slon, 7 Metoda: Testování, 8 Důkaz: Recenze).

## Vždy podle visualbooku a předlohy ve Figmě (Tereza, 5. 12. 2026)

- Každý výstup (bannery, CTA, pusinky, písmo, barvy) se dělá podle visualbooku a jeho předlohy ve Figmě, ne podle starších vlastních verzí.
- PPC šablona: visualbook → „Šablona pro tvorbu online materiálů“ → Figma „Růžový slon – PPC bannery“ (soubor UGE0CqhJGxVgmJ7eKLMyHZ). Web: Figma „Růžový Slon – Web“ (Qxa4atOxLOaraQ1cmPoY7B).
- **Velikost a polohu pusinky, produktů a pozadí brát vždy ze šablon bannerů v této Figmě, ne odhadem** (Tereza, 6. 12. 2026: „zapamatuj si, že to máš dělat podle šablon“). Před každým bannerem se podívat na stránky šablon (2026_08 Volný prostor pro návrh, Fotka produktu, Tmavá varianta, 2026_06 Vánoce) a převzít z nich rozměry:
  - Pusinka se slevou („Label“): HP 1350 × 480 šířka 346 (v šabloně x 488, y 63), mobil 599 × 767 šířka 255 vpravo (x 321, y 346), Firmy.cz 900 × 600 šířka 323. Polohu doladit k produktu podle pravidla „lehounce za, nebo s jasnou mezerou“.
  - Produkty jsou velké a vyplňují pravou část (na HP až ~580 px vysoko, smí přetéct spodní a pravý okraj).
  - Rozmazaná pusinka v pozadí („Kiss“): HP 914 × 620 na x 581, y −57; mobil 914 × 620 na x −171, y 295; Firmy.cz 781 × 530 na x 59, y 35. Rozmazání ~30 px.
  - Pozadí a barva pusinky jen podle „🎨 Colors › Doporučené kombinace“. HP šablona: Purpurová 20 (#E5D6E7) a bílá pusinka na 80 %. Tmavá varianta: #240A49 a pusinka Purpurová (#7E3386) na 60 %, nadpis Purpurová 10 (#F2EBF3), ostatní text bílý, CTA #DC004E. Gradienty mají barvu 20 vlevo dole a bílou vpravo nahoře. Tereza 6. 12. 2026 zvolila pro „Přání po Vánocích“ světlý Gradient Fuchsiová (#F0D6E9 → bílá, bílá pusinka) a má ho radši než ploché pozadí. Bílé prvky ilustrace (lem ponožky) v něm splývají, proto jim dát jemný obrys Purpurová 40 (#CBADCF).
- **Texty vždy podle visualbooku a nikdy jinak** (Tereza, 6. 12. 2026). Tón podle „Strategie značky“ (otevřeně, s respektem, bez studu, konkrétní přínos, nic infantilního ani vulgárního). Styl podle Figma šablon: krátký nadtitulek, nadpis jako jasné sdělení, podnadpis s konkrétním přínosem v tykání, CTA „CHCI …“.
- Visualbook je za heslem. Heslo je jen v lokálním souboru `.vbpw` ve scratchpadu této konverzace, nikdy ho nedávat do repozitáře, commitů ani jinam.

## Odborné podklady ze složky OSOBNÍ na Disku (Tereza, 6. 12. 2026)

Tereza chce, abych je při práci průběžně používala (zdůvodnění kampaní, briefy, plánování médií). Složka OSOBNÍ na jejím Disku: lekce „marketing prednaska v22.pdf“ (Karel Novotný), workshop „Za_opomenou_medialni_agentury.pdf“ (WPP Media), „marketing strategicky zapis standalone.html“ (strategický zápis z přednášky Michala Pastiera; přes konektor nejde stáhnout, Tereza ho vložila do konverzace). Výtahy jsou v `brand-radce/znalosti/`. Visualbook má vždy přednost, tohle je obecný rámec.
- Nejčastěji použitelné: pravidlo 95 / 5 a mentální dostupnost, přání místo potřeby, dát zákazníkovi omluvu pro nákup, výrazné kódy značky a konzistence místo unikátnosti, substituty (o Valentýnu a Vánocích soutěžíme s kyticí, bonboniérou, ponožkami), první dvě sekundy rozhodují, maskot jako naháněč, filtr „Komu, tím, prospějete, co?!“.
- Z Pastiera (`pastier-strategicky-zapis.md`): lovit strachy, ne vlastnosti, a odblokovat je pozitivním opakem (strach do textu nepsat); značka a sdělení v první sekundě, nejvýš čtyři kódy; konzistence kódů; kupóny a slevy v nepřetržitém sledu snižují ochotu platit plnou cenu, lepší je dárek k nákupu; předkládat jedno doporučení, ne tři varianty; nikdy si nedělat legraci ze zákazníků.
- Z workshopu WPP (`media-agentura.md`): kanály porovnávat na stejné jednotce (vCPM, CPCV = CPM / 1000 / (viditelnost × dokoukanost)), ne na holém CPM; na mobilu má story výrazně nižší viditelnost než feed; atribuci Googlu a Mety nebrat jako jediný důkaz; termíny bookingu (OOH 3–4 měsíce předem, TV 1,5 měsíce, online 1 měsíc); brief = obchodní problém, cíl, cílová skupina, načasování, rozpočet; nezapomínat na lidi 45–64 let. Erotiku a pravidla platforem pro citlivé kategorie prezentace neřeší.

## Pusinka se slevou na bannerech (Tereza, 5. 12. 2026)

- Vzhled podle PPC šablony ve visualbooku a Figmě: nahoře malé „SLEVA“, pod ním velké číslo a menší „%“, plochá, bez stínu.
- **Poloha vůči slonovi (nebo jinému hlavnímu prvku): buď lehounce za ním, nebo s jasnou mezerou od něj. Nikdy natěsno k němu.** „Lehounce za“ znamená, že slon zakryje jen malý okraj pusinky, text nikdy.
- Nesmí být moc schovaná. Hluboké zasunutí pod ucho nebo přetékání přes okraj banneru bylo moc. Klidně ji zvětšit a dát doprostřed volného místa.

## Fotky do galerie produktu na ruzovyslon.cz

**Mobile first: 85 % návštěv je z telefonu (Tereza, 30. 11. 2026).** Hlavní sada fotek je proto mobilní.

### Mobil (hlavní formát)
- Mobilní web má novou galerii (v7, `/assets/frontend/images/product-gallery-fe/<popup|main|mobile>/<id>/<id>M-NNN-<hash>.webp`). U AkuWand jsou v ní fotky série „M“ (`10328M-000` až `-016`), AI fotka má v názvu `-AI-`.
- **Formát: na výšku 2 : 3, 1066 × 1600 px** (varianty popup 919 × 1380, main 550w, mobile 400w). Platí pro všechny typy: produkt bez pozadí (průhledné, produkt na ~95 % výšky, na střed), infografiky, lifestyle.
- Okna na telefonu (šířka 390 px): detail produktu 358 × 330 (výška vždy 330, fotka 2 : 3 má 220 × 330), galerie na celou obrazovku 390 × 458 (fotka 2 : 3 má 305 × 458).
- Písmo v infografice v podkladu 1066 px aspoň ~75 px (v detailu na mobilu ~15 px).

### Počítač (stará galerie, 15 % návštěv)
Změřeno přímo na webu 30. 11. 2026 (stránka AkuWand Next Gen). Web fotky neořezává, jen je zmenší, aby se vešly do okna.

| Zobrazení | Okno na webu (CSS px) | Varianta na CDN | Max. rozměr souboru |
|---|---|---|---|
| Počítač – hlavní fotka v detailu | 650 × 560 (při šířce 1366 px: 727 × 560), fotka ale nejvýš 650 × 464 | `detail` | 1400 × 1000 |
| Počítač – zvětšená galerie (lupa) | 950 × 690 (menší notebook 950 × 470) | `detail-popup` | **1900 × 1380** |

Varianty: `https://cdn.ruzovyslon.cz/content/images/product/<varianta>/<id>.png|jpg`. V galerii se soubor zobrazuje na polovinu (ostré na retině). V detailu srcset hlásí `1400w` při `sizes 650px`, proto je fotka zmenšená na 46 % a nikdy nevyplní celou výšku 560.

Jak dělat fotky pro počítač (doplňková sada vedle mobilní):
- **Produkt bez pozadí**: průhledné PNG oříznuté těsně kolem produktu (okraj pár px), výška 1380 px. Tak to má e-shop i u jiných produktů (AkuWand 280 × 1380). Produkt je pak v obou oknech největší.
- **Infografiky a lifestyle**: **1900 × 1380** (≈ 1,38 : 1). Vyplní obě okna na počítači. Na e-shopu jsou i lifestyle fotky 1900 × 1267 (3 : 2) a 920 × 1380 (2 : 3).
- **Čtverec nedělat**: na počítači je o čtvrtinu užší (detail 464 × 464, galerie 690 × 690).
- Nahrávat v plném rozměru, CDN nezvětšuje. Menší soubor je v galerii měkký.

### Obojí
- AI fotky: vodoznak „AI“ v pusince jen tam, kde je člověk, a **vždy v pravém dolním rohu** ve všech formátech, i v IG story (Tereza, 2. 12. 2026). Bez člověka bez vodoznaku, jen „AI“ v názvu souboru.

## Bannery na HP ruzovyslon.cz – zamčená mřížka (počítač 1350 × 480)

**Text i tlačítko jsou na všech bannerech na stejném místě**, aby v posuvníku nic neskákalo (Tereza, 1. 12. 2026). **Zdroj pravdy je Figma od agentury** (Tereza, 11. 12. 2026: „figma je zdroj pravdy“): soubor „Růžový slon – PPC bannery“, strana „2026_08 Volný prostor pro návrh“, komponenty Headline_CZ (velikost M) a Button_CZ (velikost L), přečteno 11. 12. 2026. Starší hodnoty změřené z adventního banneru (nadtitulek 25 px, nadpis 62 px, podnadpis 24 px) tím přestávají platit. Blok textu začíná v x 48, y 48, šířka 476:

| Prvek | Písmo | Poloha (rámeček řádku, od horního okraje banneru) |
|---|---|---|
| Nadtitulek | Roboto 600, verzálky, 26 px, prostrkání 5,2 px (0,2 em), řádkování 1,1 (28,6 px), barva #240A49 | y 48–76,6 |
| Nadpis (2 řádky) | Inter Tight 800, 64 px, řádkování 1,1 (70,4 px), barva #DC004E | začíná y 88,6 (12 px pod nadtitulkem), 2 řádky do y 229,4 |
| Podnadpis | Roboto 400, 20 px, řádkování 1,3 (26 px), barva #240A49, zvýrazněná část Roboto 700 | začíná 24 px pod nadpisem (y 253,4), 2 řádky do y 305,4 |
| Tlačítko (CTA) | Inter Tight 800, verzálky, 24 px, řádkování 28 px, vnitřní okraj 28 × 14 px, výška 56, tvar pilulky (Figma Button L) | x 48, y 376–432 → 48 px od levého i spodního okraje |

**Mobil (599 × 767), text zarovnaný na střed (x 299,5), podle Figmy:** stejná písma a velikosti jako na HP (velikost M). Blok textu začíná y 48, sloupec textu je široký 415 a leží na středu (x 92–507).

| Prvek | Písmo | Poloha (rámeček řádku, od horního okraje banneru) |
|---|---|---|
| Nadtitulek | Roboto 600, verzálky, 26 px, prostrkání 5,2 px, řádkování 1,1 (28,6 px) | y 48–76,6 |
| Nadpis | Inter Tight 800, 64 px, řádkování 1,1 (70,4 px) | začíná y 88,6, každý řádek 70,4 px (3 řádky do y 299,8) |
| Podnadpis | Roboto 400, 20 px, řádkování 1,3 (26 px) | začíná 24 px pod posledním řádkem nadpisu |
| Tlačítko (CTA) | Inter Tight 800, verzálky, 24 px, vnitřní okraj 28 × 14 px, výška 56 (Figma Button L) | **na střed (x 299,5)**, y 663–719, nad tečkami posuvníku (ty jsou na y ~730–756). Tereza 5. 12. 2026: na mobilu vždy na středu, ne vpravo jako ve Figmě (ve Figmě je x 346). Tohle zůstává výjimkou z „Figma je zdroj pravdy“. |

- Ilustrace a produkty končí nejpozději ~14 px nad tlačítkem (dno scény y ≤ 636).
- Dlouhý nadpis se láme na víc řádků, nezmenšuje se (Vánoce 2026 mají na mobilu 3 řádky). Zmenšit se smí jen jazyk, kterému nestačí ani to (BG).
- Banner bez nadtitulku nebo podnadpisu nechá místo prázdné, ostatní se neposouvá. Delší jazyk se zmenší (do max. šířky), horní hrana nadpisu zůstává.
- Kontrola: změřit horní hranu a řádkování textu ve výsledném PNG a porovnat s Figma šablonou (odchylka max. 1–2 px).
- CTA podle Figma PPC šablony (Button_CZ, Tereza 5. 12. 2026): ploché, bez stínu, tvar pilulky, bílý text. **Na světlém pozadí tmavé #240A49, na tmavém pozadí růžové #DC004E.** Delší jazyk se zmenší jen písmem (max. šířka), výška a poloha zůstávají.
- HP 390 × 200 (Figma, velikost 2XS): blok textu x 16, y 16, sloupec nadpisu široký 240; nadtitulek Roboto 600, 12 px, prostrkání 2,4 px, nadpis Inter Tight 800, 30 px, řádkování 1,1, mezera mezi nimi 8 px, podnadpis se nepoužívá. CTA Inter Tight 800, 14 px, výška 36, vnitřní okraj 26 px, x 16, y 148. Ilustrace začíná s jasnou mezerou za tlačítkem (i v nejdelším jazyce), nikdy natěsno.

## Firmy.cz a Google Firmy – ke každé kampani VŽDY (Tereza, 2. 12. 2026)

Ke každé kampani (bannery na HP) rovnou udělat i tyhle dva formáty, bez ptaní. Na Disk do složek „Firmy.cz“ a „Google Firmy“ v kořeni kampaně.
- **Firmy.cz: 900 × 600 px, jen CZ.** Bez textu a bez loga, jen scéna/produkt a pusinka se slevou nebo cenou. Název `<kampan>-firmy-cz-900x600.png`. Vzor: `povanoce_CZ_900x600` (2025), Vánoce a advent 2026.
- **Google Firmy (titulní fotka profilu): 1080 × 608 px, úplně bez textu**, jedna verze pro CZ i SK (`google_cover_ruzovyslon_<kampan>.png`). Jen scéna nebo produkt na střed. Žádný nadpis, sleva, cena, pusinka se slevou, datum, www ani logo. Důvod jsou pravidla Google (ověřeno 2. 12. 2026): profil firmy nesmí obsahovat časově omezené akce, ceny ani výzvy k akci, jinak fotku neschválí. Fotka má „represent reality“, nejbezpečnější je skutečná fotka prodejny nebo produktů. Akce s datem patří do příspěvku „Nabídka“, ten ale u erotického zboží nemusí projít („do not include content about the products“).

## Kondomshop (kondomshop.cz, kondomshop.sk)

- AI obrázky s člověkem: jen jemný nápis „AI“ v rohu, **bez pusinky** (pusinka patří Růžovému slonovi). Skutečné fotky z fotobanky štítek „AI“ nemají.
- Bannery na úvodní stránku: desktop 1350 × 480, mobil 599 × 767, CZ a SK (na SK hranice v eurech).
- Vizuál: tmavě fialové až modré pozadí (#1F0F36 → #0B1240), magenta #E000B5 / #AE0289 (tlačítko), modrá #4182E3, žlutá #FFCD35. Nadpisy Montserrat 800, text Roboto. Maskot je 3D kondom v brýlích.

## Heureka – boční bannery (branding 330 × 1000)

- Hlavní sdělení (logo, nadpis, sleva, produkty, tlačítko) jen v bezpečné zóně 160 × 800 nahoře u vnitřní hrany, tj. u obsahu stránky: levý banner (1) x 170–330, pravý banner (2) x 0–160. Zbytek je jen pozadí a dekorace, která se smí oříznout (Tereza, 2. 12. 2026: na obrazovce 1910 px je vidět jen ~177 px u obsahu, širší obsah se usekl).
- Max. 150 kB na kus. Rozložení = layout 160 × 800 posunutý do vnitřního sloupce.
- Kontakt na Heurece: Jarda (Jaroslav Píbil, Senior Key Account Manager), stahuje si bannery a zadává je do Jiry.

## Bannery k soutěžím Heureky (ShopRoku) – Tereza, 5. 12. 2026

- Když banner Heureky předěláváme do našeho vizuálu, **vždy zůstává logo Heureky a jejich hvězda**: logo soutěže (ShopRoku 2026), „Pořadatel: heureka! group“ (SK „Usporiadateľ:“, logo pod sebou: modré „heureka!“, oranžové „group“) a velká hvězda z jejich key visualu jemně v pozadí (tvar z loga ShopRoku, neupravovat).
- Naše je jen zbytek: texty, CTA, barvy, mřížka HP. Hvězda nesmí ležet pod textem (v textové zóně ji zprůhlednit).
- **CTA podle sloního manuálu a na stejném místě jako na ostatních HP bannerech** (Tereza 6. 12. 2026): naše Button_CZ z Figma PPC šablony, ne tlačítko Heureky. Na světlém pozadí tmavé #240A49 („CHCI HLASOVAT“, SK „CHCEM HLASOVAŤ“). Počítač x 48, y 376–432, mobil na střed (x 299,5), y 663–719.
- Rozložení: počítač text vlevo podle mřížky, vpravo sloupec na střed (x 1000) „logo ShopRoku → Pořadatel“ a pod ním stupně vítězů. Mobil: text nahoře podle mřížky, logo a Pořadatel na střed (logo od y 314), stupně dole končí y 636 nad tlačítkem.
- Podklady: oficiální balíček bannerů ShopRoku 2026 (pro média), vektorové logo „heureka! group“ z webu heureka.group.
- Trofej ShopRoku 2025 (Tereza 6. 12. 2026): je z čirého skla, text je pískovaný (matně bílý). Na ní „ShopRoku 2025 / VÍTĚZ / CENA HEUREKY“. Na bannery a sítě ji dáváme bez pozadí, jen s lehkým stínem.
- Hlasování běží přes Nový rok, proto v textech nepoužívat „loni“ ani „letos“ (v lednu by neplatily). Místo toho „v minulém ročníku“ a „i tentokrát“ (Tereza 6. 12. 2026). Platí obecně pro kampaně, které přesahují do dalšího roku.

## Basecamp

- Do Basecampu nikdy nedávat přílohy (zabírají místo), jen odkaz na složku nebo soubor na Disku (Tereza, 2. 12. 2026). Před vložením odkazu ověřit, že označení lidé mají ke složce přístup.

## Publikační plán a další appka (Tereza, 6. 12. 2026)

- Publikační plán (`publikacni-plan/`) je plán publikací (včetně kampaní) s náklady kampaní. Dashboard, report a výsledky kampaní z něj odešly do další appky („co nejjednodušší na obsluhu a na čtení přehledné“). **Avengers (jen seznam pro peníze) a Konkurence jsou od 8. 12. 2026 zase záložky v plánu, jak byly** (Tereza: „přidej mi do appky i záložku avengers, jak jsme měli, a pak záložku konkurence“). Testovací data Avengers a jejich nápověda mají v ochraně dat výjimku schválenou Terezou (přesné cesty v `ochrana-dat/pravidla.json`, seznam v `ochrana-dat/README.md`). Data neupravovat kvůli hooku, každou výjimku schvaluje Tereza.
- Marketingový plán (stránka i jeho vrstvy Marketingový plán a Konkurence v kalendáři) Tereza z plánu odebrala jako zbytečný. Tabulka „Marketingový plán – data“ zůstala.
- Co kde bylo, jak to vrátit a jaká data zůstala: `publikacni-plan/docs/dalsi-appka.md`.
- Plán se píše zase přímo v appce, jen publikace (Tereza, 6. 12. 2026: „chci zapisovat do appky“, „jen publikace“). Kampaně jsou publikace s kanálem ze skupiny Kampaně, významné dny s kanálem Významný den. Náklady jsou u publikace (`plan_costs`, vidí je jen seznam pro peníze v `plan_access/finance`). Google Tabulka „Publikační plán“ je archiv; do appky se jednou přenese v Nastavení → Přenést plán z tabulky (ID v `publikacni-plan/src/data/planSheet.ts`). Apps Script „Plán do appky“ se nepoužívá. `plan_akce` a `plan_finance` jsou ve stavu z 6. 12. 2026.
- **Co sledujeme** (Tereza, 6. 12. 2026: „u jednotlivých typů zadávejme metriky“, plán i skutečnost): u TV, rádia, billboardů a kina plán a skutečnost metrik, od koho podklady a „Podklady dorazily“. Metriky a podklady podle kanálu v Nastavení (`plan_settings/tracking`). Přehled „Čeká na podklady“ vedle kalendáře ukazuje skončené publikace bez skutečnosti (od 12/2026). Do pole „od koho“ firmu, ne jméno člověka.
