// Testy jádra brány (bez Google API). Spuštění: node ochrana-dat/brana/test_brana.js
// Všechna čísla jsou vymyšlená a malá.
const assert = require('assert');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const kod = fs.readFileSync(path.join(__dirname, 'Brana.gs'), 'utf8');
const ctx = {module: {exports: {}}};
vm.createContext(ctx);
vm.runInContext(kod, ctx);
const {branaCislo, branaZakazanyPomer} = ctx.module.exports;
// výsledek z jiného kontextu (vm) převedeme na běžné objekty, ať jde porovnávat
const prevedTabulku = (h, s) => JSON.parse(JSON.stringify(ctx.module.exports.prevedTabulku(h, s)));

const tabulka = [
  ['Trh', 'Runrate', 'Target', 'Spend', 'Marze'],
  ['RS CZ', '80 Kč', '100 Kč', '8', '30'],
  ['RS SK', 20, 25, 3, '6'],
  ['TOTAL', 100, 125, 11, 36],
  ['', '', '', '', ''],
];
const testy = [];
const test = (nazev, fn) => testy.push([nazev, fn]);

test('čísla v českém formátu', () => {
  assert.strictEqual(branaCislo('1 250 Kč'), 1250);
  assert.strictEqual(branaCislo('82,3%'), 82.3);
  assert.strictEqual(branaCislo('RS CZ'), null);
  assert.strictEqual(branaCislo(''), null);
});

test('jen poměry, žádná částka', () => {
  const v = prevedTabulku(tabulka, {klic: 'A', celek: 'TOTAL', sloupce: [
    {nazev: 'Plnění (%)', typ: 'pomer', citatel: 'B', jmenovatel: 'C'},
    {nazev: 'Podíl (%)', typ: 'podil', z: 'B'},
    {nazev: 'PNO (%)', typ: 'pomer', citatel: 'D', jmenovatel: 'B'},
    {nazev: 'Změna (%)', typ: 'zmena', citatel: 'B', jmenovatel: 'C'},
  ]});
  assert.deepStrictEqual(v.hlavicka, ['Trh', 'Plnění (%)', 'Podíl (%)', 'PNO (%)', 'Změna (%)']);
  assert.deepStrictEqual(v.radky[0], ['RS CZ', 80, 80, 10, -20]);
  assert.strictEqual(v.radky.length, 3, 'prázdný řádek se vynechá');
  const vse = JSON.stringify(v.radky);
  assert.ok(!vse.includes('Kč'));
});

test('neznámý typ (třeba částka) brána odmítne', () => {
  assert.throws(() => prevedTabulku(tabulka, {sloupce: [{nazev: 'Částka', typ: 'castka', z: 'B'}]}), /Neznámý typ/);
});

test('marže v procentech (marže ÷ tržba) se nepustí, plnění plánu marže ano', () => {
  assert.ok(branaZakazanyPomer('Marže %', 'Runrate'));
  assert.ok(!branaZakazanyPomer('Plnění MKT profitu', 'Target MKT profitu'));
  assert.throws(() => prevedTabulku(tabulka, {sloupce: [{nazev: 'Marže (%)', typ: 'pomer', citatel: 'E', jmenovatel: 'B'}]}), /marži v procentech/);
});

test('text s čísly se nepustí', () => {
  const t = [['Trh', 'Poznámka'], ['RS CZ', 'akce'], ['RS SK', 'akce 4500 ks']];
  const v = prevedTabulku(t, {sloupce: [{nazev: 'Poznámka', typ: 'text', z: 'B'}]});
  assert.deepStrictEqual(v.radky.map((r) => r[1]), ['akce', '']);
});

test('nesmyslně velký poměr se vynechá s varováním', () => {
  const t = [['Trh', 'A', 'B'], ['X', 5, 0.00001]];
  const v = prevedTabulku(t, {sloupce: [{nazev: 'P', typ: 'pomer', citatel: 'B', jmenovatel: 'C'}]});
  assert.strictEqual(v.radky[0][1], '');
  assert.strictEqual(v.varovani.length, 1);
});

test('vzorový katalog je platný JSON a má jen povolené typy', () => {
  const k = JSON.parse(fs.readFileSync(path.join(__dirname, 'katalog.example.json'), 'utf8'));
  k.tabulky.forEach((t) => t.sloupce.forEach((s) => assert.ok(['text', 'pomer', 'zmena', 'podil'].includes(s.typ), s.nazev)));
});

let chyby = 0;
for (const [nazev, fn] of testy) {
  try { fn(); console.log('ok  ', nazev); } catch (e) { chyby++; console.log('CHYBA', nazev, '\n', e.message); }
}
console.log(chyby ? `${chyby} z ${testy.length} testů selhalo` : `Všech ${testy.length} testů prošlo`);
process.exit(chyby ? 1 : 0);
