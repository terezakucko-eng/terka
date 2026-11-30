# Růžový slon – paměť pro Claude

Odpovídej Tereze česky. Pravidla značky a texty: `brand-radce/CLAUDE.md`. Kontrola grafiky: skill `kontrola-grafiky`.

## Fotky do galerie produktu na ruzovyslon.cz

Změřeno přímo na webu 30. 11. 2026 (stránka AkuWand Next Gen). Web fotky neořezává, jen je zmenší, aby se vešly do okna.

| Zobrazení | Okno na webu (CSS px) | Varianta na CDN | Max. rozměr souboru |
|---|---|---|---|
| Počítač – hlavní fotka v detailu | 650 × 560 (při šířce 1366 px: 727 × 560), fotka ale nejvýš 650 × 464 | `detail` | 1400 × 1000 |
| Počítač – zvětšená galerie (lupa) | 950 × 690 (menší notebook 950 × 470) | `detail-popup` | **1900 × 1380** |
| Mobil – detail | 358 × 330 | `xl` | – |
| Mobil – galerie | 330 × 527 (na výšku) | `detail-popup` | 1900 × 1380 |

Varianty: `https://cdn.ruzovyslon.cz/content/images/product/<varianta>/<id>.png|jpg`. V galerii se soubor zobrazuje na polovinu (ostré na retině). V detailu srcset hlásí `1400w` při `sizes 650px`, proto je fotka zmenšená na 46 % a nikdy nevyplní celou výšku 560.

Jak dělat fotky:
- **Produkt bez pozadí**: průhledné PNG oříznuté těsně kolem produktu (okraj pár px), výška 1380 px. Tak to má e-shop i u jiných produktů (AkuWand 280 × 1380). Produkt je pak největší ve všech zobrazeních, i na mobilu.
- **Infografiky a lifestyle**: **1900 × 1380** (≈ 1,38 : 1). Vyplní obě okna na počítači. Na e-shopu jsou i lifestyle fotky 1900 × 1267 (3 : 2) a 920 × 1380 (2 : 3).
- **Čtverec nedělat**: na počítači je o čtvrtinu užší (detail 464 × 464, galerie 690 × 690), větší je jen na mobilu.
- Nahrávat v plném rozměru, CDN nezvětšuje. Menší soubor je v galerii měkký.
- Písmo v infografice v podkladu 1900 px aspoň ~80 px, aby bylo na mobilu (šířka 358 px) čitelné (~16 px).
- AI fotky: vodoznak „AI“ v pusince v rohu jen tam, kde je člověk. Bez člověka bez vodoznaku, jen „AI“ v názvu souboru.
