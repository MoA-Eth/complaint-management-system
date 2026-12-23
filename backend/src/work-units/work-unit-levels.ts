import type { WorkUnitLevel } from '../../generated/prisma/index.js';

export type { WorkUnitLevel };

/** Organisational levels, top to bottom (BRD section 9). */
export const WORK_UNIT_LEVELS = [
  'ORGANIZATION',
  'DIRECTORATE',
  'DEPARTMENT',
  'REGION',
  'BRANCH',
  'UNIT',
] as const satisfies readonly WorkUnitLevel[];

/**
 * True when making `parentId` the parent of `id` would put the unit under itself.
 * `parentOf` maps each unit to its current parent.
 */
export function createsCycle(
  id: string,
  parentId: string,
  parentOf: ReadonlyMap<string, string | null>,
): boolean {
  const seen = new Set<string>();
  for (let at: string | null = parentId; at; at = parentOf.get(at) ?? null) {
    if (at === id || seen.has(at)) return true;
    seen.add(at);
  }
  return false;
}
