# Publikační plán

Plán kampaní a publikací pro Růžový Slon, Kondomshop a Flagranti. Nahrazuje starou appku na
rs-publikacni-plan.netlify.app.

- **Kalendář**: měsíc s publikacemi a akcemi z ročního plánu. Klik na den přidá publikaci,
  publikace jde přetáhnout na jiný den (a hned vrátit tlačítkem „Vrátit“).
- **Přehled akce a publikace**: klik na akci nebo publikaci (v Kalendáři, v „Co jde ven“, v Roce
  i v Seznamu) otevře přehled jen ke čtení: stav, termín, typ nebo kanály, domény po značkách,
  prodejny, dárek / benefit, informace nebo popis, odkazy (Basecamp, soupis produktů, rodný list,
  grafika, SMS) a u akce její publikace. Odkazy i adresy v textu se otevírají v novém panelu,
  klikací je jen to, co začíná `http://` nebo `https://`. Do úpravy vede tužka: v přehledu
  (nahoře a tlačítko „Upravit“), na konci řádku v Seznamu a na počítači i na akci či publikaci
  v Kalendáři, když na ni najedeš myší. Odkaz s `open=` (sdílený nebo z exportu) otevře přehled.
  Přehled je v `src/components/ItemDetail.tsx`, domény a odkazy v `src/lib/itemDetail.ts`.
- **Rok**: roční timeline. Roční plán po typech akcí, značkách nebo doménách, publikace po kanálech.
- **Vrstvy** (v Kalendáři a v Roce): tlačítkem „Vrstvy“ se k plánu a významným dnům dají přidat
  státní svátky v CZ, SK, HU, RO, SI, HR a BG (počítané v `src/lib/publicHolidays.ts`, bez přesunů
  volna a jednorázových volných dnů), aktivity z Marketingového plánu a akce konkurence. Nové vrstvy
  jsou jen ke čtení a ve výchozím stavu vypnuté. Volba se pamatuje v prohlížeči a je v adrese
  (`vrstvy=`). Vrstvy z Marketingového plánu čtou jeho Google Tabulku, až když je někdo zapne, a
  jen když je tabulka v záložce Marketingový plán připojená.
- **Seznam**: totéž jako tabulka po měsících, s exportem pro Excel.
- **Prodejny**: publikaci i akci jde přiřadit ke kamenným prodejnám Růžového slona; filtr v levém
  panelu a v ročním přehledu řádky po prodejnách.
- **Šablony publikací**: co který tým zadává pořád stejně (kanály, domény, prodejny, délka). V nové
  publikaci se vyberou jedním kliknutím, appka si u každého pamatuje naposledy použitou (v prohlížeči)
  a rovnou ji předvyplní. Šablony jsou společné pro tým (`plan_settings/templates`), spravují se
  v Nastavení nebo se uloží přímo z formuláře publikace.
- **Nápověda po najetí myší**: tlačítka „+ Publikace“ a „+ Akce“, přepínač Roční plán / Publikace
  a otazník v záhlaví obou formulářů vysvětlí rozdíl mezi akcí a publikací (texty v `src/lib/help.ts`).
  Na telefonu se otazník otevře ťuknutím.
- **Odkazy** (Basecamp, soupis produktů, rodný list, grafika, SMS) u akce i publikace: vyplněné pole má
  vedle sebe „Otevřít“, v seznamu jsou odkazy jako štítky. Nabízí se jen webové adresy (`isWebLink`).
- **Náklady kampaně**: u akce z ročního plánu řádky „částka, za co, štítek Brand / Performance,
  přímý / vedlejší náklad“. Přímý náklad platí kampaň sama za to, aby se dostala k lidem (média,
  honoráře, kredit v reklamních systémech), vedlejší je všechno kolem (výroba spotu, grafika, tisk,
  překlady, licence). Starší náklady bez tohoto údaje se počítají jako přímé. Správci financí mají
  u nákladů tlačítko **Přidat z faktur**: nabídne schválené faktury z finančního plánu kolem termínu
  kampaně (ty, které v popisu zmiňují její název, jsou první), jde v nich hledat a štítek i druh
  nákladu se odhadne z rozpočtové řádky. Částka se do kampaně zkopíruje a jde upravit; u faktury je
  vidět, jestli už ji má jiná akce. Ve finančním plánu se nic nemění.
  Součty (přímé, vedlejší, Brand, Performance) jsou vidět ve formuláři, v seznamu, v dashboardu
  i v exportu do CSV.
