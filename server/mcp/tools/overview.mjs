// MCP tool hq_overview: one call that orients a model in the whole content folder (projects, notes, open roadmap
// cards, the next 7 days of the plan, Studio presence and unpublished changes). Also used by the hq:// resources.
import { columnCards, parseRoadmap, splitMilestone } from '../model/roadmap.mjs';
import { addDays, monthsBetween, parsePlan, planItems, planPath } from '../model/plan.mjs';
import { notesDir, projectPath } from '../model/projects.mjs';
import { milestoneIds, objectSchema, READ, roadmapPath } from './common.mjs';
import { studioCounts } from './studio-overview.mjs';

const OPEN_CARDS_SHOWN = 5;
/** Caps that keep the overview compact on large content folders (D14); the text says how to get the rest. */
export const OVERVIEW_CAPS = { projects: 40, planItems: 60, changes: 30 };

/**
 * The overview data. @param {import('../context.mjs').ToolContext} ctx
 * @param {{ only?: string }} [opts] limit to one project
 */
export async function buildOverview(ctx, opts = {}) {
  const today = ctx.today();
  const to = addDays(today, 6);
  const all = await ctx.projects();
  const list = opts.only ? all.filter((p) => p.slug === opts.only) : all;
  const slugs = new Set(all.map((p) => p.slug));
  const files = await ctx.list('projects');

  const projects = [];
  for (const p of list) {
    const notes = files.filter((f) => f.startsWith(notesDir(p.slug) + '/') && f.endsWith('.md') && f.split('/').length === 4).length;
    const roadmap = await ctx.readText(roadmapPath(p.slug));
    const ids = milestoneIds(p.meta);
    let roadmapInfo = null;
    if (roadmap) {
      const doc = parseRoadmap(roadmap.text);
      const cards = doc.columns.flatMap((col) => columnCards(col).map((c) => ({ col: col.title, c })));
      const open = cards.filter((x) => !x.c.done);
      roadmapInfo = {
        columns: doc.columns.map((col) => ({ title: col.title, open: columnCards(col).filter((c) => !c.done).length, done: columnCards(col).filter((c) => c.done).length })),
        openCards: open.length,
        doneCards: cards.length - open.length,
        firstOpen: open.slice(0, OPEN_CARDS_SHOWN).map((x) => ({ column: x.col, id: x.c.id, ...splitMilestone(x.c.title, ids) })),
      };
    }
    const activeMilestone = (p.meta.milestones ?? [])
      .filter((m) => !m.released)
      .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'))[0];
    projects.push({
      slug: p.slug,
      name: p.meta.name,
      ...(p.meta.emoji ? { emoji: p.meta.emoji } : {}),
      type: p.meta.type,
      status: p.meta.status,
      ...(p.meta.tagline ? { tagline: p.meta.tagline } : {}),
      modules: Object.entries(p.meta.modules ?? {}).filter(([, v]) => v === true).map(([k]) => k),
      notes,
      roadmap: roadmapInfo,
      ...(activeMilestone ? { activeMilestone: { id: activeMilestone.id, name: activeMilestone.name, ...(activeMilestone.due ? { due: activeMilestone.due } : {}) } } : {}),
      hasStudio: files.includes(projectPath(p.slug, 'studio/studio.json')),
    });
    const studio = projects.at(-1).hasStudio ? await studioCounts(ctx, p.slug) : null;
    if (studio) projects.at(-1).studio = studio;
  }

  const plan = [];
  for (const month of monthsBetween(today, to)) {
    const file = await ctx.readText(planPath(month));
    if (!file) continue;
    for (const item of planItems(parsePlan(file.text), month, slugs)) {
      if (item.date < today || item.date > to) continue;
      if (opts.only && item.project !== opts.only) continue;
      plan.push({ item: item.key, date: item.date, title: item.title, project: item.project, done: item.done });
    }
  }
  plan.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  let changes = [];
  try {
    changes = await ctx.changes();
  } catch {
    // not a git repository: nothing to report
  }
  return {
    today,
    demo: ctx.demo,
    readOnly: ctx.readOnly,
    counts: {
      projects: projects.length,
      notes: projects.reduce((n, p) => n + p.notes, 0),
      openCards: projects.reduce((n, p) => n + (p.roadmap?.openCards ?? 0), 0),
      planItemsNext7Days: plan.length,
      unpublishedChanges: changes.length,
    },
    projects,
    plan: { from: today, to, items: plan },
    unpublishedChanges: changes.slice(0, OVERVIEW_CAPS.changes),
  };
}

