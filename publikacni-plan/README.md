# Publikační plán

Plán kampaní a publikací pro Růžový Slon, Kondomshop a Flagranti. Nahrazuje starou appku na
rs-publikacni-plan.netlify.app.

**Plán se píše přímo v appce.** Appka zná jen **publikace**: newsletter, IG post, banner, SMS,
ale i kampaň nebo významný den. Co bylo dřív „akce“, je teď publikace s kanálem ze skupiny
**Kampaně**. Google Tabulka „Publikační plán“, ve které plán byl 6. 12. 2026, zůstala jako archiv;
do appky se z ní plán jednou přenese (viz *Přenos z tabulky*). Na běžnou práci stačí přihlášení
firemním účtem, Google Tabulky se připojovat nemusí (na iPadu se otevře jen jedno okno Googlu).

- **Nová publikace** (tlačítko v menu, nad kalendářem a „+“ nahoře na telefonu) otevře formulář:
  Název, Od, Do, Kanály (po skupinách), Domény (klik na značku vybere všechny její země), Prodejny,
  Popis, Odkazy (Basecamp, Soupis produktů, Rodný list, Grafika, Nastavení SMS), Vše připraveno a
  lidem ze seznamu pro peníze i **Náklady bez DPH** (Brand, Performance, z toho vedlejší, za co).
  Povinné jsou název, obě data a aspoň jeden kanál. Kód: `src/components/PublikaceForm.tsx`.
- **Kampaně**: publikace s kanálem ze skupiny Kampaně (Hlavní kampaň, Sekundární kampaň, Vendor,
  Kupon do objednávek…) jsou v kalendáři pruh nad ostatním plánem. Publikace s kanálem **Významný
  den** se ukáže v záhlaví dne; filtry značek, zemí, prodejen a kanálů ji neschovají, jen hledání.
  Kanály ve skupině Kampaně jde měnit v Nastavení (`CAMPAIGN_GROUP` a `campaignChannels`
  v `src/lib/model.ts`).
- **Přehled publikace**: klik otevře přehled jen ke čtení: stav, termín, kanály, domény po značkách,
  prodejny, popis, odkazy a u kampaní náklady. **Tužka** (v přehledu a na počítači i na publikaci
  v kalendáři po najetí myší) a tlačítko Upravit otevřou formulář. Ve formuláři je Smazat, Duplikovat
  (bez nákladů a bez „Vše připraveno“) a zkopírování odkazu. Odkaz s `open=p:<id>` otevře přehled;
  starý odkaz na akci (`open=a:<id>`) otevře publikaci, která z ní vznikla. Kód:
  `src/components/ItemDetail.tsx`, `src/lib/itemDetail.ts`.
- **Kalendář**: měsíc s publikacemi, vpravo „Co jde ven“ na 14 dní. Přepínačem **Měsíc / Rok** se
  přepne na roční timeline po kanálech, skupinách kanálů, značkách, doménách nebo prodejnách. V Roce
  je v záhlaví součet nákladů publikací, které v tom roce začínají (jen pro seznam pro peníze).
- **Vrstvy** (v Kalendáři i v Roce): kampaně a publikace, významné dny a státní svátky v CZ, SK, HU,
  RO, SI, HR a BG (počítané v `src/lib/publicHolidays.ts`). Svátky jsou jen ke čtení a ve výchozím
  stavu vypnuté; volba se pamatuje v prohlížeči a je v adrese (`vrstvy=`).
- **Co sledujeme** (placená média): u kanálů TV, Rádio, Billboardy a Kino má formulář část *Co
  sledujeme*: od koho podklady (firma nebo agentura, ne jméno člověka), u každé metriky **plán** a
  **skutečnost** (text i s jednotkami, třeba „45 %“) a zaškrtávátko **Podklady dorazily**. Které
  metriky a jaké podklady si vyžádat, se nastavuje v Nastavení → *Co sledujeme* (výchozí podle
  post-buy analýzy mediální agentury: zásah, TRP/GRP, frekvence, afinita, počet spotů; u billboardů
  plochy a kontakty, u kina projekce a návštěvnost). Peníze (cena za bod, cena za tisíc) tu nejsou,
  patří do nákladů. Přehled publikace ukáže plán proti skutečnosti a tlačítko **Zkopírovat žádost o
  podklady** (text do e-mailu dodavateli, appka nic neodesílá).
