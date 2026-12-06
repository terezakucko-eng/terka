import { addDays, todayISO, type ISODate } from '../lib/dates'
import { DEFAULT_LISTS, groupOf } from '../lib/model'
import { sheetDateText } from '../lib/sheetPlan'

/** Columns of the plan's spreadsheet, in the order the sheet has them. The app finds columns by header, not by position. */
export const PUBLIKACE_HEADERS = ['Od', 'Do', 'Název', 'Kanál', 'Další kanály', 'Růžový Slon', 'Kondomshop', 'Flagranti', 'Akce', 'Popis', 'Připraveno',
  'Basecamp', 'Soupis produktů', 'Rodný list', 'Grafika', 'Nastavení SMS', 'Prodejny', 'ID']
export const AKCE_HEADERS = ['Od', 'Do', 'Název', 'Typ', 'Růžový Slon', 'Kondomshop', 'Flagranti', 'Dárek / benefit', 'Informace',
  'Náklady Brand (Kč)', 'Náklady Performance (Kč)', 'Z toho vedlejší (Kč)', 'Za co (náklady)',
  'Basecamp', 'Soupis produktů', 'Rodný list', 'Grafika', 'Nastavení SMS', 'Prodejny', 'ID']

/**
 * A made-up plan in the spreadsheet's format, around today, for the preview build and the tests. Nothing in it is
 * real: names, links and amounts are invented.
 */
export function planExampleSeed(today: ISODate = todayISO()): Record<string, string[][]> {
  const d = (offset: number) => sheetDateText(addDays(today, offset))
  const link = (what: string) => `https://example.com/ukazka/${what}`
  const group = groupOf(DEFAULT_LISTS.channelGroups)

  const akce = (from: number, to: number, name: string, type: string, rs: string, ks: string, fl: string, benefit: string, info: string,
    brand: string, perf: string, indirect: string, note: string, id: string) =>
    [d(from), d(to), name, type, rs, ks, fl, benefit, info, brand, perf, indirect, note, id ? link(`basecamp-${id}`) : '', '', '', '', '', '', id]

  const pub = (from: number, to: number, name: string, channel: string, more: string, rs: string, ks: string, fl: string, parent: string,
    description: string, ready: boolean, id: string, stores = '') =>
    [from === Infinity ? '' : d(from), to === Infinity ? '' : d(to), name, channel, more, rs, ks, fl, parent, description, ready ? 'TRUE' : 'FALSE',
      '', '', '', parent ? link(`grafika-${id || 'nova'}`) : '', channel === 'SMS' ? link('sms') : '', stores, id]

  return {
    Akce: [
      AKCE_HEADERS,
      akce(-38, -31, 'Black Friday', 'Hlavní kampaň', 'vše', 'CZ, SK', 'CZ, SK', 'Až 50 % na vybrané zboží', 'Týden slev napříč značkami.', '30000', '45000', '6000', 'PPC, srovnávače, výroba videa', 'A-UK1'),
      akce(-9, 14, 'Vánoční dárky', 'Hlavní kampaň', 'vše', 'CZ, SK', '', 'Dárkové balení zdarma', 'Hlavní kampaň sezóny. Dárky podle typu obdarovaného, garance doručení do Vánoc.', '40000', '25000', '8000', 'Influenceři, PPC, tisk do prodejen', 'A-UK2'),
      akce(3, 9, 'Týden lubrikantů', 'Vendor', 'CZ, SK', '', '', 'Druhý kus za polovinu', 'Akce s dodavatelem, hradí část nákladů.', '', '6000', '', 'Newsletter a PPC', 'A-UK3'),
      akce(5, 5, 'Den otevřených dveří prodejen', 'Významný den', 'CZ', '', '', '', '', '', '', '', '', 'A-UK4'),
      akce(16, 30, 'Kupon VIP10', 'Kupon do objednávek', 'vše', '', 'CZ', '10 % na celý nákup', 'Kupon pro stálé zákazníky.', '', '', '', '', 'A-UK5'),
      akce(60, 74, 'Valentýn', 'Hlavní kampaň', 'vše', 'CZ, SK', 'CZ, SK', 'Párové sady se slevou', '', '20000', '', '', 'Influenceři', 'A-UK6'),
    ],
    Publikace: [
      PUBLIKACE_HEADERS,
      pub(-37, -37, 'Black Friday startuje', 'Newsletter', '', 'CZ, SK', '', '', 'Black Friday', 'Hlavní newsletter kampaně.', true, 'P-UK01'),
      pub(-38, -31, 'Black Friday banner', 'HP Banner', '', 'vše', 'CZ, SK', '', 'Black Friday', '', true, 'P-UK02'),
      pub(-8, -8, 'Vánoční dárky pro ni', 'Newsletter', 'IG - post', 'CZ, SK', '', '', 'Vánoční dárky', 'Výběr dárků, odkaz na průvodce dárky.', true, 'P-UK03'),
      pub(-9, 14, 'Vánoční banner', 'HP Banner', '', 'vše', 'CZ, SK', '', 'Vánoční dárky', '', true, 'P-UK04'),
      pub(-2, -2, 'Tipy na dárky do 500 Kč', 'IG - reels', '', 'CZ, SK', '', '', 'Vánoční dárky', '', true, 'P-UK05'),
      pub(0, 0, 'Dárky pro něj', 'Newsletter', '', 'CZ, SK', '', '', 'Vánoční dárky', 'Druhý vánoční newsletter.', true, 'P-UK06'),
      pub(1, 1, 'Poslední den dopravy zdarma', 'SMS', '', 'CZ', '', '', 'Vánoční dárky', 'Krátká SMS s odkazem.', false, 'P-UK07'),
      pub(3, 3, 'Týden lubrikantů', 'Newsletter', '', 'CZ, SK', '', '', 'Týden lubrikantů', '', false, 'P-UK08'),
      pub(4, 4, 'Plakáty do prodejen', 'Prodejny', '', 'CZ', '', '', 'Vánoční dárky', 'Tisk A1 do všech prodejen v Praze.', false, 'P-UK09', 'Praha – Westfield Chodov, Praha – Quadrio'),
      pub(6, 6, 'Kouzlo intimity: dárky na poslední chvíli', 'IG - kouzlo intimity', '', 'CZ, SK', '', '', 'Vánoční dárky', '', false, 'P-UK10'),
      pub(8, 8, 'Last call před Vánoci', 'Newsletter', 'SMS', 'vše', 'CZ', '', 'Vánoční dárky', '', false, ''),
      pub(16, 16, 'Kupon VIP10 pro stálé zákazníky', 'Newsletter', '', 'vše', '', 'CZ', 'Kupon VIP10', '', false, 'P-UK12'),
      pub(Infinity, Infinity, 'Silvestrovský newsletter', 'Newsletter', '', 'CZ, SK', '', '', '', 'Datum ještě není jasné.', false, 'P-UK13'),
    ],
    Seznamy: [
      ['Typy akcí', 'Kanály', 'Skupina kanálu', 'Prodejny', 'Značky a země'],
      ...Array.from({ length: Math.max(DEFAULT_LISTS.akceTypes.length, DEFAULT_LISTS.channels.length, DEFAULT_LISTS.stores.length, DEFAULT_LISTS.domains.length) }, (_, i) =>
        [DEFAULT_LISTS.akceTypes[i] ?? '', DEFAULT_LISTS.channels[i] ?? '', group.get(DEFAULT_LISTS.channels[i]) ?? '', DEFAULT_LISTS.stores[i] ?? '', DEFAULT_LISTS.domains[i] ?? '']),
    ],
  }
}
