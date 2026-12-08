# Další appka: čísla a dashboard pro Avengers

Poznámka k zapamatování (6. 12. 2026). Tereza rozhodla, že **publikační plán bude jen publikační
plán s náklady kampaní**. Týž den se plán na chvíli přestěhoval do Google Tabulky „Publikační plán“
a hned zase zpátky do appky (Tereza: „chci zapisovat do appky“, „nechci tam mít publikace a akce, jen
publikace“). Píše se v appce, akce jsou teď publikace s kanálem ze skupiny Kampaně a náklady jsou
u publikace (`plan_costs`); tabulka zůstala jako archiv. Všechno o číslech (dashboard, report, Avengers, konkurence, výsledky
kampaní) z něj odešlo a dostane vlastní appku. Přání pro ni: **„co nejjednodušší na obsluhu a na
čtení přehledné“**.

**Změna 8. 12. 2026:** Tereza chce Avengers a Konkurenci zpátky v publikačním plánu, „jak jsme
měli“. Konkurence se vrátila z commitu níže beze změny obsahu (`src/marketing/` s testy; ukázkové
jméno vlastníka aktivity je nahrazené rolí „Vedoucí marketingu“). Stránka Marketingový plán zůstává
pryč (kód v `src/marketing/` je, appka ukazuje jen Konkurenci).

Avengers se vrátily týž den z commitu níže (`src/avengers/`, testy `tests/avengers*.test.ts`
a `tests/fixtures/avengers-*.json`), vidí je jen seznam pro peníze. Ochrana dat jejich commit nejdřív
zablokovala: vymyšlená čísla v `tests/fixtures/avengers-reference.json` (dlouhá desetinná místa) brala
jako karty, telefony a rodná čísla a jedno spojení slov v nápovědě `src/avengers/AvengersView.tsx`
jako jméno. Tereza schválila výjimku pro přesně tyhle dva soubory (`ochrana-dat/pravidla.json`, test
v `ochrana-dat/test_hooks.py`). Jediná úprava kódu: `CHANNEL_SECTIONS`, `channelSection`
a `channelRank` jsou v `src/avengers/channelTree.ts` (místo `src/lib/metrics.ts`).
Do další appky zbývá dashboard, report a výsledky kampaní.

Repozitář je veřejný: sem ani do další appky nepatří skutečná čísla, názvy souborů, odkazy na
zdrojové tabulky (kromě ID, která už v kódu byla) ani adresa robota. Testy a ukázky na vymyšlených
datech.

## Jak odebraný kód vrátit

Poslední stav se vším je commit **`597e4bc14d853ffcf4971b94c57dece614ecf470`** (main po PR 228–230).
Soubor nebo složka se vrátí příkazem:

```
git checkout 597e4bc1 -- publikacni-plan/src/avengers
```

| Co | Soubory (v commitu výše) | Odkud bralo data |
|---|---|---|
| Avengers (trhy, kanály v sekcích, target, runrate, % targetu, doporučení, vysvětlení „proč“) | `src/avengers/*`, testy `tests/avengers*.test.ts`, `tests/fixtures/avengers-*.json` | Denní tabulka Avengers, čtená v prohlížeči pod přihlášeným člověkem (`SheetsGate`, `sheetsToken`, `restSheets(…).batchGet`). ID tabulky je `SPREADSHEET_ID` v `src/avengers/model.ts`. |
| Dashboard (měsíc / od ledna / vlastní období, hlavní čísla s meziročním srovnáním, graf, kanály, náklady proti plánu, kampaně) | `src/components/Dashboard.tsx`, `src/components/charts.tsx`, `src/lib/metrics.ts` (typ `Metrics`), test `tests/metrics.test.ts` | `plan_metrics` (plní ranní úloha) |
| Měsíční report k tisku | `src/components/Report.tsx`, `reportCharts.tsx`, `report.css`, `src/lib/report.ts`, test `tests/report.test.ts` | `plan_metrics` + komentáře `plan_reports` |
| Vyhodnocení a výsledky kampaní (upozornění „čekají na vyhodnocení“, „Jaká data dodat“, PNO, cena za návštěvu, čísla z denních dat) | `src/components/EvaluationAlert.tsx`, `EvaluationFields` v `src/components/FinanceFields.tsx`, funkce v `src/lib/finance.ts` (`kpis`, `pendingEvaluations`, `evaluationChecklist`, `campaignPublications`, `lastYearOf`, `AutoResults`, `withAuto`…), test `tests/finance.test.ts` | `plan_finance` (výsledky) + `plan_metrics/campaigns` |
| Konkurence (samostatná stránka, objednávky e-shopů CZ a SK, historie, formulář „Zapsat akci konkurence“) | `src/marketing/ui/Competitors.tsx`, `CompetitorReport.tsx`, `competitorCharts.tsx`, `competitorReport.css`, `src/marketing/lib/competitorReport.ts`, `competitorHistory.ts`, `src/marketing/data/competitorHistory*.ts`, `CompetitorForm` v `src/marketing/ui/Forms.tsx`, testy `tests/marketing/competitor*.test.ts` | Tabulka Marketingového plánu (list Konkurence) + starší tabulky „Sledování konkurence“ (`HISTORY_SHEETS`), čtené v prohlížeči |
| Napojení v appce | `src/App.tsx`, `src/components/Sidebar.tsx`, `useMetrics` / `useAutoResults` / `useReportNotes` v `src/data/store.ts`, `dash` v `src/lib/urlState.ts` | |