- **Čeká na podklady** (vedle kalendáře, nad „Právě běží“): publikace na sledovaném kanálu, které
  skončily a nemají skutečnost u všech metrik ani zaškrtnuté „Podklady dorazily“. U každé je, od koho
  podklady chtít a co chybí. Sleduje se od prosince 2026 (`TRACKING_SINCE`), starší publikace se
  nehlásí. Celoroční nákupy je dobré zapsat po měsících, ať se podklady chtějí každý měsíc. Kód:
  `src/lib/tracking.ts`, karta v `src/components/SettingsView.tsx`.
- **Náklady vidí a zapisují jen lidé ze seznamu pro peníze** (Nastavení → Kdo vidí peníze). Ostatním
  je appka neukáže a Firestore jim je ani nevydá (pravidla `plan_costs` ve `firestore.rules`).
- **Nastavení**: *Seznamy* (kanály po skupinách, domény, prodejny; odebraná položka u starších
  publikací zůstane, jen nepůjde vybrat znovu), *Co sledujeme*, *Kdo vidí peníze* (mění jen správci seznamu) a
  *Přenést plán z tabulky* (jen správci seznamu pro peníze; dokud seznam správce nemá, kdokoli z týmu).
  Kód: `src/components/SettingsView.tsx`.
- **Avengers** (`?v=avengers`, jen lidé ze seznamu pro peníze): denní přehled trhů a kanálů v sekcích
  s targetem, runrate a % targetu, doporučení z dat a vysvětlení „proč“. Čte denní tabulku Avengers
  v prohlížeči pod přihlášeným člověkem (stejně jako Konkurence), v ukázce se nenačítá. Kód:
  `src/avengers/`.
- **Konkurence** (`?v=konkurence`, celý tým): report akcí konkurence (shrnutí, co dělali loni
  v příštích týdnech, slevy, podíl hlasu, objednávky e-shopů CZ a SK proti naší skupině) a ruční
  zápisy. Čte list Konkurence v tabulce *Marketingový plán – data* a starší tabulky *Sledování
  konkurence*; tlačítko **Zapsat akci konkurence** zapíše řádek do tabulky Marketingového plánu.
  Kód: `src/marketing/` (stránka Marketingový plán v něm zůstala, ale appka ji neukazuje).
- Avengers a Konkurence se vrátily 8. 12. 2026 ve stavu z 5. 12. 2026 (Tereza: „jak jsme měli“).
  Testovací data Avengers mají v ochraně dat výjimku, kterou Tereza schválila (`ochrana-dat/README.md`, Výjimky).
- **Co v appce už není**: samostatné akce (jsou z nich publikace s kanálem ze skupiny Kampaně),
  přetahování v kalendáři, Seznam s exportem do CSV, šablony publikací, záloha, „Přidat z faktur“,
  export plánu do tabulky, skript *Plán do appky*; dřív i dashboard, měsíční report a
  vyhodnocení kampaní; Marketingový plán a jeho vrstvy v kalendáři (Marketingový plán, Konkurence). Staré
  odkazy (`?v=seznam`, `?v=dashboard`, `?v=marketing`…) otevřou kalendář. Co kde bylo a jak to
  vrátit: `docs/dalsi-appka.md`.

