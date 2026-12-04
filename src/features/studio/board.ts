// Pure grouping of productions into the columns of the productions board: one column per stage of the selected
// format, plus "Other" for productions whose format or stage is unknown or whose production.json is unreadable.
import { findFormat, type Production, type ProductionStatus, type StudioConfig, type StudioStage } from './model';
import type { ProductionEntry } from './useProductions';

export type OtherReason = 'unknown_format' | 'unknown_stage' | 'unreadable';

export interface BoardItem {
  entry: ProductionEntry;
  /** null when production.json could not be read. */
  production: Production | null;
  /** Why the item is in the "Other" column; absent in stage columns. */
  reason?: OtherReason;
}

export interface BoardColumn {
  stage: StudioStage;
  items: BoardItem[];
}

export interface Board {
  columns: BoardColumn[];
  other: BoardItem[];
}

export const DEFAULT_STATUSES: readonly ProductionStatus[] = ['active', 'paused'];

/** Due date first (earliest on top, none last), then title. */
function compareItems(a: BoardItem, b: BoardItem): number {
  const da = a.production?.due ?? '￿';
  const db = b.production?.due ?? '￿';
  if (da !== db) return da < db ? -1 : 1;
  const ta = a.production?.title || a.entry.id;
  const tb = b.production?.title || b.entry.id;
  return ta.localeCompare(tb);
}

/**
 * The board of `formatId`: productions of that format in the column of their current stage, filtered to
 * `statuses`. Productions of an unknown format, with a stage the format does not have, or with an unreadable
 * production.json go to `other` (unreadable ones regardless of the filter), so nothing is ever hidden by mistake.
 */
export function groupBoard(
  entries: readonly ProductionEntry[],
  config: StudioConfig,
  formatId: string,
  statuses: ReadonlySet<ProductionStatus>,
): Board {
  const format = findFormat(config, formatId);
  const columns: BoardColumn[] = (format?.stages ?? []).map((stage) => ({ stage, items: [] }));
  const other: BoardItem[] = [];
  for (const entry of entries) {
    const production = entry.production;
    if (!production) {
      other.push({ entry, production, reason: 'unreadable' });
      continue;
    }
    if (!statuses.has(production.status)) continue;
    if (!findFormat(config, production.format)) {
      other.push({ entry, production, reason: 'unknown_format' });
      continue;
    }
    if (production.format !== formatId) continue;
    const column = columns.find((c) => c.stage.id === production.stage);
    if (column) column.items.push({ entry, production });
    else other.push({ entry, production, reason: 'unknown_stage' });
  }
  for (const column of columns) column.items.sort(compareItems);
  other.sort(compareItems);
  return { columns, other };
}

/** How many productions of each format pass the status filter (for the format picker). */
export function countByFormat(
  entries: readonly ProductionEntry[],
  statuses: ReadonlySet<ProductionStatus>,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { production } of entries) {
    if (!production || !statuses.has(production.status)) continue;
    counts.set(production.format, (counts.get(production.format) ?? 0) + 1);
  }
  return counts;
}
