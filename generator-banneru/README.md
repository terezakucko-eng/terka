# Generátor bannerů 2.0

Nová verze appky na bannery (stará je na branchi `claude/ad-banner-generator-j05m5k`, PR #7).
Statická webová appka bez build kroku: `index.html`, CSS a JavaScript, kreslí na `<canvas>`.

Zveřejněno i jako Artifact: https://claude.ai/artifact/4PgN2SXH3KNUFMa128n7Qh

## Co je nového oproti verzi 1

- **Visualbook Slon 4.0**: Inter Tight 800 a Roboto, barvy Růžová #DC004E a Tmavá #240A49 s odstíny.
  Pozadí jen z „🎨 Colors › Doporučené kombinace“ (10 kombinací, výchozí Gradient Fuchsiová).
- **Zamčená mřížka HP** (počítač 1350 × 480, mobil 599 × 767) podle adventního banneru 2026.
  Texty i tlačítko jsou vždy na stejném místě. Nadpis se láme, nezmenšuje; podnadpis je 56 px pod posledním řádkem nadpisu.
- **PPC formáty z Figma šablony** „Růžový slon – PPC bannery“ › 2026_08 Volný prostor pro návrh
  (Heureka, Sklik, Affil, sociální sítě). Boxy nadpisu, tlačítka, loga, pusinky a rozmazané pusinky jsou ze šablony
  (`js/ppc-sablony.js`), produkty se umístí automaticky mimo text.
- **Ke každé kampani** Firmy.cz 900 × 600 (jen CZ, bez textu a loga) a Google Firmy 1080 × 608 (úplně bez textu).
- **Heureka boční branding** 330 × 1000 s bezpečnou zónou 160 × 800 u obsahu, export do 150 kB.
- **Pusinka se slevou** podle šablony (SLEVA, číslo, %), plochá, bez stínu; posouvá se tažením.
- **Oficiální slon** (s lampou) jako volitelný prvek, max. jeden. Kondomshop má maskota a žluté kolečko.
- **Kontrola pravidel**: slovo „džin“, „loni/letos“, tlačítko „CHCI …“, zmenšený nadpis, pusinka zakrytá produkty nebo textem,
  scéna přes tlačítko, story a mobil hranice. Totéž je v `kontrola.txt` uvnitř ZIPu.
- **Export ZIP** po složkách (HP, Firmy.cz, Google Firmy, Heureka, Sklik…), soubory podle zvyklostí
  (`<kampan>-firmy-cz-900x600.png`, `google_cover_ruzovyslon_<kampan>.png`). Formáty s limitem se zmenší do JPG.

## Spuštění

```bash
cd generator-banneru
python3 -m http.server 8080   # otevři http://localhost:8080
```

## Kde co upravit

- `js/data.js` – barevné kombinace, jazyky, formáty a mřížka (účaří v px).
- `js/ppc-sablony.js` – boxy z Figma PPC šablony.
- `js/render.js` – kreslení banneru a kontrola rozložení.
- `js/app.js` – ovládání, galerie, kontrola textů, export.

Odhad k ověření: HP malý 390 × 200 má podle pravidel jen tlačítko, písmo nadpisu je odhad (formát je ve výchozím stavu vypnutý).
Rozvržení newsletteru a kategorie je převzaté z Flash sale 12/2026.
