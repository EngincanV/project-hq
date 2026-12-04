// Demo mode: when no content location is configured, the local server shows a throw-away copy of the
// bundled demo content (`content/` of this repo). Edits go to the copy, so the app repo stays clean and
// people can try the editor; publishing is disabled (see api.mjs). Dates in the copy are moved so the demo
// stays current: plan day sections, the projects' milestone `due` / `released` dates and the dated Studio fields
// (productions and lessons) shift by the same days.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** The day the demo content was written for. Plan and milestone dates are shifted so that this day becomes today. */
export const DEMO_ANCHOR = '2026-11-23';

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_HEADING = /^## (\d{4})-(\d{2})-(\d{2})\s*$/;

/** `YYYY-MM-DD` of a local calendar date. */
export function isoDate(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Whole days from `from` to `to` (both `YYYY-MM-DD`). */
export function daysBetween(from, to) {
  const utc = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / DAY_MS);
}

/** `iso` moved by `days` calendar days. */
export function shiftDate(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS);
  return t.toISOString().slice(0, 10);
}

/**
 * Move every `## YYYY-MM-DD` day section of the planner's month files by `days` and regroup the days into
 * the right month files. Text before the first day heading (the `# YYYY-MM` title) is regenerated.
 * @param {Record<string, string>} files month file name (`2026-11.md`) → Markdown
 * @param {number} days
 * @returns {Record<string, string>}
 */
export function shiftPlanFiles(files, days) {
  if (days === 0) return { ...files };
  /** @type {Map<string, string>} date → section text (heading + body) */
  const sections = new Map();
  for (const text of Object.values(files)) {
    let current = null;
    for (const line of text.split(/\r?\n/)) {
      const m = DAY_HEADING.exec(line);
      if (m) {
        current = shiftDate(`${m[1]}-${m[2]}-${m[3]}`, days);
        sections.set(current, `## ${current}\n`);
      } else if (current) {
        sections.set(current, sections.get(current) + line + '\n');
      }
    }
  }
  /** @type {Record<string, string[]>} */
  const months = {};
  for (const date of [...sections.keys()].sort()) {
    (months[date.slice(0, 7)] ??= []).push(sections.get(date).trimEnd());
  }
  /** @type {Record<string, string>} */
  const out = {};
  for (const [month, parts] of Object.entries(months)) {
    out[`${month}.md`] = `# ${month}\n\n${parts.join('\n\n')}\n`;
  }
  return out;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isRealDate = (value) => typeof value === 'string' && DATE.test(value) && shiftDate(value, 0) === value;

/**
 * Start/end offsets of the `[...]` value of the top-level `"milestones"` key in JSON text, or null.
 * String-aware, so brackets and keys inside strings or nested objects are skipped.
 * @param {string} text
 * @returns {{ start: number, end: number } | null}
 */
function milestonesSpan(text) {
  let depth = 0;
  let keyAt = -1; // index after a top-level `"milestones":`
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      if (depth === 1 && text.slice(i, j + 1) === '"milestones"') {
        const colon = /^\s*:\s*/.exec(text.slice(j + 1));
        if (colon) keyAt = j + 1 + colon[0].length;
      }
      i = j;
      continue;
    }
    if (i === keyAt && ch === '[') {
      const start = i;
      let level = 0;
      for (let k = i; k < text.length; k++) {
        const c = text[k];
        if (c === '"') {
          k++;
          while (k < text.length && text[k] !== '"') k += text[k] === '\\' ? 2 : 1;
        } else if (c === '[' || c === '{') level++;
        else if ((c === ']' || c === '}') && --level === 0) return { start, end: k + 1 };
      }
      return null;
    }
    if (ch === '{' || ch === '[') depth++;
    else if (ch === '}' || ch === ']') depth--;
  }
  return null;
}

const isDeepEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * project.json text with every milestone's `due` and `released` date moved by `days`. Only real `YYYY-MM-DD`
 * values change; everything else (unknown keys, other dates, formatting) stays as written. Returns `text`
 * unchanged when `days` is 0, the file has no milestones, or it is not valid JSON. Never throws.
 * @param {string} text
 * @param {number} days
 * @returns {string}
 */