- **Vyhodnocení kampaně**: jakmile kampaň skončí, nahoře v appce se objeví upozornění „čekají na
  vyhodnocení“ (60 dní od konce, dokud není zaškrtnuté „Vyhodnoceno“). Kampaň, která se vyhodnocovat
  nebude, má v detailu volbu „Nevyhodnocovat“: appka na ni neupozorní a v seznamu i v dashboardu má
  štítek „Bez vyhodnocení“. V detailu akce je seznam
  „Jaká data dodat“ sestavený podle kanálů publikací, které ke kampani patří (navázané publikace;
  když žádná navázaná není, ty, které během kampaně běžely ve stejných zemích), pole pro výsledky
  (tržby, objednávky, návštěvy, zhlédnutí) a z nich spočítané PNO, cena za návštěvu, cena za
  zhlédnutí, průměrná objednávka a konverze. Logika je v `src/lib/finance.ts`.
- **Dashboard**: období nahoře platí pro celou stránku. Jde vybrat měsíc (šipkami až do měsíce,
  který právě běží; ten se počítá z denních čísel do posledního započteného dne), „Od ledna“ nebo
  „Vlastní“ období od–do ze dnů, které mají denní čísla. Pod ním hlavní čísla s meziročním
  srovnáním (tržby, objednávky, návštěvy, konverze, průměrná objednávka; za celé měsíce i náklady
  na reklamu, PNO a cena za návštěvu), jeden graf s přepínačem „Dny / Měsíce“ a výběrem metriky
  (po dnech „Nasčítaně / Po dnech“ a u tržeb plán a loňsko „Pondělí na pondělí / Datum na datum“),
  kanály, náklady Brand / Performance proti plánu (finanční plán „Plán FP“ i marketingový
  „Plán MKT“) a kampaně z plánu. Kanály i náklady má i běžící měsíc: kanály z denního přehledu
  k poslednímu započtenému dni, náklady jako „Zatím“ (schválené faktury a útrata v reklamních
  systémech) proti oběma plánům. U vlastního období kanály a náklady nejsou; stránka to napíše
  a nabídne poslední celý měsíc. Výběr trhu, období a metriky
  je v adrese stránky. Výpočty jsou v `src/lib/metrics.ts`, grafy v `src/components/charts.tsx`.
- **Report**: měsíční marketingový report na jedné stránce, připravený k tisku na A4 (tlačítko
  „Vytisknout / uložit PDF“; do tisku nejde menu ani ovládání a barvy jsou vždy světlé). Měsíc
  a trhy sdílí s dashboardem a jsou v adrese (`?v=report&dm=2026-11&trh=…`), výchozí je poslední
  celý měsíc. Obsah: shrnutí s hlavními čísly proti plánu a loňsku a s větami „Jak měsíc dopadl“,
  plnění plánu za měsíc a od ledna, rozklad meziroční změny tržeb (návštěvy → konverze → průměrná
  objednávka, vždy v tomto pořadí), kanály, Brand a Performance, trhy, kampaně měsíce, počty
  publikací, komentář (Co se stalo / Proč / Co dál) a příloha s denními tržbami a slovníčkem.
  Čísla bere ze stejných výpočtů jako dashboard (`src/lib/metrics.ts`); co je navíc (věty, rozklad
  změny tržeb, výběr plánu nákladů), je v `src/lib/report.ts`, grafy v
  `src/components/reportCharts.tsx`, tisk v `src/components/report.css`. Vidí ho jen lidé
  s přístupem k penězům.
- **Marketingový plán**: klik na aktivitu (v kalendáři, v týdenním přehledu na telefonu i
  v seznamu) otevře přehled jen ke čtení: termín, kanál, značky a země, odpovědný, sleva, kód
  ke zkopírování, popis a odkazy (Basecamp, Disk, grafika, rodný list, Targito), které se
  otevírají v novém panelu. Klikací je jen to, co začíná `http://` nebo `https://`. Do úpravy
  vede tužka: na řádku v týdenním přehledu a v seznamu, nebo tlačítko „Upravit“ v přehledu.
  Přehled je v `src/marketing/ui/Detail.tsx`, texty a odkazy v `src/marketing/lib/detail.ts`.
- **Konkurence**: samostatná položka v hlavním menu (`?v=konkurence`), dřív záložka uvnitř
  Marketingového plánu. Čte stejnou Google Tabulku, takže se při přepnutí nenačítá znovu.
  Staré odkazy `?v=marketing#konkurence` vedou na novou stránku.
  Panel „Objednávky e-shopů“ bere měsíční počty z listů zkušebních objednávek CZ a SK tabulky
  „Sledování konkurence“. Ukazuje graf (počet nebo meziroční změna) a tabulku: poslední měsíc a
  období od ledna proti stejnému období loni. Naše e-shopy (Růžový slon, Kondomshop, Flagranti)
  jsou sečtené jako „Naše skupina“ a stojí proti konkurenci celkem. Výpočty jsou
  v `src/marketing/lib/competitorReport.ts`.
