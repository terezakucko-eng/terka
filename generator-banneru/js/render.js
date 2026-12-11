/*
 * Generátor bannerů 2.0 – kreslení jednoho banneru na <canvas>.
 * Náhled i export používají stejnou funkci, takže PNG odpovídá náhledu.
 */
(function (g) {
  'use strict';
  const D = g.BG;
  const KISS = new Path2D(D.KISS_D);
  // poměry písem pro převod „horní hrana řádku → účaří“ (hhea metriky)
  const ASC = { inter: 0.96875, roboto: 0.927734 };

  let blurOK = null;
  function canBlur(ctx) {
    if (blurOK === null) { try { ctx.filter = 'blur(2px)'; blurOK = ctx.filter === 'blur(2px)'; ctx.filter = 'none'; } catch (e) { blurOK = false; } }
    return blurOK;
  }
  const hasLS = (ctx) => 'letterSpacing' in ctx;

  function font(w, fs, fam) { return `${w} ${fs}px ${fam}, Arial, sans-serif`; }
  function measure(ctx, t, f, ls) {
    ctx.font = f;
    if (!ls) return ctx.measureText(t).width;
    if (hasLS(ctx)) { ctx.letterSpacing = ls + 'px'; const w = ctx.measureText(t).width - ls; ctx.letterSpacing = '0px'; return w; }
    let w = 0; for (const ch of t) w += ctx.measureText(ch).width + ls; return w - ls;
  }
  // align: 'left' | 'center' | 'right'
  function text(ctx, t, x, y, f, color, align, ls) {
    ctx.font = f; ctx.fillStyle = color; ctx.textBaseline = 'alphabetic';
    const w = measure(ctx, t, f, ls);
    const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    ctx.textAlign = 'left';
    if (!ls) { ctx.fillText(t, x0, y); return w; }
    if (hasLS(ctx)) { ctx.letterSpacing = ls + 'px'; ctx.fillText(t, x0, y); ctx.letterSpacing = '0px'; return w; }
    let cx = x0; for (const ch of t) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + ls; }
    return w;
  }
  // zalomení: vynucené řádky (Enter) + po slovech, jen když je potřeba
  function wrap(ctx, str, f, maxW, ls) {
    const out = [];
    for (const para of String(str || '').split('\n')) {
      const words = para.trim().split(/\s+/).filter(Boolean);
      let cur = '';
      for (const w of words) {
        const t = cur ? cur + ' ' + w : w;
        if (!cur || measure(ctx, t, f, ls) <= maxW) cur = t; else { out.push(cur); cur = w; }
      }
      if (cur) out.push(cur);
    }
    return out;
  }
  const widest = (ctx, lines, f, ls) => lines.reduce((m, l) => Math.max(m, measure(ctx, l, f, ls)), 0);
  // nezlomitelné mezery po jednopísmenných předložkách a spojkách (k, s, v, z, a, i, o, u)
  const nbsp = (s) => String(s || '').replace(/(^|[\s(„])([ksvzaiouKSVZAIOU])\s+/g, '$1$2 ');

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  const hit = (a, b) => a && b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  // ---------- pozadí ----------
  function background(ctx, F, C, brand) {
    const W = F.W, H = F.H;
    if (brand.id === 'ks') {
      const [cx, cy, r] = F.glow || [W * 0.7, H * 0.5, Math.max(W, H) * 0.4];
      const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      gr.addColorStop(0, C.bg1); gr.addColorStop(1, C.bg);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); return;
    }
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    if (C.grad) {
      const gr = ctx.createLinearGradient(0.018 * W, 0.99 * H, 1.19 * W, 0.346 * H);
      gr.addColorStop(0, C.bg); gr.addColorStop(1, C.bg2 || '#FFFFFF');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    }
  }
  // barva pusinky v pozadí: plná, nebo přechod (vlevo dole → vpravo nahoře) v souřadnicích tvaru 1484 × 1000
  // kint = síla přechodu 0–1: u přechodu míchá druhou barvu, u plné barvy pusinku do druhé strany zprůhlední.
  // kdir: 'diag' ↗, 'diagd' ↘, 'diagl' ↖, 'diagld' ↙, 'lr' →, 'rl' ←
  const rgb = (h) => { const n = parseInt(String(h).slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  function kissFill(ctx, C) {
    const t = C.kint == null ? (C.kiss2 ? 1 : 0) : C.kint;
    if (t <= 0) return C.kiss;
    const a = rgb(C.kiss);
    let end;
    if (C.kiss2) { const b = rgb(C.kiss2); end = `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`; }
    else end = `rgba(${a.join(',')},${(1 - t).toFixed(3)})`;
    const d = C.kdir || 'diag';
    // odkud kam: barva pusinky začíná v prvním bodě a přechází k druhému (souřadnice tvaru 1484 × 1000)
    const P = { diag: [0, 1000, 1484, 0], diagd: [0, 0, 1484, 1000], diagl: [1484, 1000, 0, 0], diagld: [1484, 0, 0, 1000], lr: [0, 500, 1484, 500], rl: [1484, 500, 0, 500] }[d] || [0, 1000, 1484, 0];
    const g = ctx.createLinearGradient(P[0], P[1], P[2], P[3]);
    g.addColorStop(0, C.kiss); g.addColorStop(1, end); return g;
  }
  // box rozmazané pusinky v pozadí: šablona + posun a velikost (od středu) z úprav formátu
  function kissRect(F, ov) {
    const [x0, y0, w0, h0] = F.kiss, s = ov.s || 1, w = w0 * s, h = h0 * s;
    const cx = x0 + w0 / 2 + (ov.dx || 0), cy = y0 + h0 / 2 + (ov.dy || 0);
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }
  // obrázek vložený do pusinky: vyplní tvar (jako cover), okraj se změkčí rozmazanou maskou
  function kissPhoto(ctx, r, C, sc, bl) {
    const el = C.kimgEl, soft = bl * (C.ksoft != null ? C.ksoft : 0.35), p = soft * 2.5;
    const oc = document.createElement('canvas'); oc.width = Math.max(1, Math.ceil((r.w + 2 * p) * sc)); oc.height = Math.max(1, Math.ceil((r.h + 2 * p) * sc));
    const o = oc.getContext('2d'); o.scale(sc, sc); o.translate(p, p);
    const iw = el.naturalWidth || el.width, ih = el.naturalHeight || el.height, k = Math.max(r.w / iw, r.h / ih);
    o.drawImage(el, (r.w - iw * k) / 2, (r.h - ih * k) / 2, iw * k, ih * k);
    o.globalCompositeOperation = 'destination-in';
    if (soft > 0.5 && canBlur(o)) o.filter = `blur(${soft * sc}px)`;
    o.scale(r.w / 1484, r.h / 1000); o.fillStyle = '#000'; o.fill(KISS);
    ctx.save(); ctx.globalAlpha = C.ko; ctx.drawImage(oc, r.x - p, r.y - p, r.w + 2 * p, r.h + 2 * p); ctx.restore();
  }
  function kiss(ctx, F, C, ov, sc) {
    if (!F.kiss || !(C.kiss || C.kimgEl)) return;
    const r = kissRect(F, ov), x = r.x, y = r.y, w = r.w, h = r.h;
    // Visualbook › Grafické prvky › Rozostřená pusinka: rozostřit „do ztracena“, sílu přizpůsobit velikosti pusinky.
    // Povolené příklady mají rozptyl ≈ 0,10–0,12 výšky pusinky, zakázaný „nedostatečně rozostřená“ ≈ 0,04 (změřeno 11. 12. 2026).
    // Figma šablona má blur 67 (≈ 0,054 výšky), to je blízko zakázanému příkladu, proto platí visualbook.
    const bl = 0.11 * h;
    if (C.kimgEl) { kissPhoto(ctx, r, C, sc, bl); return; }
    ctx.save(); ctx.globalAlpha = C.ko;
    if (canBlur(ctx)) {
      ctx.filter = `blur(${bl * sc}px)`;
      ctx.translate(x, y); ctx.scale(w / 1484, h / 1000); ctx.fillStyle = kissFill(ctx, C); ctx.fill(KISS);
    } else { // náhradní rozmazání (Safari): malé plátno roztažené na velikost
      const k = Math.max(4, bl * 0.8), oc = document.createElement('canvas'); oc.width = Math.max(4, Math.round(w / k)); oc.height = Math.max(4, Math.round(h / k));
      const o = oc.getContext('2d'); o.scale(oc.width / 1484, oc.height / 1000); o.fillStyle = kissFill(o, C); o.fill(KISS);
      ctx.imageSmoothingQuality = 'high'; ctx.drawImage(oc, x, y, w, h);
    }
    ctx.restore();
  }

  // ---------- pusinka se slevou ----------
  function labelBox(F, lang, ov) {
    let L = F.label;
    if (F.labelBy) L = F.labelBy[lang === 'SK' ? 'sk' : 'cz'] || F.labelBy.cz || L;
    if (!L) return null;
    const s = ov.s || 1, w = L[2] * s, round = F.brand === 'ks';
    const h = round ? w : w * 1000 / 1484;
    const cx = L[0] + L[2] / 2 + (ov.dx || 0), cy = L[1] + (round ? L[2] : L[2] * 1000 / 1484) / 2 + (ov.dy || 0);
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }
  function label(ctx, B, T, C, brand, sc) {
    const { x, y, w, h } = B, head = brand.head, t = C.t;
    const word = (T.lw || '').toUpperCase(), num = (T.num || '').trim(), mode = T.labelMode || 'sleva';
    ctx.save(); ctx.translate(x, y);
    if (brand.labelShape === 'circle') {
      ctx.translate(w / 2, h / 2); ctx.rotate(-12 * Math.PI / 180);
      ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 30 * sc; ctx.shadowOffsetY = 8 * sc;
      ctx.beginPath(); ctx.arc(0, 0, w / 2, 0, Math.PI * 2); ctx.fillStyle = t.label; ctx.fill(); ctx.shadowColor = 'transparent';
      const fn = w * 0.36;
      if (mode === 'text') { fit1(ctx, word, 0, fn * 0.35, w * 0.8, fn * 0.62, 'Montserrat', 800, t.labelText); }
      else {
        if (word) fit1(ctx, word, 0, -w * 0.15, w * 0.62, w * 0.08, 'Montserrat', 800, t.labelText, 0.08 * w * 0.08);
        numPct(ctx, num, T.pct !== false, 0, word ? w * 0.17 : w * 0.12, fn, 0.62, 'Montserrat', t.labelText, w * 0.86);
      }
    } else {
      ctx.scale(w / 1484, h / 1000); ctx.fillStyle = t.label; ctx.fill(KISS); ctx.setTransform(ctx.getTransform().scale(1484 / w, 1000 / h));
      if (mode === 'text') fit1(ctx, word, w / 2, h * 0.58, w * 0.66, w * 0.16, head, 800, t.labelText);
      else {
        // poměry podle komponenty Label ve Figmě „Růžový slon – PPC bannery“ (ověřeno 11. 12. 2026)
        if (word) fit1(ctx, word, w / 2, h * 0.353, w * 0.62, w / 9, head, 800, t.labelText);
        numPct(ctx, num, T.pct !== false, w / 2, h * 0.708, w * 0.2778, 0.54, head, t.labelText, w * 0.66, 0.1, h * 0.012);
      }
    }
    ctx.restore();
  }
  function fit1(ctx, s, cx, base, maxW, fs, fam, wgt, color, ls) {
    let f = font(wgt, fs, fam), tw = measure(ctx, s, f, ls);
    if (tw > maxW) { fs *= maxW / tw; f = font(wgt, fs, fam); }
    text(ctx, s, cx, base, f, color, 'center', ls);
  }
  // gap = mezera mezi číslem a „%“ (násobek velikosti čísla), lift = o kolik výš je účaří „%“
  function numPct(ctx, num, pct, cx, base, fn, pr, fam, color, maxW, gap, lift) {
    if (!num) return;
    gap = gap == null ? 0.03 : gap; lift = lift || 0;
    let fN = font(800, fn, fam), fP = font(800, fn * pr, fam);
    let wn = measure(ctx, num, fN), wp = pct ? measure(ctx, '%', fP) + fn * gap : 0;
    if (wn + wp > maxW) { const k = maxW / (wn + wp); fn *= k; fN = font(800, fn, fam); fP = font(800, fn * pr, fam); wn *= k; wp *= k; lift *= k; }
    const x0 = cx - (wn + wp) / 2;
    text(ctx, num, x0, base, fN, color, 'left');
    if (pct) text(ctx, '%', x0 + wn + fn * gap, base - lift, fP, color, 'left');
  }

  // ---------- obrázky (produkty, fotka pozadí, slon) ----------
  // Automatické místo pro produkty v PPC šablonách: největší skupina, která se nekryje s textem, tlačítkem a logem
  // a pusinku se slevou zakryje nejvýš lehounce (do 8 % plochy).
  const autoCache = new Map();
  function autoScene(F, aspect, lab) {
    const key = F.id + '|' + aspect.toFixed(2) + '|' + (lab ? lab.x.toFixed(0) + ',' + lab.y.toFixed(0) + ',' + lab.w.toFixed(0) : '-');
    if (autoCache.has(key)) return autoCache.get(key);
    const W = F.W, H = F.H, m = 0.03 * Math.min(W, H), obs = [];
    const P = F.txt || {};
    if (P.hb) obs.push({ x: P.hb[0] - m, y: P.hb[1] - m, w: P.hb[2] + 2 * m, h: P.hb[3] + 2 * m });
    if (P.btn) { const b = P.btn.b; obs.push({ x: b[0] - m, y: b[1] - m, w: b[2] + 2 * m, h: b[3] + 2 * m }); }
    if (F.logo) { const b = F.logo.b; obs.push({ x: b[0] - m, y: b[1] - m, w: b[2] + 2 * m, h: b[3] + 2 * m }); }
    const maxB = F.safeY ? F.safeY[1] : H;
    const inter = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    let best = null;
    for (let h = Math.min(H, maxB) * 0.95; h >= H * 0.22 && !best; h -= H * 0.03) {
      const w = h * aspect; if (w > W * 0.9) continue;
      for (let bottom = maxB + (F.safeY ? 0 : h * 0.06); bottom >= h * 0.9 && bottom >= H * 0.6; bottom -= H * 0.03) {
        for (let x = -w * 0.04; x + w <= W + w * 0.06; x += W * 0.02) {
          const r = { x: x + w * 0.1, y: bottom - h, w: w * 0.8, h: h * 0.95 };
          if (obs.some((o) => inter(o, r) > 0)) continue;
          let d = 0;
          if (lab) { if (inter(lab, { x, y: bottom - h, w, h }) > 0.08 * lab.w * lab.h) continue; d = Math.hypot(lab.x + lab.w / 2 - (x + w / 2), lab.y + lab.h / 2 - (bottom - h / 2)); }
          const sc = d - bottom * 0.2;
          if (!best || sc < best.sc) best = { sc, cx: x + w / 2, bottom, h };
        }
      }
    }
    const res = best || F.scene;
    autoCache.set(key, res); return res;
  }
  function sceneLayout(F, imgs, ov, lab, itemOv, realSize) {
    const items = imgs.filter((i) => !i.bg && i.el);
    if (!items.length) return null;
    let base = F.scene;
    if (F.ppc || F.autoScene) {
      const asp = items.reduce((a, i) => a + (i.rel || 1) * i.el.naturalWidth / Math.max(1, i.el.naturalHeight), 0) - 0.06 * (items.length - 1);
      base = autoScene(F, asp, lab);
    }
    const s = ov.s || 1, h = base.h * s, gap = -0.06 * h;
    const parts = items.map((i, n) => { const hh = h * (i.rel || 1), ww = hh * i.el.naturalWidth / Math.max(1, i.el.naturalHeight); return { id: i.id, el: i.el, w: ww, h: hh, rot: i.rot || 0, z: i.z != null ? i.z : n }; });
    const total = parts.reduce((a, p) => a + p.w, 0) + gap * (parts.length - 1);
    let x = base.cx + (ov.dx || 0) - total / 2;
    const bottom = base.bottom + (ov.dy || 0);
    let top = bottom;
    parts.forEach((p) => { p.x = x; p.y = bottom - p.h; x += p.w + gap; });
    // úpravy jednotlivých produktů v tomto formátu: posun a velikost (od spodního středu), otočení kolem středu
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    parts.forEach((p) => {
      const io = (itemOv || {})[p.id] || {}, k = realSize ? 1 : (io.s || 1); // ve skutečných velikostech se mění jen celá skupina
      if (k !== 1) { const cx = p.x + p.w / 2, b = p.y + p.h; p.w *= k; p.h *= k; p.x = cx - p.w / 2; p.y = b - p.h; }
      p.x += io.dx || 0; p.y += io.dy || 0;
      const a = p.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), bw = p.w * c + p.h * s, bh = p.w * s + p.h * c;
      p.box = { x: p.x + p.w / 2 - bw / 2, y: p.y + p.h / 2 - bh / 2, w: bw, h: bh };
      x0 = Math.min(x0, p.box.x); y0 = Math.min(y0, p.box.y); x1 = Math.max(x1, p.box.x + p.box.w); y1 = Math.max(y1, p.box.y + p.box.h);
    });
    return { parts, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, bottom: y1 };
  }
  function drawCover(ctx, el, W, H) {
    const r = Math.max(W / el.naturalWidth, H / el.naturalHeight), w = el.naturalWidth * r, h = el.naturalHeight * r;
    ctx.drawImage(el, (W - w) / 2, (H - h) / 2, w, h);
  }
  // lampa z visualbooku (V1 bez kouře, V2 a V3 s kouřem); svg je čtverec s okrajem, proto mírně pod spodní hranu scény
  function lampaBox(F, el, scene, sl, ov) {
    if (!el) return null;
    const s = ov.s || 1, h = F.scene.h * 0.5 * s, w = h * el.naturalWidth / Math.max(1, el.naturalHeight);
    const bottom = (scene ? scene.bottom : F.scene.bottom) + h * 0.14 + (ov.dy || 0);
    const left = sl ? sl.x - w * 0.55 : scene ? scene.box.x - w * 0.8 : F.scene.cx - w / 2;
    return { x: left + (ov.dx || 0), y: bottom - h, w, h };
  }
  function slonBox(F, el, scene, ov) {
    if (!el) return null;
    const s = ov.s || 1, h = F.scene.h * 0.78 * s, w = h * el.naturalWidth / Math.max(1, el.naturalHeight);
    const bottom = (scene ? scene.bottom : F.scene.bottom) + (ov.dy || 0);
    const cx = (scene ? scene.box.x - w * 0.32 : F.scene.cx) + (ov.dx || 0);
    return { x: cx - w / 2, y: bottom - h, w, h };
  }

  // ---------- logo ----------
  function logoAsset(F, lang, C, A) {
    if (!F.logo) return { el: null };
    const dark = C.t.logo === 'bila';
    let key = null;
    if (lang === 'CZ' || lang === 'ONE') key = F.logo.t;
    else if (lang === 'SK') key = F.logo.t === 'symbol' ? 'symbol' : 'radek-sk';
    if (!key) return { el: null, missing: true };
    const white = { radek: 'radek-bila', 'radek-sk': 'radek-bila-sk' };
    if (dark && white[key]) return { el: A['logo-' + white[key]] };
    return { el: A['logo-' + key], tint: dark ? '#FFFFFF' : null };
  }
  const tintCache = new Map();
  function tinted(el, color) {
    const k = el.src + color; if (tintCache.has(k)) return tintCache.get(k);
    const c = document.createElement('canvas'); c.width = el.naturalWidth * 4 || 400; c.height = el.naturalHeight * 4 || 100;
    const o = c.getContext('2d'); o.drawImage(el, 0, 0, c.width, c.height); o.globalCompositeOperation = 'source-in'; o.fillStyle = color; o.fillRect(0, 0, c.width, c.height);
    tintCache.set(k, c); return c;
  }
  function drawContain(ctx, el, b) {
    const iw = el.naturalWidth || el.width, ih = el.naturalHeight || el.height, r = Math.min(b[2] / iw, b[3] / ih);
    const w = iw * r, h = ih * r; ctx.drawImage(el, b[0] + (b[2] - w) / 2, b[1] + (b[3] - h) / 2, w, h);
  }

  // ---------- tlačítko ----------
  function cta(ctx, s, geo, brand, C, sc, info) {
    if (!s) return null;
    const ks = brand.id === 'ks', fam = brand.head, wgt = ks ? 700 : 800, ls0 = ks ? 0.02 : 0;
    let fs = geo.fs, f = font(wgt, fs, fam), tw = measure(ctx, s, f, ls0 * fs);
    const pad = geo.px, maxW = geo.maxW;
    if (tw + 2 * pad > maxW) { fs *= (maxW - 2 * pad) / tw; f = font(wgt, fs, fam); tw = measure(ctx, s, f, ls0 * fs); info.warn.push('Text tlačítka je delší, písmo je zmenšené.'); }
    const w = Math.max(geo.minW || 0, tw + 2 * pad), h = geo.h;
    const x = geo.anchor === 'center' ? geo.cx - w / 2 : geo.anchor === 'right' ? geo.right - w : geo.x;
    ctx.save();
    if (ks) { ctx.shadowColor = C.t.glow; ctx.shadowBlur = 28 * sc; }
    roundRect(ctx, x, geo.y, w, h, h / 2); ctx.fillStyle = C.t.cta; ctx.fill(); ctx.restore();
    text(ctx, s, x + w / 2, geo.y + h / 2 + 0.36 * fs, f, C.t.ctaText, 'center', ls0 * fs);
    return { x, y: geo.y, w, h };
  }

  // ---------- texty: zamčená mřížka ----------
  function gridText(ctx, F, T, brand, C, sc, info) {
    const G = F.txt, al = G.al === 'C' ? 'center' : 'left', x = G.x, t = C.t, ks = brand.id === 'ks';
    const kfam = brand.kickFont || brand.body, boxes = [];
    const add = (bx, by, bw, bh) => boxes.push({ x: al === 'center' ? bx - bw / 2 : bx, y: by, w: bw, h: bh });
    // nadtitulek
    if (G.kick && T.kick) {
      const ls = ks ? 0.16 : 0.23; let fs = G.kick.fs, s = T.kick.toUpperCase();
      let f = font(brand.kickW, fs, kfam), w = measure(ctx, s, f, ls * fs);
      const kmax = G.kick.maxW || G.maxW;
      if (w > kmax) { fs *= kmax / w; f = font(brand.kickW, fs, kfam); w = measure(ctx, s, f, ls * fs); }
      text(ctx, s, x, G.kick.base, f, t.kick, al, ls * fs); add(x, G.kick.base - fs * 0.75, w, fs);
    } else if (!G.kick && T.kick) info.warn.push('Nadtitulek se v tomto formátu nezobrazuje.');
    // nadpis: láme se, nezmenšuje; zmenší se, jen když nestačí ani max. počet řádků
    let last = G.h.base - G.h.lh;
    if (T.h) {
      const fs0 = G.h.fs; let fs = fs0, f, lines;
      for (;;) {
        f = font(brand.headW, fs, brand.head); lines = wrap(ctx, nbsp(T.h), f, G.h.maxW || G.maxW, -0.01 * fs);
        if ((lines.length <= G.h.max && widest(ctx, lines, f, -0.01 * fs) <= (G.h.maxW || G.maxW) + 0.5) || fs < fs0 * 0.55) break;
        fs -= fs0 * 0.02;
      }
      if (fs < fs0) info.shrink = Math.round(fs / fs0 * 100);
      const lh = G.h.lh * fs / fs0;
      lines.forEach((l, i) => {
        const col = ks && i === lines.length - 1 && lines.length > 1 ? t.h2 : t.h;
        const w = text(ctx, l, x, G.h.base + i * lh, f, col, al, -0.01 * fs); add(x, G.h.base + i * lh - fs * 0.75, w, fs * 0.95);
      });
      last = G.h.base + (lines.length - 1) * lh;
    }
    // podnadpis: 56 px pod posledním řádkem nadpisu (HP), u 3 řádků se posouvá s ním
    if (G.sub && T.sub) {
      const subFam = G.sub.font === 'kick' ? kfam : brand.body, subW = G.sub.font === 'kick' ? brand.kickW : 400;
      const f = font(subW, G.sub.fs, subFam), lines = wrap(ctx, nbsp(T.sub), f, G.sub.maxW || G.maxW);
      lines.forEach((l, i) => { const b = last + G.sub.gap + i * G.sub.lh; const w = text(ctx, l, x, b, f, t.sub, al); add(x, b - G.sub.fs * 0.75, w, G.sub.fs); });
      const bottom = last + G.sub.gap + (lines.length - 1) * G.sub.lh;
      if (G.cta && bottom > G.cta.y - 8) info.warn.push('Podnadpis zasahuje do tlačítka. Zkrať text nebo nadpis.');
    }
    if (G.cta && T.cta) {
      const c = G.cta, b = cta(ctx, T.cta.toUpperCase(), { fs: c.fs, px: c.px, h: c.h, y: c.y, x: c.x, cx: c.cx, anchor: c.cx != null ? 'center' : 'left', maxW: c.maxW }, brand, C, sc, info);
      if (b) info.cta = b;
    }
    info.text = boxes;
  }

  // ---------- texty: PPC šablona (box nadpisu z Figmy) ----------
  function boxText(ctx, F, T, brand, C, sc, info) {
    const P = F.txt, [bx, by, bw, bh] = P.hb, C2 = P.al === 'C', al = C2 ? 'center' : 'left', x = C2 ? bx + bw / 2 : bx, t = C.t;
    const kick = (P.k && T.kick) ? T.kick.toUpperCase() : '';
    if (!P.k && T.kick) info.warn.push('Nadtitulek se v tomto formátu nezobrazuje (šablona ho nemá).');
    let s = 1, kl = [], hl = [], kf, hf;
    for (;;) {
      const ks = P.k ? P.k.fs * s : 0, hs = P.hs * s;
      kf = font(P.k ? P.k.w : 600, ks, brand.body); hf = font(brand.headW, hs, brand.head);
      kl = kick ? wrap(ctx, kick, kf, bw, 0.2 * ks) : [];
      hl = T.h ? wrap(ctx, nbsp(T.h), hf, bw, -0.01 * hs) : [];
      const hgt = (kl.length ? kl.length * P.k.kh * s + P.k.gap * s : 0) + hl.length * hs * 1.1;
      const ok = hgt <= bh + 0.5 && widest(ctx, hl, hf, -0.01 * hs) <= bw + 0.5 && widest(ctx, kl, kf, 0.2 * ks) <= bw + 0.5;
      if (ok || s <= 0.55) break; s -= 0.03;
    }
    if (s < 1) info.shrink = Math.round(s * 100);
    const boxes = []; let y = by;
    if (kl.length) {
      const ks = P.k.fs * s, kh = P.k.kh * s;
      kl.forEach((l) => { const b = y + (kh - 1.1719 * ks) / 2 + ASC.roboto * ks; const w = text(ctx, l, x, b, kf, t.kick, al, 0.2 * ks); boxes.push({ x: C2 ? x - w / 2 : x, y, w, h: kh }); y += kh; });
      y += P.k.gap * s;
    }
    const hs = P.hs * s;
    hl.forEach((l) => { const b = y + (1.1 - 1.2109) / 2 * hs + ASC.inter * hs; const w = text(ctx, l, x, b, hf, t.h, al, -0.01 * hs); boxes.push({ x: C2 ? x - w / 2 : x, y, w, h: hs * 1.1 }); y += hs * 1.1; });
    if (P.sub && T.sub) {
      const f = font(400, P.sub.fs, brand.body), lines = wrap(ctx, nbsp(T.sub), f, bw);
      y += P.sub.gap;
      lines.forEach((l) => { const b = y + ASC.roboto * P.sub.fs + 0.064 * P.sub.fs; const w = text(ctx, l, x, b, f, t.sub, al); boxes.push({ x: C2 ? x - w / 2 : x, y, w, h: P.sub.fs * 1.3 }); y += P.sub.fs * 1.3; });
    }
    if (P.btn && T.cta) {
      const [x0, y0, w0, h0] = P.btn.b, cxb = x0 + w0 / 2;
      const anchor = Math.abs(cxb - F.W / 2) < 2 || C2 ? 'center' : (x0 <= bx + 1 ? 'left' : 'right');
      const b = cta(ctx, T.cta.toUpperCase(), { fs: P.btn.fs, px: h0 * 0.5, h: h0, y: y0, x: x0, cx: cxb, right: x0 + w0, anchor, minW: w0, maxW: Math.min(F.W - 16, Math.max(w0 * 1.6, w0 + 60)) }, brand, C, sc, info);
      if (b) info.cta = b;
    }
    info.text = boxes;
  }

  /**
   * Nakreslí banner. o = { lang, T (texty jazyka), combo, brand, imgs, slonEl, assets, ov (úpravy formátu), scale, guides, sel }
   * Vrací info s boxy prvků (pro tažení myší) a upozorněními.
   */
  function render(ctx, F, o) {
    const sc = o.scale || 1, C = o.combo, brand = o.brand, ov = o.ov || {}, T = o.T || {};
    const info = { warn: [], shrink: null, text: [], cta: null, label: null, scene: null, slon: null, kiss: null };
    ctx.save(); ctx.setTransform(sc, 0, 0, sc, 0, 0);
    background(ctx, F, C, brand);
    const bgImg = (o.imgs || []).find((i) => i.bg && i.el);
    if (bgImg) drawCover(ctx, bgImg.el, F.W, F.H);
    if (brand.id === 'rs') kiss(ctx, F, C, ov.kiss || {}, sc);
    if (F.kiss) info.kiss = kissRect(F, ov.kiss || {});

    const lab = (!F.noLabel && T.labelMode !== 'off' && (T.num || T.lw)) ? labelBox(F, o.lang, ov.label || {}) : null;
    const scene = sceneLayout(F, o.imgs || [], ov.scene || {}, lab ? labelBox(F, o.lang, {}) : null, ov.items || {}, o.realSize);
    const sl = slonBox(F, o.slonEl, scene, ov.slon || {});
    if (lab) { label(ctx, lab, T, C, brand, sc); info.label = lab; }
    if (sl) { ctx.drawImage(o.slonEl, sl.x, sl.y, sl.w, sl.h); info.slon = sl; }
    const lp = lampaBox(F, o.lampaEl, scene, sl, ov.lampa || {});
    if (lp) { ctx.drawImage(o.lampaEl, lp.x, lp.y, lp.w, lp.h); info.lampa = lp; }
    if (scene) {
      ctx.save();
      if (o.shadow !== false) { ctx.shadowColor = C.dark ? 'rgba(10,0,30,.45)' : 'rgba(36,10,73,.22)'; ctx.shadowBlur = 0.05 * scene.box.h * sc; ctx.shadowOffsetY = 0.025 * scene.box.h * sc; }
      scene.parts.slice().sort((a, b) => a.z - b.z).forEach((p) => {
        ctx.save(); ctx.translate(p.x + p.w / 2, p.y + p.h / 2); if (p.rot) ctx.rotate(p.rot * Math.PI / 180);
        ctx.drawImage(p.el, -p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
        info['item:' + p.id] = p.box; (info.parts = info.parts || {})['item:' + p.id] = { x: p.x, y: p.y, w: p.w, h: p.h, rot: p.rot, el: p.el };
      });
      info.items = scene.parts.slice().sort((a, b) => b.z - a.z).map((p) => 'item:' + p.id);
      ctx.restore(); info.scene = scene.box;
    }
    if (F.txt && o.lang !== 'ONE') {
      const lg = logoAsset(F, o.lang, C, o.assets || {});
      if (lg.el) { drawContain(ctx, lg.tint ? tinted(lg.el, lg.tint) : lg.el, F.logo.b); info.logo = { x: F.logo.b[0], y: F.logo.b[1], w: F.logo.b[2], h: F.logo.b[3] }; }
      else if (lg.missing) info.warn.push('Pro tento jazyk nemáme logo (Sexy Elephant), logo vynecháno.');
      if (F.txt.mode === 'grid') gridText(ctx, F, T, brand, C, sc, info); else boxText(ctx, F, T, brand, C, sc, info);
    }

    // ---------- kontrola rozložení ----------
    if (info.shrink) info.warn.push(`Nadpis je zmenšený na ${info.shrink} %. Dlouhý nadpis se má lámat; zmenšit se smí jen jazyk, kterému nestačí ani to (BG).`);
    if (lab) {
      const inner = { x: lab.x + lab.w * 0.2, y: lab.y + lab.h * 0.15, w: lab.w * 0.6, h: lab.h * 0.7 };
      if (info.text.some((b) => hit(b, inner)) || hit(info.cta, inner) || hit(info.logo, inner)) info.warn.push('Pusinka se slevou se kryje s textem, logem nebo tlačítkem.');
      if (lab.x < -1 || lab.y < -1 || lab.x + lab.w > F.W + 1 || lab.y + lab.h > F.H + 1) info.warn.push('Pusinka se slevou přetéká okraj banneru.');
      if (sl && hit({ x: sl.x + sl.w * 0.2, y: sl.y + sl.h * 0.05, w: sl.w * 0.6, h: sl.h * 0.9 }, { x: lab.x + lab.w * 0.25, y: lab.y + lab.h * 0.25, w: lab.w * 0.5, h: lab.h * 0.5 })) info.warn.push((brand.id === 'ks' ? 'Maskot' : 'Slon') + ' zakrývá text pusinky. Posuň ho tažením.');
      if (scene) {
        const L = { x: lab.x + lab.w * 0.25, y: lab.y + lab.h * 0.25, w: lab.w * 0.5, h: lab.h * 0.5 };
        const covered = scene.parts.some((p) => hit({ x: p.box.x + p.box.w * 0.15, y: p.box.y + p.box.h * 0.05, w: p.box.w * 0.7, h: p.box.h * 0.9 }, L));
        if (covered) info.warn.push('Produkty zakrývají text pusinky. Má být lehounce za nimi, nebo s jasnou mezerou.');
      }
    }
    if (scene) {
      if (info.cta && hit({ x: scene.box.x + scene.box.w * 0.1, y: scene.box.y, w: scene.box.w * 0.8, h: scene.box.h }, info.cta)) info.warn.push('Produkty zasahují do tlačítka.');
      if (F.sceneMaxBottom && scene.bottom > F.sceneMaxBottom + 0.5) info.warn.push(`Scéna má končit nejpozději y ${F.sceneMaxBottom} (14 px nad tlačítkem).`);
      if (info.text.some((b) => hit(b, { x: scene.box.x + scene.box.w * 0.12, y: scene.box.y + scene.box.h * 0.08, w: scene.box.w * 0.76, h: scene.box.h * 0.9 }))) info.warn.push('Produkty se překrývají s textem.');
      if (F.safeY && scene.bottom > F.safeY[1] + 1) info.warn.push(`Story: scéna má končit do y ${F.safeY[1]} (pole pro odpověď).`);
    }

    // ---------- vodítka v náhledu ----------
    if (o.guides) {
      ctx.save(); ctx.lineWidth = 1.5 / sc; ctx.setLineDash([6 / sc, 5 / sc]);
      if (F.safe) { ctx.strokeStyle = '#11AAAA'; ctx.strokeRect(F.safe[0] + 0.5, F.safe[1] + 0.5, F.safe[2] - 1, F.safe[3] - 1); }
      if (F.safeY) { ctx.strokeStyle = '#11AAAA'; [F.safeY[0], F.safeY[1]].forEach((yy) => { ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(F.W, yy); ctx.stroke(); }); }
      if (F.sceneMaxBottom) { ctx.strokeStyle = '#11AAAA'; ctx.beginPath(); ctx.moveTo(0, F.sceneMaxBottom); ctx.lineTo(F.W, F.sceneMaxBottom); ctx.stroke(); }
      const sel = o.sel && info[o.sel];
      if (sel) { ctx.setLineDash([]); ctx.lineWidth = 2 / sc; ctx.strokeStyle = '#11AAAA'; ctx.strokeRect(sel.x, sel.y, sel.w, sel.h); }
      ctx.restore();
    }
    ctx.restore();
    return info;
  }

  g.BG.render = render;
  g.BG.textOps = { measure, wrap, nbsp };
})(window);
