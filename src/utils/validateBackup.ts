import type {
  ActivityType,
  SchoolConfig,
  Session,
} from '../types'
import { TYPE_LABELS } from '../constants/activityTypes'

/** Every ActivityType the app knows how to render, derived from the label map. */
const ALL_ACTIVITY_TYPES = Object.keys(TYPE_LABELS) as ActivityType[]

export interface ValidatedBackup {
  schoolConfig: SchoolConfig
  sessions: Session[]
  activeSessionId: string | null
}

export type ValidationResult =
  | { ok: true; errors: []; data: ValidatedBackup }
  | { ok: false; errors: string[]; data?: undefined }

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function validateToken(raw: unknown, path: string, errors: string[]): boolean {
  if (typeof raw !== 'object' || raw === null) {
    errors.push(`${path}: jetonul nu este un obiect valid.`)
    return false
  }
  const t = raw as Record<string, unknown>
  let valid = true

  if (!isNonEmptyString(t.id)) {
    errors.push(`${path}: lipseste "id".`)
    valid = false
  }
  if (!isNonEmptyString(t.title)) {
    errors.push(`${path}: lipseste "title".`)
    valid = false
  }
  if (!isFiniteNumber(t.duration) || t.duration <= 0) {
    errors.push(`${path}: "duration" trebuie sa fie un numar pozitiv.`)
    valid = false
  }
  if (!ALL_ACTIVITY_TYPES.includes(t.type as ActivityType)) {
    errors.push(`${path}: tip de activitate necunoscut ("${String(t.type)}").`)
    valid = false
  }
  if (
    t.competencies !== undefined &&
    !(Array.isArray(t.competencies) && t.competencies.every((c) => typeof c === 'string'))
  ) {
    errors.push(`${path}: "competencies" trebuie sa fie o lista de texte.`)
    valid = false
  }
  if (t.unit !== undefined && typeof t.unit !== 'string') {
    errors.push(`${path}: "unit" trebuie sa fie text.`)
    valid = false
  }
  if (t.observations !== undefined && typeof t.observations !== 'string') {
    errors.push(`${path}: "observations" trebuie sa fie text.`)
    valid = false
  }
  if (t.weekNumber !== undefined && !isFiniteNumber(t.weekNumber)) {
    errors.push(`${path}: "weekNumber" trebuie sa fie numar.`)
    valid = false
  }
  if (t.vacationId !== undefined && typeof t.vacationId !== 'string') {
    errors.push(`${path}: "vacationId" trebuie sa fie text.`)
    valid = false
  }
  return valid
}

function validateVacation(raw: unknown, path: string, errors: string[]): boolean {
  if (typeof raw !== 'object' || raw === null) {
    errors.push(`${path}: vacanta nu este un obiect valid.`)
    return false
  }
  const v = raw as Record<string, unknown>
  let valid = true
  if (!isNonEmptyString(v.id)) {
    errors.push(`${path}: lipseste "id".`)
    valid = false
  }
  if (typeof v.name !== 'string') {
    errors.push(`${path}: "name" trebuie sa fie text.`)
    valid = false
  }
  if (!isNonEmptyString(v.startDate)) {
    errors.push(`${path}: lipseste "startDate".`)
    valid = false
  }
  if (!isNonEmptyString(v.endDate)) {
    errors.push(`${path}: lipseste "endDate".`)
    valid = false
  }
  return valid
}

function validateSchoolClass(raw: unknown, path: string, errors: string[]): boolean {
  if (typeof raw !== 'object' || raw === null) {
    errors.push(`${path}: clasa nu este un obiect valid.`)
    return false
  }
  const c = raw as Record<string, unknown>
  let valid = true
  if (!isNonEmptyString(c.id)) {
    errors.push(`${path}: lipseste "id".`)
    valid = false
  }
  if (!isNonEmptyString(c.name)) {
    errors.push(`${path}: lipseste "name".`)
    valid = false
  }
  if (!isFiniteNumber(c.hoursPerWeek) || c.hoursPerWeek <= 0) {
    errors.push(`${path}: "hoursPerWeek" trebuie sa fie un numar pozitiv.`)
    valid = false
  }
  if (c.specialWeeks !== undefined) {
    if (typeof c.specialWeeks !== 'object' || c.specialWeeks === null) {
      errors.push(`${path}.specialWeeks: trebuie sa fie un obiect.`)
      valid = false
    } else {
      const sw = c.specialWeeks as Record<string, unknown>
      if (sw.altfel !== undefined && !isFiniteNumber(sw.altfel)) {
        errors.push(`${path}.specialWeeks: "altfel" trebuie sa fie numar.`)
        valid = false
      }
      if (sw.verde !== undefined && !isFiniteNumber(sw.verde)) {
        errors.push(`${path}.specialWeeks: "verde" trebuie sa fie numar.`)
        valid = false
      }
      if (sw.practice !== undefined && !(Array.isArray(sw.practice) && sw.practice.every((n) => isFiniteNumber(n)))) {
        errors.push(`${path}.specialWeeks: "practice" trebuie sa fie o lista de numere.`)
        valid = false
      }
    }
  }
  return valid
}