- **Kdo vidí peníze**: náklady, výsledky a dashboard vidí jen lidé ze seznamu v Nastavení
  (`plan_access/finance`), ne celá firma. Hlídají to pravidla ve Firestore.
- **Nastavení**: seznamy domén, kanálů, prodejen a typů akcí, šablony publikací, významné dny na
  další rok, přístup k penězům, import ze staré appky a záloha.

Filtry (značka, země, kanál, hledání) i otevřený záznam jsou v adrese stránky, takže jde poslat
odkaz třeba přímo na „Kondomshop, únor 2027“ nebo na konkrétní publikaci.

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
- Kolekce: `plan_akce` (roční plán), `plan_publikace`, `plan_settings`. Staré kolekce `campaigns` a
  `yearlyPlans` zůstávají, jak byly, dokud stará appka běží.
- Peníze jsou zvlášť, aby je pravidla mohla schovat: `plan_finance/{id akce}` (náklady, výsledky,
  vyhodnocení), `plan_access/finance` (`admins` a `viewers`, e-maily malými písmeny; dokud dokument
  neexistuje, nevidí peníze nikdo, první verzi je potřeba založit ručně), `plan_metrics` a
  `plan_invoices` (schválené faktury po letech; čtou je jen správci financí, zapisuje ranní úloha).
- Data dashboardu (`plan_metrics`) appka jen čte, nepočítá je ani neupravuje. Pět dokumentů `meta`,
  `months`, `channels`, `costs` a `days` (každý s polem `json` jako text a s `updatedAt`) nese data,
  šestý `status` říká, jak dopadlo poslední automatické obnovení a sedmý `campaigns` nese výsledky
  kampaní spočítané z denních dat (`AutoResults` v `src/lib/finance.ts`). Tvar dat popisuje
  `src/lib/metrics.ts` (`Metrics`). Číst je smí lidé s přístupem k penězům, zapisovat jen správci.
  Každé ráno je obnovuje úloha ze `scripts/dashboard` (viz *Automatické obnovení dat dashboardu*).
  Repozitář je veřejný: zdrojové tabulky, odkazy na ně ani čísla z nich do něj nepatří.
- Export do Google tabulky (`plan_export/state`: kam se zapisuje a jak dopadl poslední běh) zapisuje
  jen úloha, která exportuje, číst ho smí správci. Viz *Export do Google tabulky*.
- Komentář k měsíčnímu reportu je v `plan_reports/{měsíc}__{výběr trhů}` (například
  `2026-11__eshopy`; pole `what`, `why`, `next`, `updatedAt`, `updatedBy`). Číst i psát ho smí lidé
  s přístupem k penězům. V záloze z Nastavení zatím není.
- Stav (V přípravě / Ke spuštění / Aktivní / Ukončená) se počítá z data. Ručně se nastavuje jen
  „Vše připraveno“.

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
3. **Data**: přihlásit se → Nastavení → *Import ze staré appky* → Importovat. Pak *Významné dny*
   → 2027 → Přidat. Import jde pustit znovu, nic nezdvojí.

Na Netlify jde appka nasadit taky (`netlify.toml`, Base directory `publikacni-plan`); pak je
potřeba přidat její adresu do Authentication → Settings → Authorized domains.

Po přechodu na nový plán přepnout v `firestore.rules` staré kolekce na „jen čtení pro tým“
(návod je přímo v souboru) a pravidla znovu nasadit.

### Víc firemních domén

Když se má přihlašovat i jiná doména (např. `kondomshop.cz`), přidej ji na obě místa:
- `firestore.rules`: `matches('.*@(ruzovyslon[.]cz|kondomshop[.]cz)$')`
- při buildu: `VITE_ALLOWED_DOMAINS=ruzovyslon.cz,kondomshop.cz`

## Automatické obnovení dat dashboardu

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
  `runningThrough`. Dashboard ho u běžícího měsíce píše
  a meziroční srovnání kanálů neukazuje.
- **Denní čísla**: den se počítá, až když je jeho snímek aspoň dva dny starý (do té doby dobíhají
  faktury). Zobrazuje se měsíc posledního takového dne a dva měsíce před ním, pokud je log má od 1. dne.
  Ke každému dni se ukládají loňské tržby stejného dne v týdnu (o 364 dní dřív) i stejného data
  (29. únor se srovnává s 28.), dashboard mezi nimi přepíná.
