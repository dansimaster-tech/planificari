import type { Token, ActivityType } from '../types'
import { makeImportId } from './idGenerators'

const VALID_TYPES: ActivityType[] = ['predare', 'consolidare', 'evaluare', 'recapitulare', 'remediere']

function normalizeType(raw: string): ActivityType {
  const lower = raw.trim().toLowerCase()
  const match = VALID_TYPES.find((t) => t === lower)
  if (match) return match

  const synonyms: Record<string, ActivityType> = {
    predare: 'predare',
    teaching: 'predare',
    lectie: 'predare',
    lectia: 'predare',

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

    remediere: 'remediere',
    remedial: 'remediere',
    recuperare: 'remediere',
  }
  return synonyms[lower] ?? 'predare'
}

function parseDuration(raw: string): number {
  const n = parseFloat(raw.replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 1
}

function splitCSVLine(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        current += ch
      }
    } else {
      if (ch === '"') {
        inQuotes = true
      } else if (ch === ',' || ch === ';') {
        cells.push(current.trim())
        current = ''
      } else {
        current += ch
      }
    }
  }
  cells.push(current.trim())
  return cells
}

function parseCSV(text: string): Token[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '')
  if (lines.length === 0) return []

  const header = splitCSVLine(lines[0]).map((h) => h.toLowerCase())

  const titleIdx = header.findIndex((h) =>
    /titlu|titlul|title|nume|name|lesson|subject/.test(h),
  )
  const durationIdx = header.findIndex((h) =>
    /durat|durată|duration|ore|hours|length/.test(h),
  )
  const typeIdx = header.findIndex((h) =>
    /tip|tipul|type|activitate|activity|category/.test(h),
  )
  const competenciesIdx = header.findIndex((h) =>
    /competent|competențe|skill|abili/.test(h),
  )
  const unitIdx = header.findIndex((h) =>
    /unitat|unitate|unit|domain|domeniu/.test(h),
  )
  const observationsIdx = header.findIndex((h) =>
    /obs[se]*rvat|observații|obs|note|remarks/.test(h),
  )

  const hasHeader = titleIdx !== -1 || durationIdx !== -1

  const dataLines = hasHeader ? lines.slice(1) : lines

  return dataLines.map((line) => {
    const cells = splitCSVLine(line)

    if (hasHeader) {
      return {
        id: makeImportId(),
        title: (titleIdx !== -1 ? cells[titleIdx] : '') ?? 'Fără titlu',
        duration: parseDuration((durationIdx !== -1 ? cells[durationIdx] : '1') ?? '1'),
        type: normalizeType((typeIdx !== -1 ? cells[typeIdx] : '') ?? ''),
        competencies: (() => {
          const raw = competenciesIdx !== -1 ? cells[competenciesIdx] : undefined
          if (!raw) return undefined
          const arr = raw.split(/[;|]/).map((s) => s.trim()).filter(Boolean)
          return arr.length > 0 ? arr : undefined
        })(),
        unit: (unitIdx !== -1 ? cells[unitIdx] : undefined) || undefined,
        observations: (observationsIdx !== -1 ? cells[observationsIdx] : undefined) || undefined,
      }
    }

    const [title, durationRaw, typeRaw, competenciesRaw, unitRaw, obsRaw] = cells
    return {
      id: makeImportId(),
      title: title ?? 'Fără titlu',
      duration: parseDuration(durationRaw ?? '1'),
      type: normalizeType(typeRaw ?? ''),
      competencies: (() => {
        if (!competenciesRaw) return undefined
        const arr = competenciesRaw.split(/[;|]/).map((s) => s.trim()).filter(Boolean)
        return arr.length > 0 ? arr : undefined
      })(),
      unit: unitRaw || undefined,
      observations: obsRaw || undefined,
    }
  })
}

function parseJSON(text: string): Token[] {
  const data: unknown = JSON.parse(text)
  const items: unknown[] = Array.isArray(data) ? data : [data]

  return items.map((raw) => {
    if (typeof raw !== 'object' || raw === null) {
      return {
        id: makeImportId(),
        title: 'Fără titlu',
        duration: 1,
        type: 'predare' as ActivityType,
      }
    }
    const obj = raw as Record<string, unknown>
    const title = String(obj.title ?? obj.nume ?? obj.name ?? obj.lesson ?? 'Fără titlu')
    const duration = String(obj.duration ?? obj.ore ?? obj.hours ?? '1')
    const type = String(obj.type ?? obj.tip ?? obj.activitate ?? '')
    const competencies = (() => {
      const raw = obj.competencies ?? obj.skills
      if (Array.isArray(raw)) return raw.map(String).filter(Boolean)
      if (typeof raw === 'string' && raw.trim()) {
        const arr = raw.split(/[;|,]/).map((s: string) => s.trim()).filter(Boolean)
        return arr.length > 0 ? arr : undefined
      }
      return undefined
    })()
    const domain = String(
      obj.domain ?? obj.domeniu ?? '',
    ) || undefined
    const unit = String(
      obj.unit ?? obj.unitate ?? obj.unitateInvatare ?? obj.unitate_de_invatare ?? '',
    ) || undefined
    const observations = String(
      obj.observations ?? obj.observatii ?? obj.obs ?? '',
    ) || undefined

    return {
      id: makeImportId(),
      title,
      duration: parseDuration(duration),
      type: normalizeType(type),
      competencies,
      unit: domain || unit,
      observations,
    }
  })
}

export async function parseFile(file: File): Promise<Token[]> {
  const text = await file.text()
  const ext = file.name.split('.').pop()?.toLowerCase()

  if (ext === 'json') {
    return parseJSON(text)
  }

  return parseCSV(text)
}
