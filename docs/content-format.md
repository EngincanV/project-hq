# Content format

Everything is hand-editable and reads well on GitHub. All paths are inside the content folder:

```
content/
  projects/<slug>/
    project.json        name, type, status, emoji, colour, store ids, links, milestones...
    roadmap.md          the roadmap board
    notes/<note>.md     notes; the title is the first "# " heading
    stores/android.md   Play Store notes
    stores/ios.md       App Store notes
    ads/admob.md        AdMob notes
    assets/<image>      images used by the notes (relative links)
    studio/             Studio: content production (see Studio below)
  plan/<YYYY-MM>.md     the planner, one file per month
```

The app understands three Markdown formats and the Studio JSON files. Anything else in these files is kept as is.

## Notes

Any Markdown. The first `# ` heading is the title. Images you paste, drop or pick in the editor are saved in `assets/`
and linked with a relative path.

## Roadmap

In `roadmap.md`, every `## ` heading is a column and every top-level task item is a card. Indented lines are the card's
details.

```md
# Roadmap

## Now
- [ ] Daily challenge mode
  One hand-made level per day.
- [x] Haptics on stone landing

## Next
- [ ] Rewarded ad for an extra undo
```

### Milestones

A project can have milestones (versions) in `project.json`; each has an `id`, a `name` and optionally a `due` date and
a `released` date (`YYYY-MM-DD`):

```json
"milestones": [
  { "id": "v1.4", "name": "v1.4", "released": "2026-11-12" },
  { "id": "v1.5", "name": "v1.5", "due": "2026-12-18" }
]
```

An `id` is lower-case: a letter or digit followed by letters, digits, `.`, `_` or `-` (`[a-z0-9][a-z0-9._-]*`),
unique in the project.

A card belongs to a milestone when its first line ends with `@<id>`. Only the id of a milestone of that project
counts; any other `@word` is part of the title. Columns still mean status, so a milestone's cards can be in any column.
One tag per card: the title itself must not end with another milestone's tag (`Port to @v2 @v1.5`), since removing
the last tag would silently move the card to `v2`; the card editor refuses such a title.

```md
## Now
- [ ] Daily challenge mode @v1.5
- [x] Haptics on stone landing @v1.4
```

The board shows each milestone's progress (done/total of its cards) and can be filtered by milestone. The active
milestone (the open one with the earliest due date; one without a date comes last) is what the dashboard card shows.
Deleting a milestone in the app also removes its tag from every card. An `id` never changes after it is created;
renaming changes only `name`.

## Planner

In `plan/2026-11.md`, every `## YYYY-MM-DD` heading is a day. A trailing `#<project-slug>` ties an item to a project.

```md
# 2026-11

## 2026-11-23
- [ ] Stripe checkout for the Pro plan #ledgerbird
- [x] Reply to store reviews #pebble-quest
- [ ] Send November invoices
```

A plan item stands for a roadmap card when it has the card's project tag and the card's title (without the card's
`@milestone` tag): `- [ ] Daily challenge mode #pebble-quest` is the card `- [ ] Daily challenge mode @v1.5` of
`pebble-quest`. There are no ids, so renaming one side breaks the link, and ticking one never ticks the other. The app
then shows the card's milestone on the plan item and the planned day on the roadmap card.

## Studio

A project with `"modules": { "studio": true }` in `project.json` shows the Studio tab, which keeps its files in
`projects/<slug>/studio/`. What Studio is and how to use it: [studio.md](studio.md). The demo project
[`teacup-birding`](../content/projects/teacup-birding/studio/) has an example of every file.

```
studio.json                        formats, pinned context docs, guidance lock
instructions.md                    standing instructions for the AI assistant (any Markdown)
lessons.json                       lessons
context/<name>.md                  context docs
playbooks/<name>.md                playbooks
templates/<name>.md                templates for starter files
assets/<file>                      small images used by the docs above
characters/<id>/character.json     a character set (+ guide.md, small images)
visuals/<id>/visual.json           a visual set (+ guide.md, small images)
productions/<id>/production.json   a production (+ its text files, assets/ with small images)
```

General rules:

- Every JSON file is an object with `"schema": 1`, written with 2-space indentation and a trailing newline. Unknown
  keys are kept on every save. A file that is not a valid JSON object is shown as broken and never overwritten.
- Names and ids (`<name>`, `<id>`, format, stage and deliverable ids) follow the slug rule: lower-case letters, digits
  and `-`, starting with a letter or digit, at most 60 characters. A doc's title is its first `# ` heading.
