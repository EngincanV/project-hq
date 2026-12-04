# Using Project HQ

A tour of every area of the app. The [README](../README.md#usage) has the short version.

## Projects

One folder per project with a name, emoji, colour, type (mobile game, mobile app, web app, SaaS, content / channel,
other) and status (idea, building, live, paused, archived). The dashboard shows your projects as cards with roadmap
progress and store status, plus today's plan. Edit a project's details in its **Overview** tab, where you also turn
the Stores, Ads and Studio tabs on or off and link its code repositories and website. A new project of the type
*Content / channel* starts with Studio on.

Put the cards in the order you like: drag a card to its new place, or use the grip handle at its top right. With the
handle focused, the arrow keys move the card earlier or later and `Home` / `End` move it to the start or the end; a
click or tap on the handle opens *Move to start*, *Move earlier*, *Move later* and *Move to end*. The order is saved
as `order` in each `project.json`, and the sidebar uses it too. Archived projects keep their place behind the
**Show archived** toggle.

## Notes

As many Markdown notes per project as you like, with a real editor:

- Write, Split and Preview views;
- a formatting toolbar and [keyboard shortcuts](keyboard-shortcuts.md);
- task lists you can tick in the preview, tables, code blocks and links;
- images you can paste, drop or pick, saved next to the notes in `assets/` and linked with a relative path.

Notes save automatically; there is no save button.

## Roadmap

A board per project. Columns and cards are just `##` headings and `- [ ]` items in `roadmap.md`. You can add, edit,
move and tick cards, or switch to the raw Markdown. The format is in [content-format.md](content-format.md#roadmap).

**Milestones.** Group cards into versions such as "v1.5" with **Add milestone** (later **Milestones**) above the
board: give each one a name and, if you like, a due date, and mark it released when it ships (or reopen it). Choose a
card's milestone in the card editor. A strip above the board shows every milestone with its progress (done/total and
percentage) and whether it is due, overdue or released; click one to show only its cards, and cards you add while
filtered get that milestone. Deleting a milestone removes its tag from the cards but keeps the cards. The project's
dashboard card shows the progress of the active milestone (the open one with the earliest due date), and the
**Overview** tab lists them all. In the file a card's milestone is a trailing `@<id>` tag; see
[content-format.md](content-format.md#milestones).

A card that is in the plan shows a small calendar chip with its next planned day (*Today*, *Tomorrow* or a date, and
`+N` when it is planned on more days). The chip is marked as overdue when every open plan item for it is on a past
day, and a click opens that day in the planner.

## Planner

A week and month calendar across all projects. Plan a day, tag items with a project, and drag open roadmap cards from
the backlog onto a day. Today's plan is also on the dashboard. The format is in
[content-format.md](content-format.md#planner).

While you type a plan item, in a day's quick add or in the item editor, the open roadmap cards are offered as
suggestions: those of the chosen project, or of every project grouped by project, with their milestone and a
"planned" hint when they are already in the plan. Typing filters them, `↓` / `↑` move through them, `Enter` or a
click picks one and `Esc` closes the list. In quick add a picked card is added right away with its project; in the
editor it fills in the title (and the project, when none is set). You can still type any other text.

A plan item with the same project and the same title as a roadmap card stands for that card: it shows the card's
milestone, here and in today's plan on the dashboard, and the backlog shows the cards' milestones too. The link is only
the title, so ticking or renaming one side does not change the other.

## Stores

Google Play and App Store per project: package name or bundle id, status, version, listing and console links, plus a
Markdown page for listing text and release checklists. See [integrations.md](integrations.md#google-play).

## Ads

AdMob publisher and app ids, a dashboard link and a notes page for ad units and experiments. See
[integrations.md](integrations.md#admob).

## Links

Quick-launch cards for consoles and dashboards (Play Console, App Store Connect, AdMob, Firebase, Stripe, Vercel and
so on), grouped as you like. They open in a new tab; nothing is embedded.

## Studio

Content production for videos, podcasts, newsletters, posts or anything you make again and again. Set it up with a
starter kit (Blank, Video channel, Writing), then:

- **Productions:** a board with one column per stage of a format. Each production page shows the next step, every
  stage with its checklist and note (**Start**, **Finish**, **Request approval**, **Approve**, **Send back for
  changes**, **Skip**, **Reopen**), its text files, deliverables, external files (links to heavy media kept outside the
  repo), links, the visual and character sets it uses, and an activity log.
- **Instructions, Context, Playbooks, Templates:** Markdown docs for you and your AI assistant. Pin context docs with
  **Always read** and order them under **Read first**.
- **Lessons:** rules learned from feedback; accept or reject what the assistant proposes.
- **Characters, Visuals:** reference sets with small images, palettes, fonts and a guide.
- **Setup:** formats, stages, gates (**Needs approval**), checklists, starter files and deliverables; the switch that
  lets the assistant edit instructions and pinned context; storage use; `studio.json` as text.

The full guide is in [studio.md](studio.md).

## Publish

See every unpublished change, write (or accept) a commit message, discard changes one by one, and publish. Open the
panel with `Mod+Shift+U`. Studio files are grouped under **Studio** with their section (for example *Studio ›
Productions › ep-1 › script.md*) and open the matching Studio page. Details in [publishing.md](publishing.md).

## Live refresh

In local mode the app notices changes made to the content folder by other tools (an editor, Claude Code, an assistant
connected over MCP, `git pull`) and refreshes within a few seconds. See [claude-code.md](claude-code.md).

## Settings

Choose your content folder, connect GitHub (PWA mode), pick the theme (light, dark, system) and, in the desktop app,
turn on Open at login. In local mode, **Claude (MCP)** turns the built-in MCP server on, read-only or off, shows the
connection snippets for Claude Code, Claude Desktop and HTTP, and regenerates the token; see [mcp.md](mcp.md). The
language switch (English, Türkçe) is in the top bar. All settings are listed in
[configuration.md](configuration.md#in-app-settings).
