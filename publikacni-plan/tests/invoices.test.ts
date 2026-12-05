import { describe, expect, it } from 'vitest'
import { emptyFinance, type Finance } from '../src/lib/finance'
import { costFromInvoice, guessKind, guessTag, type Invoice, invoiceGroup, type InvoiceQuery, normalizeInvoices, offerInvoices, usedInvoices } from '../src/lib/invoices'

const inv = (over: Partial<Invoice> = {}): Invoice => ({ id: 'FP-1/2026~11', doc: 'FP-1/2026', date: '2026-11-20', month: '2026-11', line: 'Billboardy', supplier: 'Plochy Vzor', text: 'Billboardy listopad', amount: 60000, ...over })
const query: InvoiceQuery = { from: '2026-11-20', to: '2026-12-24', name: 'Vánoce 2026', search: '', group: '', near: true }

describe('stored invoices', () => {
  it('reads the rows the refresh stores and leaves out what does not fit', () => {
    const rows = normalizeInvoices([
      ['FP-1/2026~11', 'FP-1/2026', '2026-11-20', '2026-11', 'Billboardy', 'Plochy Vzor', 'Billboardy listopad', 60000.4],
      ['FP-2/2026~11', 'FP-2/2026', '', '2026-11', 'Ostatní IT', 'Nástroje Vzor', 'Licence', 1000],
      ['', 'FP-3/2026', '2026-11-01', '2026-11', 'TV', 'x', 'bez id', 5],
      ['FP-4/2026~11', 'FP-4/2026', '2026-11-01', '2026-11', 'TV', 'x', 'dobropis', -5],
      ['FP-5/2026~11', 'FP-5/2026', '2026-11-01', 'listopad', 'TV', 'x', 'špatný měsíc', 5],
      'text', null,
    ])
    expect(rows).toEqual([
      { id: 'FP-1/2026~11', doc: 'FP-1/2026', date: '2026-11-20', month: '2026-11', line: 'Billboardy', supplier: 'Plochy Vzor', text: 'Billboardy listopad', amount: 60000 },
      { id: 'FP-2/2026~11', doc: 'FP-2/2026', date: '', month: '2026-11', line: 'Ostatní IT', supplier: 'Nástroje Vzor', text: 'Licence', amount: 1000 },
    ])
    expect(normalizeInvoices(null)).toEqual([])
    expect(normalizeInvoices({ rows: [] })).toEqual([])
  })
})

describe('first guess from the budget line', () => {
  it('sorts budget lines into groups', () => {
    const groups = Object.fromEntries(['TV', 'Rádio - celoplošné', 'Billboardy', 'Kino', 'Náklady na výrobu TV spotů', 'Grafické služby', 'Překlady a korektury', 'Tiskoviny', 'Sociální sítě - influ', 'Externí služby - PR',
      'Konference, eventy - poplatky, režie', 'Emailing', 'SMS - CZ', 'PPC Google - CZ', 'Heureka PPC - SK', 'Affiliate - provize - CZ', 'Sociální sítě - META', 'Ostatní IT - licence', 'Cestovné'].map((l) => [l, invoiceGroup(l)]))
    expect(groups).toEqual({
      TV: 'Média', 'Rádio - celoplošné': 'Média', Billboardy: 'Média', Kino: 'Média',
      'Náklady na výrobu TV spotů': 'Výroba a grafika', 'Grafické služby': 'Výroba a grafika', 'Překlady a korektury': 'Výroba a grafika', Tiskoviny: 'Výroba a grafika',
      'Sociální sítě - influ': 'Influenceři, PR, eventy', 'Externí služby - PR': 'Influenceři, PR, eventy', 'Konference, eventy - poplatky, režie': 'Influenceři, PR, eventy',
      Emailing: 'CRM', 'SMS - CZ': 'CRM',
      'PPC Google - CZ': 'Výkon', 'Heureka PPC - SK': 'Výkon', 'Affiliate - provize - CZ': 'Výkon', 'Sociální sítě - META': 'Výkon',
      'Ostatní IT - licence': 'Ostatní', Cestovné: 'Ostatní',
    })
  })

  it('guesses the label and whether the cost is direct', () => {
    expect([guessTag('TV'), guessKind('TV')]).toEqual(['Brand', 'direct'])
    expect([guessTag('Náklady na výrobu TV spotů'), guessKind('Náklady na výrobu TV spotů')]).toEqual(['Brand', 'indirect'])
    expect([guessTag('PPC Google - CZ'), guessKind('PPC Google - CZ')]).toEqual(['Performance', 'direct'])
    expect([guessTag('Externí služby - PPC'), guessKind('Externí služby - PPC')]).toEqual(['Performance', 'indirect'])
    expect([guessTag('Sociální sítě - influ'), guessKind('Sociální sítě - influ')]).toEqual(['Brand', 'direct'])
    expect(guessKind('Konference, eventy - poplatky, režie')).toBe('direct')
    expect(guessKind('Ostatní IT - licence')).toBe('indirect')
    expect(guessTag('Display media - online - CZ')).toBe('Performance')
  })

  it('turns an invoice into a cost that remembers where it came from', () => {
    expect(costFromInvoice(inv())).toEqual({ amount: 60000, tag: 'Brand', kind: 'direct', note: 'Plochy Vzor: Billboardy listopad (FP-1/2026)', invoice: 'FP-1/2026~11' })
    expect(costFromInvoice(inv({ supplier: '', text: '' })).note).toBe('Billboardy (FP-1/2026)')
  })
})

