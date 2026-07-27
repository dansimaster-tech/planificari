import { useState, useMemo, useEffect } from 'react'
import { DragDropContext } from '@hello-pangea/dnd'
import type { DropResult } from '@hello-pangea/dnd'
import { Droppable, Draggable } from '@hello-pangea/dnd'
import { Plus, Leaf, TreePine, Wrench, Scissors, Mountain, Archive } from 'lucide-react'
import type { ActivityType } from '../types'
import { usePlannerStore, useActiveSession } from '../store/usePlannerStore'
import { calculateTimelineLabels, buildTimelineRows } from '../utils/timelineUtils'
import type { TimelineRow } from '../utils/timelineUtils'
import { TYPE_LABELS, EDITABLE_TYPE_OPTIONS as TYPE_OPTIONS } from '../constants/activityTypes'
import TokenCard from './TokenCard'
import CompletenessIndicator from './CompletenessIndicator'

// Vacations are no longer creatable by dragging a generator card into the
// timeline — they're defined once in Setari and auto-distributed into every
// class from there. This keeps a single source of truth and avoids the
// duplicate-vacation bugs the old drag-in path could produce.
type GeneratorItem = {
  id: string
  title: string
  icon: typeof Leaf
  color: string
  kind: 'type'
  activityType: ActivityType
}

const GENERATORS: GeneratorItem[] = [
  { id: 'verde', title: 'Saptamana Verde', icon: Leaf, color: 'bg-emerald-700 text-white', kind: 'type', activityType: 'verde' },
  { id: 'altfel', title: 'Scoala Altfel', icon: TreePine, color: 'bg-amber-700 text-white', kind: 'type', activityType: 'altfel' },
  { id: 'practica', title: 'Saptamana de Practica', icon: Wrench, color: 'bg-orange-700 text-white', kind: 'type', activityType: 'practica' },
  { id: 'schi', title: 'Vacanta de Schi', icon: Mountain, color: 'bg-sky-700 text-white', kind: 'type', activityType: 'schi' },
  { id: 'separator', title: 'Separator personalizat', icon: Scissors, color: 'bg-gray-800 text-white', kind: 'type', activityType: 'separator' },
]

const GENERATOR_DND_PREFIX = 'gen-'

