/** Prefix for complaint reference numbers (BRD section 7). */
export const REFERENCE_PREFIX = 'CMP';

/** Reference numbers restart each year in Ethiopian local time (EAT, UTC+3). */
const yearFormat = new Intl.DateTimeFormat('en', {
  timeZone: 'Africa/Addis_Ababa',
  year: 'numeric',
});

export function referenceYear(at: Date): number {
  return Number(yearFormat.format(at));
}

/** Counter scope for a year, e.g. "CMP-2026". */
export function referenceScope(at: Date): string {
  return `${REFERENCE_PREFIX}-${referenceYear(at)}`;
}

/** e.g. formatReferenceNumber("CMP-2026", 1256) === "CMP-2026-00001256" */
export function formatReferenceNumber(scope: string, sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 99_999_999) {
    throw new RangeError(`Reference sequence out of range: ${sequence}`);
  }
  return `${scope}-${String(sequence).padStart(8, '0')}`;
}

/** Accepts the reference in any case and with stray spaces, e.g. " cmp-2026-00001256 ". */
export function normalizeReferenceNumber(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, '');
}
