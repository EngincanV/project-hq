# Development

Read [CONTRIBUTING.md](../CONTRIBUTING.md) for conventions and [ARCHITECTURE.md](ARCHITECTURE.md) for how the app is
built.

## Commands

```sh
npm run dev               # Vite dev server with the local API (hot reload)
npm test                  # unit and integration tests (Vitest)
npm run typecheck         # TypeScript
npm run build             # type-check and production build into dist/
npm run sandbox -- 5190   # dev server on a throw-away git copy of the demo content (publishing works)
npm run mcp -- --root <content repo> --no-proxy   # the stdio MCP server on a folder (see docs/mcp.md)
```

To try the MCP server without touching your own content, copy `content/` to a temporary folder and point `npm run mcp
-- --root` at it. The server speaks JSON-RPC on stdin and stdout, one message per line, so you can pipe
`initialize`, `tools/list` and `tools/call` messages into it.

`npm run dev` follows the same rule as `npm start`: it shows demo content until a folder is chosen in Settings,
`npm run setup` has been run, or `HQ_ROOT` is set. Desktop commands are in
[desktop.md](desktop.md#run-and-build-from-source).

## How it fits together

```
             ┌──────────────── browser ─────────────────┐
             │  React app (src/)                        │
             │  features/* ── data/* ── storage adapter │
             └───────────────┬───────────────┬──────────┘
                 local mode  │               │  github (PWA) mode
                             ▼               ▼
         ┌──────────────────────────┐   ┌──────────────────────────┐
         │ Local API (server/)      │   │ api.github.com           │
         │ Node, 127.0.0.1 only     │   │ fine-grained token,      │
         │ files + git CLI          │   │ drafts in IndexedDB      │
         └────────────┬─────────────┘   └────────────┬─────────────┘
                      ▼                              ▼
         your content repo on disk          your content repo on GitHub
         (<HQ_ROOT>/content/...)            (<owner>/<repo>/<content dir>/...)
```

- **The app** (`src/`) is React and TypeScript with plain CSS modules. Every feature reads and writes files through one
  small storage interface (`src/storage/types.ts`), so it does not care where the files live.
- **Local mode** (`npm start`, `npm run dev`, or the desktop app): a zero-dependency Node server (`server/`) serves the
  app and a local API on `127.0.0.1`. The API reads and writes files in your content folder and runs your own `git` for
  Publish, Discard and Refresh. It also exposes a cheap fingerprint of the content folder that the app polls, which is
  how outside changes show up without a reload.
- **PWA / GitHub mode** (static hosting such as GitHub Pages): there is no server. The app talks to the GitHub REST API
  with a fine-grained token you enter in Settings. Edits are kept as drafts in the browser and Publish makes one commit.
- **Desktop app** (Electron): the same local mode in its own window. It starts the same server (`startServer()` in
  `server/server.mjs`) on a free `127.0.0.1` port and shows it; only where settings are stored differs.
- **The app picks its mode by itself**: if `./api/health` answers, it is local mode; otherwise GitHub mode.
- **MCP server** (`server/mcp/`): in local mode the same server answers MCP clients on `POST /api/mcp`, and
  `server/mcp/stdio.mjs` serves stdio clients (forwarding to the running app when there is one). Its tools use the same
  file layer (`server/content-fs.mjs`) and write queue as the API.
- **Shared model** (`shared/`): code that both the app and the server import, today Studio's model, so the app and
  the MCP server enforce the same rules.
- **Two repositories.** This repo (the app) never contains your data. Your content lives in its own, usually private,
  repository, so updating the app is a plain `git pull`.

## Repository layout

```
src/          React app: app shell, features/* (one folder per tab), data/ (models), storage/ (local + GitHub adapters)
shared/       plain ESM shared by src/ and server/: studio/ (Studio model, limits, starter kits)
server/       zero-dependency Node server: startServer(), local API, settings, git helpers, static files, Vite plugin,
              mcp/ (MCP server: protocol, transports, tools, prompts, resources)
electron/     desktop app: main process, preload (window.hq), menu, PATH fix, updates, window state, MCP smoke check
build/        desktop app icons (generated from public/logo.svg by npm run icons:desktop)
scripts/      npm run setup / sandbox / desktop icons
templates/    files copied into new content repos (CLAUDE.md)
content/      fictional demo content (also used by tests)
docs/         documentation and the README screenshot
```

## The `shared/` folder

`shared/` is imported by the browser app (bundled by Vite) and by the Node server (imported as is, also inside the
desktop app's `app.asar`). So its modules:

- are plain `.mjs` with `// @ts-check` and JSDoc types; data types go into `types.d.mts`, which `tsc` checks together
  with `src/` (`allowJs`);
- use no Node or DOM APIs and no dependencies, and import only each other (`shared/studio/purity.test.ts` checks it);
- are pure: no clock, no I/O, no randomness. Callers pass `today` / `now` and the file texts, and get back data or a
  `{ ok: false, code, message }` refusal with a stable code;
- keep unknown JSON keys: parsers return them, and saving goes through the `merge*Text` helpers;
- have their tests next to them (`shared/**/*.test.{ts,mjs}`), which Vitest runs in Node.

When a rule must hold in the app and for AI assistants alike (gates, limits, names), put it here, not in a component
or a tool.

## Adding an MCP tool

1. Write the tool in a module under `server/mcp/tools/` (a new area gets its own file exporting a `ToolDef[]`):
   `name` (snake_case), `title`, a `description` written for the model (what it does, what to call before and after,
   what it refuses), an `inputSchema` (the subset `schema.mjs` validates: `type`, `enum`, `const`, `required`,
   `properties`, `additionalProperties`, `items`, `min/maxItems`, `min/maxLength`, `pattern`, `minimum`/`maximum`),
   `annotations` (the presets `READ`, `WRITE`, `WRITE_IDEMPOTENT`, `DESTRUCTIVE` in `tools/common.mjs`), and
   `handler(args, ctx)` returning `{ text, data }` (`text` becomes the result content, `data` the structured content).
2. Read and write only through `ctx` (`readText`, `writeText`, `updateText`, `updateTexts`, `remove`): it applies the
   path rules, `expected_hash`, the 1 MB cap, the secret scan, read-only mode and the write queue. Never call those
   from inside `ctx.serial(...)`; that deadlocks. Paths built from agent input go through `requireAgentPath` in
   `server/mcp/paths.mjs`.
3. Throw `ToolError(message, code)` for anything the model can fix; say what to do next in the message.
4. Use the shared model for any rule the app also has, instead of re-implementing it in the tool.
5. Register the module in `server/mcp/tools/index.mjs` (one import, one spread in `TOOLS`). Prompts and resources are
   registered in the same file.
6. Add tests next to the others in `server/mcp/` (the helpers in `studio-testkit.mjs` run tools against a temp copy of
   the demo content), and add the tool to the reference in [mcp.md](mcp.md#tool-reference). If it is a write tool,
   check that read-only mode hides it (its `readOnlyHint` must be false).

## Adding a starter kit

1. Add `shared/studio/kits/<id>.mjs` exporting `<id>KitInfo(lang)` (`{ id, name, description }`) and
   `build<Id>Kit(lang)` (studio-relative path → text: at least `studio.json`, `lessons.json` and `instructions.md`).
   Write both `en` and `tr`, with the same files and structure. Use the helpers in `kits/common.mjs`.
2. Register it in `KITS` in `shared/studio/kits/index.mjs`. The app's kit picker and the MCP tool `studio_setup` pick
   it up from there.
3. Keep the text neutral and tool-agnostic: stages and checks in plain terms, bracketed hints for the user's own
   answers, no real people, brands, products or services. `kits.test.ts` checks that every kit's config validates,
   that the docs it refers to exist, that it scaffolds a production of every format, that both languages match, and
   that it has no banned content; update its list of kit ids.
4. Mention the kit in [studio.md](studio.md#turning-it-on).

## Limitations and known gaps

- Google Play, App Store and AdMob are tracked by hand (ids, status, links, notes); there is no API sync yet.
- Publishing through the GitHub API (PWA mode) has so far only been tested against a simulated GitHub in the test suite,
  not against github.com.
- Live refresh of outside changes works in local mode only, and edits to the same file from two places are
  last-write-wins.
- One person, one content repo: there are no accounts, sharing or real-time collaboration. Conflicts are detected per
  file, not merged.
- Local mode needs git on the machine (and Node when run from source); PWA mode needs a GitHub account and token.
- The MCP server needs local mode; it is not available in the PWA.
- Studio does not render, record or publish anything; it tracks the work and keeps the text and small images.
- Desktop builds are unsigned unless signing secrets are configured: expect the first-launch warnings, and no
  self-update on macOS. There is no Linux package yet (run from source).
- UI languages: English and Turkish.
