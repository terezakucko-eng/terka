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
| jména osob a firem | maskuj | oslovení („paní Nováková“) automaticky, ostatní ze seznamu |
| čísla objednávek | maskuj | vlastní vzor v `pravidla.local.json` |

### Co se nezachytí (to drží jen pravidlo „červená nikdy“, ne kód)

- Jména bez oslovení, která nejsou v seznamu. Čeština má skloňování a jména se dají poznat spolehlivě jen ze seznamu.
- Kontext, ze kterého jde člověka poznat i bez jména („největší zákazník ze Zlína, 40 % obratu“). Pseudonymizace není anonymizace.
- Marže, nákupní ceny a smlouvy. Čísla detektor nepozná, drží je jen třída „červená“.
- Údaje na obrázcích a v PDF, pokud se nepřečtou jako text.

## 3. Nastavení (jednorázově)

1. Zkopíruj `pravidla.local.example.json` jako `pravidla.local.json` (soubor je mimo git) a doplň:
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

Pro každého agenta platí vlastní seznam nástrojů v jeho definici a `deny` v `settings.json` se nepřebíjí.

## 5. Mimo Claude Code

Hooky a `settings.json` platí jen pro Claude Code v tomto repozitáři. Neplatí pro chat na claude.ai, desktopovou aplikaci ani Cowork. Tam zbývá jen:

- firemní plán (Team/Enterprise) nebo API místo osobního účtu a ověřit v aktuálních podmínkách, jak se s daty nakládá,
- v administraci omezit, které konektory (Gmail, Disk) smí kdo zapnout,
- konektory na vyhrazený účet nebo sdílenou složku „pro Claude“, ne na osobní schránku,
- zpracovatelská smlouva a posouzení podle GDPR u osobních údajů zákazníků (právník nebo pověřenec).

## 6. Ověření

```
python3 ochrana-dat/test_scrubber.py   # jádro: detekce, validace, mapa, obnova
python3 ochrana-dat/test_hooks.py      # hooky jako podproces, log bez hodnot, odolnost proti chybě
```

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
| `test_scrubber.py`, `test_hooks.py` | testy |
| `../.claude/hooks/ochrana.py` | tři hooky (prompt, výstup, odchozí) |
| `../.claude/settings.json` | zapojení hooků, `deny`, `ask` |
