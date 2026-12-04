// @ts-check
// lessons.json (LessonsFile): rules learned from reviews and results. Agents may only propose lessons; a person
// accepts (activates) or retires them. Accepting a lesson that supersedes an active one retires the old one.

/** @import { Lesson, LessonInput, LessonPatch, LessonResult, LessonsFile, LessonStatus } from './types.mjs' */

import { isDateString, isPlainObject, mergeJsonText, parseJsonObject, serializeJson, text, withKnown } from './json.mjs';
import { refuse } from './result.mjs';

/** @type {readonly LessonStatus[]} */
export const LESSON_STATUSES = Object.freeze(['proposed', 'active', 'retired']);
const LESSONS_KEYS = Object.freeze(['schema', 'lessons']);

/**
 * An empty lessons file.
 * @returns {LessonsFile}
 */
export function emptyLessons() {
  return { schema: 1, lessons: [] };
}

/**
 * @param {unknown} value
 * @returns {Lesson | null}
 */
function parseLesson(value) {
  if (!isPlainObject(value)) return null;
  const id = text(value.id);
  const body = text(value.text);
  if (!id || !body) return null;
  const { status, date } = value;
  return withKnown(value, {
    id,
    text: body,
    area: text(value.area),
    status: isLessonStatus(status) ? status : /** @type {LessonStatus} */ ('proposed'),
    date: isDateString(date) ? date : '',
    source: text(value.source),
    supersedes: text(value.supersedes),
  });
}

/**
 * @param {unknown} value
 * @returns {value is LessonStatus}
 */
export function isLessonStatus(value) {
  return typeof value === 'string' && /** @type {readonly string[]} */ (LESSON_STATUSES).includes(value);
}

/**
 * Parses lessons.json. Returns null (never throws) when the text is not a JSON object. Lessons need an id and text;
 * a repeated id keeps its first entry; an invalid status becomes 'proposed' (it needs a person again).
 * @param {string} textValue
 * @returns {LessonsFile | null}
 */
export function parseLessons(textValue) {
  const data = parseJsonObject(textValue);
  if (!data) return null;
  const { lessons } = data;
  /** @type {Lesson[]} */
  const list = [];
  const seen = new Set();
  for (const entry of Array.isArray(lessons) ? lessons : []) {
    const lesson = parseLesson(entry);
    if (!lesson || seen.has(lesson.id)) continue;
    seen.add(lesson.id);
    list.push(lesson);
  }
  return withKnown(data, { schema: /** @type {const} */ (1), lessons: list });
}

/**
 * @param {LessonsFile} file
 * @returns {string}
 */
export function serializeLessons(file) {
  return serializeJson({ ...file, schema: 1 });
}

/**
 * The text to write for `next`, merged into the lessons.json read from disk so unknown keys survive.
 * @param {string | null | undefined} existingText
 * @param {LessonsFile} next
 * @returns {string}
 */
export function mergeLessonsText(existingText, next) {
  return mergeJsonText(existingText, next, parseLessons, LESSONS_KEYS);
}

/**
 * The next free lesson id, "l-<n>".
 * @param {LessonsFile} file
 * @returns {string}
 */
