# Ochrana dat Růžového slona

Anonymizační vrstva a pravidla, aby se ke Claude (a k agentům marketingového týmu) nedostala firemní ani zákaznická data, která tam nepatří.

Vrstva stojí na čtyřech úrovních. Technická část (3) je jen jedna z nich a bez zbylých nestačí.

| # | Úroveň | Co řeší | Kde je |
|---|---|---|---|
| 1 | Politika dat | co smí a nesmí ven | tento soubor, `CLAUDE.md` |
| 2 | Oprávnění | k čemu agent vůbec dosáhne | `.claude/settings.json` (`deny`, `ask`) |
| 3 | Pseudonymizace | co se z povoleného stejně zamaskuje | `scrubber.py`, `.claude/hooks/ochrana.py` |
| 4 | Audit a postup při úniku | co se stalo a co dělat | `log/ochrana.jsonl`, kapitola 7 |

## 1. Třídy dat

| Třída | Příklady | Pravidlo |
|---|---|---|
| Zelená | visualbook, texty a sdělení kampaní, veřejný web, ceny na e-shopu, stavy skladu viditelné na webu | smí všude |
| Oranžová | výsledky kampaní, tržby a objemy, interní plány, rozpočty | jen agregovaně, bez jmen lidí a firem; jména dodavatelů nahradit |
| Červená | e-maily, telefony, adresy a objednávky zákazníků, smlouvy, marže, nákupní ceny, hesla, tokeny, rodná čísla, karty | nikdy do Claude |

Tajemství, platební karty a rodná čísla se nikdy neposílají a nejde je povolit. Ostatní osobní údaje se zamaskují na tokeny.

## 2. Jak vrstva funguje

```
 ty ──prompt──▶ [hook prompt] ──čisté──▶ Claude
                  │ osobní údaj? → zablokuje, ukáže čistou verzi k odeslání
                  │
 Claude ─volá nástroj─▶ [hook odchozi] ─ tokeny <EMAIL_1> → skutečné hodnoty ─▶ Gmail / Disk
 Claude ◀─ výstup ───── [hook vystup]  ◀─ hodnoty → tokeny ──────────────────── Gmail / Disk
                              │
                  mapa token ↔ hodnota (ochrana-dat/.mapa/, práva 600, mimo git, Claude ji nesmí číst)
```

- Do modelu se dostanou jen tokeny (`<EMAIL_1>`, `<OSOBA_2>`). Stejná hodnota má vždy stejný token, takže Claude pozná, že jde o tutéž osobu.
- Odpověď s tokeny se k tobě dostane a při volání nástroje (koncept e-mailu, zápis na Disk) se tokeny vrátí na skutečné hodnoty. Ven se tedy pošle správný e-mail, ale model skutečnou adresu nikdy neviděl.
- Odeslání, přeposlání, sdílení a mazání je v `ask`, takže vždy potvrzuješ ty.
- Prompt nejde hookem přepsat, jen zablokovat. Proto dostaneš čistou verzi k odeslání. Původní text se v hlášce neopakuje.

### Co se zachytí

| Typ | Třída | Poznámka |
|---|---|---|
| tajemství (klíče, tokeny, `heslo: …`, privátní klíč) | blok | nevratně `[UTAJENO:TAJEMSTVI]` |
| platební karta | blok | předpona a délka karty + Luhn |
| rodné číslo | blok | kontrola data a dělitelnosti 11 |
| e-mail, telefon (CZ/SK i mezinárodní) | maskuj | stejné číslo v různém zápisu = jeden token |
| IBAN, číslo účtu (kontrolní součet) | maskuj | |
| IČO (jen s popiskem), DIČ | maskuj | |
| adresa (ulice, číslo, PSČ) | maskuj | |
| jména osob a firem | maskuj | automaticky: oslovení, hlavičky e-mailů a dvojice „Křestní Příjmení“ (i skloňované, podle veřejného seznamu `krestni_jmena.txt`). Dál otisky příjmení (`OCHRANA_JMENA_HASHE`) a čitelný seznam (`OCHRANA_JMENA`, hlavně firmy) |
| čísla objednávek | maskuj | vlastní vzor v `pravidla.local.json` |

