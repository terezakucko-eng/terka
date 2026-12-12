/*
 * Generátor bannerů 2.0 – data: značky, barevné kombinace, jazyky, formáty.
 *
 * Zdroje (session „RS – Brand rádce“, prosinec 2026):
 *  - visualbook ruzovyslon.visualbook.pro (barvy, písma, slon, pusinka)
 *  - Figma „Růžový slon – PPC bannery“: 🎨 Colors › Doporučené kombinace, 2026_08 Volný prostor pro návrh (js/ppc-sablony.js)
 *  - zamčená mřížka HP bannerů podle adventního banneru 2026 (CLAUDE.md v kořeni repa)
 *  - Firmy.cz 900 × 600 jen CZ bez textu, Google Firmy 1080 × 608 úplně bez textu (pravidla Google, ověřeno 2. 12. 2026)
 *  - Heureka boční branding 330 × 1000, bezpečná zóna 160 × 800 u obsahu, max. 150 kB
 *
 * Souřadnice jsou v px výsledného obrázku. Účaří (base) = y spodní hrany písmen bez dotahů.
 */
(function (g) {
  'use strict';

  // Pusinka (oficiální tvar z visualbooku), viewBox 0 0 1484 1000
  const KISS_D = 'M1483.97 500L1069.81 123.455C888.757 -41.1515 595.212 -41.1515 414.133 123.455L0 500L414.164 876.545C595.212 1041.15 888.757 1041.15 1069.84 876.545L1484 500H1483.97Z';

  const RS = {
    ruzova: '#DC004E', tmava: '#240A49', bila: '#FFFFFF', kremova: '#FCEAEA', sekRuzova: '#F29BA8',
    purpurova: '#7E3386', fuchsiova: '#B23291', ruzova20: '#F8CCDC', ruzova10: '#FBE5ED',
    purp10: '#F2EBF3', purp20: '#E5D6E7', purp40: '#CBADCF', fuchs20: '#F0D6E9',
  };

  // Barevné kombinace podle Figma › 🎨 Colors › Doporučené kombinace.
  // grad = gradient „barva 20 vlevo dole → bílá vpravo nahoře“; kiss = barva rozmazané pusinky, ko = její krytí.
  const LIGHT_TEXT = { kick: RS.tmava, h: RS.ruzova, sub: RS.tmava, cta: RS.tmava, ctaText: '#FFFFFF', label: RS.ruzova, labelText: '#FFFFFF', logo: 'barva' };
  const DARK_TEXT = { kick: '#FFFFFF', h: RS.purp10, sub: '#FFFFFF', cta: RS.ruzova, ctaText: '#FFFFFF', label: RS.ruzova, labelText: '#FFFFFF', logo: 'bila' };
  const COMBOS_RS = [
    { id: 'gfuchs', name: 'Gradient Fuchsiová + bílá', bg: RS.fuchs20, grad: true, kiss: '#FFFFFF', ko: 1, t: LIGHT_TEXT, note: 'Tereza 6. 12. 2026: radši než ploché pozadí' },
    { id: 'gprim', name: 'Gradient Primární + bílá', bg: RS.ruzova20, grad: true, kiss: '#FFFFFF', ko: 1, t: LIGHT_TEXT },
    { id: 'gpurp', name: 'Gradient Purpurová + bílá', bg: RS.purp20, grad: true, kiss: '#FFFFFF', ko: 1, t: LIGHT_TEXT },
    { id: 'gkrem', name: 'Gradient Krémová + bílá', bg: RS.kremova, grad: true, kiss: '#FFFFFF', ko: 1, t: LIGHT_TEXT },
    { id: 'gkrem60', name: 'Gradient Krémová + bílá 60 %', bg: RS.kremova, grad: true, kiss: '#FFFFFF', ko: 0.6, t: LIGHT_TEXT, note: 'šablona 2026_08 Volný prostor' },
    { id: 'gfuchs60', name: 'Gradient Fuchsiová + bílá 60 %', bg: RS.fuchs20, grad: true, kiss: '#FFFFFF', ko: 0.6, t: LIGHT_TEXT, note: 'šablona Fotka produktu' },
    { id: 'purp20', name: 'Purpurová 20 + bílá 80 %', bg: RS.purp20, grad: false, kiss: '#FFFFFF', ko: 0.8, t: LIGHT_TEXT, note: 'šablona 2026_06 Vánoce' },
    { id: 'prim20', name: 'Primární 20 + bílá 80 %', bg: RS.ruzova20, grad: false, kiss: '#FFFFFF', ko: 0.8, t: LIGHT_TEXT },
    { id: 'fuchs20', name: 'Fuchsiová 20 + bílá 80 %', bg: RS.fuchs20, grad: false, kiss: '#FFFFFF', ko: 0.8, t: LIGHT_TEXT },
    { id: 'prim10', name: 'Primární 10 + bílá', bg: RS.ruzova10, grad: false, kiss: '#FFFFFF', ko: 1, t: LIGHT_TEXT },
    { id: 'prim10k', name: 'Primární 10 + pusinka Primární 20', bg: RS.ruzova10, grad: false, kiss: RS.ruzova20, ko: 1, t: LIGHT_TEXT },
    { id: 'dark', name: 'Tmavá varianta', bg: RS.tmava, grad: false, kiss: RS.purpurova, ko: 0.6, dark: true, t: DARK_TEXT, note: 'nadpis Purpurová 10, ostatní text bílý, CTA růžové' },
  ];

  // Volby pozadí a rozmazané pusinky (visualbook › Barvy: odstíny 10 a 20, Vzorník gradientů).
  // Přechod: první barva vlevo dole, druhá (světlejší) vpravo nahoře.
  const SW = { bila: '#FFFFFF', kremova: RS.kremova, r10: RS.ruzova10, r20: RS.ruzova20, r40: '#F199B8', p10: RS.purp10, p20: RS.purp20, p40: RS.purp40, f10: '#F7EAF4', f20: RS.fuchs20, f40: '#E0ADD3' };
  const GRADS = [
    ['g-krem', 'Krémová → bílá', SW.kremova, SW.bila], ['g-r20', 'Růžová 20 → bílá', SW.r20, SW.bila],
    ['g-p20', 'Purpurová 20 → bílá', SW.p20, SW.bila], ['g-f20', 'Fuchsiová 20 → bílá', SW.f20, SW.bila],
    ['g-r20-krem', 'Růžová 20 → Krémová', SW.r20, SW.kremova], ['g-p20-r20', 'Purpurová 20 → Růžová 20', SW.p20, SW.r20],
    ['g-f20-krem', 'Fuchsiová 20 → Krémová', SW.f20, SW.kremova],
  ].map(([id, name, c, c2]) => ({ id, name, c, c2 }));
  const BG_OPTS = [
    { id: 'bila', name: 'Bílá', c: SW.bila }, { id: 'kremova', name: 'Krémová', c: SW.kremova },
    { id: 'r10', name: 'Růžová 10', c: SW.r10 }, { id: 'r20', name: 'Růžová 20', c: SW.r20 },
    { id: 'p10', name: 'Purpurová 10', c: SW.p10 }, { id: 'p20', name: 'Purpurová 20', c: SW.p20 },
    { id: 'f10', name: 'Fuchsiová 10', c: SW.f10 }, { id: 'f20', name: 'Fuchsiová 20', c: SW.f20 },
    { id: 'tmava', name: 'Tmavá', c: RS.tmava, dark: true },
  ].concat(GRADS);
  const KISS_OPTS = [
    { id: 'none', name: 'Bez pusinky', c: null },
    { id: 'bila', name: 'Bílá', c: SW.bila }, { id: 'kremova', name: 'Krémová', c: SW.kremova },
    { id: 'r20', name: 'Růžová 20', c: SW.r20 }, { id: 'p20', name: 'Purpurová 20', c: SW.p20 }, { id: 'f20', name: 'Fuchsiová 20', c: SW.f20 },
    { id: 'r40', name: 'Růžová 40', c: SW.r40 }, { id: 'p40', name: 'Purpurová 40', c: SW.p40 }, { id: 'f40', name: 'Fuchsiová 40', c: SW.f40 },
    { id: 'purpurova', name: 'Purpurová (na tmavé)', c: RS.purpurova, darkOnly: true },
  ].concat(GRADS);
  // Doporučené kombinace = předvolby pozadí + pusinky
  const LOOK = { gfuchs: ['g-f20', 'bila', 1], gprim: ['g-r20', 'bila', 1], gpurp: ['g-p20', 'bila', 1], gkrem: ['g-krem', 'bila', 1],
    gkrem60: ['g-krem', 'bila', 0.6], gfuchs60: ['g-f20', 'bila', 0.6], purp20: ['p20', 'bila', 0.8], prim20: ['r20', 'bila', 0.8],
    fuchs20: ['f20', 'bila', 0.8], prim10: ['r10', 'bila', 1], prim10k: ['r10', 'r20', 1], dark: ['tmava', 'purpurova', 0.6] };
  COMBOS_RS.forEach((c) => { const l = LOOK[c.id]; if (l) c.look = { bg: l[0], kiss: l[1], ko: l[2] }; });

  // Kondomshop – koncept z prosince 2026 (čeká na schválení): navy pozadí se září, Montserrat, žluté kolečko se slevou.
  const KS_T = (acc, btn, glow) => ({ kick: acc, h: '#FFFFFF', h2: acc, sub: '#E6ECFF', cta: btn, ctaText: '#FFFFFF', glow: glow, label: '#FFCD35', labelText: '#140B3A', logo: null });
  const COMBOS_KS = [
    { id: 'ks-modra', name: 'Modrá (flash, Nový rok)', bg: '#0B1240', bg1: '#1C3A8A', radial: true, dark: true, t: KS_T('#86BCFF', '#4182E3', 'rgba(65,130,227,.55)') },
    { id: 'ks-magenta', name: 'Magenta (Vánoce)', bg: '#1F0F36', bg1: '#4A1C78', radial: true, dark: true, t: KS_T('#FF5FD2', '#AE0289', 'rgba(224,0,181,.5)') },
  ];

  const LANGS = [
    { code: 'CZ', name: 'Čeština', lab: 'SLEVA', cta: 'CHCI' },
    { code: 'SK', name: 'Slovenčina', lab: 'ZĽAVA', cta: 'CHCEM' },
    { code: 'HU', name: 'Magyar', lab: 'KEDVEZMÉNY' },
    { code: 'RO', name: 'Română', lab: 'REDUCERE' },
    { code: 'SI', name: 'Slovenščina', lab: 'POPUST' },
    { code: 'HR', name: 'Hrvatski', lab: 'POPUST' },
    { code: 'BG', name: 'Български', lab: 'ОТСТЪПКА' },
  ];

  // ---------- formáty ----------
  // mode 'grid' = zamčená mřížka (účaří), mode 'box' = šablona PPC (box nadpisu z Figmy).
  // langs: 'all' | 'czsk' | 'cz' | 'one' (jedna verze pro všechny trhy)
  // Tereza 12. 12. 2026: Slovensko = web (HP) + Heureka, ostatní zahraničí = jen web (HP). Vše ostatní jen CZ.
  const F = [];
  const add = (o) => F.push(o);

  // 1. HP Růžový slon
  add({ id: 'hp-d', ch: 'hp', folder: 'HP', name: 'HP počítač', W: 1350, H: 480, brand: 'rs', langs: 'all', maxKB: 500,
    kiss: [581, -57, 914, 620], label: [488, 63, 346], labelBy: { cz: [488, 63, 346], sk: [524, 43, 341.1] }, scene: { cx: 1075, bottom: 500, h: 520 },
    txt: { mode: 'grid', al: 'L', x: 48, maxW: 600,
      kick: { fs: 25, base: 70, maxW: 640 }, h: { fs: 62, lh: 67, base: 145, max: 3, maxW: 520 }, sub: { fs: 24, lh: 31, gap: 56, maxW: 430 },
      cta: { x: 48, y: 376, h: 56, fs: 24, px: 28, maxW: 560 } },
    note: 'Zamčená mřížka podle adventu 2026: vše od x 48, tlačítko 48 px od levého i spodního okraje.' });
  add({ id: 'hp-m', ch: 'hp', folder: 'HP', name: 'HP mobil', W: 599, H: 767, brand: 'rs', langs: 'all', maxKB: 500,
    kiss: [-171, 295, 914, 620], label: [321, 346, 255], labelBy: { cz: [321, 346, 255.1], sk: [329, 324, 240] }, scene: { cx: 255, bottom: 630, h: 280 }, sceneMaxBottom: 636,
    txt: { mode: 'grid', al: 'C', x: 299.5, maxW: 535,
      kick: { fs: 25, base: 70 }, h: { fs: 58, lh: 59, base: 138, max: 3 }, sub: { fs: 24, lh: 31, gap: 56 },
      cta: { cx: 299.5, y: 663, h: 56, fs: 24, px: 28, maxW: 535 } },
    note: 'Vše na střed, tlačítko na středu nad tečkami posuvníku, scéna končí nejpozději y 636.' });
  add({ id: 'hp-s', ch: 'hp', folder: 'HP', name: 'HP malý (390 × 200)', W: 390, H: 200, brand: 'rs', langs: 'all', maxKB: 200, off: true,
    kiss: [136, -19, 384, 261], label: [155, 94, 114], labelBy: { cz: [155, 94, 114], sk: [142, 101, 114] }, scene: { cx: 318, bottom: 200, h: 175 },
    txt: { mode: 'grid', al: 'L', x: 16, maxW: 215,
      kick: { fs: 10, base: 27 }, h: { fs: 24, lh: 26, base: 56, max: 2 }, sub: { fs: 12, lh: 15, gap: 22 },
      cta: { x: 16, y: 148, h: 36, fs: 14, px: 26, maxW: 215 } },
    note: 'Tlačítko podle pravidel (x 16, y 148, výška 36). Písmo nadpisu a podnadpisu je odhad, ověř podle šablony.' });

  // 2. Firmy.cz a Google Firmy – ke každé kampani vždy
  add({ id: 'firmy', ch: 'firmy', folder: 'Firmy.cz', name: 'Firmy.cz', W: 900, H: 600, brand: 'rs', langs: 'cz', maxKB: 500,
    kiss: [59, 35, 781, 530], label: [452, 66, 323], scene: { cx: 430, bottom: 575, h: 500 }, txt: null,
    file: (c) => `${c}-firmy-cz-900x600.png`, note: 'Jen CZ. Bez textu a bez loga, jen scéna a pusinka se slevou nebo cenou.' });
  add({ id: 'google', ch: 'firmy', folder: 'Google Firmy', name: 'Google Firmy (titulní fotka)', W: 1080, H: 608, brand: 'rs', langs: 'one', maxKB: 500,
    kiss: [83, -6, 914, 620], label: null, noLabel: true, scene: { cx: 540, bottom: 585, h: 520 }, txt: null,
    file: (c) => `google_cover_ruzovyslon_${c}.png`,
    note: 'Jedna verze pro CZ i SK. Úplně bez textu, slevy, ceny, data i loga (jinak Google fotku neschválí).' });

  // 3. Heureka boční branding 330 × 1000 (bezpečná zóna 160 × 800 u obsahu stránky)
  const side = (id, ox, name) => add({ id, ch: 'heureka-boky', folder: 'Heureka boky', name, W: 330, H: 1000, brand: 'rs', langs: 'czsk', maxKB: 150, jpg: true,
    safe: [ox, 0, 160, 800], kiss: [ox - 76, 420, 313, 212], label: [ox + 14, 300, 133], scene: { cx: ox + 80, bottom: 705, h: 270 },
    logo: { t: 'dvaradky', b: [ox + 22, 12, 116, 48.9] }, autoScene: true, safeY: [0, 740],
    txt: { mode: 'box', hb: [ox + 10, 84.9, 140, 190], hs: 30, k: { fs: 12, w: 600, kh: 13, gap: 8 }, al: 'C', btn: { b: [ox + 10.5, 752, 139, 36], fs: 14 } },
    note: 'Odvozeno z PPC 160 × 600. Mimo zónu 160 × 800 jen pozadí (smí se oříznout). Max. 150 kB.' });
  side('heu-l', 170, 'Heureka levý (1)');
  side('heu-r', 0, 'Heureka pravý (2)');

  // 4. PPC podle Figma šablon
  const T = g.PPC_TPL || {};
  const ppc = (ch, folder, tpl, langs, extra) => {
    const t = T[tpl]; if (!t) return;
    add(Object.assign({ id: `${ch}-${tpl}`, ch, folder, name: `${t.W} × ${t.H}`, W: t.W, H: t.H, brand: 'rs', langs, maxKB: 150, ppc: tpl,
      kiss: t.kiss, labelBy: t.label, label: t.label.cz || null, scene: t.scene || { cx: t.W * 0.75, bottom: t.H, h: t.H * 0.7 }, logo: t.logo, safeY: t.safe,
      txt: { mode: 'box', hb: t.hb, hs: t.hs, k: t.k, sub: t.sub, al: t.al, btn: t.btn } }, extra || {}));
  };
  ['h320x100', '300x300', '160x600', '970x210', '970x310', '200x200', '970x150'].forEach((t) => ppc('heureka', 'Heureka', t, 'czsk', t === 'h320x100' ? { skTpl: 'h320x100sk' } : null));
  ['480x300', 's728x90', '500x200', '720x1280', '300x600', '480x480', '160x600', '300x300', 's300x250', 's320x100', '970x210', '970x310'].forEach((t) => ppc('sklik', 'Sklik', t, 'cz'));
  ['a728x90', '300x600', '160x600', 'a300x250', '336x280', '320x50', '468x60'].forEach((t) => ppc('affil', 'Affil', t, 'cz'));
  ppc('socky', 'Sociální sítě', '1440x1800', 'cz', { name: 'IG/FB feed 1440 × 1800', maxKB: 1500 });
  ppc('socky', 'Sociální sítě', '1080x1920', 'cz', { name: 'Story 1080 × 1920', maxKB: 1500, note: 'Nic nad y 240, scéna a pusinka končí do y 1590 (pole pro odpověď).' });

  // 5. Newsletter a kategorie (rozložení z Flash sale 12/2026)
  add({ id: 'nl', ch: 'newsletter', folder: 'Newsletter', name: 'Newsletter proužek', W: 1280, H: 400, brand: 'rs', langs: 'cz', maxKB: 400,
    kiss: [700, -90, 700, 474], label: [608, 132, 308], scene: { cx: 1072, bottom: 410, h: 400 },
    txt: { mode: 'grid', al: 'L', x: 48, maxW: 560, kick: null, h: { fs: 64, lh: 70, base: 107, max: 2 }, sub: { fs: 26, lh: 32, gap: 46, font: 'kick' },
      cta: { x: 48, y: 296, h: 56, fs: 24, px: 28, maxW: 560 } }, note: 'Podle Flash sale 12/2026: bez nadtitulku, podnadpis jako krátký řádek s datem.' });
  add({ id: 'nlm', ch: 'newsletter', folder: 'Newsletter', name: 'Newsletter hlavní', W: 1280, H: 1800, brand: 'rs', langs: 'cz', maxKB: 400, off: true,
    kiss: [-100, 760, 1480, 1000], label: null, scene: { cx: 640, bottom: 1560, h: 820 },
    txt: { mode: 'grid', al: 'C', x: 640, maxW: 1120, kick: { fs: 54, base: 128 }, h: { fs: 160, lh: 176, base: 309, max: 3 }, sub: { fs: 48, lh: 62, gap: 126 },
      cta: { cx: 640, y: 1584, h: 136, fs: 60, px: 80, maxW: 1120 } }, note: 'Podle Flash sale 12/2026.' });
  add({ id: 'kat', ch: 'newsletter', folder: 'Kategorie', name: 'Banner kategorie', W: 870, H: 435, brand: 'rs', langs: 'cz', maxKB: 300, off: true,
    kiss: [380, -40, 600, 406], label: null, scene: { cx: 650, bottom: 445, h: 400 },
    txt: { mode: 'grid', al: 'L', x: 44, maxW: 420, kick: { fs: 36, base: 84 }, h: { fs: 88, lh: 97, base: 190, max: 2 }, sub: { fs: 36, lh: 46, gap: 75 }, cta: null },
    note: 'Podle Flash sale 12/2026, bez tlačítka.' });

  // 6. Kondomshop HP (koncept 12/2026, CZ a SK)
  add({ id: 'ks-d', ch: 'ks', folder: 'Kondomshop HP', name: 'Kondomshop HP počítač', W: 1350, H: 480, brand: 'ks', langs: 'czsk', maxKB: 500,
    glow: [1000, 250, 520], label: [705, 165, 170], scene: { cx: 1120, bottom: 470, h: 452 },
    txt: { mode: 'grid', al: 'L', x: 48, maxW: 600, kick: { fs: 17, base: 66 }, h: { fs: 64, lh: 66, base: 140, max: 2 }, sub: { fs: 20, lh: 28, gap: 50 },
      cta: { x: 48, y: 372, h: 60, fs: 19, px: 38, maxW: 600 } } });
  add({ id: 'ks-m', ch: 'ks', folder: 'Kondomshop HP', name: 'Kondomshop HP mobil', W: 599, H: 767, brand: 'ks', langs: 'czsk', maxKB: 500,
    glow: [300, 470, 420], label: [80, 355, 150], scene: { cx: 450, bottom: 670, h: 388 },
    txt: { mode: 'grid', al: 'C', x: 299.5, maxW: 520, kick: { fs: 15, base: 58 }, h: { fs: 48, lh: 54, base: 117, max: 3 }, sub: { fs: 18, lh: 26, gap: 44 },
      cta: { cx: 299.5, y: 680, h: 60, fs: 19, px: 38, maxW: 520 } } });

  const CHANNELS = [
    { id: 'hp', name: 'HP web', brand: 'rs' },
    { id: 'firmy', name: 'Firmy.cz a Google Firmy (ke každé kampani)', brand: 'rs' },
    { id: 'heureka', name: 'PPC Heureka', brand: 'rs' },
    { id: 'sklik', name: 'PPC Sklik', brand: 'rs' },
    { id: 'affil', name: 'PPC Affil', brand: 'rs' },
    { id: 'socky', name: 'Sociální sítě', brand: 'rs' },
    { id: 'heureka-boky', name: 'Heureka boční branding', brand: 'rs' },
    { id: 'newsletter', name: 'Newsletter a kategorie', brand: 'rs' },
    { id: 'ks', name: 'Kondomshop HP', brand: 'ks' },
  ];

  const BRANDS = {
    rs: { id: 'rs', name: 'Růžový slon', combos: COMBOS_RS, head: '"Inter Tight"', headW: 800, kickW: 500, body: 'Roboto', labelShape: 'kiss' },
    ks: { id: 'ks', name: 'Kondomshop', combos: COMBOS_KS, head: 'Montserrat', headW: 800, kickW: 700, kickFont: 'Montserrat', body: 'Roboto', labelShape: 'circle', langs: ['CZ', 'SK'] },
  };

  g.BG = { KISS_D, RS, BRANDS, LANGS, FORMATS: F, CHANNELS, BG_OPTS, KISS_OPTS, LIGHT_TEXT, DARK_TEXT };
})(window);
