# Studio: content production

Studio is a per-project system for content you make again and again: videos, podcast episodes, newsletter issues,
blog posts, social posts. You describe how you work (the kinds of content, their stages, the points where you want to
approve before work goes on), and every piece you make moves through that pipeline. Next to it Studio keeps what an AI
assistant needs to help you well: standing instructions, background docs, step-by-step procedures, templates, and the
lessons you learned along the way.

Studio is not tied to any tool. It does not render, record or edit anything, and it does not call any service. Which
tools you use for each step is your own content: you write it down in a playbook. Like everything in Project HQ,
Studio is plain Markdown and JSON in your content repository.

- [Turning it on](#turning-it-on)
- [Concepts](#concepts)
- [A production from idea to done](#a-production-from-idea-to-done)
- [Working with an AI assistant](#working-with-an-ai-assistant)
- [Moving an existing system into Studio](#moving-an-existing-system-into-studio)
- [What is stored where](#what-is-stored-where)
- [Limits](#limits)
- [Privacy](#privacy)
- [FAQ and troubleshooting](#faq-and-troubleshooting)

## Turning it on

Studio is a tab of a project. It shows when the project has the Studio module turned on:

- **New project:** pick the type **Content / channel**. Such a project starts with Studio on (and Stores and Ads off).
- **Existing project:** open **Overview**, edit the project and switch on **Studio (content production)**. Any project
  type can have Studio.

The first time you open the tab, Studio offers **Set up Studio** with a starter kit:

| Kit | What you get |
| --- | --- |
| **Blank** | One format, "Production", with four stages: Idea, Draft, Review (needs approval) and Publish. Instructions and an empty lessons file. A starting point to shape yourself. |
| **Video channel** | Two formats. "Long video": Brief, Research, Script (needs approval), Visual plan, Voice, Edit, Review (needs approval), Publish, After publish, with checklists, starter files (brief, research notes, script, metadata) and deliverables (main video, thumbnail, short). "Short video": Brief, Script (needs approval), Edit, Review (needs approval), Publish. Context docs (profile, style guide, process, pinned in that order), playbooks for research, script and publish, and four templates. |
| **Writing** | One format, "Post" (a blog post or a newsletter issue): Idea, Outline, Draft, Edit (needs approval), Publish, with starter files (outline, draft) and one deliverable. Context docs (profile and voice, pinned) and two templates. |

Every kit comes in English and Turkish (the language of the app when you set it up). The docs contain bracketed hints
such as `[the tools you use for this stage and how]`: replace them with your own answers, by hand or together with your assistant. Setting up
never overwrites a file that already exists. You can change everything afterwards; a kit is only a start.

You can also set Studio up from an AI assistant with the MCP tool `studio_setup` (see [mcp.md](mcp.md)).

## Concepts

The examples below come from the demo project **Teacup Birding**, a fictional channel of short videos about garden
birds. It ships with the app: start Project HQ without your own content folder (`npm start` before `npm run setup`, or
the first launch of the desktop app) and open the project. Its files are in
[`content/projects/teacup-birding/studio/`](../content/projects/teacup-birding/studio/).

The Studio tab has these sections: **Productions**, **Instructions**, **Context**, **Playbooks**, **Templates**,
**Lessons**, **Characters**, **Visuals** and **Setup**.

### Formats and stages

A **format** is a kind of content with its own pipeline: an ordered list of **stages**. Teacup Birding has two formats,
"Long video" (ten stages from Brief to After publish) and "Short video" (five stages). You edit formats in
**Setup**: add, rename, reorder and remove formats and stages, and give each stage a description, a checklist, a
playbook and the **Needs approval** switch. Setup also has a text editor for `studio.json` for anything the form does
not cover; it saves only a valid file.

A format's id (and a stage's id) is derived from its name once and never changes, because productions refer to it.
Renaming changes only the name.

### Gates and approval

A stage with **Needs approval** (`"gate": true` in the file) is a **gate**: it ends only with your approval, and no
later stage can start before that. In Teacup Birding the script and the final review are gates: nothing is filmed or
recorded until the script is approved, and nothing is published until the cut is approved.

A stage moves through these states:

| State | In the app | Meaning |
| --- | --- | --- |
| `todo` | Not started | Nothing done yet. |
| `doing` | In progress | Someone works on it. |
| `review` | Awaiting approval | A gated stage is ready for you to look at. |
| `approved` | Approved | You approved a gated stage. |
| `done` | Done | An ungated stage is finished. |
| `skipped` | Skipped | Not needed for this production. |

The rules, which the app and the MCP server enforce in the same shared code:

- A production cannot enter a stage while an earlier gated stage is not approved or skipped.
- A gated stage ends with **Approve**, never with "done". Only a person approves; the app asks you to confirm.
- Only a person can skip a gated stage, and only a person can reopen a stage a person approved (or a gated stage a
  person skipped). An AI assistant can do neither.
- A production cannot be marked done while one of its gated stages is not approved or skipped.

When you finish (or approve, or skip) the current stage, the production moves on to the next stage that is not passed
yet; the board card moves to that column at once. When every stage is passed, an active production becomes **done**.
Reopening an earlier stage moves the production back to it.

### Checklists

Each stage can have a **checklist**: one item per line in Setup. A production ticks items as they become true. Ticks
are stored by the item's text, so reordering or inserting items never moves a tick to another item; changing an item's
text unticks only that item. Teacup Birding's script stage checks, among others, "The bird is on screen in the first
five seconds".

### Artefacts and templates

A format lists **starter files** (artefacts): the text files a new production starts with, each tied to a stage.
"Long video" starts with `brief.md`, `research.md`, `script.md`, `shot-list.md` and `metadata.md`. When a starter file
names a **template**, its first content comes from `templates/<name>.md`; otherwise it starts as a heading.

Templates are Markdown with placeholders that are filled in when a production starts:

| Placeholder | Becomes |
| --- | --- |
| `{{title}}` | the production title |
| `{{date}}` | the day it was created (`YYYY-MM-DD`) |
| `{{format}}` | the format name |
| `{{slug}}` | the production id (its folder name) |

Any other `{{word}}` stays as it is, so a template can carry hints for the person filling it in. Teacup Birding's
`templates/brief.md` starts like this:

```md
# Brief: {{title}}

- Format: {{format}}
- Started: {{date}}

## The question

One sentence the video answers.
```

A production can hold more text files than its format lists (**Add file** on the production page), for example
`captions.srt` or `notes.md`.

### Deliverables

**Deliverables** are what a production ends with: the published piece, a cover image, a cut-down version. A format
lists them with an optional spec ("16:9, 1920x1080"); a production records for each whether it is ready, the URL where
it lives and a note. The finished demo production "Five small brown birds" links its main video and its short.

### Asset links (external files)

Video, audio, raw footage, layered source files and other heavy media never go into the repository. Instead a
production (or a character set) keeps **external files**: a kind, a name, a link or path, an optional size and a note.
The path can be an `https://` URL or a path on your own computer (`~/Videos/my-channel/footage/`); Project HQ never
opens it, it only shows it to you and your assistant. `data:` URLs are refused, because they would put the file into
the repo after all.

### Instructions

`instructions.md` is the standing brief for your AI assistant: its role, tone, the languages you work in and the
rules it must always follow. It is read first in every session. Keep it about behaviour; put knowledge in context docs
and procedures in playbooks.

### Context and the pinned order

**Context** docs hold lasting knowledge: your profile, style guide, process, audience, what worked so far. Turn on
**Always read** on a doc to **pin** it: pinned docs are read first in every session, in the order shown under **Read
first**. **When two pinned docs disagree, the later one wins**, so put general docs first and specific ones after
them. Teacup Birding pins `profile`, `style-guide` and `process`; `numbers.md` is unpinned and read when needed.

### Playbooks

A **playbook** is a step-by-step procedure for a stage or a task, the place for tool-specific know-how ("export with
these settings", "check the captions like this"). A stage can point to a playbook; the assistant reads it before it
works on that stage. Teacup Birding has playbooks for research, script, thumbnail and publish.

### Lessons

**Lessons** are rules learned from reviews and results, one or two sentences each, grouped by an area ("script",
"packaging", "research"). A lesson is **proposed**, **active** or **retired**:

1. Your assistant (or you) proposes a lesson, usually after feedback: "Shorts end on the answer, not on 'watch the full
   video'." It shows under **Proposed**.
2. You **Accept** it (it becomes active and is followed from now on) or **Reject** it (the proposal is removed).
3. A lesson can say it **replaces** an older one; accepting it retires the old one.
4. **Retire** a lesson that no longer applies; it stays in the file but is ignored. **Reactivate** brings it back.

An assistant can only propose. Only active lessons are given to it as rules; proposed and retired ones never are.

### Character sets

A **character set** describes a recurring person or figure: a presenter, a mascot, a cast member. It has a name, a
description, small reference images with a label and a note each, external files for the heavy originals, and an
optional `guide.md` that says how to use it. Teacup Birding's mascot "Crumb" has three poses as small SVG drawings and
links to its layered source drawings and animation loops, which stay outside the repo.

### Visual sets

A **visual set** describes a look: a palette of named colours, fonts by role, reference images (layouts, palette
cards) and a `guide.md`. A production can name the visual set and the character sets it uses. Teacup Birding has
"Field notebook" (paper, ink and moss) and "Winter feeder". Colours must be real CSS colours (hex, `rgb()`, `hsl()`,
named colours and similar).

## A production from idea to done

A walk through the demo, which has a production in almost every situation.

1. **Start.** On **Productions**, press **New production**, pick the format, give a title ("Why birds sing at dawn"),
   an optional summary and a target publish date. Studio creates `productions/<id>/` with `production.json` and the
   starter files, filled from the templates. The id comes from the title (the dialog shows the folder name).
2. **Brief.** Open the production. **Next step** says what to do now ("Start Brief"). Press **Start**, fill in
   `brief.md` in the **Files** panel, tick the checklist, then **Finish**. The production moves to Research.
3. **Research.** "Why birds sing at dawn" is here: research is in progress, one of four checks ticked. The stage has a
   playbook, which your assistant reads first.
4. **Script, a gate.** "Winter feeder basics" is here: the script is **Awaiting approval**, with a note saying which
   lines need the creator's yes. Read `script.md`, then either **Approve** (confirm in the dialog) or **Send back for
   changes** with a note. Until you approve, the board card shows "Awaiting approval" and no later stage can start.
5. **Making the media.** "Why a bird taps on your window" (a short) is in Edit. The rendered clip and the narration
   are linked under **External files** with their paths and sizes, not stored.
6. **Paused.** "Build a nest box from one plank" is paused with a note explaining why. Paused productions keep their
   place; set the status back to Active to continue.
7. **Review, publish, after publish.** The second gate is the final review. After it, the publish stage fills in
   `metadata.md`, and the **Deliverables** panel records each output as ready with its URL.
8. **Done.** "Five small brown birds" has every stage passed: it is done, with its deliverables linked, its footage and
   renders listed as external files, and an activity log that shows who did what (**You** or **AI**).
9. **Learn.** Its feedback became lessons, most of them active now. Two newer proposals wait under **Lessons >
   Proposed**; one of them replaces lesson `l-1`, so accepting it retires that one.

The board shows one column per stage of the selected format, with the status filter on top. A production whose format
or current stage no longer exists, or whose `production.json` cannot be read, is kept in an **Other** column and is
never hidden.

## Working with an AI assistant

Studio works with any assistant that can read your files, and best with Project HQ's built-in MCP server, which gives
the assistant typed tools that enforce the rules above. Connecting it is described in [mcp.md](mcp.md).

**What it reads first.** The MCP tool `studio_overview` returns, in one call: the instructions, the pinned context
docs in order, the names of the other docs, the active lessons by area, the formats with their stages, the character
and visual sets, the productions in progress with their next step, the storage used, and whether the guidance is
locked. File content is passed inside clearly marked blocks with its path, as your working rules, never mixed into the
server's own instructions. Before it works on a stage, the assistant reads that stage's playbook.

**What it may do:** create productions, start stages, write and edit the production files, tick checklist items,
finish ungated stages, request approval for gated stages, record deliverables and external files, add log entries,
propose lessons, edit context docs that are not pinned, playbooks, templates and sets, add small images, and add
formats, stages and gates.

**What it may not do:** approve or skip a gated stage, reopen a stage you approved, mark a production done while a gate
is open, remove a gate, turn it off or move a stage across it (in a format that has gates it cannot remove existing
stages either; a person does that in Setup), make a lesson active, write secrets, store heavy media, or publish. Everything it
changes shows up in the Publish panel for you to review, keep or discard.

**The guidance lock.** By default the assistant cannot change `instructions.md`, the pinned context docs or the pinned
list. These steer every later session, so a page or file the assistant read that told it to "update your instructions"
would otherwise have a lasting effect. While the lock is on, the assistant proposes a lesson or tells you what to
change. To let it edit them, for example while you import an existing system, switch on **Setup > AI assistant > Let
the assistant edit instructions and pinned context**, and switch it off again when you are done. The setting is stored
as `"agentGuidance": "open"` in `studio.json`; no assistant can change it through MCP.

Without MCP, an assistant that edits the files directly (for example Claude Code in the content repo) is guided by the
`CLAUDE.md` of your content repo, but nothing enforces the rules for it; review its changes before you publish.

## Moving an existing system into Studio

Many people already have a working system: an AI project with instructions and knowledge files, a folder of skill or
procedure files, a notes folder with a style guide and checklists. Studio has a place for each part.

| What you have today | Where it goes in Studio |
| --- | --- |
| Project instructions, a system prompt, "how to behave" | `instructions.md` |
| Knowledge files the assistant must always read (profile, style guide, process) | context docs, **pinned** in a sensible order (general first, specific last) |
| Reference material read when needed (research notes, past numbers, topic lists) | context docs, not pinned |
| Step-by-step skills, SOPs, "how to do X in tool Y" | playbooks, linked from the stages that use them |
| Output skeletons (a script outline, a description layout) | templates, used by the format's starter files |
| Feedback you keep repeating, "next time do this" | lessons (proposed, then accepted by you) |
| A gold-standard past piece | a finished production kept as reference (status done or archived), with its files and deliverables |
| Brand look, colours, fonts, layout examples | a visual set |
| Presenter or mascot reference images | a character set (small images in the repo, originals as external files) |
| The workflow itself ("draft, then I review, then...") | a format with stages, checklists and gates where you want to approve |

There are two ways to do it.

**By hand in the app.** Set up Studio with the kit closest to your work (or Blank). Paste your instructions into
**Instructions**. Create one context doc per knowledge file and pin the ones that must always be read. Turn procedures
into playbooks and output skeletons into templates. In **Setup**, shape the format: one stage per step, a checklist
per stage, **Needs approval** where you want the final say, starter files and deliverables. Add your rules of thumb as
lessons. Then publish.

**With your assistant and the `studio-import` prompt.** Connect the MCP server ([mcp.md](mcp.md)), then:

1. Switch on **Setup > AI assistant > Let the assistant edit instructions and pinned context** (otherwise the import
   cannot write the instructions and pinned docs).
2. In your MCP client, run the prompt **studio-import** with the project slug and the source: a folder path on this
   computer (for example an export of your AI project or your skill files) or a pasted description.
3. The assistant reads the source without changing it, lists every part with a one-line summary, and proposes a
   mapping table like the one above, including what it would leave out. It writes nothing before you agree.
4. After you confirm, it writes the docs, the formats and the pinned order, saves the sets and small images, and
   proposes your rules as lessons. It ends with a report of what went where.
5. Review the result in the app (accept the lessons you want), switch the guidance lock back on, and publish.

**What not to bring:**

- **Secrets:** API keys, tokens, passwords, connection strings. The MCP tools refuse text that looks like a credential,
  but a refusal is a safety net, not a filter you can rely on; remove them from the source first.
- **Large media:** videos, audio, archives, layered design files, model files. Link them as external files.
- **Other people's personal data:** contact lists, private messages, photos of people who did not agree to it.

**Large or sensitive files.** Leave them where they are and record a link or a path as an external file of a production
or a character set. The path stays readable to you and your assistant on this computer, and the file itself never
leaves it.

## What is stored where

Everything lives in the project's folder in your content repo:

```
projects/<slug>/studio/
  studio.json                        formats (stages, gates, checklists, starter files, deliverables), pinned docs,
                                     guidance lock
  instructions.md                    standing instructions for the assistant
  lessons.json                       lessons (proposed, active, retired)
  context/<name>.md                  context docs
  playbooks/<name>.md                playbooks
  templates/<name>.md                templates
  assets/<file>                      small images used in the docs above
  characters/<id>/character.json     a character set (+ guide.md and small images in the same folder)
  visuals/<id>/visual.json           a visual set (+ guide.md and small images in the same folder)
  productions/<id>/production.json   a production: state of every stage, deliverables, external files, links, log
  productions/<id>/<file>            its text files (brief.md, script.md...)
  productions/<id>/assets/<file>     its small images (covers, thumbnails, key frames)
```

Names and ids (doc names, set ids, production ids, format and stage ids) use lower-case letters, digits and `-`, start
with a letter or digit and are at most 60 characters long. The JSON shapes are in
[content-format.md](content-format.md#studio). Unknown keys in the JSON files survive every save, so you can add your
own fields.

## Limits

| What | Limit | Why |
| --- | --- | --- |
| Text files | `.md .txt .json .tsv .csv .srt .vtt .html .css .js .svg`, at most 1 MB each | Text diffs well in git and loads fast in the app. |
| Images | `.png .jpg .jpeg .webp .gif .avif` at most 5 MB, `.svg` at most 1 MB (it is text) | Reference images, covers and key frames, not originals. |
| Anything else | not stored: video, audio, archives, fonts, binaries | Link them as external files instead. |
| One project's studio folder | 100 MB soft budget: the app warns from 80%; above 100% images are refused | Keeps the repo small enough to clone, push and load in the browser. |
| Production log | the last 200 entries | Keeps `production.json` small. |
| External file link | at most 2048 characters, no `data:` URLs | A link, not the file. |
| Names and ids | 60 characters | Same rule as project slugs. |

The numbers are far below what hosting allows on purpose. Everything in Studio is committed and pushed: GitHub blocks
files over 100 MB, warns above 50 MB and recommends keeping a repository under 1 GB, and every clone downloads the full
history, so a large file stays in the repo's size even after you delete it. In the PWA, unpublished edits (images
included) are kept as drafts in the browser's IndexedDB until you publish. The local server accepts at most 25 MB per
file write. **Setup > Storage** shows how much of the budget a project uses.

## Privacy

- **Everything is committed.** Studio files are ordinary content: Publish commits them and pushes them to your remote.
  Assume anything in Studio will be in your git history for good.
- **A private repository is still a remote copy.** It lives on GitHub's servers and on every machine that clones it.
  Keep it private if your Studio holds unreleased work, but do not treat it as a vault.
- **Think before you store photos of real people.** Character sets are made for reference images. For a real person,
  ask whether they agreed, keep the images small, and keep originals outside the repo as external files.
- **External file paths are visible.** A path such as `~/Videos/client-name/...` is committed as text. Name folders
  with that in mind.
- **No secrets.** Never put credentials in instructions, playbooks or production files. The MCP tools refuse obvious
  ones, but they cannot recognise every secret.

## FAQ and troubleshooting

**Studio says "studio.json could not be read".** The file is not a valid JSON object (for example after a hand edit
with a missing comma). Studio never overwrites or "fixes" it. Choose **Edit studio.json as text**, correct it and
save; only a valid file is saved. A broken `production.json` or `lessons.json` is shown the same way: the app tells you
which file to fix and does not touch it.

**A doc, set or production shows "Invalid name".** Its file or folder name breaks the naming rule (for example
capitals, spaces or more than 60 characters), usually because it was created outside the app. It is still listed, but
your assistant cannot reach it by name. Rename it to lower-case letters, digits and dashes (for a production, rename
its folder).

**"... was not saved because it kept changing elsewhere".** Something else (your assistant, another tab, an editor)
changed the same file while you saved. The app re-applies your change to the newest version when it can; when it
cannot, it stops instead of overwriting. Look at the latest state on the page and try again. In Setup, a draft that
started before such a change is not saved; discard it and edit the latest version.

**An image was refused because the studio is over budget.** Remove images you no longer need, shrink large ones, or
keep originals elsewhere and link them as external files. **Setup > Storage > Measure again** shows the new total.

**My assistant says the instructions are locked.** That is the guidance lock. Make the change yourself, accept a
lesson instead, or switch the lock off in Setup for the duration of the change.

**My assistant cannot finish the script stage.** Gated stages end with your approval. Open the production and press
**Approve**, or **Send back for changes** with a note.

**I removed a format or a stage and a production disappeared from its column.** It is in the **Other** column. Its
files are untouched; add the format or stage back, or edit the production.

**Does Studio work in the PWA (GitHub mode)?** Yes, with the same rules. Edits and images are kept as browser drafts
until you publish. The MCP server is not available there, because it runs in the local server.
