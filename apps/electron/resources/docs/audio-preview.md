# Audio Preview Guide

This guide covers how to play an audio file inside a message using the `audio-preview` block.

## Overview

The `audio-preview` block draws a real player where the fence is written — transport controls and the timeline are in the conversation, not behind a full-screen window.

| Format | Best For | Rendering |
|--------|----------|-----------|
| **`audio-preview` block** | Voice memos, generated speech, music | Inline player |
| **`video-preview` block** | Screen recordings, generated clips | Inline player |
| **`image-preview` block** | Screenshots, captures, visual diffs | Inline image + fullscreen viewer |

**Key principle:** the audio is already a file on disk. Reference it with an absolute path; the app serves the file so the player can seek, and never reads it into memory as base64.

## When to Use

Use `audio-preview` when:
- A recording or generated audio file is the answer (a voice memo, a narration, a track)
- The user asks to listen to a file in the conversation
- A tool produced an audio file and the reply should play it

Do NOT use `audio-preview` when:
- The file is a video, even if its sound is what matters (`video-preview`)
- The file is a still image (`image-preview`)
- The container cannot be decoded by Chromium — show the file link instead

## Basic Usage

````
```audio-preview
{
  "src": "/absolute/path/to/recording.mp3",
  "title": "Voice memo"
}
```
````

### Config Fields

| Field | Required | Type | Description |
|-------|----------|------|-------------|
| `src` | Yes | string | Absolute path to an audio file, or an `http(s)` URL |
| `title` | No | string | Header shown above the player; defaults to the file name |

One clip per block: unlike `image-preview`, this block does not take an `items` list. Give one
`src`; a second recording is a second block.

A remote address is used only when it is a public `https:` one. `http:`, `localhost`, a private or
link-local range, and a `.local` / `.internal` name are not loaded — the block keeps its cover.

## Supported Formats

Chromium decides what it can decode; the extension list matches the app's media kind:

- MP3, WAV, M4A, AAC, FLAC, OGG, OPUS

A container whose codec Chromium does not support will still show the player and its error rather than silently failing.

## Rendering Behavior

- The player is mounted while the block is near the viewport, and **keeps playing when you scroll away**; it is unmounted only when it is paused and out of view, so a long conversation does not keep every file's decoder and buffer alive. Its position is remembered — coming back seeks to where it stopped.
- Only one player plays at a time; starting a block pauses whatever was playing.
- Nothing autoplays. The person presses play.
- In a document editor the block is a cover, not a player: a click there belongs to the document. Audio has no frame to draw, so its cover is the file icon and name.
- Right-clicking the block asks for the file's menu — including **Preview**, which opens the full-screen player, and **Save a copy…**, which writes a copy to a path you pick; a remote `http(s)` source offers its address's menu instead.
- The player's own menu keeps playback speed; download and cast are off. A served URL has no file name to save under, and the file is already on disk or on the hub — **Save a copy…** is the copy that means something.
