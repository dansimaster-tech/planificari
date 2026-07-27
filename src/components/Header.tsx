import { useState, useRef } from 'react'
import { FileText, Calendar, Upload, Settings, GitBranch, Save, FolderOpen, ChevronDown, Plus, Copy, Pencil, Trash2, Archive, RotateCcw } from 'lucide-react'
import { usePlannerStore, useActiveSession } from '../store/usePlannerStore'
import { generateSyntheticPDF } from '../utils/exportPdf'
import { generateICal } from '../utils/exportIcal'
import { exportProject, importProject } from '../utils/backupState'
import ImportModal from './ImportModal'
import SettingsModal from './SettingsModal'
import PdfPreviewModal from './PdfPreviewModal'
import ConfirmDialog from './ConfirmDialog'

export default function Header() {
  const session = useActiveSession()
  const sessions = usePlannerStore((s) => s.sessions)
  const activeSessionId = usePlannerStore((s) => s.activeSessionId)
  const setActiveSessionId = usePlannerStore((s) => s.setActiveSessionId)
  const createSession = usePlannerStore((s) => s.createSession)
  const renameSession = usePlannerStore((s) => s.renameSession)
  const duplicateSession = usePlannerStore((s) => s.duplicateSession)
  const deleteSession = usePlannerStore((s) => s.deleteSession)
  const archiveSession = usePlannerStore((s) => s.archiveSession)
  const unarchiveSession = usePlannerStore((s) => s.unarchiveSession)
  const sessionMenuRef = useRef<HTMLDivElement>(null)
  const schoolConfig = usePlannerStore((s) => s.schoolConfig)
  const setActiveClassId = usePlannerStore((s) => s.setActiveClassId)
  const distributeCurriculum = usePlannerStore((s) => s.distributeCurriculum)

  const classes = session?.classes ?? []
  const classPlanners = session?.classPlanners ?? {}
  const masterTokens = session?.masterTokens ?? []
  const activeClassId = session?.activeClassId ?? null

  const [importOpen, setImportOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [confirmDistributeOpen, setConfirmDistributeOpen] = useState(false)
  const [pendingBackupFile, setPendingBackupFile] = useState<File | null>(null)
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false)
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null)
  const [renameName, setRenameName] = useState('')
  const [renameDiscipline, setRenameDiscipline] = useState('')
  const [sessionPendingDeletion, setSessionPendingDeletion] = useState<{ id: string; name: string } | null>(null)

  const activeClass = classes.find((c) => c.id === activeClassId)
  const activeTimeline = activeClassId
    ? classPlanners[activeClassId]?.timeline ?? []
    : []

  const hasAnyTokens = classes.some((c) =>
    (classPlanners[c.id]?.timeline ?? []).length > 0,
  )

  const handlePDF = async () => {
    setPreviewOpen(true)
    try {
      const url = await generateSyntheticPDF(classes, classPlanners, schoolConfig, session?.discipline ?? '', activeClassId)
      if (url) setPdfUrl(url)
    } catch {
      setPreviewOpen(false)
    }
  }

  const handleICal = () => {
    if (!activeClass) return
    generateICal(activeClass, activeTimeline, schoolConfig)
  }

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPendingBackupFile(file)
  }

  const confirmBackupRestore = async () => {
    const file = pendingBackupFile
    setPendingBackupFile(null)
    if (!file) return
    try {
      await importProject(file)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Eroare la incarcarea proiectului.')
    }
  }

  const handleCreateSession = () => {
    createSession('Sesiune noua', '')
    setSessionMenuOpen(false)
  }

  const startRename = (id: string, name: string, discipline: string) => {
    setRenamingSessionId(id)
    setRenameName(name)
    setRenameDiscipline(discipline)
  }

  const saveRename = () => {
    if (renamingSessionId && renameName.trim()) {
      renameSession(renamingSessionId, { name: renameName.trim(), discipline: renameDiscipline.trim() })
    }
    setRenamingSessionId(null)
  }

  return (
    <>
      <header className="flex flex-col md:flex-row md:items-center justify-between border-b-2 border-gray-900 bg-white px-4 md:px-6 py-3 gap-4 md:gap-0">
        <div className="flex flex-wrap items-center gap-2 md:gap-4">
          <h1 className="text-lg font-bold text-black">
            <span className="text-indigo-700">EduPlanner</span>
          </h1>

          <div className="h-5 w-px bg-gray-900" />

          {/* Session switcher: pick which discipline/grade-level is being planned */}
          <div className="relative">
            <button
              onClick={() => setSessionMenuOpen((v) => !v)}
              onFocus={() => setSessionMenuOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border-2 border-gray-900 bg-white px-3 py-1.5 text-sm font-bold text-black hover:bg-gray-50"
            >
              {session ? (session.discipline ? `${session.name} — ${session.discipline}` : session.name) : 'Sesiune'}
              {session?.archived && <Archive className="ml-1 text-amber-600" size={12} aria-label="Arhivat" />}
              <ChevronDown size={14} />
            </button>

            {sessionMenuOpen && (
              <div
                ref={sessionMenuRef}
                className="absolute left-0 top-full z-40 mt-1 w-80 rounded-lg border-2 border-gray-900 bg-white p-2 shadow-lg"
                onBlur={() => setSessionMenuOpen(false)}
              >
                <p className="mb-1 px-2 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  Sesiuni (disciplina / nivel de clasa)
                </p>
                <div className="max-h-72 space-y-1 overflow-y-auto">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className={`flex items-center gap-1 rounded px-2 py-1.5 text-sm ${
                        s.id === activeSessionId ? 'bg-indigo-50' : 'hover:bg-gray-50'
                      }`}
                    >
                      {renamingSessionId === s.id ? (
                        <div className="flex flex-1 flex-col gap-1">
                          <input
                            autoFocus
                            value={renameName}
                            onChange={(e) => setRenameName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveRename()
                              if (e.key === 'Escape') setRenamingSessionId(null)
                            }}
                            placeholder="Nume sesiune"
                            className="w-full rounded border-2 border-gray-900 px-2 py-1 text-xs text-black focus:outline-none"
                          />
                          <input
                            value={renameDiscipline}
                            onChange={(e) => setRenameDiscipline(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveRename()
                              if (e.key === 'Escape') setRenamingSessionId(null)
                            }}
                            placeholder="Disciplina (ex: Logica)"
                            className="w-full rounded border-2 border-gray-900 px-2 py-1 text-xs text-black focus:outline-none"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => setRenamingSessionId(null)}
                              className="text-[11px] font-bold text-gray-600 hover:underline"
                            >
                              Anuleaza
                            </button>
                            <button
                              onClick={saveRename}
                              className="text-[11px] font-bold text-indigo-700 hover:underline"
                            >
                              Salveaza
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            onClick={() => { setActiveSessionId(s.id); setSessionMenuOpen(false) }}
                            className="flex-1 truncate text-left font-bold text-black"
                            title={s.discipline ? `${s.name} — ${s.discipline}` : s.name}
                          >
                            {s.name}
                            {s.discipline && <span className="font-normal text-gray-600"> — {s.discipline}</span>}
                          </button>
                          <button
                            onClick={() => startRename(s.id, s.name, s.discipline)}
                            aria-label={`Redenumeste sesiunea ${s.name}`}
                            title="Redenumeste"
                            className="rounded p-1 text-gray-600 hover:bg-gray-200"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            onClick={() => duplicateSession(s.id)}
                            aria-label={`Duplica sesiunea ${s.name}`}
                            title="Duplica"
                            className="rounded p-1 text-gray-600 hover:bg-gray-200"
                          >
                            <Copy size={13} />
                          </button>
                          {!s.archived ? (
                            <button
                              onClick={() => archiveSession(s.id)}
                              aria-label={`Arhiveaza sesiunea ${s.name}`}
                              title="Arhiveaza"
                              className="rounded p-1 text-gray-600 hover:bg-blue-100 hover:text-blue-700"
                            >
                              <Archive size={13} />
                            </button>
                          ) : (
                            <button
                              onClick={() => unarchiveSession(s.id)}
                              aria-label={`Restaureaza sesiunea ${s.name}`}
                              title="Restaureaza"
                              className="rounded p-1 text-gray-600 hover:bg-green-100 hover:text-green-700"
                            >
                              <RotateCcw size={13} />
                            </button>
                          )}
                          <button
                            onClick={() => setSessionPendingDeletion({ id: s.id, name: s.name })}
                            disabled={sessions.length <= 1}
                            aria-label={`Sterge sesiunea ${s.name}`}
                            title={sessions.length <= 1 ? 'Nu se poate sterge singura sesiune' : 'Sterge'}
                            className="rounded p-1 text-gray-600 hover:bg-red-100 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <Trash2 size={13} />
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
                <div className="mt-2 border-t-2 border-gray-200 pt-2">
                  <button
                    onClick={handleCreateSession}
                    className="flex w-full items-center justify-center gap-2 rounded bg-black px-3 py-1.5 text-xs font-bold text-white hover:bg-gray-800"
                  >
                    <Plus size={14} />
                    Sesiune noua (alta disciplina/clasa)
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="h-5 w-px bg-gray-900" />

          <select
            value={activeClassId ?? ''}
            onChange={(e) => setActiveClassId(e.target.value)}
            className="rounded-lg border-2 border-gray-900 bg-white px-3 py-1.5 text-sm font-bold text-black focus:outline-none"
          >
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 md:gap-3 overflow-x-auto w-full md:w-auto pb-2 md:pb-0 custom-scrollbar">
          <button
            onClick={() => setConfirmDistributeOpen(true)}
            disabled={masterTokens.length === 0}
            title="Distribuie jetoanele la toate clasele"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white shrink-0 transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <GitBranch size={16} />
            Distribuie
          </button>

          <div className="h-5 w-px bg-gray-900 shrink-0" />

          <button
            onClick={exportProject}
            title="Salveaza proiectul pe disc"
            className="inline-flex items-center gap-2 rounded-lg border-2 border-gray-900 bg-white px-4 py-2 text-sm font-bold text-black shrink-0 transition hover:bg-gray-100"
          >
            <Save size={16} />
            Salveaza
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            title="Incarca un proiect salvat"
            className="inline-flex items-center gap-2 rounded-lg border-2 border-gray-900 bg-white px-4 py-2 text-sm font-bold text-black shrink-0 transition hover:bg-gray-100"
          >
            <FolderOpen size={16} />
            Incarca
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleFileSelected}
            className="hidden"
          />

          <div className="h-5 w-px bg-gray-900 shrink-0" />

          <button
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border-2 border-gray-900 bg-white px-4 py-2 text-sm font-bold text-black shrink-0 transition hover:bg-gray-100"
          >
            <Upload size={16} />
            Importa
          </button>
          <button
            onClick={handlePDF}
            disabled={!hasAnyTokens}
            title="Exporta planificarea sintetica pentru toate clasele"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white shrink-0 transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FileText size={16} />
            PDF
          </button>
          <button
            onClick={handleICal}
            disabled={!activeClass}
            title="Exporta calendarul pentru clasa activa"
            className="inline-flex items-center gap-2 rounded-lg border-2 border-gray-900 bg-white px-4 py-2 text-sm font-bold text-black shrink-0 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Calendar size={16} />
            iCal
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            aria-label="Setari"
            title="Setari"
            className="inline-flex items-center gap-2 rounded-lg border-2 border-gray-900 bg-white px-3 py-2 text-sm font-bold text-black shrink-0 transition hover:bg-gray-100"
          >
            <Settings size={16} />
          </button>
        </div>
      </header>

      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <PdfPreviewModal open={previewOpen} onClose={() => { setPreviewOpen(false); setPdfUrl(null) }} pdfUrl={pdfUrl} />

      <ConfirmDialog
        open={confirmDistributeOpen}
        title="Distribuiti curriculumul la toate clasele?"
        message={`Aceasta va inlocui planificarile existente ale tuturor celor ${classes.length} clase cu jetoanele din curriculumul master, redistribuite dupa orele/saptamana ale fiecareia. Orice ajustare facuta manual pe clase individuale se va pierde. Actiunea nu poate fi anulata.`}
        confirmLabel="Distribuie"
        onConfirm={() => { distributeCurriculum(masterTokens); setConfirmDistributeOpen(false) }}
        onCancel={() => setConfirmDistributeOpen(false)}
      />

      <ConfirmDialog
        open={pendingBackupFile !== null}
        title="Incarcati acest backup?"
        message="Continutul fisierului va inlocui complet toate datele curente din aplicatie (toate sesiunile, clasele, planificarile, setarile scolii). Actiunea nu poate fi anulata."
        confirmLabel="Incarca si inlocuieste"
        onConfirm={confirmBackupRestore}
        onCancel={() => setPendingBackupFile(null)}
      />

      <ConfirmDialog
        open={sessionPendingDeletion !== null}
        title="Stergeti aceasta sesiune?"
        message={
          sessionPendingDeletion
            ? `Sesiunea "${sessionPendingDeletion.name}" si toate clasele/planificarile ei vor fi sterse definitiv. Actiunea nu poate fi anulata.`
            : ''
        }
        confirmLabel="Sterge sesiunea"
        onConfirm={() => {
          if (sessionPendingDeletion) deleteSession(sessionPendingDeletion.id)
          setSessionPendingDeletion(null)
        }}
        onCancel={() => setSessionPendingDeletion(null)}
      />
    </>
  )
}
