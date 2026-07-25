import type { Token, SchoolClass, SchoolConfig } from '../types'
import { calculateTimelineLabels, parseDate } from './timelineUtils'
import { NON_INDEXED_FULL_WEEK_TYPES } from '../constants/activityTypes'
import type { EventAttributes } from 'ics'

/** Lazily loaded heavy dep — keeps initial bundle small */
async function loadIcs() {
  const { createEvents } = await import('ics')
  return { createEvents }
}

/**
 * Builds the list of iCal events for a class's timeline. Factored out from
 * generateICal() as a pure function (no DOM/download side effects) so the
 * date logic can be unit tested directly.
 *
 * calculateTimelineLabels is the single source of truth for "what date does
 * this token fall on" — it already accounts for vacations and special
 * full-week tokens correctly. This used to be re-derived here with an
 * independent, incomplete walk over the timeline, which could drift out of
 * sync with the labels shown in the UI/PDF export and could even collide
 * multiple same-week lessons onto a single date.
 */
export function buildICalEvents(
  activeClass: SchoolClass,
  timeline: Token[],
  schoolConfig: SchoolConfig,
): EventAttributes[] {
  const labels = calculateTimelineLabels(
    timeline,
    activeClass.hoursPerWeek,
    schoolConfig.academicYearStart,
    schoolConfig.vacations,
  )

  return timeline
    // Separators (vacation markers or plain module breaks) and non-indexed
    // full-week types (e.g. schi) are time off, not scheduled activities —
    // they don't belong in the calendar export.
    .filter((token) => token.type !== 'separator' && !NON_INDEXED_FULL_WEEK_TYPES.includes(token.type))
    .map((token): EventAttributes | null => {
      const tlArray = labels[token.id]
      const first = tlArray?.[0]
      if (!first || !first.weekStartDate) return null

      // Place the event on the Wednesday of its computed week. The app does
      // not track which specific weekday each teaching hour falls on (only
      // which week), so this is a deliberate, documented approximation —
      // not an attempt to reconstruct an exact daily schedule.
      const eventStart = parseDate(first.weekStartDate)
      const dayOfWeek = eventStart.getDay()
      const daysUntilWednesday = dayOfWeek <= 3 ? 3 - dayOfWeek : 10 - dayOfWeek
      eventStart.setDate(eventStart.getDate() + daysUntilWednesday)

      return {
        title: `[${activeClass.name}] ${token.title}`,
        start: [
          eventStart.getFullYear(),
          eventStart.getMonth() + 1,
          eventStart.getDate(),
          8,
          0,
        ] as [number, number, number, number, number],
        duration: { hours: token.duration },
      }
    })
    .filter((e): e is EventAttributes => e !== null)
}

export async function generateICal(
  activeClass: SchoolClass,
  timeline: Token[],
  schoolConfig: SchoolConfig,
) {
  const events = buildICalEvents(activeClass, timeline, schoolConfig)
  if (events.length === 0) return

  const { createEvents } = await loadIcs()
  const { value, error } = createEvents(events)

  if (error || !value) {
    console.error('Error generating iCal:', error)
    return
  }

  const blob = new Blob([value], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `calendar-${activeClass.name}.ics`
  link.click()
  URL.revokeObjectURL(url)
}
