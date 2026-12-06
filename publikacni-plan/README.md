# Publikační plán

Plán kampaní a publikací pro Růžový Slon, Kondomshop a Flagranti. Nahrazuje starou appku na
rs-publikacni-plan.netlify.app.

**Plán se píše do Google Tabulky „Publikační plán“, appka ho jen ukazuje** (od 6. 12. 2026). Po
každé změně v tabulce ho skript *Plán do appky* (Google Apps Script) pošle do appky. Appka si ho
načte každou minutu, když je stránka otevřená, a hned, když se k ní člověk vrátí, takže změna je
v appce do dvou minut. Stačí přihlášení firemním účtem, Google Tabulky se v appce připojovat nemusí.
Tlačítko s šipkami vedle „z tabulky v 10:42“ plán načte hned. Když skript neběží, appka čte tabulku
přímo a chce „Připojit Google Tabulky“ (viz *Plán do appky bez připojování*).

- **Tabulka** má tři listy:
  - *Publikace*: jeden řádek na publikaci (newsletter, IG post, banner, SMS). Sloupce Od, Do, Název,
    Kanál, Další kanály, jeden sloupec na značku (Růžový Slon, Kondomshop, Flagranti: země oddělené
    čárkou, nebo „vše“), Akce (název akce z listu Akce), Popis, Připraveno (zaškrtávátko), odkazy
    (Basecamp, Soupis produktů, Rodný list, Grafika, Nastavení SMS), Prodejny a ID.
  - *Akce*: roční plán. Od, Do, Název, Typ, značky, Dárek / benefit, Informace, **náklady**
    (Náklady Brand, Náklady Performance, Z toho vedlejší, vše v Kč bez DPH, a Za co), odkazy,
    Prodejny a ID. Typ „Významný den“ se v kalendáři ukáže v záhlaví dne.
  - *Seznamy*: co se nabízí ve výběrech (typy akcí, kanály, prodejny, značky a země). Nová položka
    se připíše na konec sloupce. Vedle kanálu je *Skupina kanálu* (výběr z nabídky), podle ní se
    kanály seskupí ve filtru. Kanál bez skupiny appka zařadí podle výchozího rozdělení v
    `src/lib/model.ts` (`DEFAULT_CHANNEL_GROUPS`), jinak do Ostatní.
- Sloupce appka hledá podle názvu v prvním řádku, ne podle pořadí: jdou přesouvat, skrývat i přidávat
  vlastní. Povinné jsou jen Od a Název. Do může chybět (publikace je na jeden den). Datum jde psát
  jako `1. 12. 2026` i `1.12.2026`.
- **ID** vyplňuje appka: řádku bez ID ho dopíše (jen když má přihlášený člověk právo tabulku
  upravovat), aby odkaz na položku platil i po seřazení tabulky. Kopie řádku včetně ID dostane nové.
- **Odkazy** (Basecamp, Soupis produktů, Rodný list, Grafika, Nastavení SMS) ukazuje tabulka krátce:
  v buňce je název sloupce a adresa je pod ním jako odkaz. Stačí vložit celou adresu, appka ji při
  dalším načtení sama zkrátí (jen když má přihlášený člověk právo tabulku upravovat; buňku těsně
  před zápisem znovu zkontroluje). Appka čte adresu pod textem (`hyperlinks` v
  `src/google/sheetsRest.ts`, `withLinks` a `longLinks` v `src/lib/sheetPlan.ts`).
- **Řádky k opravě**: co appka nepřečte (chybí název nebo datum Od, datum není datum, Do je dřív
  než Od, akce v listu Akce není), ukáže nad kalendářem s číslem řádku a odkazem rovnou na něj.
- **Kalendář**: měsíc s publikacemi a akcemi, vpravo „Co jde ven“ na 14 dní. Přepínačem **Měsíc /
  Rok** se přepne na roční timeline (roční plán po typech akcí, značkách, doménách nebo prodejnách,
  publikace po kanálech). V Roce jsou v záhlaví součty nákladů akcí, které v tom roce začínají.
