// MCP tools for the day planner (plan/<YYYY-MM>.md, one file per month): plan_get, plan_add_item,
// plan_update_item. Items are addressed by `YYYY-MM/<id>` keys; a trailing `#<project-slug>` ties an item to a project.
import { ToolError } from '../context.mjs';
import { columnCards } from '../model/roadmap.mjs';
import {
  addDays,
  addItem,
  diffDays,
  isDateKey,
  isDaySection,
  joinTag,
  monthOf,
  monthsBetween,
  moveItems,
  parsePlan,
  planItems,
  planPath,
  serializePlan,
  setItemText,
  splitTag,
  takeItems,
  toggleItem,
} from '../model/plan.mjs';
import { dateArg, expectedHashArg, objectSchema, PROJECT_SLUG, READ, requireDate, WRITE } from './common.mjs';

const MAX_RANGE_DAYS = 92;
const textArg = { type: 'string', minLength: 1, maxLength: 300, pattern: '^[^\\r\\n]+$', description: 'Item text (one line), without the #project tag.' };
const itemArg = { type: 'string', pattern: '^\\d{4}-\\d{2}/.+$', maxLength: 400, description: 'Item key from plan_get, e.g. "2026-11/Send invoices#0".' };
const projectFilter = { type: 'string', pattern: PROJECT_SLUG, description: 'Project slug; the item gets its #tag.' };

/** Project slugs that count as plan tags. */
async function slugSet(ctx) {
  return new Set((await ctx.projects()).map((p) => p.slug));
}

