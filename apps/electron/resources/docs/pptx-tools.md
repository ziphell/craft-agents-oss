# Decks: `pptx_tool`, and the `.pptx` file

**Read this before your first `pptx_tool` command.** It is the whole guide for decks: how one is
built, how it is changed, and the failures that do not announce themselves.

**You never write a `.pptx`'s bytes.** It is a zip of XML parts that must agree with each other, and
the engine is what makes and changes it — `pptx_tool` is the door.

## Making one

A short deck is one call:

```bash
pptx_tool create --ops ops.json --out deck.pptx
pptx_tool create --spec spec.json --out deck.pptx
```

- **`--ops`** is a JSON array of slide ops — `pptx_tool guide slides` prints them.
- **`--spec`** is pages of px-positioned elements on a 1280×720 canvas — `pptx_tool guide slides spec`.
- **Prose is not a deck.** The builder will not choose a layout for you; a deck that reads well was
  designed, not dumped.
- Up to about five slides, one `create` is enough. A longer or design-sensitive deck is built in
  **stages** (below), one page at a time.
- `--force` replaces an existing `--out`.

## Read before you change

```bash
pptx_tool read deck.pptx
pptx_tool read deck.pptx --slide 2 --json
```

What it prints is what `apply` addresses: **slide numbers and element ids**, in order. A guessed id
lands on the wrong shape and says nothing. `--units` adds measurements, `--layouts` lists layouts.

## Changing it in place

```bash
pptx_tool apply deck.pptx --ops edits.json
pptx_tool apply deck.pptx --ops risky.json --dry-run
```

Text, element, table and slide ops — `pptx_tool guide slides` prints the list, and
`pptx_tool guide slides <op>` prints one op's fields. Only what an op touches is rewritten, so
formatting and parts you never named survive. `--dry-run` validates without touching the file;
`--out` writes to a new file instead of changing this one.

## One phrase, inside the open editor

```bash
pptx_tool replace-slide-text deck.pptx --slide 3 --find "Q3" --replace "Q4" --count 2
```

When the person has the deck **open**, the change lands in their editor: one step of their undo, and
the runs keep their formatting. `--count` is the fingerprint — how many times the phrase occurs on
that slide (default 1). A slide where it occurs a different number of times is refused rather than
half-replaced. `--element <id>` narrows the change to one element.

## Templates

```bash
pptx_tool merge template.pptx --data values.json --out filled.pptx
```

`merge` fills `{{key}}` placeholders — nested keys read as `a.b` — and answers `used_keys`,
`unused_keys` and `unresolved_placeholders`, which is how you find out a template and its data
disagree.

## The staged flow — the folder is the state

A long or design-sensitive deck is not one command. Each step checks before it writes:

```bash
pptx_tool deck_start decks/q3 --style style.md --outline outline.json
#   outline checked; the pages to write are listed, in order
pptx_tool deck_page decks/q3 --index 0 --page page0.json      # one page per call, in outline order
pptx_tool deck_page decks/q3 --index 1 --page page1.json
#   next: every page has a file — deck_build
pptx_tool deck_build decks/q3                                  # → decks/q3/deck.pptx
pptx_tool deck_replace decks/q3 --index 1 --page page1.json    # fix one slide, others untouched
```

- **`style.md`** names the palette as `#RRGGBB`, the fonts and the layout variants; pages are checked
  against the colors it names (`offPalette` lists the ones it does not).
- **`outline.json`** is the plan: `{ topic, core_hook, pages: [{ title, type, layout, brief, image_queries }] }`
  (`pptx_tool guide slides spec`). Its `pages` array decides how many pages the deck has.
- **`pages/NN.json`** is one page: `{ title, type, layout, elements: [...] }` echoing its outline entry
  (the checks compare them, the builder ignores them). Elements are px on a 1280×720 canvas.
- A page that fails its check is **not kept** — fix it and run the same command again. Pages are
  written in outline order; `deck_build` refuses while one is missing.

`deck_replace` is the fix round: it re-checks one page and rebuilds only that slide.

## Checking and looking

```bash
pptx_tool check deck.pptx            # overflow, out-of-bounds, overlaps; changes nothing
pptx_tool check deck.pptx --slide 3
pptx_tool render deck.pptx --page 3                    # the slide, in the reply
pptx_tool render deck.pptx --page 3 --scale 2 --out shots/   # keep the picture
```

- **`check`** is the cheapest way to catch a deck that will look wrong to someone else, and it needs
  no renderer.
- **`render`** prints the slide and rasterises it, so the answer is the page as the exporter lays it
  out. It needs a renderer — the app on a desktop, a headless Chromium on a hub; with none, the
  command says so and `check` still works. Pages count from 1; `--scale 2` is 144 dpi; `--el <ids>`
  crops to elements from `read --json`; `--grid` adds a contact sheet. Without `--out` the picture
  goes into the reply and nothing is kept.

## What fails, and what to do about it

- **`apply` refuses an op addressed to something that is not there.** The answer names the op and the
  id; re-read and retry rather than guessing a nearby one.
- **`replace-slide-text` refuses a count that does not match.** Re-read the slide; the phrase may be
  split across runs or already replaced.
- **`deck_build` refuses while a page has no file.** Write the missing pages with `deck_page` first.
- **A `.docx` or `.xlsx` handed to this tool** is refused by name — `docx_tool` / `xlsx_tool` is the
  door for it, and their ops are different ops.
- **Converting** a `.pptx` to `pdf`, `md`, `html` or anything else is `convert_tool`'s job.
