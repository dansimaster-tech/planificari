import { describe, it, expect } from 'vitest'
import { countAvailableWeeks } from './timelineUtils'
import { computeCompleteness, sumPlannedHours, countSpecialWeeksUsed } from './completeness'
import type { Token } from '../types'

function makeToken(id: string, type: Token['type'], duration = 1): Token {
  return { id, title: 'x', duration, type }
}

describe('countAvailableWeeks', () => {
  it('counts every Monday between start and end inclusive', () => {
    // 2024-09-09 is a Monday; 09-09, 09-16, 09-23, 09-30 = 4 Mondays
    expect(countAvailableWeeks('2024-09-09', '2024-09-30', [])).toBe(4)
  })

  it('excludes weeks that fall inside a vacation', () => {
    const vacations = [{ id: 'v', name: 'Vacanta', startDate: '2024-09-16', endDate: '2024-09-22' }]
    expect(countAvailableWeeks('2024-09-09', '2024-09-30', vacations)).toBe(3)
  })

  it('returns 0 when the end date is before the start date', () => {
    expect(countAvailableWeeks('2024-09-09', '2024-09-01', [])).toBe(0)
  })

  it('still counts a week that has real teaching days when a vacation starts or ends mid-week', () => {
    // 2024-09-09 is a Monday. A vacation running Wed 09-18 through Fri 09-27
    // only actually covers 3 weekdays of the 09-16..09-20 week (Wed-Fri) and
    // none of the 09-23..09-27 week's trailing days beyond Fri — this mirrors
    // real official vacation ranges that don't align to week boundaries (e.g.
    // a winter break starting on a Wednesday), which must not cause a week
    // with real school days left in it to be dropped from the count.
    const vacations = [{ id: 'v', name: 'Vacanta', startDate: '2024-09-18', endDate: '2024-09-27' }]
    // Weeks: 09-09 (full teaching), 09-16 (Mon-Tue teaching, Wed-Fri vacation
    // -> still counted), 09-23 (Mon-Fri all inside the vacation -> excluded),
    // 09-30 (full teaching) = 3 available weeks, not 2.
    expect(countAvailableWeeks('2024-09-09', '2024-09-30', vacations)).toBe(3)
  })
})

describe('sumPlannedHours / countSpecialWeeksUsed', () => {
  it('sums only regular teaching hours, excluding special weeks and separators', () => {
    const timeline: Token[] = [
      makeToken('t1', 'predare', 2),
      makeToken('t2', 'consolidare', 1),
      makeToken('v1', 'verde'),
      makeToken('sep', 'separator'),
    ]
    expect(sumPlannedHours(timeline)).toBe(3)
    expect(countSpecialWeeksUsed(timeline)).toBe(1)
  })
})

describe('computeCompleteness', () => {
  it('returns null when academicYearEnd is not set', () => {
    expect(computeCompleteness([], 2, '2024-09-09', undefined, [])).toBeNull()
    expect(computeCompleteness([], 2, '2024-09-09', '', [])).toBeNull()
  })

  it('computes planned vs available hours, subtracting special weeks already used', () => {
    const timeline: Token[] = [
      makeToken('t1', 'predare', 4),
      makeToken('v1', 'verde'),
    ]
    // 4 available weeks (09-09..09-30); 1 consumed by "verde" -> 3 weeks x 2h = 6 available hours
    const stats = computeCompleteness(timeline, 2, '2024-09-09', '2024-09-30', [])
    expect(stats).not.toBeNull()
    expect(stats!.availableWeeks).toBe(4)
    expect(stats!.specialWeeksUsed).toBe(1)
    expect(stats!.plannedHours).toBe(4)
    expect(stats!.availableHours).toBe(6)
    expect(stats!.remainingHours).toBe(2)
  })
})
