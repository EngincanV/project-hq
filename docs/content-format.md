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
  plan/<YYYY-MM>.md     the planner, one file per month
```

The app understands three Markdown formats. Anything else in these files is kept as is.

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

## More

The demo content in [`content/`](../content/) shows every format, and the `project.json` schema is in
[ARCHITECTURE.md](ARCHITECTURE.md#content-layout-the-data-model). Coding agents get the same rules from the `CLAUDE.md`
template in [`templates/content-repo/`](../templates/content-repo/CLAUDE.md).
