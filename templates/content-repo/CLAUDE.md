# Project HQ content repository

This repository holds the notes, roadmaps and plans that [Project HQ](https://github.com/EngincanV/project-hq)
shows. Project HQ reads these files directly: any change you make here appears in the open app within a few seconds
(it polls the folder; `HQ_WATCH_INTERVAL_MS`, default 3000 ms). Keep to the formats below so the app can parse them.

## Layout

Everything the app shows lives under `content/` (the folder name is `HQ_CONTENT_DIR`, default `content`).

```
content/
  projects/<slug>/
    project.json        project metadata (see below)
    roadmap.md          roadmap board
    notes/<name>.md     free-form notes; the first "# " heading is the title
    stores/android.md   Google Play notes (listing text, release checklist)
    stores/ios.md       App Store notes
    ads/admob.md        AdMob notes (ad units, experiments)
    assets/<file>       images, linked from Markdown with relative paths (../assets/x.png)
    studio/             Studio: content production (see "Studio" below)
  plan/<YYYY-MM>.md     planner, one file per month
```

`<slug>` is lower-case letters, digits and `-` (e.g. `pebble-quest`). Files and folders starting with `.` are ignored
by the app.

## roadmap.md

Every `## ` heading is a board column; every top-level task item is a card; indented lines under a card are its details.

```md
# Roadmap

## Now
- [ ] Daily challenge mode
  One hand-made level per day.
- [x] Haptics on stone landing

## Next
- [ ] Rewarded ad for an extra undo
```

To mark work as done, change `- [ ]` to `- [x]`; do not delete the card. Move a card by moving its lines (with its
indented details) under another `##` heading. Keep text outside cards as it is.

A card belongs to a milestone (version) when its first line ends with ` @<id>`, where `<id>` is the `id` of one of the
project's `milestones` in `project.json`:

```md
## Now
- [ ] Daily challenge mode @v1.5
```

Put the tag at the very end of the first line, one per card, and only use ids that exist in `project.json` (any other
`@word` is just text). To move a card to another milestone, change its tag; columns still mean status. Do not remove
tags you were not asked to change.

## plan/YYYY-MM.md

Every `## YYYY-MM-DD` heading is a day; a trailing `#<project-slug>` ties an item to a project.

```md
# 2026-11

## 2026-11-23
- [ ] Stripe checkout for the Pro plan #ledgerbird
- [x] Reply to store reviews #pebble-quest
```

To plan a roadmap card, use its exact title (without the `@milestone` tag) and its project's tag; that is the only link
between the two (no ids), so keep the titles identical. Ticking a plan item does not tick the card.

## project.json

```jsonc
{
  "schema": 1,                       // always 1
  "name": "Pebble Quest",
  "tagline": "A cozy puzzle game",   // optional
  "type": "mobile-game",             // mobile-game | mobile-app | web-app | saas | content | other
  "status": "live",                  // idea | building | live | paused | archived
  "emoji": "🪨", "color": "#10b981", // optional; color must be a hex value
  "modules": { "stores": true, "ads": true },   // "studio": true shows the Studio tab
  "repos": [{ "label": "App", "url": "https://github.com/<owner>/<repo>" }],
  "stores": {
    "android": { "enabled": true, "appId": "com.example.app", "status": "live", "version": "1.4.0" },
    "ios": { "enabled": true, "appId": "com.example.app", "status": "in-review", "version": "1.4.0" }
  },
  "ads": { "admob": { "publisherId": "pub-…", "androidAppId": "ca-app-pub-…~…", "iosAppId": "ca-app-pub-…~…" } },
  "links": [{ "id": "play-console", "label": "Play Console", "url": "https://play.google.com/console", "group": "Stores" }],
  "milestones": [                    // optional; versions that roadmap cards are tagged with (`@v1.5`)
    { "id": "v1.4", "name": "v1.4", "released": "2026-11-12" },
    { "id": "v1.5", "name": "v1.5", "due": "2026-12-18" }
  ]
}
```

A milestone `id` is lower-case letters, digits, `.`, `_` and `-`, starting with a letter or digit, unique in the
project, and never changes once cards use it (rename with `name`). `due` and `released` are optional `YYYY-MM-DD`
dates; a milestone without `released` is still open. When adding a milestone, derive the id from the name (lower-case,
spaces to `-`, dots kept: "Public beta" → `public-beta`). When deleting one, also remove its `@<id>` tag from the
cards in roadmap.md.

Store `status` is one of `not-started`, `draft`, `internal-testing`, `closed-testing`, `open-testing`, `in-review`,
`live`, `rejected`. Keep unknown keys: the app preserves them. Write valid JSON (no comments) with 2-space indentation.

## Studio

A project with `"modules": { "studio": true }` has a content-production system in `projects/<slug>/studio/`:

```
studio.json                        formats (pipelines of stages), pinned context docs, agentGuidance
instructions.md                    standing brief for you: read it first
context/<name>.md                  knowledge: profile, style guide, process...
playbooks/<name>.md                step-by-step procedures for a stage
templates/<name>.md                artefact skeletons ({{title}}, {{date}}, {{format}}, {{slug}})
lessons.json                       rules learned from past productions
assets/<file>                      small images used by the docs above
characters/<id>/character.json     character set (+ guide.md, small images)
visuals/<id>/visual.json           visual set: palette, fonts (+ guide.md, small images)
productions/<id>/production.json   one piece of content (+ its artefacts: brief.md, script.md..., assets/ images)
```

Names and ids are slugs (`[a-z0-9][a-z0-9-]*`, at most 60 characters). Before working on a production, read
`instructions.md`, the `pinned` context docs in order (later ones win), the `active` lessons (proposed and retired
ones are not rules) and the playbook of the current stage. All JSON files have `"schema": 1`; keep unknown keys.

- `studio.json`: `formats[]` of `{ id, name, description?, stages[], artifacts[], deliverables[] }`; a stage is
  `{ id, name, description?, gate?, playbook?, checklist?[] }`; an artefact is `{ file, title, template?, stage? }`; a
  deliverable is `{ id, name, spec? }`. `pinned` lists context doc names; `agentGuidance` is `"open"` or absent/locked.
- `production.json`: `title`, `format` (a format id), `status` (`active | paused | done | archived`), `stage` (current
  stage id), `created` / `updated` / `due` / `published` (`YYYY-MM-DD`), `summary?`, `visual?` (a visual set id),
  `characters?` (character set ids), `stages: { <stageId>: { state, checks?, note?, approvedAt? } }` with `state` one
  of `todo | doing | review | approved | done | skipped` and `checks` the **texts** of the ticked checklist items
  (copy the item text exactly), `deliverables: { <id>: { done?, url?, note? } }`, `assets[]` of
  `{ id, kind, label, uri, size?, note? }`, `links[]` of `{ label, url }`, and `log[]` of
  `{ at (ISO time), by: "user" | "agent", text }`, newest last, at most 200 entries.
- `lessons.json`: `lessons[]` of `{ id: "l-<n>", text, area?, status: proposed | active | retired, date, source?,
  supersedes? }`.

Gate rule: a stage with `"gate": true` needs a person's approval. Agents never set `approved`, never skip a gated
stage, never change a stage that is `approved` (or a gated stage that is `skipped`), and never set the production's
`status` to `done` while a gated stage is not approved; set the gated stage to `review`, say in the log what to look
at, and stop. No later stage may start while an earlier gated stage is not approved. Do not remove a gate, turn it off
or move stages across it in `studio.json`; only the user changes gates. Lessons you add are always `proposed`; the
user activates or retires them. Unless `studio.json` has `"agentGuidance": "open"`, do not change `instructions.md`,
the pinned context docs or `pinned`: tell the user what to change, or propose a lesson. Never change `agentGuidance`.

Limits (everything is pushed to GitHub): text files (`.md .txt .json .csv .tsv .srt .vtt .html .css .js .svg`) up to
1 MB, images (`.png .jpg .jpeg .webp .gif .avif`) up to 5 MB and `.svg` up to 1 MB (no scripts or external
references). Never store video, audio, archives or other heavy files: add an entry to the production's `assets` with
a path or URL instead (never a `data:` URL).

When Project HQ's MCP server is connected, prefer its typed tools (`studio_overview`, `studio_production_get`,
`studio_stage_update`...) over editing these files by hand: they enforce the gate rule, the guidance lock and the
limits for you. Without it, nothing checks your edits, so follow these rules exactly.

## Rules for agents

- Only edit files under `content/` unless asked otherwise. Never write secrets (tokens, keys, passwords) into these
  files: they are committed and may be pushed to GitHub.
- Prefer small, targeted edits over rewriting whole files, and do not reformat files you only read.
- Do not commit or push unless the user asks; the user reviews and publishes changes from Project HQ's Publish panel
  (it lists every changed file and lets them discard changes one by one).
- If the user is editing the same file in Project HQ at the same moment, the last write wins. Tell the user which
  files you changed.
