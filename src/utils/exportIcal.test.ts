import { describe, it, expect } from 'vitest'
import { buildICalEvents } from './exportIcal'
import type { Token, SchoolClass, SchoolConfig } from '../types'

function makeToken(id: string, type: Token['type'], duration = 1): Token {
  return { id, title: 'Lectie', duration, type }
}

const baseConfig: SchoolConfig = {
  schoolName: '',
  city: '',
  teacherName: '',
  academicYear: '',
  academicYearStart: '2024-09-09', // a Monday
  vacations: [],
}

const activeClass: SchoolClass = {
  id: 'cls-1',
  name: 'IXA',
  hoursPerWeek: 2,
  specialWeeks: {},
}

describe('buildICalEvents', () => {
  it('places each event on the Wednesday of its correctly-computed week, even after a multi-week lesson', () => {
    const timeline: Token[] = [
      makeToken('t1', 'predare', 5), // spans 3 weeks at 2h/week
      makeToken('t2', 'predare', 1),
    ]
    const events = buildICalEvents(activeClass, timeline, baseConfig)

    expect(events).toHaveLength(2)
    // t1 starts in the week of 2024-09-09 (Monday) -> Wednesday 2024-09-11
    expect(events[0].start).toEqual([2024, 9, 11, 8, 0])
    // t2 correctly lands in its actual 3rd week (2024-09-23 Monday, so
    // Wednesday 2024-09-25) — a naive "advance exactly one week per token"
    // approach (the previous, buggy implementation) would have wrongly
    // placed it at 2024-09-18 instead.
    expect(events[1].start).toEqual([2024, 9, 25, 8, 0])
  })

  it('skips vacation weeks when placing events', () => {
    const config: SchoolConfig = {
      ...baseConfig,
      vacations: [{ id: 'v', name: 'Vacanta', startDate: '2024-09-16', endDate: '2024-09-22' }],
    }
    const oneHourPerWeekClass: SchoolClass = { ...activeClass, hoursPerWeek: 1 }
    const timeline: Token[] = [makeToken('t1', 'predare'), makeToken('t2', 'predare')]
    const events = buildICalEvents(oneHourPerWeekClass, timeline, config)

    expect(events[0].start).toEqual([2024, 9, 11, 8, 0])
    // t2 would naturally fall in the vacation week (2024-09-16) — it must
    // jump to the following week (2024-09-23 Monday -> Wednesday 09-25).
    expect(events[1].start).toEqual([2024, 9, 25, 8, 0])
  })

  it('excludes separators and schi weeks from the calendar, keeping other special weeks', () => {
    const timeline: Token[] = [
      makeToken('sep', 'separator'),
      makeToken('schi1', 'schi'),
      makeToken('v1', 'verde'),
      makeToken('t1', 'predare'),
    ]
    const events = buildICalEvents(activeClass, timeline, baseConfig)

    // Only "verde" and "predare" produce events — separator and schi do not.
    expect(events).toHaveLength(2)
  })

  it('prefixes each event title with the class name', () => {
    const timeline: Token[] = [makeToken('t1', 'predare')]
    const events = buildICalEvents(activeClass, timeline, baseConfig)
    expect(events[0].title).toBe('[IXA] Lectie')
  })
})
