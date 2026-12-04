import { describePath, editorRoute, friendlyPath, generateMessage, groupChanges, shortSha } from './changes';
import { publishMessages } from './messages';
import type { Change } from '../../storage';

const en = publishMessages.en;
const tr = publishMessages.tr;
const names = new Map([
  ['kp', 'Pebble Quest'],
  ['dl', 'Ledgerbird'],
]);
const mod = (path: string): Change => ({ path, kind: 'modified' });

describe('describePath', () => {
  it('recognises the project sections', () => {
    expect(describePath('projects/kp/project.json')).toEqual({ slug: 'kp', section: 'details', file: 'project.json' });
    expect(describePath('projects/kp/roadmap.md').section).toBe('roadmap');
    expect(describePath('projects/kp/notes/x.md')).toEqual({ slug: 'kp', section: 'notes', file: 'x.md' });
    expect(describePath('projects/kp/stores/ios.md')).toEqual({ slug: 'kp', section: 'stores', file: 'ios.md' });
    expect(describePath('projects/kp/ads/admob.md').section).toBe('ads');
    expect(describePath('projects/kp/assets/shot.png')).toEqual({ slug: 'kp', section: 'images', file: 'shot.png' });
    expect(describePath('projects/kp/misc.txt')).toEqual({ slug: 'kp', section: 'other', file: 'misc.txt' });
  });

  it('recognises planner month files', () => {
    expect(describePath('plan/2026-11.md')).toEqual({ slug: null, section: 'plan', file: '2026-11.md' });
    expect(describePath('plan/notes.txt')).toEqual({ slug: null, section: 'plan', file: 'notes.txt' });
  });

  it('puts paths outside projects under Other', () => {
    expect(describePath('README.md')).toEqual({ slug: null, section: 'other', file: 'README.md' });
    expect(describePath('logo.png').section).toBe('images');
  });
});

describe('friendlyPath', () => {
  it('uses project names and section labels', () => {
    expect(friendlyPath('projects/kp/notes/x.md', names, en)).toBe('Pebble Quest › Notes › x.md');
    expect(friendlyPath('projects/kp/notes/x.md', names, tr)).toBe('Pebble Quest › Notlar › x.md');
    expect(friendlyPath('projects/new/roadmap.md', names, en)).toBe('new › Roadmap › roadmap.md');
    expect(friendlyPath('README.md', names, en)).toBe('Other › README.md');
  });

  it('names planner months in the active language', () => {
    expect(friendlyPath('plan/2026-11.md', names, en)).toBe('Plan › November 2026');
    expect(friendlyPath('plan/2026-11.md', names, tr)).toBe('Plan › Kasım 2026');
    expect(friendlyPath('plan/odd.md', names, en)).toBe('Plan › odd.md');
  });
});

describe('groupChanges', () => {
  it('groups by project name with Other last', () => {
    const groups = groupChanges(
      [mod('README.md'), mod('projects/kp/roadmap.md'), mod('projects/dl/notes/a.md'), mod('projects/kp/notes/b.md')],
      names,
      en,
    );
    expect(groups.map((g) => g.title)).toEqual(['Ledgerbird', 'Pebble Quest', 'Other']);
    expect(groups[1].items.map((i) => i.change.path)).toEqual(['projects/kp/roadmap.md', 'projects/kp/notes/b.md']);
  });

  it('puts the plan between projects and Other', () => {
    const groups = groupChanges([mod('README.md'), mod('plan/2026-12.md'), mod('projects/kp/roadmap.md'), mod('plan/2026-11.md')], names, en);
    expect(groups.map((g) => [g.kind, g.title, g.items.length])).toEqual([
      ['project', 'Pebble Quest', 1],
      ['plan', 'Plan', 2],
      ['other', 'Other', 1],
    ]);
  });
});

describe('generateMessage', () => {
  const one = [mod('projects/kp/notes/a.md'), mod('projects/kp/notes/b.md'), mod('projects/kp/roadmap.md')];

  it('summarises one project in both languages', () => {
    expect(generateMessage(one, names, en)).toBe('Update Pebble Quest: 2 notes, roadmap');
    expect(generateMessage(one, names, tr)).toBe('Pebble Quest: 2 not, yol haritası güncellendi');
  });

  it('counts images', () => {
    expect(generateMessage([mod('projects/kp/assets/a.png')], names, en)).toBe('Update Pebble Quest: 1 image');
  });

  it('lists a few projects and collapses many', () => {
    expect(generateMessage([...one, mod('projects/dl/project.json')], names, en)).toBe(
      'Update Ledgerbird (details), Pebble Quest (2 notes, roadmap)',
    );
    const many = ['a', 'b', 'c', 'd'].map((s) => mod(`projects/${s}/roadmap.md`));
    expect(generateMessage(many, names, tr)).toBe('4 proje güncellendi');
  });

  it('summarises planner months', () => {
    expect(generateMessage([mod('plan/2026-11.md')], names, en)).toBe('Update plan: November 2026');
    expect(generateMessage([mod('plan/2026-11.md')], names, tr)).toBe('Plan: Kasım 2026 güncellendi');
    expect(generateMessage([mod('plan/2026-11.md'), mod('plan/2026-12.md')], names, en)).toBe(
      'Update plan: November 2026, December 2026',
    );
    const months = ['2026-09', '2026-10', '2026-11'].map((m) => mod(`plan/${m}.md`));
    expect(generateMessage(months, names, tr)).toBe('Plan: 3 ay güncellendi');
  });

  it('lists the plan next to projects and other files', () => {
    expect(generateMessage([mod('projects/kp/roadmap.md'), mod('plan/2026-11.md')], names, en)).toBe(
      'Update Pebble Quest (roadmap), plan (November 2026)',
    );
    expect(generateMessage([mod('projects/kp/roadmap.md'), mod('plan/2026-11.md'), mod('x.md')], names, tr)).toBe(
      'Pebble Quest (yol haritası), plan (Kasım 2026), 1 dosya güncellendi',
    );
    expect(generateMessage([mod('plan/2026-11.md'), mod('x.md')], names, en)).toBe('Update plan (November 2026), 1 file');
  });

  it('handles files outside projects and no changes', () => {
    expect(generateMessage([mod('x.md')], names, en)).toBe('Update 1 file');
    expect(generateMessage([], names, tr)).toBe('İçerik güncellendi');
  });
});