- **Přehled akce a publikace**: klik otevře přehled jen ke čtení: stav, termín, typ nebo kanály,
  domény po značkách, prodejny, dárek / benefit, informace nebo popis, odkazy, u akce náklady a její
  publikace. Klikací je jen to, co začíná `http://` nebo `https://`. **Tužka** (v přehledu a na
  počítači i na akci či publikaci v kalendáři po najetí myší) a tlačítko „Upravit v tabulce“ otevřou
  řádek v tabulce. Odkaz s `open=` otevře přehled. Kód: `src/components/ItemDetail.tsx`,
  `src/lib/itemDetail.ts`.
- **+ Publikace** a **+ Akce** (a „+“ nahoře na telefonu) otevřou list v tabulce na prvním volném
  řádku. **Tabulka s plánem** v menu otevře celou tabulku.
- **Vrstvy** (v Kalendáři i v Roce): kampaně a publikace, významné dny a státní svátky v CZ, SK, HU,
  RO, SI, HR a BG (počítané v `src/lib/publicHolidays.ts`). Svátky jsou jen ke čtení a ve výchozím
  stavu vypnuté; volba se pamatuje v prohlížeči a je v adrese (`vrstvy=`).
- **Náklady kampaní vidí všichni**, kdo vidí tabulku s plánem.
- **Co v appce už není** (6. 12. 2026): formuláře, přetahování v kalendáři, Seznam s exportem do CSV,
  Nastavení (seznamy, šablony publikací, přístup k nákladům, import, záloha), „Přidat z faktur“,
  export plánu do tabulky; dřív i dashboard, měsíční report, Avengers, stránka Konkurence
  a vyhodnocení kampaní; Marketingový plán a jeho vrstvy v kalendáři (Marketingový plán, Konkurence).
  Staré odkazy (`?v=seznam`, `?v=nastaveni`, `?v=dashboard`, `?v=marketing`…) otevřou kalendář.
  Co kde bylo a jak to vrátit: `docs/dalsi-appka.md`.

- **Filtr Kanály** je po skupinách (Newsletter a SMS, Web a e-shop, Instagram, Výkon a partneři,
  Offline, Ostatní). Zaškrtávátko u skupiny označí nebo zruší celou skupinu najednou, šipka ukáže
  jednotlivé kanály, částečně vybraná skupina má pomlčku a počet („7 z 8“). **Označit vše** vybere
  všechny kanály (pak jde pár odškrtnout), **Zrušit** výběr smaže. Nic nevybraného = vidět je všechno.

Filtry (značka, země, prodejna, kanál, hledání) i otevřený záznam jsou v adrese stránky, takže jde
poslat odkaz třeba přímo na „Kondomshop, únor 2027“ nebo na konkrétní publikaci.

## Jak to funguje

- Statická React appka (Vite) na Firebase Hosting, data ve Firebase (projekt `publikacni-plan`, Firestore).
  Server ani databázi tu není potřeba spravovat.
- Stránku appky si prohlížeč do mezipaměti neukládá (`no-cache` ve `firebase.json`, platí pro všechny
  adresy kromě `/assets/`), soubory v `/assets/` ano, protože mají v názvu otisk obsahu. Nová verze je
  tak po nasazení vidět hned, i na telefonu. Chybějící soubor v `/assets/` vrací 404, ne stránku appky.
- Přihlášení firemním Google účtem. Kdo smí dovnitř, hlídají **pravidla ve Firestore**
  (`firestore.rules`), ne jen appka.
  Přihlašovací stránky Firebase (`/__/auth/…`) běží na stejné adrese jako appka (`authDomainFor`
  v `src/config.ts`); na počítači se přihlašuje v okně Firebase.
