import { describe, expect, it } from 'vitest'
import {
  canSeeFinance, cleanFinance, costTotals, emptyFinance, type Finance, formatMoney, isEmptyFinance, isFinanceAdmin, normalizeAccess, normalizeFinance, parseAmount,
} from '../src/lib/finance'

const finance = (over: Partial<Finance> = {}): Finance => ({ ...emptyFinance(), ...over })

describe('costs', () => {
  it('reads amounts the way people type and paste them', () => {
    expect(parseAmount('250 000 Kč')).toBe(250000)
    expect(parseAmount('250 000')).toBe(250000)
    expect(parseAmount('1 234,50')).toBe(1235)
    expect(parseAmount('80000')).toBe(80000)
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('zdarma')).toBeNull()
  })

  it('sums by label', () => {
    const totals = costTotals([{ amount: 120000, tag: 'Brand', kind: 'direct', note: '' }, { amount: 80000, tag: 'Performance', kind: 'direct', note: '' }, { amount: 5000, tag: 'Brand', kind: 'direct', note: '' }])
    expect(totals).toEqual({ Brand: 125000, Performance: 80000, direct: 205000, indirect: 0, total: 205000 })
  })

  it('sums direct and indirect costs apart, whatever their label', () => {
    const totals = costTotals([
      { amount: 400000, tag: 'Brand', kind: 'direct', note: 'TV' },
      { amount: 45000, tag: 'Brand', kind: 'indirect', note: 'výroba spotu' },
      { amount: 80000, tag: 'Performance', kind: 'direct', note: 'PPC' },
      { amount: 5000, tag: 'Performance', kind: 'indirect', note: 'bannery' },
    ])
    expect(totals).toEqual({ Brand: 445000, Performance: 85000, direct: 480000, indirect: 50000, total: 530000 })
  })

  it('counts costs saved before the kinds existed as direct and keeps the invoice a cost came from', () => {
    const f = normalizeFinance({ costs: [{ amount: 100, tag: 'Brand', note: 'TV' }, { amount: 50, tag: 'Brand', kind: 'indirect', note: 'spot', invoice: 'FP-1/2026~11' }, { amount: 7, tag: 'Brand', kind: 'jiný', invoice: 5 }] })
    expect(f.costs).toEqual([
      { amount: 100, tag: 'Brand', kind: 'direct', note: 'TV' },
      { amount: 50, tag: 'Brand', kind: 'indirect', note: 'spot', invoice: 'FP-1/2026~11' },
      { amount: 7, tag: 'Brand', kind: 'direct', note: '' },
    ])
    expect(cleanFinance(f).costs[1].invoice).toBe('FP-1/2026~11')
    expect(Object.keys(cleanFinance(f).costs[0])).not.toContain('invoice')   // Firestore refuses undefined values
  })

  it('drops rows without an amount and tidies what is saved', () => {
    const saved = cleanFinance(finance({ costs: [{ amount: 0, tag: 'Brand', kind: 'direct', note: 'prázdný' }, { amount: 1500.4, tag: 'Performance', kind: 'direct', note: ' SMS ' }], summary: ' ok ' }))
    expect(saved.costs).toEqual([{ amount: 1500, tag: 'Performance', kind: 'direct', note: 'SMS' }])
    expect(saved.summary).toBe('ok')
    expect(isEmptyFinance(finance({ costs: [{ amount: 0, tag: 'Brand', kind: 'direct', note: '' }] }))).toBe(true)
  })

  it('survives documents saved by another version', () => {
    expect(normalizeFinance(undefined)).toEqual(emptyFinance())
    const f = normalizeFinance({ costs: [{ amount: 100, tag: 'Jiný', note: 5 }, null, { amount: -3 }], results: { revenue: '5' }, evaluated: 'ano' })
    expect(f.costs).toEqual([{ amount: 100, tag: 'Performance', kind: 'direct', note: '' }])
    expect(f.results.revenue).toBeNull()
    expect(f.evaluated).toBe(false)
    expect(f.skipped).toBe(false)
  })

  it('remembers a campaign nobody is going to evaluate', () => {
    expect(normalizeFinance({ skipped: true }).skipped).toBe(true)
    expect(normalizeFinance({ skipped: 'ano' }).skipped).toBe(false)
    expect(normalizeFinance({ skipped: true, evaluated: true })).toMatchObject({ evaluated: true, skipped: false })
    expect(cleanFinance({ ...emptyFinance(), skipped: true }).skipped).toBe(true)
    expect(isEmptyFinance({ ...emptyFinance(), skipped: true })).toBe(false)
  })
})

describe('money', () => {
  it('formats for Czech readers', () => {
    expect(formatMoney(1250000)).toBe('1 250 000 Kč')
    expect(formatMoney(2.456)).toBe('2,46 Kč')
    expect(formatMoney(null)).toBe('–')
  })
})

describe('access', () => {
  it('goes by e-mail in any letter case', () => {
    const access = normalizeAccess({ admins: [' Tereza@RuzovySlon.cz '], viewers: ['ppc@ruzovyslon.cz', 'ppc@ruzovyslon.cz', 7] })
    expect(access).toEqual({ admins: ['tereza@ruzovyslon.cz'], viewers: ['ppc@ruzovyslon.cz'] })
    expect(isFinanceAdmin(access, 'TEREZA@ruzovyslon.cz')).toBe(true)
    expect(canSeeFinance(access, 'ppc@ruzovyslon.cz')).toBe(true)
    expect(isFinanceAdmin(access, 'ppc@ruzovyslon.cz')).toBe(false)
    expect(canSeeFinance(access, 'prodejna@ruzovyslon.cz')).toBe(false)
    expect(canSeeFinance(normalizeAccess(undefined), 'tereza@ruzovyslon.cz')).toBe(false)
  })
})
