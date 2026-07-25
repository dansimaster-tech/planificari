import type { ActivityType } from '../types'

/**
 * Single source of truth for how each ActivityType is labeled and styled
 * across the app. Previously these maps were duplicated (with subtle drift
 * risk) in Header.tsx, TimelineBoard.tsx, TokenCard.tsx and ImportModal.tsx.
 * Add a new ActivityType? Update it here and everything picks it up.
 */

export const TYPE_LABELS: Record<ActivityType, string> = {
  predare: 'Predare',
  consolidare: 'Consolidare',
  evaluare: 'Evaluare',
  recapitulare: 'Recapitulare',
  remediere: 'Remediere',
  verde: 'Saptamana Verde',
  altfel: 'Scoala Altfel',
  practica: 'Practica',
  separator: 'Separator Modul',
  schi: 'Vacanta de Schi',
}

export const TYPE_BADGE_STYLES: Record<ActivityType, string> = {
  predare: 'bg-blue-700 text-white font-bold',
  consolidare: 'bg-emerald-700 text-white font-bold',
  evaluare: 'bg-red-700 text-white font-bold',
  recapitulare: 'bg-purple-700 text-white font-bold',
  remediere: 'bg-amber-600 text-white font-bold',
  verde: 'bg-emerald-700 text-white font-bold',
  altfel: 'bg-amber-700 text-white font-bold',
  practica: 'bg-orange-700 text-white font-bold',
  separator: 'bg-gray-800 text-white font-bold',
  schi: 'bg-sky-700 text-white font-bold',
}

export const TYPE_BORDER_STYLES: Record<ActivityType, string> = {
  predare: 'border-l-blue-700',
  consolidare: 'border-l-emerald-700',
  evaluare: 'border-l-red-700',
  recapitulare: 'border-l-purple-700',
  remediere: 'border-l-amber-600',
  verde: 'border-l-emerald-700',
  altfel: 'border-l-amber-700',
  practica: 'border-l-orange-700',
  separator: 'border-l-gray-800',
  schi: 'border-l-sky-700',
}

/** Activity types a user can freely pick when adding/editing a regular lesson token. */
export const EDITABLE_TYPE_OPTIONS: ActivityType[] = [
  'predare',
  'consolidare',
  'evaluare',
  'recapitulare',
  'remediere',
]

/**
 * Types offered when importing from an external file/JSON paste. Kept
 * separate from EDITABLE_TYPE_OPTIONS because the import mapping logic
 * (synonym matching) does not currently recognize "remediere".
 */
export const IMPORT_TYPE_OPTIONS: ActivityType[] = [
  'predare',
  'consolidare',
  'evaluare',
  'recapitulare',
  'remediere',
]

/**
 * Full-week tokens: each one occupies an entire week on the timeline
 * (rendered as a single wide card, not per-hour) rather than individual
 * teaching hours.
 */
export const FULL_WEEK_TYPES: ActivityType[] = ['verde', 'altfel', 'practica', 'schi']

/**
 * Which full-week tokens count toward the school-week numbering (S1, S2, …)
 * shown throughout the app. Saptamana Verde, Scoala Altfel and Practica are
 * Ministry-mandated alternate-program weeks — students are still "at
 * school" that week, just not having regular lessons, so they occupy a
 * numbered school week like any other.
 */
export const SCHOOL_WEEK_INDEXED_TYPES: ActivityType[] = ['verde', 'altfel', 'practica']

/**
 * Full-week tokens that are actual time off (not an instructional week) —
 * excluded from the school-week numbering and from calendar (iCal) export.
 * "Separator" (a vacation marker or plain module break) is always excluded
 * from both regardless of this list; it's handled separately since it isn't
 * a full-week *activity* type in the same sense.
 */
export const NON_INDEXED_FULL_WEEK_TYPES: ActivityType[] = ['schi']

export type VacationSeason = 'toamna' | 'iarna' | 'primavara'

/** Default display names for the seasonal vacation generators in the toolbox. */
export const VACATION_SEASON_LABELS: Record<VacationSeason, string> = {
  toamna: 'Vacanta de toamna',
  iarna: 'Vacanta de iarna',
  primavara: 'Vacanta de primavara',
}
