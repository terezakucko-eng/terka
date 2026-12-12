/* Záložka „Do generátoru“: běží na detailu produktu na ruzovyslon.cz (cz i sk).
   Najde fotky produktu a délku v cm, nechá vybrat fotku a zkopíruje balíček pro Generátor bannerů.
   Celá funkce se převádí na odkaz javascript:, proto nesmí používat nic mimo sebe. */
window.GB_ZALOZKA = function () {
  var ID = 'gb-zalozka';
  var old = document.getElementById(ID); if (old) old.remove();
  var d = document, txt = (d.body.textContent || '').replace(/\s+/g, ' ');
  var name = ((d.querySelector('h1') || {}).textContent || d.title || 'Produkt').replace(/\s+/g, ' ').trim();

  /* --- velikost --- */
  var num = function (s) { return parseFloat(String(s).replace(',', '.')); };
  var toCm = function (v, u) { return /mm/i.test(u) ? v / 10 : v; };
  var N = '(\\d+(?:[.,]\\d+)?)', U = '\\s*(mm|cm)';
  var found = null, m, re, BAD = /kabel|[šs][ňn][ůu]r|popruh|[řr]emen|[řr]et[íi]z/i;
  var pick = function (lbl, v) { if (v > 0 && v < 400 && (!found || v > found.v)) found = { lbl: lbl, v: Math.round(v * 10) / 10 }; };
  re = new RegExp('celkov[^\\s\\d]* d[ée]lk[^\\s\\d]*[^0-9]{0,30}' + N + U, 'gi');
  while ((m = re.exec(txt))) { if (!BAD.test(m[0])) pick('celková délka', toCm(num(m[1]), m[2])); }
  if (!found) {
    re = new RegExp('(\\S+\\s)?d[ée]lk[^\\s\\d]*[^0-9]{0,30}' + N + U, 'gi');
    while ((m = re.exec(txt))) { if (!/vlo[žz]|zasou|zasun|pou[žz]it|vsun|insert/i.test(m[1] || '') && !BAD.test(m[0])) pick('délka', toCm(num(m[2]), m[3])); }
  }
  if (!found) {
    re = new RegExp('rozm[ěe]r[^\\s\\d]*[^0-9]{0,30}' + N + '(?:\\s*[x×]\\s*' + N + ')?(?:\\s*[x×]\\s*' + N + ')?' + U, 'gi');
    while ((m = re.exec(txt))) [m[1], m[2], m[3]].forEach(function (x) { if (x) pick('rozměry', toCm(num(x), m[4])); });
  }
  if (!found) {
    re = new RegExp('(v[ýy][šs]k[^\\s\\d]*|[šs][íi][řr]k[^\\s\\d]*|pr[ůu]m[ěe]r[^\\s\\d]*)[^0-9]{0,30}' + N + U, 'gi');
    while ((m = re.exec(txt))) pick(m[1].toLowerCase(), toCm(num(m[2]), m[3]));
  }

  /* --- fotky --- */
  var urls = [], add = function (u) {
    if (!u || /^data:/.test(u)) return;
    try { u = new URL(u, location.href).href; } catch (e) { return; }
    if (!/\.(png|jpe?g|webp)(\?|$)/i.test(u)) return;
    if (!/\/product|product-gallery/i.test(u)) return;
    u = u.replace(/(\/content\/images\/product\/)[^/]+\//, '$1detail-popup/')
      .replace(/(product-gallery-fe\/)(main|mobile|thumb[^/]*)\//, '$1popup/');
    if (urls.indexOf(u) < 0) urls.push(u);
  };
  d.querySelectorAll('img, source, a[href], meta[property="og:image"]').forEach(function (e) {
    add(e.getAttribute('content')); add(e.getAttribute('href'));
    ['src', 'data-src', 'data-lazy', 'data-original', 'data-zoom-image', 'data-large', 'data-full'].forEach(function (a) { add(e.getAttribute(a)); });
    ['srcset', 'data-srcset'].forEach(function (a) { (e.getAttribute(a) || '').split(',').forEach(function (p) { add(p.trim().split(/\s+/)[0]); }); });
  });
  d.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
    (s.textContent.match(/https?:[^"\s]+\.(?:png|jpe?g|webp)/gi) || []).forEach(add);
  });
  urls = urls.slice(0, 24);

  /* --- panel --- */
  var box = d.createElement('div'); box.id = ID;
  box.style.cssText = 'position:fixed;z-index:2147483647;top:16px;right:16px;width:min(440px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#fff;color:#240A49;border-radius:16px;box-shadow:0 12px 40px rgba(36,10,73,.35);font:14px/1.4 system-ui,sans-serif;padding:16px';
  var h = function (tag, css, t) { var e = d.createElement(tag); if (css) e.style.cssText = css; if (t != null) e.textContent = t; return e; };
  var close = h('button', 'position:absolute;top:8px;right:10px;border:0;background:none;font-size:22px;cursor:pointer;color:#240A49', '×');
  close.onclick = function () { box.remove(); };
  box.append(close, h('div', 'font-weight:800;font-size:16px;margin:0 24px 8px 0', 'Do generátoru bannerů'), h('div', 'margin-bottom:8px', name));
  var cmRow = h('label', 'display:flex;gap:8px;align-items:center;margin-bottom:4px', 'Nejdelší rozměr:');
  var cm = h('input', 'width:80px;padding:4px 6px;border:1px solid #CBADCF;border-radius:8px;font:inherit');
  cm.type = 'text'; cm.inputMode = 'decimal'; cm.value = found ? String(found.v).replace('.', ',') : '';
  cmRow.append(cm, d.createTextNode('cm'));
  box.append(cmRow, h('div', 'font-size:12px;color:#7E3386;margin-bottom:10px', found ? 'Nalezeno v parametrech: ' + found.lbl + '. Zkontroluj, případně oprav.' : 'Rozměr jsem na stránce nenašla, doplň ho ručně (nebo nech prázdné).'));
  var grid = h('div', 'display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:12px');
  box.append(h('div', 'font-weight:600;margin-bottom:6px', urls.length ? 'Vyber fotku (doporučená je označená):' : 'Na stránce jsem nenašla žádnou fotku produktu.'), grid);
  var btn = h('button', 'width:100%;border:0;border-radius:999px;background:#240A49;color:#fff;font:800 15px system-ui,sans-serif;padding:12px;cursor:pointer', 'ZKOPÍROVAT DO GENERÁTORU');
  var msg = h('div', 'margin-top:8px;font-size:13px');
  box.append(btn, msg); d.body.appendChild(box);

  var sel = null, cards = [];
  var choose = function (c) { sel = c; cards.forEach(function (k) { k.el.style.outline = k === c ? '3px solid #DC004E' : '1px solid #E5D6E7'; }); };
  urls.forEach(function (u, i) {
    var el = h('button', 'position:relative;aspect-ratio:1;border:0;border-radius:10px;background:#F2EBF3 center/contain no-repeat;cursor:pointer;outline:1px solid #E5D6E7;outline-offset:-1px');
    el.style.backgroundImage = 'url("' + u.replace(/"/g, '%22') + '")';
    var c = { u: u, el: el, i: i, score: -1 }; cards.push(c); el.onclick = function () { choose(c); }; grid.appendChild(el);
    c.alts = [u]; try { var su = new URL(u); if (su.origin !== location.origin) c.alts.push(location.origin + su.pathname + su.search); } catch (e) {}
    var tryLoad = function (k) {
    if (k >= c.alts.length) { el.style.opacity = '.5'; return; }
    var im = new Image(); im.crossOrigin = 'anonymous';
    im.onerror = function () { tryLoad(k + 1); };
    im.onload = function () {
      c.ok = c.alts[k];
      var t = 0; try {
        var cv = d.createElement('canvas'); cv.width = cv.height = 24; var x = cv.getContext('2d'); x.drawImage(im, 0, 0, 24, 24);
        var a = x.getImageData(0, 0, 24, 24).data; for (var k = 3; k < a.length; k += 4) if (a[k] < 200) t++;
      } catch (e) { t = -1; }
      c.w = im.naturalWidth; c.h = im.naturalHeight; c.alpha = t > 20;
      c.score = (c.alpha ? 1e8 : 0) + Math.min(c.w * c.h, 9e7) - i * 1000;
      if (c.alpha) el.appendChild(h('span', 'position:absolute;left:4px;bottom:4px;background:#240A49;color:#fff;font-size:10px;padding:1px 5px;border-radius:6px', 'bez pozadí'));
      var best = cards.reduce(function (b, k) { return k.score > b.score ? k : b; }, cards[0]);
      if (!sel || sel.auto) { choose(best); best.auto = true; }
    };
    im.src = c.alts[k];
    };
    tryLoad(0);
  });

  var toData = function (u) {
    return fetch(u, { mode: 'cors' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(function (b) {
      return new Promise(function (res, rej) { var f = new FileReader(); f.onload = function () { res(f.result); }; f.onerror = rej; f.readAsDataURL(b); });
    });
  };
  btn.onclick = function () {
    if (!sel) { msg.textContent = 'Nejdřív vyber fotku.'; return; }
    var v = num(cm.value);
    msg.textContent = 'Kopíruji…';
    var list = sel.ok ? [sel.ok] : sel.alts;
    var attempt = function (k) { return toData(list[k]).catch(function (e) { if (k + 1 < list.length) return attempt(k + 1); throw new Error('fotku nejde stáhnout (server ji nepustí)'); }); };
    var payload = attempt(0).then(function (data) {
      return JSON.stringify({ rsgen: 1, name: name, cm: v > 0 ? v : null, src: sel.u, page: location.href, img: data });
    });
    var ok = function () { msg.style.color = '#1a7f37'; msg.textContent = 'Hotovo. V generátoru na záložce Scéna dej Ctrl+V (na Macu Cmd+V).'; };
    var fail = function (e) { msg.style.color = '#DC004E'; msg.textContent = 'Kopírování se nepovedlo (' + (e && e.message || e) + '). Zkus to znovu.'; };
    try {
      navigator.clipboard.write([new ClipboardItem({ 'text/plain': payload.then(function (s) { return new Blob([s], { type: 'text/plain' }); }) })]).then(ok, function () {
        payload.then(function (s) { return navigator.clipboard.writeText(s); }).then(ok, fail);
      });
    } catch (e) { payload.then(function (s) { return navigator.clipboard.writeText(s); }).then(ok, fail); }
  };
};