- Na telefonu a tabletu se přihlašuje v **okně Googlu** (Google Identity Services, `src/google/gis.ts`).
  Dřív tu bylo přesměrování celé stránky přes přihlašovací stránky Firebase, jenže iPhone a iPad
  (Safari i Chrome, 5. 12. 2026) cestou zpátky ztratily rozpracované přihlášení a Firebase ukázal
  svou stránku „missing initial state“. Okno Googlu zůstává celou dobu na Googlu a odpověď (přístupový
  token) předá appce přímo; Firebase se pak přihlásí tímhle tokenem a stejně se připojují i Google
  Tabulky. Okno patří OAuth klientovi projektu (`googleClientId` v `src/config.ts`, veřejný údaj
  jako API klíč), který zná jen adresu `publikacni-plan.web.app`; jinde (náhled, vývoj) zůstává okno
  Firebase. Na Androidu je přesměrování pod tlačítkem přihlášení jako záložní odkaz. Na iPhonu a
  iPadu se nenabízí vůbec (ani dřív zvolené), protože tam končí právě na „missing initial state“
  (`isIos` v `src/google/signInWay.ts`). Kdyby se přesměrování ztratilo i tak,
  appka to při dalším otevření pozná podle značky z odchodu na Google (do 15 minut), napíše to a
  vrátí se k oknu Googlu (`src/google/signInWay.ts`).
- **Plán čte appka z kopie ve Firestore** (dokument `plan_sheet/current`), kterou posílá skript
  *Plán do appky* pod účtem toho, kdo ho nastavil (`scripts/apps-script/plan-do-appky/`, v appce
  `src/data/planRelay.ts`). Kopii smí číst každý přihlášený s ověřeným e-mailem firemní domény
  (pravidla `plan_sheet` ve `firestore.rules`), i když tabulku sdílenou nemá; zapsat ji přes appku
  nesmí nikdo. **Náklady** (sloupce Náklady Brand, Náklady Performance, Z toho vedlejší, Za co v listu
  Akce) jsou ve zvláštním dokumentu `plan_sheet/naklady`, který vidí jen lidé ze seznamu pro peníze
  (`plan_access/finance`, stejně jako `plan_finance`). Ostatním appka náklady neukáže vůbec. Skript
  tabulku čte stejně jako appka a stejně jako ona doplňuje ID a zkracuje odkazy.
- Když kopie chybí nebo je starší než 20 minut (skript přestal běžet), appka čte **tabulku přímo**
  v prohlížeči, pod účtem přihlášeného člověka (`src/data/planSheet.ts`, převod buněk
  v `src/lib/sheetPlan.ts`), a napíše, odkdy skript neposlal nic nového. Pak rozhoduje sdílení
  tabulky a přístup se povoluje tlačítkem „Připojit Google Tabulky“ (platí zhruba hodinu). ID tabulky
  je `PLAN_SHEET_ID` v `src/lib/relay.ts`; není tajné, obsah chrání sdílení.
- Jinak appka Firestore nepoužívá. Kolekce z dřívějška (`plan_akce`, `plan_publikace`, `plan_settings`,
  `plan_finance`, `plan_access`, `plan_metrics`, `plan_invoices`, `plan_export`, `plan_reports`,
  staré `campaigns` a `yearlyPlans`) zůstaly beze změny i s pravidly; plán v nich je ve stavu
  ze 6. 12. 2026, kdy se přenesl do tabulky. Data dashboardu (`plan_metrics`) dál obnovuje ranní
  úloha ze `scripts/dashboard` (viz *Automatické obnovení dat dashboardu*) pro další appku.
  Repozitář je veřejný: zdrojové tabulky, odkazy na ně ani čísla z nich do něj nepatří.
- Stav (V přípravě / Ke spuštění / Aktivní / Ukončená) se počítá z data. Ručně se nastavuje jen
  „Připraveno“ (zaškrtávátko v tabulce).

## Spuštění (jednou)

Appka běží na **Firebase Hosting** ve stejném projektu jako data:
**https://publikacni-plan.web.app**. Tahle adresa je pro přihlášení povolená automaticky.

Stav k 3. 12. 2026: kroky 1 a 2 jsou hotové (Google přihlášení je zapnuté, appka i pravidla jsou
nasazené ručně). Secret pro automatické nasazování zatím nastavený není, další nasazení je tedy
zase ruční.

1. **Google přihlášení**: Firebase console → projekt *publikacni-plan* → Authentication →
   Sign-in method → Google → Enable.
