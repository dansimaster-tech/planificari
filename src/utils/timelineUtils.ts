import type { Token, Vacation } from '../types'
import { getDefaultAcademicYearStart } from './schoolYear'
import { SCHOOL_WEEK_INDEXED_TYPES } from '../constants/activityTypes'

// "schi" is a full-week token but is handled in its own branch below (it does
// not count toward school-week numbering), so the generic "indexed" branch
// only needs to recognize verde/altfel/practica.
const SCHOOL_WEEK_INDEXED_SET = new Set<string>(SCHOOL_WEEK_INDEXED_TYPES)

export interface TimelineLabels {
  weekLabel: string
  dateLabel: string
  calendarWeek: number
  /**
   * ISO (yyyy-mm-dd) date of the Monday of this token/hour's computed week.
   * Empty string for separators, which have no date. This is the single
   * source of truth for "what date does this token fall on" — consumers
   * (iCal export, PDF export) should read this instead of re-deriving dates
   * with their own vacation/week-walking logic, which is exactly what
   * previously caused the iCal export's dates to drift out of sync.
   */
  weekStartDate: string
}

/* ── Date helpers ── */

export function parseDate(str: string): Date {
  const [y, m, d] = str.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function fmtDate(d: Date): string {
  return `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}`
}

function toISODate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function mondayOfWeek(d: Date): Date {
  const copy = new Date(d)
  const day = copy.getDay()
  const diff = day === 0 ? -6 : 1 - day
  copy.setDate(copy.getDate() + diff)
  copy.setHours(0, 0, 0, 0)
  return copy
}

function dateInRange(date: Date, startStr: string, endStr: string): boolean {
  const t = date.getTime()
  return t >= parseDate(startStr).getTime() && t <= parseDate(endStr).getTime()
}

function isDateInVacation(date: Date, vacations: Vacation[]): boolean {
  for (const v of vacations) {
    if (dateInRange(date, v.startDate, v.endDate)) return true
  }
  return false
}

function weekdaysOf(monday: Date): Date[] {
  const days: Date[] = []
  for (let i = 0; i < 5; i++) {
    const d = new Date(monday)
    d.setDate(d.getDate() + i)
    days.push(d)
  }
  return days
}

/**
 * A week only counts as a vacation week if EVERY weekday (Mon-Fri) falls
 * inside a configured vacation. Official vacation date ranges don't always
 * align to week boundaries — e.g. winter break starting on a Wednesday, or
 * spring break ending on a Tuesday — so sampling just the Monday would either
 * wrongly discard a week that still has real teaching days left in it, or
 * wrongly keep one that's almost entirely vacation. Checking the whole
 * working week avoids both, and matches how official school-week counts are
 * published (a partially-affected week still counts as an available week).
 */
function isWeekFullyVacation(monday: Date, vacations: Vacation[]): boolean {
  return weekdaysOf(monday).every((d) => isDateInVacation(d, vacations))
}

/** Which configured vacation (if any) overlaps this week's working days —
 * used only to label/group a vacation week, not to decide whether it counts. */
function vacationCoveringWeek(monday: Date, vacations: Vacation[]): Vacation | undefined {
  const days = weekdaysOf(monday)
  return vacations.find((v) => days.some((d) => dateInRange(d, v.startDate, v.endDate)))
}

function advancePastVacations(currentDate: Date, vacations: Vacation[]): void {
  while (isWeekFullyVacation(currentDate, vacations)) {
    currentDate.setDate(currentDate.getDate() + 7)
  }
}

/* ── Main engine ── */

export function calculateTimelineLabels(
  timeline: Token[],
  hoursPerWeek: number,
  academicYearStart?: string,
  vacations?: Vacation[],
): Record<string, TimelineLabels[]> {
  const startDate = parseDate(academicYearStart || getDefaultAcademicYearStart())
  const vacs = vacations ?? []

  let schoolWeek = 1
  let hourInWeek = 1
  const currentDate = mondayOfWeek(startDate)

  const result: Record<string, TimelineLabels[]> = {}

  const weekRange = (d: Date): string => {
    const end = new Date(d)
    end.setDate(end.getDate() + 4)
    return `${fmtDate(d)} - ${fmtDate(end)}`
  }

  for (const token of timeline) {
    /* ── Separator — no label ── */
    if (token.type === 'separator') {
      result[token.id] = [{ weekLabel: '', dateLabel: '', calendarWeek: 0, weekStartDate: '' }]
      continue
    }

    advancePastVacations(currentDate, vacs)

    /* ── Schi — consumes a full week ── */
    if (token.type === 'schi') {
      result[token.id] = [{
        weekLabel: 'SCHI',
        dateLabel: weekRange(currentDate),
        calendarWeek: 0,
        weekStartDate: toISODate(currentDate),
      }]
      currentDate.setDate(currentDate.getDate() + 7)
      advancePastVacations(currentDate, vacs)
      continue
    }

    /* ── Special full-week tokens (verde, altfel, practica) ── */
    if (SCHOOL_WEEK_INDEXED_SET.has(token.type)) {
      if (hourInWeek > 1) {
        schoolWeek++
        hourInWeek = 1
        currentDate.setDate(currentDate.getDate() + 7)
        advancePastVacations(currentDate, vacs)
      }
      result[token.id] = [{
        weekLabel: `S${schoolWeek}`,
        dateLabel: weekRange(currentDate),
        calendarWeek: 0,
        weekStartDate: toISODate(currentDate),
      }]
      schoolWeek++
      hourInWeek = 1
      currentDate.setDate(currentDate.getDate() + 7)
      advancePastVacations(currentDate, vacs)
      continue
    }

    /* ── Standard lesson — one label per hour ── */
    const labelsArr: TimelineLabels[] = []
    for (let h = 0; h < token.duration; h++) {
      advancePastVacations(currentDate, vacs)
      labelsArr.push({
        weekLabel: `S${schoolWeek}`,
        dateLabel: weekRange(currentDate),
        calendarWeek: 0,
        weekStartDate: toISODate(currentDate),
      })
      hourInWeek++
      if (hourInWeek > hoursPerWeek) {
        schoolWeek++
        hourInWeek = 1
        currentDate.setDate(currentDate.getDate() + 7)
      }
    }
    result[token.id] = labelsArr
  }

  return result
}

/* ── Calendar skeleton: the fixed shape of the school year ── */

/**
 * One entry of the year's fixed shape, walked in calendar order from
 * academicYearStart to academicYearEnd. A run of consecutive weeks inside the
 * same vacation collapses into a single 'vacation' entry (matching how a
 * vacation is represented by one token, however many weeks it spans); every
 * other calendar week is a 'teaching' entry, numbered 1..N in the same order
 * countAvailableWeeks uses.
 */
export type CalendarSkeletonEntry =
  | { kind: 'vacation'; vacationId: string }
  | { kind: 'teaching'; weekNum: number }

export function buildCalendarSkeleton(
  academicYearStart: string,
  academicYearEnd: string,
  vacations: Vacation[],
): CalendarSkeletonEntry[] {
  const start = mondayOfWeek(parseDate(academicYearStart))
  const end = parseDate(academicYearEnd)
  const result: CalendarSkeletonEntry[] = []
  if (end.getTime() < start.getTime()) return result

  let weekNum = 1
  const cursor = new Date(start)
  while (cursor.getTime() <= end.getTime()) {
    if (isWeekFullyVacation(cursor, vacations)) {
      const vac = vacationCoveringWeek(cursor, vacations)
      const last = result[result.length - 1]
      if (vac && !(last && last.kind === 'vacation' && last.vacationId === vac.id)) {
        result.push({ kind: 'vacation', vacationId: vac.id })
      }
    } else {
      result.push({ kind: 'teaching', weekNum })
      weekNum++
    }
    cursor.setDate(cursor.getDate() + 7)
  }
  return result
}

function weekNumbersOf(token: Token, labels: Record<string, TimelineLabels[]>): number[] {
  const arr = labels[token.id]
  if (!arr) return []
  const nums = new Set<number>()
  for (const l of arr) {
    const m = /^S(\d+)$/.exec(l.weekLabel)
    if (m) nums.add(Number(m[1]))
  }
  return [...nums].sort((a, b) => a - b)
}

/** A "schi" week or a plain module-break separator without a linked vacation
 * doesn't correspond to a pre-known calendar slot (its position only exists
 * because the user dropped it somewhere), so it's rendered wherever it sits
 * in the array instead of being matched against the skeleton. */
function isUnanchoredToken(token: Token): boolean {
  return token.type === 'schi' || (token.type === 'separator' && !token.vacationId)
}

export type TimelineRow =
  | { kind: 'token'; token: Token; index: number }
  | { kind: 'empty'; weekNumber: number }

/**
 * Builds the rows to render on the timeline axis: every real token in the
 * class's planner, interleaved with empty placeholder rows for any available
 * teaching week that has no content yet, and with vacation tokens landing at
 * their fixed calendar position — all computed from the school year's fixed
 * shape (academicYearStart/End + vacations), independent of how much
 * curriculum has actually been planned so far. This is what lets a brand new
 * class show its full set of available weeks and vacations before a single
 * lesson has been imported.
 *
 * Falls back to a plain 1:1 mapping of the stored timeline when the academic
 * year end date isn't configured yet, since there's nothing fixed to compute
 * the skeleton against.
 *
 * Looks up every real token by which calendar slot it belongs to (which
 * vacation, or which teaching week number), instead of walking the array and
 * the skeleton in lockstep with a single forward-only cursor. A lockstep
 * cursor breaks the moment a token's array position doesn't match its own
 * computed week — which happens routinely, since dropping a new token
 * somewhere among mostly-empty weeks doesn't move it earlier or later in the
 * array in lockstep with its computed date — and once broken, every
 * remaining row silently gets shown empty until a "leftover" dump at the very
 * end. Looking tokens up by their own computed slot is immune to that: it
 * finds the right row for a token regardless of where in the array it sits.
 */
export function buildTimelineRows(
  timeline: Token[],
  hoursPerWeek: number,
  academicYearStart: string,
  academicYearEnd: string | undefined,
  vacations: Vacation[],
): TimelineRow[] {
  if (!academicYearEnd) {
    return timeline.map((token, index) => ({ kind: 'token', token, index }))
  }

  const labels = calculateTimelineLabels(timeline, hoursPerWeek, academicYearStart, vacations)
  const skeleton = buildCalendarSkeleton(academicYearStart, academicYearEnd, vacations)

  interface Anchored {
    token: Token
    index: number
  }
  const byWeek = new Map<number, Anchored[]>()
  const byVacation = new Map<string, Anchored>()
  // Tokens with no fixed calendar slot of their own (schi, or a plain
  // module-break separator without a linked vacation) — rendered inline,
  // positioned right after however many "anchored" (slotted) tokens preceded
  // them in the array, which is the closest sensible approximation of "where
  // the user put it" without a calendar slot to pin it to.
  const unanchored: (Anchored & { precedingAnchoredCount: number })[] = []
  let anchoredCount = 0

  timeline.forEach((token, index) => {
    if (token.type === 'separator' && token.vacationId) {
      byVacation.set(token.vacationId, { token, index })
      anchoredCount++
      return
    }
    if (isUnanchoredToken(token)) {
      unanchored.push({ token, index, precedingAnchoredCount: anchoredCount })
      return
    }
    const primaryWeek = weekNumbersOf(token, labels)[0]
    if (primaryWeek === undefined) {
      unanchored.push({ token, index, precedingAnchoredCount: anchoredCount })
      return
    }
    if (!byWeek.has(primaryWeek)) byWeek.set(primaryWeek, [])
    byWeek.get(primaryWeek)!.push({ token, index })
    anchoredCount++
  })

  const rows: TimelineRow[] = []
  const consumedWeeks = new Set<number>()
  let unanchoredPtr = 0
  let emittedAnchoredCount = 0

  const flushUnanchoredUpTo = (count: number) => {
    while (unanchoredPtr < unanchored.length && unanchored[unanchoredPtr].precedingAnchoredCount <= count) {
      const u = unanchored[unanchoredPtr]
      rows.push({ kind: 'token', token: u.token, index: u.index })
      unanchoredPtr++
    }
  }

  for (const skel of skeleton) {
    if (skel.kind === 'vacation') {
      flushUnanchoredUpTo(emittedAnchoredCount)
      const entry = byVacation.get(skel.vacationId)
      if (entry) {
        rows.push({ kind: 'token', token: entry.token, index: entry.index })
        emittedAnchoredCount++
      }
      continue
    }

    if (consumedWeeks.has(skel.weekNum)) continue
    flushUnanchoredUpTo(emittedAnchoredCount)

    const entries = byWeek.get(skel.weekNum)
    if (entries && entries.length > 0) {
      for (const e of entries) {
        rows.push({ kind: 'token', token: e.token, index: e.index })
        weekNumbersOf(e.token, labels).forEach((w) => consumedWeeks.add(w))
      }
      emittedAnchoredCount += entries.length
    } else {
      rows.push({ kind: 'empty', weekNumber: skel.weekNum })
    }
  }

  flushUnanchoredUpTo(Infinity)

  return rows
}

/**
 * Given a class's current timeline, auto-inserts a separator token (linked
 * via vacationId) for every configured vacation that doesn't have one yet,
 * positioned right before the first existing token whose computed date falls
 * on or after the vacation's start (appended at the end if none does). Since
 * separators don't consume hours or affect date computation, this can safely
 * add every missing vacation in one pass without disturbing the dates of any
 * existing lesson content. Vacations that already have a token (wherever the
 * user has since moved it) are left untouched, so manual repositioning always
 * wins over the automatic placement.
 */
export function syncTimelineWithVacations(
  timeline: Token[],
  vacations: Vacation[],
  hoursPerWeek: number,
  academicYearStart: string,
): Token[] {
  const existingVacationIds = new Set(
    timeline.filter((t) => t.vacationId).map((t) => t.vacationId),
  )
  const missing = vacations.filter(
    (v) => v.startDate && v.endDate && !existingVacationIds.has(v.id),
  )
  if (missing.length === 0) return timeline

  const labels = calculateTimelineLabels(timeline, hoursPerWeek, academicYearStart, vacations)
  const tokenDates = timeline.map((t) => {
    if (t.type === 'separator') return null
    const arr = labels[t.id]
    return arr && arr[0] && arr[0].weekStartDate ? arr[0].weekStartDate : null
  })

  const insertions = missing.map((vac) => {
    let atIndex = timeline.length
    for (let i = 0; i < timeline.length; i++) {
      const d = tokenDates[i]
      if (d && d >= vac.startDate) {
        atIndex = i
        break
      }
    }
    const token: Token = {
      id: `vac-${vac.id}`,
      title: vac.name || 'Vacanta',
      duration: 1,
      type: 'separator',
      vacationId: vac.id,
    }
    return { atIndex, startDate: vac.startDate, token }
  })

  insertions.sort((a, b) => b.atIndex - a.atIndex || (a.startDate < b.startDate ? 1 : -1))

  const result = [...timeline]
  for (const { atIndex, token } of insertions) {
    result.splice(atIndex, 0, token)
  }
  return result
}

export interface VacationDedupeResult {
  vacations: Vacation[]
  /** Maps every removed (duplicate) vacation id to the one kept in its place. */
  idRemap: Map<string, string>
}

/**
 * Collapses vacations that share the same name (case/whitespace-insensitive)
 * into a single entry, preferring whichever one already has real dates. This
 * exists because vacations used to be creatable from more than one place
 * (Setari, and dragging a seasonal card straight into a class's timeline),
 * which could silently produce two separate entries for what a teacher
 * intended as one vacation — one of them often blank — throwing off both the
 * available-week count (a duplicate with different/wider dates excludes
 * extra weeks) and the timeline display (the same vacation appearing twice).
 * Vacation creation is now Setari-only, so this is primarily a one-time
 * cleanup for data created before that change, plus a defensive safety net.
 */
export function dedupeVacations(vacations: Vacation[]): VacationDedupeResult {
  const groups = new Map<string, Vacation[]>()
  for (const v of vacations) {
    const key = v.name.trim().toLowerCase()
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(v)
  }

  const kept: Vacation[] = []
  const idRemap = new Map<string, string>()

  for (const group of groups.values()) {
    const winner = group.find((v) => v.startDate && v.endDate) ?? group[0]
    kept.push(winner)
    for (const v of group) {
      if (v.id !== winner.id) idRemap.set(v.id, winner.id)
    }
  }

  return { vacations: kept, idRemap }
}

/**
 * Applies a vacation-id remap (from dedupeVacations) to a class's timeline:
 * repoints any separator's vacationId to the surviving id, then drops any
 * resulting duplicate (two tokens now pointing at the same vacation, which
 * only ever happens right after a dedupe merge) so each vacation still shows
 * up exactly once.
 */
export function applyVacationDedupeToTimeline(timeline: Token[], idRemap: Map<string, string>): Token[] {
  const seenVacationIds = new Set<string>()
  const result: Token[] = []
  for (const token of timeline) {
    if (token.type === 'separator' && token.vacationId) {
      const remapped = idRemap.get(token.vacationId) ?? token.vacationId
      if (seenVacationIds.has(remapped)) continue
      seenVacationIds.add(remapped)
      result.push(remapped === token.vacationId ? token : { ...token, vacationId: remapped })
      continue
    }
    result.push(token)
  }
  return result
}

/**
 * Counts how many weeks between academicYearStart and academicYearEnd
 * (inclusive) still have at least one real teaching day, excluding only
 * weeks where every weekday (Mon-Fri) falls inside a configured vacation.
 * Used by the planned-vs-available hours indicator — see
 * src/utils/completeness.ts.
 */
export function countAvailableWeeks(
  academicYearStart: string,
  academicYearEnd: string,
  vacations?: Vacation[],
): number {
  const vacs = vacations ?? []
  const start = mondayOfWeek(parseDate(academicYearStart))
  const end = parseDate(academicYearEnd)
  if (end.getTime() < start.getTime()) return 0

  let count = 0
  const cursor = new Date(start)
  while (cursor.getTime() <= end.getTime()) {
    if (!isWeekFullyVacation(cursor, vacs)) count++
    cursor.setDate(cursor.getDate() + 7)
  }
  return count
}
