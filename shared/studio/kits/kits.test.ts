import {
  buildKit,
  classifyStudioPath,
  docTitle,
  KIT_IDS,
  listKits,
  parseLessons,
  parseStudioConfig,
  scaffoldProduction,
  serializeStudioConfig,
  studioDir,
  validateStudioConfig,
  type StudioLang,
} from '../index.mjs';

const LANGS: StudioLang[] = ['en', 'tr'];

/**
 * Problems that must never appear in starter text (open source, nothing personal, tool-agnostic): handles, URLs
 * other than example.com, e-mail addresses, em-dashes, digits outside list numbers and aspect ratios, and names of
 * real platforms or tools.
 */
function bannedContent(path: string, text: string): string[] {
  const found: string[] = [];
  if (/[—–]/.test(text)) found.push('em or en dash');
  for (const m of text.matchAll(/(^|[\s(])@[A-Za-z0-9_]/g)) found.push(`handle "${m[0].trim()}"`);
  for (const m of text.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)) found.push(`e-mail "${m[0]}"`);
  for (const m of text.matchAll(/(https?:\/\/|www\.)[^\s)\]]+/gi)) {
    if (!/^(https?:\/\/)?(www\.)?example\.com(\/|$)/i.test(m[0])) found.push(`url "${m[0]}"`);
  }
  const words =
    /\b(youtube|tiktok|instagram|twitter|facebook|linkedin|substack|medium|patreon|twitch|spotify|google|apple|microsoft|openai|anthropic|claude|chatgpt|gemini|adobe|premiere|davinci|capcut|canva|figma|notion|elevenlabs|whisper|ffmpeg)\b/i;
  const word = words.exec(text);
  if (word) found.push(`name "${word[0]}"`);
  if (path.endsWith('.md')) {
    for (const line of text.split('\n')) {
      const withoutListNumber = line.replace(/^\s*\d+\.\s/, '');
      if (/\d/.test(withoutListNumber)) found.push(`digit in "${line}"`);
    }
  } else {
    const allowed = text.replace(/"schema": 1/g, '').replace(/\b(16:9|9:16)\b/g, '');
    if (/\d/.test(allowed)) found.push('digit in JSON');
  }
  return found;
}

describe('banned content check', () => {
  it('catches what it should and lets neutral text through', () => {
    expect(bannedContent('a.md', 'Follow @someone')).toHaveLength(1);
    expect(bannedContent('a.md', 'See https://real.site/page')).toHaveLength(1);
    expect(bannedContent('a.md', 'See https://example.com/page')).toEqual([]);
    expect(bannedContent('a.md', 'Upload to YouTube')).toHaveLength(1);
    expect(bannedContent('a.md', 'A dash — here')).toHaveLength(1);
    expect(bannedContent('a.md', 'We had 1200 views')).toHaveLength(1);
    expect(bannedContent('a.md', '1. First step\n- [ ] Ticked')).toEqual([]);
    expect(bannedContent('a.json', '{"schema": 1, "spec": "16:9"}')).toEqual([]);
  });
});

