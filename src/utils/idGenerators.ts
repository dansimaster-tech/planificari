/**
 * Centralized ID generators for consistent, collision-resistant IDs across the app.
 * All use crypto.randomUUID() for cryptographic randomness.
 */

export function makeGeneratorId(): string {
  return `gen-${crypto.randomUUID()}`
}

export function makeManualId(): string {
  return `manual-${crypto.randomUUID()}`
}

export function makeSessionId(): string {
  return `session-${crypto.randomUUID()}`
}

export function makeClassId(): string {
  return `cls-${crypto.randomUUID()}`
}

export function makeVacationId(): string {
  return `vac-${crypto.randomUUID()}`
}

export function makeImportId(): string {
  return `imp-${crypto.randomUUID()}`
}

export function makeDuplicateId(): string {
  return `dup-${crypto.randomUUID()}`
}

export function makeSplitId(): string {
  return `splt-${crypto.randomUUID()}`
}

export function makeVacationTokenId(vacationId: string): string {
  return `vac-${vacationId}`
}

export function makePracticeTokenId(baseId: string): string {
  return `${baseId}-p1`
}

export function makeSplitTokenId(baseId: string, part: 'p1' | 'p2'): string {
  return `${baseId}-${part}`
}

export function makePracticeSplitId(): string {
  return `splt-${crypto.randomUUID()}`
}