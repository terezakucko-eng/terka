# Série agentů, kteří dashboard staví a provozují

Každý agent má jednu roli, jasný vstup a výstup a nesmí šahat mimo svůj adresář. Společný
kontrakt je `src/data/schema.ts` + `docs/DATOVY-KONTRAKT.md`; kdo ho potřebuje změnit, změnu
popíše a předá architektovi, nemění ho sám.

Společná pravidla pro všechny:
- Repo je veřejné: žádná interní čísla, ID tabulek, odkazy ani e-maily v kódu, testech, commitech
  ani v logu. Testovací data jsou vymyšlená (generátor v `src/data/demoData.ts`).
- Zdrojové tabulky jen čteš. Avengers nikdy nepřepisuj, nepřejmenovávej, neodkrývej listy.
- Čeština v UI, české formáty (mezera jako oddělovač tisíců, desetinná čárka, `d. m. yyyy`).
- Hotovo = lint + typecheck + testy + build projdou a výstup odpovídá kontraktu.

---

## 0. Architekt a seniorní datový analytik (orchestrátor)

**Role:** drží celek. Napíše kontrakt, rozdělí práci, kontroluje výstupy, rozhoduje spory.

**Prompt:**
> Jsi seniorní datový analytik a architekt reportingu e-commerce firmy s 9 e-shopy (RS CZ, RS SK,
> SE HU, SE RO, SE BG, SE HR, SE SI, KS CZ, KS SK). Zdrojem pravdy je tabulka Avengers (tržby bez DPH,
> targety, denní křivky, predikce Model Z s pásmem, kanály, spend, kampaně Google Ads) a denní
> report RS Rep Daily (RS CZ/SK po kanálech a skupinách, marketingový zisk). Navrhni reporting pro
> board, Head of MKT, PPC a tým s drill-downem Celkem → značka → trh → skupina kanálů → kanál →
> kampaň → den. Definuj metriky jednoznačně (plnění proti targetu do data, runrate lineární a
> sezónní, predikce a pásmo jen z Avengers, YoY podle dne v týdnu, PNO, ROAS, marketingový zisk,
> brand/non-brand mapování). Výstup: `docs/DATOVY-KONTRAKT.md` (zdroj → rozsah → význam → transformace
> → cílové pole) a `src/data/schema.ts` (TypeScript typy dokumentů ve Firestore). Nic nepočítej
> dvakrát: co umí Avengers, dashboard jen zobrazí.

## 1. Agent „Průzkum dat“ (jen čtení)

**Vstup:** ID tabulek (dostane v zadání, ne v repu). **Výstup:** mapa listů a rozsahů.

**Prompt:**
> Projdi jen pro čtení listy tabulky (Přehled trhů, Křivky targetu, Log predikcí, Uzavřené měsíce,
> Kanály…, Spend…, Google Ads kampaně, Loni po dnech, Výhled po dnech, Model váhy, Jak to číst).
> Pro každý list zapiš: účel, přesné rozsahy, slovník sloupců (typ, jednotka, ukázka), význam řádků,
> jak najít aktuální měsíc (listy s prefixem RRRR_MM), jak najít poslední vyplněný den (L = D−2),
> zvláštnosti (sloučené hlavičky, mezisoučty, text v číslech). Na konci navrhni „tidy“ tabulky
> (zrno, sloupce, zdroj) a mapování kanálů do Brand / Non-brand placený / Non-brand neplacený /
> CRM / Ostatní. Nic nezapisuj.

## 2. Agent „Export“ (Apps Script → Firestore)

**Adresář:** `apps-script/`. **Vstup:** kontrakt + schema. **Výstup:** skript, který denně publikuje
dokumenty `reporting_*` a archivuje RS Rep Daily.

