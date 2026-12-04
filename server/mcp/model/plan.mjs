// plan/<YYYY-MM>.md <-> planner items for the server (MCP). Plain-JS port of src/features/planner/model.ts,
// operations.ts and the date helpers of dates.ts, kept identical by server/mcp/model/conformance.test.mjs.
//
// A month file has the roadmap's block structure (`##` sections holding task items), so it is parsed by the
// lossless roadmap model; `## YYYY-MM-DD` sections are days and a trailing ` #<project-slug>` tags an item.
import { assignIds, columnCards, editCard, headingLine, parseRoadmap, serializeRoadmap, toggleCard, trailingTag } from './roadmap.mjs';

/**
 * @typedef {import('./roadmap.mjs').RoadmapDoc} PlanDoc
 * @typedef {import('./roadmap.mjs').RoadmapCard} RoadmapCard
 * @typedef {import('./roadmap.mjs').RoadmapColumn} RoadmapColumn
 * @typedef {{ key: string, month: string, id: string, date: string, title: string, project: string | null, done: boolean }} PlanItem
 * @typedef {{ month: string, id: string }} ItemRef
 */

export const PLAN_DIR = 'plan';

// --- dates ---------------------------------------------------------------------------------------------------

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad = (n, width = 2) => String(n).padStart(width, '0');
const isLeapYear = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
const daysInMonth = (year, month) => (month === 2 ? (isLeapYear(year) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31);

/** `{ year, month, day }` of a valid `YYYY-MM-DD`, otherwise null (also for e.g. `2026-02-30`). @param {string} key */
export function parseDate(key) {
  const m = DATE_RE.exec(key);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

/** @param {string} value */
export const isDateKey = (value) => parseDate(value) !== null;

const toDateKey = ({ year, month, day }) => `${pad(year, 4)}-${pad(month)}-${pad(day)}`;

function mustParse(key) {
  const ymd = parseDate(key);
  if (!ymd) throw new RangeError(`Not a date: ${key}`);
  return ymd;
}

// Howard Hinnant's days_from_civil / civil_from_days.
function toDayNumber({ year, month, day }) {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function fromDayNumber(n) {
  const z = n + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day };
}

/** The local calendar date of `now`. @param {Date} [now] */
export function todayKey(now = new Date()) {
  return toDateKey({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
}

/** @param {string} key @param {number} days */
export function addDays(key, days) {
  return toDateKey(fromDayNumber(toDayNumber(mustParse(key)) + days));
}

/** Whole days from `a` to `b`. @param {string} a @param {string} b */
export function diffDays(a, b) {
  return toDayNumber(mustParse(b)) - toDayNumber(mustParse(a));
}

/** @param {string} key */
export const monthOf = (key) => key.slice(0, 7);

/** @param {string} month @param {number} n */
export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  const index = y * 12 + (m - 1) + n;
  return `${pad(Math.floor(index / 12), 4)}-${pad((index % 12) + 1)}`;
}

/** Every month from the month of `from` to the month of `to`, inclusive. @param {string} from @param {string} to */
export function monthsBetween(from, to) {
  const out = [];
  for (let m = monthOf(from); m <= monthOf(to); m = addMonths(m, 1)) out.push(m);
  return out;
}

// --- model ---------------------------------------------------------------------------------------------------

/** `plan/2026-11.md` @param {string} month */
export const planPath = (month) => `${PLAN_DIR}/${month}.md`;

/** @param {string} markdown @returns {PlanDoc} */
export const parsePlan = (markdown) => parseRoadmap(markdown);
/** @param {PlanDoc} doc */
export const serializePlan = (doc) => serializeRoadmap(doc);

/** A `## YYYY-MM-DD` section. @param {RoadmapColumn} col */
export const isDaySection = (col) => isDateKey(col.title);

const PROJECT_ID = /^[a-z0-9][a-z0-9-]*$/;

/**
 * Splits `Fix login #my-app` into title and project. Only a known project slug counts as a tag.
 * @param {string} text @param {ReadonlySet<string>} slugs
 */
export function splitTag(text, slugs) {
  const m = trailingTag(text, '#', PROJECT_ID);
  if (m && slugs.has(m.id)) return { title: text.slice(0, m.index).trim(), project: m.id };
  return { title: text, project: /** @type {string | null} */ (null) };
}

/** `title #slug`, or just `#slug`. @param {string} title @param {string | null} project */
export function joinTag(title, project) {
  const clean = title.trim();
  return project ? `${clean} #${project}`.trim() : clean;
}

/** Every item of every day section, in file order. @returns {PlanItem[]} */
export function planItems(doc, month, slugs) {
  return doc.columns.filter(isDaySection).flatMap((col) =>
    columnCards(col).map((card) => ({
      key: `${month}/${card.id}`,
      month,
      id: card.id,
      date: col.title,
      ...splitTag(card.title, slugs),
      done: card.done,
    })),
  );
}

// --- operations ----------------------------------------------------------------------------------------------

const BLANK = { kind: 'raw', text: '' };
const isBlankRaw = (b) => b.kind === 'raw' && b.text.trim() === '';
const endsWithBlank = (blocks) => blocks.length > 0 && isBlankRaw(blocks[blocks.length - 1]);

function trimTrailingBlanks(list) {
  const out = [...list];
  const blank = (x) => (typeof x === 'string' ? x.trim() === '' : isBlankRaw(x));
  while (out.length && blank(out[out.length - 1])) out.pop();
  return out;
}

function newCard(text) {
  return { kind: 'card', id: '', title: text.trim(), done: false, details: [], line: '', bullet: '-' };
}

const isDay = (col, date) => col.title === date && isDaySection(col);

function insertionPoint(col, cardIndex) {
  let seen = 0;
  let afterLastCard = -1;
  for (let i = 0; i < col.blocks.length; i++) {
    if (col.blocks[i].kind !== 'card') continue;
    if (seen === cardIndex) return i;
    seen++;
    afterLastCard = i + 1;
  }
  if (afterLastCard >= 0) return afterLastCard;
  let end = col.blocks.length;
  while (end > 0 && isBlankRaw(col.blocks[end - 1])) end--;
  return end;
}

/** The doc with a section for `date` (added in date order when missing) and that section's index. */
function ensureDay(doc, date) {
  const existing = doc.columns.findIndex((c) => isDay(c, date));
  if (existing >= 0) return { doc, index: existing };

  let at = -1;
  let lastDay = -1;
  doc.columns.forEach((col, i) => {
    if (!isDaySection(col)) return;
    if (at < 0 && col.title > date) at = i;
    lastDay = i;
  });
  if (at < 0) at = lastDay >= 0 ? lastDay + 1 : doc.columns.length;
  const atEnd = at === doc.columns.length;

  const empty = doc.preamble.length === 0 && doc.columns.length === 0;
  let preamble = empty ? [`# ${monthOf(date)}`] : doc.preamble;
  const columns = [...doc.columns];
  if (at > 0) {
    const prev = columns[at - 1];
    if (!endsWithBlank(prev.blocks)) columns[at - 1] = { ...prev, blocks: [...prev.blocks, BLANK] };
  } else if (preamble.length > 0 && preamble[preamble.length - 1].trim() !== '') {
    preamble = [...preamble, ''];
  }
  columns.splice(at, 0, { id: '', title: date, heading: headingLine(date), blocks: atEnd ? [] : [BLANK] });
  return { doc: { ...doc, preamble, columns, finalNewline: atEnd ? true : doc.finalNewline }, index: at };
}

/** Removes the day sections in `dates` that have no items and nothing but blank lines left. */
function pruneDays(doc, dates) {
  const keep = (col) => !(dates.has(col.title) && isDaySection(col) && col.blocks.every(isBlankRaw));
  if (doc.columns.every(keep)) return doc;
  const columns = doc.columns.filter(keep);
  const removedLast = !keep(doc.columns[doc.columns.length - 1]);
  if (removedLast && columns.length > 0) {
    const last = columns[columns.length - 1];
    columns[columns.length - 1] = { ...last, blocks: trimTrailingBlanks(last.blocks) };
  }
  const preamble = columns.length === 0 ? trimTrailingBlanks(doc.preamble) : doc.preamble;
  return { ...doc, preamble, columns };
}

/** Inserts cards into `date` so the first becomes the day's `index`-th item (clamped; default: at the end). */
export function putCards(doc, date, cards, index = Number.POSITIVE_INFINITY) {
  if (cards.length === 0) return doc;
  const { doc: withDay, index: col } = ensureDay(doc, date);
  const columns = withDay.columns.map((c, i) => {
    if (i !== col) return c;
    const at = insertionPoint(c, Math.max(0, index));
    return { ...c, blocks: [...c.blocks.slice(0, at), ...cards, ...c.blocks.slice(at)] };
  });
  return assignIds({ ...withDay, columns });
}

/** Removes the items with `ids` and returns them in file order. Days left empty are removed. */
export function takeItems(doc, ids) {
  const wanted = new Set(ids);
  /** @type {RoadmapCard[]} */
  const cards = [];
  const touched = new Set();
  const columns = doc.columns.map((col) => {
    const blocks = col.blocks.filter((b) => {
      if (b.kind !== 'card' || !wanted.has(b.id) || !isDaySection(col)) return true;
      cards.push(b);
      touched.add(col.title);
      return false;
    });
    return blocks.length === col.blocks.length ? col : { ...col, blocks };
  });
  if (cards.length === 0) return { doc, cards };
  return { doc: assignIds(pruneDays({ ...doc, columns }, touched)), cards };
}

/** @param {PlanDoc} doc @param {string} date @param {string} text @param {number} [index] */
export function addItem(doc, date, text, index) {
  return putCards(doc, date, [newCard(text)], index);
}

/** @param {PlanDoc} doc @param {string} id @param {boolean} done */
export const toggleItem = (doc, id, done) => toggleCard(doc, id, done);

/** Replaces the item's text (title plus tag). @param {PlanDoc} doc @param {string} id @param {string} text */
export const setItemText = (doc, id, text) => editCard(doc, id, { title: text });

/** @param {PlanDoc} doc @param {string} id */
export const deleteItem = (doc, id) => takeItems(doc, [id]).doc;

function docOf(docs, month) {
  return docs[month] ?? { eol: '\n', preamble: [], columns: [], finalNewline: true };
}

/**
 * Moves items (possibly from several month files) to `toDate`, keeping their order. Returns only the months
 * that changed.
 * @param {Record<string, PlanDoc>} docs @param {readonly ItemRef[]} refs @param {string} toDate @param {number} [index]
 * @returns {Record<string, PlanDoc>}
 */
export function moveItems(docs, refs, toDate, index) {
  /** @type {Record<string, PlanDoc>} */
  const out = {};
  const cards = [];
  const byMonth = new Map();
  for (const ref of refs) byMonth.set(ref.month, [...(byMonth.get(ref.month) ?? []), ref.id]);
  for (const [month, ids] of byMonth) {
    const taken = takeItems(docOf(docs, month), ids);
    if (taken.cards.length === 0) continue;
    out[month] = taken.doc;
    cards.push(...taken.cards);
  }
  if (cards.length === 0) return {};
  const target = monthOf(toDate);
  out[target] = putCards(out[target] ?? docOf(docs, target), toDate, cards, index);
  return out;
}

/**
 * Sets an item's text and, when `toDate` is another day, moves it there (to the end of that day).
 * @param {Record<string, PlanDoc>} docs @param {ItemRef} ref @param {string} text @param {string} toDate
 * @returns {Record<string, PlanDoc>}
 */
export function updateItem(docs, ref, text, toDate) {
  const doc = docOf(docs, ref.month);
  const days = doc.columns.filter(isDaySection);
  const col = days.find((c) => columnCards(c).some((card) => card.id === ref.id));
  if (!col) return {};
  const position = days.flatMap(columnCards).findIndex((card) => card.id === ref.id);
  const edited = setItemText(doc, ref.id, text);
  if (col.title === toDate) return { [ref.month]: edited };
  const id = edited.columns.filter(isDaySection).flatMap(columnCards)[position].id;
  return moveItems({ ...docs, [ref.month]: edited }, [{ month: ref.month, id }], toDate);
}
