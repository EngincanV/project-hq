// Core MCP prompts (user-invoked templates). Studio prompts are added in tools/index.mjs PROMPTS.

/** A user message with plain text. @param {string} text */
export const userText = (text) => ({ role: 'user', content: { type: 'text', text } });

/** @type {import('./protocol.mjs').PromptDef[]} */
export const corePrompts = [
  {
    name: 'plan-my-week',
    title: 'Plan my week',
    description: 'Looks at your projects, roadmaps and the current plan, proposes a plan for the next 7 days and, after you agree, adds it to the planner.',
    arguments: [
      { name: 'focus', description: 'Optional: a project slug or theme to focus on.', required: false },
      { name: 'capacity', description: 'Optional: how much time you have, e.g. "about 2 hours on weekdays".', required: false },
    ],
    async get(args, ctx) {
      const today = ctx.today();
      const extras = [
        args.focus?.trim() ? `Focus on: ${args.focus.trim()}.` : '',
        args.capacity?.trim() ? `My capacity: ${args.capacity.trim()}.` : '',
      ].filter(Boolean);
      return {
        description: 'Plan the next 7 days in Project HQ',
        messages: [
          userText(
            [
              `Help me plan my week in Project HQ, starting today (${today}).`,
              ...extras,
              '1. Call hq_overview, then plan_get for the next 7 days, and roadmap_get for the projects that matter (status building or live first; skip archived ones).',
              '2. Propose a realistic plan: a few items per day, each tied to a project with its slug, preferring open roadmap cards (use the card title so the plan item links to the card) and keeping what is already planned.',
              '3. Show me the plan as a short list per day and ask me to confirm or adjust it. Do not write anything yet.',
              '4. After I agree, add the items with plan_add_item (and move or tick existing ones with plan_update_item only if I asked), then summarise what you changed. I will review and publish in the app.',
            ].join('\n'),
          ),
        ],
      };
    },
  },
];
