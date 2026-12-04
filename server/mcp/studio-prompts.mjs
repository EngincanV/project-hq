// Studio MCP prompts (user-invoked templates): start, continue and learn from a production, and import an existing
// content system into Studio. Each prompt is a short instruction that names the tools to call, in order.
import { userText } from './prompts.mjs';

const project = { name: 'project', description: 'Project slug (see project_list).', required: true };
const production = { name: 'production', description: 'Optional: production id. Default: ask, or pick the one that needs attention.', required: false };

/** @param {string} value */
const quote = (value) => value.trim().replace(/\s+/g, ' ');

/** @type {import('./protocol.mjs').PromptDef[]} */
export const studioPrompts = [
  {
    name: 'studio-start-production',
    title: 'Start a production',
    description: 'Starts a new piece of content in a project\'s Studio: reads the setup, agrees on topic and format with you, creates the production and works through the first stages.',
    arguments: [project, { name: 'topic', description: 'Optional: the topic, links or idea.', required: false }],
    async get(args) {
      const slug = quote(args.project);
      return {
        description: 'Start a Studio production',
        messages: [
          userText(
            [
              `Let's start a new production in the Studio of project "${slug}".${args.topic?.trim() ? ` Topic: ${args.topic.trim()}` : ''}`,
              `1. Call studio_overview {project: "${slug}"} and follow its instructions, pinned context (in order, later wins) and active lessons. If Studio is not set up, tell me and offer studio_setup.`,
              '2. Ask me only what you cannot decide yourself: the topic or angle if I did not give one, and the format if there is more than one that fits.',
              '3. Create it with studio_production_create, then call studio_production_get.',
              '4. Work stage by stage: studio_stage_update {action: "start"}, read the stage\'s playbook with studio_doc_read, write the artefacts with studio_artifact_write, tick the checklist with studio_checklist_update, then finish the stage. For a stage with a gate, use action "request_approval" and stop: tell me it is ready for my approval in Project HQ.',
              '5. Never invent facts, quotes or personal statements; ask me. Summarise what you did at the end.',
            ].join('\n'),
          ),
        ],
      };
    },
  },
  {
    name: 'studio-continue-production',
    title: 'Continue a production',
    description: 'Picks up a production where it stopped: reads the setup and the production, and continues with its next action (respecting approvals).',
    arguments: [project, production],
    async get(args) {
      const slug = quote(args.project);
      const id = args.production?.trim();
      return {
        description: 'Continue a Studio production',
        messages: [
          userText(
            [
              `Let's continue ${id ? `the production "${id}"` : 'a production'} in the Studio of project "${slug}".`,
              `1. Call studio_overview {project: "${slug}"} and follow its instructions, pinned context and active lessons.`,
              id
                ? `2. Call studio_production_get {project: "${slug}", production: "${id}"}.`
                : '2. Pick the production from the overview\'s list of productions in progress (ask me if more than one needs work), then call studio_production_get.',
              '3. Do its next action. If it waits for my approval, say so and stop. Read the playbook of the stage first, and the artefacts it builds on with studio_artifact_read.',
              '4. Keep the production current as you go: studio_artifact_write for the work, studio_checklist_update for checks, studio_stage_update to start, finish or request approval, studio_asset_attach for links to heavy files.',
              '5. End with a short summary: what changed, what is open, what you need from me.',
            ].join('\n'),
          ),
        ],
      };
    },
  },
  {
    name: 'studio-capture-lessons',
    title: 'Capture lessons',
    description: 'Turns feedback and results from a production into proposed lessons for future work, which you then accept or reject in Project HQ.',
    arguments: [project, production],
    async get(args) {
      const slug = quote(args.project);
      const id = args.production?.trim();
      return {
        description: 'Capture Studio lessons',
        messages: [
          userText(
            [
              `Let's capture lessons in the Studio of project "${slug}"${id ? ` from the production "${id}"` : ''}.`,
              `1. Call studio_overview {project: "${slug}"} and studio_lesson_list {project: "${slug}"} to see the rules that exist (active and proposed).`,
              id
                ? `2. Read the production with studio_production_get {project: "${slug}", production: "${id}"}: its stage notes, log and artefacts (studio_artifact_read).`
                : '2. Ask me which production or feedback to learn from, or use the feedback I give you now.',
              '3. Draft lessons: lasting rules in one or two sentences each, with an area (e.g. "script", "visual", "packaging"). Skip one-off fixes and anything an active lesson already says; when a lesson replaces an older one, note its id.',
              '4. Show me the list and wait for my answer. Then propose the ones I keep with studio_lesson_propose (source = the production id, supersedes when it replaces one). I accept them in Project HQ.',
            ].join('\n'),
          ),
        ],
      };
    },
  },
  {
    name: 'studio-import',
    title: 'Import into Studio',
    description: 'Moves an existing content system (a folder exported from an AI project, a set of instruction or skill files, or a description you paste) into a project\'s Studio, after you agree to a mapping.',
    arguments: [project, { name: 'source', description: 'A folder path on this machine, or a pasted description of the system.', required: true }],
    async get(args) {
      const slug = quote(args.project);
      return {
        description: 'Import a content system into Studio',
        messages: [
          userText(
            [
              `Let's move my existing content system into the Studio of project "${slug}". Source:`,
              args.source.trim(),
              '',
              `1. Call studio_overview {project: "${slug}"}. If Studio is not set up, propose a starter kit (studio_setup) that fits the source best, or "blank".`,
              '   If the overview says the guidance is LOCKED and the import will change instructions.md, the pinned context docs or the pinned list, ask me first to switch on "Let the assistant edit instructions and pinned context" in Project HQ (Studio > Setup) for the import, and to switch it off again afterwards. Never try to work around the lock.',
              '2. Inventory the source first: list every file or part with a one-line summary of what it is. Read folders on this machine with your own file tools; do not change them.',
              '3. Propose a mapping table: each part goes to instructions, pinned context (in which order), other context, a playbook, a template, a lesson, a character set, a visual set, or a format with its stages (gates, checklists, artefacts, deliverables). Keep tool-specific procedures in playbooks, lasting rules as lessons, and standing behaviour in the instructions. Mark what you would leave out.',
              '4. Leave out secrets (tokens, passwords, keys) and anything I mark as private. Do not copy large media: link it with asset links later, and add only small reference images (studio_image_add).',
              '5. Ask me to confirm or change the mapping. Write nothing before I agree.',
              '6. Then apply it with the Studio tools: studio_doc_write (instructions, context, playbooks, templates), studio_config_update (formats and pinned), studio_character_save / studio_visual_save and studio_image_add, studio_lesson_propose (lessons are proposed; I accept them in the app).',
              '7. Finish with studio_overview and a short report: what went where, what was left out and why, and what I should review in Project HQ before publishing. If I opened the guidance for the import, remind me to lock it again in Studio > Setup.',
            ].join('\n'),
          ),
        ],
      };
    },
  },
];
