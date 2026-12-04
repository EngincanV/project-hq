// MCP tools for a project's roadmap board (projects/<slug>/roadmap.md): roadmap_get, roadmap_add_card,
// roadmap_update_card. Edits go through the lossless model (model/roadmap.mjs): only the touched card's lines change.
import { ToolError } from '../context.mjs';
import {
  addCard,
  columnCards,
  detailsToText,
  editCard,
  joinMilestone,
  moveCard,
  parseRoadmap,
  serializeRoadmap,
  splitMilestone,
  starterRoadmap,
  textToDetails,
  toggleCard,
} from '../model/roadmap.mjs';
import { STARTER } from '../model/projects.mjs';
import { expectedHashArg, milestoneIds, objectSchema, projectArg, READ, roadmapPath, WRITE } from './common.mjs';

const titleArg = { type: 'string', minLength: 1, maxLength: 300, pattern: '^[^\\r\\n]+$', description: 'Card title (one line), without the @milestone tag.' };
const milestoneArg = { type: 'string', pattern: '^[a-z0-9][a-z0-9._-]*$', maxLength: 60, description: 'A milestone id of the project (see project_get).' };
const columnArg = { type: 'string', minLength: 1, maxLength: 200, description: 'Column title (e.g. "Next") or column id from roadmap_get.' };

/** The card as tools report it. */
function cardView(card, col, ids) {
  const { title, milestone } = splitMilestone(card.title, ids);
  return { id: card.id, column: col.title, title, milestone, done: card.done, details: detailsToText(card.details) };
}

/** The board as data plus a compact Markdown rendering with ids. */
function boardView(doc, ids) {
  const columns = doc.columns.map((col) => ({ id: col.id, title: col.title, cards: columnCards(col).map((c) => cardView(c, col, ids)) }));
  const text = columns
    .map((col) => {
      const cards = col.cards.map((c) => {
        const detail = c.details ? `\n    ${c.details.split('\n').join('\n    ')}` : '';
        return `- [${c.done ? 'x' : ' '}] ${c.title}${c.milestone ? ` @${c.milestone}` : ''}  (id: ${c.id})${detail}`;
      });
      return [`## ${col.title}  (column id: ${col.id})`, ...(cards.length ? cards : ['(no cards)'])].join('\n');
    })
    .join('\n\n');
  return { columns, text };
}

/** Finds a column by id, then by title (case-insensitive). */
function findColumn(doc, wanted) {
  const byId = doc.columns.find((c) => c.id === wanted);
  if (byId) return byId;
  const lower = wanted.trim().toLowerCase();
  const byTitle = doc.columns.find((c) => c.title.toLowerCase() === lower);
  if (byTitle) return byTitle;
  throw new ToolError(`No column "${wanted}". Columns: ${doc.columns.map((c) => `"${c.title}"`).join(', ') || '(none)'}.`, 'unknown_column');
}

/** Position of a card: column index and index among the column's cards. */
function locate(doc, cardId) {
  for (let ci = 0; ci < doc.columns.length; ci++) {
    const index = columnCards(doc.columns[ci]).findIndex((c) => c.id === cardId);
    if (index >= 0) return { ci, index };
  }
  return null;
}

const cardAt = (doc, ci, index) => columnCards(doc.columns[ci])[index];

function requireMilestone(milestone, ids, project) {
  if (milestone && !ids.has(milestone)) {
    throw new ToolError(`"${milestone}" is not a milestone of ${project}. Milestones: ${[...ids].join(', ') || '(none; add one with project_update)'}.`, 'unknown_milestone');
  }
}