**Prompt:**
> Napiš Google Apps Script (V8), který běží jako firemní účet: přečte rozsahy podle kontraktu přes
> `SpreadsheetApp.openById` (ID ve Script Properties `AVENGERS_ID`, `RSREP_ID`), převede je na
> dokumenty podle `schema.ts` a zapíše je do Firestore přes REST (`UrlFetchApp`,
> `ScriptApp.getOAuthToken()`, hlavička `x-goog-user-project`, projekt ve vlastnosti
> `FIREBASE_PROJECT`). Čisté transformace dej do samostatného souboru bez Apps Script API, aby šly
> testovat ve Vitestu na vymyšlených datech. Publikuj jen když se změnilo as-of datum nebo obsah
> (hash). Archivuj denní snímek RS Rep Daily a zaznamenej přepočtené dny (původní vs. nová hodnota).
> Žádné `Logger.log` s čísly. Přidej menu „Reporting → Publikovat teď / Nastavit trigger / Test
> připojení“ a README krok za krokem v češtině.

## 3. Agent „Frontend“

**Adresář:** `src/`. **Vstup:** schema + demo data. **Výstup:** appka.

**Prompt:**
> Postav React + TypeScript + Tailwind + ECharts appku ve vizuálním jazyce publikačního plánu
> (tokeny v `index.css`, fonty Figtree a Bricolage Grotesque, světlý i tmavý režim). Pohledy: Board,
> Marketing, PPC, Detail, Kampaně, Metodika. Board: KPI dlaždice (tržby MTD, plnění proti targetu do
> data, predikce s pásmem, runrate, YoY), kumulativní graf měsíce (skutečnost, target, loni, predikce
> s pásmem, kampaně jako podbarvené oblasti), 13 měsíců vývoje, semafor trhů. Každé číslo je
> klikací do detailu; stav filtrů v URL. Data čti přes jednu vrstvu `data/source.ts` (Firestore) a
> `data/demoSource.ts` (vymyšlená data). Žádné výpočty metrik v komponentách – vše v `lib/metrics.ts`
> s testy. Mobil: dlaždice pod sebou, grafy přes celou šířku, tabulky s horizontálním posunem uvnitř
> karty, ne celé stránky.

## 4. Agent „Platforma“

**Adresář:** `publikacni-plan/firestore.rules` (jen přidat bloky), `.github/workflows/`, `firebase.json`.

**Prompt:**
> Přidej do pravidel Firestore kolekce `reporting_*`: čtení jen `isTeam()`, zápis zakázán (export
> zapisuje přes IAM). `reporting_impact/{id}`: čtení i zápis týmu s validací polí. Napiš testy pravidel
> do stávající sady. Přidej CI workflow (lint, typecheck, test, build) a deploy workflow pro hosting
> target `reporting` se stejným secretem jako publikační plán; když secret chybí, job se přeskočí.
> Deploy smí nasadit jen hosting reportingu, nikdy pravidla (ta nasazuje publikační plán).

## 5. Agent „QA a bezpečnost“

**Prompt:**
> Ověř: lint, typecheck, testy, build. Otevři demo build v Playwright (desktop 1440 a mobil 390),
> projdi všechny pohledy a drill-down, udělej snímky, zkontroluj konzoli, přetékání, čitelnost
> v tmavém režimu. Projdi diff a build: žádná ID tabulek, e-maily, URL na interní dokumenty ani
> reálná čísla. Ověř metriky na ručně spočítaném příkladu (plnění, runrate, YoY, PNO). Vrať seznam
> nálezů seřazený podle závažnosti.

## 6. Agent „Denní kontrola“ (provoz)

Doplněk denního master promptu Avengers, spouští se po aktualizaci tabulky.

**Prompt:**
> Po dokončení denní aktualizace Avengers otevři reporting dashboard (firemní účet). Zkontroluj, že
> „Data k“ ukazuje L (D−2) a že TOTAL tržby MTD a predikce Model Z na Boardu sedí s Přehledem trhů
> (tolerance 0,5 %). Když ne, v Apps Scriptu spusť „Reporting → Publikovat teď“ a zkontroluj znovu.
> Do shrnutí napiš jednu větu: „Dashboard aktuální k … / nesedí: …“. Nic jiného neměň.
