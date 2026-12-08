# Růžový slon – paměť pro Claude

Odpovídej Tereze česky. Pravidla značky a texty: `brand-radce/CLAUDE.md`. Kontrola grafiky: skill `kontrola-grafiky`.

## Ochrana dat – platí vždy (zavedeno 6. 12. 2026)

Podrobnosti, matice agentů a postup při úniku: `ochrana-dat/README.md`.
- **Červená data nikdy do Claude:** e-maily, telefony, adresy a objednávky zákazníků, smlouvy, marže, nákupní ceny, hesla, tokeny, rodná čísla, karty. Oranžová (výsledky kampaní, tržby) jen agregovaně a bez jmen. Zelená (visualbook, texty kampaní, veřejný web) smí všude.
- **Tokeny jako `<EMAIL_1>`, `<OSOBA_2>`, `[UTAJENO:…]` jsou záměr** (hooky v `.claude/hooks/ochrana.py`). Nesnaž se je „opravit“ ani odhadnout původní hodnotu. Do konceptů e-mailů a na Disk je piš tak, jak jsou, hook je při volání nástroje vrátí na skutečné hodnoty.
- Jména osob se zachytí i bez seznamu: dvojice „Křestní Příjmení“ (veřejný seznam křestních jmen) a otisky příjmení z proměnné `OCHRANA_JMENA_HASHE`. Otisky vyrábí stránka `ochrana-dat/hash-jmen.html`, jména se nikdy nepíšou do chatu. Samotné křestní jméno, příjmení bez křestního jména mimo otisky a jména na obrázcích zůstávají nezachycená.
- Nečti `ochrana-dat/.mapa/` ani `ochrana-dat/pravidla.local.json` a nikam je nevypisuj.
- Jména, e-maily ani čísla zákazníků nezapisuj do souborů v repozitáři, do commitů, PR ani do Basecampu. Exporty se zákazníky patří do `data-private/` (mimo git).
- Odeslání, přeposlání, sdílení a mazání (Gmail, Disk) vždy potvrzuje Tereza.
- Když hook blokuje zbytečně nebo něco nechytá, neobcházej to. Řekni to Tereze, doplní se pravidlo a test.
- **Riziko oznamuj vždy a hned, na začátku odpovědi, česky a stručně.** Riziko je: zpráva „RIZIKO – ochrana dat“, zablokovaná akce, tajný údaj (heslo, klíč, karta, rodné číslo), selhání hooku (ochrana tehdy neproběhla), oslabená ochrana při startu (režim není „blokuj“, chybí `pravidla.local.json`). Napiš, co se stalo, co se nestalo a co má Tereza udělat. Nikdy to nezamlčuj ani nezlehčuj a po chybě hooku nepokračuj s citlivými daty. Běžné maskování osobního údaje stačí zmínit jednou větou.
- Exporty z e-shopu nejdřív očisti: `python3 ochrana-dat/exporty.py data-private/<soubor>.csv`, pracuj jen s výsledkem v `data-cisty/`.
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

**Text i tlačítko jsou na všech bannerech na stejném místě**, aby v posuvníku nic neskákalo (Tereza, 1. 12. 2026, vzor je adventní banner). Měřeno v hotovém obrázku, všechno od x 48:

| Prvek | Písmo | Poloha |
|---|---|---|
| Nadtitulek | Roboto 500, verzálky, 25 px, prostrkání 0,23 em | horní hrana písmen y 53, účaří y 70 |
| Nadpis (2 řádky) | Inter Tight 800, 62 px, řádkování 67 px | horní hrana y 98, účaří y 145 a 212 |
| Podnadpis | Roboto 400, 24 px, řádkování ~31 px | účaří 1. řádku y 268 |
| Tlačítko (CTA) | 24 px, vnitřní okraj 40 px | y 370–432 (výška 62) → 48 px od levého i spodního okraje |

**Mobil (599 × 767), vše na střed (x 299,5), vzor adventní banner:**

