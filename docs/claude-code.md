# Using Project HQ with Claude Code

There are two ways for [Claude Code](https://docs.claude.com/en/docs/claude-code/overview) (or Claude Desktop) to work
with your Project HQ content:

1. **Through the built-in MCP server (recommended).** Claude gets typed tools for projects, notes, roadmaps, the plan
   and [Studio](studio.md). They keep the file formats valid, refuse secrets, and enforce Studio's approval rules.
   Setup and the full tool list: [mcp.md](mcp.md).
2. **By editing the files directly.** Your content is plain files in a git repo, so any tool can change it. A
   `CLAUDE.md` in the content repo teaches the formats. This works everywhere, also without the app running, but
   nothing checks the edits for you.

Either way, the open app shows the changes within a few seconds, and you review and publish them in the Publish panel.
Typical uses:

- you finish a feature in your app's code with Claude Code, and it ticks the matching roadmap card and writes a release
  note;
- you ask Claude to turn a long note of player feedback into roadmap cards;
- you ask it to plan your week across projects (the `plan-my-week` prompt does this over MCP);
- you ask it to draft store listing text in `stores/android.md`;
- you work through a video, an article or a newsletter issue in Studio together, stage by stage.

## What is supported today

| Step | Supported |
| --- | --- |
| Claude reads and edits projects, notes, roadmap, plan and Studio through typed tools | Yes, with the MCP server in local mode (`npm start` or the desktop app); see [mcp.md](mcp.md) |
| Claude edits notes, roadmap, plan, store and ads notes, `project.json` or Studio files directly in the content folder | Yes, any tool can write the files |
| Project HQ shows those edits without a reload | Yes in local mode, polled every `HQ_WATCH_INTERVAL_MS` (3 s) and on window focus |
| The edits appear in the Publish panel for review, discard or commit | Yes |
| Claude publishes, discards or pulls through MCP | No, on purpose: you do that in the app |
| Claude Code commits or pulls in the content repo itself (file workflow) | Yes, the app notices new commits too (HEAD is part of the fingerprint) |
| Claude learns the file formats | Through the MCP tools' descriptions and server instructions, or through `CLAUDE.md` in the content repo (added by `npm run setup`, template in [`templates/content-repo/CLAUDE.md`](../templates/content-repo/CLAUDE.md)) |
| PWA / GitHub mode | No MCP server there. The file workflow works on a clone; changes pushed to GitHub show up after *Refresh* in the Publish panel |
| Project HQ reading your **code** repository (commits, issues, PRs) | Not yet; only links to it |
| Starting Claude Code from the app | Not planned; run it in your terminal or IDE |

## Setup

1. Run Project HQ in local mode with your own content: `npm run setup`, then `npm start` (or use the desktop app).
2. Connect the MCP server: open **Settings > Claude (MCP)** and run the Claude Code command shown there once (or add
   the Claude Desktop block). Details in [mcp.md](mcp.md#connecting).
3. Optional, for the file workflow and as a fallback: make sure your content repo has the `CLAUDE.md`. Setup adds it;
   for an existing repo, copy `templates/content-repo/CLAUDE.md` to the root of the content repo. Commit it once
   yourself: it lives outside the content folder, so Publish does not commit it. Setup never overwrites an existing
   `CLAUDE.md`, so after an update of Project HQ compare yours with the template and copy over what is new.
4. In Project HQ, open the project, go to **Overview** and add your code repository link. Note the project's **slug**
   (the last part of the URL, `#/p/<slug>`).

## Workflow A: MCP from anywhere

With the MCP server connected at user scope, Claude can reach Project HQ from any folder. Start Claude Code in your
app's code repo and work as usual:

```sh
cd ~/code/my-app
claude "Implement the daily challenge mode, then tick its card on the my-app roadmap in Project HQ and add a line to the changelog note."
```

Claude calls `hq_overview`, `roadmap_get` and `roadmap_update_card`, and `note_write` with `mode: "append"`. To make it
a habit, tell it once in your code repo's `CLAUDE.md`:

```md
## Project HQ
This app is tracked in Project HQ as project `my-app`. When you finish a task, tick the matching roadmap card and
append a short entry to the `changelog` note through the project-hq MCP tools. Never publish; I do that in the app.
```

For Studio work, use the prompts: `studio-start-production`, `studio-continue-production`, `studio-capture-lessons`
and `studio-import` (see [mcp.md](mcp.md#prompts-and-resources)).

## Workflow B: editing files in the content repository

Without MCP (or in a clone you use from a phone setup), let Claude Code edit the files. In your code repo, give it the
content folder as an extra working directory:

```sh
cd ~/code/my-app
claude --add-dir /path/to/project-hq-content        # the content repo (HQ_ROOT)
```

Or start it in the content repo itself:

```sh
cd /path/to/project-hq-content
claude "Read content/projects/pebble-quest/notes/player-feedback.md and add the top 5 requests as cards to the Next column of its roadmap."
```

`CLAUDE.md` describes the formats, including Studio, and the rules (gates, lessons, no secrets). Nothing enforces them
when files are edited directly, so check Studio changes in particular before you publish.

## Good to know

- **Review before publishing.** Claude's edits are ordinary uncommitted changes; you can discard any of them from the
  Publish panel.
- **Concurrent edits.** MCP writes pass the hash of what Claude last read (`expected_hash`), so they fail instead of
  overwriting an edit you made in the app meanwhile; Claude then reads again. Direct file edits have no such check:
  if you type in a note in Project HQ while Claude Code writes the same file, one of the edits is lost. The editor
  keeps unsaved typing and takes outside changes only when it has nothing unsaved; roadmap and planner actions write
  the whole file from what was last loaded (at most a few seconds old). Avoid editing the same file in both at the
  same moment.
- **Never let an agent put secrets in content.** The content repo is committed and pushed. The MCP tools refuse text
  that looks like a credential; the `CLAUDE.md` template says so for direct edits.
- Set `HQ_WATCH_INTERVAL_MS` lower for faster updates, or `0` to turn polling off (the app then refreshes after its own
  actions and on navigation only). See [configuration.md](configuration.md#environment-variables).
