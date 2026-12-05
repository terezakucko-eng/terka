import { addDays, formatDate, iso, mondayOf, monthOf, todayISO, yearOf, type ISODate } from '../lib/dates'
import { ORDER_TABS, PROMO_TABS, SOV_NOTES_TAB, SOV_TABS, type HistoryReader } from './competitorHistory'
import { SheetError } from './sheets'

/**
 * Made-up history for the preview without a connection. It is laid out the way the real sheets are (merged block
 * titles, dates typed in several ways, a row with no readable date), so the preview runs through the same parsers.
 * Every name and number here is invented.
 */

const RIVALS = ['konkurent-a.cz', 'konkurent-b.cz', 'konkurent-c.cz  Značka C', 'konkurent-d.sk']
const OWN = 'ruzovyslon.cz'

/** A steady number between 0 and 1 for a place in the data, so the example looks the same on every load. */
function rnd(a: number, b: number, c = 0): number {
  let x = Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663) ^ Math.imul(c + 1, 83492791)
  x = Math.imul(x ^ (x >>> 13), 1274126177)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}

const between = (lo: number, hi: number, r: number): number => Math.round(lo + (hi - lo) * r)

const SEASON: ((r: number) => string)[] = [
  (r) => `povánoční výprodej až -${between(55, 70, r)} %`,
  (r) => `valentýnské tipy na dárky, sleva ${between(15, 25, r)} % s kódem`,
  () => 'MDŽ: dárek k nákupu nad 1000 Kč',
  (r) => `velikonoční sleva ${between(20, 40, r)} % na vybrané zboží`,
  () => 'májové hity se slevou 15 %',
  (r) => `letní výprodej až ${between(40, 50, r)} %`,
  () => 'tipy na dovolenou, doprava zdarma nad 1500 Kč',
  (r) => `letní slevy až ${between(45, 58, r)} %`,
  () => 'zpátky do školy: 1+1 zdarma na vybrané zboží',
  (r) => `podzimní slevy ${between(20, 30, r)} %, halloweenské kostýmy`,
  (r) => `Black Friday, slevy až -${between(65, 80, r)} %`,
  (r) => `vánoční dárky, doručení do Vánoc, sleva ${between(15, 20, r)} % na TOP produkty`,
]
/** One cell as long as the real ones get, to show how the report copes with them. */
const LONG = `Příklad dlouhého zápisu: hlavní banner „Týden slev“ se slevou až 35 % na vybrané značky.
Druhý banner: doprava zdarma nad 999 Kč do neděle.
Třetí banner: novinky měsíce, dárek ke každé objednávce nad 1500 Kč.
Lišta nahoře: kupón 10 % na první nákup za přihlášení k newsletteru.
V košíku nabídka 2+1 zdarma na vybrané zboží a upozornění na doručení do druhého dne.`

const ALWAYS = ['doprava zdarma nad 999 Kč', 'kupón 10 % na další nákup', 'dárek ke každé objednávce', 'novinky v nabídce', 'dárkové poukazy']

function cell(rival: number, date: ISODate, salt: number): string {
  const m = monthOf(date), seed = yearOf(date) * 12 + m
  const r = rnd(rival, seed, salt)
  if (r < 0.14) return r < 0.04 ? '-' : ''
  const parts = [`Příklad: ${SEASON[m](rnd(rival, seed, salt + 7))}`]
  if (r > 0.45) parts.push(ALWAYS[between(0, ALWAYS.length - 1, rnd(rival, seed, salt + 3))])
  return parts.join(', ')
}

function monthly(today: ISODate): string[][] {
  const rows: string[][] = [['Datum', ...RIVALS, OWN]]
  for (let back = 40; back >= 0; back--) {
    const d = iso(yearOf(today), monthOf(today) - back, 1)
    if (d > today || (back >= 30 && back <= 32)) continue // three months nobody wrote anything down
    const [y, m, day] = d.split('-').map(Number)
    rows.push([`${day}.${m}.${y}`, ...RIVALS.map((_, i) => cell(i, d, 0)), 'náš plán je v kalendáři'])
  }
  return rows
}