### Co se nezachytí (to drží jen pravidlo „červená nikdy“, ne kód)

- Samotné křestní jméno bez příjmení, příjmení bez křestního jména, které není v otiscích, a jména napsaná malými písmeny. Seznam křestních jmen je veřejný a nepokrývá všechna cizí jména.
- Kontext, ze kterého jde člověka poznat i bez jména („největší zákazník ze Zlína, 40 % obratu“). Pseudonymizace není anonymizace.
- Marže, nákupní ceny a smlouvy. Čísla detektor nepozná, drží je jen třída „červená“.
- Údaje na obrázcích a v PDF, pokud se nepřečtou jako text.

### Výjimky (soubory, které hook nekontroluje)

Seznam je v `pravidla.json`, klíč `povolene_cesty_zapisu`. Každou výjimku schvaluje Tereza. Píše se vždy přesná cesta, ne celá složka, a ke každé patří test v `test_hooks.py`.

| Soubory | Proč | Schváleno |
|---|---|---|
| `ochrana-dat/test_*.py`, `README.md`, `*.example.json` | testy a ukázky ochrany samotné | od začátku |
| `data-private/*`, `data-cisty/*` | surové a očištěné exporty, mimo git | od začátku |
| `publikacni-plan/tests/fixtures/avengers-reference.json` | vymyšlená testovací čísla Avengers s dlouhými desetinnými místy vypadají jako karty, telefony a rodná čísla | Tereza, 8. 12. 2026 |
| `publikacni-plan/src/avengers/AvengersView.tsx` | jedno spojení slov v nápovědě vypadá jako jméno a příjmení | Tereza, 8. 12. 2026 |

Na výjimku se data neupravují (zaokrouhlení, přepis slov), aby hook prošel. Když hook blokuje zbytečně, řekne se to Tereze.

## 3. Nastavení (jednorázově)

0a. **Otisky příjmení (doporučeno, jména nejsou čitelná):** otevři stránku `ochrana-dat/hash-jmen.html` (publikovaná jako soukromý artifact), napiš do ní jména (jedno na řádek) a ona vyrobí řádek `OCHRANA_JMENA_HASHE=...`. Počítá se jen v tvém prohlížeči, nic se neposílá. Řádek vlož do **Environment variables** v nastavení prostředí. Otisk je 64 bitů ze SHA-256 kmene příjmení (všechny pády a rody mají stejný otisk), takže v nastavení nikdo jméno nepřečte. Není to šifra: kdo zná seznam jmen, může hádat. Dá se vyrobit i skriptem: `python3 ochrana-dat/jmena.py jmena.txt`. Otisk kryje jedno slovo, u firem zaškrtni „otisk každého slova“ nebo je dej čitelně do `OCHRANA_JMENA`.
0. **Čitelný seznam jmen v cloudové session:** kontejner se při každé nové session vytvoří znovu, soubor by zmizel a jména by se musela diktovat do chatu. Proto je vlož do **nastavení prostředí jako proměnnou `OCHRANA_JMENA`** (formulář v aplikaci, ne chat). Jména odděluj středníkem, hvězdička na konci je kmen pro skloňování: `Novák*; Dvořák*; Název firmy s.r.o.`. Hook si ji přečte při každém startu a při startu přestane varovat. Do chatu se jména dostat nemusí, ale **proměnná prostředí není tajná**: podle dokumentace ji může přečíst každý, kdo prostředí používá, i příkazy uvnitř session. Zákaz `printenv` a pravidlo v `CLAUDE.md` Claudovi čtení zakazují, ale u příkazů to není bezpečnostní hranice. Dávej sem proto jen příjmení a názvy firem, ne nic citlivějšího, a počítej s tím, že seznam jmen je „oranžová“, ne „červená“ informace.
1. Alternativa pro lokální práci: zkopíruj `pravidla.local.example.json` jako `pravidla.local.json` (soubor je mimo git) a doplň:
   - `jmena`: zákazníci, dodavatelé, zaměstnanci. Hvězdička na konci je kmen: `Novák*` zachytí Novák, Nováková, Novákovi.
   - `cisla_objednavek`: regulární výraz podle vašich čísel objednávek.
   - `povolene_emaily` a `povolene_domeny`: firemní adresy, které maskovat nemá smysl (např. `info@…`).
