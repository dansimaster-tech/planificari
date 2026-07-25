import { describe, it, expect } from 'vitest'
import { calculateTimelineLabels, buildTimelineRows } from './timelineUtils'
import type { Token, Vacation } from '../types'

function makeToken(id: string, type: Token['type'], duration = 1, title = 'Lectie'): Token {
  return { id, title, duration, type }
}

const START = '2024-09-09' // a Monday

describe('calculateTimelineLabels', () => {
  it('fills a week with hoursPerWeek hours before moving to the next week', () => {
    const timeline: Token[] = [
      makeToken('t1', 'predare'),
      makeToken('t2', 'predare'),
      makeToken('t3', 'predare'),
    ]
    const labels = calculateTimelineLabels(timeline, 2, START, [])

    expect(labels.t1[0].weekLabel).toBe('S1')
    expect(labels.t1[0].weekStartDate).toBe('2024-09-09')
    expect(labels.t2[0].weekLabel).toBe('S1')
    expect(labels.t2[0].weekStartDate).toBe('2024-09-09')
    expect(labels.t3[0].weekLabel).toBe('S2')
    expect(labels.t3[0].weekStartDate).toBe('2024-09-16')
  })

  it('splits a multi-hour lesson across weeks when it exceeds hoursPerWeek', () => {
    const timeline: Token[] = [makeToken('t1', 'predare', 3)]
    const labels = calculateTimelineLabels(timeline, 2, START, [])

    const hours = labels.t1
    expect(hours).toHaveLength(3)
    expect(hours[0].weekStartDate).toBe('2024-09-09')
    expect(hours[1].weekStartDate).toBe('2024-09-09')
    expect(hours[2].weekStartDate).toBe('2024-09-16')
    expect(hours[0].weekLabel).toBe('S1')
    expect(hours[2].weekLabel).toBe('S2')
  })

  it('rolls a special full-week token (verde/altfel/practica/schi) onto a fresh week', () => {
    const timeline: Token[] = [
      makeToken('t1', 'predare'),
      makeToken('v1', 'verde'),
      makeToken('t2', 'predare'),
    ]
    // hoursPerWeek = 3, so t1 only fills hour 1 of its week — verde must not
    // share that partially-filled week with a regular lesson.
    const labels = calculateTimelineLabels(timeline, 3, START, [])

    expect(labels.t1[0].weekStartDate).toBe('2024-09-09')
    expect(labels.v1[0].weekLabel).toBe('S2')
    expect(labels.v1[0].weekStartDate).toBe('2024-09-16')
    expect(labels.t2[0].weekLabel).toBe('S3')
    expect(labels.t2[0].weekStartDate).toBe('2024-09-23')
  })

  it('skips over vacation weeks without consuming a school-week number', () => {
    const vacations: Vacation[] = [
      { id: 'v', name: 'Vacanta', startDate: '2024-09-16', endDate: '2024-09-22' },
    ]
    const timeline: Token[] = [makeToken('t1', 'predare'), makeToken('t2', 'predare')]
    const labels = calculateTimelineLabels(timeline, 1, START, vacations)

    expect(labels.t1[0].weekStartDate).toBe('2024-09-09')
    // t2 would naturally land on 2024-09-16, which is inside the vacation —
    // it should jump to the following Monday instead.
    expect(labels.t2[0].weekStartDate).toBe('2024-09-23')
    // Vacations aren't numbered as school weeks: t2 is still "S2", not "S3".
    expect(labels.t2[0].weekLabel).toBe('S2')
  })

  it('gives separators an empty label and does not consume timeline progress', () => {
    const timeline: Token[] = [
      makeToken('t1', 'predare'),
      makeToken('sep', 'separator'),
      makeToken('t2', 'predare'),
    ]
    const labels = calculateTimelineLabels(timeline, 1, START, [])

    expect(labels.sep[0].weekLabel).toBe('')
    expect(labels.sep[0].weekStartDate).toBe('')
    // t2 should land right after t1's week, as if the separator weren't there.
    expect(labels.t2[0].weekLabel).toBe('S2')
    expect(labels.t2[0].weekStartDate).toBe('2024-09-16')
  })

  it('falls back to a computed default when academicYearStart is empty', () => {
    const timeline: Token[] = [makeToken('t1', 'predare')]
    const labels = calculateTimelineLabels(timeline, 1, '', [])
    expect(labels.t1[0].weekStartDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('buildTimelineRows', () => {
  it('places every token by its own computed week/vacation, even when the array order does not match calendar order', () => {
    // Regression test: a fresh class pre-populated with vacation separators
    // (toamna, iarna) sitting at array indices 0 and 1, with a "practica"
    // special week later inserted at index 2 — physically AFTER both
    // vacations in the array, even though practica computes to week 1 (the
    // very first real content). A naive single-cursor walk gets permanently
    // stuck here (practica never matches the "teaching week 1" skeleton
    // entry it's stuck behind, and the vacations after it never get found
    // either), dumping everything from that point on at the very end. Every
    // token must instead land at its own correct slot regardless of array
    // position.
    const toamna: Vacation = { id: 'toamna', name: 'Toamna', startDate: '2024-10-28', endDate: '2024-11-01' }
    const iarna: Vacation = { id: 'iarna', name: 'Iarna', startDate: '2024-12-23', endDate: '2025-01-05' }
    const vacations = [toamna, iarna]

    const timeline: Token[] = [
      { id: 'vac-toamna', title: 'Toamna', duration: 1, type: 'separator', vacationId: 'toamna' },
      { id: 'vac-iarna', title: 'Iarna', duration: 1, type: 'separator', vacationId: 'iarna' },
      { id: 'practica1', title: 'Practica', duration: 1, type: 'practica' },
    ]

    const rows = buildTimelineRows(timeline, 2, START, '2025-06-01', vacations)

    // Nothing should be silently dropped or duplicated.
    const tokenRows = rows.filter((r) => r.kind === 'token')
    expect(tokenRows).toHaveLength(3)

    // practica computes to week 1 (first real content in the array), so it
    // must be the very first token row, not stuck behind the vacations.
    expect(tokenRows[0].kind).toBe('token')
    if (tokenRows[0].kind === 'token') expect(tokenRows[0].token.id).toBe('practica1')

    // Both vacations must still appear, in their correct calendar order —
    // none of them may end up missing or bunched at the end alongside
    // practica.
    const orderedIds = tokenRows.map((r) => (r.kind === 'token' ? r.token.id : ''))
    expect(orderedIds).toEqual(['practica1', 'vac-toamna', 'vac-iarna'])

    // There must be genuine empty-slot rows in between (not everything
    // collapsed into one trailing block).
    const emptyCount = rows.filter((r) => r.kind === 'empty').length
    expect(emptyCount).toBeGreaterThan(0)
  })
})
