// The linear replacements of regexes that were quadratic on hostile file content (fix round, D9 audit) give the
// same results as the regexes on ordinary and random input, and stay fast on hostile input.
import { describe, expect, it } from 'vitest';
import { parseRoadmap, splitMilestone } from './roadmap.mjs';
import { splitTag } from './plan.mjs';
import { noteSnippet, noteTitle } from './projects.mjs';

const HEADING = /^ {0,3}##(?:[ \t]+(.*?))?[ \t]*$/;
const oldTitle = (line) => {
  const m = line.match(HEADING);
  return m ? (m[1] ?? '').replace(/[ \t]+#+$/, '').replace(/^#+$/, '').trim() : null;
};
const oldTag = (text, re) => {
  const m = re.exec(text);
  return m ? { title: text.slice(0, m.index).trim(), id: m[1] } : null;
};

/** Small random strings over the characters these rules care about. */
function samples(alphabet, count = 4000, max = 9) {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const out = [];
  for (let i = 0; i < count; i++) {
    let s = '';
    const n = Math.floor(rnd() * max);
    for (let j = 0; j < n; j++) s += alphabet[Math.floor(rnd() * alphabet.length)];
    out.push(s);
  }
  return out;
}

describe('linear parsers match the old regexes', () => {
  it('roadmap headings', () => {
    for (const s of samples([' ', '\t', '#', 'a', 'é'], 6000, 10)) {
      const doc = parseRoadmap(`${s}\n`);
      const expected = oldTitle(s);
      if (expected === null) expect(doc.columns, JSON.stringify(s)).toEqual([]);
      else expect(doc.columns.map((c) => c.title), JSON.stringify(s)).toEqual([expected]);
    }
  });

  it('plan #project and roadmap @milestone tags', () => {
    const slugs = new Set(['a', 'a-1', '1', 'ab']);
    for (const s of samples([' ', '\t', '#', 'a', '1', '-', 'b', 'x'], 6000)) {
      const old = oldTag(s, /(?:^|[ \t]+)#([a-z0-9][a-z0-9-]*)$/);
      const r = splitTag(s, slugs);
      expect(r, JSON.stringify(s)).toEqual(old && slugs.has(old.id) ? { title: old.title, project: old.id } : { title: s, project: null });
    }
    const ids = new Set(['v1', 'v1.5', 'a']);
    for (const s of samples([' ', '\t', '@', 'v', '1', '.', 'a', '_'], 6000)) {
      const old = oldTag(s, /(?:^|[ \t]+)@([a-z0-9][a-z0-9._-]*)$/);
      expect(splitMilestone(s, ids), JSON.stringify(s)).toEqual(old && ids.has(old.id) ? { title: old.title, milestone: old.id } : { title: s, milestone: null });
    }
  });
});

describe('hostile file content stays fast', () => {
  it('parses long lines in linear time', () => {
    const inputs = [
      `## a${' '.repeat(300000)}b\n`,
      `## x ${' #'.repeat(150000)}\n`,
      `## Today\n- [ ] item${'\t'.repeat(300000)}#a\n`,
      `- [ ] card${' '.repeat(300000)}@x\n`,
    ];
    const t = performance.now();
    for (const text of inputs) parseRoadmap(text);
    splitTag('t' + '\t'.repeat(300000), new Set(['a']));
    splitMilestone('t' + ' '.repeat(300000), new Set(['a']));
    noteTitle('# a' + ' #'.repeat(150000) + 'x', 'n');
    noteSnippet('# t\n' + '[!'.repeat(150000));
    // Wall-clock budget for all of the above: linear takes ~30 ms idle (~300 ms on a saturated machine); quadratic on
    // 150k-300k characters takes minutes. 3 s keeps that signal without flaking on a busy CI runner.
    expect(performance.now() - t).toBeLessThan(3_000);
  });
});