2. Režim se řídí proměnnou `OCHRANA_REZIM`:
   - `blokuj` (výchozí): prompt s osobním údajem se zablokuje.
   - `varuj`: prompt projde s upozorněním modelu. Tajemství blokuje vždy.
   - `vypnuto`: jen pro ladění.
3. Záměrně vložený údaj: začni zprávu `[povoleno]`. Neplatí pro tajemství, karty a rodná čísla.
4. Pokud něco maskuje, co nemá (nebo naopak), přidej to do `pravidla.local.json` a spusť testy.

## 4. Matice agentů marketingového týmu (návrh)

Princip nejmenších práv: každý agent dostane jen konektory a třídy dat, které opravdu potřebuje.

| Agent | Gmail | Disk | Sheets | Kalendář | Třída dat | Poznámka |
|---|---|---|---|---|---|---|
| Brand rádce / strategie | ne | čtení (složka brandu) | ne | ne | zelená | zdroj pravdy je visualbook |
| Copywriter | ne | čtení briefů | ne | ne | zelená | |
| Grafik / briefy a kontrola grafiky | ne | čtení a zápis (složka kampaně) | ne | ne | zelená | |
| Plánovač kampaní | ne | čtení | čtení | čtení | zelená + oranžová | |
| Performance / reporty | ne | čtení exportů | čtení | ne | oranžová (agregace) | exporty bez jmen, ID zahashovat |
| E-mail / CRM | čtení štítku, koncepty | ne | ne | ne | oranžová, červená jen přes tokeny | odeslání vždy potvrzuje člověk |
| Partnerství / PR | koncepty | čtení | ne | čtení | oranžová | |
| Koordinátor | ne | čtení | čtení | čtení | zelená + oranžová | deleguje, nic nepíše ven |

Hotová verze týmu (21 agentů) je v `.claude/agents/`, společná pravidla v `marketing-tym/ZAKLAD.md` a přehled v `marketing-tym/README.md`. Test `test_agenti.py` hlídá, že žádný agent nemá Gmail, zápis ani příkazy. Pro každého agenta platí vlastní seznam nástrojů v jeho definici a `deny` v `settings.json` se nepřebíjí.

## 5. Co kód zaručit nemůže (a co s tím)

