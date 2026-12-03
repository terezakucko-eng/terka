# Publikační plán

Plán kampaní a publikací pro Růžový Slon, Kondomshop a Flagranti. Nahrazuje starou appku na
rs-publikacni-plan.netlify.app.

- **Kalendář**: měsíc s publikacemi a akcemi z ročního plánu. Klik na den přidá publikaci,
  publikace jde přetáhnout na jiný den (a hned vrátit tlačítkem „Vrátit“).
- **Rok**: roční timeline. Roční plán po typech akcí, značkách nebo doménách, publikace po kanálech.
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
- **Nastavení**: seznamy domén, kanálů, prodejen a typů akcí, šablony publikací, významné dny na
  další rok, import ze staré appky a záloha.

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
  v `src/config.ts`); na telefonu se přihlašuje přesměrováním celé stránky, na počítači v okně.
  Když běží přihlášení na jiné adrese než appka, iPhone ho v půlce ztratí („missing initial state“).
- Kolekce: `plan_akce` (roční plán), `plan_publikace`, `plan_settings`. Staré kolekce `campaigns` a
  `yearlyPlans` zůstávají, jak byly, dokud stará appka běží.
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
     `FIREBASE_SERVICE_ACCOUNT` (JSON klíč servisního účtu s rolemi *Firebase Hosting Admin*
     a *Firebase Rules Admin*); workflow `deploy-publikacni-plan.yml` pak nasazuje sám.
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

## Vývoj

```
npm ci
npm run emulators        # Firebase emulátory (potřebuje Javu)
npm run dev:emulators    # appka proti emulátorům, s testovacím přihlášením
```

Ukázka bez Firebase (bez přihlášení, data jen v prohlížeči) jako jeden HTML soubor:

```
npm run build:demo                                        # prázdná ukázka
npx vite build --mode demo --outDir dist-demo && node scripts/bundle-demo.mjs export-stare-appky.json
```

Kontroly: `npm run lint`, `npm run typecheck`, `npm test` (logika: data, stavy, převod starých dat,
významné dny) a `npm run test:rules` (pravidla ve Firestore proti emulátoru).
