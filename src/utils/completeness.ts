import type { Token, Vacation } from '../types'
import { FULL_WEEK_TYPES } from '../constants/activityTypes'
import { countAvailableWeeks } from './timelineUtils'

export interface CompletenessStats {
  plannedHours: number
  availableWeeks: number
  specialWeeksUsed: number
  availableHours: number
  remainingHours: number
}

/** Sum of hours from regular teaching tokens only (excludes special full-week tokens and separators/vacation markers). */
export function sumPlannedHours(timeline: Token[]): number {
  return timeline
    .filter((t) => !FULL_WEEK_TYPES.includes(t.type) && t.type !== 'separator')
    .reduce((sum, t) => sum + t.duration, 0)
}

/** Number of full-week tokens (Saptamana Verde, Scoala Altfel, Practica, Schi) already placed. */
export function countSpecialWeeksUsed(timeline: Token[]): number {
  return timeline.filter((t) => FULL_WEEK_TYPES.includes(t.type)).length
}

/**
 * Computes planned-vs-available teaching hours for a class, or null if the
 * school year end date hasn't been configured yet (nothing to compare
 * against — the indicator should simply stay hidden in that case).
 *
 * Available hours = (calendar weeks between start/end, excluding vacations,
 * minus weeks already used by special full-week tokens) x hours-per-week.
 * Special weeks aren't "available" for regular lessons since they're
 * already spoken for.
 */
export function computeCompleteness(
  timeline: Token[],
  hoursPerWeek: number,
  academicYearStart: string,
  academicYearEnd: string | undefined,
  vacations: Vacation[],
): CompletenessStats | null {
  if (!academicYearEnd) return null

  const availableWeeks = countAvailableWeeks(academicYearStart, academicYearEnd, vacations)
  const specialWeeksUsed = countSpecialWeeksUsed(timeline)
  const plannedHours = sumPlannedHours(timeline)
  const availableHours = Math.max(0, (availableWeeks - specialWeeksUsed) * hoursPerWeek)

  return {
    plannedHours,
    availableWeeks,
    specialWeeksUsed,
    availableHours,
    remainingHours: availableHours - plannedHours,
  }
}
