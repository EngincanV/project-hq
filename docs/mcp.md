# The MCP server: Project HQ in Claude

Project HQ has a built-in [Model Context Protocol](https://modelcontextprotocol.io) (MCP) server. Connect Claude Code,
Claude Desktop or another MCP client to it, and the assistant can read and update your projects, notes, roadmaps,
plan and [Studio](studio.md) through typed tools that keep the file formats valid and the rules enforced. The
assistant edits files; you review the changes and publish them in the app, as always.

- [Requirements](#requirements)
- [Connecting](#connecting)
- [How it runs](#how-it-runs)
- [Tool reference](#tool-reference)
- [Prompts and resources](#prompts-and-resources)
- [How to work with it](#how-to-work-with-it)
- [Safety rules](#safety-rules)
- [An example session](#an-example-session)
- [Troubleshooting](#troubleshooting)

## Requirements

- Project HQ in **local mode**: run from source (`npm start`, `npm run dev`) or the **desktop app**. The MCP server is
  part of the local server.
- **Your own content folder.** The demo content is a temporary copy that is deleted when the app stops, so connecting
  an assistant to it is only useful for a quick look (see [Demo mode](#demo-mode)).
- An MCP client, for example [Claude Code](https://docs.claude.com/en/docs/claude-code/overview) or Claude Desktop.

The MCP server is **not available in the PWA (GitHub mode)**: there is no server there. If you use Project HQ on your
phone, run it from source or as the desktop app on your computer for assistant work, publish, and the phone picks the
changes up after **Refresh**. An assistant can also edit a clone of the content repo directly, guided by its
`CLAUDE.md` (see [claude-code.md](claude-code.md)).

## Connecting

Open **Settings > Claude (MCP)** in the app. It shows ready-made connection snippets for this installation, with the
real paths filled in, and copy buttons. Use them rather than typing the commands yourself. The snippets below show the
shapes with placeholder paths.

### Claude Code

Run the command from Settings once in a terminal. `--scope user` makes the server available in all your projects.

From source (`npm start`), the command starts the stdio server with the Node.js that runs your Project HQ:

```sh
claude mcp add --transport stdio --scope user project-hq -- /path/to/node /path/to/project-hq/server/mcp/stdio.mjs
```

Settings adds `--root <folder> --content-dir <name>` when the content folder comes from the `HQ_ROOT` environment
variable (the stdio process could not find it otherwise), `--read-only` when `HQ_MCP=read-only` is set in the
environment, and `--port <n>` when the server does not run on the configured port.

From the desktop app on macOS, the command starts the app's own binary as plain Node.js (`ELECTRON_RUN_AS_NODE=1`), with
the entry script inside the app and the app's settings folder:

```sh
claude mcp add --env ELECTRON_RUN_AS_NODE=1 --transport stdio --scope user project-hq -- \
  '/Applications/Project HQ.app/Contents/MacOS/Project HQ' \
  '/Applications/Project HQ.app/Contents/Resources/app.asar/server/mcp/stdio.mjs' \
  --user-data-dir '/Users/<you>/Library/Application Support/Project HQ'
```

On **Windows**, Settings writes the command for **Command Prompt (cmd)**, with double quotes around paths that
contain spaces (`"C:\Users\<you>\AppData\Local\Programs\Project HQ\Project HQ.exe"`). Run it in cmd.

### Claude Desktop

Add the block from Settings to `claude_desktop_config.json` (in Claude Desktop: **Settings > Developer > Edit
Config**). If the file already lists other servers, put the `project-hq` entry inside the existing `mcpServers`. Then
restart Claude Desktop. For the desktop app on macOS it looks like this:

```json
{
  "mcpServers": {
    "project-hq": {
      "command": "/Applications/Project HQ.app/Contents/MacOS/Project HQ",
      "args": [
        "/Applications/Project HQ.app/Contents/Resources/app.asar/server/mcp/stdio.mjs",
        "--user-data-dir",
        "/Users/<you>/Library/Application Support/Project HQ"
      ],
      "env": { "ELECTRON_RUN_AS_NODE": "1" }
    }
  }
}
```

From source, `command` is the absolute path of your `node` and `args` holds the path of `server/mcp/stdio.mjs` (plus the
extra flags above when needed); there is no `env`. The absolute path matters: apps started from the Dock or the Start
menu often do not see your shell's `PATH`, so a bare `node` may not be found.

### HTTP

Clients that speak MCP over HTTP can use the endpoint directly while the app runs:

```sh
claude mcp add --transport http --scope user project-hq http://127.0.0.1:4173/api/mcp --header 'Authorization: Bearer <token>'
```

Settings shows the URL, the header and this command with the token (hidden on screen, copied in full). In the desktop
app the port can change between launches (the app reuses the last port, but takes a random one when it is busy), so
prefer stdio there.

## How it runs

### stdio and HTTP

- **HTTP:** `POST /api/mcp` on the local server, one JSON-RPC message per request, answered with JSON (no event
  stream, no sessions). It needs `Authorization: Bearer <token>`, keeps the API's host and origin checks, and accepts
  bodies up to 8 MB (a 5 MB image fits as base64). It works only while the app runs.
- **stdio:** `node server/mcp/stdio.mjs` (or `npm run mcp`), started by your MCP client. One JSON-RPC message per line;
  logs go to stderr. It finds the content folder the same way the app does (`.env.local` or the environment from
  source, `settings.json` with `--user-data-dir` for the desktop app) unless you pass `--root`.

stdio options:

| Option | What it does |
| --- | --- |
| `--root <dir>` | Content repository folder (default: the app's configured folder). |
| `--content-dir <name>` | Content sub-folder of the root (default: `content`). |
| `--user-data-dir <dir>` | Use the desktop app's `settings.json` in this folder. |
| `--read-only` | Offer read-only tools only. |
| `--port <n>` | Port of a running Project HQ to forward to (default: the configured port). |
| `--no-proxy` | Never forward; always work on the files directly. |
| `-h`, `--help` | Show the options. |

### Forwarding to the running app

When Project HQ is running and serves the same content folder, the stdio server **forwards every message to the app's
`/api/mcp`**. Writes then share the app's queue with your own edits, so the two never interleave. When the app is not
running, the stdio server works on the files directly. Either way the open app shows the changes through live refresh
within a few seconds.

- Before it sends the token, the stdio server checks that the program on the port really is your Project HQ: it asks
  for a proof that only a holder of the same token can compute (`GET /api/mcp/hello`), so the token never goes to
  another program.
- It checks again every few seconds and before every write in direct mode, so a session started before the app picks
  the app up later, and the other way round. It never writes behind the app's back.
- When a forwarded write gets no answer (a timeout, the app closed mid-request), it is **not** repeated: the assistant
  gets an error saying the change may or may not have happened and that it should read the current state first.
- Any HTTP refusal from the app (401, 404, 413 and so on) comes back to the client as an error for the same request, so
  a client never waits forever.

Forwarding works with `npm start`, the desktop app, `npm run dev` and `vite preview`. The app always answers the check
for the port you reach it on, and the command shown in Settings > Claude (MCP) carries `--port` when the app does not
run on the configured port (for example the Vite dev server on 5173).

### Demo mode

Without a content folder Project HQ serves a throw-away demo copy that exists only inside the running app. The HTTP
endpoint works on that copy. The stdio server refuses to start on demo content unless the app is running (it then
forwards to it); otherwise it tells you to choose a content folder or start the app.

### On, read-only, off

**Settings > Claude (MCP) > MCP server** has three modes:

| Mode | What happens |
| --- | --- |
| **On** (default) | Every tool is available. |
| **Read-only** | Only the tools that read are listed; the others are refused. |
| **Off** | `/api/mcp` answers 404; the stdio server does not start, and one already running answers every request with an error saying MCP was turned off in Settings. |

The mode is stored as `HQ_MCP=on|read-only|off` in `.env.local` (from source) or `"mcp"` in the desktop app's
`settings.json`. Settings writes it for you. When `HQ_MCP` is set in the environment, it wins and Settings cannot change
it. A change takes effect at once, also for a stdio server that is already running: the app reads the mode on every
request, and a stdio server that works on the files directly reads it again before each request when the settings file
changed. In read-only mode the write tools disappear from the next tool list and are refused. `--read-only` makes one
stdio server read-only whatever the mode is.

### The token

HTTP clients authenticate with a random bearer token (256 bits). It is created the first time it is needed and stored
as `HQ_MCP_TOKEN` in `.env.local` (from source, other lines untouched) or `"mcpToken"` in the desktop app's
`settings.json`. `HQ_MCP_TOKEN` in the environment wins over `.env.local`.

**Settings > Claude (MCP) > Regenerate token** replaces it; the old one stops working at once. Update HTTP clients with
the new token. stdio connections are not affected: the stdio server reads the token from the same settings file when
it needs it. Treat the token like a password: anyone who has it and can reach `127.0.0.1` on your computer can change
your content. Never commit `.env.local`. When the token comes from the environment, Settings cannot regenerate it.

## Tool reference

48 tools. **R** = reads only (listed in read-only mode), **W** = writes, **W!** = deletes or removes something.
Every write accepts an optional `expected_hash` where it changes an existing file (see
[How to work with it](#how-to-work-with-it)).

### Projects and overview

| Tool | What it does | |
| --- | --- | --- |
| `hq_overview` | One call to start a session: today's date, every project (type, status, modules, note count, roadmap columns and first open cards, active milestone, Studio counts), the plan for the next 7 days and the unpublished changes. | R |
| `project_list` | Every project with slug, name, type, status, tagline, emoji and modules. | R |
| `project_get` | One project: its full `project.json` and hash, roadmap column counts, notes and other files. | R |
| `project_create` | Creates a project like the app does (`project.json`, a starter roadmap and a welcome note); the slug comes from the name. | W |
| `project_update` | Changes fields of `project.json` and keeps every other key: name, tagline, type, status, emoji, colour, order, modules (merged key by key), website, milestones (add, update, remove). | W |

### Notes

| Tool | What it does | |
| --- | --- | --- |
| `note_list` | A project's notes with title and a snippet; optional word filter. | R |
| `note_read` | A note's Markdown, title and hash. | R |
| `note_write` | Creates or changes a note: replace (default), create (never overwrites) or append. | W |
| `note_delete` | Deletes a note (you can still discard the deletion before publishing). | W! |

### Roadmap

| Tool | What it does | |
| --- | --- | --- |
| `roadmap_get` | The board: columns and cards with id, title, milestone, done and details. | R |
| `roadmap_add_card` | Adds a card to a column (at the end or a position), with optional details and milestone. | W |
| `roadmap_update_card` | Changes a card: title, details, done, milestone, and moves it to another column or position. | W |

### Plan

| Tool | What it does | |
| --- | --- | --- |
| `plan_get` | Plan items between two dates (default: the next 7 days, at most 92), grouped by day, optionally for one project. | R |
| `plan_add_item` | Adds an item to a day, optionally tagged with a project. | W |
| `plan_update_item` | Changes an item: done, text, project, date (also across months), or deletes it. | W! |

### Search, changes and files

| Tool | What it does | |
| --- | --- | --- |
| `search` | Finds lines that contain every word of a query in the content's text files, optionally in one project. | R |
| `changes_list` | The unpublished changes (git status of the content folder). There is no publish tool. | R |
| `file_list` | Files in the content folder, optionally under a prefix. Dot-files are never listed. | R |
| `file_read` | A text file's content and hash (text types only, at most 1 MB). | R |
| `file_write` | Creates or replaces a text file. Refuses the typed JSON files (`project.json`, `studio.json`, `production.json`, `lessons.json`, `character.json`, `visual.json`) and unsafe SVG. | W |

### Studio: setup, docs and lessons

| Tool | What it does | |
| --- | --- | --- |
| `studio_overview` | One call to start Studio work: instructions, pinned context in order, other docs, active lessons, formats and stages, sets, productions in progress with their next step, storage use, whether the guidance is locked. Says so when Studio is not set up. | R |
| `studio_setup` | Sets Studio up from a starter kit (`blank`, `video`, `writing`; English or Turkish) and turns the tab on. Never overwrites a file. | W |
| `studio_config_update` | Replaces the formats and/or the pinned list in `studio.json`. Refused when the config is invalid, when it would remove a format or stage that productions use, when it would weaken a gate, or when it changes the pinned list while the guidance is locked. | W |
| `studio_doc_list` | The docs (instructions, context, playbooks, templates) with title and size; pinned docs are marked. | R |
| `studio_doc_read` | One doc's Markdown, title and hash. | R |
| `studio_doc_write` | Creates or changes a doc (replace, create, append). Instructions and pinned docs only while the guidance is open. | W |
| `studio_doc_delete` | Deletes a context doc, playbook or template that `studio.json` does not use. | W! |
| `studio_lesson_list` | Lessons with area, status, date, source and what they replace; filter by status and area. | R |
| `studio_lesson_propose` | Proposes a lesson. It is always saved as proposed; you accept or reject it in the app. | W |

### Studio: character and visual sets, images

| Tool | What it does | |
| --- | --- | --- |
| `studio_character_list` | Character sets with name, description and image count. | R |
| `studio_character_get` | One set: its JSON and hash, `guide.md`, the files in its folder and missing images. | R |
| `studio_character_save` | Creates or changes a character set: name, description, image labels and notes, external files, guide. | W |
| `studio_visual_list` | Visual sets with name, description and image count. | R |
| `studio_visual_get` | One set: its JSON and hash, `guide.md`, the files in its folder and missing images. | R |
| `studio_visual_save` | Creates or changes a visual set: name, description, palette, fonts, image labels and notes, guide. | W |
| `studio_image_add` | Stores one small image in a character set, a visual set, a production's `assets/` or the studio's `assets/` (for docs), from base64 or from a file path on this computer (the file is copied into the content repo). | W |

### Studio: productions

| Tool | What it does | |
| --- | --- | --- |
| `studio_production_list` | Productions with format, status, current stage, next step, due date and progress (default: active and paused). | R |
| `studio_production_get` | Everything to continue one production: fields and hash, every stage with state, gate, playbook, note and checklist, the next step, files, deliverables, external files and the last 20 log entries. | R |
| `studio_production_create` | Starts a production of a format: `production.json` plus the starter files from their templates. | W |
| `studio_production_update` | Changes title, summary, status, due and publish dates, visual set, character sets and links. "done" is refused while a gate is open. | W |
| `studio_stage_update` | Moves a stage: `start`, `request_approval`, `finish` (ungated stages), `reset`, or `note`. Enforces the gate rule. | W |
| `studio_checklist_update` | Ticks or unticks checklist items of a stage. | W |
| `studio_artifact_read` | A text file of a production with its title and hash. | R |
| `studio_artifact_write` | Creates or changes a text file in a production folder (not `production.json`). | W |
| `studio_deliverable_update` | Records a deliverable: done, URL, note. | W |
| `studio_asset_attach` | Records an external file (a link or path to heavy media that stays outside the repo), or updates one. | W |
| `studio_asset_remove` | Removes an external file link (the file itself is not touched). | W! |
| `studio_log_add` | Adds an entry to a production's log. | W |

Each tool's full description and input schema is what your client shows; they are written for the model and say
which tool to call next.

## Prompts and resources

**Prompts** are ready-made starting points your client offers (in Claude Code they appear as slash commands):

| Prompt | Arguments | What it does |
| --- | --- | --- |
| `plan-my-week` | `focus` (optional: a project slug or theme), `capacity` (optional: how much time you have) | Looks at your projects, roadmaps and plan, proposes the next 7 days and, after you agree, adds them to the planner. |
| `studio-start-production` | `project`, `topic` (optional) | Reads the Studio setup, agrees on topic and format with you, creates the production and works through the first stages, stopping at gates. |
| `studio-continue-production` | `project`, `production` (optional) | Picks up a production where it stopped and does its next step, respecting approvals. |
| `studio-capture-lessons` | `project`, `production` (optional) | Turns feedback and results into lesson proposals, shows them to you first, then proposes the ones you keep. |
| `studio-import` | `project`, `source` (a folder path on this computer or a pasted description) | Moves an existing system into Studio after you agree to a mapping. See [studio.md](studio.md#moving-an-existing-system-into-studio). |

**Resources** are read-only documents a client can attach:

| URI | What it is |
| --- | --- |
| `hq://projects` | Every project with slug, name, type, status, tagline and modules (JSON). |
| `hq://projects/{slug}` | One project at a glance: status, modules, roadmap and its plan for the next 7 days (Markdown). |
| `hq://projects/{slug}/studio` | The same as `studio_overview` (Markdown). |
| `hq://projects/{slug}/studio/instructions` | The project's `instructions.md`. |
| `hq://projects/{slug}/studio/docs/{kind}/{name}` | One context doc, playbook or template. |
| `hq://projects/{slug}/studio/productions/{id}` | The same as `studio_production_get` (Markdown). |

## How to work with it

- **The assistant edits files; you publish.** Every change lands in your content folder as an ordinary unpublished
  change. You see it in the Publish panel (`Mod+Shift+U`), discard what you do not want, and publish. There are no
  tools to publish, discard or pull, on purpose.
- **Read before writing.** Every read returns a `hash` (SHA-256 of the text). Passing it back as `expected_hash` makes a
  write fail when the file changed in the meantime, for example because you edited it in the app. The assistant then
  reads again and reapplies its change instead of overwriting yours.
- **Typed tools over `file_write`.** Notes, roadmaps, plans, `project.json` and every Studio file have their own tools.
  They change only what they touch, keep unknown keys and lines, and enforce the rules below. `file_write` is for text
  files no typed tool covers.
- **Start with an overview.** `hq_overview` for general work, `studio_overview` for Studio work. The server's
  instructions tell the model to do this.

## Safety rules

What you will notice as a user:

- **Gates.** The assistant can request approval but never approve or skip a gated stage, never reopen a stage you
  approved, never start a stage behind an open gate and never mark a production done while a gate is open. Through
  `studio_config_update` it can add stages and gates but not remove a gate, turn it off, or move a stage across it;
  in a format with gates it cannot remove existing stages either. It is told to ask you instead.
- **Lessons.** The assistant can only propose lessons. You accept them in **Studio > Lessons**.
- **Guidance lock.** `instructions.md`, the pinned context docs and the pinned list are locked for the assistant unless
  you switch on **Studio > Setup > Let the assistant edit instructions and pinned context**. The assistant can never
  change that switch. See [studio.md](studio.md#working-with-an-ai-assistant).
- **No secrets.** Every text the tools write (including link URLs and external file paths) is scanned, and the write is
  refused when it contains something that looks like a credential: GitHub tokens, AWS keys, private key blocks,
  `sk-...` API keys, Stripe keys and webhook secrets, Slack tokens and webhook URLs, Google API keys and OAuth client
  secrets, npm tokens, JSON Web Tokens, passwords in URLs (`scheme://user:password@`), bearer tokens, tokens in URL
  query parameters, and the server's own MCP token. JSON-escaped forms are caught too. The refusal names the kind of
  secret, never the value. The scan looks for known shapes; it cannot recognise every secret.
- **Paths and file types.** Every path stays inside the content folder: no `..`, no absolute paths, no dot-files or
  dot-folders, symlinks resolved. Names the assistant creates use plain ASCII (letters, digits, `.`, `_`, `-`, at most
  100 characters, no leading dot, no Windows device names); files you named otherwise can still be read and changed
  under their exact name. Only text
  files of the Studio types are written as text (at most 1 MB), and `.json` must be valid JSON.
- **Images.** `.png .jpg .jpeg .webp .gif .avif` up to 5 MB and `.svg` up to 1 MB; the file content must match its
  extension (a renamed video is refused). An SVG must be self-contained: an allowlist of elements, no scripts, event
  handlers, `foreignObject`, DOCTYPE or entity declarations, `javascript:` anywhere, links and `url()` only to
  `#fragments` (so no external or embedded images), and no style rules that load anything. Video, audio, archives and
  other heavy files are refused with a pointer to `studio_asset_attach`. When the studio is over its 100 MB budget,
  images are refused. A `source_path` must be the absolute path of a regular image file of at most 5 MB (not a link,
  folder or device, not inside a `.git` folder); the tool copies it into your content repo, so the assistant is told
  to use only files you pointed it to.
- **Limits.** The [Studio limits](studio.md#limits) apply to every write, and an HTTP request carries at most 8 MB.
- **Read-only mode** hides every write tool, for HTTP and stdio.

The threat model behind these rules, including what they do not protect against, is in
[security.md](security.md#mcp-server).

## An example session

With the demo content (or your own Studio) and Claude Code connected:

> **You:** Continue the winter feeder video in teacup-birding.

1. Claude calls `studio_overview` for `teacup-birding` and reads the instructions, the pinned docs and the active
   lessons.
2. It calls `studio_production_get` for `winter-feeder-basics`. The next step is "await approval": the script is in
   review, and the note says two personal lines need your yes.
3. It tells you the script is waiting for your approval in Project HQ and which lines to look at. If it tried to start
   the next stage anyway, the tool would refuse ("The stage "Script" must be approved before ... can start").
4. You open the production in the app, read `script.md`, and press **Approve**.
5. You ask Claude to go on. It calls `studio_stage_update` with `start` for the visual plan, reads the stage's
   checklist, writes `shot-list.md` with `studio_artifact_write`, records the missing footage as a note, and ticks the
   items that are really done with `studio_checklist_update`.
6. You give feedback ("keep the mascot to the intro"). Claude proposes it as a lesson with `studio_lesson_propose`; it
   waits under **Lessons > Proposed** until you accept it.
7. You open the Publish panel, review the changed files and publish.

## Troubleshooting

**401 Unauthorized after regenerating the token.** HTTP clients still send the old token. Copy the HTTP command or
header again from **Settings > Claude (MCP)** and update the client (for Claude Code: `claude mcp remove project-hq`,
then add it again). A stdio server that reports this error forwards with a token that no longer matches the app's
(for example when `HQ_MCP_TOKEN` is set in one environment but not the other); restart it from the same settings.

**The HTTP URL stopped working after a restart.** The port changed (another program took it, or `PORT` changed).
Copy the URL again from Settings, or use stdio, which follows the app's port.

**The server does not start after switching Node.js versions.** From source, the snippet uses the absolute path of the
Node.js that ran Project HQ when you copied it. After switching versions (for example with a version manager) that
path may no longer exist. Copy the command again from Settings, and remove and re-add the server in your client.

**The app is not running.** HTTP needs the app. stdio works without it on your own content folder (writes go straight
to the files, and the app shows them when it opens), but not on the demo content.

**"Studio is not set up in <project>".** The project has no `studio.json`. Set Studio up in the app (Studio tab) or let
the assistant call `studio_setup` with a kit. Turning the Studio module on in Overview only shows the tab.

**"The MCP server is turned off".** The mode is Off. Turn it on in **Settings > Claude (MCP)** (or remove `HQ_MCP=off`).

**A tool is "not available: the MCP server is in read-only mode".** Switch the mode to On, or remove `--read-only`
from the client's configuration.

**Changes do not show up in the app.** The app sees the assistant's changes through live refresh (every 3 seconds by
default, `HQ_WATCH_INTERVAL_MS`, and on window focus). If it is set to `0`, reload or navigate.
