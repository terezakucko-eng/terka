# Marketingový tým Růžového slona (agenti)

21 seniorních specialistů, každý jako samostatný agent v `.claude/agents/`. Všichni se řídí [`ZAKLAD.md`](ZAKLAD.md): značka, ochrana dat, pravidla schvalování.

## Jak je použít
- V Claude Code napiš třeba: „Použij agenta ppc-specialista a navrhni strukturu kampaně na Valentýna.“ Nebo zavolej `@ppc-specialista`.
- Úkol přes víc oborů dej **head-marketingu**. Rozdělí ho, zavolá specialisty a sjednotí výsledek. Ostatní specialisté si jeden druhého volají jen přes něj.
- Agent nic neodešle, nepublikuje ani nemaže. Připraví podklad, ty ho schválíš a pustíš ven.

## Tým

| Oblast | Agent | Hlavní práce |
|---|---|---|
| Vedení | `head-marketingu` | priority, rozpočet, rozdělení práce, sjednocení výstupu |
| Plánování | `planovac-kampani` | harmonogram, závislosti, termíny, ruční kalendář |
| Média | `planovac-medii` | rozdělení rozpočtu mezi kanály, mediamix, časování, srovnání ceny za výsledek |
| Monitoring médií | `mediaboard` | vyhodnocení zmínek z nástroje Mediaboard (dosah, tonalita, témata), krizové signály, nastavení klíčových slov |
| Televize | `tv-specialista` | plán TV, spoty, regulace |
| Rádio | `radio-specialista` | plán rádia, scénáře spotů |
| Venkovní reklama | `ooh-specialista` | billboardy, MHD, místa, termíny, regulace |
| Placené vyhledávání | `ppc-specialista` | Google Ads, Sklik, Microsoft, struktura a rozpočty |
| Srovnávače | `zbozove-srovnavace` | Heureka, Zboží.cz, Google Shopping, feedy |
| Web | `web-kampane` | landing pages, bannery na HP, CRO, mobil |
| Sociální sítě | `facebook-specialista`, `instagram-specialista`, `linkedin-specialista` | organika i placená reklama, obsahový plán |
| Newsletter | `newsletter-specialista` | e-mailové kampaně, segmenty, testy, doručitelnost |
| SMS | `sms-specialista` | SMS kampaně, souhlasy, znění |
| PR | `pr-specialista` | tiskové zprávy, partnerství, krize |
| Grafika | `grafik` | briefy, kontrola grafiky, formáty |
| Texty | `copywriter` | texty podle značky, jazykové verze |
| Data | `datovy-analytik` | analýza výsledků, reporty, doporučení |
| Měření | `mereni-a-tracking` | tracking, UTM, atribuce, konverze |
| Konkurence | `monitoring-konkurence` | sledování konkurence, nabídky, kampaně |

## Co agenti smí
- Čtou soubory v repozitáři a veřejný web. Vybraní čtou i Google Disk, Tabulky a Kalendář.
- **Nikdo nemá Gmail, ani zápis na Disk, do Tabulek nebo do Basecampu.** E-maily čte a koncepty píše hlavní session s ochranou dat, ne agenti.
- Co agent potřebuje navíc, dáš mu v zadání. Úprava oprávnění je v hlavičce `tools:` v jeho souboru.

## Co kontrolovat
- Žádný agent neví nic o skutečných číslech, dokud je nedostane. Čísla, slevy a termíny jsou vždy `[doplnit]`.
- Pravidla kanálů pro erotické zboží a kondomy se mění: agent má povinnost je ověřit a uvést odkaz. Ty je před spuštěním zkontroluj.
- Překlady (CZ, SK, HU, RO, SI, HR, BG) jsou návrhy, ověř je rodilým mluvčím.
