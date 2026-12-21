# Media preview blocks — how video and audio play in a conversation

> Implemented. Two fences (`video-preview`, `audio-preview`) draw a real player where the message
> is written, with a cover, a remembered place, one-at-a-time playback, and the app's own menus.
> This is the record of the decisions and why they are what they are.

## What a block is

| Fence | Body | Draws |
|---|---|---|
| `video-preview` | `{"src": "/abs/clip.mp4", "title": "…"}` | `<video controls>` |
| `audio-preview` | `{"src": "/abs/recording.mp3", "title": "…"}` | `AudioClipPlayer` |

One clip per block. `items` is `image-preview`'s shape; a media spec with only a list has no `src`
and falls through to its source (a code block). `src` is an absolute path (a workspace file, which
may live on the window's hub) or a public `https:` address; `file:` URLs are normalised to paths
with the same rule a file link uses.

A video block keeps a native `<video controls>`. An audio block (and the full-screen preview's
audio) uses `AudioClipPlayer`: the bytes are fetched once and decoded into an `AudioBuffer`, and an
`AudioBufferSourceNode` is started a short lead ahead on a shared `AudioContext`'s own clock. A
native `<audio>` element starts while the output device is still coming up, which can drop the
opening moments on a first play; the audio clock only advances once the device is rendering, so the
first sample cannot fall behind. When the bytes cannot be fetched or decoded (a remote host without
CORS, an unsupported codec), the player falls back to a native `<audio controls>` element.

Both fences are in the fence table (`fences.ts`), so the reader, the rich editor's in-place blocks
and the picker all know them from one place. `image-preview`'s inline image and these blocks are
drawn by the same table (`fence-components`), not by a second renderer.

## The file is served, never inlined

Playback uses `mediaUrl(path)` — `craft-local://media/?path=…` in a local window, the hub's
`/api/media` through the same origin in a remote one, `/api/media` on its own origin in the Web UI.
The bytes are never read into the message as a data URL:

- a player has to **seek**, and only a served response with `Range` gives it that;
- a base64 copy of a clip is memory that stays with the message for as long as it is on screen.

`mediaUrl` lives in `packages/ui/src/lib/media-url.ts`; the app's `lib/media-url.ts` re-exports it so
the overlay and the markdown block ask the same question.

## Lifecycle and memory

A conversation renders every turn it has, with no windowing, so a player is not mounted for every
clip in history:

- mounted when the block is near the viewport (`useInView`, 300 px margin) **or** while it is
  playing;
- a playing clip **keeps playing when you scroll away** — the browser's own behaviour;
- a player is unmounted only once it is **paused and out of view**; the decoder and its buffer go
  with it;
- players do not pause each other; nothing autoplays.

The element that is playing is held by a module-level variable, and a ref callback clears it when
the element leaves the DOM — an unmounted `<video>` still holds a decoder, and a stale reference
would keep it alive.

## Covers

A cover is needed whenever the player is not mounted (offscreen, editor) and before playback.

- **Files this app serves** (local / hub / `blob:` / `data:`): the first frame is read once through
  a hidden muted element that seeks a hair past zero, is drawn into a 640 px canvas and kept as a
  small JPEG (bounded LRU, 24 entries, keyed by `src`). The same helper captures the **paused
  frame** — on pause, after a scrub settles (250 ms debounce, paused only), and when the element
  leaves the DOM — so scrolling away and back keeps the picture you stopped on. `heldFrame` is
  filed under the clip it came from and is per block, never shared.
- **Remote `https:` sources**: no cached cover. Canvas readback needs the host's CORS, which is not
  ours to promise, so the cover is the icon. To avoid a black box without playing, the visible
  player is nudged to `0.001` on `loadedmetadata` — the value has to change for Chromium to decode
  and paint a frame, and a millisecond is not a playhead a person can see. It is skipped when
  `readyState >= 2` (a frame is already there). The clip still starts at the beginning and never
  autoplays.

The full-screen preview (`MediaPreviewOverlay`) is a fresh element on every open and always starts
from the beginning; it does not inherit a block's place and does not remember its own.

## Remembered place

A block remembers where its player was left, in seconds, **per block instance** — two blocks naming
the same file are two players and must not move each other. The place is saved when the element
leaves the DOM and restored on `loadedmetadata`. A place under 0.5 s or within 0.25 s of the end is
treated as "start/end", so no pointless seek happens. Positions are not persisted across app
restarts or block removals.

## Menus and the native player

- Right-click on a served file opens the app's file menu: **Preview** (the full-screen player),
  **Save a copy…**, open/reveal/copy. A remote address opens its address menu instead.
- `Save a copy…` is `media:save-copy` in main: it asks where, then streams the same served answer
  the player uses (`serveMediaRequest`), so it works for a local file and for a hub file (the hub
  answers with the window's credential) under the workspace whitelist.
- `controlsList="nodownload noremoteplayback"` keeps download and cast out of the native menu. The
  served URL carries no file name, and the file is already on disk or the hub; the native download
  would save under `media` and bypass the app's own flow. Playback speed and picture-in-picture
  remain.

## Remote sources and security

- Only public `https:` addresses are loaded. `isPublicHttpUrl` / `isPublicHttpsUrl`
  (`packages/shared/src/utils/url-safety.ts`) refuse loopback, private, carrier-grade NAT,
  link-local (cloud metadata), multicast/reserved ranges, IPv4 alternate spellings, IPv4-mapped
  IPv6, and `.local` / `.internal` / `.home.arpa` names. Names that resolve to a private address
  are still resolved by the browser; the filter catches the direct form a message can spell.
- The renderer's `media-src` allows `https:` (it already allowed `https:` in `img-src` and
  `connect-src`); desktop and Web UI now behave the same.
- Pages send `Referrer-Policy: no-referrer`, so a third-party picture or clip cannot learn which
  workspace or conversation it was loaded from.
- The hub never proxies an arbitrary URL: remote media is served only from workspace paths.

## Agent-facing docs

- `video-preview.md` / `audio-preview.md` (bundled docs, synced to `~/.craft-agent/docs`).
- The system prompt's Preview Blocks section names both fences and says media take a single `src`.

## Verification

- `bun test packages/ui/src/components/markdown/__tests__` and
  `packages/ui/src/components/editors/__tests__` (fences, editor round-trip, markdown rendering).
- `bun test packages/shared/src/utils/__tests__/url-safety.test.ts` covers the address filter.
- `tsc --noEmit` for `packages/shared`, `packages/ui` and `apps/electron`.