describe('shortSha', () => {
  it('shortens real shas only', () => {
    expect(shortSha('0123456789abcdef')).toBe('0123456');
    expect(shortSha('memory-1')).toBe('memory-1');
  });
});

describe('editorRoute', () => {
  it('links files the app edits as plain Markdown', () => {
    expect(editorRoute('projects/kp/notes/My idea.md')).toBe('/p/kp/notes/My%20idea');
    expect(editorRoute('projects/kp/stores/ios.md')).toBe('/p/kp/stores');
    expect(editorRoute('projects/kp/ads/admob.md')).toBe('/p/kp/ads');
  });

  it('has no link for files shown in another form', () => {
    expect(editorRoute('projects/kp/roadmap.md')).toBeUndefined();
    expect(editorRoute('projects/kp/project.json')).toBeUndefined();
    expect(editorRoute('plan/2026-11.md')).toBeUndefined();
    expect(editorRoute('projects/kp/notes/sub/x.md')).toBeUndefined();
  });
});

describe('studio files', () => {
  it('puts everything under projects/<slug>/studio in the Studio section', () => {
    expect(describePath('projects/kp/studio/studio.json')).toEqual({ slug: 'kp', section: 'studio', file: 'studio.json' });
    expect(describePath('projects/kp/studio/characters/host/front.png')).toEqual({
      slug: 'kp',
      section: 'studio',
      file: 'characters/host/front.png',
    });
  });

  it('names studio files by what they are', () => {
    expect(friendlyPath('projects/kp/studio/studio.json', names, en)).toBe('Pebble Quest › Studio › Setup');
    expect(friendlyPath('projects/kp/studio/instructions.md', names, en)).toBe('Pebble Quest › Studio › Instructions');
    expect(friendlyPath('projects/kp/studio/context/audience.md', names, en)).toBe('Pebble Quest › Studio › Context › audience.md');
    expect(friendlyPath('projects/kp/studio/playbooks/edit.md', names, tr)).toBe('Pebble Quest › Studio › Yöntemler › edit.md');
    expect(friendlyPath('projects/kp/studio/productions/ep-1/script.md', names, en)).toBe(
      'Pebble Quest › Studio › Productions › ep-1 › script.md',
    );
    expect(friendlyPath('projects/kp/studio/visuals/night/visual.json', names, en)).toBe('Pebble Quest › Studio › Visuals › night › visual.json');
    expect(friendlyPath('projects/kp/studio/notes.txt', names, en)).toBe('Pebble Quest › Studio › notes.txt');
    expect(friendlyPath('projects/kp/studio/assets/chart.png', names, en)).toBe('Pebble Quest › Studio › Doc images › chart.png');
    expect(friendlyPath('projects/kp/studio/assets/chart.png', names, tr)).toBe('Pebble Quest › Studio › Belge görselleri › chart.png');
  });

  it('deep links to the Studio page of a file', () => {
    expect(editorRoute('projects/kp/studio/studio.json')).toBe('/p/kp/studio/setup');
    expect(editorRoute('projects/kp/studio/instructions.md')).toBe('/p/kp/studio/instructions');
    expect(editorRoute('projects/kp/studio/lessons.json')).toBe('/p/kp/studio/lessons');
    expect(editorRoute('projects/kp/studio/context/audience.md')).toBe('/p/kp/studio/context/audience');
    expect(editorRoute('projects/kp/studio/playbooks/edit.md')).toBe('/p/kp/studio/playbooks/edit');
    expect(editorRoute('projects/kp/studio/templates/brief.md')).toBe('/p/kp/studio/templates/brief');
    expect(editorRoute('projects/kp/studio/characters/host/guide.md')).toBe('/p/kp/studio/characters/host');
    expect(editorRoute('projects/kp/studio/visuals/night/visual.json')).toBe('/p/kp/studio/visuals/night');
    expect(editorRoute('projects/kp/studio/productions/ep-1/script.md')).toBe('/p/kp/studio/productions/ep-1');
    expect(editorRoute('projects/kp/studio/notes.txt')).toBeUndefined();
    expect(editorRoute('projects/kp/studio/assets/chart.png')).toBeUndefined(); // used by several docs: no single page
  });

  it('counts studio files in the commit message', () => {
    const changes = [mod('projects/kp/studio/studio.json'), mod('projects/kp/studio/productions/ep-1/script.md'), mod('projects/kp/roadmap.md')];
    expect(generateMessage(changes, names, en)).toBe('Update Pebble Quest: roadmap, 2 studio files');
    expect(generateMessage(changes, names, tr)).toBe('Pebble Quest: yol haritası, 2 studio dosyası güncellendi');
  });
});