**Nic z toho, co se pošle modelu, nemůže zůstat „jen u nás“.** Prompt, výstupy nástrojů i obsah přečtených souborů jsou kontext modelu a jdou k Anthropicu šifrovaně (zdroj: https://code.claude.com/docs/en/data-usage). Tahle vrstva proto dělá jedinou věc, kterou dělat jde: **do modelu pustí méně**. To, co se k modelu nedostane (tokeny místo adres, zahozené marže), nemůže ani uniknout, ani se použít k tréninku.

### Trénink modelů
Nerozhoduje ho kód, ale typ účtu a nastavení soukromí (podle dokumentace k 6. 12. 2026):

| Účet | Trénink | Uchování |
|---|---|---|
| Free, Pro, Max | podle tvého nastavení; vypni v https://claude.ai/settings/data-privacy-controls | 30 dní při vypnutém tréninku, 5 let při zapnutém |
| Team, Enterprise, API | netrénuje se na kódu ani promptech z Claude Code, pokud organizace sama nevstoupí do programu pro vývojářské partnery | standardně 30 dní |
| Zero data retention | jen Enterprise na žádost (account team) | ale nefungují cloud session, `/feedback`, `/share` ani artifacts |

Neověřeno v dokumentaci: že přepínač soukromí platí i pro Claude Code on the web. Zkontroluj to a ověř u Anthropicu.

### Co je vypnuté v `.claude/settings.json` (klíč `env`)
`CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`, `DISABLE_TELEMETRY`, `DISABLE_ERROR_REPORTING`, `DISABLE_FEEDBACK_COMMAND` (vypíná i `/bug` a `/share`) a `CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY`. `/feedback`, `/bug` a `/share` jinak odesílají kopii celé konverzace včetně kódu a sdílené přepisy se uchovávají až 6 měsíců.
Záměrně NEnastaveno: `skipWebFetchPreflight` (ušetří jen odeslání názvu domény, ale vypne bezpečnostní kontrolu domény).

### Cloud session (tahle)
Repozitář běží v kontejneru spravovaném Anthropicem; odchozí provoz jde přes bezpečnostní proxy. Co kontejner smí oslovit, určuje **Network access** v nastavení prostředí (https://code.claude.com/docs/en/cloud-environments#network-access). Doporučení: úroveň Limited a v Allowed domains jen to, co práce skutečně potřebuje. Smazání session smaže i její data.

### Mimo Claude Code
Postup krok za krokem: `KONTROLNI-SEZNAM-claude-ai.md`.

Hooky a `settings.json` platí jen pro Claude Code v tomto repozitáři. Neplatí pro chat na claude.ai, desktopovou aplikaci ani Cowork. Tam zbývá jen:

- firemní plán (Team/Enterprise) nebo API místo osobního účtu,
- v administraci omezit, které konektory (Gmail, Disk) smí kdo zapnout,
- konektory na vyhrazený účet nebo sdílenou složku „pro Claude“, ne na osobní schránku,
- organizační vynucení telemetrie a soukromí přes managed settings (https://code.claude.com/docs/en/managed-settings); projektové nastavení si může kdokoli s přístupem k repozitáři změnit,
- zpracovatelská smlouva a posouzení podle GDPR u osobních údajů zákazníků (právník nebo pověřenec).

## 5a. Upozornění na riziko

Riziko se hlásí **viditelně a hned** (zpráva „RIZIKO – ochrana dat“ ve výpisu session a pokyn pro Clauda, aby to ve své odpovědi řekl na začátku). Za riziko se považuje:

| Situace | Co se stane |
|---|---|
| tajný údaj (heslo, klíč, karta, rodné číslo) v promptu nebo ve výstupu nástroje | utajeno, varování |
| zablokovaný zápis, příkaz, commit nebo webový dotaz s osobním údajem | zakázáno, varování |
| selhání hooku (ochrana tehdy neproběhla) | varování, session běží dál (záměrně), událost v logu |
| ochrana oslabená při startu session (režim není `blokuj`, chybí `pravidla.local.json`) | varování při startu |

Běžné maskování osobního údaje (e-mail ze zákaznického vlákna) není riziko, jen se zmíní jednou větou a zapíše do logu. Přehled za poslední dny: `python3 ochrana-dat/prehled.py` (vrací kód 1, když se objevilo riziko).

## 5b. Exporty z e-shopu

Surový export ulož do `data-private/` (Claude ho nesmí číst, je mimo git) a očisti ho:

```
python3 ochrana-dat/exporty.py data-private/objednavky.csv   # výsledek: data-cisty/objednavky.csv
```

Sloupce se řídí podle názvu (`pravidla.json`, klíč `sloupce`): marže a nákupní ceny se zahodí, jména, e-maily, telefony, ulice a ID zákazníka se nahradí tokeny (stejný zákazník = stejný token), město a ceny zůstanou pro analýzu a v textových buňkách se hledají osobní údaje. Excel nejdřív ulož jako CSV. Výpis na konci ukáže, které sloupce prošly jen kontrolou textu; pokud je mezi nimi citlivý, přidej ho do pravidel a spusť znovu.

Čtení datových souborů (`.csv`, `.tsv`, `.eml`, `.vcf`, `.ics`, `.txt`, `.log`) se čistí i při přímém otevření, a zápis souborů, příkazy, webové dotazy a commity se kontrolují na osobní údaje.

## 6. Ověření

```
python3 ochrana-dat/test_scrubber.py   # jádro: detekce, validace, mapa, obnova
python3 ochrana-dat/test_jmena.py      # jména: křestní jména, otisky, shoda JS a Pythonu
python3 ochrana-dat/test_hooks.py      # hooky jako podproces, upozornění, log bez hodnot, odolnost proti chybě
python3 ochrana-dat/test_exporty.py    # čištění exportů po sloupcích
```

Živý důkaz, že hlídání běží: při psaní tohoto nástroje hook zablokoval příkaz se vzorovým e-mailem a zobrazil důvod. Jestli se přepisuje i výstup konektorů, ověř podle kroků níže.

Testy ověřují logiku a formát výstupu hooků podle dokumentace. Neověřují, jak přesně klient zpracuje přepsaný výstup konektoru (dokumentace nepopisuje tvar odpovědi MCP nástrojů). Před důvěrou si to jednou zkus naživo:

1. Požádej v Claude Code o přečtení vlákna v Gmailu s cizím e-mailem a telefonem.
2. Ve výpisu mají být tokeny (`<EMAIL_1>`), ne adresy. Id vláken musí zůstat funkční.
3. Požádej o koncept odpovědi. V Gmailu má být skutečná adresa.
4. Zkontroluj `ochrana-dat/log/ochrana.jsonl`: jsou tam počty podle typu, žádné hodnoty.

Když krok 2 nefunguje (v kontextu jsou skutečné adresy), hook nemá na výstup vliv a spoléhej na úroveň 2 (omezit konektory), dokud se to neopraví.

## 7. Když se něco stane

1. Přestaň v session pokračovat a zapiš, co a kam šlo (log, `claude.ai/code` historie).
2. Tajemství (token, heslo, klíč) hned zrušit a vydat nové. Nestačí smazat zprávu.
3. Osobní údaje zákazníků: oznámit pověřenci nebo vedení, ten posoudí povinnost hlášení (GDPR, 72 hodin).
4. Doplnit chybějící vzor do `pravidla.local.json` nebo do `scrubber.py`, přidat test.

## Soubory

| Soubor | Účel |
|---|---|
| `scrubber.py` | detekce, tokenizace, mapa, obnova (jen standardní knihovna) |
| `pravidla.json` | obecná pravidla, id klíče, které se nemění |
| `pravidla.local.example.json` | vzor pro lokální seznam jmen (skutečný soubor je mimo git) |
| `KONTROLNI-SEZNAM-claude-ai.md` | kroky pro Claude na webu, v aplikaci a v Cowork (bez hooků, jen nastavení účtu) |
| `jmena.py`, `krestni_jmena.txt` | rozpoznání jmen bez seznamu zákazníků (křestní jména, otisky příjmení) |
| `hash-jmen.html` | stránka, která v prohlížeči vyrobí otisky jmen (nic se neposílá) |
| `exporty.py` | očištění CSV exportů po sloupcích (výstup do `data-cisty/`) |
| `prehled.py` | přehled událostí a rizik z logu |
| `test_scrubber.py`, `test_jmena.py`, `test_hooks.py`, `test_exporty.py` | testy |
| `../.claude/hooks/ochrana.py` | tři hooky (prompt, výstup, odchozí) |
| `../.claude/settings.json` | zapojení hooků, `deny`, `ask` |
