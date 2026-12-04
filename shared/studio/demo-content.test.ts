// The demo Studio content in content/projects/*/studio must be schema-exact: every JSON file round-trips through the
// shared parsers byte for byte, the config is valid, productions respect the gate rule and the stage pointer rule,
// every reference resolves, every file passes the Studio limits and the hand-drawn SVGs stay inert.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkStudioFile,
  classifyStudioPath,
  findFormat,
  isStagePassed,
  isStageState,
  isStudioName,
  parseCharacterSet,
  parseLessons,
  parseProduction,
  parseStudioConfig,
  parseVisualSet,
  pendingGateBefore,
  serializeCharacterSet,
  serializeLessons,
  serializeProduction,
  serializeStudioConfig,
  serializeVisualSet,
  stageState,
  validateStudioConfig,
  type StudioConfig,
} from './index.mjs';

const projectsDir = join(process.cwd(), 'content', 'projects');
const studios = readdirSync(projectsDir)
  .map((slug) => ({ slug, dir: join(projectsDir, slug, 'studio') }))
  .filter((s) => existsSync(join(s.dir, 'studio.json')));

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}
const read = (file: string) => readFileSync(file, 'utf8');
const subdirs = (dir: string) =>
  existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : [];

it('the demo has at least one studio', () => {
  expect(studios.length).toBeGreaterThan(0);
});

