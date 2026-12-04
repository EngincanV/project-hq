// Test data for the Studio UI tests: an invented studio with two formats and one production. Unknown keys are
// sprinkled in on purpose, so tests can check that UI edits keep them.
import { MemoryStorage } from '../../storage/memory';
import { meta } from '../project-shared/testUtils';

export const SLUG = 'show';
export const STUDIO = `projects/${SLUG}/studio`;

export const config = () => ({
  schema: 1,
  futureSetting: { keep: true },
  formats: [
    {
      id: 'episode',
      name: 'Episode',
      customFormatKey: 'kept',
      stages: [
        { id: 'outline', name: 'Outline', description: 'Shape the idea.', checklist: ['Hook written', 'Sources listed'] },
        { id: 'script', name: 'Script', gate: true, playbook: 'scripting', customStageKey: 1 },
        { id: 'record', name: 'Record' },
      ],
      artifacts: [
        { file: 'outline.md', title: 'Outline', template: 'outline', stage: 'outline' },
        { file: 'script.md', title: 'Script', stage: 'script' },
      ],
      deliverables: [{ id: 'main', name: 'Main cut', spec: '16:9' }],
    },
    { id: 'clip', name: 'Clip', stages: [{ id: 'cut', name: 'Cut' }] },
  ],
});

export const production = (extra: Record<string, unknown> = {}) => ({
  schema: 1,
  title: 'Harbor lights',
  format: 'episode',
  status: 'active',
  stage: 'outline',
  created: '2026-11-01',
  futureField: { keep: true },
  stages: { outline: { state: 'doing' } },
  ...extra,
});

/** Files of a project with Studio on, a studio.json and the given productions (id -> production.json object). */
export function studioFiles(productions: Record<string, object> = { 'harbor-lights': production() }): Record<string, string> {
  const files: Record<string, string> = {
    [`projects/${SLUG}/project.json`]: meta({ name: 'Show', type: 'content', modules: { studio: true } }),
    [`${STUDIO}/studio.json`]: JSON.stringify(config(), null, 2) + '\n',
    [`${STUDIO}/templates/outline.md`]: '# Outline: {{title}}\n\nFormat: {{format}}\n',
    [`${STUDIO}/playbooks/scripting.md`]: '# Scripting\n',
  };
  for (const [id, p] of Object.entries(productions)) {
    files[`${STUDIO}/productions/${id}/production.json`] = JSON.stringify(p, null, 2) + '\n';
  }
  return files;
}

export async function readJson(storage: { readText(path: string): Promise<string | null> }, path: string) {
  return JSON.parse((await storage.readText(path)) ?? 'null');
}

/**
 * A MemoryStorage on which "someone else" (the MCP server, another tab) writes a file right after our next read of
 * it, i.e. between the read and the write of a read -> modify -> write cycle. `race(path, edit, times)` arms it.
 */
export class RacingStorage extends MemoryStorage {
  private races = new Map<string, { edit: (text: string | null) => string; left: number }>();
  /** How many outside writes happened. */
  outsideWrites = 0;

  race(path: string, edit: (text: string | null) => string, times = 1) {
    this.races.set(path, { edit, left: times });
  }

  override async readText(path: string): Promise<string | null> {
    const text = await super.readText(path);
    const race = this.races.get(path);
    if (race && race.left > 0) {
      race.left--;
      this.outsideWrites++;
      await super.writeText(path, race.edit(text));
    }
    return text;
  }
}

/** A MemoryStorage that ignores `expected`, like GitHub mode (drafts in IndexedDB have nothing to compare with). */
export class NoCheckStorage extends MemoryStorage {
  override writeText(path: string, text: string): Promise<void> {
    return super.writeText(path, text);
  }
}
