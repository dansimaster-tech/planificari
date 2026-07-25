import { X, Download } from 'lucide-react'

interface Props {
  open: boolean
  onClose: () => void
  pdfUrl: string | null
}

export default function PdfPreviewModal({ open, onClose, pdfUrl }: Props) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
      <div className="flex h-[95vh] w-[95vw] flex-col overflow-hidden rounded-lg border-4 border-black bg-white shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
        <div className="flex items-center justify-between border-b-4 border-black bg-gray-100 px-6 py-3">
          <h2 className="text-lg font-bold uppercase tracking-wider text-black">Previzualizare Planificare</h2>
          <div className="flex items-center gap-4">
            {pdfUrl && (
              <a href={pdfUrl} download="planificare_sintetica.pdf" className="inline-flex items-center gap-2 rounded bg-indigo-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-800">
                <Download size={18} /> Descarcă PDF
              </a>
            )}
            <button onClick={onClose} aria-label="Inchide" title="Inchide" className="rounded bg-red-600 p-2.5 text-white transition hover:bg-red-700">
              <X size={20} />
            </button>
          </div>
        </div>
        <div className="flex-1 bg-gray-800 p-2">
          {pdfUrl ? (
            <iframe src={pdfUrl} className="h-full w-full rounded border-2 border-black bg-white" title="PDF Preview" />
          ) : (
            <div className="flex h-full items-center justify-center font-bold text-white">Se generează PDF-ul...</div>
          )}
        </div>
      </div>
    </div>
  )
}
