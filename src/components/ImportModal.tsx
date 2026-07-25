import { useState, useRef, useCallback } from 'react'
import { Upload, Trash2, X, Check, AlertCircle, Code, Sparkles, ClipboardCopy, ClipboardCheck } from 'lucide-react'
import type { Token, ActivityType } from '../types'
import { usePlannerStore, useActiveSession } from '../store/usePlannerStore'
import { parseFile } from '../utils/importParser'
import { TYPE_LABELS, EDITABLE_TYPE_OPTIONS as TYPE_OPTIONS } from '../constants/activityTypes'
import ConfirmDialog from './ConfirmDialog'

type Tab = 'file' | 'paste'

// Kept in sync with what src/utils/importParser.ts actually accepts (field
// aliases, type synonyms, duration parsing) — this is a tested contract, not
// an aspiration, so any AI chatbot that follows it will always produce a file
// this app can import without the teacher needing to understand the format
// themselves.
const AI_IMPORT_PROMPT = `Genereaza planificarea calendaristica pentru [DISCIPLINA] / clasa [CLASA] ca o lista JSON (array), fara alt text sau explicatii, fara \`\`\`json in jur - doar array-ul JSON, gata de copiat.

Numarul total de sloturi disponibile in acest an scolar este [NUMAR_TOTAL_SLOTURI], din care maximum [NUMAR_LECTII_PREDARE] pot fi lectii noi de tip "predare" - restul de [NUMAR_TOTAL_SLOTURI] minus [NUMAR_LECTII_PREDARE] sloturi sunt rezervate pentru recapitulari si evaluari. Nu genera mai multe lectii de tip "predare" decat acest maxim: daca programa scolara are mai mult continut decat incap in acest numar de lectii, grupeaza/condenseaza subiectele inrudite in aceeasi lectie in loc sa le imparti in lectii separate - nu omite continut din programa.

Fiecare element din array e un obiect cu aceste campuri:
- "title" (text, obligatoriu): titlul lectiei/activitatii
- "duration" (numar): cate ore dureaza (implicit 1 dacă lipseste)
- "type" (text): una dintre valorile "predare", "consolidare", "evaluare" sau "recapitulare"
- "competencies" (optional): lista de competente vizate, ca text separat prin virgula sau punct si virgula
- "unit" (optional): unitatea de invatare / capitolul din care face parte lectia
- "observations" (optional): orice observatie suplimentara

Exemplu:
[
  { "title": "Ecuatii de gradul I", "duration": 2, "type": "predare", "unit": "Ecuatii si inecuatii", "competencies": "Rezolvare ecuatii, Interpretare grafica" },
  { "title": "Exercitii recapitulative", "duration": 1, "type": "consolidare", "unit": "Ecuatii si inecuatii" },
  { "title": "Test de evaluare - Unitatea 1", "duration": 1, "type": "evaluare", "unit": "Ecuatii si inecuatii" }
]

Include intreaga programa scolara, in ordinea in care ar trebui predata, respectand strict numarul maxim de lectii "predare" indicat mai sus, si completeaza restul sloturilor pana la numarul total cu recapitulari/evaluari plasate logic (de exemplu la finalul unitatilor de invatare sau al semestrelor). Pastreaza acest format exact.`

interface ImportModalProps {
  open: boolean
  onClose: () => void
}

