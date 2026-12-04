// The `instructions` string the MCP server returns from `initialize` / `server/discover`: how a model should work
// with Project HQ. Optional tool modules (Studio) add their own lines through EXTRA_INSTRUCTIONS.

const CORE = [
  'Project HQ is the user\'s local-first headquarters for side projects: projects, notes, roadmaps (boards), a day planner and more, stored as plain Markdown and JSON files in the user\'s own git repository.',
  'Start every session with hq_overview: it lists the projects (status, type, modules), note counts, open roadmap cards, the next 7 days of the plan and uncommitted changes in one call.',
  'Prefer the typed tools (project_*, note_*, roadmap_*, plan_*) over file_write: they keep the file formats valid and only change the lines they touch.',
  'Read before you edit. Every read returns a hash; pass it back as expected_hash when you change something you read earlier, so you never overwrite an edit the user made in the app meanwhile. On a hash mismatch, read again and reapply.',
  'Roadmap cards and plan items are addressed by the ids that roadmap_get and plan_get return; ids change when a title changes, so read again after renaming.',
  'Keep unknown content intact: files may contain lines and JSON keys that no tool knows about. Never rewrite a whole file just to change one part of it.',
  'Everything you write is the user\'s content and is committed to git and pushed to GitHub. Never write secrets, tokens, passwords or personal data the user did not give you for that purpose; writes containing obvious credentials are refused.',
  'There is no publish tool on purpose: the user reviews your changes (changes_list shows them) and publishes them in the app. Tell the user what you changed so they can review it.',
  'Dates are YYYY-MM-DD in the user\'s local time. A plan item belongs to a project through a trailing #project-slug; a roadmap card belongs to a milestone through a trailing @milestone-id.',
  'Use search to find text across all content, and file_read / file_list for files no typed tool covers.',
  'When a tool returns an error, read its message: it says what to fix (unknown project, invalid argument, read-only mode...).',
];

/**
 * Extra instruction lines contributed by optional tool modules (e.g. Studio). Push strings here at import time.
 * @type {string[]}
 */
export const EXTRA_INSTRUCTIONS = [];

/** The full instructions text. */
export function serverInstructions() {
  return [...CORE, ...EXTRA_INSTRUCTIONS].join('\n');
}