export function shiftMilestoneDates(text, days) {
  if (days === 0) return text;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return text;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.milestones)) return text;

  let changed = false;
  const milestones = data.milestones.map((m) => {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return m;
    const out = { ...m };
    for (const key of ['due', 'released']) {
      if (isRealDate(out[key])) {
        out[key] = shiftDate(out[key], days);
        changed = true;
      }
    }
    return out;
  });
  if (!changed) return text;
  const expected = { ...data, milestones };

  // Rewrite only the date strings inside the milestones array, so the rest of the file keeps its formatting.
  const span = milestonesSpan(text);
  if (span) {
    const part = text
      .slice(span.start, span.end)
      .replace(/("(?:due|released)"\s*:\s*")(\d{4}-\d{2}-\d{2})"/g, (all, head, date) =>
        isRealDate(date) ? `${head}${shiftDate(date, days)}"` : all,
      );
    const result = text.slice(0, span.start) + part + text.slice(span.end);
    try {
      if (isDeepEqual(JSON.parse(result), expected)) return result;
    } catch {
      // fall through to a full rewrite
    }
  }
  return JSON.stringify(expected, null, 2) + (text.endsWith('\n') ? '\n' : '');
}

const ISO_TIME = /^(\d{4}-\d{2}-\d{2})((?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?)$/;

/** `value` moved by `days` when it is a real `YYYY-MM-DD` date, else undefined. */
function shiftedDay(value, days) {
  return isRealDate(value) ? shiftDate(value, days) : undefined;
}

/** `value` moved by `days` when it is an ISO date-time (or a plain date) with a real date; the time is kept. */
function shiftedTime(value, days) {
  const m = typeof value === 'string' ? ISO_TIME.exec(value) : null;
  return m && isRealDate(m[1]) ? shiftDate(m[1], days) + m[2] : undefined;
}

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

/**
 * Shared tail of the Studio shifters: `shift(data)` returns the expected object (or null when nothing changes).
 * Rewrites only the date strings of `keys` in place, so formatting and unknown keys stay as written, and falls back
 * to a full 2-space rewrite when the in-place patch would not give the expected object. Never throws.
 * @param {string} text
 * @param {number} days
 * @param {string[]} keys
 * @param {(data: Record<string, unknown>) => Record<string, unknown> | null} shift
 * @returns {string}
 */
function shiftJsonDates(text, days, keys, shift) {
  if (days === 0) return text;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return text;
  }
  if (!isObject(data)) return text;
  const expected = shift(data);
  if (!expected) return text;
  const pattern = new RegExp(`("(?:${keys.join('|')})"\\s*:\\s*")(\\d{4}-\\d{2}-\\d{2})((?:T[^"\\\\]*)?)"`, 'g');
  const result = text.replace(pattern, (all, head, date, time) =>
    isRealDate(date) ? `${head}${shiftDate(date, days)}${time}"` : all,
  );
  try {
    if (isDeepEqual(JSON.parse(result), expected)) return result;
  } catch {
    // fall through to a full rewrite
  }
  return JSON.stringify(expected, null, 2) + (text.endsWith('\n') ? '\n' : '');
}

/**
 * Studio production.json text with `created`, `updated`, `due`, `published` (YYYY-MM-DD), every stage's
 * `approvedAt` and every log entry's `at` (ISO date-times, time of day kept) moved by `days`. Other values, unknown
 * keys and formatting stay as written. Returns `text` unchanged when there is nothing to move or it is not a JSON
 * object. Never throws.
 * @param {string} text
 * @param {number} days
 * @returns {string}
 */
export function shiftProductionDates(text, days) {
  return shiftJsonDates(text, days, ['created', 'updated', 'due', 'published', 'approvedAt', 'at'], (data) => {
    let changed = false;
    const out = { ...data };
    for (const key of ['created', 'updated', 'due', 'published']) {
      const next = shiftedDay(out[key], days);
      if (next !== undefined) {
        out[key] = next;
        changed = true;
      }
    }
    if (isObject(out.stages)) {
      out.stages = Object.fromEntries(
        Object.entries(out.stages).map(([id, stage]) => {
          const next = isObject(stage) ? shiftedTime(stage.approvedAt, days) : undefined;
          if (next === undefined) return [id, stage];
          changed = true;
          return [id, { ...stage, approvedAt: next }];
        }),
      );
    }
    if (Array.isArray(out.log)) {
      out.log = out.log.map((entry) => {
        const next = isObject(entry) ? shiftedTime(entry.at, days) : undefined;
        if (next === undefined) return entry;
        changed = true;
        return { ...entry, at: next };
      });
    }
    return changed ? out : null;
  });
}