/** The overview as compact Markdown. */
export function overviewText(o) {
  const out = [`Project HQ overview, today ${o.today}${o.demo ? ' (demo content: a throw-away copy)' : ''}${o.readOnly ? ' (read-only)' : ''}`];
  out.push(`${o.counts.projects} projects, ${o.counts.notes} notes, ${o.counts.openCards} open roadmap cards, ${o.counts.planItemsNext7Days} plan items in the next 7 days, ${o.counts.unpublishedChanges} unpublished changes.`);
  for (const p of o.projects.slice(0, OVERVIEW_CAPS.projects)) {
    out.push('');
    out.push(`## ${p.emoji ? p.emoji + ' ' : ''}${p.name} (${p.slug}): ${p.type}, ${p.status}${p.tagline ? ` - ${p.tagline}` : ''}`);
    const studio = p.studio ? `yes (${p.studio.inProgress} in progress, ${p.studio.waitingForApproval} waiting for approval, ${p.studio.proposedLessons} proposed lessons; studio_overview for details)` : p.hasStudio ? 'yes' : 'no';
    const facts = [`notes: ${p.notes}`, `modules: ${p.modules.join(', ') || 'none'}`, `studio: ${studio}`];
    if (p.activeMilestone) facts.push(`active milestone: ${p.activeMilestone.name}${p.activeMilestone.due ? ` (due ${p.activeMilestone.due})` : ''}`);
    out.push(facts.join('; '));
    if (p.roadmap) {
      out.push(`roadmap: ${p.roadmap.columns.map((c) => `${c.title} ${c.open} open/${c.done} done`).join(', ')}`);
      for (const c of p.roadmap.firstOpen) out.push(`- [ ] ${c.title}${c.milestone ? ` @${c.milestone}` : ''} (${c.column})`);
    } else out.push('roadmap: none');
  }
  const moreProjects = o.projects.slice(OVERVIEW_CAPS.projects);
  if (moreProjects.length) out.push('', `... and ${moreProjects.length} more projects: ${moreProjects.map((p) => p.slug).join(', ')} (project_get for details).`);
  out.push('', `## Plan ${o.plan.from} to ${o.plan.to}`);
  if (!o.plan.items.length) out.push('(nothing planned)');
  for (const i of o.plan.items.slice(0, OVERVIEW_CAPS.planItems)) out.push(`- ${i.date} [${i.done ? 'x' : ' '}] ${[i.title, i.project && `#${i.project}`].filter(Boolean).join(' ')}`);
  if (o.plan.items.length > OVERVIEW_CAPS.planItems) out.push(`... and ${o.plan.items.length - OVERVIEW_CAPS.planItems} more: plan_get.`);
  if (o.unpublishedChanges.length) {
    out.push('', '## Unpublished changes');
    for (const c of o.unpublishedChanges.slice(0, OVERVIEW_CAPS.changes)) out.push(`- ${c.kind}: ${c.path}`);
    if (o.counts.unpublishedChanges > OVERVIEW_CAPS.changes) out.push(`... and ${o.counts.unpublishedChanges - OVERVIEW_CAPS.changes} more: changes_list.`);
  }
  return out.join('\n');
}

/** @type {import('../registry.mjs').ToolDef[]} */
export const overviewTools = [
  {
    name: 'hq_overview',
    title: 'Project HQ overview',
    description:
      'Call this first. A compact map of the whole Project HQ content in one call: today\'s date, every project (slug, name, type, status, enabled modules, note count, roadmap columns with open/done counts and the first open cards, active milestone, whether it has Studio and its counts of productions in progress, waiting for approval and proposed lessons), the plan items of the next 7 days and the unpublished changes.',
    inputSchema: objectSchema({}),
    annotations: READ,
    async handler(_args, ctx) {
      const data = await buildOverview(ctx);
      return { text: overviewText(data), data };
    },
  },
];
