// Pure helpers for the formats editor: ids for new items, problems by field path, how many productions use a
// format or stage, and edits the shared config operations do not cover (artefact and deliverable lists, checklist text).
import { slugify } from '../../../data';
import {
  uniqueStudioName,
  updateFormat,
  type ArtifactSpec,
  type ConfigProblem,
  type DeliverableSpec,
  type StudioConfig,
} from '../model';
import type { ProductionEntry } from '../useProductions';

/**
 * A new id from a name: the slug of the name, unique among `taken` and within the studio name rule. It is made
 * once, when the item is added, and never changes afterwards (productions refer to it).
 */
export function newId(name: string, taken: Iterable<string>, fallback: string): string {
  return uniqueStudioName(slugify(name), taken, fallback);
}

/** Problems grouped by their field path (e.g. "formats[0].stages[1].name"). */
export function problemsByPath(problems: readonly ConfigProblem[]): Map<string, ConfigProblem[]> {
  const map = new Map<string, ConfigProblem[]>();
  for (const problem of problems) {
    const list = map.get(problem.path);
    if (list) list.push(problem);
    else map.set(problem.path, [problem]);
  }
  return map;
}

/** Productions of a format. */
export function productionsOfFormat(entries: readonly ProductionEntry[], formatId: string): number {
  return entries.filter((e) => e.production?.format === formatId).length;
}

/** Productions of a format that are in a stage or have progress recorded for it. */
export function productionsOfStage(entries: readonly ProductionEntry[], formatId: string, stageId: string): number {
  return entries.filter(
    (e) => e.production?.format === formatId && (e.production.stage === stageId || !!e.production.stages?.[stageId]),
  ).length;
}

/** Replaces the artefact list of a format (an empty list removes the key). */
export function setArtifacts(config: StudioConfig, formatId: string, artifacts: ArtifactSpec[]): StudioConfig {
  return updateFormat(config, formatId, { artifacts: artifacts.length ? artifacts : undefined });
}

/** Replaces the deliverable list of a format (an empty list removes the key). */
export function setDeliverables(config: StudioConfig, formatId: string, deliverables: DeliverableSpec[]): StudioConfig {
  return updateFormat(config, formatId, { deliverables: deliverables.length ? deliverables : undefined });
}

/** A starter artefact for a file name: its title is the name without the extension. */
export function newArtifact(file: string): ArtifactSpec {
  const name = file.trim();
  const title = name.replace(/\.[^.]+$/, '') || name;
  return { file: name, title: title.charAt(0).toUpperCase() + title.slice(1) };
}

/** Checklist items from a textarea: one per line, blank lines dropped. */
export function linesToList(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Copy of `obj` with `key` set, or removed when `value` is empty / undefined / false. */
export function withOptional<T extends object, K extends keyof T>(obj: T, key: K, value: T[K] | undefined | '' | false): T {
  const copy = { ...obj };
  if (value === undefined || value === '' || value === false) delete copy[key];
  else copy[key] = value as T[K];
  return copy;
}
