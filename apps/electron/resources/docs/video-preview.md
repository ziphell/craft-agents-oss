# Video Preview Guide

This guide covers how to play a video file inside a message using the `video-preview` block.

## Overview

The `video-preview` block draws a real player where the fence is written — the picture, the transport controls and the timeline are in the conversation, not behind a full-screen window.

| Format | Best For | Rendering |
|--------|----------|-----------|
| **`video-preview` block** | Screen recordings, generated clips, demos | Inline player |
| **`audio-preview` block** | Voice memos, generated audio | Inline player |
| **`image-preview` block** | Screenshots, captures, visual diffs | Inline image + fullscreen viewer |

**Key principle:** the video is already a file on disk. Reference it with an absolute path; the app serves the file so the player can seek, and never reads it into memory as base64.

## When to Use

Use `video-preview` when:
- A recording or generated clip is the answer (a screen recording, a rendered cut, a captured demo)
- The user asks to see or watch a video in the conversation
- A tool produced a video file and the reply should show it

Do NOT use `video-preview` when:
- The file is audio only (`audio-preview`)
- The file is a still image (`image-preview`)
- The container or codec cannot be decoded by Chromium — show the file link instead

## Basic Usage

````
```video-preview
{
  "src": "/absolute/path/to/clip.mp4",
  "title": "Checkout flow"
}
```
````

### Multiple Items (List)

Use `items` to show related clips behind one player.

````
```video-preview
{
  "title": "Checkout flow",
  "items": [
    { "src": "/path/to/desktop.mp4", "label": "Desktop" },
    { "src": "/path/to/mobile.mp4", "label": "Mobile" }
  ]
}
```
````

### Config Fields

| Field | Required | Type | Description |
|-------|----------|------|-------------|
| `src` | One of `src` / `items` | string | Absolute path to a video file, or a public `https:` URL |
| `items` | One of `src` / `items` | array | `{ src, label? }` entries shown behind a navigator |
| `title` | No | string | Header shown above the player; defaults to the file name |

Give one `src` for a single clip, or `items` for a list of related clips (the same shape
`image-preview` uses). When both are present, `items` wins. Only the item on screen mounts a
player — every mounted player keeps a decoder and a buffer — so the list is a navigator over one
player rather than several hidden ones.

A remote address is used only when it is a public `https:` one. `http:`, `localhost`, a private or
link-local range, and a `.local` / `.internal` name are not loaded — the block keeps its cover.

## Supported Formats

Chromium decides what it can decode; the container list matches the app's media kind:

- MP4 / M4V (H.264 + AAC is the most reliable combination)
- WebM, MOV, MKV, OGV

A container whose codec Chromium does not support will still show the player and its error rather than silently failing. HEVC and some proprietary codecs may not play on every platform.

## Rendering Behavior

- The player is mounted while the block is near the viewport, and **keeps playing when you scroll away**; it is unmounted only when it is paused and out of view, so a long conversation does not keep every video's decoder and buffer alive. Its position is remembered — coming back seeks to where it stopped. With `items`, the header carries a navigator and each item's position is remembered separately.
- Only one player plays at a time; starting a block pauses whatever was playing.
- Nothing autoplays. The person presses play.
- The cover is the file's **first frame**, read once while the block is near the viewport and kept as a small image; it is what shows before playback and whenever the player is not mounted. Once you pause, **that frame** becomes the cover, so scrolling away and back keeps the picture you stopped on. A remote address has no cached cover; it seeks a hair past zero to paint the first frame without playing, so the playhead still reads 0:00.
- In a document editor the block is a cover, not a player: a click there belongs to the document.
- Right-clicking the block asks for the file's menu — including **Preview**, which opens the full-screen player, and **Save a copy…**, which writes a copy to a path you pick; a remote `http(s)` source offers its address's menu instead.
- The player's own menu keeps playback speed and picture-in-picture; download and cast are off. A served URL has no file name to save under, and the file is already on disk or on the hub — **Save a copy…** is the copy that means something.
