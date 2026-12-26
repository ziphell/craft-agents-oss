# Timeline Preview Guide

This guide covers how to show a workspace timeline cut inline using `timeline-preview` code blocks.

## Overview

The `timeline-preview` block mounts the cut's own page (`index.tlml.html`) right where the fence is written. The bundle's runtime draws the frame and plays it with its own controls, and the pencil button opens the same cut in the timeline editor.

| Format | Best For | Rendering |
|--------|----------|-----------|
| **`timeline-preview` block** | A workspace timeline cut (`timelines/<slug>/index.tlml.html`) | The cut's own page, played inline; edit opens the timeline editor |
| **`video-preview` block** | An exported or recorded video file | Inline video player |
| **`image-preview` block** | A still frame or poster | Inline image + fullscreen viewer |

**Key principle:** reference the timeline source, not an exported video. `timeline_tool` prints the source path; the block plays the live cut.

## When to Use

Use `timeline-preview` when:
- `timeline_tool` created or changed a cut and the reply should show it
- The user asks to see, play or check a workspace timeline
- You want to show a cut you are still editing — the edit button jumps straight to the timeline editor

Do NOT use `timeline-preview` when:
- The file is a rendered/exported video (MP4, WebM, …) — use `video-preview`
- The file is a still image — use `image-preview`
- The file is an ordinary HTML page — use `html-preview`

## Basic Usage

### Single Cut

````
```timeline-preview
{
  "src": "/absolute/path/to/<workspace>/timelines/<slug>/index.tlml.html",
  "title": "Trailer"
}
```
````

### Multiple Cuts (Tabs)

Use `items` to show related cuts behind one card. A navigator appears in the header, and only the cut on screen is mounted.

````
```timeline-preview
{
  "title": "Trailer cuts",
  "items": [
    { "src": "/path/to/timelines/trailer-v1/index.tlml.html", "label": "v1" },
    { "src": "/path/to/timelines/trailer-v2/index.tlml.html", "label": "v2" }
  ]
}
```
````

### Config Fields

| Field | Required | Type | Description |
|-------|----------|------|-------------|
| `src` | One of `src` / `items` | string | Absolute path to the cut's `index.tlml.html` (a `file:` URL for the same path also works) |
| `items` | One of `src` / `items` | array | `{ src, label? }` entries shown behind a navigator |
| `items[].src` | Yes | string | Absolute path to that cut's `index.tlml.html` |
| `items[].label` | No | string | Tab label |
| `title` | No | string | Header title; defaults to the item label, then the timeline folder name |

Either `src` or `items` is required. When both are present, `items` wins.

## Rendering Behavior

- The card holds the cut's own aspect ratio (`settings.width / height`, reported by its player page; 16:9 until the page says otherwise), capped at the same height as a media block. The fullscreen overlay's player fills the window whatever its shape; the picture keeps the cut's ratio inside it, with the rest shown as grey letterbox. While near the viewport the card mounts the bundle's page in a sandboxed frame (`allow-scripts`, opaque origin); scrolling away unmounts it, so a long conversation keeps only what is on screen alive.
- Playback uses the timeline runtime's own controls; the block draws no cover or facts of its own — a clapperboard placeholder shows while the page loads.
- The header always shows a pencil and a maximize button (touch screens have no hover). The pencil opens the cut straight on the timeline editor; the maximize button opens the fullscreen preview on the cut's own page, where the pencil switches to the editor and the eye returns to preview.
- Right-clicking the card asks for the file's menu, like any other preview of a file on disk.
- Multiple items share one card: switching tabs asks for that cut's player page once and remembers it.
- In the Web UI the hub serves the bundle through its `/api/html/<folder>/` route with a short-lived preview token scoped to that bundle; the desktop app serves it from the bundle's `craft-local://` origin.

## Troubleshooting

### Block renders as raw JSON code
- The JSON spec is malformed, or both `src` and `items` are missing/empty.
- `src` must be a string and `items` an array of objects with a `src` field.

### Blank frame or placeholder instead of the cut
- `src` must point at the bundle's `index.tlml.html` (absolute path, not a relative one).
- Verify the timeline exists — `timeline_tool list` / `timeline_tool check` names the bundle and its source path.
- A bundle that fails to compile shows its own runtime error inside the frame; the pencil opens it in the editor.
- When the host cannot resolve a player page for the cut, the card shows its title as a button; a click opens the cut in the editor.

### Changes are not visible
- The page is mounted fresh when the card comes back into view; scroll away and back (or reopen the conversation) to reload the cut.

## Decision Tree

```
Does the user want to SEE a workspace timeline cut?
  → YES, source is timelines/<slug>/index.tlml.html: timeline-preview (paste absolute path)
  → YES, it is an exported/recorded video file: video-preview
  → NO: use timeline_tool to read or change the cut
```