### Odebráno s přechodem na tabulku (6. 12. 2026)

Se zápisem v appce se vrátil formulář publikace (nový `src/components/PublikaceForm.tsx`), odkazy a
výběry (`LinkFields.tsx`, `pickers.tsx`), Nastavení se seznamy a přístupem k nákladům (nový
`SettingsView.tsx`) a čtení a zápis ve Firestore (`src/data/store.ts`, `demoStore.ts`). Formulář akce,
šablony, „Přidat z faktur“, Seznam s CSV, import ze staré appky, záloha a export zůstaly pryč.
Poslední stav s nimi je `main` před přechodem na tabulku (commit `186fec62`):
`git checkout 186fec62 -- publikacni-plan/src/components/AkceModal.tsx` apod.

| Co | Soubory (v commitu `186fec62`) |
|---|---|
| Formuláře publikace a akce, šablony, odkazy, výběry | `src/components/PublikaceModal.tsx`, `AkceModal.tsx`, `TemplateModal.tsx`, `LinkFields.tsx`, `pickers.tsx`, `src/lib/templates.ts` |
| Náklady ve formuláři a „Přidat z faktur“ | `src/components/FinanceFields.tsx`, `InvoicePicker.tsx`, `src/lib/finance.ts`, `src/lib/invoices.ts` (faktury z `plan_invoices`) |
| Seznam s exportem do CSV | `src/components/ListView.tsx`, `exportCsv` v `src/App.tsx` |
| Nastavení (seznamy, šablony, přístup k nákladům, import ze staré appky, záloha, export) | `src/components/SettingsView.tsx`, `src/lib/migrate.ts`, `src/lib/holidays.ts`, `src/lib/exportState.ts` |
| Čtení a zápis plánu ve Firestore | `src/data/store.ts`, `src/data/demoStore.ts` |
| Export plánu do tabulky (robot) | `scripts/export/`, `.github/workflows/export-publikacni-plan.yml` |

### Odebráno, protože do publikačního plánu nepatří (6. 12. 2026)

Tereza: Marketingový plán v publikačním plánu je zbytečný. Poslední stav s ním je
commit **`3af51525`** (main před odebráním):
`git checkout 3af51525 -- publikacni-plan/src/marketing publikacni-plan/tests/marketing`.

