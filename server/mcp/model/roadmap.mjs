// roadmap.md <-> board model for the server (MCP). Plain-JS port of src/features/roadmap/model.ts and the card
// operations of operations.ts, kept identical by server/mcp/model/conformance.test.mjs.
//
// The model keeps every line it does not understand verbatim (preamble, paragraphs, plain bullets, deeper
// headings, blank lines), so `serializeRoadmap(parseRoadmap(x)) === x` and editing one card only rewrites that
// card's lines. Cards and columns remember their original line and reuse it while unchanged.

/**
 * @typedef {{ kind: 'card', id: string, title: string, done: boolean, details: string[], line: string, bullet: string }} RoadmapCard
 * @typedef {{ kind: 'raw', text: string }} RawLine
 * @typedef {RoadmapCard | RawLine} RoadmapBlock
 * @typedef {{ id: string, title: string, heading: string, blocks: RoadmapBlock[] }} RoadmapColumn
 * @typedef {{ eol: '\n' | '\r\n', preamble: string[], columns: RoadmapColumn[], finalNewline: boolean }} RoadmapDoc
 */

const isSpaceOrTab = (/** @type {string | undefined} */ c) => c === ' ' || c === '\t';

/**
 * What `/^ {0,3}##(?:[ \t]+(.*?))?[ \t]*$/` matches (`[line, title]` or null), as a linear scan: the regex is
 * quadratic on a heading line with a long run of spaces, and roadmap / plan files come from anyone who can write
 * them. @param {string} line
 */
function matchHeading(line) {
  let i = 0;
  while (i < 3 && line[i] === ' ') i++;
  if (line[i] !== '#' || line[i + 1] !== '#') return null;
  const rest = line.slice(i + 2);
  if (rest === '') return [line, undefined];
  if (!isSpaceOrTab(rest[0])) return null;
  let a = 0;
  while (a < rest.length && isSpaceOrTab(rest[a])) a++;
  let b = rest.length;
  while (b > a && isSpaceOrTab(rest[b - 1])) b--;
  const title = rest.slice(a, b);
  return /[\r\n\u2028\u2029]/.test(title) ? null : [line, title];
}

/** `text` without a closing `[ \t]+#+` at its end (linear; same result as `.replace(/[ \t]+#+$/, '')`). @param {string} text */
function stripClosingHashes(text) {
  let j = text.length;
  while (j > 0 && text[j - 1] === '#') j--;
  if (j === text.length) return text;
  let k = j;
  while (k > 0 && isSpaceOrTab(text[k - 1])) k--;
  return k < j ? text.slice(0, k) : text;
}

/**
 * The trailing `<sigil><id>` tag of a title (`#my-app`, `@v1.5`) after blanks or at the start, as `{index, id}`
 * where `index` is where the blanks before it begin (what `/(?:^|[ \t]+)<sigil>(<id>)$/` gives), or null. Linear:
 * the sigil cannot appear in an id, so only its last occurrence can start the tag.
 * @param {string} text @param {string} sigil @param {RegExp} idRule anchored rule for the id
 */
export function trailingTag(text, sigil, idRule) {
  const at = text.lastIndexOf(sigil);
  if (at < 0) return null;
  const id = text.slice(at + 1);
  if (!idRule.test(id)) return null;
  if (at > 0 && !isSpaceOrTab(text[at - 1])) return null;
  let index = at;
  while (index > 0 && isSpaceOrTab(text[index - 1])) index--;
  return { index, id };
}
const TASK = /^( {0,3}[-*+])[ \t]+\[([ xX])\](?:[ \t]+(.*))?$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

