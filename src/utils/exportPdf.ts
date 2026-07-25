import type { jsPDF } from 'jspdf'
import type { SchoolClass, SchoolConfig, ClassPlannerState, Token } from '../types'
import { calculateTimelineLabels } from './timelineUtils'
import type { TimelineLabels } from './timelineUtils'
import { FULL_WEEK_TYPES } from '../constants/activityTypes'

/** Lazily loaded heavy deps — keeps initial bundle small */
async function loadPdfDeps() {
  const [jsPDFMod, autoTableMod] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  return { jsPDF: jsPDFMod.default, autoTable: autoTableMod.default }
}

function sanitize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
}

const TYPE_CLEAN_LABELS: Record<string, string> = {
  predare: 'Predare',
  consolidare: 'Consolidare',
  evaluare: 'Evaluare',
  recapitulare: 'Recapitulare',
  remediere: 'Remediere',
}

// Same accent per special-week type as the toolbox cards in the app
// (emerald/amber/orange/sky), so the PDF's color-coding matches what the
// teacher already recognizes from the timeline editor. `fill` is a light
// tint used for the row background, `text` is the saturated version used
// for bold labels/legend text.
type Rgb = [number, number, number]

type SeparatorCell = {
  content: string
  colSpan: 8
  styles: { fillColor: Rgb; textColor: Rgb; fontStyle: 'bold'; halign: 'center' }
}

type FullWeekCell = {
  content: string
  styles: { fillColor?: Rgb; textColor?: Rgb; fontStyle: 'bold' }
}

type TableCell = SeparatorCell | FullWeekCell | string

type TableRow = TableCell[]

const SPECIAL_WEEK_COLORS: Partial<Record<string, { fill: Rgb; text: Rgb }>> = {
  verde: { fill: [209, 250, 229], text: [4, 120, 87] }, // emerald-100 / emerald-700
  altfel: { fill: [254, 243, 199], text: [180, 83, 9] }, // amber-100 / amber-700
  practica: { fill: [255, 237, 213], text: [194, 65, 12] }, // orange-100 / orange-700
  schi: { fill: [224, 242, 254], text: [3, 105, 161] }, // sky-100 / sky-700
}

interface TextSeg {
  text: string
  color?: Rgb
  bold?: boolean
}

/** Draws a single line made of differently-colored text runs, left to right. */
function drawColoredLine(doc: jsPDF, x: number, y: number, segments: TextSeg[]): void {
  let cx = x
  for (const seg of segments) {
    doc.setFont('helvetica', seg.bold ? 'bold' : 'normal')
    doc.setTextColor(...(seg.color ?? [0, 0, 0]))
    const text = sanitize(seg.text)
    doc.text(text, cx, y)
    cx += doc.getTextWidth(text)
  }
  doc.setTextColor(0, 0, 0)
  doc.setFont('helvetica', 'normal')
}

/** Interleaves ", " (in default black) between already-colored segments. */
function joinColoredSegments(chunks: TextSeg[]): TextSeg[] {
  const out: TextSeg[] = []
  chunks.forEach((c, i) => {
    if (i > 0) out.push({ text: ', ' })
    out.push(c)
  })
  return out
}

function extractOrigId(tokenId: string, classId: string): string {
  const prefix = classId + '-'
  return tokenId.startsWith(prefix) ? tokenId.substring(prefix.length) : tokenId
}

function findTokenInTimeline(origId: string, planner: ClassPlannerState): Token | undefined {
  return planner.timeline?.find((t) => t.id === origId || t.id.endsWith('-' + origId))
}

