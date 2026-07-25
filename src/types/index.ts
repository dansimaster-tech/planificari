export type ActivityType =
  | 'predare' | 'consolidare' | 'evaluare' | 'recapitulare' | 'remediere'
  | 'verde' | 'altfel' | 'practica' | 'separator' | 'schi'

export type ExceptionStatus = 'normal' | 'practica' | 'evaluare' | 'remediere'

export interface Token {
  id: string
  title: string
  duration: number
  type: ActivityType
  competencies?: string[]
  unit?: string
  observations?: string
  weekNumber?: number
  classExceptions?: Record<string, ExceptionStatus>
  /**
   * For type "separator" only: links this timeline marker to a real entry
   * in SchoolConfig.vacations, so the visible name/dates always match the
   * vacation data that actually drives the date calculations (instead of
   * being a disconnected, purely decorative label). A "separator" token
   * without a vacationId is a plain module-break divider with no date
   * meaning of its own.
   */
  vacationId?: string
}

export interface Vacation {
  id: string
  name: string
  startDate: string
  endDate: string
}

/**
 * Data shared across every session — same school, same teacher, same
 * academic year and vacations regardless of which discipline you're
 * planning right now.
 */
export interface SchoolConfig {
  schoolName: string
  city: string
  teacherName: string
  academicYear: string
  academicYearStart: string
  /**
   * Optional: last day of courses for the academic year (Ministry-set,
   * entered once). Powers the planned-vs-available hours indicator; the
   * indicator simply stays hidden until this is filled in.
   */
  academicYearEnd?: string
  vacations: Vacation[]
}

export interface SpecialWeeks {
  altfel?: number
  verde?: number
  practice?: number[]
}

export interface SchoolClass {
  id: string
  name: string
  hoursPerWeek: number
  specialWeeks: SpecialWeeks
}

export interface ClassPlannerState {
  timeline: Token[]
}

/**
 * One production session: a discipline taught at a given grade level (e.g.
 * "Logica - IX"), with its own classes, curriculum and planning — fully
 * independent from every other session. A teacher who teaches several
 * subjects keeps one session per subject/grade combination and switches
 * between them from the header, instead of having to export/import a JSON
 * file every time they change what they're working on.
 */
export interface Session {
  id: string
  name: string
  discipline: string
  activeClassId: string | null
  classes: SchoolClass[]
  classPlanners: Record<string, ClassPlannerState>
  masterTokens: Token[]
  archived?: boolean
}