2. **Nasazení appky i pravidel** (`firestore.rules`, firemní doména `ruzovyslon.cz`):
   - ručně z počítače: `npx firebase-tools@14 login` a pak `npm run deploy`,
   - nebo automaticky po každé změně v `main`: v GitHubu nastavit secret
     `FIREBASE_SERVICE_ACCOUNT` (JSON klíč servisního účtu `firebase-adminsdk…` s přidanými rolemi
     *Firebase Rules Admin* a *Service Usage Viewer*; jiný servisní účet potřebuje i *Firebase
     Hosting Admin*); workflow `deploy-publikacni-plan.yml` pak nasazuje sám.
3. **Data**: plán je v Google Tabulce „Publikační plán“ (přenesený z Firestore 6. 12. 2026). Kdo ho
   má psát, musí mít tabulku nasdílenou pro úpravy. Do appky ho posílá skript *Plán do appky*
   (nastavení níže); bez něj ho v appce uvidí jen ti, kdo mají tabulku nasdílenou aspoň pro čtení.

Na Netlify jde appka nasadit taky (`netlify.toml`, Base directory `publikacni-plan`); pak je
potřeba přidat její adresu do Authentication → Settings → Authorized domains.

Po přechodu na nový plán přepnout v `firestore.rules` staré kolekce na „jen čtení pro tým“
(návod je přímo v souboru) a pravidla znovu nasadit.

### Víc firemních domén

Když se má přihlašovat i jiná doména (např. `kondomshop.cz`), přidej ji na obě místa:
- `firestore.rules`: `matches('.*@(ruzovyslon[.]cz|kondomshop[.]cz)$')`
- při buildu: `VITE_ALLOWED_DOMAINS=ruzovyslon.cz,kondomshop.cz`

## Plán do appky bez připojování

Skript *Plán do appky* běží v Google Apps Scriptu pod vaším účtem. Po každé změně v tabulce
a nejpozději každých 5 minut přečte plán, doplní chybějící ID, zkrátí dlouhé odkazy a pošle plán do
Firestore: plán bez nákladů pro celý tým a list Akce s náklady jen pro seznam lidí, kteří smí vidět
peníze (`plan_access/finance`; kdo na něm není, náklady v appce nevidí). Appka si ho odtud bere jen s přihlášením, takže nikdo nemusí „Připojit Google Tabulky“
a na iPadu se při přihlášení otevře jen jedno okno Googlu. Když se v plánu nic nezměnilo, skript
každých 5 minut jen zapíše čas kontroly; podle něj appka pozná, že skript běží.

Zdroj je v `scripts/apps-script/plan-do-appky/` (převod tabulky je společný s appkou,
`src/lib/sheetPlan.ts`). Do Apps Scriptu se vkládá vyrobený soubor
`scripts/apps-script/plan-do-appky.gs` (`npm run build:apps-script`; test hlídá, že odpovídá kódu).

### Nastavení (jednou)

Účet, pod kterým skript poběží, musí smět tabulku upravovat a zapisovat do Firestore projektu
`publikacni-plan`. Vlastník projektu (kdo ho založil) smí obojí; jinému účtu přidejte v Google Cloud
Console → IAM a správa → IAM role *Cloud Datastore User* a *Service Usage Consumer*.

1. **Projekt**: script.google.com → Nový projekt, pojmenujte ho *Plán do appky*. Samostatný projekt,
   ne skript v tabulce.
2. ⚙ Nastavení projektu → zaškrtněte *Zobrazit v editoru soubor manifestu „appsscript.json“*.
3. V Editoru otevřete `appsscript.json` a nahraďte jeho obsah obsahem
   `scripts/apps-script/plan-do-appky.appsscript.json`. Obsah `Kód.gs` (anglicky `Code.gs`) nahraďte
   obsahem `scripts/apps-script/plan-do-appky.gs` (na GitHubu tlačítko *Copy raw file*). Uložte.
