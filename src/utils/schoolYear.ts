/**
 * Computes a sensible default start date for the academic year, instead of a
 * hardcoded date that goes stale every year. Picks the first Monday of
 * September for whichever school year is "currently relevant": if we're in
 * Sept-Dec, that's the school year that just started; otherwise (Jan-Aug)
 * it's the school year already under way, which began the previous September.
 *
 * Users can always override this in Settings — this only affects the
 * out-of-the-box default shown on first use.
 */
export function getDefaultAcademicYearStart(referenceDate: Date = new Date()): string {
  const month = referenceDate.getMonth() // 0-indexed; September = 8
  const schoolYearStartYear = month >= 8 ? referenceDate.getFullYear() : referenceDate.getFullYear() - 1

  const sept1 = new Date(schoolYearStartYear, 8, 1)
  const dayOfWeek = sept1.getDay() // 0 = Sunday .. 6 = Saturday
  const offsetToMonday = dayOfWeek === 0 ? 1 : dayOfWeek === 1 ? 0 : 8 - dayOfWeek
  sept1.setDate(sept1.getDate() + offsetToMonday)

  const y = sept1.getFullYear()
  const m = String(sept1.getMonth() + 1).padStart(2, '0')
  const d = String(sept1.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