export default function TimelineBoard() {
  const session = useActiveSession()
  const activeClassId = session?.activeClassId ?? null
  const classes = session?.classes ?? []
  const schoolConfig = usePlannerStore((s) => s.schoolConfig)
  const classPlanners = session?.classPlanners ?? {}
  const reorderTimeline = usePlannerStore((s) => s.reorderTimeline)
  const insertIntoTimeline = usePlannerStore((s) => s.insertIntoTimeline)
  const addManualToken = usePlannerStore((s) => s.addManualToken)
  const setActiveClassId = usePlannerStore((s) => s.setActiveClassId)

  const isArchived = session?.archived ?? false

  // Self-heals sessions left with no active class selected (e.g. a class was
  // added while activeClassId was null/stale) so the board never gets stuck
  // showing "select a class" when a class actually exists.
  useEffect(() => {
    if (classes.length === 0) return
    const stillValid = classes.some((c) => c.id === activeClassId)
    if (!stillValid) setActiveClassId(classes[0].id)
  }, [classes, activeClassId, setActiveClassId])

  const activeClass = classes.find((c) => c.id === activeClassId)
  const planner = activeClassId ? classPlanners[activeClassId] : undefined
  const timeline = planner?.timeline ?? []

  const weekLabels = useMemo(
    () =>
      calculateTimelineLabels(
        timeline,
        activeClass?.hoursPerWeek ?? 2,
        schoolConfig.academicYearStart,
        schoolConfig.vacations,
      ),
    [timeline, activeClass?.hoursPerWeek, schoolConfig.academicYearStart, schoolConfig.vacations],
  )

  const rows = useMemo(
    () =>
      buildTimelineRows(
        timeline,
        activeClass?.hoursPerWeek ?? 2,
        schoolConfig.academicYearStart,
        schoolConfig.academicYearEnd,
        schoolConfig.vacations,
      ),
    [
      timeline,
      activeClass?.hoursPerWeek,
      schoolConfig.academicYearStart,
      schoolConfig.academicYearEnd,
      schoolConfig.vacations,
    ],
  )

  const [showAdd, setShowAdd] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newDuration, setNewDuration] = useState(1)
  const [newType, setNewType] = useState<ActivityType>('predare')

  // buildTimelineRows renders tokens in chronological/calendar order, which
  // can legitimately differ from their raw position in the stored timeline
  // array (a vacation separator is anchored to its fixed calendar date,
  // while a lesson is anchored to how much content precedes it — the two
  // orderings aren't guaranteed to agree). @hello-pangea/dnd requires each
  // Draggable's `index` to match its sequential visual/DOM position, so we
  // can't reuse the raw array index there (that was the actual cause of the
  // erratic drag-and-drop behavior). `tokenRows` is exactly the ordered list
  // of what's rendered as a Draggable — its own array position IS the
  // correct visual index, and it also lets us go straight from a visual
  // drag result to the full reordered array, with no raw/visual index
  // translation math needed.
  const tokenRows = rows.filter(
    (r): r is Extract<TimelineRow, { kind: 'token' }> => r.kind === 'token',
  )

  const onDragEnd = (result: DropResult) => {
    if (isArchived) return // Read-only mode for archived sessions
    const { draggableId, source, destination } = result
    if (!destination || !activeClassId) return
    if (source.index === destination.index && source.droppableId === destination.droppableId) return

    if (draggableId.startsWith(GENERATOR_DND_PREFIX)) {
      const genId = draggableId.slice(GENERATOR_DND_PREFIX.length)
      const generator = GENERATORS.find((g) => g.id === genId)
      if (generator) {
        // Use the full `rows` array (including empty weeks) to find the correct
        // insertion point. `destination.index` is the visual index in the
        // rendered list, so we map it to the raw timeline index by finding the
        // last token at or before that visual position.
        let rawInsertIndex = timeline.length
        for (let i = destination.index; i >= 0; i--) {
          const row = rows[i]
          if (row.kind === 'token') {
            rawInsertIndex = (row as { kind: 'token'; index: number }).index + 1
            break
          }
        }
        // If no token found before this position, insert at beginning
        if (rawInsertIndex === timeline.length && destination.index < rows.length) {
          // Check if there's a token after this position
          for (let i = destination.index; i < rows.length; i++) {
            if (rows[i].kind === 'token') {
              rawInsertIndex = (rows[i] as { kind: 'token'; index: number }).index
              break
            }
          }
        }
        insertIntoTimeline(activeClassId, generator.activityType, rawInsertIndex)
        return
      }
    }

    if (source.droppableId === 'timeline' && destination.droppableId === 'timeline') {
      // Reorder in visual space, where the drag actually happened, then hand
      // the store the complete resulting array — sidesteps any ambiguity
      // from translating visual indices back into raw ones.
      const newVisualOrder = [...tokenRows]
      const [moved] = newVisualOrder.splice(source.index, 1)
      newVisualOrder.splice(destination.index, 0, moved)
      reorderTimeline(activeClassId, newVisualOrder.map((r) => r.token))
    }
  }

  const handleAdd = () => {
    if (!newTitle.trim()) return
    addManualToken({ title: newTitle.trim(), duration: newDuration, type: newType })
    setNewTitle('')
    setNewDuration(1)
    setNewType('predare')
    setShowAdd(false)
  }

  if (!activeClassId) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-sm font-bold text-gray-700">Selectati o clasa din bara de sus pentru a incepe.</p>
      </div>
    )
  }

  if (isArchived) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center p-8">
          <Archive className="mx-auto mb-4 text-gray-400" size={48} />
          <p className="text-lg font-bold text-gray-700 mb-2">Sesiune arhivata</p>
          <p className="text-gray-500">Aceasta sesiune este arhivata si este in modul read-only. Pentru a edita, dezarhiveaza-o din meniul de sesiuni.</p>
        </div>
      </div>
    )
  }

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="flex h-full flex-col md:flex-row gap-4 md:gap-6 overflow-hidden p-4 md:p-6">

        {/* ── Toolbox (Left Panel) ── */}
        <aside className="flex flex-col w-full md:w-72 shrink-0 md:h-full overflow-visible md:overflow-y-auto pr-0 md:pr-2 custom-scrollbar">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-gray-900 border-b-2 border-gray-900 pb-2">
            Trusa de instrumente
          </h2>

          <Droppable droppableId="toolbox" isDropDisabled={true}>
            {(provided) => (
              <div
                ref={provided.innerRef}
                {...provided.droppableProps}
                className="flex flex-row md:flex-col gap-2 overflow-x-auto md:overflow-visible pb-2 md:pb-0 custom-scrollbar"
              >
                {GENERATORS.map((gen, index) => {
                  const Icon = gen.icon
                  return (
                    <Draggable
                      key={gen.id}
                      draggableId={`${GENERATOR_DND_PREFIX}${gen.id}`}
                      index={index}
                    >
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.draggableProps}
                          {...provided.dragHandleProps}
                          className={`flex items-center gap-3 rounded-lg border-2 border-gray-900 px-3 py-2.5 text-sm font-bold shrink-0 ${gen.color} ${
                            snapshot.isDragging ? 'shadow-lg ring-2 ring-black' : ''
                          }`}
                        >
                          <Icon size={16} />
                          {gen.title}
                        </div>
                      )}
                    </Draggable>
                  )
                })}
                {provided.placeholder}
              </div>
            )}
          </Droppable>

          <p className="mt-2 text-xs font-semibold text-gray-500">
            Vacantele se definesc din Setari si se distribuie automat aici.
          </p>

          <div className="my-4 border-t-2 border-gray-900" />

          {showAdd ? (
            <div className="rounded-lg border-2 border-gray-900 bg-white p-3">
              <input
                autoFocus
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAdd()
                  if (e.key === 'Escape') setShowAdd(false)
                }}
                placeholder="Titlul lectiei"
                className="mb-2 w-full rounded border-2 border-gray-900 px-2 py-1.5 text-sm text-black focus:outline-none"
              />
              <div className="mb-2 flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={newDuration}
                  onChange={(e) => setNewDuration(parseInt(e.target.value) || 1)}
                  className="w-20 rounded border-2 border-gray-900 px-2 py-1.5 text-sm text-black focus:outline-none"
                />
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as ActivityType)}
                  className="flex-1 rounded border-2 border-gray-900 px-2 py-1.5 text-sm text-black focus:outline-none"
                >
                  {TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowAdd(false)}
                  className="rounded border-2 border-gray-900 px-3 py-1 text-xs font-bold text-gray-700 hover:bg-gray-100"
                >
                  Anuleaza
                </button>
                <button
                  onClick={handleAdd}
                  disabled={!newTitle.trim()}
                  className="rounded bg-indigo-700 px-3 py-1 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-40"
                >
                  Adauga
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowAdd(true)}
              className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-900 py-2.5 text-sm font-bold text-gray-700 transition hover:bg-gray-100"
            >
              <Plus size={16} />
              Adauga lectie noua
            </button>
          )}
        </aside>

        {/* ── Axa Timpului (Timeline) ── */}
        <main className="flex-1 min-w-0 overflow-y-auto pr-2 md:pr-4 custom-scrollbar">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-gray-900 pb-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-900">
              Axa Timpului
            </h2>
            {activeClass && (
              <CompletenessIndicator
                timeline={timeline}
                hoursPerWeek={activeClass.hoursPerWeek}
                academicYearStart={schoolConfig.academicYearStart}
                academicYearEnd={schoolConfig.academicYearEnd}
                vacations={schoolConfig.vacations}
              />
            )}
          </div>

          <Droppable droppableId="timeline" direction="vertical">
            {(provided, snapshot) => (
              <div
                ref={provided.innerRef}
                {...provided.droppableProps}
                className={`min-h-[300px] rounded-lg border-2 p-3 transition-colors duration-200 ${
                  snapshot.isDraggingOver
                    ? 'border-indigo-700 bg-indigo-50'
                    : 'border-gray-300 bg-white'
                }`}
              >
                {timeline.length === 0 && rows.length === 0 && (
                  <div className="flex h-[280px] items-center justify-center">
                    <p className="text-sm font-bold text-gray-400">
                      Trageti jetoanele aici din trusa de instrumente
                    </p>
                  </div>
                )}

                {(() => {
                  let visualIndex = -1
                  return rows.map((row) => {
                  if (row.kind === 'empty') {
                    return (
                      <div
                        key={`empty-${row.weekNumber}`}
                        onClick={() => setShowAdd(true)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setShowAdd(true) } }}
                        role="button"
                        tabIndex={0}
                        className="mb-2 flex items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 px-3 py-2.5 text-xs font-bold text-gray-400 cursor-pointer hover:bg-gray-100 hover:border-gray-400 transition focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        Saptamana {row.weekNumber} — apasa Enter pentru a adauga
                      </div>
                    )
                  }

                  visualIndex++
                  const index = visualIndex
                  const token = row.token
                  const arr = weekLabels[token.id]
                  let dispWeek: string | undefined
                  let dispDate: string | undefined
                  if (arr && arr.length > 0) {
                    const first = arr[0]
                    const last = arr[arr.length - 1]
                    if (first.weekLabel === last.weekLabel) {
                      dispWeek = first.weekLabel
                      dispDate = first.dateLabel
                    } else {
                      dispWeek = `${first.weekLabel}-${last.weekLabel}`
                      const startDay = first.dateLabel.split(' - ')[0]
                      const endDay = last.dateLabel.split(' - ')[1]
                      dispDate = `${startDay} - ${endDay}`
                    }
                  }
                  return (
                    <Draggable key={token.id} draggableId={token.id} index={index}>
                      {(prov, snap) => (
                        <div
                          ref={prov.innerRef}
                          {...prov.draggableProps}
                          {...prov.dragHandleProps}
                          className="mb-2"
                        >
                          <TokenCard
                            token={token}
                            index={index}
                            isDragging={snap.isDragging}
                            weekLabel={dispWeek}
                            dateLabel={dispDate}
                          />
                        </div>
                      )}
                    </Draggable>
                  )
                  })
                })()}
                {provided.placeholder}
              </div>
            )}
          </Droppable>
        </main>
      </div>
    </DragDropContext>
  )
}