| Co | Soubory (v commitu `3af51525`) | Odkud bralo data |
|---|---|---|
| Stránka Marketingový plán (seznam a kalendář aktivit, roční přehled, přehled aktivity s tužkou, formuláře, vyhodnocení, doporučení) | `src/marketing/*` (`MarketingView.tsx`, `ui/`, `lib/`, `data/`, `marketing.css`), testy `tests/marketing/*` | Tabulka „Marketingový plán – data“ (ID `SPREADSHEET_ID` v `src/marketing/MarketingView.tsx`), čtená i zapisovaná v prohlížeči pod přihlášeným člověkem |
| Vrstvy kalendáře „Marketingový plán“ a „Konkurence“ (pruhy v Měsíci a v Roce, karta po kliknutí, řádek „Vrstvy z marketingového plánu…“) | `src/data/sheetLayers.ts`, `marketingBars` / `rivalBars` / `readPlanData` v `src/lib/calendarLayers.ts`, `LayerNote` a pruhy v `src/components/Layers.tsx`, `MonthCalendar.tsx`, `YearTimeline.tsx`, test `tests/calendarLayers.test.ts` | Stejná tabulka, listy aktivit, Konkurence a Číselníky |
| Napojení v appce | `src/App.tsx`, `src/components/Sidebar.tsx`, `marketing` v `src/lib/urlState.ts` a `src/lib/layers.ts`, výjimky v `eslint.config.js` a `src/index.css` | |

Pomocné funkce, které používá i publikační plán, se přestěhovaly: čtení čísel a odkazů do
`src/lib/parse.ts` a `src/lib/detail.ts`, čtení data do `src/lib/dates.ts`, tabulka v paměti
(ukázka a testy) do `src/data/memorySheets.ts` (ta se se zápisem v appce odebrala, vrátí se z commitu
`20cff021`). Tabulka „Marketingový plán – data“ zůstala, jak byla.

## Co v publikačním plánu zůstalo

- Náklady kampaní: u publikace (Brand, Performance, z toho vedlejší, za co) v `plan_costs`, id
  dokumentu = id publikace. Vidí a píšou je jen lidé ze seznamu v `plan_access/finance`. Appka je
  ukazuje v přehledu a součet za rok v záhlaví Roku.
- Vrstvy kalendáře: kampaně a publikace, významné dny a státní svátky.

## Data, která zůstala (nic se nesmazalo, pravidla ve Firestore beze změny)

- `plan_metrics`: `meta`, `months`, `channels`, `costs`, `days`, `status`, `campaigns`. Dál je plní
  ranní úloha (`scripts/dashboard`, workflow `dashboard-publikacni-plan.yml`, popis v README v části
  *Automatické obnovení dat dashboardu*). Úloha je samostatná, na odebraném kódu nezávisí.
- `plan_reports/{měsíc}__{trhy}`: komentáře k reportu (Co se stalo / Proč / Co dál).
- `plan_finance/{id akce}`: vedle nákladů i `results` (tržby, objednávky, návštěvy, zhlédnutí),
  `summary`, `link`, `evaluated`, `skipped`. Publikační plán je při uložení akce nechává beze změny.
- `plan_akce`: akce ve stavu z 6. 12. 2026. Nic je už neaktualizuje. **Kampaně
  v `plan_metrics/campaigns` počítá ranní úloha právě z `plan_akce`**, takže nové kampaně v nich
  nejsou. Kampaně jsou teď v `plan_publikace`: publikace, jejíž kanál je ve skupině Kampaně
  (`plan_settings/lists`, `campaignChannels` v `src/lib/model.ts`), kromě kanálu Významný den.
  Úlohu (nebo další appku) je potřeba přepnout na ně.
- `plan_publikace`, `plan_settings`: plán, který se zase píše v appce (po jednorázovém přenosu
  z tabulky).
- `plan_invoices/<rok>`: schválené faktury (ranní úloha je dál obnovuje; publikační plán je už
  nepoužívá).
- Kdo smí čísla vidět, říká `plan_access/finance` (`admins`, `viewers`). Publikační plán ho zase
  používá pro náklady publikací (Nastavení → Kdo vidí peníze).

## Na co myslet při stavbě

- Jedna přehledná obrazovka místo několika stránek: jak jsme na tom tento měsíc (trhy proti targetu,
  runrate, kanály, náklady proti plánu), věty místo tabulek, kde to jde.
- Málo ovládání: měsíc a trh. Nejdřív telefon.
- Rozhodnout s Terezou: číst Avengers přímo v prohlížeči (jako dřív), nebo z `plan_metrics` od ranní
  úlohy; kdo čísla vidí; jestli tam patří i výsledky kampaní a konkurence.
