/**
 * Brána finančních čísel pro Claude (Růžový slon). README ochrany dat, kapitola 8.
 *
 * Běží v Google Apps Scriptu pod účtem, který vidí surové tabulky (Avengers), NE pod účtem
 * připojeným ke Claude. Ze surových tabulek spočítá jen poměry (plnění plánu, meziročí, podíly,
 * PNO, konverzní poměr …) a zapíše je do tabulky brány. Částky (tržby, náklady, marže, profity)
 * do brány nikdy nejdou: brána nemá typ sloupce, který by částku přenesl.
 *
 * Nastavení je ve Vlastnostech skriptu (Project Settings → Script properties), ne v kódu:
 *   BRANA_CIL         ID tabulky brány (sdílet jen s účtem pro Claude, jen ke čtení)
 *   BRANA_KATALOG     JSON s tabulkami a sloupci (vzor: katalog.example.json)
 *   ZDROJ_<NAZEV>     ID surové tabulky, na kterou katalog odkazuje klíčem "zdroj"
 *   BRANA_HODINA      hodina denního běhu (výchozí 8)
 *
 * Spuštění: spustitBranu() ručně, nastavSpousteni() jednou pro denní běh.
 * Jádro (prevedTabulku) je čistá funkce bez Google API, testuje se v Node: node test_brana.js
 */

/* ------------------------------------------------------------------ jádro (bez Google API) */

var BRANA_TYPY = ['text', 'pomer', 'zmena', 'podil'];
var BRANA_LIMIT = 100000; // poměr nad tímhle je chyba dat, ne výsledek (a mohla by to být částka)

