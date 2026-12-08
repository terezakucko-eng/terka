# Jak spravovat web OCTOPUSH – i bez Clauda

Návod pro Terezu (a pro každého, kdo jí s webem bude pomáhat). Technické podrobnosti jsou
v [README.md](README.md), tady je to hlavní lidsky.

## Nejdůležitější: web na Claudovi nezávisí

Claude je jen „programátor na zavolání“. Web běží úplně sám:

- **kód** (jak web vypadá a co umí) je uložený na **GitHubu**,
- **Vercel** z něj web staví a ukazuje ho na adrese **www.octopush.fit**,
- **data** (klienti, rezervace, platby, texty webu, fotky z administrace) jsou v databázi **Neon**.

Kdyby Claude zítra skončil, web dál jede, rezervace fungují a platby chodí. Chyběl by jen
pomocník na **změny kódu** – a toho jde nahradit (viz níže).

## Kde co je

| Co | Služba | Kam se přihlásit | K čemu |
|---|---|---|---|
| Kód webu | GitHub | [github.com/terezakucko-eng/terka](https://github.com/terezakucko-eng/terka), složka `fitness-studio` | originál celého webu s historií všech změn |
| Hosting | Vercel | [vercel.com](https://vercel.com) → tým **tereza-ja** → projekt **fitness-studio** | nasazení, doména, logy, **klíče a hesla** (Settings → Environment Variables) |
| Databáze | Neon | připojená ve Vercelu (Storage), nebo [console.neon.tech](https://console.neon.tech) | data webu, obnova do určitého bodu v čase |
| E-maily | Resend | [resend.com](https://resend.com) | odesílání e-mailů z webu (potvrzení, newsletter) |
| Platby kartou | Stripe | [dashboard.stripe.com](https://dashboard.stripe.com) | jen pokud jsou platby kartou zapnuté |
| SMS | SMSbrána.cz / BulkGate | jejich administrace | jen pokud se SMS posílají |
| Doména `octopush.fit` | registrátor, u kterého byla doména koupena | – | prodlužování domény, DNS záznamy |

Které služby web opravdu používá, poznáš ve Vercelu: **Settings → Environment Variables**.
Co tam má vyplněný klíč (např. `RESEND_API_KEY`, `STRIPE_SECRET_KEY`), to se používá.

## Co jde v administraci bez programování

Na webu přihlášený admin vidí tlačítko **Upravit tuto stránku**. V **Administraci**:

- **Obsah webu** – všechny texty a fotky webu, akční lišta a pop-up (i naplánované dopředu),
  obchodní podmínky, GDPR, kontakty. Tučné písmo: `**takhle**`.
- **Typy lekcí** – názvy, popisy, výhody, „Víš, že…?“, fotky, ceny lekcí.
- **Rozvrh**, **Masáže**, **Ceník**, **Klienti**, **Platby**, **Poukazy**, **Pošli to dál**,
  **Aktuality**, **Recenze**, **Zprávy** (newsletter, SMS), **Statistiky**.
- **Nastavení** – pravidla studia, e-maily, obrázky, import klientů a **Zálohy dat**.

Většina běžné práce (texty, ceny, rozvrh, akce) tedy programátora vůbec nepotřebuje.

## Když je potřeba změnit kód

**1. Jiný AI pomocník.** Repozitář je běžný projekt, umí s ním pracovat i jiní AI programátoři
(např. GitHub Copilot, OpenAI Codex, Cursor). Stačí mu napsat: *„Repozitář
terezakucko-eng/terka, web je ve složce fitness-studio. Přečti si README.md, SPRAVA-WEBU.md
a KOMUNIKACE.md a dodržuj pravidla níže.“*

**2. Programátor.** Web je postavený na rozšířených technologiích (Next.js, React, PostgreSQL,
Drizzle, Tailwind CSS) – hledej „Next.js vývojář“. Hesla nikomu neposílej, místo toho ho pozvi:
GitHub → repozitář → Settings → Collaborators, Vercel → tým → Members. Po skončení spolupráce
přístup zase odeber.

**3. Drobný překlep v kódu.** Na GitHubu jde soubor upravit přímo v prohlížeči (tužka) a uložit
(„Commit changes“). Vercel web sám nasadí za pár minut. Texty se ale skoro vždy mění
v administraci, ne v kódu.

## Pravidla pro každého, kdo do kódu sahá

- Každá změna jde přes **vlastní větev a pull request**. Na GitHubu musí projít testy (zelená
  fajfka). **Slučuje Tereza.**
- Repozitář je **veřejný**: žádné klíče, hesla ani osobní údaje klientů do něj nepatří.
  Klíče jsou jen ve Vercelu.
- Změny dat a obsahu (texty, ceny, nastavení) se dělají **migracemi** ve složce `drizzle/`.
  **Pozor:** i náhled pull requestu na Vercelu spouští migrace na **ostré databázi** – migrace
  musí být bezpečné, opakovatelné a nesmí rozbít starou verzi webu. Vrací se novou migrací.
- Když nový obsah potřebuje nový kód (např. tučné písmo `**`), jde **nejdřív kód** (samostatný
  pull request, sloučit), **pak obsah**.
- Před odesláním: `npm test`, `npm run typecheck`, `npm run lint`.
- Tón textů na webu: [KOMUNIKACE.md](KOMUNIKACE.md) (tykáme, hvězdou je každý, kdo přijde, žádný tlak).
- Hromadné e-maily a notifikace klientům se nikdy neodesílají bez Terezina kliknutí.

## Zálohy

- **Kód:** je na GitHubu. Pro jistotu si občas stáhni zip: GitHub → Code → Download ZIP.
- **Data:** web si každý týden dělá zálohu sám, ale ukládá ji do té samé databáze. Proto si ji
  **jednou za měsíc stáhni** na svůj disk: Administrace → **Nastavení → Zálohy dat →
  Zálohovat teď → Stáhnout**. Když od posledního stažení uplyne měsíc, připomene se to na
  Přehledu v administraci. Soubor obsahuje osobní údaje klientů – nikomu ho neposílej.
- Fotky nahrané přes administraci v týdenní záloze nejsou (jen jejich popis) – jsou jen
  v databázi. Neon umí databázi vrátit do bodu v čase (podle tarifu hodiny až dny zpět).
- **Klíče a hesla** z Vercelu (Settings → Environment Variables) měj opsané ve správci hesel.

## Kdyby bylo potřeba odejít z Vercelu

Web umí běžet i na vlastním malém serveru (~170 Kč měsíčně) včetně databáze a nočních záloh.
Postup je v [README.md](README.md), kapitola *Ostrý provoz nejlevněji – vlastní server*.

## Udělej teď, dokud je všechno v pořádku

- [ ] Na GitHubu, Vercelu, Neonu, Resendu (a Stripe) zapnout **dvoufázové ověření** a záložní
      kódy uložit do správce hesel.
- [ ] Do správce hesel opsat hodnoty klíčů z Vercelu (Settings → Environment Variables).
- [ ] Zapsat si, **u koho je doména `octopush.fit`** a kdy se prodlužuje.
- [ ] Stáhnout zálohu dat a zip kódu na vlastní disk.
- [ ] Tenhle návod mít i mimo počítač (vytisknout nebo uložit na disk).