- **Náklady**: list `Náklady_MKT_<rok>` finančního plánu, každý rok ze svého listu, řádky nad
  `MKT TOTAL` se štítkem Brand / Performance / Ostatní. Projekty pod `MKT TOTAL` se nepočítají.
  Ke každému měsíci se bere skutečnost, plán z finančního plánu (v dashboardu „Plán FP“, vedený po
  účtech za celou firmu) a marketingový plán (sloupec „MKT plán“, v dashboardu „Plán MKT“, vedený
  po řádcích). Položka, kterou finanční plán nevyplňuje, tak má aspoň plán marketingový.
  Objednané brandové kampaně (TV, rádio, billboardy, CLV) a plán SMS jsou v tabulce ve sloupci
  „MKT plán“ daného měsíce, schválené faktury ve „Skutečnosti“; odtud je dashboard bere i pro měsíc,
  který ještě běží. K němu úloha navíc ukládá útratu z reklamních systémů od začátku měsíce
  (pole `spend`, z listu `RRRR_MM Kanály výpočet` denního přehledu: Google Ads, Sklik, srovnávače,
  affiliate, SMS, e-mailing) a dashboard u každé položky ukáže vyšší z obou čísel.

- **Faktury ke kampaním**: list `Schválené FA…` finančního plánu (rozpočtová řádka, číslo dokladu,
  dodavatel, popis, datum plnění, částka bez DPH, měsíc a rok zaúčtování). Úloha ukládá letošní a
  loňské řádky do `plan_invoices/<rok>`, dobropisy a řádky bez částky vynechá. Doklad rozdělený na
  víc řádků nebo měsíců má každou část zvlášť. Když list chybí nebo vypadá jinak, faktury se
  přeskočí a dashboard se obnoví normálně. Úloha nikdy nepřiřazuje faktury ke kampaním sama: to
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
ukáže v detailu kampaně, v seznamu, v exportu a na dashboardu, dokud ve vyhodnocení nikdo nevyplní
tržby, objednávky nebo návštěvy ručně. Od té chvíle se počítá jen s ručními čísly (aby se ručně
zadané tržby nedělily objednávkami celého e-shopu) a denní čísla zůstanou u polí pro srovnání.

Čísla kampaně zůstanou uložená, i když její dny z denního přehledu časem zmizí. Když se v plánu
změní data nebo domény kampaně, stará čísla přestanou platit a při dalším běhu se spočítají znovu,
pokud na ty dny denní data ještě dosáhnou. Smazaná kampaň o svá čísla přijde.

### Kdy úloha nic nepřepíše

Tabulky jsou cizí pracovní soubory, proto úloha všechno hledá podle popisků a při pochybnosti
skončí, než aby hádala. Data v dashboardu pak zůstanou, jak byla, a dashboard nahoře ukáže, co se
nepovedlo. Stane se to, když:

- některá tabulka není robotovi nasdílená nebo se nedá stáhnout, nebo je složka se zdrojem prázdná,
- chybí list nebo sloupec, který úloha čte, nebo řádky nákladů nesedí na součet v tabulce,
- nová data vypadají podezřele proti uloženým: datum by se vrátilo zpět, zmizela by část historie,
  tržby uzavřených měsíců by se změnily o víc než 3 %, náklady minulých let o víc než 5 % nebo by
  ubyla desetina řádků.

Když je velká změna správně (třeba oprava ve zdroji), pusť úlohu ručně se zaškrtnutým *force*.
Dashboard upozorní i na to, když se úloha dva dny neozvala: GitHub plánované úlohy ve veřejném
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

## Export do Google tabulky

Aby plán mohly číst i nástroje, které se do appky přihlásit neumí, přepisuje se dvakrát denně
(kolem 6:00 a 13:00 našeho času) do Google tabulky. Správci v Nastavení vidí, jak dopadl poslední
běh, a mají tam odkaz na tabulku.

- **Listy**: *Akce* a *Publikace* (jeden řádek na položku, seřazené podle data od) a *Stav exportu*
  (čas, počty, chyby). Každý export listy přepíše celé; jiné listy v tabulce nechá být.
- **Všechno je text**: data jako `RRRR-MM-DD`, domény, kanály a prodejny oddělené čárkou, časy
  úprav v pražském čase. Poslední sloupec je odkaz, který položku otevře v appce.
- **Peníze se neexportují**: úloha čte jen `plan_akce` a `plan_publikace`.
- Když se plán nepodaří přečíst, tabulka zůstane, jak byla, a chyba se zapíše do *Stav exportu*
  a do Nastavení.

