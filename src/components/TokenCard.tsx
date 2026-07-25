import { useState } from 'react'
import { Pencil, Trash2, X, Check, Copy, Scissors } from 'lucide-react'
import type { Token, ActivityType, Vacation } from '../types'
import { usePlannerStore } from '../store/usePlannerStore'
import { TYPE_LABELS as typeLabels, TYPE_BADGE_STYLES as typeBadgeStyles, TYPE_BORDER_STYLES as typeBorderStyles, EDITABLE_TYPE_OPTIONS as TYPE_OPTIONS, FULL_WEEK_TYPES } from '../constants/activityTypes'
import ConfirmDialog from './ConfirmDialog'

interface Props {
  token: Token
  index: number
  isDragging: boolean
  weekLabel?: string
  dateLabel?: string
}

export default function TokenCard({ token, index, isDragging, weekLabel, dateLabel }: Props) {
  const updateToken = usePlannerStore((s) => s.updateToken)
  const deleteToken = usePlannerStore((s) => s.deleteToken)
  const duplicateToken = usePlannerStore((s) => s.duplicateToken)
  const splitToken = usePlannerStore((s) => s.splitToken)
  const vacations = usePlannerStore((s) => s.schoolConfig.vacations)
  const updateVacation = usePlannerStore((s) => s.updateVacation)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(token)
  const [vacEditing, setVacEditing] = useState(false)
  const [vacDraft, setVacDraft] = useState<Vacation | null>(null)
  const [confirmDeleteVacation, setConfirmDeleteVacation] = useState(false)

  const linkedVacation: Vacation | undefined =
    token.type === 'separator' && token.vacationId
      ? vacations.find((v) => v.id === token.vacationId)
      : undefined

  /* ── Vacation-linked separator — editable, shows the real linked dates ── */
  if (token.type === 'separator' && linkedVacation) {
    if (vacEditing && vacDraft) {
      return (
        <div
          className={`rounded-lg border-2 border-black bg-white p-3 ${
            isDragging ? 'shadow-lg ring-2 ring-black' : ''
          }`}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-black">Editare vacanta</span>
            <div className="flex gap-1">
              <button
                onClick={() => {
                  updateVacation(linkedVacation.id, {
                    name: vacDraft.name,
                    startDate: vacDraft.startDate,
                    endDate: vacDraft.endDate,
                  })
                  if (vacDraft.name !== token.title) updateToken({ ...token, title: vacDraft.name })
                  setVacEditing(false)
                }}
                className="rounded bg-green-600 p-1 text-white hover:bg-green-700"
                title="Salveaza"
                aria-label="Salveaza"
              >
                <Check size={14} />
              </button>
              <button
                onClick={() => setVacEditing(false)}
                className="rounded border border-black bg-white p-1 text-black hover:bg-gray-100"
                title="Anuleaza"
                aria-label="Anuleaza"
              >
                <X size={14} />
              </button>
            </div>
          </div>
          <input
            value={vacDraft.name}
            onChange={(e) => setVacDraft({ ...vacDraft, name: e.target.value })}
            placeholder="Nume vacanta"
            className="mb-2 w-full rounded border-2 border-black px-2 py-1 text-sm text-black focus:outline-none"
          />
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="mb-1 block text-[10px] font-bold text-black">De la</label>
              <input
                type="date"
                value={vacDraft.startDate}
                onChange={(e) => setVacDraft({ ...vacDraft, startDate: e.target.value })}
                className="w-full rounded border-2 border-black px-2 py-1 text-sm text-black focus:outline-none"
              />
            </div>
            <div className="flex-1">
              <label className="mb-1 block text-[10px] font-bold text-black">Pana la</label>
              <input
                type="date"
                value={vacDraft.endDate}
                onChange={(e) => setVacDraft({ ...vacDraft, endDate: e.target.value })}
                className="w-full rounded border-2 border-black px-2 py-1 text-sm text-black focus:outline-none"
              />
            </div>
          </div>
        </div>
      )
    }

    const missingDates = !linkedVacation.startDate || !linkedVacation.endDate

    return (
      <div
        className={`flex items-center gap-3 rounded-lg border-2 border-black bg-white ${
          isDragging ? 'shadow-lg ring-2 ring-black' : ''
        }`}
      >
        <div className="flex h-12 w-20 shrink-0 flex-col items-center justify-center border-r-2 border-black bg-white">
          <span className="text-xs font-extrabold leading-tight text-black">VAC</span>
        </div>
        <div className="rounded bg-sky-700 px-2 py-0.5 text-xs font-bold text-white">Vacanta</div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-black">{linkedVacation.name}</p>
          {missingDates ? (
            <p className="text-xs font-semibold text-amber-700">Apasati creionul pentru a seta datele</p>
          ) : (
            <p className="text-xs font-semibold text-black/70">
              {linkedVacation.startDate} – {linkedVacation.endDate}
            </p>
          )}
        </div>
        <button
          onClick={() => { setVacDraft(linkedVacation); setVacEditing(true) }}
          className="rounded bg-blue-700 p-1 text-white hover:bg-blue-800"
          title="Editeaza"
          aria-label="Editeaza"
        >
          <Pencil size={14} />
        </button>
        <button
          onClick={() => setConfirmDeleteVacation(true)}
          className="mr-2 rounded bg-red-600 p-1 text-white hover:bg-red-700"
          title="Elimina reperul din aceasta axa (vacanta ramane in Setari)"
          aria-label="Elimina reperul din aceasta axa"
        >
          <X size={14} />
        </button>
      </div>
    )
  }

  if (confirmDeleteVacation && linkedVacation) {
    return (
      <ConfirmDialog
        open={true}
        title="Stergi acest reper de vacanta?"
        message={`Reperul "${linkedVacation.name}" va fi eliminat din aceasta axa de timp. Vacanta in sine ramane configurata in Setari si poate fi re-adaugata oricand.`}
        confirmLabel="Sterge reperul"
        onConfirm={() => { deleteToken(token.id); setConfirmDeleteVacation(false) }}
        onCancel={() => setConfirmDeleteVacation(false)}
      />
    )
  }

  /* ── Plain separator (no linked vacation) — full-width divider ── */
  if (token.type === 'separator') {
    return (
      <div
        className={`flex w-full items-center rounded bg-amber-800 py-3 pl-4 pr-2 text-sm font-bold uppercase tracking-widest text-white shadow-md ${
          isDragging ? 'ring-2 ring-amber-400 shadow-lg' : ''
        }`}
      >
        <span className="flex-1 text-center">📌 {token.title}</span>
        <button
          onClick={() => deleteToken(token.id)}
          className="ml-auto rounded bg-red-600 p-1 text-white hover:bg-red-700"
          title="Sterge separator personalizat"
          aria-label="Sterge separator personalizat"
        >
          <X size={14} />
        </button>
      </div>
    )
  }

  /* ── Special full-week tokens (verde, altfel, practica, schi) ── */
  if (FULL_WEEK_TYPES.includes(token.type)) {
    return (
      <div
        className={`flex items-center gap-3 rounded-lg border-2 border-black bg-white ${
          isDragging ? 'shadow-lg ring-2 ring-black' : ''
        }`}
      >
        <div className="flex h-12 w-20 shrink-0 flex-col items-center justify-center border-r-2 border-black bg-white">
          <span className="text-xs font-extrabold leading-tight text-black">{weekLabel ?? ''}</span>
          {dateLabel && <span className="text-[9px] font-semibold leading-tight text-black/70">{dateLabel}</span>}
        </div>
        <div className={`rounded px-2 py-0.5 text-xs ${typeBadgeStyles[token.type]}`}>
          {typeLabels[token.type]}
        </div>
        <span className="text-sm font-bold text-black">{token.title}</span>
        <button
          onClick={() => deleteToken(token.id)}
          className="ml-auto rounded bg-red-600 p-1 text-white hover:bg-red-700"
          title="Sterge"
          aria-label="Sterge"
        >
          <X size={14} />
        </button>
      </div>
    )
  }

  /* ── Editing mode ── */
  if (editing) {
    return (
      <div
        className={`rounded-lg border-2 border-black bg-white p-3 ${
          isDragging ? 'shadow-lg ring-2 ring-black' : ''
        }`}
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-bold text-black">Editare jetoan #{index + 1}</span>
          <div className="flex gap-1">
            <button
              onClick={() => { updateToken(draft); setEditing(false) }}
              className="rounded bg-green-600 p-1 text-white hover:bg-green-700"
              title="Salveaza"
              aria-label="Salveaza"
            >
              <Check size={14} />
            </button>
            <button
              onClick={() => { setDraft(token); setEditing(false) }}
              className="rounded border border-black bg-white p-1 text-black hover:bg-gray-100"
              title="Anuleaza"
              aria-label="Anuleaza"
            >
              <X size={14} />
            </button>
          </div>
        </div>
        <input
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          className="mb-2 w-full rounded border-2 border-black px-2 py-1 text-sm text-black focus:outline-none"
        />
        <div className="mb-2 flex gap-2">
          <input
            type="number"
            min={1}
            value={draft.duration}
            onChange={(e) => setDraft({ ...draft, duration: parseInt(e.target.value) || 1 })}
            className="w-20 rounded border-2 border-black px-2 py-1 text-sm text-black focus:outline-none"
          />
          <select
            value={draft.type}
            onChange={(e) => setDraft({ ...draft, type: e.target.value as ActivityType })}
            className="flex-1 rounded border-2 border-black px-2 py-1 text-sm text-black focus:outline-none"
          >
            {TYPE_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {typeLabels[t]}
              </option>
            ))}
          </select>
        </div>
        <input
          value={draft.unit ?? ''}
          onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
          placeholder="Unitatea de invatare"
          className="mb-2 w-full rounded border-2 border-black p-2 text-sm text-black focus:outline-none"
        />
        <input
          value={draft.observations ?? ''}
          onChange={(e) => setDraft({ ...draft, observations: e.target.value })}
          placeholder="Observatii"
          className="w-full rounded border-2 border-black p-2 text-sm text-black focus:outline-none"
        />
      </div>
    )
  }

  /* ── Standard lesson card ── */
  return (
    <div
      className={`flex items-center gap-0 rounded-lg border border-gray-900 bg-white ${
        typeBorderStyles[token.type]
      } border-l-4 ${isDragging ? 'shadow-lg ring-2 ring-black' : ''}`}
    >
      <div className="flex h-12 w-20 shrink-0 flex-col items-center justify-center border-r-2 border-gray-900 bg-gray-200">
        <span className="text-xs font-extrabold leading-tight text-black">{weekLabel ?? ''}</span>
        {dateLabel && <span className="text-[9px] font-semibold leading-tight text-gray-600">{dateLabel}</span>}
      </div>

      <div className={`ml-2 rounded px-2 py-0.5 text-xs ${typeBadgeStyles[token.type]}`}>
        {typeLabels[token.type]}
      </div>

      <div className="flex-1 min-w-0 px-2">
        <p className="text-sm font-bold text-black truncate">{token.title}</p>
        {token.unit && <p className="text-xs font-semibold text-gray-700 truncate">Unitate: {token.unit}</p>}
        {token.observations && <p className="text-xs text-gray-600 truncate">Obs: {token.observations}</p>}
      </div>

      <span className="mr-2 text-xs font-bold text-gray-600">{token.duration}h</span>

      {token.duration > 1 && (
        <button
          onClick={() => splitToken(token.id, index)}
          className="mr-1 rounded bg-amber-600 p-1 text-white hover:bg-amber-700"
          title="Imparte lectia in doua"
          aria-label="Imparte lectia in doua"
        >
          <Scissors size={14} />
        </button>
      )}
      <button
        onClick={() => duplicateToken(token.id, index)}
        className="mr-1 rounded bg-teal-600 p-1 text-white hover:bg-teal-700"
        title="Duplica jeton"
        aria-label="Duplica jeton"
      >
        <Copy size={14} />
      </button>
      <button
        onClick={() => { setDraft(token); setEditing(true) }}
        className="rounded bg-blue-700 p-1 text-white hover:bg-blue-800"
        title="Editeaza"
        aria-label="Editeaza"
      >
        <Pencil size={14} />
      </button>
      <button
        onClick={() => deleteToken(token.id)}
        className="mr-2 rounded bg-red-600 p-1 text-white hover:bg-red-700"
        title="Sterge"
        aria-label="Sterge"
      >
        <Trash2 size={14} />
      </button>
    </div>
  )
}