function weekly(today: ISODate): string[][] {
  const blocks = [
    { title: 'Bannery na úvodní stránce', names: [...RIVALS, OWN], salt: 11, every: 1 },
    { title: 'SOCIÁLNÍ SÍTĚ (ukázka, jen Instagram)', names: RIVALS, salt: 23, every: 2 },
    { title: 'NEWSLETTER (ukázka)', names: RIVALS, salt: 37, every: 3 },
  ]
  const width = blocks.reduce((n, b) => n + b.names.length + 2, 0)
  const titles = Array<string>(width).fill(''), header = Array<string>(width).fill('')
  const starts: number[] = []
  let col = 0
  for (const b of blocks) {
    starts.push(col)
    titles[col + 1] = b.title
    header[col] = 'Datum'
    b.names.forEach((n, i) => { header[col + 1 + i] = n })
    col += b.names.length + 2
  }
  const rows = [titles, header]
  const first = addDays(mondayOf(today), -19 * 7)
  for (let w = 0; w < 20; w++) {
    const d = addDays(first, w * 7)
    const row = Array<string>(width).fill('')
    blocks.forEach((b, bi) => {
      if (w % b.every) return
      // People typed the date in whatever way came to hand.
      const written = w === 6 && bi === 0 ? 'někdy v létě' : w % 7 === 3 ? formatDate(d, false) : w % 5 === 2 ? `Od ${formatDate(d)}`
        : w === 9 ? `${formatDate(d)} - ${formatDate(addDays(d, 6), false)}` : formatDate(d)
      row[starts[bi]] = written
      b.names.forEach((n, i) => { row[starts[bi] + 1 + i] = n === OWN ? 'náš plán je v kalendáři' : w === 17 && bi === 0 && i === 1 ? LONG : cell(i, d, b.salt + w) })
    })
    rows.push(row)
  }
  return rows
}

const SOV_BRANDS: Record<string, [string, number][]> = {
  CZ: [['Růžový slon', 62], ['Konkurent A', 21], ['Konkurent B', 11], ['Konkurent C', 2], ['Konkurent D', 1]],
  SK: [['Růžový slon', 48], ['Konkurent D', 37], ['Konkurent A', 5], ['Konkurent E', 1]],
}

function shareOfVoice(today: ISODate, market: string): string[][] {
  const brands = SOV_BRANDS[market] ?? []
  const rows: string[][] = [['Měsíc', 'Rok', ...brands.map(([b]) => `${b} (index)`), 'Součet indexů', ...brands.map(([b]) => `${b} SoV`)]]
  const months = 24 + monthOf(today)
  for (let i = 0; i <= months + 1; i++) {
    const d = iso(yearOf(today) - 2, i, 1)
    const key = d.slice(0, 7)
    if (i === 9) continue // a month that is missing in the sheet
    if (i > months) { rows.push([key, key.slice(0, 4), ...brands.map(() => ''), '0', ...brands.map(() => '#DIV/0!')]); continue } // prepared, not filled in yet
    const index = brands.map(([, base], b) => Math.max(0, Math.round(base * (2.2 + 0.5 * Math.sin((i + b * 3) / 2.3) + rnd(b, i, market.length) * 0.9) + (b === 0 ? i * 0.4 : 0))))
    const sum = index.reduce((a, n) => a + n, 0)
    rows.push([key, key.slice(0, 4), ...index.map(String), String(sum), ...index.map((n) => `${((n / sum) * 100).toFixed(1).replace('.', ',')}%`)])
  }
  return rows
}

const NOTES = [
  ['Ukázka: značky i čísla v tomhle grafu jsou vymyšlené.'],
  ['Podíl hlasu = podíl značky na součtu hledanosti všech sledovaných značek v dané zemi.'],
  ['Země mezi sebou nejdou srovnávat, každá má vlastní měřítko. Poslední měsíc bývá neúplný.'],
]

