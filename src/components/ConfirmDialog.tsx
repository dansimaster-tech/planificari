import { AlertTriangle } from 'lucide-react'

interface Props {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Generic confirmation modal for destructive, irreversible actions
 * (overwriting all classes' planning, deleting a class, restoring a
 * backup over the current work). Reused across Header, SettingsModal and
 * ImportModal instead of duplicating this markup.
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirma',
  cancelLabel = 'Anuleaza',
  onConfirm,
  onCancel,
}: Props) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4"
      onKeyDown={(e) => { if (e.key === 'Escape') onCancel() }}
    >
      <div
        className="w-full max-w-md rounded-lg border-4 border-black bg-white p-6 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]"
      >
        <div className="mb-3 flex items-center gap-3">
          <AlertTriangle className="shrink-0 text-red-700" size={24} />
          <h2 className="text-lg font-bold text-black">{title}</h2>
        </div>
        <p className="mb-6 whitespace-pre-line text-sm text-gray-700">{message}</p>
        <div className="flex justify-end gap-3">
          <button
            onClick={onCancel}
            className="rounded-lg border-2 border-gray-900 px-4 py-2 text-sm font-bold text-black hover:bg-gray-100"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