export async function generateSyntheticPDF(
  classes: SchoolClass[],
  classPlanners: Record<string, ClassPlannerState>,
  schoolConfig: SchoolConfig,
  discipline?: string,
  activeClassId?: string | null,
): Promise<string | null> {
  // The document's structure (lesson order, titles, separators) is always
  // taken from the class currently open in the timeline editor — the active
  // class is always set because a session always has an active class.
  const masterClass = classes.find((c) => c.id === activeClassId)
  if (!masterClass) return null

  const masterTimeline = classPlanners[masterClass.id]?.timeline ?? []

  const { jsPDF, autoTable } = await loadPdfDeps()
  const doc = new jsPDF({ orientation: 'landscape', format: 'a4', unit: 'mm' })
  doc.setFont('helvetica')

  const margin = 15

  /* ── Header ── */
  let y = margin

  doc.setFontSize(14)
  const schoolLine = [schoolConfig.schoolName, schoolConfig.city].filter(Boolean).join(', ')
  if (schoolLine) {
    doc.text(sanitize(schoolLine), margin, y)
    y += 7
  }

  doc.setFontSize(10)
  const details: string[] = []
  if (schoolConfig.teacherName) details.push(`Profesor: ${schoolConfig.teacherName}`)
  if (discipline) details.push(`Disciplina: ${discipline}`)
  if (schoolConfig.academicYear) details.push(`An scolar: ${schoolConfig.academicYear}`)
  details.push(`Clasele: ${classes.map((c) => c.name).join(', ')}`)
  if (classes.length > 1) details.push(`Structura conform clasei: ${masterClass.name}`)
  doc.text(sanitize(details.join('    |    ')), margin, y)
  y += 6

  doc.setFontSize(14)
  doc.text(sanitize('Planificare An Scolar — Sintetica'), margin, y)

  /* ── AVIZAT DIRECTOR signature ── */
  const pageWidth = doc.internal.pageSize.width
  const rightEdge = pageWidth - margin
  doc.setFontSize(11)
  doc.text('AVIZAT DIRECTOR', rightEdge, y, { align: 'right' })
  doc.setLineWidth(0.5)
  doc.line(rightEdge - 40, y + 5, rightEdge, y + 5)

  y += 10

  /* ── Legend ── */
  doc.setFontSize(9)
  doc.setFont('helvetica', 'bold')
  doc.text(sanitize('Legenda Saptamani Speciale (fara cursuri de baza):'), margin, y)
  y += 5
  doc.setFont('helvetica', 'normal')

  for (const cls of classes) {
    const sw = cls.specialWeeks
    const chunks: TextSeg[] = []
    if (sw?.altfel) {
      chunks.push({ text: `Scoala Altfel (S${sw.altfel})`, color: SPECIAL_WEEK_COLORS.altfel!.text, bold: true })
    }
    if (sw?.verde) {
      chunks.push({ text: `Saptamana Verde (S${sw.verde})`, color: SPECIAL_WEEK_COLORS.verde!.text, bold: true })
    }
    if (sw?.practice && sw.practice.length > 0) {
      chunks.push({ text: `Practica (S${sw.practice.join(', S')})`, color: SPECIAL_WEEK_COLORS.practica!.text, bold: true })
    }

    const lineSegs: TextSeg[] = [{ text: `Clasa ${cls.name}: `, bold: true }]
    lineSegs.push(...(chunks.length > 0 ? joinColoredSegments(chunks) : [{ text: 'Fara exceptii' }]))

    drawColoredLine(doc, margin + 4, y, lineSegs)
    y += 4
  }

  y += 4

  /* ── Precompute week labels per class ── */
  const weekLabelsMap = new Map<string, Record<string, TimelineLabels[]>>()
  for (const cls of classes) {
    const timeline = classPlanners[cls.id]?.timeline ?? []
    weekLabelsMap.set(
      cls.id,
      calculateTimelineLabels(timeline, cls.hoursPerWeek, schoolConfig.academicYearStart, schoolConfig.vacations),
    )
  }

  /* ── Build rows (8 columns) ── */
  const rows: TableRow[] = []
  let globalHour = 0

  for (const masterToken of masterTimeline) {
    if (masterToken.type === 'separator') {
      rows.push([{
        content: masterToken.title.toUpperCase(),
        colSpan: 8,
        styles: { fillColor: [220, 220, 220], textColor: [0, 0, 0], fontStyle: 'bold', halign: 'center' },
      }])
      continue
    }

    const masterLabelsArr = weekLabelsMap.get(masterClass.id)?.[masterToken.id]
    const ml0 = masterLabelsArr?.[0]

    // Special full-week tokens (verde, altfel, practica, schi) — highlighted
    // with the same accent color as their toolbox card in the app, so they
    // stand out at a glance from ordinary lesson rows and are easy to spot
    // when scanning the printed plan.
    if (FULL_WEEK_TYPES.includes(masterToken.type)) {
      globalHour++
      const accent = SPECIAL_WEEK_COLORS[masterToken.type]
      const cellStyle = accent
        ? { fillColor: accent.fill, textColor: accent.text, fontStyle: 'bold' as const }
        : { fontStyle: 'bold' as const }
      const cell = (content: string) => ({ content, styles: cellStyle })
      rows.push([
        cell(String(globalHour)),
        cell(''),
        cell(masterToken.title),
        cell((TYPE_CLEAN_LABELS[masterToken.type] ?? masterToken.type).toUpperCase()),
        cell(''),
        cell(ml0 ? `${ml0.weekLabel}\n${ml0.dateLabel}` : ''),
        cell('1'),
        cell(''),
      ])
      continue
    }

    // Standard lesson + remediere
    const origId = extractOrigId(masterToken.id, masterClass.id)

    for (let h = 0; h < masterToken.duration; h++) {
      globalHour++

      const weekEntries: Array<{ name: string; label: string; dateLabel: string }> = []

      for (const cls of classes) {
        const planner = classPlanners[cls.id]
        if (!planner) continue
        const token = findTokenInTimeline(origId, planner)
        if (!token) continue
        const labelsArr = weekLabelsMap.get(cls.id)?.[token.id]
        const tl = labelsArr ? (labelsArr[h] || labelsArr[labelsArr.length - 1]) : undefined
        if (tl) {
          weekEntries.push({ name: cls.name, label: tl.weekLabel, dateLabel: tl.dateLabel })
        }
      }

      const formatWeek = (entries: Array<{ name: string; label: string; dateLabel: string }>): string => {
        if (entries.length === 0) return '\u2014'
        const groups = new Map<string, string[]>()
        for (const e of entries) {
          const key = `${e.label}|${e.dateLabel ?? ''}`
          const names = groups.get(key) ?? []
          names.push(e.name)
          groups.set(key, names)
        }
        if (groups.size === 1) {
          const first = entries[0]
          const dl = first.dateLabel ? `\n${first.dateLabel}` : ''
          return `${first.label}${dl}`
        }
        const parts: string[] = []
        for (const [key, names] of groups.entries()) {
          const first = entries.find((e) => `${e.label}|${e.dateLabel ?? ''}` === key)!
          const dl = first.dateLabel ? `\n${first.dateLabel}` : ''
          parts.push(`${first.label}${dl} (${names.join(', ')})`)
        }
        return parts.join('; ')
      }

      rows.push([
        String(globalHour),
        masterToken.unit ?? '',
        masterToken.title,
        TYPE_CLEAN_LABELS[masterToken.type] ?? '',
        masterToken.competencies?.join(', ') ?? '',
        formatWeek(weekEntries),
        '1',
        masterToken.observations ?? '',
      ])
    }
  }

  if (rows.length === 0) return null

  /* ── Table (8 columns) ── */
  autoTable(doc, {
    startY: y,
    head: [[
      'Nr. Crt.',
      'Unitatea de\ninvatare',
      'Lectie',
      'Tip',
      'Competente',
      'Sapt',
      'Ora',
      'Observatii',
    ]],
    body: rows.map((row) => row.map((cell: any) => {
      if (typeof cell === 'string') return sanitize(cell)
      return { ...cell, content: sanitize(cell.content) }
    })),
    margin: { left: margin, right: margin, bottom: 20 },
    styles: {
      fontSize: 9,
      cellPadding: 3,
      overflow: 'linebreak',
      valign: 'middle',
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
    },
    headStyles: {
      fillColor: [0, 0, 0],
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'center',
    },
    alternateRowStyles: {
      fillColor: [245, 245, 245],
    },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center' },
      1: { cellWidth: 44 },
      2: { cellWidth: 49 },
      3: { cellWidth: 22, halign: 'center' },
      4: { cellWidth: 42 },
      5: { cellWidth: 40, halign: 'center' },
      6: { cellWidth: 12, halign: 'center' },
      7: { cellWidth: 44 },
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages()
      const pageHeight = doc.internal.pageSize.height
      const footerY = pageHeight - 10

      // Page number
      doc.setFontSize(8)
      doc.setTextColor(100, 100, 100)
      doc.text(
        `Pag. ${data.pageNumber} / ${pageCount}`,
        doc.internal.pageSize.width - margin,
        footerY,
        { align: 'right' }
      )

      // Footer with school + teacher
      const footerInfo = [
        schoolConfig.schoolName,
        schoolConfig.teacherName,
      ].filter(Boolean).join(' | ')
      if (footerInfo) {
        doc.text(
          sanitize(footerInfo),
          margin,
          footerY,
          { align: 'left' }
        )
      }
    },
  })
  // finalY available if needed: const finalY = (doc as any).lastAutoTable?.finalY || y

  const blob = doc.output('blob')
  return URL.createObjectURL(blob)
}