Exportuje úloha GitHub Actions **publikacni-plan export do tabulky**
(`.github/workflows/export-publikacni-plan.yml`, kód ve `scripts/export/`). Projekt je na bezplatném
tarifu Firebase, kde plánovač ani funkce na serveru nejsou, proto to dělá GitHub:

- **Kdy**: krátce před 6:00 a 13:00. Spouští ho Google Apps Script (viz *Spouštění z Google Apps
  Scriptu*), protože vlastní plánované běhy GitHub zpožďuje o hodiny nebo vynechá. Časy v souboru
  úlohy zůstávají jako záloha. Kdy export opravdu proběhl, je v listu *Stav exportu* a v Nastavení.
- **Ručně**: GitHub → Actions → *publikacni-plan export do tabulky* → *Run workflow* (odkaz je
  i v Nastavení appky). Potřebuje přístup do repozitáře. Tlačítko přímo v appce není: bez serveru
  ho nemá kdo obsloužit.
- **Pod kým zapisuje**: pod servisním účtem, jehož klíč má GitHub v tajné hodnotě
  `FIREBASE_SERVICE_ACCOUNT` (stejný klíč jako úloha dashboardu). Klíč není v repozitáři a ve
  výpisu úlohy se neobjeví. Tabulka je s tím účtem nasdílená jako editor.
- Když běh selže, úloha skončí červeně a GitHub pošle e-mail tomu, kdo ji naposledy upravil.

### Nastavení (jednou)

1. Google Cloud console → APIs & Services → Library → **Google Sheets API** → Enable (v projektu
   Firebase, kam patří servisní účet).
2. Založit tabulku a **nasdílet ji servisnímu účtu jako editor** (jeho adresa je v klíči, pole
   `client_email`).
3. Do Firestore zapsat, kam se exportuje: dokument `plan_export/state`, pole `sheet` = odkaz na
   tabulku (nebo její ID). Z appky to nejde, dokument smí měnit jen úloha.
4. Tajná hodnota `FIREBASE_SERVICE_ACCOUNT` v repozitáři (viz *Automatické obnovení dat dashboardu*).
   Bez ní se úloha přeskočí.

Odkaz na tabulku ani její ID do repozitáře nepatří. Repozitář i výpis úlohy jsou veřejné: úloha
vypisuje jen to, jak běh dopadl a kolik položek zapsala.

## Spouštění z Google Apps Scriptu

GitHub plánované běhy zpožďuje o hodiny, nebo je vůbec nespustí (5. 12. 2026 neproběhl ani jeden).
Export a data dashboardu proto v pevný čas spouští skript `scripts/apps-script/spoustec.gs` v Google
Apps Scriptu. Ten jen řekne GitHubu „spusť úlohu“, nic nečte ani nezapisuje.

| Úloha | Kdy (pražský čas, ± 15 minut) |
|---|---|
| Export do tabulky | 5:45 a 12:45 |
| Data dashboardu | 7:30, 10:30 a 14:30 |

Export spuštěný skriptem pošle `planovane=true`, takže se v appce i v listu *Stav exportu* ukáže
jako automatický.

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
   V GitHubu → Actions musí naskočit oba běhy.
6. Vybrat funkci `nastavitCasovace` → Spustit. V levém menu *Spouštěče* (budík) má být pět časovačů.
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

Export jde zkusit proti emulátoru: `npm --prefix scripts/export ci`, `npm --prefix scripts/export run build`
a `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node scripts/export/lib/main.js`. S proměnnou
`SHEETS_API_URL` (jen s emulátorem) volá místo Googlu zadanou adresu.

Ukázka bez Firebase (bez přihlášení, data jen v prohlížeči) jako jeden HTML soubor:

```
npm run build:demo                                        # prázdná ukázka
npx vite build --mode demo --outDir dist-demo && node scripts/bundle-demo.mjs export-stare-appky.json
```

Třetí argument `bundle-demo.mjs` je soubor s daty dashboardu (stejný tvar jako `Metrics`); ukázka
pak má i dashboard. Soubor se skutečnými čísly nech jen u sebe, nikam ho nenahrávej.

Kontroly: `npm run lint`, `npm run typecheck`, `npm test` (logika: data, stavy, převod starých dat,
významné dny, náklady a vyhodnocení, výpočty dashboardu, řádky a zápis exportu do tabulky), `npm run test:rules` (pravidla ve Firestore proti emulátoru)
a `npm run test:dashboard` (úloha, která obnovuje data dashboardu; potřebuje Python a `scripts/dashboard/requirements.txt`).