describe('starter kits', () => {
  it('lists the three kits in both languages', () => {
    expect(KIT_IDS).toEqual(['blank', 'video', 'writing']);
    for (const lang of LANGS) {
      const kits = listKits(lang);
      expect(kits.map((k) => k.id)).toEqual(['blank', 'video', 'writing']);
      for (const kit of kits) expect(kit.name && kit.description).toBeTruthy();
    }
    expect(listKits('tr')[1].name).not.toBe(listKits('en')[1].name);
    expect(listKits('de' as StudioLang)).toEqual(listKits('en'));
    expect(buildKit('nope', 'en')).toBeNull();
    expect(buildKit('toString', 'en')).toBeNull();
  });

  for (const id of ['blank', 'video', 'writing']) {
    for (const lang of LANGS) {
      describe(`${id} (${lang})`, () => {
        const kit = buildKit(id, lang)!;
        const files = kit.files;
        const config = parseStudioConfig(files['studio.json'])!;

        it('has a config that parses cleanly, round-trips and validates', () => {
          expect(config).not.toBeNull();
          expect(serializeStudioConfig(config)).toBe(files['studio.json']);
          expect(validateStudioConfig(config)).toEqual([]);
          expect(config.kit).toBe(id);
        });

        it('has an empty lessons file and instructions', () => {
          expect(parseLessons(files['lessons.json'])).toEqual({ schema: 1, lessons: [] });
          expect(docTitle(files['instructions.md'], '')).not.toBe('');
        });

        it('puts every file in a known place with a title', () => {
          for (const [path, text] of Object.entries(files)) {
            const info = classifyStudioPath(studioDir('demo', path));
            expect(info, path).not.toBeNull();
            expect(info!.kind, path).not.toBe('other');
            if (path.endsWith('.md')) {
              expect(docTitle(text, ''), path).not.toBe('');
              expect(text.endsWith('\n') && !text.endsWith('\n\n'), path).toBe(true);
            }
          }
        });

        it('ships every playbook, template and pinned doc it refers to', () => {
          for (const format of config.formats) {
            for (const stage of format.stages) {
              if (stage.playbook) expect(files[`playbooks/${stage.playbook}.md`], stage.playbook).toBeDefined();
            }
            for (const artifact of format.artifacts ?? []) {
              if (artifact.template) expect(files[`templates/${artifact.template}.md`], artifact.template).toBeDefined();
            }
          }
          for (const name of config.pinned ?? []) expect(files[`context/${name}.md`], name).toBeDefined();
        });

        it('contains no personal, branded or non-neutral text', () => {
          for (const [path, text] of Object.entries(files)) expect(bannedContent(path, text), path).toEqual([]);
        });

        it('scaffolds a production of every format', () => {
          const templates: Record<string, string> = {};
          for (const [path, text] of Object.entries(files)) {
            const m = /^templates\/(.+)\.md$/.exec(path);
            if (m) templates[m[1]] = text;
          }
          for (const format of config.formats) {
            const result = scaffoldProduction({ config, formatId: format.id, title: 'Sample', id: 'sample', today: '2026-01-01', templates });
            if (!result.ok) throw new Error(result.message);
            for (const artifact of format.artifacts ?? []) {
              const text = result.files[artifact.file];
              expect(text, artifact.file).toBeDefined();
              expect(text, artifact.file).not.toMatch(/\{\{\s*(title|date|format|slug)\s*\}\}/);
            }
          }
        });
      });
    }
  }

  it('builds the video kit as specified', () => {
    const files = buildKit('video', 'en')!.files;
    const config = parseStudioConfig(files['studio.json'])!;
    expect(config.pinned).toEqual(['profile', 'style-guide', 'process']);
    expect(config.formats.map((f) => f.id)).toEqual(['long', 'short']);
    const long = config.formats[0];
    expect(long.stages.map((s) => s.id)).toEqual([
      'brief',
      'research',
      'script',
      'visual-plan',
      'voice',
      'edit',
      'review',
      'publish',
      'after-publish',
    ]);
    expect(long.stages.filter((s) => s.gate).map((s) => s.id)).toEqual(['script', 'review']);
    for (const stage of long.stages) {
      expect(stage.description, stage.id).toBeTruthy();
      expect(stage.checklist!.length, stage.id).toBeGreaterThanOrEqual(2);
      expect(stage.checklist!.length, stage.id).toBeLessThanOrEqual(5);
    }
    expect(long.artifacts!.map((a) => a.file)).toEqual(['brief.md', 'research.md', 'script.md', 'metadata.md']);
    expect(long.deliverables!.map((d) => [d.id, d.spec])).toEqual([
      ['main', '16:9'],
      ['thumbnail', '16:9'],
      ['short', '9:16'],
    ]);
    expect(Object.keys(files).sort()).toEqual([
      'context/process.md',
      'context/profile.md',
      'context/style-guide.md',
      'instructions.md',
      'lessons.json',
      'playbooks/publish.md',
      'playbooks/research.md',
      'playbooks/script.md',
      'studio.json',
      'templates/brief.md',
      'templates/metadata.md',
      'templates/research.md',
      'templates/script.md',
    ]);
    expect(files['instructions.md']).toMatch(/never approve/i);
    expect(files['instructions.md']).toMatch(/never invent facts/i);
    for (const name of ['research', 'script', 'publish']) {
      expect(files[`playbooks/${name}.md`]).toMatch(/replace this with your own procedure and tools/i);
    }
  });

  it('uses the Turkish terms of the Studio UI (production = Üretim, gate = onay, playbook = Yöntem, ...)', () => {
    // A word the UI does not use for the same thing, and what the UI says instead (src/features/studio/*essages.ts).
    const OFF_TERMS: [RegExp, string][] = [
      [/\byap[ıi]m/i, 'Üretim (production)'],
      [/\bkap[ıi](s[ıi]|l[ıi])/i, 'onay gerektiren aşama (gate)'],
      [/k[ıi]lavuz/i, 'Yöntem (playbook)'],
      [/sabitle/i, 'Her zaman oku / her zaman okunan (pinned)'],
      [/varl[ıi]k/i, 'dış dosya (asset)'],
      [/asistan|çalışma arkadaş/i, 'yapay zekâ yardımcısı (AI collaborator)'],
      [/\bbiçim\b/i, 'Format'],
      [/(^|\s)üretime geç/i, 'Üretim is the production itself, not a phase'],
    ];
    for (const id of KIT_IDS) {
      const { files } = buildKit(id, 'tr')!;
      const config = parseStudioConfig(files['studio.json'])!;
      for (const [path, text] of Object.entries(files)) {
        for (const [re, instead] of OFF_TERMS) expect(text, `${id}/${path}: use ${instead}`).not.toMatch(re);
      }
      for (const format of config.formats) expect(format.name).not.toMatch(/yap[ıi]m/i);
    }
    expect(parseStudioConfig(buildKit('blank', 'tr')!.files['studio.json'])!.formats[0].name).toBe('Üretim');
  });

  it('builds the same structure in both languages', () => {
    for (const id of KIT_IDS) {
      const en = buildKit(id, 'en')!.files;
      const tr = buildKit(id, 'tr')!.files;
      expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
      const strip = (text: string) =>
        JSON.stringify(parseStudioConfig(text), (key, value) =>
          ['name', 'description', 'title', 'checklist'].includes(key) ? undefined : value,
        );
      expect(strip(tr['studio.json'])).toBe(strip(en['studio.json']));
      expect(tr['instructions.md']).not.toBe(en['instructions.md']);
    }
  });
});
