# Růžový slon – paměť pro Claude

Odpovídej Tereze česky. Pravidla značky a texty: `brand-radce/CLAUDE.md`. Kontrola grafiky: skill `kontrola-grafiky`.

## Maskot slon (visualbook, aktualizováno 30. 11. 2026)

Zdroj: https://ruzovyslon.visualbook.pro/graficke-prvky a /strategie-znacky. Platí přednostně před starším textem v `brand-radce/`.
- Oficiální označení je jen „slon“. Slovo „džin“ je zakázané ve všech materiálech (i v popiscích a názvech souborů pro tým).
- Používáme jen oficiální SVG z visualbooku: „Slon v základní variantě“ (`spravna_var.svg`) a „Slon s pomůckou“ (`spravna_var_2.svg`), obě s lampou. Pózu, chobot ani tělo neupravujeme a nic mu nepřidáváme (dárek na chobot, kuličky na pás apod.). Rekvizity (dárek, pomůcka) jen jako samostatné prvky vedle něj.
- **Kouř jen tam, kde je lampa.** Bez lampy kouř nezobrazujeme. Kouř nikdy za hlavu ani uši.
- Max. jeden slon na výstup. Nikdy není hlavním hrdinou, doplňuje sdělení (dárky, plnění přání). Lampa patří ke sdělením o plnění přání.
- Brand kódy jsou nově 13 (mj. 3 Maskot: Slon, 7 Metoda: Testování, 8 Důkaz: Recenze).

## Fotky do galerie produktu na ruzovyslon.cz

**Mobile first: 85 % návštěv je z telefonu (Tereza, 30. 11. 2026).** Hlavní sada fotek je proto mobilní.

### Mobil (hlavní formát)
- Mobilní web má novou galerii (v7, `/assets/frontend/images/product-gallery-fe/<popup|main|mobile>/<id>/<id>M-NNN-<hash>.webp`). U AkuWand jsou v ní fotky série „M“ (`10328M-000` až `-016`), AI fotka má v názvu `-AI-`.
- **Formát: na výšku 2 : 3, 1066 × 1600 px** (varianty popup 919 × 1380, main 550w, mobile 400w). Platí pro všechny typy: produkt bez pozadí (průhledné, produkt na ~95 % výšky, na střed), infografiky, lifestyle.
- Okna na telefonu (šířka 390 px): detail produktu 358 × 330 (výška vždy 330, fotka 2 : 3 má 220 × 330), galerie na celou obrazovku 390 × 458 (fotka 2 : 3 má 305 × 458).
- Písmo v infografice v podkladu 1066 px aspoň ~75 px (v detailu na mobilu ~15 px).

### Počítač (stará galerie, 15 % návštěv)
Změřeno přímo na webu 30. 11. 2026 (stránka AkuWand Next Gen). Web fotky neořezává, jen je zmenší, aby se vešly do okna.

| Zobrazení | Okno na webu (CSS px) | Varianta na CDN | Max. rozměr souboru |
|---|---|---|---|
| Počítač – hlavní fotka v detailu | 650 × 560 (při šířce 1366 px: 727 × 560), fotka ale nejvýš 650 × 464 | `detail` | 1400 × 1000 |
| Počítač – zvětšená galerie (lupa) | 950 × 690 (menší notebook 950 × 470) | `detail-popup` | **1900 × 1380** |

Varianty: `https://cdn.ruzovyslon.cz/content/images/product/<varianta>/<id>.png|jpg`. V galerii se soubor zobrazuje na polovinu (ostré na retině). V detailu srcset hlásí `1400w` při `sizes 650px`, proto je fotka zmenšená na 46 % a nikdy nevyplní celou výšku 560.

Jak dělat fotky pro počítač (doplňková sada vedle mobilní):
- **Produkt bez pozadí**: průhledné PNG oříznuté těsně kolem produktu (okraj pár px), výška 1380 px. Tak to má e-shop i u jiných produktů (AkuWand 280 × 1380). Produkt je pak v obou oknech největší.
- **Infografiky a lifestyle**: **1900 × 1380** (≈ 1,38 : 1). Vyplní obě okna na počítači. Na e-shopu jsou i lifestyle fotky 1900 × 1267 (3 : 2) a 920 × 1380 (2 : 3).
- **Čtverec nedělat**: na počítači je o čtvrtinu užší (detail 464 × 464, galerie 690 × 690).
- Nahrávat v plném rozměru, CDN nezvětšuje. Menší soubor je v galerii měkký.

### Obojí
- AI fotky: vodoznak „AI“ v pusince v rohu jen tam, kde je člověk. Bez člověka bez vodoznaku, jen „AI“ v názvu souboru.

## Kondomshop (kondomshop.cz, kondomshop.sk)

- AI obrázky s člověkem: jen jemný nápis „AI“ v rohu, **bez pusinky** (pusinka patří Růžovému slonovi). Skutečné fotky z fotobanky štítek „AI“ nemají.
- Bannery na úvodní stránku: desktop 1350 × 480, mobil 599 × 767, CZ a SK (na SK hranice v eurech).
- Vizuál: tmavě fialové až modré pozadí (#1F0F36 → #0B1240), magenta #E000B5 / #AE0289 (tlačítko), modrá #4182E3, žlutá #FFCD35. Nadpisy Montserrat 800, text Roboto. Maskot je 3D kondom v brýlích.