/** @type {import('../registry.mjs').ToolDef[]} */
export const roadmapTools = [
  {
    name: 'roadmap_get',
    title: 'Get a roadmap',
    description:
      'Returns a project\'s roadmap board from roadmap.md: columns (## headings) with their cards (task items): id, title, @milestone, done and details. Card ids look like "Title#0" and change when the title changes. Also returns the file hash for expected_hash.',
    inputSchema: objectSchema({ project: projectArg }, ['project']),
    annotations: READ,
    async handler({ project }, ctx) {
      const p = await ctx.requireProject(project);
      const file = await ctx.readText(roadmapPath(project));
      if (!file) return { text: `${project} has no roadmap.md yet; roadmap_add_card creates one.`, data: { project, exists: false, columns: [], hash: ctx.hash('') } };
      const ids = milestoneIds(p.meta);
      const view = boardView(parseRoadmap(file.text), ids);
      return {
        text: `Roadmap of ${project} (hash ${file.hash})\n\n${view.text}`,
        data: { project, exists: true, columns: view.columns, milestones: p.meta.milestones ?? [], hash: file.hash },
      };
    },
  },
  {
    name: 'roadmap_add_card',
    title: 'Add a roadmap card',
    description:
      'Adds a card to a column of a project\'s roadmap (at the end, or at `position`, 0 = top). Optional details (Markdown, stored as indented lines) and milestone (adds the @tag). Creates a starter roadmap.md (Now / Next / Later) when the project has none. Returns the new card and the file hash.',
    inputSchema: objectSchema(
      {
        project: projectArg,
        column: columnArg,
        title: titleArg,
        details: { type: 'string', maxLength: 20000 },
        milestone: milestoneArg,
        position: { type: 'integer', minimum: 0, maximum: 100000 },
        expected_hash: expectedHashArg,
      },
      ['project', 'column', 'title'],
    ),
    annotations: WRITE,
    async handler(args, ctx) {
      const p = await ctx.requireProject(args.project);
      const ids = milestoneIds(p.meta);
      requireMilestone(args.milestone, ids, args.project);
      let card;
      const r = await ctx.updateText(
        roadmapPath(args.project),
        (current) => {
          let doc = parseRoadmap(current ?? starterRoadmap(STARTER));
          const col = findColumn(doc, args.column);
          const ci = doc.columns.indexOf(col);
          doc = addCard(doc, col.id, joinMilestone(args.title, args.milestone ?? null));
          let index = columnCards(doc.columns[ci]).length - 1;
          if (args.details?.trim()) doc = editCard(doc, cardAt(doc, ci, index).id, { details: textToDetails(args.details) });
          if (args.position !== undefined) {
            doc = moveCard(doc, cardAt(doc, ci, index).id, doc.columns[ci].id, args.position);
            index = Math.min(args.position, columnCards(doc.columns[ci]).length - 1);
          }
          card = cardView(cardAt(doc, ci, index), doc.columns[ci], ids);
          return serializeRoadmap(doc);
        },
        { expectedHash: args.expected_hash },
      );
      return {
        text: `Added "${card.title}" to ${card.column} in ${args.project} (card id ${card.id}, file hash ${r.hash}).`,
        data: { project: args.project, card, hash: r.hash, createdFile: r.created },
      };
    },
  },
  {
    name: 'roadmap_update_card',
    title: 'Update a roadmap card',
    description:
      'Changes one roadmap card, found by its id from roadmap_get: title (keeps its milestone unless `milestone` is given), details (replaces them; "" clears), done, milestone (an id, or null to remove the tag), and moves it to another `column` and/or `position` (0 = top). Returns the card with its new id.',
    inputSchema: objectSchema(
      {
        project: projectArg,
        card: { type: 'string', minLength: 1, maxLength: 400, description: 'Card id from roadmap_get, e.g. "Daily challenge mode @v1.5#0".' },
        title: titleArg,
        details: { type: 'string', maxLength: 20000 },
        done: { type: 'boolean' },
        milestone: { type: ['string', 'null'], pattern: '^[a-z0-9][a-z0-9._-]*$', maxLength: 60 },
        column: columnArg,
        position: { type: 'integer', minimum: 0, maximum: 100000 },
        expected_hash: expectedHashArg,
      },
      ['project', 'card'],
    ),
    annotations: { ...WRITE, idempotentHint: true },
    async handler(args, ctx) {
      const p = await ctx.requireProject(args.project);
      const ids = milestoneIds(p.meta);
      requireMilestone(args.milestone, ids, args.project);
      let card;
      const r = await ctx.updateText(
        roadmapPath(args.project),
        (current) => {
          let doc = parseRoadmap(/** @type {string} */ (current));
          const at = locate(doc, args.card);
          if (!at) {
            const known = doc.columns.flatMap((c) => columnCards(c).map((k) => k.id));
            throw new ToolError(`No card "${args.card}" in ${args.project}'s roadmap (ids change when a title changes). Some card ids: ${known.slice(0, 15).join(' | ') || '(none)'}. Call roadmap_get for the current ids.`, 'unknown_card');
          }
          let { ci, index } = at;
          const id = () => cardAt(doc, ci, index).id;
          if (args.done !== undefined) doc = toggleCard(doc, id(), args.done);
          if (args.details !== undefined) doc = editCard(doc, id(), { details: textToDetails(args.details) });
          if (args.title !== undefined || args.milestone !== undefined) {
            const split = splitMilestone(cardAt(doc, ci, index).title, ids);
            const plain = args.title !== undefined ? args.title.trim() : split.title;
            const milestone = args.milestone !== undefined ? args.milestone : split.milestone;
            if (!milestone && splitMilestone(plain, ids).milestone) {
              throw new ToolError(`The title "${plain}" ends with another milestone tag; removing the last tag would move the card to that milestone. Change the title too.`, 'ambiguous_milestone');
            }
            doc = editCard(doc, id(), { title: joinMilestone(plain, milestone) });
          }
          if (args.column !== undefined || args.position !== undefined) {
            const target = args.column !== undefined ? findColumn(doc, args.column) : doc.columns[ci];
            const ti = doc.columns.indexOf(target);
            const wanted = args.position ?? (ti === ci ? index : Number.MAX_SAFE_INTEGER);
            doc = moveCard(doc, id(), target.id, wanted);
            ci = ti;
            index = Math.min(wanted, columnCards(doc.columns[ci]).length - 1);
          }
          card = cardView(cardAt(doc, ci, index), doc.columns[ci], ids);
          return serializeRoadmap(doc);
        },
        { mustExist: true, expectedHash: args.expected_hash },
      );
      return {
        text: r.changed ? `Updated card in ${args.project}: now "${card.title}" in ${card.column}${card.done ? ' (done)' : ''}, id ${card.id}. File hash ${r.hash}.` : `Nothing changed (card ${card.id}).`,
        data: { project: args.project, card, hash: r.hash, changed: r.changed },
      };
    },
  },
];