- **Filtr Kanály** je po skupinách (Newsletter a SMS, Web a e-shop, Instagram, Výkon a partneři,
  Offline, Kampaně, Ostatní). Zaškrtávátko u skupiny označí nebo zruší celou skupinu najednou, šipka
  ukáže jednotlivé kanály, částečně vybraná skupina má pomlčku a počet („7 z 8“). **Označit vše**
  vybere všechny kanály (pak jde pár odškrtnout), **Zrušit** výběr smaže. Nic nevybraného = vidět je
  všechno.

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
- **Data jsou ve Firestore**: `plan_publikace` (publikace; číst a psát smí každý přihlášený
  s ověřeným e-mailem firemní domény), `plan_costs` (náklady, id dokumentu = id publikace; jen seznam
  pro peníze), `plan_settings/lists` (seznamy), `plan_settings/tracking` (co který kanál sleduje a
  jaké podklady si vyžádat; dokud ho nikdo neuloží, platí výchozí `DEFAULT_TRACKING` v
  `src/lib/model.ts`; přenos z tabulky na něj nesahá), `plan_settings/import` (kdy a kdo naposledy přenesl
  plán z tabulky, jen počty) a `plan_access/finance` (seznam pro peníze: `admins`, `viewers`; mění ho
  jen správci). Appka je čte živě, změna od kolegy se ukáže hned, a pamatuje si je v prohlížeči
  (`src/data/firebase.ts`, `src/data/store.ts`).
- **Google Tabulku** appka čte jen při přenosu plánu, v prohlížeči pod účtem přihlášeného člověka
  (`src/data/planSheet.ts`, převod buněk v `src/lib/sheetPlan.ts` a `src/lib/importSheet.ts`). Proto
  jen tehdy chce „Připojit Google Tabulky“. ID tabulky je `PLAN_SHEET_ID` v `src/data/planSheet.ts`;
  není tajné, obsah chrání sdílení.
- Kolekce z dřívějška (`plan_akce`, `plan_finance`, `plan_metrics`, `plan_invoices`, `plan_export`,
  `plan_reports`, staré `campaigns` a `yearlyPlans`) zůstaly beze změny i s pravidly. `plan_akce`
  a `plan_finance` jsou ve stavu ze 6. 12. 2026 a appka je už nečte. Data dashboardu (`plan_metrics`)
  dál obnovuje ranní úloha ze `scripts/dashboard` (viz *Automatické obnovení dat dashboardu*) pro
  další appku. Repozitář je veřejný: zdrojové tabulky, odkazy na ně ani čísla z nich do něj nepatří.
- Stav (V přípravě / Ke spuštění / Aktivní / Ukončená) se počítá z data. Ručně se nastavuje jen
  „Vše připraveno“ ve formuláři.

## Spuštění (jednou)

Appka běží na **Firebase Hosting** ve stejném projektu jako data:
**https://publikacni-plan.web.app**. Tahle adresa je pro přihlášení povolená automaticky.

Kroky 1 a 2 jsou hotové. Secret `FIREBASE_SERVICE_ACCOUNT` je nastavený, appka i pravidla se
tedy po každé změně v `main` nasadí samy (workflow `deploy-publikacni-plan.yml`).

1. **Google přihlášení**: Firebase console → projekt *publikacni-plan* → Authentication →
   Sign-in method → Google → Enable.
2. **Nasazení appky i pravidel** (`firestore.rules`, firemní doména `ruzovyslon.cz`):
   - ručně z počítače: `npx firebase-tools@14 login` a pak `npm run deploy`,
   - nebo automaticky po každé změně v `main`: v GitHubu nastavit secret
     `FIREBASE_SERVICE_ACCOUNT` (JSON klíč servisního účtu `firebase-adminsdk…` s přidanými rolemi
     *Firebase Rules Admin* a *Service Usage Viewer*; jiný servisní účet potřebuje i *Firebase
     Hosting Admin*); workflow `deploy-publikacni-plan.yml` pak nasazuje sám.
3. **Data**: plán je ve Firestore. Po nasazení verze se zápisem v appce ho správce seznamu pro peníze
   jednou přenese z Google Tabulky (viz *Přenos z tabulky*).

