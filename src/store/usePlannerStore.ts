import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type {
  Token,
  ActivityType,
  SchoolConfig,
  SchoolClass,
  ClassPlannerState,
  Vacation,
  Session,
} from '../types'
import { getDefaultAcademicYearStart } from '../utils/schoolYear'
import { syncTimelineWithVacations, dedupeVacations, applyVacationDedupeToTimeline } from '../utils/timelineUtils'
import { FULL_WEEK_TYPES } from '../constants/activityTypes'
import {
  makeGeneratorId,
  makeSessionId,
} from '../utils/idGenerators'

interface PlannerState {
  /** Shared across every session: same school, same year, regardless of discipline. */
  schoolConfig: SchoolConfig
  /** One entry per discipline/grade-level combo a teacher is planning. */
  sessions: Session[]
  activeSessionId: string | null
  hasCompletedOnboarding: boolean

  createSession: (name: string, discipline: string) => void
  renameSession: (sessionId: string, updates: { name?: string; discipline?: string }) => void
  archiveSession: (sessionId: string) => void
  unarchiveSession: (sessionId: string) => void
  deleteSession: (sessionId: string) => void
  duplicateSession: (sessionId: string) => void
  setActiveSessionId: (sessionId: string) => void

  setActiveClassId: (id: string) => void
  addClass: (cls: SchoolClass) => void
  removeClass: (classId: string) => void
  updateClass: (classId: string, updates: Partial<SchoolClass>) => void

  reorderTimeline: (classId: string, newTimeline: Token[]) => void
  insertIntoTimeline: (classId: string, type: ActivityType, index: number) => void
  addToken: (token: Token) => void
  addManualToken: (token: Omit<Token, 'id'>) => void
  updateToken: (token: Token) => void
  deleteToken: (tokenId: string) => void
  duplicateToken: (tokenId: string, index: number) => void
  splitToken: (tokenId: string, index: number) => void
  clearTimeline: () => void

  distributeCurriculum: (masterTokens: Token[]) => void
  setMasterTokens: (tokens: Token[]) => void
  updateSchoolConfig: (config: Partial<SchoolConfig>) => void

  updateVacation: (vacationId: string, updates: Partial<Vacation>) => void

  completeOnboarding: () => void
}

const defaultSchoolConfig: SchoolConfig = {
  schoolName: '',
  city: '',
  teacherName: '',
  academicYear: '',
  academicYearStart: getDefaultAcademicYearStart(),
  academicYearEnd: '',
  vacations: [],
}

// A single generic starter class — not tied to any specific school's roster.
// Teachers add/rename/remove classes from Setari on first use.
const defaultSession: Session = {
  id: 'session-1',
  name: 'Sesiunea mea',
  discipline: '',
  activeClassId: 'cls-1',
  classes: [{ id: 'cls-1', name: 'Clasa 1', hoursPerWeek: 2, specialWeeks: {} }],
  classPlanners: {},
  masterTokens: [],
}

const SPECIAL_FULL_WEEK_TYPES = new Set<string>(FULL_WEEK_TYPES)

function recalculateWeeks(timeline: Token[], hoursPerWeek: number): Token[] {
  let week = 1
  let hour = 1

  return timeline.map((token) => {
    if (token.type === 'separator') {
      return { ...token, weekNumber: undefined }
    }

    if (SPECIAL_FULL_WEEK_TYPES.has(token.type)) {
      if (hour > 1) { week++; hour = 1 }
      const weekNumber = week
      week++
      hour = 1
      return { ...token, weekNumber }
    }

    const weekNumber = week
    hour += token.duration
    while (hour > hoursPerWeek) {
      week++
      hour -= hoursPerWeek
    }
    return { ...token, weekNumber }
  })
}

function getHoursPerWeek(classes: SchoolClass[], classId: string): number {
  return classes.find((c) => c.id === classId)?.hoursPerWeek ?? 1
}

const SPECIAL_TITLES: Record<string, string> = {
  verde: 'Saptamana Verde',
  altfel: 'Scoala Altfel',
  practica: 'Stagiu de Practica',
  separator: 'Separator modul',
  schi: 'Vacanta de Schi',
  remediere: 'Activitati Remediale',
}

/** The session currently being worked on (discipline + grade level in focus). */
export function useActiveSession(): Session | undefined {
  return usePlannerStore((s) => s.sessions.find((sess) => sess.id === s.activeSessionId))
}