function headingTitle(match) {
  // `## Title ##` closing hashes are not part of the title.
  return stripClosingHashes(match[1] ?? '').replace(/^#+$/, '').trim();
}

const isBlank = (line) => line.trim() === '';
const isIndented = (line) => /^[ \t]/.test(line) && !isBlank(line);
const isBlankRaw = (b) => b.kind === 'raw' && b.text.trim() === '';

/** @param {{ bullet: string, done: boolean, title: string }} card */
export function cardLine(card) {
  return `${card.bullet} [${card.done ? 'x' : ' '}] ${card.title}`.trimEnd();
}

/** @param {string} title */
export function headingLine(title) {
  return `## ${title}`.trimEnd();
}

/**
 * Gives every column and card an id derived from its title (`title#n` for the n-th duplicate).
 * @param {RoadmapDoc} doc @returns {RoadmapDoc}
 */
export function assignIds(doc) {
  const colSeen = new Map();
  const cardSeen = new Map();
  const next = (seen, key) => {
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    return `${key}#${n}`;
  };
  return {
    ...doc,
    columns: doc.columns.map((col) => ({
      ...col,
      id: next(colSeen, col.title),
      blocks: col.blocks.map((b) => (b.kind === 'card' ? { ...b, id: next(cardSeen, b.title) } : b)),
    })),
  };
}

/** @param {string} markdown @returns {RoadmapDoc} */
export function parseRoadmap(markdown) {
  const eol = markdown.includes('\r\n') ? '\r\n' : '\n';
  const lines = markdown === '' ? [] : markdown.split(/\r?\n/);
  const finalNewline = markdown === '' || lines[lines.length - 1] === '';
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();

  /** @type {string[]} */
  const preamble = [];
  /** @type {RoadmapColumn[]} */
  const columns = [];
  /** @type {string | null} */
  let fence = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const column = columns[columns.length - 1];

    const fenceMatch = line.match(FENCE);
    if (fence !== null || fenceMatch) {
      if (fence === null) fence = /** @type {RegExpMatchArray} */ (fenceMatch)[1];
      else if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length) fence = null;
      if (column) column.blocks.push({ kind: 'raw', text: line });
      else preamble.push(line);
      continue;
    }

    const heading = matchHeading(line);
    if (heading) {
      columns.push({ id: '', title: headingTitle(heading), heading: line, blocks: [] });
      continue;
    }

    if (!column) {
      preamble.push(line);
      continue;
    }

    const task = line.match(TASK);
    if (!task) {
      column.blocks.push({ kind: 'raw', text: line });
      continue;
    }

    // Continuation: indented lines, and blank lines that are followed by more indented lines.
    const details = [];
    let j = i + 1;
    while (j < lines.length) {
      if (isIndented(lines[j])) {
        details.push(lines[j]);
        j++;
        continue;
      }
      let k = j;
      while (k < lines.length && isBlank(lines[k])) k++;
      if (k > j && k < lines.length && isIndented(lines[k])) {
        details.push(...lines.slice(j, k));
        j = k;
        continue;
      }
      break;
    }
    column.blocks.push({
      kind: 'card',
      id: '',
      title: (task[3] ?? '').trim(),
      done: task[2] !== ' ',
      details,
      line,
      bullet: task[1],
    });
    i = j - 1;
  }

  return assignIds({ eol, preamble, columns, finalNewline });
}

function cardOutput(card) {
  const original = card.line.match(TASK);
  const unchanged = original && (original[3] ?? '').trim() === card.title && (original[2] !== ' ') === card.done;
  return unchanged ? card.line : cardLine(card);
}

function headingOutput(col) {
  const original = matchHeading(col.heading);
  return original && headingTitle(original) === col.title ? col.heading : headingLine(col.title);
}

/** @param {RoadmapDoc} doc @returns {string} */
export function serializeRoadmap(doc) {
  const out = [...doc.preamble];
  for (const col of doc.columns) {
    out.push(headingOutput(col));
    for (const block of col.blocks) {
      if (block.kind === 'raw') out.push(block.text);
      else out.push(cardOutput(block), ...block.details);
    }
  }
  if (out.length === 0) return '';
  return out.join(doc.eol) + (doc.finalNewline ? doc.eol : '');
}

/** @param {RoadmapColumn} col @returns {RoadmapCard[]} */
export function columnCards(col) {
  return /** @type {RoadmapCard[]} */ (col.blocks.filter((b) => b.kind === 'card'));
}

/** Details as plain text: common indentation removed. @param {string[]} details */
export function detailsToText(details) {
  const indents = details.filter((l) => !isBlank(l)).map((l) => /** @type {RegExpMatchArray} */ (l.match(/^[ \t]*/))[0].length);
  const cut = indents.length ? Math.min(...indents) : 0;
  return details.map((l) => (isBlank(l) ? '' : l.slice(cut))).join('\n');
}

/** Text back to detail lines, indented two spaces. Leading and trailing blank lines are dropped. @param {string} text */
export function textToDetails(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trimEnd());
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  while (lines.length && lines[0] === '') lines.shift();
  return lines.map((l) => (l === '' ? '' : `  ${l}`));
}

/** The text of a new roadmap file with three columns and one starter card (English starter text). */
export function starterRoadmap({ roadmapTitle = 'Roadmap', columns = ['Now', 'Next', 'Later'], firstItem = 'Add your first roadmap item' } = {}) {
  const [now, next, later] = columns;
  return `# ${roadmapTitle}\n\n## ${now}\n- [ ] ${firstItem}\n\n## ${next}\n\n## ${later}\n`;
}

// --- milestone tags (port of src/features/project-shared/milestones.ts) ---------------------------------

const MILESTONE_ID = /^[a-z0-9][a-z0-9._-]*$/;

/**
 * Splits `Daily challenge @v1.5` into the title without the tag and the milestone id. Only a known id counts.
 * @param {string} text @param {ReadonlySet<string>} ids
 * @returns {{ title: string, milestone: string | null }}
 */
export function splitMilestone(text, ids) {
  const m = trailingTag(text, '@', MILESTONE_ID);
  if (m && ids.has(m.id)) return { title: text.slice(0, m.index).trim(), milestone: m.id };
  return { title: text, milestone: null };
}

