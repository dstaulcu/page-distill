/**
 * Merges the site patterns on the Settings page with what is stored now (CF-6).
 *
 * The Settings page holds a snapshot taken when it loaded. Meanwhile the
 * sidebar's element picker may have saved a pattern straight through the
 * background. Saving the snapshot would silently drop that pattern, so Save
 * Settings merges first:
 *
 *   - a pattern the user edited here wins,
 *   - one they did not touch takes the stored version (possibly updated by the picker),
 *   - one they deleted here stays deleted,
 *   - one that exists only in storage (added elsewhere) is kept,
 *   - one added here that is not stored yet is kept.
 */

import type { SitePattern } from "@shared/types";

export interface MergeSitePatternsInput {
  /** What the page loaded (or last saved). */
  readonly loaded: ReadonlyArray<SitePattern>;
  /** What the page shows now, including unsaved edits. */
  readonly local: ReadonlyArray<SitePattern>;
  /** What storage holds right now. */
  readonly stored: ReadonlyArray<SitePattern>;
}

export function mergeSitePatterns({ loaded, local, stored }: MergeSitePatternsInput): SitePattern[] {
  const loadedById = new Map(loaded.map((p) => [p.id, p]));
  const storedById = new Map(stored.map((p) => [p.id, p]));
  const localIds = new Set(local.map((p) => p.id));

  const merged: SitePattern[] = local.map((p) => {
    const before = loadedById.get(p.id);
    const edited = before === undefined || JSON.stringify(before) !== JSON.stringify(p);
    if (edited) return p;
    return storedById.get(p.id) ?? p;
  });

  // Added elsewhere since the page loaded, and not deleted here
  for (const p of stored) {
    if (!loadedById.has(p.id) && !localIds.has(p.id)) merged.push(p);
  }
  return merged;
}
