// Roadmap progress straight from roadmap.md text. Deliberately independent of the roadmap feature's parser.

export interface RoadmapProgress {
  done: number;
  total: number;
}

// Top-level task list items only ("- [ ] …", "* [x] …"); indented lines are card details. Group 2 is the text.
const TASK_LINE = /^[-*+] \[([ xX])\](?:[ \t]+(.*)|[ \t]*)$/;
// A `## ` column heading, as the board reads it.
const COLUMN_HEADING = /^ {0,3}##(?:[ \t]|$)/;

/**
 * The top-level task lines of roadmap.md (`{ text, done }`), in file order. Like the board, lines before the first
 * `## ` heading (the preamble) and fenced code blocks are skipped.
 */
export function roadmapTaskLines(markdown: string): { text: string; done: boolean }[] {
  const out: { text: string; done: boolean }[] = [];
  let inFence = false;
  let inColumn = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (COLUMN_HEADING.test(line)) {
      inColumn = true;
      continue;
    }
    if (!inColumn) continue;
    const match = TASK_LINE.exec(line);
    if (match) out.push({ text: (match[2] ?? '').trim(), done: match[1] !== ' ' });
  }
  return out;
}

/** Counts top-level `- [ ]` / `- [x]` lines under `## ` headings, ignoring fenced code blocks. */
export function countRoadmapTasks(markdown: string): RoadmapProgress {
  const tasks = roadmapTaskLines(markdown);
  return { done: tasks.filter((t) => t.done).length, total: tasks.length };
}

/** Whole-number percentage, 0 when there are no tasks. */
export function progressPercent({ done, total }: RoadmapProgress): number {
  return total === 0 ? 0 : Math.round((done / total) * 100);
}
