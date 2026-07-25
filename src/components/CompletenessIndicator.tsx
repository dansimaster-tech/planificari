import type { Token, Vacation } from '../types'
import { computeCompleteness } from '../utils/completeness'

interface Props {
  timeline: Token[]
  hoursPerWeek: number
  academicYearStart: string
  academicYearEnd?: string
  vacations: Vacation[]
}

export default function CompletenessIndicator({
  timeline,
  hoursPerWeek,
  academicYearStart,
  academicYearEnd,
  vacations,
}: Props) {
  const stats = computeCompleteness(timeline, hoursPerWeek, academicYearStart, academicYearEnd, vacations)

  if (!stats) {
    return (
      <p className="text-xs font-semibold text-gray-500">
        Setati data de incheiere a cursurilor in Setari pentru a vedea gradul de completare a planificarii.
      </p>
    )
  }

  const { plannedHours, availableHours, remainingHours, specialWeeksUsed } = stats

  let colorClass = 'border-emerald-700 bg-emerald-50 text-emerald-800'
  let statusText = 'Planificare completa'
  if (remainingHours > hoursPerWeek) {
    colorClass = 'border-amber-700 bg-amber-50 text-amber-800'
    statusText = `Mai aveti de planificat ~${remainingHours} ore`
  } else if (remainingHours < 0) {
    colorClass = 'border-red-700 bg-red-50 text-red-800'
    statusText = `Depasire cu ${Math.abs(remainingHours)} ore`
  }

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-lg border-2 px-3 py-1.5 text-xs font-bold ${colorClass}`}
      title="Ore planificate vs. ore disponibile pana la finalul anului scolar, tinand cont de vacante si saptamani speciale deja plasate"
    >
      <span>
        {plannedHours} / {availableHours} ore
      </span>
      <span className="opacity-50">•</span>
      <span>{statusText}</span>
      {specialWeeksUsed > 0 && (
        <span className="font-normal opacity-70">({specialWeeksUsed} sapt. speciale)</span>
      )}
    </div>
  )
}