/**
 * Studio lessons.json text with every lesson's `date` (YYYY-MM-DD) moved by `days`; same guarantees as
 * `shiftProductionDates`.
 * @param {string} text
 * @param {number} days
 * @returns {string}
 */
export function shiftLessonDates(text, days) {
  return shiftJsonDates(text, days, ['date'], (data) => {
    if (!Array.isArray(data.lessons)) return null;
    let changed = false;
    const lessons = data.lessons.map((lesson) => {
      const next = isObject(lesson) ? shiftedDay(lesson.date, days) : undefined;
      if (next === undefined) return lesson;
      changed = true;
      return { ...lesson, date: next };
    });
    return changed ? { ...data, lessons } : null;
  });
}

/** Rewrites `file` with `shift(text, days)` when that changes it. */
function shiftFile(file, days, shift) {
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  const next = shift(text, days);
  if (next !== text) fs.writeFileSync(file, next);
}

/**
 * Recursive copy with plain read/write calls. Unlike `fs.cpSync`, it also works when the demo content is packed
 * inside the desktop app's `app.asar` archive (Electron patches these calls, not `cp`).
 */
function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dest);
    else if (entry.isFile()) fs.writeFileSync(dest, fs.readFileSync(src));
  }
}

/**
 * Copy `<projectDir>/<contentDir>` into a fresh temp folder (a git repo with one commit, when git is
 * available), shift the demo plan, milestone and Studio dates to today and return the folder. The folder is removed
 * on exit.
 * @param {{ projectDir: string, contentDir?: string, today?: Date }} options
 * @returns {string} the temp root (holds `<contentDir>/`)
 */
export function prepareDemoRoot({ projectDir, contentDir = 'content', today = new Date() }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'project-hq-demo-'));
  const target = path.join(root, contentDir);
  const source = path.join(projectDir, contentDir);
  if (fs.existsSync(source)) copyDir(source, target);
  else fs.mkdirSync(target, { recursive: true });

  const days = daysBetween(DEMO_ANCHOR, isoDate(today));
  const planDir = path.join(target, 'plan');
  if (fs.existsSync(planDir)) {
    const names = fs.readdirSync(planDir).filter((n) => /^\d{4}-\d{2}\.md$/.test(n));
    const files = Object.fromEntries(names.map((n) => [n, fs.readFileSync(path.join(planDir, n), 'utf8')]));
    const shifted = shiftPlanFiles(files, days);
    for (const n of names) fs.rmSync(path.join(planDir, n));
    for (const [n, text] of Object.entries(shifted)) fs.writeFileSync(path.join(planDir, n), text);
  }

  const projectsDir = path.join(target, 'projects');
  if (fs.existsSync(projectsDir) && days !== 0) {
    for (const entry of fs.readdirSync(projectsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const projectDir = path.join(projectsDir, entry.name);
      shiftFile(path.join(projectDir, 'project.json'), days, shiftMilestoneDates);
      const studio = path.join(projectDir, 'studio');
      shiftFile(path.join(studio, 'lessons.json'), days, shiftLessonDates);
      const productions = path.join(studio, 'productions');
      if (!fs.existsSync(productions)) continue;
      for (const production of fs.readdirSync(productions, { withFileTypes: true })) {
        if (!production.isDirectory()) continue;
        shiftFile(path.join(productions, production.name, 'production.json'), days, shiftProductionDates);
      }
    }
  }

  try {
    const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'Project HQ Demo');
    git('config', 'user.email', 'demo@localhost');
    git('config', 'commit.gpgsign', 'false');
    git('add', '-A');
    git('commit', '-q', '-m', 'Demo content');
  } catch {
    // No git: the demo still works, it just cannot list changes.
  }

  process.once('exit', () => {
    try {
      fs.rmSync(root, { recursive: true, force: true });
    } catch {
      // best effort
    }
  });
  return root;
}