export function nextLessonId(file) {
  let max = 0;
  for (const l of file.lessons) {
    const m = /^l-(\d+)$/.exec(l.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `l-${max + 1}`;
}

/**
 * Active lessons, optionally of one area (compared without case and surrounding spaces), in file order.
 * @param {LessonsFile | null | undefined} file
 * @param {string} [area]
 * @returns {Lesson[]}
 */
export function activeLessons(file, area) {
  const want = area?.trim().toLowerCase();
  return (file?.lessons ?? []).filter(
    (l) => l.status === 'active' && (!want || (l.area ?? '').trim().toLowerCase() === want),
  );
}

/**
 * @param {LessonsFile} file
 * @param {string} id
 * @param {(lesson: Lesson) => Lesson} fn
 * @returns {LessonResult}
 */
function changeLesson(file, id, fn) {
  const current = file.lessons.find((l) => l.id === id);
  if (!current) return refuse('unknown_lesson', `There is no lesson "${id}".`);
  const lesson = fn(current);
  return { ok: true, lesson, file: { ...file, lessons: file.lessons.map((l) => (l.id === id ? lesson : l)) } };
}

/**
 * Adds a lesson with status `proposed` (the only status agents can create). Refusals: invalid_lesson (empty text),
 * unknown_lesson (`supersedes` names no lesson).
 * @param {LessonsFile} file
 * @param {LessonInput} input
 * @returns {LessonResult}
 */
export function proposeLesson(file, { text: body, area, source, supersedes, today }) {
  const t = body?.trim();
  if (!t) return refuse('invalid_lesson', 'A lesson needs text: the rule, in one or two sentences.');
  if (supersedes && !file.lessons.some((l) => l.id === supersedes)) {
    return refuse('unknown_lesson', `The lesson to supersede, "${supersedes}", does not exist.`);
  }
  /** @type {Lesson} */
  const lesson = { id: nextLessonId(file), text: t, status: 'proposed', date: today };
  if (area?.trim()) lesson.area = area.trim();
  if (source?.trim()) lesson.source = source.trim();
  if (supersedes) lesson.supersedes = supersedes;
  return { ok: true, lesson, file: { ...file, lessons: [...file.lessons, lesson] } };
}

/**
 * Activates a lesson (a person's action). When it supersedes an active lesson, that one is retired.
 * @param {LessonsFile} file
 * @param {string} id
 * @returns {LessonResult}
 */
export function acceptLesson(file, id) {
  const result = changeLesson(file, id, (l) => ({ ...l, status: 'active' }));
  if (!result.ok) return result;
  const old = result.lesson.supersedes;
  if (!old) return result;
  return {
    ...result,
    file: {
      ...result.file,
      lessons: result.file.lessons.map((l) => (l.id === old && l.status === 'active' ? { ...l, status: 'retired' } : l)),
    },
  };
}

/**
 * Retires a lesson (a person's action).
 * @param {LessonsFile} file
 * @param {string} id
 * @returns {LessonResult}
 */
export function retireLesson(file, id) {
  return changeLesson(file, id, (l) => ({ ...l, status: 'retired' }));
}

/**
 * Edits a lesson's text, area, source or supersedes (status changes go through accept / retire).
 * @param {LessonsFile} file
 * @param {string} id
 * @param {LessonPatch} patch
 * @returns {LessonResult}
 */
export function updateLesson(file, id, patch) {
  if (patch.text !== undefined && !patch.text.trim()) return refuse('invalid_lesson', 'A lesson needs text.');
  if (patch.supersedes) {
    if (patch.supersedes === id) return refuse('invalid_lesson', 'A lesson cannot supersede itself.');
    if (!file.lessons.some((l) => l.id === patch.supersedes)) {
      return refuse('unknown_lesson', `The lesson to supersede, "${patch.supersedes}", does not exist.`);
    }
  }
  return changeLesson(file, id, (l) => {
    /** @type {Record<string, unknown>} */
    const next = { ...l };
    if (patch.text !== undefined) next.text = patch.text.trim();
    for (const key of /** @type {const} */ (['area', 'source', 'supersedes'])) {
      const value = patch[key];
      if (value === undefined) continue;
      if (value && value.trim()) next[key] = value.trim();
      else delete next[key];
    }
    return /** @type {Lesson} */ (/** @type {unknown} */ (next));
  });
}

/**
 * Removes a lesson (no-op for an unknown id).
 * @param {LessonsFile} file
 * @param {string} id
 * @returns {LessonsFile}
 */
export function removeLesson(file, id) {
  return { ...file, lessons: file.lessons.filter((l) => l.id !== id) };
}