/** Items of a set of month texts within [from, to]. */
function itemsIn(texts, from, to, slugs) {
  const out = [];
  for (const [month, text] of Object.entries(texts)) {
    if (text === null) continue;
    for (const item of planItems(parsePlan(text), month, slugs)) {
      if (item.date >= from && item.date <= to) out.push(item);
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** `title #project` for display (a bare `#project` item has an empty title). */
const itemLabel = (i) => [i.title, i.project && `#${i.project}`].filter(Boolean).join(' ');

const itemView = (i) => ({ item: i.key, date: i.date, title: i.title, project: i.project, done: i.done });

/** The day items of a doc, flattened in file order. */
const dayCards = (doc) => doc.columns.filter(isDaySection).flatMap(columnCards);

/** @type {import('../registry.mjs').ToolDef[]} */
export const planTools = [
  {
    name: 'plan_get',
    title: 'Get the plan',
    description:
      'Returns the planner items between `from` and `to` (inclusive, YYYY-MM-DD; default: today and the next 6 days; at most 92 days), grouped by day: item key, title, #project and done. Optional `project` keeps only that project\'s items. Also returns the hash of every month file involved (for expected_hash).',
    inputSchema: objectSchema({ from: dateArg, to: dateArg, project: { type: 'string', pattern: PROJECT_SLUG } }),
    annotations: READ,
    async handler(args, ctx) {
      const today = ctx.today();
      const from = args.from ?? today;
      requireDate(from, 'from', isDateKey);
      const to = args.to ?? addDays(from, 6);
      requireDate(to, 'to', isDateKey);
      if (to < from) throw new ToolError('`to` must not be before `from`.', 'invalid_range');
      if (diffDays(from, to) >= MAX_RANGE_DAYS) throw new ToolError(`The range is limited to ${MAX_RANGE_DAYS} days.`, 'invalid_range');
      const slugs = await slugSet(ctx);
      const texts = {};
      const months = {};
      for (const month of monthsBetween(from, to)) {
        const file = await ctx.readText(planPath(month));
        texts[month] = file?.text ?? null;
        months[month] = { path: planPath(month), exists: Boolean(file), hash: file?.hash ?? ctx.hash('') };
      }
      let items = itemsIn(texts, from, to, slugs);
      if (args.project) items = items.filter((i) => i.project === args.project);
      const days = [];
      for (const item of items) {
        if (days.at(-1)?.date !== item.date) days.push({ date: item.date, items: [] });
        days[days.length - 1].items.push(itemView(item));
      }
      const text = days.length
        ? days
            .map((d) => [`## ${d.date}${d.date === today ? ' (today)' : ''}`, ...d.items.map((i) => `- [${i.done ? 'x' : ' '}] ${itemLabel(i)}  (item: ${i.item})`)].join('\n'))
            .join('\n\n')
        : `No plan items between ${from} and ${to}${args.project ? ` for ${args.project}` : ''}.`;
      return { text: `Plan ${from} to ${to} (today is ${today})\n\n${text}`, data: { from, to, today, days, months } };
    },
  },
  {
    name: 'plan_add_item',
    title: 'Add a plan item',
    description:
      'Adds an item to a day of the planner (plan/<YYYY-MM>.md; the file and the day section are created when missing, days stay in date order). With `project`, the item gets the #project tag, which links it to that project (and to a roadmap card with the same title). Returns the item key.',
    inputSchema: objectSchema(
      { date: dateArg, text: textArg, project: projectFilter, position: { type: 'integer', minimum: 0, maximum: 10000 }, expected_hash: expectedHashArg },
      ['date', 'text'],
    ),
    annotations: WRITE,
    async handler(args, ctx) {
      requireDate(args.date, 'date', isDateKey);
      if (args.project) await ctx.requireProject(args.project);
      const slugs = await slugSet(ctx);
      const month = monthOf(args.date);
      const rel = planPath(month);
      let item;
      const r = await ctx.updateText(
        rel,
        (current) => {
          const doc = addItem(parsePlan(current ?? ''), args.date, joinTag(args.text, args.project ?? null), args.position);
          const day = doc.columns.find((c) => c.title === args.date && isDaySection(c));
          const cards = columnCards(/** @type {any} */ (day));
          const card = cards[Math.min(args.position ?? cards.length - 1, cards.length - 1)];
          item = itemView({ key: `${month}/${card.id}`, date: args.date, ...splitTag(card.title, slugs), done: false });
          return serializePlan(doc);
        },
        { expectedHash: args.expected_hash },
      );
      return {
        text: `Added "${item.title}"${item.project ? ` #${item.project}` : ''} on ${args.date} (item ${item.item}, ${rel} hash ${r.hash}).`,
        data: { item, path: rel, hash: r.hash },
      };
    },
  },
  {
    name: 'plan_update_item',
    title: 'Update a plan item',
    description:
      'Changes one planner item found by its key from plan_get: done, text (keeps the #project tag unless `project` is given; project null removes the tag), date (moves it to the end of that day, also across months), or delete: true. Returns the item with its new key.',
    inputSchema: objectSchema(
      {
        item: itemArg,
        done: { type: 'boolean' },
        text: textArg,
        project: { type: ['string', 'null'], pattern: PROJECT_SLUG },
        date: dateArg,
        delete: { type: 'boolean', description: 'Remove the item.' },
        expected_hash: expectedHashArg,
      },
      ['item'],
    ),
    annotations: { ...WRITE, destructiveHint: true },
    async handler(args, ctx) {
      const slash = args.item.indexOf('/');
      const month = args.item.slice(0, slash);
      const id = args.item.slice(slash + 1);
      if (!isDateKey(`${month}-01`)) throw new ToolError(`"${args.item}" is not an item key (YYYY-MM/<id>).`, 'invalid_argument');
      if (args.date) requireDate(args.date, 'date', isDateKey);
      if (args.project) await ctx.requireProject(args.project);
      const slugs = await slugSet(ctx);
      const source = planPath(month);
      const target = args.date ? planPath(monthOf(args.date)) : source;
      let result;
      const written = await ctx.updateTexts(
        [...new Set([source, target])],
        (current) => {
          if (current[source] === null) throw new ToolError(`${source} does not exist.`, 'not_found');
          let doc = parsePlan(/** @type {string} */ (current[source]));
          const position = dayCards(doc).findIndex((c) => c.id === id);
          if (position < 0) {
            const known = planItems(doc, month, slugs).map((i) => i.key);
            throw new ToolError(`No item "${args.item}". Items in ${month}: ${known.slice(0, 20).join(' | ') || '(none)'}. Call plan_get for current keys.`, 'unknown_item');
          }
          const date = doc.columns.find((c) => isDaySection(c) && columnCards(c).some((k) => k.id === id)).title;
          if (args.delete) {
            result = { deleted: true, item: args.item };
            return { [source]: serializePlan(takeItems(doc, [id]).doc) };
          }
          const cardId = () => dayCards(doc)[position].id;
          if (args.done !== undefined) doc = toggleItem(doc, cardId(), args.done);
          if (args.text !== undefined || args.project !== undefined) {
            const split = splitTag(dayCards(doc)[position].title, slugs);
            doc = setItemText(doc, cardId(), joinTag(args.text ?? split.title, args.project !== undefined ? args.project : split.project));
          }
          /** @type {Record<string, string>} */
          const out = { [source]: serializePlan(doc) };
          let finalMonth = month;
          let finalDoc = doc;
          let finalCard = dayCards(doc)[position];
          let finalDate = date;
          if (args.date && args.date !== date) {
            const docs = { [month]: doc };
            const targetMonth = monthOf(args.date);
            if (targetMonth !== month) docs[targetMonth] = parsePlan(current[target] ?? '');
            const moved = moveItems(docs, [{ month, id: cardId() }], args.date);
            for (const [m, d] of Object.entries(moved)) out[planPath(m)] = serializePlan(d);
            finalMonth = targetMonth;
            finalDoc = moved[targetMonth];
            finalDate = args.date;
            finalCard = columnCards(finalDoc.columns.find((c) => c.title === args.date && isDaySection(c))).at(-1);
          }
          result = itemView({ key: `${finalMonth}/${finalCard.id}`, date: finalDate, ...splitTag(finalCard.title, slugs), done: finalCard.done });
          return out;
        },
        { expectedHashes: { [source]: args.expected_hash } },
      );
      const hashes = Object.fromEntries(Object.entries(written).map(([p, w]) => [p, w.hash]));
      if (result.deleted) return { text: `Deleted plan item ${args.item}.`, data: { deleted: true, item: args.item, hashes } };
      return {
        text: `Plan item is now "${result.title}"${result.project ? ` #${result.project}` : ''} on ${result.date}${result.done ? ' (done)' : ''}, key ${result.item}.`,
        data: { item: result, hashes },
      };
    },
  },
];
