# Security model

How Project HQ protects your content. To report a vulnerability, see [SECURITY.md](../SECURITY.md).

## Local server

- The local server listens on `127.0.0.1` only and accepts only `localhost`-style `Host` headers, on the API and on the
  static files of `npm start`.
- Every API request, reads included, is refused when it carries an `Origin` other than the server's own host, or
  `Sec-Fetch-Site: cross-site` or `same-site`. Other sites and other local ports cannot read your content.
- The API never sends CORS headers, and writes also need a custom header.
- The app cannot be framed by other sites (`X-Frame-Options: DENY` and `frame-ancestors 'none'` locally, and a frame
  check on static hosts), so another page cannot trick you into clicking Publish or Discard.

## Files and git

- Paths outside the content folder are refused: no `..`, no dot-files. Symlinks are resolved and never followed out of
  the content folder or into dot-folders; deleting a symlink removes the link, not its target.
- Git runs with argument arrays, never through a shell, with literal pathspecs and `--end-of-options`.
- The dev and preview servers never serve the content folder as static files. Content is only read through the API,
  which sends a sandboxing Content-Security-Policy.
- The same file layer (`server/content-fs.mjs`) serves the API and the MCP server, so both follow these rules.

## PWA mode

Your GitHub token is stored in the browser's `localStorage` for that site. Anyone who can run JavaScript on that origin
could read it. So:

- serve the app from an origin of its own (see [pwa.md](pwa.md#where-to-host-it));
- use a fine-grained token limited to the content repo with *Contents* permission only, with an expiration date;
- use *Settings > Disconnect* to remove the token, its cache and drafts from a browser.

## In the browser

- Nothing is embedded or sent anywhere except GitHub: no analytics, no third-party scripts, no iframes. The production
  build sets a Content-Security-Policy that allows network requests only to the app itself and `api.github.com`.
- Note previews are sanitized (DOMPurify). SVG images are cleaned (no scripts, event handlers, `foreignObject` or
  external references) before they are shown.

## Desktop app

The window runs with `contextIsolation`, `sandbox` and no Node.js integration, may only show the local server's origin,
and opens other links in your browser. The page reaches Electron only through a small typed `window.hq` API, and every
handler checks that the request comes from the app's own origin.

The MCP client starts the app's binary as plain Node.js (`ELECTRON_RUN_AS_NODE=1`), so the Electron "run as node" fuse
is left on. Any program on your computer could already start Node.js-like code as you; this does not add a way in from
the network or from web pages.

## MCP server

The built-in MCP server ([mcp.md](mcp.md)) lets an AI assistant read and change your content. What it protects, and
what it does not.

**Who can connect.**

- HTTP (`POST /api/mcp`) is served only on `127.0.0.1` with the same Host, Origin and `Sec-Fetch-Site` checks as the
  rest of the API, so web pages and other sites cannot call it. It also needs a bearer token (256 random bits,
  compared in constant time). Without the token a local program gets 401.
- The token is stored in `.env.local` (from source) or the desktop app's `settings.json`, readable by your user
  account. Anyone who can read those files or run programs as you can use it; that is the same trust boundary as the
  content folder itself. Regenerate it in **Settings > Claude (MCP)** if it leaked.
- stdio has no token: your MCP client starts it as a local process with your permissions. When it forwards to the
  running app, it first checks the peer with an HMAC challenge (`GET /api/mcp/hello`), so it never sends the token to
  a program that does not already hold it.
- **Off** disables the endpoint and the stdio server; **Read-only** hides and refuses every write tool.

**What the tools enforce.**

- Paths stay inside the content folder (the same file layer as the API: no `..`, no dot-files, symlinks resolved).
  Names the assistant creates are plain ASCII, so look-alike Unicode names cannot map onto existing files on
  case- or Unicode-folding file systems. The typed JSON files can only be changed through their typed tools.
- Every text written is scanned for credentials (well-known token formats, private keys, passwords in URLs, bearer
  tokens, tokens in URL parameters, the MCP token itself) and refused on a match, without echoing the value.
- Images are checked by their bytes as well as their extension; SVG must pass an allowlist (no scripts, event
  handlers, `foreignObject`, entities, `javascript:`, links other than `#fragments`, or style rules that load
  anything). A `source_path` image must be a regular file (links, folders, devices and `.git` folders are refused). The app
  also cleans SVG with DOMPurify before showing it. Size limits and the studio budget apply; requests are capped at 8 MB.
- The scanners use linear patterns and a tokenizer without backtracking, so crafted input cannot stall the server.
- Studio's human decisions stay human: an assistant cannot approve or skip a gate, reopen an approved stage, remove
  or move a gate, activate a lesson, or change the guidance lock. These checks live in the shared model that the app
  uses too.
- **Guidance lock.** Instructions and pinned context steer every later session, which makes them a target for prompt
  injection (a web page or file the assistant reads telling it to "update your instructions"). They are locked for
  the assistant unless you open them in Studio > Setup, and file content is passed to the model inside marked blocks
  with its path, never merged into the server's own instructions or tool descriptions.
- `expected_hash` lets a tool refuse to overwrite a file that changed since the assistant read it.

**What it does not protect against.**

- An assistant with write access can change, add or delete content within these rules: rewrite a note, change a
  script, untick checklist items, delete a doc. Nothing is published without you, but you have to review the changes
  in the Publish panel before you publish them. Use **Read-only** when you only want answers.
- The secret scan recognises known shapes. A password written as plain words, or a token format it does not know, gets
  through. Do not paste secrets into a conversation with the assistant.
- `studio_image_add` with `source_path` and the `studio-import` prompt read files on your computer that the assistant
  points to (the assistant's own file tools can read them anyway). The copied image ends up in your content repo; the
  tool description tells the model to use only files you pointed it to.
- Prompt injection in general: content the assistant reads (notes, imported files, web pages through other tools) can
  try to steer it. The lock and the gates limit lasting damage; they do not make the assistant trustworthy.
- Other MCP servers connected to the same client can see what the assistant reads from Project HQ in that conversation.

The full rules are in [ARCHITECTURE.md](ARCHITECTURE.md#local-api-server).
