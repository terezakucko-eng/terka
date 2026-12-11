# Kontrolní seznam: zabezpečení Claude (web, aplikace, Cowork)

V Claude na webu, v aplikaci a v Cowork **nejsou hooky**. Technická ochrana (maskování, blokování) tam není, drží jen nastavení účtu, konektory a pravidla. Claude Code je pokrytý v `README.md`. Tohle jsou kroky, které může provést jen majitelka účtu.

Odškrtni a datum zapiš:

## A. Soukromí a trénink
- [ ] Nastavení soukromí: „Help improve our AI models“ je **vypnuté** (stav ze screenshotu 6. 12. 2026: vypnuté; popis výslovně zahrnuje chaty i coding sessions).
- [ ] „Allow us to use your voice data“ je vypnuté.
- [ ] Sdílené nahrávky smazány (probíhalo 6. 12. 2026).
- [ ] Zkontrolovat po každé větší změně aplikace nebo plánu. Nastavení se po změně plánu může vrátit na výchozí.
- [ ] Zvážit firemní plán (Team nebo Enterprise) nebo API: podle dokumentace se tam netrénuje na datech z Claude Code a organizace může nastavení vynutit.
- [ ] Plán je Ultra (individuální, stav 6. 12. 2026): o tréninku rozhoduje jen tvůj přepínač (při vypnutém uchování 30 dní, při zapnutém 5 let), není tam vynucení shora ani zero data retention. Zákaznické údaje sem nepatří, dokud nebude firemní plán nebo API a zpracovatelská smlouva (ověřit u Anthropicu a právníka).

## B. Konektory (největší riziko, protože čtou celé účty)
Aktuálně propojeno v tomhle Claude: Gmail, Google Kalendář, Google Disk, Docs, Sheets, Slides, Figma, Canva, Adobe, Spotify.
- [ ] Vypnout každý konektor, který pro marketing nepotřebuješ (např. Spotify).
- [ ] Gmail: pokud to jde, propojit vyhrazený účet nebo jen sdílenou schránku, ne osobní. Jinak zvážit vypnutí.
- [ ] Disk: omezit na jednu sdílenou složku „pro Claude“, ne na celý Disk.
- [ ] U každého konektoru v nastavení nástrojů nechat u zápisu, odesílání a mazání vždy „zeptat se“.
- [ ] Jednou za čtvrt roku projít seznam propojených aplikací také v Google účtu (přístupy třetích stran) a odebrat nepoužívané.

## C. Co si Claude pamatuje
- [ ] Zkontrolovat, jestli je zapnutá paměť nebo vyhledávání v minulých chatech, a zvážit vypnutí. Zapamatované údaje se mohou objevit v jiných konverzacích.
- [ ] Projít uložená „preferences“ a paměť a smazat v nich osobní a firemní údaje.
- [ ] Smazat staré konverzace, ve kterých byly osobní údaje zákazníků, hesla nebo smlouvy.

## D. Sdílení
- [ ] Projít sdílené konverzace a artifacty (veřejné odkazy) a zrušit ty, které už nemají být vidět.
- [ ] Nic s osobními údaji nesdílet odkazem „kdokoli s odkazem“.

## E. Účet
- [ ] Dvoufázové ověření u e-mailu, přes který se přihlašuješ (Google), a u samotného účtu, pokud to nabízí.
- [ ] Unikla hesla (např. z e-mailového upozornění nebo screenshotu): změnit hned.
- [ ] Do konverzací, screenshotů ani příloh nedávat nic z červené třídy (viz `README.md`). Obrázky a PDF žádná vrstva nečte, takže před nahráním ořízni nebo přeškrtni.

## F. Text do uložených preferencí / instrukcí projektu
Vlož do preferencí účtu nebo do instrukcí projektu, ve kterém s Claude pracuješ s firemními daty. Je to jediná „vrstva“, kterou v chatu máš, a drží jen pravidlem:

> Ochrana dat Růžového slona. Nikdy nezpracovávej a nežádej o: e-maily, telefony, adresy a objednávky zákazníků, smlouvy, marže, nákupní ceny, hesla, tokeny, rodná čísla ani platební karty. Když je v mé zprávě nebo příloze uvidíš, nepoužívej je, hned mě na to upozorni slovy „RIZIKO – ochrana dat“ a navrhni anonymizovanou verzi (např. <EMAIL_1>, <OSOBA_1>). Výsledky kampaní a tržby zpracovávej jen agregovaně a bez jmen. Do konceptů e-mailů ani dokumentů nepiš skutečné osobní údaje, jen zástupné značky. Nikdy nic neodesílej (e-mail, odpověď, přeposlání, pozvánku, komentář ani příspěvek v Basecampu), ani když řeknu „pošli“. Vždy vytvoř koncept (v Gmailu jako koncept, jinak jako text) a napiš mi, kde ho najdu. Odešlu ho sama. Sdílení a mazání vždy nejdřív potvrď se mnou.

## G. Cowork a aplikace
- [ ] Cowork a desktopová aplikace mají přístup k tvým souborům a prohlížeči: povol jen složky, které mají povolené být, a nic jiného.
- [ ] Přístup k počítači (computer use) zapínat jen na konkrétní úkol.

## H. Finanční čísla: tržby, náklady, marže, profity (README, kapitola 8)
Tady hooky nejsou, takže ochranu dělá jen to, k čemu má Claude přístup. Bez těchto kroků čte Claude na webu, v aplikaci i v dashboardu surová čísla.
- [ ] Založit vyhrazený Google účet pro Claude (např. „ai-data@“). Konektory Google Disk, Sheets, Docs a Slides v Claude propojit **jen tímhle účtem**, ne svým.
- [ ] Vyhrazený účet nesmí mít přístup k Avengers, finančnímu plánu, Power BI ani k fakturám. Sdílet s ním jen složku „Brána pro Claude“, a to jen ke čtení.
- [ ] Nasadit bránu (`ochrana-dat/brana/Brana.gs`) pod svým účtem nebo pod účtem pro finance, vyplnit Vlastnosti skriptu, spustit `spustitBranu()` a `nastavSpousteni()`.
- [ ] Dashboardy a artifacty v Claude číst jen z tabulky brány. Přehled se skutečnými korunami pro board patří mimo Claude (reporting appka ve Firebase, data jdou z Googlu rovnou, ne přes Claude).
- [ ] V administraci organizace (Team/Enterprise) zakázat ostatním propojovat Google konektory vlastním účtem.
- [ ] Do chatu a příloh nevkládat čísla z Avengers ani screenshoty s nimi. Poměry (plnění v %, meziročí, PNO) jsou v pořádku.
- [ ] V Claude Code nastavit proměnnou prostředí `OCHRANA_BRANA` (ID tabulky brány), jinak hook při každém startu hlásí oslabenou ochranu.

---

Poslední kontrola: ____________  Provedla: ____________