4. Nahoře vyberte funkci `odeslat` → Spustit. Google se zeptá na oprávnění (tabulky, Firestore,
   připojení k externí službě, časovače); u hlášky, že aplikace není ověřená, Rozšířené → Přejít na
   projekt. V protokolu má být „Hotovo, plán je v appce“ s počtem řádků.
5. Vyberte funkci `nastavit` → Spustit. V levém menu *Spouštěče* (budík) mají být dva: `poZmene`
   (při změně tabulky) a `kontrola` (každých 5 minut). U obou jde nastavit, ať Google pošle e-mail,
   když spuštění selže.

Po nové verzi skriptu (změna v `plan-do-appky.gs`) stačí znovu vložit `Kód.gs` a uložit.

### Když něco nejde

- Protokol (Spuštění v levém menu) vypíše, co se stalo a co udělat, třeba která role v IAM chybí.
  Píše jen počty řádků, nikdy obsah plánu.
- Když skript 20 minut nic nepošle, appka čte tabulku přímo a napíše, odkdy skript nic neposlal.
  Plán pořád uvidí každý, kdo má tabulku nasdílenou a připojí Google Tabulky.
- `zastavit` smaže oba časovače. Appka se pak po 20 minutách sama vrátí ke čtení tabulky.

## Automatické obnovení dat dashboardu

Appka dashboard už neukazuje (viz `docs/dalsi-appka.md`), úloha ale běží dál a připravuje data pro
další appku. Pozor: kampaně čte z `plan_akce` ve Firestore, kde je plán ve stavu z 6. 12. 2026.
Kampaně zapsané později do tabulky v jejích číslech nejsou; další appka je má brát z tabulky.

Úloha `.github/workflows/dashboard-publikacni-plan.yml` třikrát denně (7:23, 10:23 a 14:23 zimního
času, v létě o hodinu později) stáhne čtyři zdrojové tabulky, spočítá z nich data dashboardu a uloží
je do `plan_metrics`. Při tom spočítá i výsledky kampaní z plánu (viz *Kampaně z denních dat*).
Když se nic nezměnilo, uloží jen čas kontroly. Spustí se i sama hned po sloučení změny ve svém kódu
(`scripts/dashboard/` nebo soubor úlohy), aby data odpovídala novému výpočtu bez čekání na další
plánovaný běh. Jde pustit i ručně: GitHub → Actions → *publikacni-plan dashboard data* → Run workflow.
Plánované časy GitHub nedodržuje, proto úlohu v 7:30, 10:30 a 14:30 spouští Google Apps Script
(viz *Spouštění z Google Apps Scriptu*).

### Nastavení (jednou, na počítači)

1. **Klíč robota**: Firebase console → projekt *publikacni-plan* → ozubené kolo → Project settings →
   Service accounts → *Generate new private key*. Stáhne se soubor JSON. Nikam ho neposílej, nedávej
   ho do chatu ani do repozitáře; patří jen do GitHubu v dalším kroku.
2. **Dvě tajné hodnoty v GitHubu**: repozitář → Settings → Secrets and variables → Actions →
   *New repository secret*:
   - `FIREBASE_SERVICE_ACCOUNT`: celý obsah toho souboru JSON,
   - `DASHBOARD_SOURCES`: odkazy na čtyři tabulky, každý na svém řádku:
     ```
     avengers=https://docs.google.com/spreadsheets/d/…
     finplan=https://docs.google.com/spreadsheets/d/…
     drivers=https://docs.google.com/spreadsheets/d/…
     data=https://docs.google.com/spreadsheets/d/…
     ```
     `avengers` je denní přehled trhů, `finplan` finanční plán marketingu, `drivers` rozpočtový
     model s měsíční historií všech trhů a `data` export z Power BI s kanály.

     Odkaz může vést na tabulku Google, na soubor Excel na Disku, nebo na **složku na Disku**
     (`https://drive.google.com/drive/folders/…`). Ze složky si úloha vezme nejnovější tabulku
     (podle data vytvoření souboru). Hodí se to pro tabulku, kterou robotovi nasdílet nejde: její
     kopie se nahrávají do složky nasdílené robotovi a odkaz v `DASHBOARD_SOURCES` se už nemění.
     Každý zdroj má svoji složku.
