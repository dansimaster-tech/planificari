import { usePlannerStore } from '../store/usePlannerStore'
import { validateProjectBackup } from './validateBackup'

function sanitizeFilename(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .toLowerCase()
}

export function exportProject(): void {
  const state = usePlannerStore.getState()
  const activeSession = state.sessions.find((s) => s.id === state.activeSessionId)
  const discipline = activeSession?.discipline?.trim()
  const slug = discipline ? sanitizeFilename(discipline) : 'planificare'
  const filename = `eduplanner_${slug}.json`

  const data = JSON.stringify(state, null, 2)
  const blob = new Blob([data], { type: 'application/json' })
  const url = URL.createObjectURL(blob)

  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export async function importProject(file: File): Promise<void> {
  const text = await file.text()

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('Fișierul nu conține JSON valid.')
  }

  const result = validateProjectBackup(parsed)
  if (!result.ok) {
    const shown = result.errors.slice(0, 8)
    const remaining = result.errors.length - shown.length
    const details = shown.map((e) => `• ${e}`).join('\n')
    const suffix = remaining > 0 ? `\n… și încă ${remaining} probleme.` : ''
    throw new Error(`Fișierul de backup nu este valid:\n${details}${suffix}`)
  }

  usePlannerStore.setState(result.data)
}