/** Shops of the example order tabs: address, orders in an average month, growth a year. */
/** Shop, orders a month at the start, growth a year, and for a shop that started later the months it has been tracked. */
const ORDER_SHOPS: Record<string, [string, number, number, number?][]> = {
  CZ: [['konkurent-a.cz', 17500, 0.08], [OWN, 19000, 0.05], ['flagranti.cz', 3100, 0.02], ['konkurent-b.cz', 4800, -0.07], ['konkurent-c.cz', 320, 0.2], ['kondomshop.cz', 150, 0.6, 16]],
  SK: [['konkurent-d.sk', 5600, 0.06], ['ruzovyslon.sk', 2600, 0.12], ['flagranti.sk', 1500, -0.03], ['konkurent-e.sk', 1700, 0.01], ['kondomshop.sk', 60, 0.5, 17]],
}
/** More orders before Christmas, fewer after it. */
const SEASON_ORDERS = [0.95, 0.9, 0.88, 0.9, 0.92, 0.95, 1.02, 1.05, 0.95, 1.02, 1.1, 1.35]

/**
 * A test-orders tab like the real one: each shop's order number and the orders of the month beside it, the day the
 * numbers were read in the first column (one without a year), a year row, a shop that changed its numbering.
 */
function orders(today: ISODate, market: string): string[][] {
  const shops = ORDER_SHOPS[market] ?? []
  const rows: string[][] = [['', ...shops.flatMap(([name]) => [name, 'Objednáno kusů']), 'Podíl trhu']]
  const number = shops.map((_, i) => 100000 * (i + 2))
  const last = iso(yearOf(today), monthOf(today), 0)
  for (let k = 35; k >= 0; k--) {
    const end = iso(yearOf(last), monthOf(last) - k + 1, 0)
    const y = yearOf(end), m = monthOf(end)
    const row = [k === 16 ? `${end.slice(8, 10).replace(/^0/, '')}.${m + 1}` : `${end.slice(8, 10).replace(/^0/, '')}.${m + 1}.${y}`]
    shops.forEach(([, base, growth, tracked], i) => {
      if (tracked != null && k >= tracked) { row.push('', ''); return }
      const n = Math.round(base * SEASON_ORDERS[m] * (1 + growth) ** ((35 - k) / 12) * (0.94 + rnd(i, k, market.length) * 0.12))
      number[i] += n
      if (i === 3 && k === 9) { row.push(String(number[i] + 7_000_000), 'nová číselná řada'); return }
      row.push(String(number[i]), n >= 10000 && k % 3 === 0 ? n.toLocaleString('cs-CZ') : String(n))
    })
    rows.push(row)
    if (m === 11) rows.push([`ROK ${y}`, ...shops.flatMap(() => ['', String(between(10, 900, rnd(y, m)))])])
  }
  return rows
}

/** Answers like the live reader, from example sheets built around today. */
export function demoHistoryReader(today: ISODate = todayISO()): HistoryReader {
  const sheets: Record<string, string[][]> = {
    [`tracking!${PROMO_TABS[0].tab}`]: monthly(today),
    [`tracking!${PROMO_TABS[1].tab}`]: weekly(today),
    [`shareOfVoice!${SOV_NOTES_TAB}`]: NOTES,
  }
  for (const t of SOV_TABS) sheets[`shareOfVoice!${t.tab}`] = shareOfVoice(today, t.market)
  for (const t of ORDER_TABS) sheets[`tracking!${t.tab}`] = orders(today, t.market)
  return async (sheet, range) => {
    const tab = /^'((?:[^']|'')+)'!/.exec(range)?.[1].replace(/''/g, "'") ?? ''
    const rows = sheets[`${sheet}!${tab}`]
    if (!rows) throw new SheetError('range_not_found', `V ukázce není list „${tab}“.`)
    return rows.map((r) => [...r])
  }
}