describe.each(studios)('demo studio of $slug', ({ slug, dir }) => {
  const files = walk(dir);
  const rel = (file: string) => relative(dir, file).split(sep).join('/');
  const project = JSON.parse(read(join(projectsDir, slug, 'project.json')));
  const config = parseStudioConfig(read(join(dir, 'studio.json'))) as StudioConfig;
  const exists = (path: string) => existsSync(join(dir, ...path.split('/')));
  const doc = (folder: string, name: string) => `${folder}/${name}.md`;

  it('is switched on in project.json', () => {
    expect(project.modules?.studio).toBe(true);
  });

  it('every JSON file round-trips byte-identically through the shared parsers', () => {
    const parsers: [RegExp, (t: string) => unknown, (v: never) => string][] = [
      [/^studio\.json$/, parseStudioConfig, serializeStudioConfig],
      [/^lessons\.json$/, parseLessons, serializeLessons],
      [/^productions\/[^/]+\/production\.json$/, parseProduction, serializeProduction],
      [/^characters\/[^/]+\/character\.json$/, parseCharacterSet, serializeCharacterSet],
      [/^visuals\/[^/]+\/visual\.json$/, parseVisualSet, serializeVisualSet],
    ];
    const jsonFiles = files.filter((f) => f.endsWith('.json'));
    expect(jsonFiles.length).toBeGreaterThan(5);
    for (const file of jsonFiles) {
      const path = rel(file);
      const entry = parsers.find(([pattern]) => pattern.test(path));
      expect(entry, `no parser for ${path}`).toBeDefined();
      const [, parse, serialize] = entry!;
      const text = read(file);
      const parsed = parse(text);
      expect(parsed, path).not.toBeNull();
      expect(serialize(parsed as never), path).toBe(text);
      expect(classifyStudioPath(`projects/${slug}/studio/${path}`)?.typed, path).toBe(true);
    }
  });

  it('studio.json is valid and its references exist', () => {
    expect(validateStudioConfig(config)).toEqual([]);
    for (const name of config.pinned ?? []) expect(exists(doc('context', name)), `pinned ${name}`).toBe(true);
    for (const format of config.formats) {
      for (const stage of format.stages) {
        if (stage.playbook) expect(exists(doc('playbooks', stage.playbook)), `playbook ${stage.playbook}`).toBe(true);
      }
      for (const artifact of format.artifacts ?? []) {
        if (artifact.template) expect(exists(doc('templates', artifact.template)), `template ${artifact.template}`).toBe(true);
      }
    }
    expect(exists('instructions.md')).toBe(true);
  });

  it('templates use only the known placeholders', () => {
    for (const file of files.filter((f) => rel(f).startsWith('templates/'))) {
      for (const [, name] of read(file).matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)) {
        expect(['title', 'date', 'format', 'slug'], rel(file)).toContain(name);
      }
    }
  });

  const productionIds = subdirs(join(dir, 'productions'));
  const visualIds = subdirs(join(dir, 'visuals'));
  const characterIds = subdirs(join(dir, 'characters'));

  it('productions name a known format and stage and respect the gate rule', () => {
    expect(productionIds.length).toBeGreaterThan(0);
    for (const id of productionIds) {
      expect(isStudioName(id), id).toBe(true);
      const production = parseProduction(read(join(dir, 'productions', id, 'production.json')))!;
      const format = findFormat(config, production.format);
      expect(format, `${id}: format ${production.format}`).toBeDefined();
      const stageIds = format!.stages.map((s) => s.id);
      expect(stageIds, `${id}: stage`).toContain(production.stage);
      expect(production.created, `${id}: created`).not.toBe('');
      for (const [stageId, progress] of Object.entries(production.stages ?? {})) {
        expect(stageIds, `${id}: stages.${stageId}`).toContain(stageId);
        expect(isStageState(progress.state)).toBe(true);
        const stage = format!.stages.find((s) => s.id === stageId)!;
        if (progress.state === 'approved') expect(stage.gate, `${id}: ${stageId} approved without a gate`).toBe(true);
        if (stage.gate) expect(progress.state, `${id}: gated ${stageId} marked done`).not.toBe('done');
        for (const check of progress.checks ?? []) expect(stage.checklist ?? [], `${id}: ${stageId} tick "${check}"`).toContain(check);
        if (progress.state !== 'todo') {
          expect(pendingGateBefore(production, format!, stageId), `${id}: ${stageId} entered past an open gate`).toBeUndefined();
        }
      }
      expect(stageState(production, production.stage), `${id}: current stage`).toBeDefined();
      const deliverableIds = (format!.deliverables ?? []).map((d) => d.id);
      for (const key of Object.keys(production.deliverables ?? {})) expect(deliverableIds, `${id}: deliverable`).toContain(key);
      if (production.visual) expect(visualIds, `${id}: visual`).toContain(production.visual);
      for (const c of production.characters ?? []) expect(characterIds, `${id}: character`).toContain(c);
      for (const asset of production.assets ?? []) expect(asset.uri.startsWith('data:'), `${id}: asset ${asset.id}`).toBe(false);
      if (production.status === 'done') expect(production.published, `${id}: published`).toBeDefined();
    }
  });

  it('productions follow the stage pointer rule', () => {
    for (const id of productionIds) {
      const production = parseProduction(read(join(dir, 'productions', id, 'production.json')))!;
      const format = findFormat(config, production.format)!;
      const current = format.stages.find((s) => s.id === production.stage)!;
      const allPassed = format.stages.every((s) => isStagePassed(production, s));
      if (allPassed) {
        // every stage passed: the pointer rests on the last stage and the production is no longer active
        expect(production.stage, `${id}: pointer after the last stage`).toBe(format.stages.at(-1)!.id);
        expect(production.status, `${id}: finished but active`).not.toBe('active');
      } else {
        // otherwise the pointer is on work that is still open, and the production is not done
        expect(isStagePassed(production, current), `${id}: pointer on a passed stage`).toBe(false);
        expect(production.status, `${id}: done with open stages`).not.toBe('done');
      }
    }
  });

  it('covers the interesting production states', () => {
    const all = productionIds.map((id) => parseProduction(read(join(dir, 'productions', id, 'production.json')))!);
    expect(all.some((p) => p.status === 'done')).toBe(true);
    expect(all.some((p) => p.status === 'paused')).toBe(true);
    expect(all.some((p) => p.status === 'active' && stageState(p, p.stage) === 'review')).toBe(true);
    expect(new Set(all.map((p) => p.format)).size).toBeGreaterThan(1);
  });

  it('lessons are well-formed and point at real productions', () => {
    const lessons = parseLessons(read(join(dir, 'lessons.json')))!.lessons;
    const ids = new Set(lessons.map((l) => l.id));
    for (const lesson of lessons) {
      expect(lesson.id).toMatch(/^l-\d+$/);
      expect(lesson.date, lesson.id).not.toBe('');
      if (lesson.source) expect(productionIds, `${lesson.id}: source`).toContain(lesson.source);
      if (lesson.supersedes) expect(ids.has(lesson.supersedes), `${lesson.id}: supersedes`).toBe(true);
    }
  });

  it('set images and guides exist', () => {
    for (const [kind, ids, parse] of [
      ['visuals', visualIds, parseVisualSet],
      ['characters', characterIds, parseCharacterSet],
    ] as const) {
      for (const id of ids) {
        const json = kind === 'visuals' ? 'visual.json' : 'character.json';
        const set = parse(read(join(dir, kind, id, json)))!;
        expect(set.name, `${kind}/${id}`).not.toBe('');
        expect(exists(`${kind}/${id}/guide.md`), `${kind}/${id}/guide.md`).toBe(true);
        for (const image of set.images ?? []) expect(exists(`${kind}/${id}/${image.file}`), `${kind}/${id}/${image.file}`).toBe(true);
      }
    }
  });

  it('every file passes the Studio limits and the folder stays small', () => {
    let total = 0;
    for (const file of files) {
      const size = statSync(file).size;
      total += size;
      expect(checkStudioFile(file, size).ok, rel(file)).toBe(true);
    }
    expect(total).toBeLessThan(300 * 1024);
  });

  it('SVGs are small and inert', () => {
    const svgs = files.filter((f) => f.endsWith('.svg'));
    expect(svgs.length).toBeGreaterThan(0);
    for (const file of svgs) {
      const text = read(file);
      expect(text.length, rel(file)).toBeLessThan(4096);
      expect(text, rel(file)).not.toMatch(/<script/i);
      expect(text, rel(file)).not.toMatch(/\son[a-z]+\s*=/i);
      expect(text, rel(file)).not.toMatch(/href\s*=\s*["'](?!#)/i);
      expect(text, rel(file)).not.toMatch(/data:|@import|url\(\s*["']?(?!#)/i);
    }
  });

  it('links only to example.com and uses no em-dashes', () => {
    for (const file of files) {
      const text = read(file);
      for (const [url] of text.matchAll(/https?:\/\/[^\s)"'|<>]+/g)) {
        if (url === 'http://www.w3.org/2000/svg') continue; // the SVG namespace, not a link
        expect(url, rel(file)).toMatch(/^https:\/\/example\.com\//);
      }
      expect(text.includes('—'), `${rel(file)} has an em-dash`).toBe(false);
    }
  });
});