3. **Google Drive API**: Google Cloud console → projekt *publikacni-plan* → APIs & Services →
   Library → Google Drive API → Enable.
4. **Sdílení**: každou ze čtyř tabulek (nebo složku s jejími kopiemi) nasdílet jako *Čtenář* na
   e-mail robota. Je v souboru JSON jako `client_email` (`…@publikacni-plan.iam.gserviceaccount.com`).

Stejný klíč použije i úloha, která appku po každé změně v `main` sama nasazuje. Účet robota k tomu
v Google Cloud console (IAM) potřebuje ještě role *Firebase Rules Admin* a *Service Usage Viewer*.

### Co se odkud bere

- **Měsíční tržby, objednávky a návštěvy**: historie všech trhů z rozpočtového modelu (jen do
  měsíce, do kterého model sám uvádí skutečnost; tržby jsou tam jen za zboží). Kde jsou lepší čísla,
  nahradí je: export z Power BI pro Růžový Slon CZ a SK, fakturované tržby uzavřených měsíců
  a loňské dny z denního přehledu. Měsíc, který ještě nikde uzavřený není, se bere z jeho listu
  v denním přehledu, jakmile má i jeho poslední den aspoň dva dny staré číslo.
- **Návštěvy**: odhad všech návštěv z Power BI (sloupec `Estimated` exportu = měřené sessions ×
  koeficient souhlasu s cookies), stejně jako objednávky a tržby (`Orders est`, `Sales est`). Export
  ho má pro Růžový Slon CZ a SK po měsících. Denní přehled a rozpočtový model mají měřené sessions,
  proto se u těchto dvou trhů násobí koeficientem daného měsíce (odhad ÷ měřené z řádku `Total`);
  měsíc, který v exportu ještě není, koeficientem posledního měsíce, který tam je. Ostatní trhy
  zůstávají v měřených návštěvách.
- **Kanály**: celé měsíce z exportu Power BI (Růžový Slon CZ a SK). Měsíc, který v exportu není celý
  (tržby pod 97 % fakturovaných), se z něj vynechá. Měsíce po posledním měsíci z Power BI, hlavně
  ten, který právě běží, se berou z denního přehledu: listy `RRRR_MM Kanály výpočet` (tržby a útrata
  od začátku měsíce, datum „Data k datu“) a `RRRR_MM Kanály vstupy` (měřené návštěvy a objednávky),
  pro všech devět trhů. Kanály se přejmenují na názvy z Power BI (organický brand Google a Seznam
  dohromady jako „Brand organic“), návštěvy se přepočtou koeficientem jako jinde a součet kanálů musí
  sedět na řádek `TOTAL` trhu. Den, ke kterému čísla běžícího měsíce jsou, je v datech jako
  `runningThrough`.
- **Denní čísla**: den se počítá, až když je jeho snímek aspoň dva dny starý (do té doby dobíhají
  faktury). Zobrazuje se měsíc posledního takového dne a dva měsíce před ním, pokud je log má od 1. dne.
  Ke každému dni se ukládají loňské tržby stejného dne v týdnu (o 364 dní dřív) i stejného data
  (29. únor se srovnává s 28.).
- **Náklady**: list `Náklady_MKT_<rok>` finančního plánu, každý rok ze svého listu, řádky nad
  `MKT TOTAL` se štítkem Brand / Performance / Ostatní. Projekty pod `MKT TOTAL` se nepočítají.
  Ke každému měsíci se bere skutečnost, plán z finančního plánu („Plán FP“, vedený po
  účtech za celou firmu) a marketingový plán (sloupec „MKT plán“, „Plán MKT“, vedený
  po řádcích). Položka, kterou finanční plán nevyplňuje, tak má aspoň plán marketingový.
  Objednané brandové kampaně (TV, rádio, billboardy, CLV) a plán SMS jsou v tabulce ve sloupci
  „MKT plán“ daného měsíce, schválené faktury ve „Skutečnosti“; odtud se berou i pro měsíc,
  který ještě běží. K němu úloha navíc ukládá útratu z reklamních systémů od začátku měsíce
  (pole `spend`, z listu `RRRR_MM Kanály výpočet` denního přehledu: Google Ads, Sklik, srovnávače,
  affiliate, SMS, e-mailing); u každé položky platí vyšší z obou čísel.

