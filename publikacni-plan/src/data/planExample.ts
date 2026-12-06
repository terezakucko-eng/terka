import { addDays, todayISO, type ISODate } from '../lib/dates'
import { type Costs, emptyLinks, type Links, type Publikace, type Tracking } from '../lib/model'

/**
 * A made-up plan around today, for the preview build. Nothing in it is real: names, links and amounts are invented.
 */
export interface ExamplePlan {
  publikace: Publikace[]
  costs: Map<string, Costs>
}

const RS = ['Růžový Slon CZ', 'Růžový Slon SK']
const RS_ALL = ['Růžový Slon CZ', 'Růžový Slon SK', 'Růžový Slon HU', 'Růžový Slon RO', 'Růžový Slon SI', 'Růžový Slon HR', 'Růžový Slon BG']
const KS = ['Kondomshop CZ', 'Kondomshop SK']
const FL = ['Flagranti CZ', 'Flagranti SK']

export function examplePlan(today: ISODate = todayISO()): ExamplePlan {
  const d = (offset: number) => addDays(today, offset)
  const link = (what: string): Links => ({ ...emptyLinks(), graphics: `https://example.com/ukazka/${what}` })
  const costs = new Map<string, Costs>()
  const publikace: Publikace[] = []

  const add = (id: string, from: number, to: number, name: string, channels: string[], domains: string[], o: {
    description?: string; ready?: boolean; stores?: string[]; links?: Links; costs?: Costs; tracking?: Tracking
  } = {}) => {
    publikace.push({
      id, name, dateFrom: d(from), dateTo: d(to), channels, domains, stores: o.stores ?? [], description: o.description ?? '',
      links: o.links ?? emptyLinks(), ready: o.ready ?? from < 0, ...(o.tracking ? { tracking: o.tracking } : {}),
    })
    if (o.costs) costs.set(id, o.costs)
  }

  add('UK-A1', -38, -31, 'Black Friday', ['Hlavní kampaň'], [...RS_ALL, ...KS, ...FL], {
    description: 'Dárek / benefit: Až 50 % na vybrané zboží\n\nTýden slev napříč značkami.',
    costs: { brand: 30000, performance: 45000, indirect: 6000, note: 'PPC, srovnávače, výroba videa' },
  })
  add('UK-A2', -9, 14, 'Vánoční dárky', ['Hlavní kampaň'], [...RS_ALL, ...KS], {
    description: 'Dárek / benefit: Dárkové balení zdarma\n\nHlavní kampaň sezóny. Dárky podle typu obdarovaného, garance doručení do Vánoc.',
    costs: { brand: 40000, performance: 25000, indirect: 8000, note: 'TV sponzoring, PPC' },
  })
  add('UK-A3', 3, 9, 'Týden lubrikantů', ['Vendor'], RS, {
    description: 'Dárek / benefit: Druhý kus za polovinu\n\nAkce s dodavatelem, hradí část nákladů.',
    costs: { brand: 0, performance: 6000, indirect: 0, note: 'Newsletter a PPC' },
  })
  add('UK-A4', 5, 5, 'Den otevřených dveří prodejen', ['Významný den'], ['Růžový Slon CZ'])
  add('UK-A5', 16, 30, 'Kupon VIP10', ['Kupon do objednávek'], [...RS_ALL, 'Flagranti CZ'], { description: 'Dárek / benefit: 10 % na celý nákup\n\nKupon pro stálé zákazníky.' })
  add('UK-A6', 60, 74, 'Valentýn', ['Hlavní kampaň'], [...RS_ALL, ...KS, ...FL], {
    description: 'Dárek / benefit: Párové sady se slevou', costs: { brand: 20000, performance: 0, indirect: 0, note: 'Influenceři' },
  })

  add('UK-P01', -37, -37, 'Black Friday startuje', ['Newsletter'], RS, { description: 'Hlavní newsletter kampaně.', links: link('black-friday') })
  add('UK-P02', -38, -31, 'Black Friday banner', ['HP Banner'], [...RS_ALL, ...KS], { links: link('black-friday-banner') })
  add('UK-P03', -8, -8, 'Vánoční dárky pro ni', ['Newsletter', 'IG - post'], RS, { description: 'Výběr dárků, odkaz na průvodce dárky.', links: link('pro-ni') })
  add('UK-P04', -9, 14, 'Vánoční banner', ['HP Banner'], [...RS_ALL, ...KS], { links: link('vanoce-banner') })
  add('UK-P05', -2, -2, 'Tipy na dárky do 500 Kč', ['IG - reels'], RS)
  add('UK-P06', 0, 0, 'Dárky pro něj', ['Newsletter'], RS, { description: 'Druhý vánoční newsletter.', ready: true, links: link('pro-nej') })
  add('UK-P07', 1, 1, 'Poslední den dopravy zdarma', ['SMS'], ['Růžový Slon CZ'], {
    description: 'Krátká SMS s odkazem.', links: { ...emptyLinks(), sms: 'https://example.com/ukazka/sms' },
  })
  add('UK-P08', 3, 3, 'Týden lubrikantů', ['Newsletter'], RS)
  add('UK-P09', 4, 4, 'Plakáty do prodejen', ['Prodejny'], ['Růžový Slon CZ'], {
    description: 'Tisk A1 do všech prodejen v Praze.', stores: ['Praha – Westfield Chodov', 'Praha – Quadrio'],
  })
  add('UK-P10', 6, 6, 'Kouzlo intimity: dárky na poslední chvíli', ['IG - kouzlo intimity'], RS)
  add('UK-P11', 8, 8, 'Last call před Vánoci', ['Newsletter', 'SMS'], [...RS_ALL, 'Kondomshop CZ'])
  add('UK-P12', 16, 16, 'Kupon VIP10 pro stálé zákazníky', ['Newsletter'], [...RS_ALL, 'Flagranti CZ'])
  // Paid media with plan and actual: one is waiting for the supplier's documents, one has them in, one is still running.
  add('UK-P13', -16, -2, 'Rádio: vánoční spoty, 1. vlna', ['Rádio'], ['Růžový Slon CZ'], {
    description: 'Spoty 20 s v ranním a odpoledním proudu.',
    tracking: { supplier: 'Regionální rádio (ukázka)', documentsIn: false, metrics: [
      { name: 'Zásah 1+ (%)', plan: '35 %', actual: '' }, { name: 'GRP', plan: '180', actual: '' },
      { name: 'Průměrná frekvence', plan: '5,1', actual: '' }, { name: 'Počet spotů', plan: '84', actual: '84' },
    ] },
  })
  add('UK-P14', -45, -32, 'Billboardy: Black Friday', ['Billboardy'], ['Růžový Slon CZ'], {
    tracking: { supplier: 'Venkovní reklama (ukázka)', documentsIn: true, metrics: [
      { name: 'Počet ploch', plan: '12', actual: '12' }, { name: 'Kontakty (OTS)', plan: '1,8 mil.', actual: '1,9 mil.' },
    ] },
  })
  add('UK-P15', -4, 20, 'TV sponzoring: Vánoce', ['TV'], ['Růžový Slon CZ', 'Růžový Slon SK'], {
    description: 'Sponzorský vzkaz 10 s před a po pořadu.',
    tracking: { supplier: 'TV stanice (ukázka)', documentsIn: false, metrics: [
      { name: 'Zásah 1+ (%)', plan: '45 %', actual: '' }, { name: 'TRP', plan: '320', actual: '' }, { name: 'Počet spotů', plan: '60', actual: '' },
    ] },
  })
  return { publikace, costs }
}
