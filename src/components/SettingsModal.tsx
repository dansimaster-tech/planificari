import { useState, useCallback, useEffect } from 'react'
import { X, Check, Building2, User, Calendar, GraduationCap, Plus, Trash2, Code } from 'lucide-react'
import { usePlannerStore, useActiveSession } from '../store/usePlannerStore'
import type { SchoolClass, Vacation } from '../types'
import ConfirmDialog from './ConfirmDialog'

type SettingsTab = 'school' | 'classes'

interface SettingsModalProps {
  open: boolean
  onClose: () => void
}

export default function SettingsModal({ open, onClose }: SettingsModalProps) {
  const schoolConfig = usePlannerStore((s) => s.schoolConfig)
  const session = useActiveSession()
  const classes = session?.classes ?? []
  const updateSchoolConfig = usePlannerStore((s) => s.updateSchoolConfig)
  const renameSession = usePlannerStore((s) => s.renameSession)
  const addClass = usePlannerStore((s) => s.addClass)
  const removeClass = usePlannerStore((s) => s.removeClass)
  const updateClass = usePlannerStore((s) => s.updateClass)

const [activeTab, setActiveTab] = useState<SettingsTab>('school')
  const [local, setLocal] = useState({ ...schoolConfig })
  const [newClassName, setNewClassName] = useState('')
  const [newClassHours, setNewClassHours] = useState(1)
  const [classPendingRemoval, setClassPendingRemoval] = useState<SchoolClass | null>(null)
  const [showJsonImport, setShowJsonImport] = useState(false)
  const [jsonInput, setJsonInput] = useState('')
  const [jsonError, setJsonError] = useState<string | null>(null)
  const [discipline, setDiscipline] = useState(session?.discipline ?? '')

  const handleChange = useCallback((field: string, value: string) => {
    setLocal((prev) => ({ ...prev, [field]: value }))
  }, [])

  const handleSave = useCallback(() => {
    // Validate vacations: each must have a name and valid start/end dates
    const invalidVacation = (local.vacations ?? []).find(
      (v) => !v.name.trim() || !v.startDate || !v.endDate || v.startDate > v.endDate,
    )
    if (invalidVacation) {
      alert(
        invalidVacation.name.trim()
          ? 'Datele vacantei sunt invalide (start > end).'
          : 'Toate vacantele trebuie sa aiba nume si date valide.',
      )
      return
    }
    updateSchoolConfig(local)
    if (session) renameSession(session.id, { discipline: discipline.trim() })
    onClose()
  }, [local, updateSchoolConfig, session, renameSession, discipline, onClose])

  const handleAddClass = useCallback(() => {
    if (!newClassName.trim()) return
    addClass({
      id: crypto.randomUUID(),
      name: newClassName.trim().toUpperCase(),
      hoursPerWeek: newClassHours,
      specialWeeks: {},
    })
    setNewClassName('')
    setNewClassHours(1)
  }, [newClassName, newClassHours, addClass])

  const handleSpecialChange = useCallback(
    (classId: string, field: 'altfel' | 'verde', value: string) => {
      const n = parseInt(value) || 0
      const cls = classes.find((c) => c.id === classId)
      updateClass(classId, {
        specialWeeks: {
          ...cls?.specialWeeks,
          [field]: n > 0 ? n : undefined,
        },
      })
    },
    [classes, updateClass],
  )

  const handlePracticeChange = useCallback(
    (classId: string, value: string) => {
      const weeks = value
        .split(/[,;\s]+/)
        .map((s) => parseInt(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0)
      const cls = classes.find((c) => c.id === classId)
      updateClass(classId, {
        specialWeeks: {
          ...cls?.specialWeeks,
          practice: weeks.length > 0 ? weeks : undefined,
        },
      })
    },
    [classes, updateClass],
  )

  const handleAddVacation = useCallback(() => {
    const newVac: Vacation = {
      id: crypto.randomUUID(),
      name: '',
      startDate: '',
      endDate: '',
    }
    setLocal((prev) => ({
      ...prev,
      vacations: [...(prev.vacations ?? []), newVac],
    }))
  }, [])

  const handleVacationChange = useCallback(
    (vacId: string, field: keyof Vacation, value: string) => {
      setLocal((prev) => ({
        ...prev,
        vacations: (prev.vacations ?? []).map((v) =>
          v.id === vacId ? { ...v, [field]: value } : v,
        ),
      }))
    },
    [],
  )

  const handleRemoveVacation = useCallback((vacId: string) => {
    setLocal((prev) => ({
      ...prev,
      vacations: (prev.vacations ?? []).filter((v) => v.id !== vacId),
    }))
  }, [])

  const handleApplyJson = useCallback(() => {
    if (!jsonInput.trim()) {
      setJsonError('Introduceti un JSON valid.')
      return
    }

    try {
      const parsed = JSON.parse(jsonInput)

      // Apply academic year dates
      if (parsed.academicYearStart) {
        setLocal((prev) => ({ ...prev, academicYearStart: parsed.academicYearStart }))
      }
      if (parsed.academicYearEnd) {
        setLocal((prev) => ({ ...prev, academicYearEnd: parsed.academicYearEnd }))
      }

      // Apply vacations
      if (Array.isArray(parsed.vacations)) {
        const vacations = parsed.vacations.map((v: any, index: number) => ({
          id: v.id || `vac-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`,
          name: v.name?.trim() || `Vacanta ${index + 1}`,
          startDate: v.startDate || '',
          endDate: v.endDate || '',
        }))
        setLocal((prev) => ({ ...prev, vacations }))
      }

setShowJsonImport(false)
      setJsonInput('')
      setJsonError(null)
    } catch (e) {
      setJsonError('JSON invalid: ' + (e instanceof Error ? e.message : 'Format necunoscut'))
    }
  }, [jsonInput])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-lg border-4 border-black bg-white shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]"
      >
        <div className="flex items-center justify-between border-b-4 border-black px-6 py-4">
          <h2 className="text-lg font-bold text-black">Setari</h2>
          <button
            onClick={onClose}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClose() } }}
            aria-label="Inchide"
            title="Inchide"
            className="rounded p-1 text-black hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex border-b-2 border-black px-6">
          <button
            onClick={() => setActiveTab('school')}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('school') } }}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold transition ${
              activeTab === 'school'
                ? 'border-black text-black'
                : 'border-transparent text-gray-600 hover:text-black'
            }`}
          >
            <Building2 size={16} />
            Scoala
          </button>
          <button
            onClick={() => setActiveTab('classes')}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('classes') } }}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold transition ${
              activeTab === 'classes'
                ? 'border-black text-black'
                : 'border-transparent text-gray-600 hover:text-black'
            }`}
          >
            <GraduationCap size={16} />
            Clase ({classes.length})
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {activeTab === 'school' ? (
            <div className="space-y-6">
              <section>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-black">
                  <Building2 size={16} />
                  Date Scoala
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-gray-700">
                      Numele scolii
                    </label>
                    <input
                      value={local.schoolName}
                      onChange={(e) => handleChange('schoolName', e.target.value)}
                      placeholder="ex: Liceul Mihai Eminescu"
                      className="w-full rounded border-2 border-black px-3 py-2 text-sm text-black placeholder:text-gray-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-gray-700">Oras</label>
                    <input
                      value={local.city}
                      onChange={(e) => handleChange('city', e.target.value)}
                      placeholder="ex: Bucuresti"
                      className="w-full rounded border-2 border-black px-3 py-2 text-sm text-black placeholder:text-gray-400 focus:outline-none"
                    />
                  </div>
                </div>
              </section>

              <section>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-black">
                  <User size={16} />
                  Date Profesor
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-gray-700">
                      Nume profesor
                    </label>
                    <input
                      value={local.teacherName}
                      onChange={(e) => handleChange('teacherName', e.target.value)}
                      placeholder="ex: Ion Popescu"
                      className="w-full rounded border-2 border-black px-3 py-2 text-sm text-black placeholder:text-gray-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-gray-700">
                      Disciplina
                    </label>
                    <input
                      value={discipline}
                      onChange={(e) => setDiscipline(e.target.value)}
                      placeholder="ex: Matematica"
                      className="w-full rounded border-2 border-black px-3 py-2 text-sm text-black placeholder:text-gray-400 focus:outline-none"
                    />
                    <p className="mt-1 text-[10px] text-gray-500">
                      Specifica sesiunii curente (disciplina/nivelul de clasa), nu e comuna cu celelalte sesiuni.
                    </p>
                  </div>
                </div>
                <div className="mt-4">
                  <label className="mb-1 block text-xs font-bold text-gray-700">
                    <span className="flex items-center gap-1">
                      <Calendar size={12} /> An scolar
                    </span>
                  </label>
                  <input
                    value={local.academicYear}
                    onChange={(e) => handleChange('academicYear', e.target.value)}
                    placeholder="ex: 2025 - 2026"
                    className="w-full rounded border-2 border-black px-3 py-2 text-sm text-black placeholder:text-gray-400 focus:outline-none"
                  />
                </div>
              </section>

              <section>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-black">
                  <Calendar size={16} />
                  Structura Anului Scolar
                </h3>
                <div className="mb-4 grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-gray-700">
                      Data inceperii cursurilor
                    </label>
                    <input
                      type="date"
                      value={local.academicYearStart}
                      onChange={(e) => handleChange('academicYearStart', e.target.value)}
                      className="w-full rounded border-2 border-black px-3 py-2 text-sm text-black focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-gray-700">
                      Data incheierii cursurilor
                    </label>
                    <input
                      type="date"
                      value={local.academicYearEnd ?? ''}
                      onChange={(e) => handleChange('academicYearEnd', e.target.value)}
                      className="w-full rounded border-2 border-black px-3 py-2 text-sm text-black focus:outline-none"
                    />
                    <p className="mt-1 text-[10px] text-gray-500">
                      Folosita pentru indicatorul de ore planificate / disponibile.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-gray-700">Vacante</label>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => { setShowJsonImport(!showJsonImport); setJsonError(null); setJsonInput(''); }}
                      className="inline-flex items-center gap-1 rounded bg-gray-800 px-2 py-1 text-[11px] font-bold text-white transition hover:bg-gray-700"
                    >
                      <Code size={12} />
                      Import JSON
                    </button>
                    <button
                      onClick={handleAddVacation}
                      className="inline-flex items-center gap-1 rounded bg-black px-2 py-1 text-[11px] font-bold text-white transition hover:bg-gray-800"
                    >
                      <Plus size={12} />
                      Adauga vacanta
                    </button>
                  </div>
                </div>

                {/* JSON Import Panel */}
                {showJsonImport && (
                  <div className="mb-4 rounded-lg border-2 border-black bg-gray-50 p-3">
                    <p className="mb-2 text-xs text-gray-700">
                      Lipiti un JSON generat de AI cu structura anului scolar. Exemplu prompt AI:
                    </p>
                    <p className="mb-2 text-[10px] text-gray-600 font-mono bg-white rounded border border-gray-300 p-2">
                      {`{
  "academicYearStart": "2024-09-09",
  "academicYearEnd": "2025-06-20",
  "vacations": [
    { "name": "Vacanta de toamna", "startDate": "2024-10-28", "endDate": "2024-11-01" }
  ]
}`}
                    </p>
                    {jsonError && (
                      <p className="mb-2 text-xs text-red-700 bg-red-50 rounded border border-red-200 p-2">{jsonError}</p>
                    )}
                    <textarea
                      value={jsonInput}
                      onChange={(e) => setJsonInput(e.target.value)}
                      placeholder='{"academicYearStart": "2024-09-09", "academicYearEnd": "2025-06-20", "vacations": [{"name": "Vacanta de toamna", "startDate": "2024-10-28", "endDate": "2024-11-01"}]}'
                      className="mb-2 w-full rounded border-2 border-black px-2 py-1.5 text-xs text-black placeholder:text-gray-400 focus:outline-none font-mono"
                      rows={6}
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => { setShowJsonImport(false); setJsonError(null); setJsonInput(''); }}
                        className="rounded border-2 border-black px-3 py-1 text-xs font-bold text-gray-700 hover:bg-gray-100"
                      >
                        Anuleaza
                      </button>
                      <button
                        onClick={handleApplyJson}
                        className="rounded bg-blue-700 px-3 py-1 text-xs font-bold text-white transition hover:bg-blue-800"
                      >
                        Aplica Datele
                      </button>
                    </div>
</div>
                )}

                <div>
                  {(local.vacations ?? []).map((vac) => (
                    <div key={vac.id} className="flex items-end gap-2 rounded border-2 border-black bg-white p-3">
                      <div className="flex-1">
                        <label className="mb-1 block text-[10px] font-bold text-black">Nume</label>
                        <input
                          value={vac.name}
                          onChange={(e) => handleVacationChange(vac.id, 'name', e.target.value)}
                          placeholder="ex: Vacanta de iarna"
                          className="w-full rounded border-2 border-black px-2 py-1.5 text-xs text-black focus:outline-none"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="mb-1 block text-[10px] font-bold text-black">De la</label>
                        <input
                          type="date"
                          value={vac.startDate}
                          onChange={(e) => handleVacationChange(vac.id, 'startDate', e.target.value)}
                          className="w-full rounded border-2 border-black px-2 py-1.5 text-xs text-black focus:outline-none"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="mb-1 block text-[10px] font-bold text-black">Pana la</label>
                        <input
                          type="date"
                          value={vac.endDate}
                          onChange={(e) => handleVacationChange(vac.id, 'endDate', e.target.value)}
                          className="w-full rounded border-2 border-black px-2 py-1.5 text-xs text-black focus:outline-none"
                        />
                      </div>
                      <button
                        onClick={() => handleRemoveVacation(vac.id)}
                        aria-label={`Sterge vacanta${vac.name ? ` ${vac.name}` : ''}`}
                        title="Sterge vacanta"
                        className="rounded p-1.5 text-black hover:bg-red-100 hover:text-red-700"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                  {(local.vacations ?? []).length === 0 && (
                    <p className="text-xs text-black italic">Nicio vacanta configurata.</p>
                  )}
                </div>
              </section>
            </div>
          ) : (
            <div className="space-y-4">
              {classes.map((cls) => (
                <div key={cls.id} className="rounded border-2 border-black bg-white p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <input
                        value={cls.name}
                        onChange={(e) =>
                          updateClass(cls.id, { name: e.target.value.toUpperCase() })
                        }
                        className="w-24 rounded border-2 border-black px-2 py-1 text-sm font-bold text-black focus:outline-none"
                      />
                      <div className="flex items-center gap-1">
                        <label className="text-xs font-bold text-gray-700">ore/sapt:</label>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={cls.hoursPerWeek}
                          onChange={(e) =>
                            updateClass(cls.id, {
                              hoursPerWeek: parseInt(e.target.value) || 1,
                            })
                          }
                          className="w-16 rounded border-2 border-black px-2 py-1 text-sm text-black focus:outline-none"
                        />
                      </div>
                    </div>
                    <button
                      onClick={() => setClassPendingRemoval(cls)}
                      aria-label={`Sterge clasa ${cls.name}`}
                      title="Sterge clasa"
                      className="rounded p-1.5 text-black hover:bg-red-100 hover:text-red-700"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-black">
                        Altfel (sapt.)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={cls.specialWeeks?.altfel ?? ''}
                        onChange={(e) => handleSpecialChange(cls.id, 'altfel', e.target.value)}
                        placeholder="0"
                        className="w-full rounded border-2 border-black px-2 py-1 text-xs text-black focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-black">
                        Verde (sapt.)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={cls.specialWeeks?.verde ?? ''}
                        onChange={(e) => handleSpecialChange(cls.id, 'verde', e.target.value)}
                        placeholder="0"
                        className="w-full rounded border-2 border-black px-2 py-1 text-xs text-black focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-black">
                        Practica (sapt.)
                      </label>
                      <input
                        value={cls.specialWeeks?.practice?.join(', ') ?? ''}
                        onChange={(e) => handlePracticeChange(cls.id, e.target.value)}
                        placeholder="ex: 20, 21, 22"
                        className="w-full rounded border-2 border-black px-2 py-1 text-xs text-black focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}

              <div className="rounded-lg border-2 border-dashed border-black p-4">
                <h4 className="mb-3 text-xs font-bold text-gray-700">Adauga clasa noua</h4>
                <div className="flex items-end gap-3">
                  <div>
                    <label className="mb-1 block text-[10px] font-bold text-black">
                      Nume
                    </label>
                    <input
                      value={newClassName}
                      onChange={(e) => setNewClassName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAddClass()
                      }}
                      placeholder="ex: XA"
                      className="w-24 rounded border-2 border-black px-2 py-1.5 text-sm font-bold text-black focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-bold text-black">
                      Ore/saptamana
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={newClassHours}
                      onChange={(e) => setNewClassHours(parseInt(e.target.value) || 1)}
                      className="w-20 rounded border-2 border-black px-2 py-1.5 text-sm text-black focus:outline-none"
                    />
                  </div>
                  <button
                    onClick={handleAddClass}
                    disabled={!newClassName.trim()}
                    className="inline-flex items-center gap-1.5 rounded bg-blue-700 px-4 py-1.5 text-sm font-bold text-white transition hover:bg-blue-800 disabled:opacity-40"
                  >
                    <Plus size={14} />
                    Adauga
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t-4 border-black px-6 py-4">
          <button
            onClick={onClose}
            className="rounded border-2 border-black px-4 py-2 text-sm font-bold text-black hover:bg-gray-100"
          >
            Anuleaza
          </button>
          <button
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded bg-blue-700 px-5 py-2 text-sm font-bold text-white transition hover:bg-blue-800"
          >
            <Check size={16} />
            Salveaza
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={classPendingRemoval !== null}
        title="Stergeti aceasta clasa?"
        message={
          classPendingRemoval
            ? `Clasa "${classPendingRemoval.name}" si intreaga ei planificare vor fi sterse definitiv. Actiunea nu poate fi anulata.`
            : ''
        }
        confirmLabel="Sterge clasa"
        onConfirm={() => {
          if (classPendingRemoval) removeClass(classPendingRemoval.id)
          setClassPendingRemoval(null)
        }}
        onCancel={() => setClassPendingRemoval(null)}
      />
    </div>
  )
}
