# Reporting dashboard – architektura od A do Z

Interní reporting pro board, Head of Marketing, PPC a marketingový tým. Jeden zdroj pravdy
(tabulka Avengers + denní report RS Rep Daily), jedna appka, drill-down od celé firmy až na den
a kampaň.

> Repo je veřejné. **Do repa ani do buildu nepatří žádná interní čísla, ID tabulek ani odkazy.**
> Data žijí jen ve Firestore za firemním přihlášením a ID zdrojů jen ve Vlastnostech skriptu
> (Apps Script → Project Settings → Script properties).

## 1. Tok dat

```
Avengers (Google Sheets)  ─┐
RS Rep Daily (Sheets)     ─┼─► Apps Script „Reporting export“ ──► Firestore (projekt publikacni-plan)
Publikační plán (plan_akce)┘     běží jako firemní účet,              reporting_* kolekce
                                 každou hodinu 8–14 h,                   │
                                 publikuje jen při změně as-of           ▼
                                                              React appka (Firebase Hosting)
                                                              přihlášení Google @ruzovyslon.cz
```

- **Export** (`apps-script/`): čte přímo zdrojové listy (žádné IMPORTRANGE), normalizuje je do
  „tidy“ tabulek, spočítá runrate a plnění, uloží kompaktní JSON dokumenty do Firestore přes
  REST API s OAuth tokenem účtu, pod kterým skript běží. Zároveň **denně archivuje** snímek
  RS Rep Daily (včetně přepočtených dnů), takže máme historii i tam, kde ji zdroj přepisuje.
- **Firestore**: kolekce `reporting_*` jen pro čtení týmem (`isTeam()`), zapisuje jen export
  (IAM, mimo pravidla). Dopady kampaní (`reporting_impact`) zapisuje tým z appky.
- **Appka** (`src/`): statická React appka, data čte z Firestore po přihlášení. Kampaně bere
  z ročního plánu publikačního plánu (`plan_akce`) – jeden plán pro celý marketing.

## 2. Publikum a pohledy

| Pohled | Pro koho | Otázka, na kterou odpovídá |
|---|---|---|
| **Board** | vedení | Doručíme měsíc? Kde jsme proti targetu, loňsku a predikci; 13 měsíců vývoje. |
| **Marketing** | Head of MKT | Které trhy a skupiny kanálů táhnou / brzdí; brand vs. non-brand; náklady a marketingový zisk. |
| **PPC** | PPC tým | Spend vs. plán, PNO/ROAS po kanálech a kampaních, tempo čerpání po dnech, brand vs. generic. |
| **Detail** | všichni | Libovolný řez: trh → skupina → kanál → kampaň → den; období, srovnání, export CSV. |
| **Kampaně** | MKT tým | Velké kampaně z ročního plánu na časové ose; odhad dopadu na tržby; „what-if“ k predikci. |
| **Metodika** | všichni | Definice metrik, čerstvost dat, zdroje, známé výpadky. |

Drill-down (vše klikací, stav v URL, jde poslat odkaz):
`Celkem → značka (RS / SE / KS) → trh → skupina kanálů → kanál → kampaň → den`

## 3. Metriky (definice)

- **Tržby** – tržby bez DPH v CZK, jak je počítá Avengers (DUZP). Poslední úplný den = **L = D−2**.
- **Target měsíce** a **target do data** – z denní křivky targetu (Avengers, Křivky targetu).
- **Plnění** = tržby MTD / target do data (ne / target měsíce – to by penalizovalo začátek měsíce).
- **Runrate lineární** = MTD / uplynulé dny × dny v měsíci (jen pro srovnání, ignoruje sezónnost).
- **Runrate sezónní** = MTD / podíl křivky targetu do data (respektuje tvar měsíce).
- **Predikce (Model Z)** – predikce Avengers včetně 80% pásma; dashboard ji jen zobrazuje, nepočítá.
- **What-if s kampaněmi** = Model Z + odhadnuté dopady **dosud nezapočtených** kampaní (zvlášť,
  nikdy nesčítat do oficiální predikce).
- **YoY** – srovnání se stejnými dny loni podle dne v týdnu (Avengers „Loni po dnech“), ne podle data.
- **PNO** = náklady / tržby; **ROAS** = tržby / náklady; **Marketingový zisk** = GM1 − náklady na reklamu
  (definice podle RS Rep Daily).
- **Brand / Non-brand** – skupiny kanálů:
  - *Brand*: placený brand, brand organic, direct
  - *Non-brand placený*: Google Ads generic, PMax, Shopping, Sklik, Meta, srovnávače, affiliate
  - *Non-brand neplacený*: organic (non-brand), referral
  - *CRM*: newsletter, SMS, retence
  - *Ostatní*: zbytek
  Mapování je v jednom souboru (`src/lib/channels.ts` a stejná tabulka v exportu) a jde upravit.

## 4. Datový model ve Firestore

Viz `docs/DATOVY-KONTRAKT.md` a typy v `src/data/schema.ts`. Dokumenty jsou po měsících, aby
se vešly pod limit 1 MiB a appka četla jen to, co zobrazuje.

## 5. Bezpečnost

- Přihlášení jen firemním Google účtem; kontrola v appce **i** ve Firestore pravidlech.
- V repu ani v buildu nejsou data, ID tabulek, odkazy ani čísla. Demo režim (`npm run dev:demo`)
  používá **vymyšlená** data a nikam se nenasazuje.
- Hosting posílá `noindex`, `X-Frame-Options: DENY`.
- Export nic nevypisuje do logů kromě počtů řádků.

## 6. Provoz

- Export běží každou hodinu 8–14 h; když se as-of datum v Avengers nezměnilo, nic nepublikuje.
- Při chybě pošle e-mail vlastníkovi skriptu (standardní notifikace Apps Script triggerů).
- Appka ukazuje „Data k: … (L = D−2)“ a varování, když je export starší než 36 h.

## 7. Série agentů (jak se to staví)

Prompty jsou v `docs/AGENTI.md`. Pořadí: 1 Datový analytik (kontrakt) → paralelně 2 Export,
3 Frontend, 4 Platforma → 5 QA a bezpečnost → 6 Provozní kontrola (denně).