export default function ImportModal({ open, onClose }: ImportModalProps) {
  const addToken = usePlannerStore((s) => s.addToken)
  const clearTimeline = usePlannerStore((s) => s.clearTimeline)
  const distributeCurriculum = usePlannerStore((s) => s.distributeCurriculum)
  const setMasterTokens = usePlannerStore((s) => s.setMasterTokens)
  const session = useActiveSession()
  const masterTokens = session?.masterTokens ?? []
  const classes = session?.classes ?? []

  const [tokens, setTokens] = useState<Token[]>([])
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [activeTab, setActiveTab] = useState<Tab>('file')
  const [jsonText, setJsonText] = useState('')
  const [showAiPrompt, setShowAiPrompt] = useState(false)
  const [promptCopied, setPromptCopied] = useState(false)
  const [overwrite, setOverwrite] = useState(true)
  const [distribute, setDistribute] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const reset = useCallback(() => {
    setTokens([])
    setError(null)
    setJsonText('')
  }, [])

  const copyAiPrompt = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(AI_IMPORT_PROMPT)
      setPromptCopied(true)
      setTimeout(() => setPromptCopied(false), 2000)
    } catch {
      setError('Nu s-a putut copia textul. Selectati-l manual si copiati-l.')
    }
  }, [])

  const handleClose = useCallback(() => {
    reset()
    onClose()
  }, [onClose, reset])

  const handleFile = useCallback(async (file: File) => {
    setError(null)
    try {
      const parsed = await parseFile(file)
      if (parsed.length === 0) {
        setError('Fisierul nu contine jetoane valide.')
        return
      }
      setTokens(parsed)
    } catch {
      setError('Eroare la parsarea fisierului. Verificati formatul.')
    }
  }, [])

  const onInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (file) void handleFile(file)
      e.target.value = ''
    },
    [handleFile],
  )

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragging(false)
      const file = e.dataTransfer.files[0]
      if (file) void handleFile(file)
    },
    [handleFile],
  )

  const parseJsonText = useCallback(() => {
    setError(null)
    const trimmed = jsonText.trim()
    if (!trimmed) {
      setError('Introduceti codul JSON in campul de text.')
      return
    }

    try {
      const parsed = JSON.parse(trimmed)
      const items: unknown[] = Array.isArray(parsed) ? parsed : [parsed]

      const mapped: Token[] = items
        .filter((item): item is Record<string, unknown> =>
          typeof item === 'object' && item !== null,
        )
        .map((obj) => {
          const title = String(
            obj.title ?? obj.nume ?? obj.name ?? obj.lesson ?? 'Fara titlu',
          )
          const duration = String(obj.duration ?? obj.ore ?? obj.hours ?? '1')
          const n = parseFloat(duration.replace(',', '.'))
          const dur = Number.isFinite(n) && n > 0 ? Math.round(n) : 1
          const rawType = String(obj.type ?? obj.tip ?? obj.activitate ?? '').toLowerCase()

          const validTypes: ActivityType[] = [
            'predare',
            'consolidare',
            'evaluare',
            'recapitulare',
          ]
          const synonyms: Record<string, ActivityType> = {
            predare: 'predare',
            teaching: 'predare',
            lectie: 'predare',
            consolidare: 'consolidare',
            consolidation: 'consolidare',
            tema: 'consolidare',
            exercitii: 'consolidare',
            evaluare: 'evaluare',
            evaluation: 'evaluare',
            test: 'evaluare',
            quiz: 'evaluare',
            recapitulare: 'recapitulare',
            review: 'recapitulare',
            repasare: 'recapitulare',
          }
          const type =
            validTypes.find((t) => t === rawType) ?? synonyms[rawType] ?? 'predare'

          const compRaw = obj.competencies
          const competencies = Array.isArray(compRaw)
            ? compRaw.map(String).filter(Boolean)
            : typeof compRaw === 'string' && compRaw.trim()
              ? compRaw
                  .split(/[;|,]/)
                  .map((s: string) => s.trim())
                  .filter(Boolean)
              : undefined

          const domain = String(obj.domain ?? obj.domeniu ?? '') || undefined
          const unit = String(
            obj.unit ?? obj.unitate ?? obj.unitateInvatare ?? '',
          ) || undefined

          return {
            id: `paste-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            title,
            duration: dur,
            type,
            competencies,
            unit: domain || unit,
          }
        })

      if (mapped.length === 0) {
        setError(
          'Niciun continut valid. Asigurati-va ca JSON-ul contine un obiect sau un array de obiecte.',
        )
        return
      }

      setTokens(mapped)
    } catch {
      setError('JSON invalid. Verificati sintaxa si incercati din nou.')
    }
  }, [jsonText])

  const updateToken = useCallback((id: string, field: keyof Token, value: string | number) => {
    setTokens((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t
        if (field === 'competencies') {
          const competencies = String(value)
            .split(/[;|,]/)
            .map((s) => s.trim())
            .filter(Boolean)
          return {
            ...t,
            competencies: competencies.length > 0 ? competencies : undefined,
          }
        }
        return { ...t, [field]: value }
      }),
    )
  }, [])

  const deleteToken = useCallback((id: string) => {
    setTokens((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const performImport = useCallback(() => {
    if (distribute) {
      const allTokens = overwrite ? tokens : [...masterTokens, ...tokens]
      distributeCurriculum(allTokens)
    } else {
      if (overwrite) {
        clearTimeline()
        setMasterTokens(tokens)
      } else {
        setMasterTokens([...masterTokens, ...tokens])
      }
      for (const t of tokens) addToken(t)
    }
    setConfirmOpen(false)
    handleClose()
  }, [
    tokens,
    overwrite,
    distribute,
    masterTokens,
    addToken,
    clearTimeline,
    distributeCurriculum,
    setMasterTokens,
    handleClose,
  ])

  // Distributing always rebuilds every class's timeline from scratch, and
  // overwriting replaces the active class's current timeline — both discard
  // existing work, so confirm first. Plain "append" imports are additive and
  // don't need a confirmation.
  const requestImport = useCallback(() => {
    if (distribute || overwrite) {
      setConfirmOpen(true)
    } else {
      performImport()
    }
  }, [distribute, overwrite, performImport])

  if (!open) return null

  const hasTokens = tokens.length > 0

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onKeyDown={(e) => { if (e.key === 'Escape') handleClose() }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b-2 border-gray-900 px-6 py-4">
          <h2 className="text-lg font-bold text-black">Importa Jetoane</h2>
          <button
            onClick={handleClose}
            aria-label="Inchide"
            title="Inchide"
            className="rounded-lg p-1 text-gray-700 hover:bg-gray-100"
          >
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {!hasTokens && (
            <div className="mb-6 rounded-xl border-2 border-indigo-700 bg-indigo-50 p-4">
              <button
                onClick={() => setShowAiPrompt((v) => !v)}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <span className="flex items-center gap-2 text-sm font-bold text-indigo-900">
                  <Sparkles size={16} />
                  Nu stiti ce format accepta aplicatia? Folositi un prompt gata facut pentru AI
                </span>
                <span className="text-xs font-bold text-indigo-700">
                  {showAiPrompt ? 'Ascunde' : 'Arata'}
                </span>
              </button>

              {showAiPrompt && (
                <div className="mt-3 space-y-2">
                  <p className="text-xs text-indigo-900">
                    Copiati textul de mai jos si completati intre paranteze patrate: disciplina,
                    clasa, numarul total de sloturi disponibile (vedeti indicatorul de sub "Axa
                    Timpului") si numarul maxim de lectii noi dorit - restul sloturilor raman
                    pentru recapitulari/evaluari. Lipiti apoi textul intr-un chatbot AI (ChatGPT,
                    Claude etc.); raspunsul primit poate fi lipit direct in tab-ul "Lipeste JSON"
                    de mai jos.
                  </p>
                  <textarea
                    readOnly
                    value={AI_IMPORT_PROMPT}
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-40 w-full resize-none rounded-lg border-2 border-indigo-300 bg-white p-3 font-mono text-xs text-black focus:outline-none"
                  />
                  <button
                    onClick={copyAiPrompt}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-indigo-800"
                  >
                    {promptCopied ? <ClipboardCheck size={16} /> : <ClipboardCopy size={16} />}
                    {promptCopied ? 'Copiat!' : 'Copiaza promptul'}
                  </button>
                </div>
              )}
            </div>
          )}

          {!hasTokens && (
            <div className="mb-6">
              <div className="mb-4 flex rounded-lg bg-gray-100 p-1">
                <button
                  onClick={() => {
                    setActiveTab('file')
                    setError(null)
                  }}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-bold transition ${
                    activeTab === 'file'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-gray-700 hover:text-black'
                  }`}
                >
                  <Upload size={16} />
                  Incarca fisier
                </button>
                <button
                  onClick={() => {
                    setActiveTab('paste')
                    setError(null)
                  }}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-bold transition ${
                    activeTab === 'paste'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-gray-700 hover:text-black'
                  }`}
                >
                  <Code size={16} />
                  Lipeste JSON
                </button>
              </div>

              {activeTab === 'file' ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDragging(true)
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  onClick={() => inputRef.current?.click()}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click() } }}
                  role="button"
                  tabIndex={0}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-12 transition ${
                    dragging
                      ? 'border-indigo-700 bg-indigo-50'
                      : 'border-gray-900 hover:border-indigo-700 hover:bg-gray-50'
                  }`}
                >
                  <Upload
                    size={40}
                    className={dragging ? 'text-indigo-700' : 'text-gray-700'}
                  />
                  <p className="text-sm font-bold text-black">
                    Trageti un fisier aici sau faceti click pentru a selecta
                  </p>
                  <p className="text-xs font-bold text-gray-700">
                    Accepta fisiere .csv sau .json
                  </p>
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".csv,.json"
                    onChange={onInputChange}
                    className="hidden"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <textarea
                    value={jsonText}
                    onChange={(e) => setJsonText(e.target.value)}
                    placeholder={
                      'Lipeste codul JSON aici...\n\nExemplu:\n[\n  { "title": "Ecuatii", "duration": 2, "type": "predare" },\n  { "title": "Test", "duration": 1, "type": "evaluare" }\n]'
                    }
                    className="h-56 w-full rounded-xl border-2 border-gray-900 bg-white p-4 font-mono text-sm text-black focus:outline-none"
                  />
                  <button
                    onClick={parseJsonText}
                    disabled={!jsonText.trim()}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Code size={16} />
                    Parseaza Textul
                  </button>
                </div>
              )}
            </div>
          )}

          {hasTokens && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-700">
                  <span className="font-bold text-black">{tokens.length}</span>{' '}
                  jetoane gasite. Puteti edita sau sterge randurile inainte de import.
                </p>
                <button
                  onClick={reset}
                  className="text-sm font-bold text-indigo-700 hover:underline"
                >
                  Incearca din nou
                </button>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 rounded-lg bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-700">
                  <input
                    type="checkbox"
                    checked={overwrite}
                    onChange={(e) => setOverwrite(e.target.checked)}
                    className="h-4 w-4 rounded border-amber-300 text-indigo-700 focus:ring-indigo-500"
                  />
                  Inlocuieste complet jetoanele existente (Suprascriere)
                </label>
                <label className="flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-700">
                  <input
                    type="checkbox"
                    checked={distribute}
                    onChange={(e) => setDistribute(e.target.checked)}
                    className="h-4 w-4 rounded border-emerald-300 text-indigo-700 focus:ring-indigo-500"
                  />
                  Distribuie automat la toate clasele
                </label>
              </div>

              <div className="overflow-x-auto rounded-lg border-2 border-gray-900">
                <table className="w-full text-left text-sm">
                  <thead className="border-b-2 border-gray-900 bg-gray-100 text-xs font-bold uppercase text-black">
                    <tr>
                      <th className="px-4 py-3">Nr.</th>
                      <th className="px-4 py-3">Titlu</th>
                      <th className="w-20 px-4 py-3">Durata (ore)</th>
                      <th className="w-40 px-4 py-3">Tip</th>
                      <th className="px-4 py-3">Competente</th>
                      <th className="w-16 px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-900">
                    {tokens.map((token, i) => (
                      <tr key={token.id} className="hover:bg-gray-50">
                        <td className="px-4 py-2 text-gray-700">{i + 1}</td>
                        <td className="px-4 py-2">
                          <input
                            value={token.title}
                            onChange={(e) =>
                              updateToken(token.id, 'title', e.target.value)
                            }
                            className="w-full rounded border border-transparent bg-transparent px-2 py-1 text-sm text-black focus:border-indigo-700 focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="number"
                            min={1}
                            value={token.duration}
                            onChange={(e) =>
                              updateToken(
                                token.id,
                                'duration',
                                parseInt(e.target.value) || 1,
                              )
                            }
                            className="w-16 rounded border border-transparent bg-transparent px-2 py-1 text-sm text-black focus:border-indigo-700 focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <select
                            value={token.type}
                            onChange={(e) =>
                              updateToken(token.id, 'type', e.target.value)
                            }
                            className="w-full rounded border border-transparent bg-transparent px-2 py-1 text-sm text-black focus:border-indigo-700 focus:bg-white focus:outline-none"
                          >
                            {TYPE_OPTIONS.map((t) => (
                              <option key={t} value={t}>
                                {TYPE_LABELS[t]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-2">
                          <input
                            value={token.competencies?.join(', ') ?? ''}
                            onChange={(e) =>
                              updateToken(token.id, 'competencies', e.target.value)
                            }
                            placeholder="ex: Algebra, Logica"
                            className="w-full rounded border border-transparent bg-transparent px-2 py-1 text-sm text-black placeholder:text-gray-400 focus:border-indigo-700 focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-2">
                          <button
                            onClick={() => deleteToken(token.id)}
                            aria-label={`Sterge randul ${i + 1}`}
                            title="Sterge randul"
                            className="rounded p-1 text-gray-700 hover:bg-red-100 hover:text-red-700"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border-2 border-red-900 bg-red-50 p-3 text-sm font-bold text-red-700">
              <AlertCircle size={16} />
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t-2 border-gray-900 px-6 py-4">
          <button
            onClick={handleClose}
            className="rounded-lg border-2 border-gray-900 px-4 py-2 text-sm font-bold text-black hover:bg-gray-100"
          >
            Anuleaza
          </button>
          <button
            disabled={!hasTokens}
            onClick={requestImport}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2 text-sm font-bold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Check size={16} />
            {distribute ? 'Importa si distribuie' : 'Importa in aplicatie'}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirmati importul?"
        message={
          distribute
            ? `Aceasta va inlocui planificarile existente ale tuturor celor ${classes.length} clase cu cele ${tokens.length} jetoane importate, redistribuite dupa orele/saptamana ale fiecareia. Orice ajustare facuta manual pe clase individuale se va pierde. Actiunea nu poate fi anulata.`
            : `Aceasta va sterge planificarea curenta a clasei active si o va inlocui cu cele ${tokens.length} jetoane importate. Actiunea nu poate fi anulata.`
        }
        confirmLabel="Importa"
        onConfirm={performImport}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  )
}