describe('offering invoices to a campaign', () => {
  const all = [
    inv(),
    inv({ id: 'a', doc: 'FP-2/2026', date: '2026-10-25', month: '2026-10', line: 'Grafické služby', supplier: 'Studio Vzor', text: 'Vizuály Vánoce', amount: 9000 }),
    inv({ id: 'b', doc: 'FP-3/2026', date: '2027-01-20', month: '2027-01', line: 'TV', supplier: 'Televize Vzor', text: 'Spoty prosinec', amount: 400000 }),
    inv({ id: 'c', doc: 'FP-4/2026', date: '2026-08-31', month: '2026-08', line: 'TV', supplier: 'Televize Vzor', text: 'Spoty léto', amount: 900000 }),
    inv({ id: 'd', doc: 'FP-5/2026', date: '', month: '2026-12', line: 'Ostatní IT - licence', supplier: 'Nástroje Vzor', text: 'Licence', amount: 1000 }),
    inv({ id: 'e', doc: 'FP-6/2026', date: '', month: '2026-09', line: 'Ostatní IT - licence', supplier: 'Nástroje Vzor', text: 'Licence', amount: 1000 }),
  ]
  const ids = (q: Partial<InvoiceQuery>) => offerInvoices(all, { ...query, ...q }).map((o) => o.invoice.id)

  it('keeps to a month around the campaign, the ones naming it first, then the biggest', () => {
    expect(ids({})).toEqual(['a', 'b', 'FP-1/2026~11', 'd'])
    expect(offerInvoices(all, query)[0].named).toBe(true)
    expect(offerInvoices(all, query)[1].named).toBe(false)
  })

  it('shows everything when the dates are switched off', () => {
    expect(ids({ near: false })).toEqual(['a', 'c', 'b', 'FP-1/2026~11', 'd', 'e'])
  })

  it('searches supplier, text, line and document without minding accents', () => {
    expect(ids({ search: 'televize' })).toEqual(['b'])
    expect(ids({ search: 'graficke' })).toEqual(['a'])
    expect(ids({ search: 'fp-5' })).toEqual(['d'])
    expect(ids({ group: 'Média' })).toEqual(['b', 'FP-1/2026~11'])
  })

  it('does not take words every campaign has for its name', () => {
    expect(offerInvoices([inv({ text: 'Jarní akce 2026' })], { ...query, name: 'Velká jarní akce 2026' })[0].named).toBe(false)
  })
})

describe('invoices already used', () => {
  it('knows which plan item counts an invoice', () => {
    const f = (invoice?: string): Finance => ({ ...emptyFinance(), costs: [{ amount: 1, tag: 'Brand', kind: 'direct', note: '', ...(invoice ? { invoice } : {}) }] })
    expect([...usedInvoices(new Map([['a1', f('FP-1/2026~11')], ['a2', f()], ['a3', f('FP-1/2026~11')], ['a4', f('x')]]))]).toEqual([['FP-1/2026~11', 'a1'], ['x', 'a4']])
  })
})