Na Netlify jde appka nasadit taky (`netlify.toml`, Base directory `publikacni-plan`); pak je
potřeba přidat její adresu do Authentication → Settings → Authorized domains.

Po přechodu na nový plán přepnout v `firestore.rules` staré kolekce na „jen čtení pro tým“
(návod je přímo v souboru) a pravidla znovu nasadit.

### Víc firemních domén

Když se má přihlašovat i jiná doména (např. `kondomshop.cz`), přidej ji na obě místa:
- `firestore.rules`: `matches('.*@(ruzovyslon[.]cz|kondomshop[.]cz)$')`
- při buildu: `VITE_ALLOWED_DOMAINS=ruzovyslon.cz,kondomshop.cz`

## Přenos z tabulky (jednou)

Od 6. 12. 2026 se plán krátce psal do Google Tabulky „Publikační plán“. Do appky ho jednou přenese
správce seznamu pro peníze (jen on přenese i náklady):

1. Na počítači otevřete appku → **Nastavení** → *Přenést plán z tabulky* → **Načíst tabulku**.
   Appka se jednou zeptá na přístup ke Google Tabulkám (okno Googlu).
2. Appka napíše, kolik publikací a akcí v tabulce je a kolik akcí má náklady, a vypíše řádky, které
   se nepřenesou (chybí název nebo datum Od, datum není datum, Do je dřív než Od). Opravte je
   v tabulce a dejte **Načíst znovu**.
3. **Přenést do appky**. Z listu Publikace vzniknou publikace. Z listu Akce taky publikace, s kanálem
   podle typu akce (Hlavní kampaň, Vendor, Významný den…); typy se přidají do skupiny Kampaně.
   Dárek / benefit a Informace se zapíšou do popisu, náklady k publikaci. Seznamy (kanály se
   skupinami, domény, prodejny) se převezmou z listu Seznamy. ID zůstanou, takže staré odkazy
   platí; když má publikace stejné ID jako akce, dostane předponu `P-`. Název delší než 300 znaků
   se zkrátí (víc Firestore nepřijme).
4. Publikace, které v tabulce nejsou, se z appky smažou. Přenos jde zopakovat, ale přepíše, co se
   mezitím zapsalo v appce. Proto ho udělejte jen jednou, hned po nasazení, a pak pište jen v appce.
   Tabulka zůstane beze změny jako archiv; skript *Plán do appky* nastavovat nemusíte.

Kód: `importFromSheet` v `src/lib/importSheet.ts`, zápis `importPlan` v `src/data/store.ts`.

## Automatické obnovení dat dashboardu

Appka dashboard už neukazuje (viz `docs/dalsi-appka.md`), úloha ale běží dál a připravuje data pro
další appku. Pozor: kampaně čte z `plan_akce` ve Firestore, kde je plán ve stavu z 6. 12. 2026.
Kampaně jsou teď publikace v `plan_publikace` s kanálem ze skupiny Kampaně (`plan_settings/lists`)
a náklady v `plan_costs`; úlohu je na to potřeba přepsat, až se bude stavět další appka.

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
nečte ani nezapisuje. Export plánu do tabulky, který skript dřív spouštěl taky, už není.
Kdo má skript nastavený ze dřívějška, vloží do projektu novou verzi a spustí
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

Ukázka bez Firebase (bez přihlášení, s vymyšleným plánem z `src/data/planExample.ts`; co se
v ní zapíše, zůstane jen do obnovení stránky) jako jeden HTML soubor: `npm run build:demo` →
`dist-demo/ukazka.html`.

Kontroly: `npm run lint`, `npm run typecheck`, `npm test` (logika: přenos plánu z tabulky, data,
stavy, kampaně a významné dny ve filtrech, náklady, svátky v kalendáři), `npm run test:rules` (pravidla ve
Firestore proti emulátoru) a `npm run test:dashboard` (úloha, která obnovuje data dashboardu; potřebuje
Python a `scripts/dashboard/requirements.txt`).
