# Další appka: čísla a dashboard pro Avengers

Poznámka k zapamatování (6. 12. 2026). Tereza rozhodla, že **publikační plán bude jen publikační
plán s náklady kampaní**. Všechno o číslech (dashboard, report, Avengers, konkurence, výsledky
kampaní) z něj odešlo a dostane vlastní appku. Přání pro ni: **„co nejjednodušší na obsluhu a na
čtení přehledné“**.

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

## Co v publikačním plánu zůstalo

- Náklady kampaní (formulář, součty v seznamu, export do CSV, „Přidat z faktur“).
- Marketingový plán včetně jeho Vyhodnocení a Doporučení.
- Vrstvy kalendáře, i vrstva „Konkurence“ (čte list Konkurence; zápisy se dělají přímo v tabulce).

## Data, která zůstala (nic se nesmazalo, pravidla ve Firestore beze změny)

- `plan_metrics`: `meta`, `months`, `channels`, `costs`, `days`, `status`, `campaigns`. Dál je plní
  ranní úloha (`scripts/dashboard`, workflow `dashboard-publikacni-plan.yml`, popis v README v části
  *Automatické obnovení dat dashboardu*). Úloha je samostatná, na odebraném kódu nezávisí.
- `plan_reports/{měsíc}__{trhy}`: komentáře k reportu (Co se stalo / Proč / Co dál).
- `plan_finance/{id akce}`: vedle nákladů i `results` (tržby, objednávky, návštěvy, zhlédnutí),
  `summary`, `link`, `evaluated`, `skipped`. Publikační plán je při uložení akce nechává beze změny.
- `plan_invoices/<rok>`: schválené faktury; používá je i publikační plán.
- Kdo smí čísla vidět, říkal dosud `plan_access/finance` (`admins`, `viewers`).

## Na co myslet při stavbě

- Jedna přehledná obrazovka místo několika stránek: jak jsme na tom tento měsíc (trhy proti targetu,
  runrate, kanály, náklady proti plánu), věty místo tabulek, kde to jde.
- Málo ovládání: měsíc a trh. Nejdřív telefon.
- Rozhodnout s Terezou: číst Avengers přímo v prohlížeči (jako dřív), nebo z `plan_metrics` od ranní
  úlohy; kdo čísla vidí; jestli tam patří i výsledky kampaní a konkurence.
