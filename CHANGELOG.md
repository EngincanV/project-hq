# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.5.0] - 2026-12-05

### Added

- **Studio**, a new project tab for content you make again and again (videos, podcasts, newsletters, posts). Define
  formats with ordered stages, checklists, starter files and deliverables, and mark the stages that need your
  approval (gates): no later stage starts before you approve, and only a person approves. Every production moves
  across a board by stage and has a page with its next step, stage actions, files, deliverables, external files
  (links to heavy media kept outside the repo), links, sets and an activity log. Next to it: standing instructions,
  context docs with a pinned reading order (later docs win), playbooks, templates with `{{title}}`, `{{date}}`,
  `{{format}}` and `{{slug}}`, lessons that move from proposed to active, character sets and visual sets. Starter kits:
  Blank, Video channel and Writing, in English and Turkish. Files are limited to text (1 MB) and small images (5 MB,
  SVG 1 MB) with a 100 MB budget per project. Works in local mode and in the PWA. See
  [docs/studio.md](docs/studio.md), including how to move an existing system (AI project instructions and knowledge
  files, skill files, a notes folder) into it.
- **MCP server** built in: Claude Code, Claude Desktop and other MCP clients can read and update projects, notes,
  roadmaps, the plan and Studio through 48 typed tools, five prompts (`plan-my-week`, `studio-start-production`,
  `studio-continue-production`, `studio-capture-lessons`, `studio-import`) and resources. Over HTTP (`POST /api/mcp`
  with a bearer token) and stdio (`npm run mcp`, or the desktop app's own binary in run-as-node mode), forwarding to
  the running app when there is one. The assistant cannot publish, approve or skip gates, reopen approved stages,
  activate lessons or, unless you allow it, change the instructions and pinned context; writes that look like
  credentials are refused. See [docs/mcp.md](docs/mcp.md).
- **Settings > Claude (MCP)** with copyable connection snippets for Claude Code, Claude Desktop and HTTP, an On /
  Read-only / Off switch and **Regenerate token**. New settings `HQ_MCP` and `HQ_MCP_TOKEN` (desktop: `mcp` and
  `mcpToken` in `settings.json`); see [docs/configuration.md](docs/configuration.md).
- **Project type "Content / channel"** (`content`), which starts with only the Studio tab on, and the module flag
  `modules.studio` in `project.json` that the Overview form can switch on for any project.
- **Demo project "Teacup Birding"**, a fictional garden-birds video channel with a full Studio: two formats, five
  productions in different stages, lessons, a character set and two visual sets. Demo mode shifts its dates to today
  like the rest of the demo.
- The Publish panel groups Studio files under **Studio** and links them to their Studio page.
- `npm run desktop:smoke` also starts the MCP stdio server the way the desktop app tells clients to, once working on
  the files directly and once forwarding to the app.

### Changed

- The `CLAUDE.md` of an existing content repo is not updated for you (`npm run setup` never overwrites it). To teach
  coding agents the Studio files and rules, copy the new [`templates/content-repo/CLAUDE.md`](templates/content-repo/CLAUDE.md)
  over it (or merge it by hand if you edited yours), then commit it yourself: it lives outside the content folder, so
  Publish does not commit it.
- Existing content keeps working; there is nothing to migrate. Studio files are only created when you set Studio up
  in a project.

## [0.4.0] - 2026-11-29

### Added

- **Milestones** (versions) per project. The roadmap tab shows a strip with each milestone's progress (done/total and
  percentage) and its due date, overdue or released state; click a milestone to show only its cards. The
  **Milestones** dialog adds, renames and deletes milestones, sets a due date and marks them released or reopens them.
  The card editor has a milestone select, and a card added while the board is filtered gets that milestone. The
  overview lists every milestone with its progress.
- **Sortable project cards** on the dashboard: drag and drop them, or use the grip handle (arrow keys, Home and End, or
  a click or tap for *Move to start*, *Move earlier*, *Move later* and *Move to end*). The order is saved as `order` in
  `project.json`, and the sidebar follows it.
- **Task picker** in the planner: the quick add and the item editor suggest the open roadmap cards (filtered as you
  type, of the chosen project or of all projects grouped by project, with their milestone and whether they are already
  planned). In quick add, picking one adds the card's title and project; in the editor it fills in the title, and the
  project when none is set.
- Plan items show the milestone of the roadmap card they stand for (same project and same title), on the planner and
  in today's plan on the dashboard; the backlog panel shows milestones too.
- Roadmap cards that are planned show a chip with the day (*Today*, *Tomorrow* or a date, `+N` for more days, marked
  when every open plan item is on a past day) that opens that day in the planner. Ticking one side never ticks the
  other.
