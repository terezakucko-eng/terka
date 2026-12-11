import { describe, expect, it } from 'vitest'
import { addSeries, attainment, attainmentTone, change, cumulative, outlookTone, pno, requiredPerDay, roas, runrateLinear, runrateSeasonal, sumOrNull, windowSum } from '../src/lib/metrics'
import { compact, delta, num, pct } from '../src/lib/format'
import { addDays, daysInMonth, formatDate, monthDays, weekday } from '../src/lib/dates'
import { marketOfDomain } from '../src/lib/markets'

describe('metrics', () => {
  it('keeps missing data null instead of zero', () => {
    expect(sumOrNull([null, undefined])).toBeNull()
    expect(sumOrNull([1, null, 2])).toBe(3)
    expect(cumulative([1, null, 2, null, null])).toEqual([1, 1, 3, null, null])
    expect(addSeries([[1, null], [2, null]])).toEqual([3, null])
    expect(windowSum([1, 2, 3, 4], 1, 2)).toBe(5)
  })

  it('computes attainment, runrates and the daily need', () => {
    // 9 days of a 31-day month: 9 M actual, 10 M target to date, 40 M month target.
    expect(attainment(9e6, 10e6)).toBeCloseTo(0.9)
    expect(runrateLinear(9e6, 9, 31)).toBeCloseTo(31e6)
    expect(runrateSeasonal(9e6, 10e6, 40e6)).toBeCloseTo(36e6)
    expect(requiredPerDay(40e6, 9e6, 22)).toBeCloseTo(31e6 / 22)
    expect(requiredPerDay(40e6, 50e6, 22)).toBe(0)
    expect(runrateLinear(null, 9, 31)).toBeNull()
  })

  it('computes changes and efficiency ratios', () => {
    expect(change(110, 100)).toBeCloseTo(0.1)
    expect(change(1, 0)).toBeNull()
    expect(pno(12, 100)).toBeCloseTo(0.12)
    expect(roas(100, 12)).toBeCloseTo(8.333, 2)
  })

  it('colours attainment and outlook', () => {
    expect(attainmentTone(1.01)).toBe('ok')
    expect(attainmentTone(0.96)).toBe('warn')
    expect(attainmentTone(0.8)).toBe('danger')
    expect(outlookTone(47, 50, 46)).toBe('ok')
    expect(outlookTone(35, 42, 46)).toBe('danger')
    expect(outlookTone(40, 48, 46)).toBe('warn')
  })
})

describe('format', () => {
  it('uses Czech separators', () => {
    expect(num(12345678)).toBe('12 345 678')
    expect(compact(12345678)).toBe('12,3 mil.')
    expect(compact(456789)).toBe('457 tis.')
    expect(pct(0.873)).toBe('87,3 %')
    expect(delta(-0.1)).toBe('−10,0 %')
    expect(delta(0.052)).toBe('+5,2 %')
    expect(num(null)).toBe('–')
  })
})

describe('dates and markets', () => {
  it('handles months and weekdays', () => {
    expect(daysInMonth('2026-02')).toBe(28)
    expect(monthDays('2026-12')).toHaveLength(31)
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(weekday('2026-12-07')).toBe(0) // Monday
    expect(formatDate('2026-12-09')).toBe('9. 12. 2026')
  })

  it('maps publication-plan domains to markets', () => {
    expect(marketOfDomain('Růžový Slon CZ')).toBe('RS CZ')
    expect(marketOfDomain('Růžový Slon HU')).toBe('SE HU')
    expect(marketOfDomain('Kondomshop SK')).toBe('KS SK')
    expect(marketOfDomain('Flagranti CZ')).toBeNull()
  })
})