export const usePlannerStore = create<PlannerState>()(
  persist(
    (set, get) => {
      /** Reads the currently active session, if any. */
      function getActiveSession(): Session | undefined {
        const state = get()
        return state.sessions.find((s) => s.id === state.activeSessionId)
      }

      /** Returns true if the active session is archived (read-only). */
      function isActiveSessionArchived(): boolean {
        const session = getActiveSession()
        return session?.archived === true
      }

      return {
        schoolConfig: defaultSchoolConfig,
        sessions: [defaultSession],
        activeSessionId: defaultSession.id,
        hasCompletedOnboarding: false,
        isActiveSessionArchived,

        createSession: (name, discipline) =>
          set((state) => {
            const newSession: Session = {
              id: makeSessionId(),
              name,
              discipline,
              activeClassId: null,
              classes: [],
              classPlanners: {},
              masterTokens: [],
            }
            return {
              sessions: [...state.sessions, newSession],
              activeSessionId: newSession.id,
            }
          }),

        renameSession: (sessionId: string, updates: { name?: string; discipline?: string }) =>
          set((state) => {
            const session = state.sessions.find((s) => s.id === sessionId)
            if (session?.archived) return state
            return {
              sessions: state.sessions.map((s) => (s.id === sessionId ? { ...s, ...updates } : s)),
            }
          }),

        deleteSession: (sessionId) =>
          set((state) => {
            // Always keep at least one session around.
            if (state.sessions.length <= 1) return state
            const remaining = state.sessions.filter((s) => s.id !== sessionId)
            return {
              sessions: remaining,
              activeSessionId:
                state.activeSessionId === sessionId
                  ? (remaining[0]?.id ?? null)
                  : state.activeSessionId,
            }
          }),

        duplicateSession: (sessionId) =>
          set((state) => {
            const original = state.sessions.find((s) => s.id === sessionId)
            if (!original || original.archived) return state
            const copy: Session = {
              ...original,
              id: makeSessionId(),
              name: `${original.name} (copie)`,
            }
            return {
              sessions: [...state.sessions, copy],
              activeSessionId: copy.id,
            }
          }),

        archiveSession: (sessionId) =>
          set((state) => ({
            sessions: state.sessions.map((s) =>
              s.id === sessionId ? { ...s, archived: true } : s,
            ),
          })),

        unarchiveSession: (sessionId) =>
          set((state) => ({
            sessions: state.sessions.map((s) =>
              s.id === sessionId ? { ...s, archived: false } : s,
            ),
          })),

        setActiveSessionId: (id) => set({ activeSessionId: id }),

        setActiveClassId: (id) =>
          set((state) => {
            const session = getActiveSession()
            if (!session) return state
            return {
              sessions: state.sessions.map((s) =>
                s.id === session.id ? { ...s, activeClassId: id } : s,
              ),
            }
          }),

        addClass: (cls) =>
          set((state) => {
            const session = getActiveSession()
            if (!session) return state
            const initialTimeline = syncTimelineWithVacations(
              [],
              state.schoolConfig.vacations,
              cls.hoursPerWeek,
              state.schoolConfig.academicYearStart,
            )
            const updated: Session = {
              ...session,
              classes: [...session.classes, cls],
              classPlanners: { ...session.classPlanners, [cls.id]: { timeline: initialTimeline } },
              // First class added to an empty session (e.g. a freshly created
              // one) becomes the active class automatically, otherwise the
              // timeline board is stuck showing "select a class" forever.
              activeClassId: session.activeClassId ?? cls.id,
            }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        removeClass: (classId) =>
          set((state) => {
            const session = getActiveSession()
            if (!session) return state
            const { [classId]: _removed, ...restPlanners } = session.classPlanners
            const updated: Session = {
              ...session,
              classes: session.classes.filter((c) => c.id !== classId),
              classPlanners: restPlanners,
              activeClassId:
                session.activeClassId === classId
                  ? (session.classes.find((c) => c.id !== classId)?.id ?? null)
                  : session.activeClassId,
            }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        updateClass: (classId, updates) =>
          set((state) => {
            const session = getActiveSession()
            if (!session) return state
            const updated: Session = {
              ...session,
              classes: session.classes.map((c) => (c.id === classId ? { ...c, ...updates } : c)),
            }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        reorderTimeline: (classId, newTimeline) =>
          set((state) => {
            const session = getActiveSession()
            if (!session) return state
            const planner = session.classPlanners[classId]
            if (!planner) return state
            // Validate length to prevent token loss/duplication from buggy drag logic
            if (newTimeline.length !== planner.timeline.length) {
              console.warn('[reorderTimeline] length mismatch — rejecting', { expected: planner.timeline.length, received: newTimeline.length })
              return state
            }
            // Takes the complete reordered array directly (computed by the
            // caller from the visual drag result) rather than a from/to index
            // pair — reordering purely by index requires the two ends to
            // agree on what "index" means (raw array position vs. rendered
            // position), and those two can genuinely differ once vacation
            // separators are calendar-anchored independently of lesson
            // content. Passing the whole array sidesteps that mismatch
            // entirely. Also runs recalculateWeeks, which this action used to
            // skip, leaving stored weekNumber stale after every reorder.
            const hpw = getHoursPerWeek(session.classes, classId)
            const updated: Session = {
              ...session,
              classPlanners: {
                ...session.classPlanners,
                [classId]: { ...planner, timeline: recalculateWeeks(newTimeline, hpw) },
              },
            }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        insertIntoTimeline: (classId, type, index) =>
          set((state) => {
            const session = getActiveSession()
            if (!session) return state
            const planner = session.classPlanners[classId] ?? { timeline: [] }
            const newToken: Token = {
              id: makeGeneratorId(),
              title: SPECIAL_TITLES[type] ?? 'Lectie noua',
              duration: 1,
              type,
            }
            const newTimeline = Array.from(planner.timeline)
            newTimeline.splice(index, 0, newToken)
            const hpw = getHoursPerWeek(session.classes, classId)
            const updated: Session = {
              ...session,
              classPlanners: {
                ...session.classPlanners,
                [classId]: { ...planner, timeline: recalculateWeeks(newTimeline, hpw) },
              },
            }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        updateVacation: (vacationId, updates) =>
          set((state) => ({
            schoolConfig: {
              ...state.schoolConfig,
              vacations: state.schoolConfig.vacations.map((v) =>
                v.id === vacationId ? { ...v, ...updates } : v,
              ),
            },
          })),

        addToken: (token) =>
          set((state) => {
            const session = getActiveSession()
            if (!session || !session.activeClassId) return state
            const planner = session.classPlanners[session.activeClassId] ?? { timeline: [] }
            const hpw = getHoursPerWeek(session.classes, session.activeClassId)
            const updated: Session = {
              ...session,
              classPlanners: {
                ...session.classPlanners,
                [session.activeClassId]: { timeline: recalculateWeeks([...planner.timeline, token], hpw) },
              },
            }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        addManualToken: (tokenData) =>
          set((state) => {
            const session = getActiveSession()
            if (!session || !session.activeClassId) return state
            const planner = session.classPlanners[session.activeClassId] ?? { timeline: [] }
            const token: Token = {
              ...tokenData,
              id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            }
            const hpw = getHoursPerWeek(session.classes, session.activeClassId)
            const updated: Session = {
              ...session,
              classPlanners: {
                ...session.classPlanners,
                [session.activeClassId]: { timeline: recalculateWeeks([...planner.timeline, token], hpw) },
              },
            }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        updateToken: (token) =>
          set((state) => {
            const session = getActiveSession()
            if (!session || !session.activeClassId) return state
            const planner = session.classPlanners[session.activeClassId]
            if (!planner) return state
            const hpw = getHoursPerWeek(session.classes, session.activeClassId)
            const updated: Session = {
              ...session,
              classPlanners: {
                ...session.classPlanners,
                [session.activeClassId]: {
                  timeline: recalculateWeeks(
                    planner.timeline.map((t) => (t.id === token.id ? token : t)),
                    hpw,
                  ),
                },
              },
            }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        deleteToken: (tokenId) =>
          set((state) => {
            const session = getActiveSession()
            if (!session || !session.activeClassId) return state
            const planner = session.classPlanners[session.activeClassId]
            if (!planner) return state
            const hpw = getHoursPerWeek(session.classes, session.activeClassId)
            const updated: Session = {
              ...session,
              classPlanners: {
                ...session.classPlanners,
                [session.activeClassId]: {
                  timeline: recalculateWeeks(
                    planner.timeline.filter((t) => t.id !== tokenId),
                    hpw,
                  ),
                },
              },
            }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        duplicateToken: (tokenId, index) =>
          set((state) => {
            const session = getActiveSession()
            if (!session || !session.activeClassId) return state
            const planner = session.classPlanners[session.activeClassId]
            if (!planner) return state
            const original = planner.timeline[index]
            if (!original || original.id !== tokenId) return state
            const clone: Token = {
              ...original,
              id: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              title: `${original.title} (copie)`,
            }
            const newTimeline = Array.from(planner.timeline)
            newTimeline.splice(index + 1, 0, clone)
            const hpw = getHoursPerWeek(session.classes, session.activeClassId)
            const updated: Session = {
              ...session,
              classPlanners: {
                ...session.classPlanners,
                [session.activeClassId]: { timeline: recalculateWeeks(newTimeline, hpw) },
              },
            }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        splitToken: (tokenId, index) =>
          set((state) => {
            const session = getActiveSession()
            if (!session || !session.activeClassId) return state
            const planner = session.classPlanners[session.activeClassId]
            if (!planner) return state
            const original = planner.timeline[index]
            if (!original || original.id !== tokenId || original.duration <= 1) return state
            const h1 = Math.ceil(original.duration / 2)
            const h2 = original.duration - h1
            const p1: Token = {
              ...original,
              id: `${original.id}-p1`,
              duration: h1,
              title: `${original.title} (p1)`,
            }
            const p2: Token = {
              ...original,
              id: `splt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              duration: h2,
              title: `${original.title} (p2)`,
            }
            const newTimeline = Array.from(planner.timeline)
            newTimeline.splice(index, 1, p1, p2)
            const hpw = getHoursPerWeek(session.classes, session.activeClassId)
            const updated: Session = {
              ...session,
              classPlanners: {
                ...session.classPlanners,
                [session.activeClassId]: { timeline: recalculateWeeks(newTimeline, hpw) },
              },
            }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        clearTimeline: () =>
          set((state) => {
            const session = getActiveSession()
            if (!session || !session.activeClassId) return state
            const updated: Session = {
              ...session,
              classPlanners: { ...session.classPlanners, [session.activeClassId]: { timeline: [] } },
            }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        distributeCurriculum: (masterTokens) =>
          set((state) => {
            const session = getActiveSession()
            if (!session) return state
            const newClassPlanners: Record<string, ClassPlannerState> = {}

            for (const cls of session.classes) {
              const tokensPool = masterTokens.map((t) => ({
                ...t,
                id: `${cls.id}-${t.id}`,
                classExceptions: undefined,
                weekNumber: undefined,
              }))

              // Distributing rebuilds the class's timeline from scratch, which
              // would otherwise wipe out the vacation separators that were
              // auto-distributed earlier (addClass / updateSchoolConfig) —
              // re-sync them back in immediately so "import curriculum" never
              // silently erases "define vacations".
              const withVacations = syncTimelineWithVacations(
                recalculateWeeks(tokensPool, cls.hoursPerWeek),
                state.schoolConfig.vacations,
                cls.hoursPerWeek,
                state.schoolConfig.academicYearStart,
              )

              newClassPlanners[cls.id] = { timeline: withVacations }
            }

            const updated: Session = { ...session, classPlanners: newClassPlanners, masterTokens }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        setMasterTokens: (tokens) =>
          set((state) => {
            const session = getActiveSession()
            if (!session) return state
            const updated: Session = { ...session, masterTokens: tokens }
            return { sessions: state.sessions.map((s) => (s.id === session.id ? updated : s)) }
          }),

        updateSchoolConfig: (config) =>
          set((state) => {
            // Defensive safety net: collapse any vacations that share a name
            // (e.g. leftover duplicates, or two entries a teacher created for
            // what was meant to be the same break) before syncing, so a
            // duplicate never gets to distort the available-week count or
            // show up twice on the timeline.
            const { vacations: dedupedVacations, idRemap } = dedupeVacations([
              ...state.schoolConfig.vacations,
              ...(config.vacations ?? []),
            ].filter((v, i, arr) => arr.findIndex((other) => other.id === v.id) === i))

            const nextSchoolConfig = {
              ...state.schoolConfig,
              ...config,
              vacations: config.vacations ? dedupedVacations : state.schoolConfig.vacations,
            }
            // If the caller wasn't touching vacations at all, don't force a
            // dedupe pass on every unrelated Setari save — only run it when
            // the vacations list itself is part of this update.
            const effectiveRemap = config.vacations ? idRemap : new Map<string, string>()

            // Only re-sync timelines if vacations or academicYearStart actually changed.
            // Changing school name, city, teacher name, discipline, or academicYear
            // alone does not affect the timeline structure.
            const vacationsChanged = config.vacations !== undefined
            const yearStartChanged = config.academicYearStart !== undefined && config.academicYearStart !== state.schoolConfig.academicYearStart
            const needsTimelineResync = vacationsChanged || yearStartChanged

            // Vacations and the start date are shared across every session, so
            // whenever they change, re-sync every class in every session —
            // newly added vacations get auto-inserted into timelines that
            // don't have a token for them yet, wherever they're being viewed.
            const nextSessions = needsTimelineResync
              ? state.sessions.map((session) => {
                  const nextClassPlanners: Record<string, ClassPlannerState> = {}
                  for (const cls of session.classes) {
                    const planner = session.classPlanners[cls.id] ?? { timeline: [] }
                    const deduped = applyVacationDedupeToTimeline(planner.timeline, effectiveRemap)
                    nextClassPlanners[cls.id] = {
                      timeline: syncTimelineWithVacations(
                        deduped,
                        nextSchoolConfig.vacations,
                        cls.hoursPerWeek,
                        nextSchoolConfig.academicYearStart,
                      ),
                    }
                  }
                  return { ...session, classPlanners: nextClassPlanners }
                })
              : state.sessions

            return { schoolConfig: nextSchoolConfig, sessions: nextSessions }
          }),

        completeOnboarding: () => set({ hasCompletedOnboarding: true }),
      }
    },
    {
      name: 'edu-planner-storage',
      // Bump this whenever the persisted shape changes, and add a case to
      // `migrate` to transform older saved data into the new shape instead
      // of silently discarding a teacher's planning data on next load.
      version: 4,
      migrate: (persistedState: unknown, version: number) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let state: any = persistedState

        if (version < 2) {
          // Onboarding guide didn't exist yet — anyone with saved data has
          // clearly already used the app, so don't show them a "welcome" screen.
          state = { ...state, hasCompletedOnboarding: true }
        }

        if (version < 3) {
          // Everything used to live at the top level (one implicit session).
          // Wrap it into a single named session instead of discarding it.
          const legacyDiscipline: string = state.schoolConfig?.discipline ?? ''
          const session: Session = {
            id: 'session-1',
            name: legacyDiscipline || 'Sesiunea mea',
            discipline: legacyDiscipline,
            activeClassId: state.activeClassId ?? null,
            classes: state.classes ?? [],
            classPlanners: state.classPlanners ?? {},
            masterTokens: state.masterTokens ?? [],
          }
          const { discipline: _discipline, ...restSchoolConfig } = state.schoolConfig ?? {}
          state = {
            ...state,
            schoolConfig: restSchoolConfig,
            sessions: [session],
            activeSessionId: session.id,
          }
          delete state.classes
          delete state.classPlanners
          delete state.masterTokens
          delete state.activeClassId
        }

        if (version < 4) {
          // Vacations used to be creatable from three separate places
          // (Setari, drag-in generator cards, and auto-sync), with no
          // deduplication between them — a teacher could end up with two
          // "Vacanta de primavara" entries with different ids/dates, which
          // silently shrank the available-week count and duplicated tokens
          // on the timeline and in the PDF. Collapse any already-persisted
          // duplicates now, once, so existing saved data gets cleaned up.
          const vacations = state.schoolConfig?.vacations ?? []
          const { vacations: dedupedVacations, idRemap } = dedupeVacations(vacations)
          // Only remap timelines if there were actual duplicates to fix
          if (idRemap.size > 0) {
            const nextSessions = (state.sessions ?? []).map((session: Session) => {
              const nextClassPlanners: Record<string, ClassPlannerState> = {}
              for (const cls of session.classes ?? []) {
                const planner = session.classPlanners?.[cls.id] ?? { timeline: [] }
                nextClassPlanners[cls.id] = {
                  timeline: applyVacationDedupeToTimeline(planner.timeline, idRemap),
                }
              }
              return { ...session, classPlanners: nextClassPlanners }
            })
            state = {
              ...state,
              schoolConfig: { ...state.schoolConfig, vacations: dedupedVacations },
              sessions: nextSessions,
            }
          } else {
            state = {
              ...state,
              schoolConfig: { ...state.schoolConfig, vacations: dedupedVacations },
            }
          }
        }

        return state as PlannerState
      },
      onRehydrateStorage: () => (_state, error) => {
        if (error) {
          console.error('Nu s-au putut incarca datele salvate local:', error)
        }
      },
    },
  ),
)