- **Faktury ke kampaním**: list `Schválené FA…` finančního plánu (rozpočtová řádka, číslo dokladu,
  dodavatel, popis, datum plnění, částka bez DPH, měsíc a rok zaúčtování). Úloha ukládá letošní a
  loňské řádky do `plan_invoices/<rok>`, dobropisy a řádky bez částky vynechá. Doklad rozdělený na
  víc řádků nebo měsíců má každou část zvlášť. Když list chybí nebo vypadá jinak, faktury se
  přeskočí a ostatní data se obnoví normálně. Úloha nikdy nepřiřazuje faktury ke kampaním sama: to
  dělá člověk v okně akce.

Nový měsíc ani nový rok nepotřebují zásah: listy `RRRR_MM Přehled trhů`, `RRRR_MM Křivky targetu`,
`RRRR_MM Kanály výpočet`, `RRRR_MM Kanály vstupy` a `Náklady_MKT_<rok>` si úloha najde podle názvu. Kopie se slovem ZÁLOHA přeskočí.

### Kampaně z denních dat

Úloha si z plánu přečte kampaně (jen typ, data a domény; názvy ani poznámky ne) a ke každé, pro
jejíž všechny dny má denní čísla, spočítá za její domény:

- **tržby** bez DPH, **objednávky** a **návštěvy** za dny kampaně,
- **plán tržeb** na ty dny a **tržby stejných dnů v týdnu před rokem** (o 364 dní dřív).

Je to celý e-shop v zemích kampaně za dobu, kdy běžela, ne jen prodeje přes kampaň. U běžící
kampaně se počítá do posledního dne, který je aspoň dva dny starý. Dny před začátkem denního logu
mají jen tržby (z listu loňských dnů), bez objednávek a návštěv. Doména bez denních dat (Flagranti)
se vynechá a appka to u čísel napíše. Když kampani chybí jediný den, nespočítá se nic.

Výsledek se ukládá do `plan_metrics/campaigns`, odděleně od plánu. **Do plánu ani do ručně
vyplněných nákladů a výsledků (`plan_akce`, `plan_finance`) úloha nikdy nezapisuje.** Appka čísla
teď neukazuje; zůstávají pro další appku. Ručně vyplněné výsledky v `plan_finance` mají přednost
(aby se ručně zadané tržby nedělily objednávkami celého e-shopu).

Čísla kampaně zůstanou uložená, i když její dny z denního přehledu časem zmizí. Když se v plánu
změní data nebo domény kampaně, stará čísla přestanou platit a při dalším běhu se spočítají znovu,
pokud na ty dny denní data ještě dosáhnou. Smazaná kampaň o svá čísla přijde.

### Kdy úloha nic nepřepíše

Tabulky jsou cizí pracovní soubory, proto úloha všechno hledá podle popisků a při pochybnosti
skončí, než aby hádala. Uložená data pak zůstanou, jak byla, a `plan_metrics/status` říká, co se
nepovedlo. Stane se to, když:

- některá tabulka není robotovi nasdílená nebo se nedá stáhnout, nebo je složka se zdrojem prázdná,
- chybí list nebo sloupec, který úloha čte, nebo řádky nákladů nesedí na součet v tabulce,
- nová data vypadají podezřele proti uloženým: datum by se vrátilo zpět, zmizela by část historie,
  tržby uzavřených měsíců by se změnily o víc než 3 %, náklady minulých let o víc než 5 % nebo by
  ubyla desetina řádků.

Když je velká změna správně (třeba oprava ve zdroji), pusť úlohu ručně se zaškrtnutým *force*.
GitHub plánované úlohy ve veřejném
repozitáři po 60 dnech bez změny v repozitáři sám vypne, zapnout jdou zpátky v Actions.