- Dates are `YYYY-MM-DD`; times (`approvedAt`, log `at`) are ISO 8601.
- Text files: `.md .txt .json .tsv .csv .srt .vtt .html .css .js .svg`, at most 1 MB. Images: `.png .jpg .jpeg .webp
  .gif .avif` at most 5 MB, `.svg` at most 1 MB. Nothing else is stored; link heavy media as an asset. One project's
  studio folder has a 100 MB soft budget. See [studio.md](studio.md#limits).

### studio.json

```json
{
  "schema": 1,
  "kit": "video",
  "pinned": ["profile", "style-guide", "process"],
  "agentGuidance": "locked",
  "formats": [
    {
      "id": "short",
      "name": "Short video",
      "description": "A vertical video under a minute.",
      "stages": [
        { "id": "brief", "name": "Brief", "checklist": ["One question, stated in a sentence", "Hook written"] },
        { "id": "script", "name": "Script", "gate": true, "playbook": "script", "checklist": ["Ends on the answer"] },
        { "id": "edit", "name": "Edit", "checklist": ["Captions readable on a phone"] },
        { "id": "publish", "name": "Publish", "playbook": "publish" }
      ],
      "artifacts": [{ "file": "script.md", "title": "Script", "template": "script", "stage": "script" }],
      "deliverables": [{ "id": "short", "name": "Short", "spec": "9:16, under 60 s" }]
    }
  ]
}
```

- `kit`: the starter kit it was created from (information only).
- `pinned`: context doc names read first, in this order; on a conflict the later doc wins.
- `agentGuidance`: `"open"` lets AI assistants (MCP) edit `instructions.md`, the pinned docs and `pinned`; missing or
  anything else means locked. Only a person changes it (Studio > Setup).
- `formats`: at least one. A stage has `id`, `name`, optional `description`, `gate` (`true` = needs a person's
  approval), `playbook` (a name in `playbooks/`) and `checklist` (item texts). An artefact (`artifacts`) is a starter
  file: `file` (a plain text-file name, not `production.json`), `title`, optional `template` (a name in `templates/`)
  and `stage` (a stage id of the same format). A deliverable has `id`, `name` and an optional free-text `spec`.

Templates may use `{{title}}`, `{{date}}`, `{{format}}` (the format name) and `{{slug}}` (the production id); other
`{{...}}` placeholders stay as they are.

### production.json

```json
{
  "schema": 1,
  "title": "Why a bird taps on your window",
  "format": "short",
  "status": "active",
  "stage": "edit",
  "created": "2026-11-17",
  "updated": "2026-11-22",
  "due": "2026-11-27",
  "summary": "The bird is fighting its own reflection.",
  "visual": "winter-feeder",
  "characters": ["crumb"],
  "stages": {
    "brief": { "state": "done", "checks": ["One question, stated in a sentence", "Hook written"] },
    "script": { "state": "approved", "checks": ["Ends on the answer"], "approvedAt": "2026-11-19T17:20:00.000Z" },
    "edit": { "state": "doing", "note": "Captions still missing." }
  },
  "deliverables": { "short": { "done": false, "url": "https://example.com/shorts/window", "note": "Draft upload" } },
  "assets": [
    { "id": "a-1", "kind": "footage", "label": "Window clip", "uri": "~/Videos/window-tap.mov", "size": "1.4 GB" }
  ],
  "links": [{ "label": "Reference article", "url": "https://example.com/window-strikes" }],
  "log": [{ "at": "2026-11-19T17:20:00.000Z", "by": "user", "text": "Approved Script." }]
}
```

- `format`: a format id. An unknown id keeps the production visible (in the board's "Other" column).
- `status`: `active`, `paused`, `done` or `archived`.
- `stage`: the current stage id (the board column).
- `stages`: per stage id, `state` is `todo`, `doing`, `review`, `approved`, `done` or `skipped` (missing = `todo`);
  `checks` holds the **texts** of the ticked checklist items, so editing the checklist never moves a tick (a tick whose
  text is no longer in the checklist is kept but ignored); `note` is free text; `approvedAt` is set on approval.
- `deliverables`: per deliverable id, `done`, `url` and `note`.
- `assets`: external files that are not in the repo: `id` (`a-<n>`), `kind` (free text), `label`, `uri` (a URL or a
  path; no `data:` URLs, at most 2048 characters), optional `size` and `note`.
- `log`: `{ at, by: "user" | "agent", text }`, newest last, at most 200 entries.

**Gate rule.** No stage may be entered (any state but `todo`) while an earlier stage with `"gate": true` is not
`approved` or `skipped`. A gated stage ends with `approved`, which only a person sets; `done` is for stages without a
gate. Only a person skips a gated stage or reopens a stage that a person approved. `status: "done"` needs every gated
stage approved or skipped. When the current stage is passed, `stage` moves to the next stage that is not passed;
when all are passed, an active production becomes `done`.

### lessons.json

```json
{
  "schema": 1,
  "lessons": [
    { "id": "l-1", "text": "Get the bird on screen in the first five seconds.", "area": "script",
      "status": "active", "date": "2026-10-09", "source": "five-small-brown-birds" },
    { "id": "l-11", "text": "Say the question of the video in the first sentence.", "area": "script",
      "status": "proposed", "date": "2026-11-22", "supersedes": "l-1" }
  ]
}
```

`status` is `proposed`, `active` or `retired` (an invalid value is read as `proposed`). Assistants only add `proposed`
lessons; a person accepts (activates) or retires them. Accepting a lesson with `supersedes` retires the lesson it
names. `source` is the id of the production it came from.

### character.json and visual.json

```json
{
  "schema": 1,
  "name": "Crumb",
  "description": "The channel mascot.",
  "images": [{ "file": "crumb-wave.svg", "label": "Wave", "note": "Intro" }],
  "external": [{ "id": "a-1", "kind": "source", "label": "Source drawings", "uri": "~/Drawings/crumb/" }]
}
```

```json
{
  "schema": 1,
  "name": "Field notebook",
  "palette": [{ "name": "Paper", "value": "#f6efe1" }, { "name": "Moss", "value": "#5b7f4a" }],
  "fonts": [{ "role": "Titles", "family": "serif" }],
  "images": [{ "file": "palette.svg", "label": "Palette card" }]
}
```

`images[].file` is a file in the same folder. `external` (character sets only) has the same shape as a production's
`assets`. A palette `value` must be a CSS colour (hex, `rgb()`, `hsl()`, `hwb()`, `lab()`, `lch()`, `oklab()`,
`oklch()`, `color()` or a named colour); anything else is not used. An optional `guide.md` next to the JSON says how to
use the set.

## More

The demo content in [`content/`](../content/) shows every format (Studio in `projects/teacup-birding/studio/`), and
the `project.json` schema is in
[ARCHITECTURE.md](ARCHITECTURE.md#content-layout-the-data-model). Coding agents get the same rules from the `CLAUDE.md`
template in [`templates/content-repo/`](../templates/content-repo/CLAUDE.md).
