# Mind maps: `xmind_tool`, and the `.xmind` workbook

**Read this before your first `xmind_tool` command.** A `.xmind` is a file, not a reply: a workbook
a person opens in XMind, edits and hands on. This tool reads it, creates one, and changes one.

## The shape of a `.xmind`

A `.xmind` is a zip. The document is `content.json`:

```
workbook.xmind
├── manifest.json                     the entry list
├── metadata.json                     creator and format version
├── content.json                      the document
├── resources/…                       images and attachments
└── Thumbnails/thumbnail.png          what a file browser shows
```

`content.json` is an array of **sheets** — the canvases along the bottom of XMind. Each sheet has
one `rootTopic`, and the tree hangs off `children.attached`:

```json
[
  {
    "id": "sheet-id",
    "class": "sheet",
    "title": "Plan",
    "rootTopic": {
      "id": "root-id",
      "class": "topic",
      "title": "Launch",
      "children": {
        "attached": [
          { "id": "a", "class": "topic", "title": "Design" },
          { "id": "b", "class": "topic", "title": "Build" }
        ]
      }
    }
  }
]
```

A topic can also carry `notes`, `labels`, `markers`, `href`, `image`, `style`, `structureClass`,
`summaries` and `boundaries`. Floating topics live under `children.detached`; callouts under
`children.callout`; summaries under `children.summary`. Relationships and the theme belong to the
**sheet**, not the topic.

## The commands

```
info <file.xmind>
read <file.xmind> [--sheet <name>] [--out <path.json>]
outline <file.xmind> [--sheet <name>] [--out <path.md>]
create --from <outline.md|spec.json> --out <file.xmind> [--sheet <name>] [--force]
apply <file.xmind> --ops <ops.json> [--sheet <name>] [--force]
export <file.xmind> --to <path> [--format json|md|xmind] [--sheet <name>] [--force]
render <file.xmind> [--sheet <name>]
```

- **`info`** lists the sheets, their root topics and their sizes.
- **`read`** prints the tree as JSON with each topic's **stable id**. Ops address nodes by that id,
  so read before you edit. `--sheet` chooses one canvas; without it, `read` prints them all.
- **`outline`** prints one sheet as a Markdown outline — the fastest way for a model to read it.
- **`create`** builds a new workbook. `--from` is a Markdown outline (`#` root, `##` branch, or an
  indented bullet list) or a JSON spec:
  ```json
  { "sheets": [{ "title": "Plan", "root": { "title": "Launch", "children": [{ "title": "Design" }] } }] }
  ```
  It refuses to overwrite an existing file without `--force`.
- **`apply`** runs structured ops (below). A save is guarded: if the file changed on disk after it
  was read, the command refuses unless `--force` is given.
- **`export`** writes the document (`json`), an outline (`md`), or a normalised `.xmind` (`xmind`).
- **`render`** draws one sheet as a PNG **in the reply** and writes nothing. A tree can be valid and
  still unreadable — branches crossing, a ladder of single children, a title that dwarfs the map —
  and looking at it is the only way to see that. It is drawn by the same editor a person opens the
  file in, on the host that owns one (a desktop's hidden window, a hub's render host); where there is
  none the command says so. `outline` remains the way to check the text.

A relative path counts from the conversation's content root: the project folder, or the session
folder when the conversation is in no project.

## Ops

`--ops` is a JSON array (or `{ "ops": [...] }`). Every op may name `sheet` when it is not the first.

| Op | Fields | What it does |
|---|---|---|
| `set-text` | `id`, `text` | Replace a topic's title. |
| `add` | `parent`, `title` or `titles`, `index` | Add one or more children. `index` is 0-based; omit or `-1` appends. |
| `remove` | `id` or `ids` | Remove topics and their subtrees. The root cannot be removed. |
| `move` | `id`, `parent`, `index` | Move a topic. It cannot move into its own subtree. |
| `reorder` | `parent`, `ids` | Reorder the parent's attached children; `ids` must be a full permutation. |
| `set-notes` | `id`, `text` | Set notes; an empty string clears them. |
| `set-href` | `id`, `href` | Set a hyperlink; an empty string clears it. |
| `set-collapse` | `id`, `collapsed` | Fold or unfold a topic's children. |
| `set-structure` | `id`, `structure` | `right`, `left`, `tree`, `fishbone`, `timeline`, `org-chart`, or a raw XMind class. |
| `set-style` | `id`, `style` | Field-level merge into the topic's style. Keys: `fill`, `color`, `fontSize`, `fontWeight`, `fontFamily`, `fontStyle`, `textAlign`, `borderColor`, `borderLineWidth`, `borderLineStyle`, `lineColor`, `lineWidth`, `lineDash`, `shapeClass`, `radius`, `padding`, `lineHeight`, `alpha`. |
| `add-label` / `remove-label` | `id`, `label` | Add or remove a text label. |
| `add-marker` / `remove-marker` | `id`, `marker` | An XMind marker key, such as `star-yellow`. |
| `add-tab` / `rename-tab` / `remove-tab` / `move-tab` | `title`, `index` | Manage canvases. The last sheet cannot be removed. |
| `set-theme` | `sheet`, `theme` | Merge a theme object into the sheet. |
| `add-relationship` | `source`, `target`, `title` | A relationship line between two topics in the same sheet. |
| `remove-relationship` | `id` | Remove one relationship. |
| `add-summary` / `remove-summary` | `parent`, `range`, `text`, `summary_id` | A summary over a range of attached children (`[start, end]`). |
| `add-boundary` / `remove-boundary` | `parent`, `range`, `title`, `boundary_id` | A boundary around a range. |

Example:

```json
[
  { "op": "set-text", "id": "a", "text": "Discovery" },
  { "op": "add", "parent": "a", "titles": ["Interviews", "Survey"], "index": 0 },
  { "op": "add-marker", "id": "a", "marker": "star-yellow" },
  { "op": "add-relationship", "source": "a", "target": "b", "title": "feeds" }
]
```

## What a save preserves

`apply` changes `content.json` and writes every other entry back unchanged — images, the thumbnail,
`metadata.json`, and the fields on a topic this app does not model. That is why it edits the native
document instead of rebuilding the tree from a summary. Ids are stable: a relationship added last
week still points at its topic after this week's text edit.

**One writer at a time.** If a person has the same workbook open, their editor holds its own copy.
The save guard refuses an `apply` whose file changed since it was read; the person's editor must
then reload before it can save. Do not assume a write will stick while the file is open in an
editor.

## The editor, and what a UI save keeps

A `.xmind` opened in the app is edited by the bundled `simple-mind-map` canvas. It exports one
sheet; the host merges that sheet back into the workbook, so the **other canvases survive** the
save. What the editor never modelled — an XMind-specific style, a relationship inside the edited
sheet — is not in the tree it hands back. `apply` (above) is the path that preserves those: it
changes the native document in place. Use the editor for drawing, `apply` for surgery.

## What this tool does not do yet

- **XMind 8 files** (`content.xml`) are refused with a sentence. Open and save once in XMind to
  convert to the Zen format.
- **Rich text inside a title** is preserved on a save, but an op sets plain text; a title that was
  bold in one word becomes plain when `set-text` touches it.

## Examples

```
info mind/plan.xmind
outline mind/plan.xmind
create --from docs/plan.md --out mind/plan.xmind
apply mind/plan.xmind --ops ops.json
export mind/plan.xmind --to mind/plan.md --format md
render mind/plan.xmind
```