Rozpočtový model má v listu *Legend* větu, do kterého měsíce je historie skutečnost. Kdyby zmizela,
jde měsíc napsat do `DASHBOARD_SOURCES` jako další řádek `historyThrough=2026-10`.

Záznam běhu je veřejný jako celý repozitář. Úloha do něj píše jen data a počty řádků a kampaní,
nikdy čísla z tabulek, názvy souborů, kampaní ani odkazy.

### Spuštění u sebe

```
pip install -r scripts/dashboard/requirements.txt
python3 scripts/dashboard/refresh.py --files avengers=a.xlsx finplan=f.xlsx drivers=d.xlsx data=p.xlsx --no-store --out metrics.json
npm run test:dashboard        # testy úlohy na vymyšlených tabulkách
```

## Spouštění z Google Apps Scriptu

GitHub plánované běhy zpožďuje o hodiny, nebo je vůbec nespustí (5. 12. 2026 neproběhl ani jeden).
Data dashboardu proto v pevný čas (7:30, 10:30 a 14:30 pražského času, ± 15 minut) spouští skript
`scripts/apps-script/spoustec.gs` v Google Apps Scriptu. Ten jen řekne GitHubu „spusť úlohu“, nic
nečte ani nezapisuje. Export plánu do tabulky, který skript dřív spouštěl taky, už není: plán je
přímo v tabulce. Kdo má skript nastavený ze dřívějška, vloží do projektu novou verzi a spustí
`nastavitCasovace` (časovač exportu tím zmizí).

### Nastavení (jednou)

1. **Token na GitHubu**: Settings → Developer settings → Personal access tokens → *Fine-grained
   tokens* → Generate new token. Repository access: *Only select repositories* → `terka`.
   Permissions → Repository permissions → **Actions: Read and write** (nic dalšího). Expiration co
   nejdelší; před vypršením si token obnovte.
2. **Projekt**: script.google.com → Nový projekt, pojmenovat třeba *Spouštěč publikačního plánu*.
   Samostatný projekt, ne skript v tabulce: tabulku vidí i servisní účet a další lidé.
3. Obsah souboru `Kód.gs` (anglicky `Code.gs`) nahradit obsahem `scripts/apps-script/spoustec.gs` a uložit.
4. ⚙ Nastavení projektu → Vlastnosti skriptu → přidat vlastnost `GITHUB_TOKEN` s tokenem z bodu 1.
5. Nahoře vybrat funkci `vyzkouset` → Spustit. Google se zeptá na oprávnění (připojení k externí
   službě a spouštění v čase); u hlášky, že aplikace není ověřená, Rozšířené → Přejít na projekt.
   V GitHubu → Actions musí naskočit běh úlohy dashboardu.
6. Vybrat funkci `nastavitCasovace` → Spustit. V levém menu *Spouštěče* (budík) mají být tři časovače.
   U každého jde nastavit, ať Google pošle e-mail hned, když spuštění selže.

Token zůstává jen ve vlastnostech skriptu, do repozitáře ani do kódu nepatří. Smí jen spouštět úlohy
v tomto repozitáři. Když přestane platit, skript skončí chybou s vysvětlením (Google o ní pošle
e-mail) a stačí vložit nový token do `GITHUB_TOKEN`.

## Vývoj

```
npm ci
npm run emulators        # Firebase emulátory (potřebuje Javu)
npm run dev:emulators    # appka proti emulátorům, s testovacím přihlášením
```

Ukázka bez Firebase a bez Google Tabulky (bez přihlášení, s vymyšleným plánem
z `src/data/planExample.ts`) jako jeden HTML soubor: `npm run build:demo` → `dist-demo/ukazka.html`.

Kontroly: `npm run lint`, `npm run typecheck`, `npm test` (logika: čtení plánu z tabulky a zápis ID,
data, stavy, přehled akce, svátky v kalendáři), `npm run test:rules` (pravidla ve
Firestore proti emulátoru) a `npm run test:dashboard` (úloha, která obnovuje data dashboardu; potřebuje
Python a `scripts/dashboard/requirements.txt`).