- Content format: an optional `milestones` list in `project.json` (`id`, `name`, optional `due` and `released`
  dates), and a trailing `@<id>` tag on a card's first line in `roadmap.md` to put the card in a milestone. Existing
  content keeps working; there is nothing to migrate. See [docs/content-format.md](docs/content-format.md#milestones).

### Changed

- A dashboard card's progress bar shows the active milestone (the open one with the earliest due date) when the
  project has one, instead of the whole roadmap.
- Demo mode moves the demo milestones' dates along with the plan, so the demo stays current.
- The macOS install steps in the README and `docs/desktop.md` now lead with removing the quarantine flag, since
  right-click > **Open** no longer skips Gatekeeper on macOS 15 and later.

### Fixed

- Unsigned macOS builds are now ad-hoc signed (with hardened runtime off), so a downloaded copy no longer opens with
  "Project HQ is damaged and can't be opened" on Apple silicon. It shows the regular "could not verify" warning, which
  **System Settings > Privacy & Security > Open Anyway** gets past.

## [0.3.0] - 2026-11-27

### Changed

- **Publish** (local mode) now syncs safely with the remote: it commits every change in the content folder (also those
  made by tools such as Claude Code), fetches, rebases onto the upstream and pushes, retrying once when another push
  got in between. A conflict aborts the rebase without losing or publishing anything, and the panel lets you keep your
  version, keep the remote one or edit the file by hand. A publish that does not reach the remote leaves the changes
  unpublished, so it can simply be retried.
- **Refresh** brings in remote commits with a fast-forward or a rebase of local commits instead of `git pull --ff-only`.

### Added

- The editor no longer overwrites a file that changed on disk while you had unsaved typing; it asks whether to use your
  version, load the one on disk or cancel.
- The top bar says when the remote has new commits (background `git fetch` on start and window focus) and offers
  **Sync now**.

## [0.2.0] - 2026-11-26

### Added

- Desktop app for macOS (dmg and zip, Apple silicon and Intel) and Windows (installer), built with Electron from the
  same codebase as the web app. It runs the same local server in its own sandboxed window.
- Choose the local content folder from **Settings > Local repository**, with **Test connection** (git found, folder,
  repository, branch, remote, content files) and **Save**. The app switches folders without a restart.
- Desktop only: native **Choose folder** picker, **Open at login** switch, version display and an update notice.
- Automatic updates from GitHub Releases on Windows and signed macOS builds; unsigned macOS builds show a link to the
  new release.
- PATH fix for apps started from Finder or the Start menu, so your git, SSH agent and credential helpers keep working.
- `npm run desktop:dev`, `desktop:build`, `desktop:smoke` and `icons:desktop` scripts.
- Desktop release workflow that builds installers on `v*` tags, smoke-tests the packaged app on macOS and Windows and
  uploads the files to a draft release. It can also be run by hand to test packaging without a release.
- Issue forms, pull request template, Code of Conduct, Dependabot configuration and this changelog.

### Changed

- The local server is started through a shared `startServer()` and a single config module for web (`.env.local`) and
  desktop (`settings.json`). The Host allow-list also checks the bound port.
- Frontend libraries moved to `devDependencies`; the packaged app only ships `electron-updater`.
- The README is shorter, and the detailed documentation moved to focused pages under `docs/`.

### Fixed

- The embedded Vite dev server uses `server.ws` (Vite 8).
- The desktop demo points to the folder form instead of `npm run setup`.

## [0.1.0] - 2026-11-26

First public release.

### Added

- Projects with name, emoji, colour, type and status, and a dashboard with roadmap progress and store status.
- Markdown notes with Write, Split and Preview views, a formatting toolbar, task lists and image upload.
- Roadmap board per project, stored as headings and task items in `roadmap.md`.
- Planner with week and month views across all projects, and today's plan on the dashboard.
- Google Play, App Store and AdMob tracking (ids, status, versions, links and notes) and quick-launch link cards.
- Publish panel: review changes, discard them one by one, and commit and push with your own git.
- Local mode (Node server bound to `127.0.0.1`) and PWA mode (GitHub API with a fine-grained token).
- Live refresh of content changes made outside the app (local mode).
- `npm run setup` to create a content repository, with an optional `CLAUDE.md` template for coding agents.
- English and Turkish UI, light and dark themes.
- `.env.example`, `SECURITY.md` and documentation for using Project HQ with Claude Code.

### Security

- Hardened the local publish flow against clickjacking, symlinks and git option injection.
- Ignore environment files, keys and credentials in git.

[Unreleased]: https://github.com/EngincanV/project-hq/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/EngincanV/project-hq/releases/tag/v0.5.0
[0.4.0]: https://github.com/EngincanV/project-hq/releases/tag/v0.4.0
[0.3.0]: https://github.com/EngincanV/project-hq/releases/tag/v0.3.0
[0.2.0]: https://github.com/EngincanV/project-hq/releases/tag/v0.2.0
[0.1.0]: https://github.com/EngincanV/project-hq/tree/b564b78