/** '1 250 Kč' -> 1250, '82,3%' -> 82.3, prázdné a text -> null */
function branaCislo(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (v === null || v === undefined) return null;
  var t = String(v).replace(/[\s  ]/g, '').replace(/Kč$|CZK$|€$|EUR$|%$/i, '').replace('−', '-');
  if (/^[-+]?\d{1,3}(\.\d{3}){2,}(,\d+)?$/.test(t)) t = t.replace(/\./g, '');
  t = t.replace(',', '.');
  if (!/^[-+]?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

/** 'A' -> 0, 'AB' -> 27; jinak index sloupce podle názvu v hlavičce */
function branaSloupec(hlavicka, kdo) {
  if (/^[A-Z]{1,3}$/.test(kdo)) {
    var n = 0;
    for (var i = 0; i < kdo.length; i++) n = n * 26 + (kdo.charCodeAt(i) - 64);
    return n - 1;
  }
  var j = hlavicka.indexOf(kdo);
  if (j < 0) throw new Error('Sloupec „' + kdo + '“ v hlavičce není.');
  return j;
}

/** Poměr marže nebo profitu k tržbě je marže v procentech (červená data), proto ho brána odmítne. */
function branaZakazanyPomer(nazevCitatele, nazevJmenovatele) {
  var marze = /marž|marz|gm1|gm\b|profit|mp1|zisk/i;
  var trzba = /tržb|trzb|sales|obrat|runrate|revenue/i;
  return marze.test(nazevCitatele) && trzba.test(nazevJmenovatele) && !marze.test(nazevJmenovatele);
}

/**
 * Převede surové hodnoty (2D pole z getValues) na řádky brány.
 * spec: {hlavicka: 1, klic: 'A', celek: 'TOTAL', sloupce: [{nazev, typ, z | citatel, jmenovatel, krat, desetin}]}
 * Vrací {hlavicka: [...], radky: [[...]], varovani: [...]}.
 */
function prevedTabulku(hodnoty, spec) {
  var h = (spec.hlavicka || 1) - 1;
  var hlavicka = (hodnoty[h] || []).map(function (x) { return String(x === null || x === undefined ? '' : x).trim(); });
  var data = hodnoty.slice(h + 1).filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
  var klic = branaSloupec(hlavicka, spec.klic || 'A');
  var varovani = [];
  var sloupce = spec.sloupce || [];
  sloupce.forEach(function (s) {
    if (BRANA_TYPY.indexOf(s.typ) < 0) throw new Error('Neznámý typ sloupce „' + s.typ + '“ (' + s.nazev + '). Brána umí jen ' + BRANA_TYPY.join(', ') + '.');
    if (s.typ === 'pomer' || s.typ === 'zmena') {
      var c = hlavicka[branaSloupec(hlavicka, s.citatel)] || s.citatel, j = hlavicka[branaSloupec(hlavicka, s.jmenovatel)] || s.jmenovatel;
      if (branaZakazanyPomer(s.nazev + ' ' + c, j)) throw new Error('Sloupec „' + s.nazev + '“ by poslal marži v procentech (marže ÷ tržba). To brána nepustí.');
    }
  });
  var celekRadek = null;
  if (spec.celek) data.forEach(function (r) { if (String(r[klic]).trim() === spec.celek) celekRadek = r; });
  var zaokr = function (v, d) { var k = Math.pow(10, d === undefined ? 1 : d); return Math.round(v * k) / k; };
  var radky = data.map(function (r) {
    return [String(r[klic]).trim()].concat(sloupce.map(function (s) {
      var v = null;
      if (s.typ === 'text') {
        var t = String(r[branaSloupec(hlavicka, s.z)] || '').trim();
        return branaCislo(t) === null && !/\d{3}/.test(t) ? t : ''; // text s čísly se nepouští
      }
      var a = branaCislo(r[branaSloupec(hlavicka, s.citatel || s.z)]);
      if (s.typ === 'podil') {
        var celek = celekRadek ? branaCislo(celekRadek[branaSloupec(hlavicka, s.z)]) : null;
        v = a !== null && celek ? a / celek * 100 : null;
      } else {
        var b = branaCislo(r[branaSloupec(hlavicka, s.jmenovatel)]);
        if (a !== null && b) v = s.typ === 'zmena' ? (a / b - 1) * 100 : a / b * (s.krat || 100);
      }
      if (v === null || !isFinite(v)) return '';
      if (Math.abs(v) > BRANA_LIMIT) { varovani.push(s.nazev + ' / ' + r[klic] + ': hodnota mimo rozsah poměru, vynechána'); return ''; }
      return zaokr(v, s.desetin);
    }));
  });
  return {hlavicka: [hlavicka[klic] || 'Klíč'].concat(sloupce.map(function (s) { return s.nazev; })), radky: radky, varovani: varovani};
}

/* ------------------------------------------------------------------ Google Apps Script */

function branaMesic(posun) {
  var d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + (posun || 0));
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy_MM');
}

function branaHodnoty(zdrojId, rozsah) {
  var ss = SpreadsheetApp.openById(zdrojId);
  var r = rozsah.indexOf('{MESIC}') >= 0 ? rozsah.replace('{MESIC}', branaMesic(0)) : rozsah;
  try {
    return ss.getRange(r).getValues();
  } catch (e) {
    if (rozsah.indexOf('{MESIC}') < 0) throw e;
    return ss.getRange(rozsah.replace('{MESIC}', branaMesic(-1))).getValues(); // první dny měsíce: list ještě není
  }
}

function spustitBranu() {
  var p = PropertiesService.getScriptProperties();
  var cil = SpreadsheetApp.openById(p.getProperty('BRANA_CIL'));
  var katalog = JSON.parse(p.getProperty('BRANA_KATALOG') || '{"tabulky":[]}');
  var info = [['Tabulka', 'Stav', 'Řádků', 'Poznámka']];
  katalog.tabulky.forEach(function (t) {
    try {
      var zdroj = p.getProperty('ZDROJ_' + t.zdroj);
      if (!zdroj) throw new Error('Chybí vlastnost ZDROJ_' + t.zdroj + '.');
      var v = prevedTabulku(branaHodnoty(zdroj, t.rozsah), t);
      var list = cil.getSheetByName(t.nazev) || cil.insertSheet(t.nazev);
      list.clearContents();
      var vse = [v.hlavicka].concat(v.radky);
      list.getRange(1, 1, vse.length, v.hlavicka.length).setValues(vse);
      list.getRange(1, 1).setNote('Brána: jen poměry v procentech, žádné částky. Aktualizace ' +
        Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'd. M. yyyy HH:mm') + '.');
      info.push([t.nazev, 'ok', v.radky.length, v.varovani.join('; ')]);
    } catch (e) {
      info.push([t.nazev, 'chyba', 0, String(e.message || e)]);
    }
  });
  var l = cil.getSheetByName('_info') || cil.insertSheet('_info');
  l.clearContents();
  l.getRange(1, 1, info.length, 4).setValues(info);
}

function nastavSpousteni() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'spustitBranu') ScriptApp.deleteTrigger(t); });
  var hodina = Number(PropertiesService.getScriptProperties().getProperty('BRANA_HODINA') || 8);
  ScriptApp.newTrigger('spustitBranu').timeBased().everyDays(1).atHour(hodina).create();
}

if (typeof module !== 'undefined') module.exports = {prevedTabulku: prevedTabulku, branaCislo: branaCislo, branaZakazanyPomer: branaZakazanyPomer};