/** @param {string} title @param {string | null} milestone */
export function joinMilestone(title, milestone) {
  const clean = title.trim();
  return milestone ? `${clean} @${milestone}`.trim() : clean;
}

// --- card operations (port of src/features/roadmap/operations.ts) ----------------------------------------

function mapColumn(doc, columnId, fn) {
  return assignIds({ ...doc, columns: doc.columns.map((c) => (c.id === columnId ? fn(c) : c)) });
}

function findCard(doc, cardId) {
  for (const col of doc.columns) {
    const index = col.blocks.findIndex((b) => b.kind === 'card' && b.id === cardId);
    if (index >= 0) return { col, index };
  }
  return null;
}

function mapCard(doc, cardId, fn) {
  return assignIds({
    ...doc,
    columns: doc.columns.map((col) => ({
      ...col,
      blocks: col.blocks.map((b) => (b.kind === 'card' && b.id === cardId ? fn(b) : b)),
    })),
  });
}

/** Block index where a card that should become the `cardIndex`-th card goes. */
function insertionPoint(col, cardIndex) {
  let seen = 0;
  let afterLastCard = -1;
  for (let i = 0; i < col.blocks.length; i++) {
    const block = col.blocks[i];
    if (block.kind !== 'card') continue;
    if (seen === cardIndex) return i;
    seen++;
    afterLastCard = i + 1;
  }
  if (afterLastCard >= 0) return afterLastCard;
  let end = col.blocks.length;
  while (end > 0 && isBlankRaw(col.blocks[end - 1])) end--;
  return end;
}

/** @param {string} title @returns {RoadmapCard} */
export function newCard(title) {
  return { kind: 'card', id: '', title: title.trim(), done: false, details: [], line: '', bullet: '-' };
}

/** @param {RoadmapDoc} doc @param {string} columnId @param {string} title @returns {RoadmapDoc} */
export function addCard(doc, columnId, title) {
  return mapColumn(doc, columnId, (col) => {
    const at = insertionPoint(col, Number.POSITIVE_INFINITY);
    return { ...col, blocks: [...col.blocks.slice(0, at), newCard(title), ...col.blocks.slice(at)] };
  });
}

/** @param {RoadmapDoc} doc @param {string} cardId @param {{ title?: string, details?: string[] }} patch */
export function editCard(doc, cardId, patch) {
  return mapCard(doc, cardId, (card) => ({
    ...card,
    ...(patch.title !== undefined && { title: patch.title.trim() }),
    ...(patch.details !== undefined && { details: patch.details }),
  }));
}

/** @param {RoadmapDoc} doc @param {string} cardId @param {boolean} [done] */
export function toggleCard(doc, cardId, done) {
  return mapCard(doc, cardId, (card) => ({ ...card, done: done ?? !card.done }));
}

/** @param {RoadmapDoc} doc @param {string} cardId */
export function deleteCard(doc, cardId) {
  return assignIds({
    ...doc,
    columns: doc.columns.map((col) => ({
      ...col,
      blocks: col.blocks.filter((b) => !(b.kind === 'card' && b.id === cardId)),
    })),
  });
}

/**
 * Moves a card to `toColumnId` so that it becomes that column's `toIndex`-th card (clamped).
 * @param {RoadmapDoc} doc @param {string} cardId @param {string} toColumnId @param {number} toIndex
 */
export function moveCard(doc, cardId, toColumnId, toIndex) {
  const found = findCard(doc, cardId);
  if (!found || !doc.columns.some((c) => c.id === toColumnId)) return doc;
  const card = found.col.blocks[found.index];
  const columns = doc.columns.map((col) => {
    let blocks = col === found.col ? col.blocks.filter((_, i) => i !== found.index) : col.blocks;
    if (col.id === toColumnId) {
      const at = insertionPoint({ ...col, blocks }, Math.max(0, toIndex));
      blocks = [...blocks.slice(0, at), card, ...blocks.slice(at)];
    }
    return blocks === col.blocks ? col : { ...col, blocks };
  });
  return assignIds({ ...doc, columns });
}

/**
 * Sets (or with null, clears) the card's trailing `@<milestone>` tag. `ids` are the project's milestone ids.
 * Clearing is refused (the doc is returned as is) when it would expose another known tag at the end of the title.
 * @param {RoadmapDoc} doc @param {string} cardId @param {string | null} milestone @param {ReadonlySet<string>} ids
 */
export function setCardMilestone(doc, cardId, milestone, ids) {
  const found = findCard(doc, cardId);
  const card = found?.col.blocks[found.index];
  if (!card || card.kind !== 'card') return doc;
  const plain = splitMilestone(card.title, ids).title;
  if (!milestone && splitMilestone(plain, ids).milestone) return doc;
  return mapCard(doc, cardId, (c) => ({ ...c, title: joinMilestone(plain, milestone) }));
}
