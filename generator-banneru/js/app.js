/*
 * Generátor bannerů 2.0 – stav, ovládání, galerie, kontrola a export.
 */
(function () {
  'use strict';
  const D = window.BG;
  const $ = (s) => document.querySelector(s);
  const LS_KEY = 'gb2-stav-v1';
  const LANG = Object.fromEntries(D.LANGS.map((l) => [l.code, l]));

  // Ukázka po prvním otevření (povánoční výprodej 2026), aby bylo hned vidět, jak appka pracuje.
  const SAMPLE = {
    CZ: { kick: 'Ponožky tě nerozpálily?', h: 'Tentokrát\nvybíráš ty!', sub: 'Vybrané bestsellery o 30 % levněji do 31. 12. 2026.', cta: 'Chci vibrátor', lw: 'SLEVA', num: '30', pct: true, labelMode: 'sleva' },
    SK: { kick: 'Ponožky ťa nerozpálili?', h: 'Tentoraz\nvyberáš ty!', sub: 'Vybrané bestsellery o 30 % lacnejšie do 31. 12. 2026.', cta: 'Chcem vibrátor', lw: 'ZĽAVA', num: '30', pct: true, labelMode: 'sleva' },
  };
  const blankT = (c) => ({ kick: '', h: '', sub: '', cta: '', lw: LANG[c].lab, num: '', pct: true, labelMode: 'sleva' });

  let S = {
    brand: 'rs', camp: 'ukazka-prani-po-vanocich', combo: { rs: 'gfuchs', ks: 'ks-modra' },
    langs: ['CZ', 'SK'], lang: 'CZ', fmt: 'hp-d', T: { CZ: { ...SAMPLE.CZ }, SK: { ...SAMPLE.SK } },
    on: {}, ov: {}, shadow: true, slon: { rs: 'none', ks: 'maskot' }, sel: 'scene',
    imgMeta: [
      { id: 'ukazka-akuwand', name: 'Ukázka: AkuWand Next Gen', rel: 1, cm: 30, bg: false, src: 'assets/ukazka-akuwand.webp' },
      { id: 'ukazka-lemon', name: 'Ukázka: Lemon Pulse', rel: 0.55, cm: 12, bg: false, src: 'assets/ukazka-lemon-pulse.webp' },
    ],
  };
  try { const sv = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (sv && sv.T) S = Object.assign(S, sv); } catch (e) { /* bez uložení */ }

  let IMGS = []; // {id,name,rel,bg,src,el,url}
  const A = {};  // načtené podklady (loga, slon, maskot)

  // ---------- úložiště obrázků (IndexedDB, jen v tomto prohlížeči) ----------
  const idb = (() => {
    let p = null;
    const open = () => p || (p = new Promise((res, rej) => {
      try { const r = indexedDB.open('gb2', 1); r.onupgradeneeded = () => r.result.createObjectStore('img'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); }
    }));
    const op = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const tx = db.transaction('img', mode); const r = fn(tx.objectStore('img')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); }); };
    return { put: (k, v) => op('readwrite', (s) => s.put(v, k)).catch(() => null), get: (k) => op('readonly', (s) => s.get(k)).catch(() => null), del: (k) => op('readwrite', (s) => s.delete(k)).catch(() => null) };
  })();

  let saveT = null;
  function persist() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      S.imgMeta = IMGS.map(({ id, name, rel, bg, src, rot, z, cm }) => ({ id, name, rel, bg, src, rot, z, cm }));
      try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) { /* plné nebo zakázané úložiště */ }
    }, 400);
    record();
  }

  // ---------- krok zpět / znovu ----------
  const IMGCACHE = new Map(); // id → {el, url}, aby šly vrátit i odebrané obrázky
  const snapshot = () => JSON.stringify(Object.assign({}, S, { imgMeta: IMGS.map(({ id, name, rel, bg, src, rot, z, cm }) => ({ id, name, rel, bg, src, rot, z, cm })) }));
  let H = [], HI = -1, applying = false, histT = null;
  function record(now) {
    if (applying) return;
    clearTimeout(histT);
    const go = () => { const sn = snapshot(); if (H[HI] === sn) return; H = H.slice(0, HI + 1); H.push(sn); if (H.length > 100) H.shift(); HI = H.length - 1; updHist(); };
    if (now) go(); else histT = setTimeout(go, 500);
  }
  function updHist() { const u = document.getElementById('undo'), r = document.getElementById('redo'); if (u) u.disabled = HI <= 0; if (r) r.disabled = HI >= H.length - 1; }
  async function imgFor(m) {
    if (IMGCACHE.has(m.id)) return IMGCACHE.get(m.id);
    let url = m.src;
    if (!url) { const blob = await idb.get(m.id); if (!blob) return null; url = URL.createObjectURL(blob); }
    const el = await loadImg(url); if (!el) return null;
    const c = { el, url }; IMGCACHE.set(m.id, c); return c;
  }
  async function applySnap(str, keepHistory) {
    applying = true;
    try {
      const o = JSON.parse(str); S = o;
      const list = [];
      for (const m of (S.imgMeta || [])) { const c = await imgFor(m); if (c) list.push(Object.assign({}, m, c)); }
      IMGS = list;
      $('#camp').value = S.camp || ''; $('#shadow').checked = S.shadow !== false;
      await ensureKissImg(); refreshBrand(); buildImgList(); reqGallery(0);
      try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) { /* bez uložení */ }
    } finally { applying = false; }
    if (!keepHistory) record(true);
  }
  async function undo() { if (HI <= 0) return; clearTimeout(histT); HI--; await applySnap(H[HI], true); updHist(); status('Krok zpět.'); }
  async function redo() { if (HI >= H.length - 1) return; HI++; await applySnap(H[HI], true); updHist(); status('Znovu.'); }

  // ---------- pomocné ----------
  const brand = () => D.BRANDS[S.brand];
  const presetOf = () => brand().combos.find((c) => c.id === S.combo[S.brand]) || brand().combos[0];
  function look() {
    if (!S.look || !S.look.bg) { const p = D.BRANDS.rs.combos.find((c) => c.id === S.combo.rs) || D.BRANDS.rs.combos[0]; S.look = Object.assign({}, p.look); }
    return S.look;
  }
  // Růžový slon: pozadí a pusinka se skládají z voleb (předvolba je jen rychlá volba), Kondomshop má jen své kombinace.
  function combo() {
    if (S.brand !== 'rs') return presetOf();
    const L = look(), b = D.BG_OPTS.find((x) => x.id === L.bg) || D.BG_OPTS[0], k = D.KISS_OPTS.find((x) => x.id === L.kiss) || D.KISS_OPTS[1];
    const foto = L.kiss === 'foto' && A.kissimg && A.kissimgId === L.kimg;
    return { id: 'look', kimgEl: foto ? A.kissimg : null, ksoft: L.ksoft != null ? L.ksoft : 0.35, name: b.name + ' + ' + (foto ? 'obrázek v pusince' : k.name), bg: b.c, bg2: b.c2 || null, grad: !!b.c2, kiss: k.c, kiss2: k.c2 || null, kdir: L.kdir || 'diag', kint: L.kint != null ? L.kint : (k.c2 ? 1 : 0), ko: L.ko != null ? L.ko : 1, dark: !!b.dark, t: b.dark ? D.DARK_TEXT : D.LIGHT_TEXT };
  }
  const lookEq = (a, b) => a && b && a.bg === b.bg && a.kiss === b.kiss && Math.abs((a.ko || 1) - (b.ko || 1)) < 0.01;
  const fmts = () => D.FORMATS.filter((f) => f.brand === S.brand);
  const isOn = (f) => (S.on[f.id] != null ? S.on[f.id] : !f.off);
  const onFmts = () => fmts().filter(isOn);
  const fmt = () => D.FORMATS.find((f) => f.id === S.fmt && f.brand === S.brand) || onFmts()[0] || fmts()[0];
  const brandLangs = () => S.langs.filter((l) => !brand().langs || brand().langs.includes(l));
  function langsFor(f) {
    const L = brandLangs();
    if (f.langs === 'one') return ['ONE'];
    if (f.langs === 'cz') return ['CZ'];
    if (f.langs === 'czsk') return L.filter((l) => l === 'CZ' || l === 'SK');
    return L;
  }
  function pLang(f) { const L = langsFor(f); return L.includes(S.lang) ? S.lang : (L[0] || 'CZ'); }
  const textsFor = (lang) => (lang === 'ONE' ? S.T.CZ || blankT('CZ') : S.T[lang] || blankT(lang));
  const lampaEl = () => (S.brand === 'rs' && S.lampa && S.lampa !== 'none' ? A['lampa-' + S.lampa] : null);
  const slonEl = () => (S.brand === 'ks' ? (S.slon.ks === 'maskot' ? A['ks-maskot'] : null) : (S.slon.rs !== 'none' ? A['slon-' + S.slon.rs] : null));
  const slug = (s) => (String(s || 'kampan').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'kampan');
  const ovOf = (f) => (S.ov[f.id] || (S.ov[f.id] = {}));
  const status = (t) => { $('#status').textContent = t; };
  function loadImg(src) { return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }

  // Skutečné velikosti: v obrázku se změří nejdelší osa produktu (hlavní osa neprůhledných pixelů),
  // takže nevadí naklonění ani průhledný okraj. Výška obrázku v cm = výška v px × cm / délka osy v px.
  const axisCache = new WeakMap();
  function axisPx(el) {
    if (axisCache.has(el)) return axisCache.get(el);
    const W = el.naturalWidth, H = el.naturalHeight, k = Math.min(1, 300 / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
    let len = Math.max(W, H);
    try {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(el, 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h).data; let n = 0, sx = 0, sy = 0; const pts = [];
      for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) if (d[(y * w + i) * 4 + 3] > 40) { pts.push(i, y); sx += i; sy += y; n++; }
      if (n > 10) {
        const mx = sx / n, my = sy / n; let a = 0, b = 0, cc = 0;
        for (let i = 0; i < pts.length; i += 2) { const dx = pts[i] - mx, dy = pts[i + 1] - my; a += dx * dx; b += dx * dy; cc += dy * dy; }
        const th = 0.5 * Math.atan2(2 * b, a - cc), ux = Math.cos(th), uy = Math.sin(th);
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < pts.length; i += 2) { const p = (pts[i] - mx) * ux + (pts[i + 1] - my) * uy; if (p < lo) lo = p; if (p > hi) hi = p; }
        len = (hi - lo + 1) / k;
      }
    } catch (e) { /* bez přístupu k pixelům: delší strana obrázku */ }
    axisCache.set(el, len); return len;
  }
  function imgsForRender() {
    if (!S.realSize) return IMGS;
    const hcm = IMGS.map((i) => (i.el && !i.bg && i.cm > 0 ? i.el.naturalHeight * i.cm / axisPx(i.el) : null));
    const max = Math.max(0, ...hcm.filter(Boolean));
    if (!max) return IMGS;
    return IMGS.map((i, n) => (hcm[n] ? Object.assign({}, i, { rel: hcm[n] / max }) : i));
  }
  function renderTo(cv, f, lang, scale, guides) {
    cv.width = Math.max(1, Math.round(f.W * scale)); cv.height = Math.max(1, Math.round(f.H * scale));
    const ctx = cv.getContext('2d');
    const T = Object.assign({}, textsFor(lang));
    return D.render(ctx, f, { lang, T, combo: combo(), brand: brand(), imgs: imgsForRender(), realSize: !!S.realSize, slonEl: slonEl(), lampaEl: lampaEl(), assets: A, ov: S.ov[f.id] || {}, scale: cv.width / f.W, guides, sel: S.sel, shadow: S.shadow });
  }

  // ---------- kontrola textů podle pravidel značky ----------
  function textChecks(lang) {
    if (lang === 'ONE') return [];
    const T = textsFor(lang), all = [T.kick, T.h, T.sub, T.cta, T.lw].join(' '), out = [];
    if (/d[žz]in/i.test(all)) out.push(['err', 'Slovo „džin“ je zakázané ve všech materiálech. Používej „slon“.']);
    if (/(^|[^\p{L}])(loni|letos|vloni|lani|tohto roku)([^\p{L}]|$)/iu.test(all)) out.push(['warn', 'Kampaň přes Nový rok: místo „loni/letos“ piš „v minulém ročníku“, „i tentokrát“.']);
    if (!T.h) out.push(['warn', `Chybí nadpis (${lang}).`]);
    const pre = LANG[lang] && LANG[lang].cta;
    if (pre && T.cta && !T.cta.trim().toUpperCase().startsWith(pre)) out.push(['warn', `Tlačítko podle Figma šablony začíná „${pre} …“.`]);
    if (/!{2,}|\?{2,}/.test(all)) out.push(['warn', 'Bez hromadění vykřičníků a otazníků, tón je klidný a sebevědomý.']);
    return out;
  }

  // ---------- náhled ----------
  const cv = $('#cv');
  let lastInfo = null, rafM = 0;
  function drawMain() {
    rafM = 0;
    const f = fmt(); if (!f) return;
    const lang = pLang(f), wrap = $('#cw');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const avail = Math.max(120, wrap.clientWidth - 28), maxH = Math.max(220, window.innerHeight * 0.66);
    const dispW = Math.min(avail, maxH * f.W / f.H, f.W * 3);
    cv.style.width = dispW + 'px'; cv.style.height = (dispW * f.H / f.W) + 'px';
    lastInfo = renderTo(cv, f, lang, dispW * dpr / f.W, true);
    $('#meta').textContent = `${f.W} × ${f.H} px · ${lang === 'ONE' ? 'jedna verze pro CZ i SK' : lang}${f.maxKB ? ' · max. ' + f.maxKB + ' kB' : ''}`;
    $('#fmtNote').textContent = f.note || '';
    const items = textChecks(lang).concat(lastInfo.warn.map((w) => ['warn', w]));
    if (!f.txt) items.unshift(['ok', f.id === 'google' ? 'Bez textu, slevy, ceny a loga: pravidla Google pro titulní fotku.' : 'Bez textu a bez loga, jen scéna a pusinka se slevou.']);
    if (!IMGS.some((i) => i.el && !i.bg)) items.push(['warn', 'Scéna je prázdná. Nahraj produkty bez pozadí v záložce Scéna.']);
    if (S.realSize) IMGS.filter((i) => i.el && !i.bg && !(i.cm > 0)).forEach((i) => items.push(['warn', `U produktu „${i.name}“ chybí délka v cm, proto se nevykreslí ve skutečném poměru.`]));
    if (S.brand === 'rs' && S.slon.rs !== 'none' && S.slon.rs !== 's-darkem' && S.lampa && S.lampa !== 'none') items.push(['warn', 'Oficiální slon už lampu drží. Druhá lampa vedle něj je navíc, nech jen jednu.']);
    if (S.brand === 'rs') {
      const C = combo(), lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
      if (C.kiss && !C.kimgEl && Math.abs(lum(C.kiss) - lum(C.bg)) < 0.03 && Math.abs(lum(C.kiss2 || C.kiss) - lum(C.bg2 || C.bg)) < 0.03) items.push(['warn', 'Pusinka v pozadí skoro splývá s pozadím (visualbook: nedostatečný kontrast).']);
      if (C.kiss && !C.kimgEl && !C.dark && lum(C.kiss) < 0.6) items.push(['warn', 'Pusinka v pozadí je moc sytá (visualbook: příliš sytá barva pusinky).']);
    }
    if (!items.some((i) => i[0] !== 'ok')) items.push(['ok', 'Formát sedí na mřížku a pravidla značky.']);
    const box = $('#check'); box.textContent = '';
    items.forEach(([k, t]) => { const d = document.createElement('div'); d.className = k; const b = document.createElement('b'); b.textContent = k === 'ok' ? '✓' : k === 'err' ? '✕' : '!'; const s = document.createElement('span'); s.textContent = t; d.append(b, s); box.appendChild(d); });
    syncSize();
  }
  const reqMain = () => { if (!rafM) rafM = requestAnimationFrame(drawMain); };

  // ---------- galerie ----------
  let galGen = 0, galT = null;
  function buildGallery() {
    const g = $('#gal'); g.textContent = '';
    onFmts().forEach((f) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'th' + (f.id === fmt().id ? ' on' : ''); b.dataset.id = f.id;
      const box = document.createElement('span'); box.className = 'box'; const c = document.createElement('canvas'); box.appendChild(c);
      const cap = document.createElement('span'); cap.className = 'cap';
      const n = document.createElement('b'); n.textContent = f.name; const m = document.createElement('span'); m.textContent = `${f.folder} · ${f.W} × ${f.H}`;
      const w = document.createElement('span'); w.className = 'w';
      cap.append(n, m, w); b.append(box, cap); g.appendChild(b);
      b.addEventListener('click', () => { S.fmt = f.id; persist(); refreshFmtSel(); markGal(); reqMain(); });
    });
    $('#galLang').textContent = `· náhled v jazyce ${S.lang}`;
    reqGallery(0);
  }
  function markGal() { document.querySelectorAll('.th').forEach((t) => t.classList.toggle('on', t.dataset.id === fmt().id)); }
  function reqGallery(delay) {
    clearTimeout(galT);
    galT = setTimeout(() => {
      const gen = ++galGen, cards = [...document.querySelectorAll('.th')];
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      let i = 0;
      const step = () => {
        if (gen !== galGen) return;
        const t0 = performance.now();
        while (i < cards.length && performance.now() - t0 < 24) {
          const card = cards[i++], f = D.FORMATS.find((x) => x.id === card.dataset.id); if (!f) continue;
          const sc = Math.min(160 / f.W, 120 / f.H) * dpr, c = card.querySelector('canvas');
          const info = renderTo(c, f, pLang(f), sc, false);
          c.style.width = (c.width / dpr) + 'px';
          const n = info.warn.length + textChecks(pLang(f)).length;
          card.querySelector('.w').textContent = n ? `! ${n} ${n === 1 ? 'upozornění' : n < 5 ? 'upozornění' : 'upozornění'}` : '';
        }
        if (i < cards.length) setTimeout(step, 0);
      };
      step();
    }, delay == null ? 250 : delay);
  }
  const rerender = () => { reqMain(); reqGallery(); persist(); };

  // ---------- ovládání: značka, kampaň ----------
  function refreshBrand() {
    document.querySelectorAll('#brandSeg button').forEach((b) => b.classList.toggle('on', b.dataset.brand === S.brand));
    if (!fmts().some((f) => f.id === S.fmt)) S.fmt = (onFmts()[0] || fmts()[0]).id;
    if (!brandLangs().includes(S.lang)) S.lang = brandLangs()[0] || 'CZ';
    buildLangPick(); buildLangTabs(); fillTexts(); buildCombos(); buildFmtList(); buildSlon(); refreshFmtSel(); buildGallery(); reqMain();
  }
  document.querySelectorAll('#brandSeg button').forEach((b) => b.addEventListener('click', () => { S.brand = b.dataset.brand; persist(); refreshBrand(); }));
  $('#camp').value = S.camp;
  $('#camp').addEventListener('input', (e) => { S.camp = e.target.value; persist(); });

  // ---------- záložky ----------
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
    document.querySelectorAll('.pane').forEach((p) => { p.hidden = p.dataset.pane !== b.dataset.tab; });
  }));

  // ---------- texty ----------
  function buildLangPick() {
    const box = $('#langPick'); box.textContent = '';
    D.LANGS.filter((l) => !brand().langs || brand().langs.includes(l.code)).forEach((l) => {
      const lab = document.createElement('label'); const on = S.langs.includes(l.code); lab.className = on ? 'on' : '';
      const i = document.createElement('input'); i.type = 'checkbox'; i.checked = on; i.id = 'lang-' + l.code;
      i.addEventListener('change', () => {
        if (i.checked) { if (!S.langs.includes(l.code)) S.langs.push(l.code); if (!S.T[l.code]) S.T[l.code] = blankT(l.code); }
        else if (brandLangs().length > 1) S.langs = S.langs.filter((x) => x !== l.code); else i.checked = true;
        S.langs.sort((a, b) => D.LANGS.findIndex((x) => x.code === a) - D.LANGS.findIndex((x) => x.code === b));
        if (!brandLangs().includes(S.lang)) S.lang = brandLangs()[0];
        buildLangPick(); buildLangTabs(); fillTexts(); buildGallery(); rerender();
      });
      lab.append(i, document.createTextNode(l.code)); lab.title = l.name; box.appendChild(lab);
    });
  }
  function buildLangTabs() {
    const box = $('#langTabs'); box.textContent = '';
    brandLangs().forEach((c) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = c; b.className = c === S.lang ? 'on' : '';
      b.addEventListener('click', () => { S.lang = c; buildLangTabs(); fillTexts(); buildGallery(); reqMain(); persist(); });
      box.appendChild(b);
    });
  }
  const FIELDS = { tKick: 'kick', tH: 'h', tSub: 'sub', tCta: 'cta', tLw: 'lw', tNum: 'num', tLabMode: 'labelMode' };
  function fillTexts() {
    const T = S.T[S.lang] || (S.T[S.lang] = blankT(S.lang));
    Object.entries(FIELDS).forEach(([id, k]) => { $('#' + id).value = T[k] != null ? T[k] : ''; });
    $('#tPct').checked = T.pct !== false;
    const pre = LANG[S.lang] && LANG[S.lang].cta;
    $('#ctaHint').textContent = pre ? `„${pre} …“` : 'výzva k akci, krátce';
    $('#tH').placeholder = S.lang === 'CZ' ? 'Např. Tentokrát vybíráš ty!' : '';
    $('#tCta').placeholder = pre ? pre + ' …' : '';
  }
  Object.entries(FIELDS).forEach(([id, k]) => $('#' + id).addEventListener('input', (e) => { (S.T[S.lang] || (S.T[S.lang] = blankT(S.lang)))[k] = e.target.value; rerender(); }));
  $('#tPct').addEventListener('change', (e) => { S.T[S.lang].pct = e.target.checked; rerender(); });
  $('#btnLabAll').addEventListener('click', () => {
    const src = S.T[S.lang];
    S.langs.forEach((c) => { const T = S.T[c] || (S.T[c] = blankT(c)); T.num = src.num; T.pct = src.pct; T.labelMode = src.labelMode; if (!T.lw) T.lw = LANG[c].lab; });
    status('Typ pusinky a číslo jsou ve všech jazycích. Slovo („SLEVA“, „ZĽAVA“…) zůstává podle jazyka.'); rerender();
  });

  // ---------- automatický překlad (Claude přes capability sample) ----------
  const TR_RULES = {
    SK: 'slovenčina; tykanie; tlačidlo začína „CHCEM“; dátum ako „31. 12. 2026“',
    HU: 'maďarština; tegezés; tlačítko jako krátká výzva v 1. osobě (např. „KÉREM …“ nebo „AKAROK …“, vyber přirozenější); datum „2026. 12. 31.“',
    RO: 'rumunština; tykání („tu“), s diakritikou ș ț; tlačítko v 1. osobě („VREAU …“); datum „31.12.2026“',
    SI: 'slovinština; tykání; tlačítko v 1. osobě („ŽELIM …“ nebo „HOČEM …“); datum „31. 12. 2026“',
    HR: 'chorvatština; tykání; tlačítko v 1. osobě („ŽELIM …“); datum „31. 12. 2026.“',
    BG: 'bulharština (cyrilice); tykání; tlačítko v 1. osobě („ИСКАМ …“); datum „31.12.2026 г.“',
  };
  let SAMPLER = null;
  (async () => {
    try { SAMPLER = window.claude && window.claude.use ? await window.claude.use('sample') : null; } catch (e) { SAMPLER = null; }
    if (SAMPLER) $('#trBox').hidden = false;
  })();
  $('#btnTr').addEventListener('click', async () => {
    const src = S.T.CZ;
    if (!src || !(src.h || src.kick || src.sub || src.cta).trim()) { status('Nejdřív napiš texty v CZ.'); return; }
    const all = D.LANGS.map((l) => l.code).filter((c) => (!brand().langs || brand().langs.includes(c)) && c !== 'CZ' && TR_RULES[c]);
    const btn = $('#btnTr'); btn.disabled = true; const old = btn.textContent; btn.textContent = 'Překládám…';
    status('Překládám do ' + all.join(', ') + '… (může to trvat i minutu)');
    const prompt = [
      'Jsi seniorní copywriter e-shopu ' + (S.brand === 'ks' ? 'Kondomshop (kondomy a lubrikanty)' : 'Růžový slon (erotické zboží pro dospělé)') + '. Přelož texty reklamního banneru z češtiny.',
      'Tón značky: otevřeně, s respektem, bez studu, konkrétní přínos, nic infantilního ani vulgárního. Žádné slovo „džin“ ani jeho překlad. Nepiš „loni“ ani „letos“.',
      'Nepřekládej doslova, ale jako rodilý copywriter: stejný význam a pointa, přirozeně, krátce. Každý text max. o 15 % delší než český originál.',
      'Nadpis (h): zachovej rozdělení na řádky (znak \\n v JSON), stejný počet řádků. Čísla a % ponech, datum převeď do místního formátu. Ceny v Kč nepřepočítávej, nech je a do pole "pozn" napiš, že je potřeba cena v místní měně.',
      'Tlačítko (cta) je krátké, jen 2–3 slova.',
      'Jazyky a pravidla:', ...all.map((c) => '- ' + c + ': ' + TR_RULES[c]),
      '', 'České texty (JSON):', JSON.stringify({ kick: src.kick || '', h: src.h || '', sub: src.sub || '', cta: src.cta || '' }),
      '', 'Odpověz jen JSON objektem ve tvaru {"SK":{"kick":"","h":"","sub":"","cta":"","pozn":""}, ...} pro jazyky ' + all.join(', ') + '. Prázdné české pole nech prázdné i v překladu. "pozn" vyplň jen když je něco potřeba zkontrolovat, jinak "".',
    ].join('\n');
    try {
      const out = await SAMPLER.json(prompt, { modelTier: 'default' });
      const done = [], notes = [];
      all.forEach((c) => {
        const r = out && out[c]; if (!r) return;
        const T = S.T[c] || (S.T[c] = blankT(c));
        ['kick', 'h', 'sub', 'cta'].forEach((k) => { T[k] = typeof r[k] === 'string' ? r[k].trim() : ''; });
        T.num = src.num; T.pct = src.pct; T.labelMode = src.labelMode; if (!T.lw) T.lw = LANG[c].lab;
        if (!S.langs.includes(c)) S.langs.push(c);
        if (r.pozn && String(r.pozn).trim()) notes.push(c + ': ' + String(r.pozn).trim());
        done.push(c);
      });
      S.langs.sort((a, b) => D.LANGS.findIndex((x) => x.code === a) - D.LANGS.findIndex((x) => x.code === b));
      buildLangPick(); buildLangTabs(); fillTexts(); buildGallery(); rerender();
      status(done.length ? 'Přeloženo: ' + done.join(', ') + '.' + (notes.length ? ' Zkontroluj: ' + notes.join(' · ') : ' Projdi je v záložkách jazyků.') : 'Překlad se nepovedl, zkus to znovu.');
    } catch (e) {
      const why = { not_granted: 'Překlady nejsou povolené (v okně s dotazem jsi dala Nepovolit). Povolíš je po obnovení stránky.', rate_limited: 'Moc požadavků najednou, zkus to za chvíli.' }[e && e.code];
      status(why || 'Překlad se nepovedl' + (e && e.code ? ' (' + e.code + ')' : '') + '. Zkus to znovu.');
      if (e && e.code === 'not_granted') $('#trBox').hidden = true;
    } finally { btn.disabled = false; btn.textContent = old; }
  });

  // ---------- scéna ----------
  function buildImgList() {
    const ul = $('#imgList'); ul.textContent = '';
    IMGS.forEach((it) => {
      const li = document.createElement('li');
      const im = document.createElement('img'); im.alt = ''; im.src = it.url || it.src;
      const mid = document.createElement('div');
      const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = it.name;
      const ctl = document.createElement('div'); ctl.className = 'ctl';
      const r = document.createElement('input'); r.type = 'range'; r.min = 30; r.max = 160; r.value = Math.round((it.rel || 1) * 100); r.setAttribute('aria-label', 'Velikost vůči ostatním');
      r.addEventListener('input', () => { it.rel = r.value / 100; rerender(); });
      const bgl = document.createElement('label'); const bg = document.createElement('input'); bg.type = 'checkbox'; bg.checked = !!it.bg;
      bg.addEventListener('change', () => { it.bg = bg.checked; rerender(); }); bgl.append(bg, document.createTextNode('pozadí'));
      const isSel = S.sel === 'item:' + it.id;
      li.className = isSel ? 'on' : '';
      const ctl2 = document.createElement('div'); ctl2.className = 'ctl';
      const rot = document.createElement('input'); rot.type = 'range'; rot.min = -180; rot.max = 180; rot.value = it.rot || 0; rot.setAttribute('aria-label', 'Otočení ' + it.name);
      const rv = document.createElement('span'); rv.className = 'deg'; rv.textContent = (it.rot || 0) + '°';
      rot.addEventListener('input', () => { it.rot = +rot.value; rv.textContent = rot.value + '°'; rerender(); });
      rot.addEventListener('dblclick', () => { it.rot = 0; rot.value = 0; rv.textContent = '0°'; rerender(); });
      const zs = () => IMGS.filter((i) => !i.bg).map((i, n) => (i.z != null ? i.z : n));
      const up = document.createElement('button'); up.type = 'button'; up.className = 'mini'; up.textContent = 'Dopředu'; up.title = 'Posunout před ostatní produkty';
      up.addEventListener('click', () => { it.z = Math.max(...zs()) + 1; rerender(); status(it.name + ' je vpředu.'); });
      const dn = document.createElement('button'); dn.type = 'button'; dn.className = 'mini'; dn.textContent = 'Dozadu'; dn.title = 'Posunout za ostatní produkty';
      dn.addEventListener('click', () => { it.z = Math.min(...zs()) - 1; rerender(); status(it.name + ' je vzadu.'); });
      const pick = document.createElement('button'); pick.type = 'button'; pick.className = 'mini' + (isSel ? ' on' : ''); pick.textContent = isSel ? 'Vybráno' : 'Vybrat';
      pick.title = 'Posun tažením a velikost jen tohoto produktu v aktivním formátu';
      pick.addEventListener('click', () => { S.sel = 'item:' + it.id; S.lock = S.sel; buildImgList(); syncSize(); reqMain(); persist(); });
      ctl2.append(rot, rv, up, dn, pick);
      const cmL = document.createElement('label'); cmL.className = 'cm';
      const cm = document.createElement('input'); cm.type = 'number'; cm.min = '0.5'; cm.max = '300'; cm.step = '0.1'; cm.inputMode = 'decimal'; cm.value = it.cm || ''; cm.placeholder = 'cm';
      cm.setAttribute('aria-label', 'Nejdelší rozměr produktu v cm: ' + it.name);
      cm.addEventListener('input', () => { const v = parseFloat(String(cm.value).replace(',', '.')); it.cm = v > 0 ? v : null; rerender(); });
      cmL.append(document.createTextNode('délka'), cm, document.createTextNode('cm'));
      cmL.hidden = !S.realSize; r.hidden = !!S.realSize;
      ctl.append(r, cmL, bgl); mid.append(nm, ctl, ctl2);
      const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'Odebrat ' + it.name);
      x.addEventListener('click', () => { IMGS = IMGS.filter((i) => i !== it); buildImgList(); rerender(); status('Obrázek odebrán. Vrátíš ho tlačítkem Krok zpět.'); });
      li.append(im, mid, x); ul.appendChild(li);
    });
  }
  async function addFiles(files, meta) {
    let n = 0;
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const url = URL.createObjectURL(file), el = await loadImg(url);
      const name = (meta && meta.name) || file.name || 'Obrázek';
      if (!el) { status('Obrázek ' + name + ' se nepodařilo načíst.'); continue; }
      const it = { id, name, rel: 1, bg: false, el, url };
      if (meta && meta.cm > 0) it.cm = meta.cm;
      IMGS.push(it); IMGCACHE.set(id, { el, url });
      idb.put(id, file); n++;
      if (!(it.cm > 0)) ASK.push(it);
    }
    buildImgList(); rerender(); nextAsk();
    return n;
  }
  // Po vložení produktu se generátor hned zeptá na délku v cm (Tereza 12. 12. 2026).
  const ASK = [];
  function nextAsk() {
    const f = $('#askCm');
    while (ASK.length && !IMGS.includes(ASK[0])) ASK.shift();
    const it = ASK[0];
    if (!it) { f.hidden = true; return; }
    const tab = document.querySelector('.tabs button[data-tab="scena"]'); if (tab && !tab.classList.contains('on')) tab.click();
    $('#askImg').src = it.url || (it.el && it.el.src) || '';
    $('#askLbl').textContent = 'Jak je dlouhý „' + it.name + '“?';
    $('#askVal').value = ''; f.hidden = false;
    setTimeout(() => { $('#askVal').focus(); f.scrollIntoView({ block: 'nearest' }); }, 0);
  }
  $('#askCm').addEventListener('submit', (e) => {
    e.preventDefault();
    const it = ASK[0]; const v = parseFloat(String($('#askVal').value).replace(',', '.'));
    if (!it) return nextAsk();
    if (!(v > 0 && v < 400)) { status('Napiš délku v cm, třeba 19,5. Nebo klikni na Přeskočit.'); $('#askVal').focus(); return; }
    it.cm = Math.round(v * 10) / 10; ASK.shift();
    const prods = IMGS.filter((i) => !i.bg);
    if (!S.realSize && prods.every((i) => i.cm > 0)) { S.realSize = true; $('#realSize').checked = true; }
    status(`Délka ${String(it.cm).replace('.', ',')} cm uložena.` + (S.realSize ? ' Produkty jsou ve skutečném poměru.' : ' Skutečné velikosti se zapnou, až budou mít délku všechny produkty.'));
    buildImgList(); syncSize(); rerender(); nextAsk();
  });
  $('#askSkip').addEventListener('click', () => { ASK.shift(); nextAsk(); });
  // --- Z e-shopu: balíček ze záložky, adresa obrázku, nebo zkopírovaná stránka ---
  const IMG_URL = /^https?:\/\/\S+\.(png|jpe?g|webp|gif|avif)(\?\S*)?$/i;
  const bestVariant = (u) => u.replace(/(\/content\/images\/product\/)[^/]+\//, '$1detail-popup/').replace(/(product-gallery-fe\/)(main|mobile)\//, '$1popup/');
  async function addFromUrl(u, meta) {
    const fileName = decodeURIComponent((u.split('?')[0].split('/').pop()) || 'obrazek');
    for (const cand of [...new Set([bestVariant(u), u])]) {
      try {
        const r = await fetch(cand, { mode: 'cors' });
        if (!r.ok) continue;
        const b = await r.blob();
        if (!b.type.startsWith('image/')) continue;
        return await addFiles([new File([b], fileName, { type: b.type })], meta || { name: fileName });
      } catch (e) { /* zkusí další variantu */ }
    }
    status('Obrázek z adresy se nepodařilo stáhnout. Použij záložku „Do generátoru“, nebo fotku ulož a nahraj.');
    return 0;
  }
  async function addFromPackage(p) {
    try {
      const [head, b64] = p.img.split(','), bin = atob(b64), arr = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
      const b = new Blob([arr], { type: (head.match(/data:([^;]+)/) || [])[1] || 'image/png' });
      const n = await addFiles([new File([b], (p.name || 'produkt') + '.png', { type: b.type || 'image/png' })], { name: p.name, cm: p.cm });
      if (!n) return;
      const prods = IMGS.filter((i) => !i.bg);
      if (p.cm > 0 && !S.realSize && prods.every((i) => i.cm > 0)) { S.realSize = true; $('#realSize').checked = true; buildImgList(); syncSize(); rerender(); }
      status(p.cm > 0 ? `Vloženo: ${p.name}, délka ${String(p.cm).replace('.', ',')} cm.` : `Vloženo: ${p.name}. Délku na stránce nenašla, doplň ji ručně.`);
    } catch (e) { status('Balíček z e-shopu se nepodařilo načíst. Zkus na e-shopu znovu „Zkopírovat do generátoru“.'); }
  }
  async function handlePaste(text, html) {
    text = (text || '').trim();
    if (text.startsWith('{') && text.includes('"rsgen"')) {
      try { const p = JSON.parse(text); if (p.rsgen && p.img && /^data:image\//.test(p.img)) { await addFromPackage(p); return true; } } catch (e) { /* není balíček */ }
    }
    const urls = text.split(/\s+/).filter((u) => IMG_URL.test(u));
    if (urls.length) { for (const u of urls) await addFromUrl(u); return true; }
    if (html) {
      const m = html.match(/https?:\/\/[^"'\s)]+?\/(?:content\/images\/product|product-gallery-fe)\/[^"'\s)]+?\.(?:png|jpe?g|webp)/i);
      if (m) { await addFromUrl(m[0].replace(/&amp;/g, '&')); status('Fotka vložena. Délku v cm přes kopírování stránky nenajdu, použij záložku „Do generátoru“, nebo ji doplň ručně.'); return true; }
    }
    return false;
  }
  document.addEventListener('paste', async (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const cd = e.clipboardData; if (!cd) return;
    const files = [...cd.files].filter((f) => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); addFiles(files.map((f, k) => (/^image\.\w+$/i.test(f.name) || !f.name ? new File([f], 'Produkt ' + (IMGS.filter((i) => !i.bg).length + k + 1), { type: f.type }) : f))); return; }
    const text = cd.getData('text/plain'), html = cd.getData('text/html');
    if (text.includes('"rsgen"') || IMG_URL.test(text.trim().split(/\s+/)[0] || '') || /product-gallery-fe|content\/images\/product/.test(html)) {
      e.preventDefault(); handlePaste(text, html);
    }
  });
  $('#upl').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => {
    const dt = e.dataTransfer; if (!dt) return;
    const files = [...dt.files].filter((f) => f.type.startsWith('image/'));
    if (files.length) { addFiles(files); return; }
    const uri = (dt.getData('text/uri-list') || dt.getData('text/plain') || '').split(/\s+/).find((u) => /^https?:/.test(u));
    const html = dt.getData('text/html'), src = (html.match(/<img[^>]+src="([^"]+)"/i) || [])[1];
    const u = src && /^https?:/.test(src) ? src.replace(/&amp;/g, '&') : uri;
    if (u) addFromUrl(u);
  });
  $('#shadow').checked = S.shadow !== false;
  $('#shadow').addEventListener('change', (e) => { S.shadow = e.target.checked; rerender(); });
  $('#realSize').checked = !!S.realSize;
  $('#realSize').addEventListener('change', (e) => { S.realSize = e.target.checked; buildImgList(); syncSize(); rerender(); });
  function buildSlon() {
    const sel = $('#slon'); sel.textContent = '';
    const opts = S.brand === 'ks' ? [['none', 'Bez maskota'], ['maskot', 'Maskot (3D kondom v brýlích)']] : [['none', 'Bez slona'], ['zakladni', 'Slon v základní variantě (s lampou)'], ['s-pomuckou', 'Slon s pomůckou (s lampou)'], ['s-darkem', 'Slon v základní variantě s dárkem (bez kouře, lampy a pařezu)']];
    opts.forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); });
    sel.value = S.slon[S.brand] || 'none';
    $('#slonLbl').textContent = S.brand === 'ks' ? 'Maskot' : 'Slon';
    $('#slonHint').hidden = S.brand === 'ks';
    $('#lampaWrap').hidden = S.brand === 'ks'; $('#lampa').value = S.lampa || 'none';
    document.querySelector('#selPick [data-sel="lampa"]').hidden = S.brand === 'ks';
    document.querySelector('#selPick [data-sel="slon"]').textContent = S.brand === 'ks' ? 'Maskot' : 'Slon';
    document.querySelector('#selPick [data-sel="kiss"]').hidden = S.brand === 'ks';
  }
  $('#slon').addEventListener('change', (e) => { S.slon[S.brand] = e.target.value; rerender(); });
  $('#lampa').addEventListener('change', (e) => { S.lampa = e.target.value; rerender(); });
  document.querySelectorAll('#selPick button').forEach((b) => b.addEventListener('click', () => { S.sel = b.dataset.sel; S.lock = S.sel; buildImgList(); syncSize(); reqMain(); persist(); }));
  const itemId = () => (String(S.sel).startsWith('item:') ? S.sel.slice(5) : null);
  function selOv(create) {
    const f = fmt(), id = itemId();
    if (!create) { const o = S.ov[f.id] || {}; return (id ? (S.realSize ? o.scene : (o.items || {})[id]) : o[S.sel]) || {}; }
    const o = ovOf(f);
    if (id && S.realSize) return o.scene || (o.scene = {});
    if (id) { o.items = o.items || {}; return o.items[id] || (o.items[id] = {}); }
    return o[S.sel] || (o[S.sel] = {});
  }
  function syncSize() {
    document.querySelectorAll('#selPick button').forEach((b) => b.classList.toggle('on', b.dataset.sel === S.sel));
    document.querySelectorAll('#imgList li').forEach((li, n) => { const it = IMGS[n]; if (it) li.classList.toggle('on', S.sel === 'item:' + it.id); });
    const id = itemId(), it = id && IMGS.find((i) => i.id === id);
    $('#sizeLbl').textContent = it ? (S.realSize ? 'Velikost všech produktů (skutečný poměr)' : 'Velikost: ' + it.name) : 'Velikost';
    const f = fmt(), o = selOv(false);
    $('#sizeWrap').hidden = false;
    $('#size').value = Math.round((o.s || 1) * 100); $('#sizeVal').textContent = Math.round((o.s || 1) * 100) + ' %';
  }
  $('#size').addEventListener('input', (e) => { selOv(true).s = e.target.value / 100; $('#sizeVal').textContent = e.target.value + ' %'; rerender(); });
  $('#btnReset').addEventListener('click', () => { delete S.ov[fmt().id]; status('Formát ' + fmt().name + ' je zase podle šablony.'); rerender(); });

  // zásah do skutečného tvaru produktu (průhledné okolí se nepočítá)
  const alphaCache = new Map();
  function hitAlpha(P, x, y) {
    let c = alphaCache.get(P.el);
    if (!c) {
      const k = Math.min(1, 256 / Math.max(P.el.naturalWidth, P.el.naturalHeight)), cw = Math.max(1, Math.round(P.el.naturalWidth * k)), ch = Math.max(1, Math.round(P.el.naturalHeight * k));
      const oc = document.createElement('canvas'); oc.width = cw; oc.height = ch; const o = oc.getContext('2d'); o.drawImage(P.el, 0, 0, cw, ch);
      try { c = { w: cw, h: ch, d: o.getImageData(0, 0, cw, ch).data }; } catch (e) { c = { w: cw, h: ch, d: null }; }
      alphaCache.set(P.el, c);
    }
    const a = -(P.rot || 0) * Math.PI / 180, cx = P.x + P.w / 2, cy = P.y + P.h / 2;
    const lx = Math.cos(a) * (x - cx) - Math.sin(a) * (y - cy) + P.w / 2, ly = Math.sin(a) * (x - cx) + Math.cos(a) * (y - cy) + P.h / 2;
    if (lx < 0 || ly < 0 || lx > P.w || ly > P.h) return false;
    if (!c.d) return true;
    const px = Math.min(c.w - 1, Math.floor(lx / P.w * c.w)), py = Math.min(c.h - 1, Math.floor(ly / P.h * c.h));
    return c.d[(py * c.w + px) * 4 + 3] > 24;
  }

  // tažení prvků v náhledu
  let drag = null;
  cv.addEventListener('pointerdown', (e) => {
    if (!lastInfo) return;
    const f = fmt(), r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * f.W, y = (e.clientY - r.top) / r.height * f.H;
    const inside = (b) => b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    // přednost má to, co je v náhledu nahoře: produkty, slon, pak pusinka se slevou a pozadí.
    // Prvek vybraný tlačítkem v záložce Scéna (S.lock) jde chytit i pod produkty.
    const top = [].concat(lastInfo.items || [], ['lampa', 'slon', 'label', 'scene', 'kiss']);
    const order = (S.lock ? [S.lock] : []).concat(top);
    const opaque = (n) => { const P = lastInfo.parts && lastInfo.parts[n]; return !P || hitAlpha(P, x, y); };
    const k = order.find((n) => inside(lastInfo[n]) && (n === S.lock || opaque(n)) && !(n === 'kiss' && S.brand === 'ks'));
    if (!k) return;
    const changed = S.sel !== k; S.lock = null; // zámek z tlačítka platí jen pro jeden tah
    S.sel = k; drag = { k, x, y, sx: e.clientX, sy: e.clientY, scale: f.W / r.width };
    if (String(k).startsWith('item:')) { const o = ovOf(f); o.items = o.items || {}; drag.o = o.items[k.slice(5)] || (o.items[k.slice(5)] = {}); } else drag.o = selOv(true);
    drag.dx0 = drag.o.dx || 0; drag.dy0 = drag.o.dy || 0;
    if (changed) { buildImgList(); syncSize(); }
    cv.setPointerCapture(e.pointerId); cv.classList.add('drag'); reqMain();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const o = drag.o;
    o.dx = Math.round(drag.dx0 + (e.clientX - drag.sx) * drag.scale); o.dy = Math.round(drag.dy0 + (e.clientY - drag.sy) * drag.scale);
    reqMain();
  });
  const endDrag = () => { if (drag) { drag = null; cv.classList.remove('drag'); rerender(); } };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

  // ---------- barvy ----------
  const swCss = (o) => (o.c2 ? `linear-gradient(45deg, ${o.c} 10%, ${o.c2} 95%)` : o.c);
  function buildLook() {
    const rs = S.brand === 'rs';
    $('#lookWrap').hidden = !rs; if (!rs) return;
    const L = look();
    const grid = (box, opts, key) => {
      box.textContent = '';
      opts.forEach((o) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'sw2' + (L[key] === o.id ? ' on' : '') + (o.c ? '' : ' none');
        b.title = o.name; b.setAttribute('aria-label', o.name);
        const i = document.createElement('i'); if (o.c) i.style.background = swCss(o);
        if (key === 'kiss' && o.c) { i.style.background = $('#bgPreview').dataset.bg || '#F0D6E9'; const k = document.createElement('b'); k.style.background = swCss(o); i.appendChild(k); }
        const n = document.createElement('span'); n.textContent = o.name;
        b.append(i, n);
        b.addEventListener('click', () => { L[key] = o.id; if (key === 'kiss') L.kint = o.c2 ? 1 : 0; if (key === 'bg') { const bo = o; if (bo.dark && L.kiss !== 'purpurova' && L.kiss !== 'none') { L.kiss = 'purpurova'; L.ko = 0.6; } if (!bo.dark && L.kiss === 'purpurova') { L.kiss = 'bila'; L.ko = 1; } } buildCombos(); rerender(); });
        box.appendChild(b);
      });
    };
    const bo = D.BG_OPTS.find((x) => x.id === L.bg) || D.BG_OPTS[0];
    $('#bgPreview').dataset.bg = bo.c2 ? `linear-gradient(45deg, ${bo.c} 10%, ${bo.c2} 95%)` : bo.c;
    grid($('#bgOpts'), D.BG_OPTS, 'bg');
    grid($('#kissOpts'), D.KISS_OPTS.filter((k) => !k.darkOnly || bo.dark), 'kiss');
    $('#ko').value = Math.round((L.ko != null ? L.ko : 1) * 100); $('#koVal').textContent = $('#ko').value + ' %';
    const kopt = D.KISS_OPTS.find((x) => x.id === L.kiss) || {}, kint = L.kint != null ? L.kint : (kopt.c2 ? 1 : 0);
    $('#kint').value = Math.round(kint * 100); $('#kintVal').textContent = $('#kint').value + ' %';
    document.querySelectorAll('#kdir button').forEach((b) => b.classList.toggle('on', b.dataset.dir === (L.kdir || 'diag')));
    $('#kintHint').textContent = kopt.c2 ? 'Míchá barvu pusinky do druhé barvy přechodu.' : 'U plné barvy pusinka do druhé strany slábne až do průhledna.';
    $('#kissGradWrap').hidden = !kopt.c;
  }
  $('#kint').addEventListener('input', (e) => { look().kint = e.target.value / 100; $('#kintVal').textContent = e.target.value + ' %'; markCombos(); rerender(); });
  document.querySelectorAll('#kdir button').forEach((b) => b.addEventListener('click', () => { look().kdir = b.dataset.dir; document.querySelectorAll('#kdir button').forEach((x) => x.classList.toggle('on', x === b)); rerender(); }));
  async function ensureKissImg() {
    const L = S.look || {};
    if (!L.kimg) { A.kissimg = null; A.kissimgId = null; return; }
    if (A.kissimgId === L.kimg && A.kissimg) return;
    const blob = await idb.get('kiss:' + L.kimg); if (!blob) { A.kissimg = null; A.kissimgId = null; return; }
    A.kissimg = await loadImg(URL.createObjectURL(blob)); A.kissimgId = A.kissimg ? L.kimg : null;
  }
  function syncKissImg() {
    const L = look(), on = L.kiss === 'foto';
    $('#kimgThumb').hidden = !A.kissimg; if (A.kissimg) $('#kimgThumb').src = A.kissimg.src;
    $('#kimgUse').checked = on; $('#kimgUse').disabled = !A.kissimg; $('#kimgDel').hidden = !A.kissimg;
    $('#ksoftWrap').hidden = !on;
    $('#ksoft').value = Math.round((L.ksoft != null ? L.ksoft : 0.35) * 100); $('#ksoftVal').textContent = $('#ksoft').value + ' %';
  }
  $('#kimgFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f || !f.type.startsWith('image/')) return;
    const id = 'k' + Date.now().toString(36); await idb.put('kiss:' + id, f);
    const L = look(); L.kimg = id; L.kiss = 'foto'; await ensureKissImg();
    status('Obrázek je v pusince. Velikost pusinky změníš v záložce Scéna (Rozmazaná pusinka), posuneš ji tažením.');
    buildCombos(); rerender();
  });
  $('#kimgUse').addEventListener('change', (e) => { const L = look(); L.kiss = e.target.checked ? 'foto' : 'bila'; buildCombos(); rerender(); });
  $('#kimgDel').addEventListener('click', () => { const L = look(); L.kimg = null; if (L.kiss === 'foto') L.kiss = 'bila'; A.kissimg = null; A.kissimgId = null; buildCombos(); rerender(); });
  $('#ksoft').addEventListener('input', (e) => { look().ksoft = e.target.value / 100; $('#ksoftVal').textContent = e.target.value + ' %'; rerender(); });
  $('#ko').addEventListener('input', (e) => { look().ko = e.target.value / 100; $('#koVal').textContent = e.target.value + ' %'; markCombos(); rerender(); });
  function markCombos() { document.querySelectorAll('#combos .combo').forEach((b) => { const c = brand().combos.find((x) => x.id === b.dataset.id); b.classList.toggle('on', S.brand === 'rs' ? lookEq(c && c.look, look()) : c && c.id === presetOf().id); }); }
  function buildCombos() {
    const box = $('#combos'); box.textContent = '';
    brand().combos.forEach((c) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'combo'; b.dataset.id = c.id;
      const sw = document.createElement('span'); sw.className = 'sw';
      sw.style.background = c.radial ? `radial-gradient(circle at 70% 50%, ${c.bg1}, ${c.bg})` : c.grad ? `linear-gradient(60deg, ${c.bg} 10%, #fff 110%)` : c.bg;
      const pill = document.createElement('i'); pill.style.background = c.t.cta; sw.appendChild(pill);
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = c.name + (c.note ? ' · ' + c.note : '');
      b.append(sw, nm); b.addEventListener('click', () => { S.combo[S.brand] = c.id; if (c.look) S.look = Object.assign({}, c.look); buildCombos(); rerender(); });
      box.appendChild(b);
    });
    markCombos(); buildLook(); if (S.brand === 'rs') syncKissImg();
  }

  // ---------- formáty ----------
  function buildFmtList() {
    const box = $('#fmtList'); box.textContent = '';
    D.CHANNELS.filter((c) => c.brand === S.brand).forEach((ch) => {
      const list = fmts().filter((f) => f.ch === ch.id); if (!list.length) return;
      const grp = document.createElement('div'); grp.className = 'fgrp';
      const h = document.createElement('h3'); h.textContent = ch.name;
      const all = document.createElement('button'); all.type = 'button';
      const allOn = () => list.every(isOn);
      all.textContent = allOn() ? 'nic' : 'vše';
      all.addEventListener('click', () => { const v = !allOn(); list.forEach((f) => { S.on[f.id] = v; }); buildFmtList(); refreshFmtSel(); buildGallery(); rerender(); });
      h.appendChild(all); grp.appendChild(h);
      list.forEach((f) => {
        const l = document.createElement('label'); const i = document.createElement('input'); i.type = 'checkbox'; i.checked = isOn(f); i.id = 'f-' + f.id;
        i.addEventListener('change', () => { S.on[f.id] = i.checked; if (!onFmts().length) { S.on[f.id] = true; i.checked = true; } buildFmtList(); refreshFmtSel(); buildGallery(); rerender(); });
        const t = document.createElement('span'); t.textContent = f.name + ' ';
        const sm = document.createElement('small'); sm.textContent = (f.name.includes('×') ? '' : `${f.W} × ${f.H} · `) + ({ all: 'všechny jazyky', czsk: 'CZ, SK', cz: 'jen CZ', one: 'jedna verze' })[f.langs];
        l.append(i, t, sm); grp.appendChild(l);
      });
      box.appendChild(grp);
    });
    const p = document.createElement('p'); p.className = 'hint';
    p.textContent = S.brand === 'rs' ? 'Firmy.cz a Google Firmy patří ke každé kampani s bannery na HP. Kontrolu před tiskem a nasazením udělá i skill „kontrola-grafiky“.' : 'Kondomshop: koncept z prosince 2026, čeká na schválení. Pusinka patří jen Růžovému slonovi, tady je žluté kolečko.';
    box.appendChild(p);
  }
  function refreshFmtSel() {
    const sel = $('#fmtSel'); sel.textContent = '';
    const list = onFmts(); if (!list.some((f) => f.id === S.fmt) && list[0]) S.fmt = list[0].id;
    D.CHANNELS.filter((c) => c.brand === S.brand).forEach((ch) => {
      const fs = list.filter((f) => f.ch === ch.id); if (!fs.length) return;
      const og = document.createElement('optgroup'); og.label = ch.name;
      fs.forEach((f) => { const o = document.createElement('option'); o.value = f.id; o.textContent = `${f.name}${f.name.includes('×') ? '' : ' · ' + f.W + ' × ' + f.H}`; og.appendChild(o); });
      sel.appendChild(og);
    });
    sel.value = S.fmt;
  }
  $('#fmtSel').addEventListener('change', (e) => { S.fmt = e.target.value; persist(); markGal(); reqMain(); });
  const stepF = (d) => { const l = onFmts(), i = l.findIndex((f) => f.id === S.fmt); S.fmt = l[(i + d + l.length) % l.length].id; $('#fmtSel').value = S.fmt; markGal(); reqMain(); persist(); };
  $('#prevF').addEventListener('click', () => stepF(-1)); $('#nextF').addEventListener('click', () => stepF(1));

  // ---------- export ----------
  let dlP = null;
  const dl = () => { if (!(window.claude && typeof window.claude.use === 'function')) return Promise.resolve(null); return dlP || (dlP = window.claude.use('downloads').catch(() => null)); };
  async function save(name, blob) {
    const d = await dl();
    if (d) {
      try { await d.save({ filename: name, data: blob }); status('Uloženo: ' + name); }
      catch (e) { status(e && e.code === 'declined' ? 'Stažení jsi zrušila.' : 'Stažení se nepodařilo (' + ((e && (e.code || e.message)) || 'chyba') + ').'); }
      return;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); status('Staženo: ' + name);
  }
  const toBlob = (c, type, q) => new Promise((res) => c.toBlob(res, type, q));
  async function encode(c, f) {
    const png = await toBlob(c, 'image/png');
    const lim = (f.maxKB || 0) * 1024;
    if (!f.jpg && (!lim || png.size <= lim)) return { blob: png, ext: 'png', over: false };
    let jpg = null;
    for (const q of [0.92, 0.88, 0.84, 0.8, 0.74, 0.68, 0.6, 0.52]) { jpg = await toBlob(c, 'image/jpeg', q); if (!lim || jpg.size <= lim) break; }
    return { blob: jpg, ext: 'jpg', over: lim && jpg.size > lim };
  }
  function fileName(f, lang, ext) {
    const c = slug(S.camp);
    let n = f.file ? f.file(c) : `${c}-${f.ch}-${f.W}x${f.H}${f.id === 'heu-l' ? '-levy' : f.id === 'heu-r' ? '-pravy' : ''}-${lang.toLowerCase()}.png`;
    return n.replace(/\.png$/, '.' + ext);
  }
  $('#btnOne').addEventListener('click', async () => {
    const f = fmt(), lang = pLang(f), c = document.createElement('canvas');
    renderTo(c, f, lang, 1, false);
    const e = await encode(c, f); save(fileName(f, lang, e.ext), e.blob);
  });
  $('#btnZip').addEventListener('click', async () => {
    const btn = $('#btnZip'); btn.disabled = true;
    try {
      const zip = new window.ZipWriter(), jobs = [], log = [];
      onFmts().forEach((f) => langsFor(f).forEach((lang) => jobs.push({ f, lang })));
      const c = document.createElement('canvas');
      for (let i = 0; i < jobs.length; i++) {
        const { f, lang } = jobs[i];
        status(`Vyrábím ${i + 1} / ${jobs.length}: ${f.name} ${lang === 'ONE' ? '' : lang}`);
        const info = renderTo(c, f, lang, 1, false), e = await encode(c, f), name = fileName(f, lang, e.ext);
        zip.addFile(`${f.folder}/${name}`, new Uint8Array(await e.blob.arrayBuffer()));
        const w = textChecks(lang).map((x) => x[1]).concat(info.warn);
        if (e.over) w.push(`Soubor má ${Math.round(e.blob.size / 1024)} kB, limit je ${f.maxKB} kB.`);
        log.push(`${f.folder}/${name}  (${Math.round(e.blob.size / 1024)} kB)` + (w.length ? '\n   - ' + [...new Set(w)].join('\n   - ') : ''));
        await new Promise((r) => setTimeout(r, 0));
      }
      const head = `Kampaň: ${S.camp}\nZnačka: ${brand().name}\nBarevná kombinace: ${combo().name}\nJazyky: ${brandLangs().join(', ')}\nVytvořeno: ${new Date().toLocaleString('cs-CZ')}\n\nNa Disk nahraj Firmy.cz a Google Firmy do stejnojmenných složek v kořeni kampaně.\nDo Basecampu jen odkaz na složku na Disku, žádné přílohy.\n\n`;
      zip.addFile('kontrola.txt', new TextEncoder().encode(head + log.join('\n\n') + '\n'));
      await save(`${slug(S.camp)}-bannery.zip`, zip.toBlob());
      status(`Hotovo: ${jobs.length} bannerů v ZIPu (kontrola.txt uvnitř).`);
    } catch (e) { status('Export se nepodařil: ' + (e && e.message ? e.message : e)); }
    btn.disabled = false;
  });

  // ---------- verze, záloha, nová kampaň ----------
  const VER_KEY = 'gb2-verze-v1';
  const loadVers = () => { try { return JSON.parse(localStorage.getItem(VER_KEY) || '[]'); } catch (e) { return []; } };
  const saveVers = (v) => { try { localStorage.setItem(VER_KEY, JSON.stringify(v)); return true; } catch (e) { status('Verzi se nepodařilo uložit (úložiště prohlížeče je plné nebo zakázané). Stáhni si zálohu do souboru.'); return false; } };
  // dvoukrokové potvrzení (okna confirm() v artefaktu nefungují)
  function twoStep(btn, label, fn) {
    if (btn.dataset.arm) { delete btn.dataset.arm; btn.textContent = label; fn(); return; }
    btn.dataset.arm = '1'; btn.textContent = 'Opravdu? Klikni znovu';
    setTimeout(() => { if (btn.dataset.arm) { delete btn.dataset.arm; btn.textContent = label; } }, 4000);
  }
  function buildVersions() {
    const ul = $('#verList'); if (!ul) return; ul.textContent = '';
    const v = loadVers();
    if (!v.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Zatím žádná uložená verze.'; ul.appendChild(li); }
    v.slice().reverse().forEach((it) => {
      const li = document.createElement('li');
      const t = document.createElement('div'); const b = document.createElement('b'); b.textContent = it.name;
      const d = document.createElement('small'); d.textContent = new Date(it.at).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
      t.append(b, d);
      const ld = document.createElement('button'); ld.type = 'button'; ld.className = 'btn ghost small'; ld.textContent = 'Načíst';
      ld.addEventListener('click', async () => { await applySnap(it.snap); status('Načtena verze „' + it.name + '“. Předchozí stav vrátíš tlačítkem Krok zpět.'); });
      const del = document.createElement('button'); del.type = 'button'; del.className = 'x'; del.textContent = '×'; del.setAttribute('aria-label', 'Smazat verzi ' + it.name);
      del.addEventListener('click', () => twoStep(del, '×', () => { saveVers(loadVers().filter((x) => x.id !== it.id)); buildVersions(); status('Verze „' + it.name + '“ smazána.'); }));
      li.append(t, ld, del); ul.appendChild(li);
    });
  }
  $('#btnVerSave').addEventListener('click', () => {
    const name = ($('#verName').value || '').trim() || `${S.camp || 'kampaň'} ${new Date().toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
    const v = loadVers(); v.push({ id: 'v' + Date.now().toString(36), name, at: Date.now(), snap: snapshot() });
    if (saveVers(v)) { $('#verName').value = ''; buildVersions(); status('Verze „' + name + '“ uložena.'); }
  });
  const blobToData = (b) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(b); });
  $('#btnBackup').addEventListener('click', async () => {
    const images = {};
    for (const it of IMGS) { if (it.src) continue; const blob = await idb.get(it.id) || await fetch(it.url).then((r) => r.blob()).catch(() => null); if (blob) images[it.id] = await blobToData(blob); }
    if (S.look && S.look.kimg) { const kb = await idb.get('kiss:' + S.look.kimg); if (kb) images['kiss:' + S.look.kimg] = await blobToData(kb); }
    const data = JSON.stringify({ app: 'generator-banneru', v: 1, at: new Date().toISOString(), state: JSON.parse(snapshot()), images });
    save(`${slug(S.camp)}-zaloha.json`, new Blob([data], { type: 'application/json' }));
  });
  $('#impFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const o = JSON.parse(await f.text());
      if (!o || o.app !== 'generator-banneru' || !o.state) throw new Error('to není záloha z Generátoru bannerů');
      for (const [id, du] of Object.entries(o.images || {})) {
        if (typeof du !== 'string' || !du.startsWith('data:image/')) continue;
        const blob = await fetch(du).then((r) => r.blob()); await idb.put(id, blob);
        const url = URL.createObjectURL(blob), el = await loadImg(url); if (el) IMGCACHE.set(id, { el, url });
      }
      await applySnap(JSON.stringify(o.state)); status('Záloha načtena. Předchozí stav vrátíš tlačítkem Krok zpět.');
    } catch (err) { status('Zálohu se nepodařilo načíst: ' + (err && err.message ? err.message : err)); }
  });
  async function resetAll() {
    const fresh = { brand: S.brand, camp: '', combo: { rs: 'gfuchs', ks: 'ks-modra' }, langs: ['CZ', 'SK'], lang: 'CZ', fmt: S.brand === 'ks' ? 'ks-d' : 'hp-d',
      T: { CZ: blankT('CZ'), SK: blankT('SK') }, on: {}, ov: {}, shadow: true, slon: { rs: 'none', ks: 'none' }, lampa: 'none', sel: 'scene', imgMeta: [] };
    await applySnap(JSON.stringify(fresh)); status('Vše je vymazané a vrácené na začátek. Předchozí stav vrátíš tlačítkem Krok zpět.');
  }
  $('#btnNew').addEventListener('click', (e) => twoStep(e.currentTarget, 'Nová prázdná kampaň', resetAll));
  $('#btnResetAll').addEventListener('click', (e) => twoStep(e.currentTarget, '⟲ Resetovat vše', resetAll));
  $('#undo').addEventListener('click', undo); $('#redo').addEventListener('click', redo);
  document.addEventListener('keydown', (e) => {
    const t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if (typing || !(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
  });

  // ---------- start ----------
  window.addEventListener('resize', reqMain);
  async function start() {
    refreshBrand(); buildImgList();
    const names = ['logo-radek', 'logo-dvaradky', 'logo-symbol', 'logo-radek-sk', 'logo-radek-bila', 'logo-radek-bila-sk'];
    const files = names.map((n) => [n, `assets/${n}.svg`]).concat([['slon-zakladni', 'assets/slon-zakladni.svg'], ['slon-s-pomuckou', 'assets/slon-s-pomuckou.svg'], ['slon-s-darkem', 'assets/slon-s-darkem.webp'], ['ks-maskot', 'assets/ks-maskot.webp'], ['lampa-v1', 'assets/lampa-v1.svg'], ['lampa-v2', 'assets/lampa-v2.svg'], ['lampa-v3', 'assets/lampa-v3.svg']]);
    await Promise.all(files.map(async ([k, src]) => { A[k] = await loadImg(src); }));
    IMGS = [];
    for (const m of (S.imgMeta || [])) { const c = await imgFor(m); if (c) IMGS.push(Object.assign({}, m, c)); }
    await ensureKissImg(); buildCombos();
    buildImgList(); rerender(); record(true); buildVersions();
    const FONTS = ['800 40px "Inter Tight"', '700 40px "Inter Tight"', '400 20px Roboto', '500 20px Roboto', '600 20px Roboto', '700 20px Montserrat', '800 20px Montserrat'];
    if (document.fonts && document.fonts.load) {
      await Promise.race([Promise.all(FONTS.map((f) => document.fonts.load(f, 'AŘžĽőțșđБб%0').catch(() => null))), new Promise((r) => setTimeout(r, 5000))]);
      rerender();
      document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => rerender());
    }
    dl();
  }
  start();
})();