| Prvek | Písmo | Poloha |
|---|---|---|
| Nadtitulek | Roboto 500, verzálky, 25 px, prostrkání 0,23 em | horní hrana y 53, účaří y 70 |
| Nadpis | Inter Tight 800, 58 px, řádkování 59 px | účaří y 138, 197 (3. řádek 256) |
| Podnadpis | Roboto 400, 24 px, řádkování 31 px | účaří 56 px pod posledním řádkem nadpisu (u 2 řádků y 253) |
| Tlačítko (CTA) | 22 px, vnitřní okraj 42 px, výška 66 | y 650–716, nad tečkami posuvníku (ty jsou na y ~730–756) |

- Ilustrace a produkty končí nejpozději ~14 px nad tlačítkem (dno scény y ≤ 636).
- Dlouhý nadpis se láme na víc řádků, nezmenšuje se (Vánoce 2026 mají na mobilu 3 řádky). Zmenšit se smí jen jazyk, kterému nestačí ani to (BG).
- Banner bez nadtitulku nebo podnadpisu nechá místo prázdné, ostatní se neposouvá. Delší jazyk se zmenší (do max. šířky), horní hrana nadpisu zůstává.
- Kontrola: změřit účaří ve výsledném PNG a porovnat s adventem (odchylka max. 1–2 px).
- Barva CTA: podle visualbooku primární růžová #DC004E s bílým textem. Výjimka: vánoční kampaň 2026 má bílé CTA (rozhodnutí Terezy).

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

## Basecamp

- Do Basecampu nikdy nedávat přílohy (zabírají místo), jen odkaz na složku nebo soubor na Disku (Tereza, 2. 12. 2026). Před vložením odkazu ověřit, že označení lidé mají ke složce přístup.

## Publikační plán a další appka (Tereza, 6. 12. 2026)

- Publikační plán (`publikacni-plan/`) je plán publikací (včetně kampaní) s náklady kampaní. Dashboard, report a výsledky kampaní z něj odešly do další appky („co nejjednodušší na obsluhu a na čtení přehledné“). **Konkurence je od 8. 12. 2026 zase záložka v plánu, jak byla; Avengers taky přijdou zpět** (Tereza: „přidej mi do appky i záložku avengers, jak jsme měli, a pak záložku konkurence“), jen pro seznam pro peníze. Avengers čekají na výjimku v ochraně dat: hook blokuje commit jejich vymyšlených testovacích čísel (dlouhá desetinná čísla vypadají jako karty a telefony) a jednoho spojení slov v nápovědě. Data neupravovat kvůli hooku, výjimku schvaluje Tereza.
- Marketingový plán (stránka i jeho vrstvy Marketingový plán a Konkurence v kalendáři) Tereza z plánu odebrala jako zbytečný. Tabulka „Marketingový plán – data“ zůstala.
- Co kde bylo, jak to vrátit a jaká data zůstala: `publikacni-plan/docs/dalsi-appka.md`.
- Plán se píše zase přímo v appce, jen publikace (Tereza, 6. 12. 2026: „chci zapisovat do appky“, „jen publikace“). Kampaně jsou publikace s kanálem ze skupiny Kampaně, významné dny s kanálem Významný den. Náklady jsou u publikace (`plan_costs`, vidí je jen seznam pro peníze v `plan_access/finance`). Google Tabulka „Publikační plán“ je archiv; do appky se jednou přenese v Nastavení → Přenést plán z tabulky (ID v `publikacni-plan/src/data/planSheet.ts`). Apps Script „Plán do appky“ se nepoužívá. `plan_akce` a `plan_finance` jsou ve stavu z 6. 12. 2026.
- **Co sledujeme** (Tereza, 6. 12. 2026: „u jednotlivých typů zadávejme metriky“, plán i skutečnost): u TV, rádia, billboardů a kina plán a skutečnost metrik, od koho podklady a „Podklady dorazily“. Metriky a podklady podle kanálu v Nastavení (`plan_settings/tracking`). Přehled „Čeká na podklady“ vedle kalendáře ukazuje skončené publikace bez skutečnosti (od 12/2026). Do pole „od koho“ firmu, ne jméno člověka.