function validateClassPlanners(raw: unknown, path: string, errors: string[]): boolean {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    errors.push(`${path}: trebuie sa fie un obiect.`)
    return false
  }
  let valid = true
  for (const [classId, planner] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof planner !== 'object' || planner === null) {
      errors.push(`${path}["${classId}"]: trebuie sa fie un obiect.`)
      valid = false
      continue
    }
    const timeline = (planner as Record<string, unknown>).timeline
    if (!Array.isArray(timeline)) {
      errors.push(`${path}["${classId}"].timeline: trebuie sa fie o lista.`)
      valid = false
    } else {
      timeline.forEach((t, i) => {
        if (!validateToken(t, `${path}["${classId}"].timeline[${i}]`, errors)) valid = false
      })
    }
  }
  return valid
}

function validateSession(raw: unknown, path: string, errors: string[]): boolean {
  if (typeof raw !== 'object' || raw === null) {
    errors.push(`${path}: sesiunea nu este un obiect valid.`)
    return false
  }
  const s = raw as Record<string, unknown>
  let valid = true

  if (!isNonEmptyString(s.id)) {
    errors.push(`${path}: lipseste "id".`)
    valid = false
  }
  if (typeof s.name !== 'string') {
    errors.push(`${path}: "name" trebuie sa fie text.`)
    valid = false
  }
  if (typeof s.discipline !== 'string') {
    errors.push(`${path}: "discipline" trebuie sa fie text.`)
    valid = false
  }
  if (s.activeClassId !== undefined && s.activeClassId !== null && typeof s.activeClassId !== 'string') {
    errors.push(`${path}: "activeClassId" trebuie sa fie text sau null.`)
    valid = false
  }

  if (!Array.isArray(s.classes)) {
    errors.push(`${path}.classes: trebuie sa fie o lista.`)
    valid = false
  } else {
    s.classes.forEach((c, i) => {
      if (!validateSchoolClass(c, `${path}.classes[${i}]`, errors)) valid = false
    })
  }

  if (!Array.isArray(s.masterTokens)) {
    errors.push(`${path}.masterTokens: trebuie sa fie o lista.`)
    valid = false
  } else {
    s.masterTokens.forEach((t, i) => {
      if (!validateToken(t, `${path}.masterTokens[${i}]`, errors)) valid = false
    })
  }

  if (s.classPlanners !== undefined) {
    if (!validateClassPlanners(s.classPlanners, `${path}.classPlanners`, errors)) valid = false
  }

  return valid
}

function validateSchoolConfig(raw: unknown, errors: string[]): boolean {
  if (typeof raw !== 'object' || raw === null) {
    errors.push('schoolConfig: nu este un obiect valid.')
    return false
  }
  const s = raw as Record<string, unknown>
  let valid = true
  const stringFields: (keyof SchoolConfig)[] = [
    'schoolName',
    'city',
    'teacherName',
    'academicYear',
    'academicYearStart',
  ]
  for (const f of stringFields) {
    if (typeof s[f] !== 'string') {
      errors.push(`schoolConfig.${f}: trebuie sa fie text.`)
      valid = false
    }
  }
  if (s.academicYearEnd !== undefined && typeof s.academicYearEnd !== 'string') {
    errors.push('schoolConfig.academicYearEnd: trebuie sa fie text.')
    valid = false
  }
  if (!Array.isArray(s.vacations)) {
    errors.push('schoolConfig.vacations: trebuie sa fie o lista.')
    valid = false
  } else {
    s.vacations.forEach((v, i) => {
      if (!validateVacation(v, `schoolConfig.vacations[${i}]`, errors)) valid = false
    })
  }
  return valid
}

/**
 * Structurally validates a parsed project-backup JSON object before it's
 * allowed to overwrite the live app state. Returns either the (typed) valid
 * data, or a list of human-readable errors describing exactly what's wrong,
 * so a corrupted or hand-edited backup fails loudly instead of silently
 * breaking the app.
 */
export function validateProjectBackup(parsed: unknown): ValidationResult {
  const errors: string[] = []

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, errors: ['Fisierul trebuie sa contina un obiect JSON (nu o lista sau o valoare simpla).'] }
  }
  const obj = parsed as Record<string, unknown>

  const required = ['schoolConfig', 'sessions'] as const
  for (const key of required) {
    if (!(key in obj)) errors.push(`Lipseste campul obligatoriu "${key}".`)
  }
  if (errors.length > 0) return { ok: false, errors }

  let valid = true

  if (!validateSchoolConfig(obj.schoolConfig, errors)) valid = false

  if (!Array.isArray(obj.sessions)) {
    errors.push('"sessions" trebuie sa fie o lista.')
    valid = false
  } else if (obj.sessions.length === 0) {
    errors.push('"sessions" trebuie sa contina cel putin o sesiune.')
    valid = false
  } else {
    obj.sessions.forEach((s, i) => {
      if (!validateSession(s, `sessions[${i}]`, errors)) valid = false
    })
  }

  if (obj.activeSessionId !== undefined && obj.activeSessionId !== null && typeof obj.activeSessionId !== 'string') {
    errors.push('"activeSessionId" trebuie sa fie text sau null.')
    valid = false
  }

  if (!valid) return { ok: false, errors }

  const sessions = obj.sessions as Session[]
  const activeSessionId = (obj.activeSessionId as string | null | undefined) ?? sessions[0].id

  return {
    ok: true,
    errors: [],
    data: {
      schoolConfig: obj.schoolConfig as SchoolConfig,
      sessions,
      activeSessionId,
    },
  }
}
