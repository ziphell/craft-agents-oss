# Timeline Source v1 (`timeline-source@1`)

A timeline is a **bundle**: one folder holding a readable text source and the browser
runtime. The agent edits the source with its own file tools (`Read`/`Edit`/`Write`) or through
`timeline_tool apply`; the panel edits the same source.

```
timelines/<slug>/
  index.tlml.html       the source (this specification) — the only truth
  timeline-runtime.js   Craft-managed browser runtime (copied by create, the panel and preview)
  assets/…              media referenced as relative paths (optional)
```

The source is the only truth: `<title>` is the timeline's name, `<timeline revision>` its revision,
and the source file's mtime is the ``last write'' the timeline list sorts by. There is no manifest
file — nothing to keep in step.

## The source document

`index.tlml.html` is an ordinary HTML document whose timeline markup lives verbatim inside a
`<script type="text/tlml" id="timeline-source">` block. The block is required because `<track>` is a
void HTML element and `<clip/>` is not a void one: markup placed bare in the page is rewritten by
the browser's HTML parser before any script can read it. Inside a `<script>` block the text is raw,
so the browser runtime and `compileTimelineSource` read exactly what the file says. Everything
outside the block (doctype, head, `<title>`, the runtime `<script src>`) is ignored. `<title>` names
the timeline.

```html
<!doctype html>
<meta charset="utf-8">
<title>预告</title>
<script src="timeline-runtime.js"></script>
<script type="text/tlml" id="timeline-source">
<timeline width="1080" height="1920" fps="30" revision="0">
  <track kind="video">
    <clip id="hook" src="assets/a.mp4" at="0s" in="2.5s" for="4s"/>
    <clip id="demo" src="assets/b.mp4" at="4s" for="3s" transition="crossfade 0.4s"
          x="0.25" y="-10%" scale="1.2" rotate="15deg" border-radius="50%" opacity="0.9">
      <keyframe at="0s" scale="1.05"/>
      <keyframe at="100%" scale="1" easing="ease-out"/>
    </clip>
  </track>
  <track kind="audio" volume="0.8" fade-out="1.5s">
    <clip src="assets/music.mp3" at="0s" for="12s" volume="0.4" fade-out="1s"/>
  </track>
  <track kind="caption" lang="zh-CN">
    <cue at="0.5s" for="2.2s">大家好</cue>
  </track>
  <track kind="text">
    <title at="0s" for="2s" x="10%" y="12%" w="80%" h="18%" font-size="64" color="#fff">标题</title>
  </track>
</timeline>
</script>
```

### Vocabulary (closed)

The vocabulary covers every field of `EditDocument` (schemaVersion 3), so any timeline the editor
or the agent can hold round-trips through the source without loss.

Shared **style attributes** (on `<track>`, `<cue>`, `<title>` and `<media>`): `font-family`,
`font-size`, `font-weight`, `letter-spacing`, `color`, `align` (`left|center|right`), `bold`,
`italic`, `stroke-color`, `stroke-width`, `background-color`, `shadow-color`, `shadow-blur`,
`underline-color`, `underline-width`, `underline-offset`, `line-height`, `typesetting`
(`horizontal|vertical` — `vertical` is 竖排, characters top-to-bottom in right-to-left columns).

Shared **overlay attributes** (on `<cue>`, `<title>`, `<media>`, `<motion>`, `<shape>`): `id`, `at`,
`for` (required), `x`, `y`, `w`, `h` (box), `preset` (`subtitle|title|neon|label`), `opacity`,
`blend` (`normal|multiply|screen|overlay|darken|lighten|soft-light|difference`), `volume`, `muted`
(`true|false`), `in` (source offset), `animation`
(`fade|slide-left|slide-right|slide-up|slide-down|scale|typewriter`), `animation-in`,
`animation-out`, `frame-width`, `frame-color`, `frame-radius` (media only), plus the style
attributes.

| Element | Attributes |
|---|---|
| `<timeline>` | `width` (px), `height` (px), `fps` (1–240), `fade-in`, `fade-out` (whole-cut sound fade in seconds), `revision` (optional, integer), `cover` (optional; relative path to a cover image in the bundle, e.g. `cover.jpg`; omitted means the first frame is the cover) |
| `<track>` | `kind` = `video \| audio \| caption \| text \| graphics` (required); `id`, `lang`, `name`, `muted`, `solo`, `volume` (0–1; track level), `fade-in`, `fade-out` (over the track's own audible span; clip tracks only), `locked`, `hidden`, style attributes |
| `<clip>` | `src` (required), `for` (required duration), `at` (start; omitted appends after the previous clip), `in` (source in-point), `id`, `transition`, `audio-transition`, `x`, `y`, `scale`, `rotate`, `border-radius`, `opacity`, `flip-x`, `blend` (`normal|multiply|screen|overlay|darken|lighten|soft-light|difference`), `volume`, `muted`, `fade-in`, `fade-out`, `speed`, `freeze`, `crop-x`, `crop-y`, `crop-w`, `crop-h` |
| `<take>` (in `<clip>`) | `src` (required) — another take of the same shot; the clip's `src` is the active one |
| `<clip-marker>` (in `<clip>`) | `id`, `at` (required; **source** seconds), `for` (range length in source seconds; omitted means a point), `name`, `comment`, `color` (`red\|orange\|yellow\|green\|cyan\|blue\|purple\|pink\|magenta\|black\|white`) — notes pinned to media time, so trims and moves leave them on their frame |
| `<generation>` (in `<clip>`) | `model`, `prompt`, `params` (JSON object), `references` (JSON string array) — provenance of a generated source |
| `<keyframe>` (in `<clip>`) | `at` (required; clip-local time or `%` of clip duration), `easing` (`linear\|ease-in\|ease-out\|ease-in-out`), `x`, `y`, `scale`, `rotate`, `border-radius`, `opacity`, `flip-x` |
| `<automation>` (in `<clip>`) | no attributes; holds `<gain>` elements |
| `<gain>` | `at` (required; clip-local), `value` (required; 0–1) |
| `<ducking>` (in `<clip>`) | `source-track` (required), `threshold` (dBFS), `reduction`, `attack`, `release`, `hold-time` |
| `<effect>` (in `<clip>`) | `preset` (`none\|cinema\|warm\|cool\|vivid\|mono\|fade`), `brightness`, `contrast`, `saturation` (0–2), `hue` (-180–180), `blur` (0–20); holds `<region>`, `<key>` and `<outline>` elements |
| `<region>` | `x`, `y`, `w`, `h` (composition fractions), `mode` (`blur\|mosaic`), `strength` (1–60) |
| `<key>` (in `<effect>`) | `color` (required; screen colour, `#rrggbb` or `#rgb`), `similarity` (0–1, chroma distance cut), `softness` (0–1, edge width), `spill` (0–1, screen tint pulled out of kept pixels) — chroma key: the screen colour becomes transparent so lower tracks show through |
| `<outline>` (in `<effect>`) | `color` (`#rrggbb` or `#rgb`, default `#ffffff`), `width` (composition pixels, 0–200, default 8) — a stroke behind the clip's visible silhouette (after the key cut), for stickers/表情包 |
| `<audio-effect>` (in `<clip>`) | `highpass`, `lowpass`, `bass`, `mid`, `treble`, `compress`, `threshold`, `ratio`, `attack`, `release`, `normalize`, `denoise` |
| `<cue>` (caption track) | overlay attributes; text content is the caption |
| `<title>` (text track) | overlay attributes; text content is the title |
| `<media>` (graphics track) | overlay attributes + `src` (required); picture-in-picture box |
| `<marker>` (under `<timeline>`) | `id`, `at` (required; timeline seconds), `name` |
| `<mask>` (under `<timeline>`) | `id`, `clip` (required; clip id), `shape` (`rectangle\|ellipse\|polygon`), `x`, `y`, `w`, `h`, `feather`, `expansion`, `combine` (`add\|subtract\|intersect`; legacy `inverted="true"` reads as subtract), `opacity` |
| `<point>` (in `<mask>`) | `x`, `y` (normalized inside the mask bounds) |
| `<mask-keyframe>` (in `<mask>`) | `at` (required; clip-local), `x`, `y`, `w`, `h`, `opacity`, `easing` |

Unknown elements or attributes are **errors** with a hint and example — never silently ignored.
A clip's `blend` (and an overlay's) sets how its picture blends with the tracks below it. `takes`,
`clip-marker` and `generation` live on the clip in the document; the source spells them as child
elements. Entrance/exit animation presets are not stored as a preset: applying one writes the
clip's ordinary `<keyframe>` children, so the result is edited and exported like hand-made motion.
Clips only sit on `video`/`audio` tracks; `<cue>` only on caption tracks; `<title>` only on text
tracks; `<media>` only on graphics tracks; `<marker>` and `<mask>` directly under `<timeline>`.

### Units

- **Time**: seconds as `4s` / `1.5s`; frames as `120f` (divided by the timeline `fps`); `0` is accepted.
- **Ratios** (`x`, `y`, `border-radius`, `opacity`, title box): a fraction (`0.25`) or percent (`25%`).
- **Angles**: degrees (`15deg` or `15`).
- Keyframe `at` accepts `100%` = percent of the clip's `for` duration.
- `transition="<kind> <time>"` (duration optional, default `0.5s`); kinds: `crossfade`, `dip-black`,
  `dip-white`, `wipe-left`, `slide-left`, `zoom`.
- `audio-transition="<kind> <time>"` (duration optional, default `0.5s`); kinds: `crossfade`. It
  belongs to the incoming clip and is centred on the same-track cut: the outgoing tail and the
  incoming head each take half. A clip may carry a picture transition, a sound crossfade, or both.
- Track `volume` multiplies every clip on the track; track `fade-in`/`fade-out` run over the track's
  own span (first clip start to last clip end). `<timeline>` `fade-in`/`fade-out` fade the final mix
  over the cut's duration. All of them are pure gain multipliers in preview and export.
- `revision` is bumped on every write by the panel and by `timeline_tool apply`; it lives in the
  source as the single truth. Because a direct `Write`/`Edit` of the
  source cannot bump it, both writers also compare the compiled content: the panel adopts any text
  change, and `apply` refuses a file whose content moved since it read it.

### Compilation

`compileTimelineSource(html, { name, resolveSrc? })` → `EditDocument` (schemaVersion 3):

1. `width`/`height`/`fps`/`revision` → document settings + revision.
2. A source track without an explicit id gets the first free `<kind>-<n>` id (`video-1`,
   `caption-1`, `text-1`, …). Track order in the document matches the source. A new cut starts
   with only `video-1`; caption, text, graphics and sound tracks appear when a source has them
   or when the first item/clip lands on one.
3. Clips use `addClip` + `setClipTransform` / `setClipAudio` / `setClipFade` / `setClipKeyframes` /
   `setTransition`; a custom `id` is kept when valid and unique.
4. `<cue>` → caption overlay; `<title>` → text overlay (box + style).
5. `normalizeDocument` validates the result.

`printTimelineSource(doc)` is the exact inverse for the whole model: `compileTimelineSource(printTimelineSource(doc))`
reconstructs `normalizeDocument(doc)` byte-for-byte at the document level (tracks, clips, every clip
property, keyframes, automation, ducking, effects, audio tone, captions, titles, media overlays,
markers, masks, cover), and printing the compiled document again yields the same source. Absolute
sources (and the cover image) under the bundle folder are written as relative paths.

## Runtime (`timeline-runtime.js`)

Built from `packages/shared/src/timeline/runtime/index.ts` (esbuild IIFE, classic script):

- Reads the raw text of the page's `<script type="text/tlml">` block, compiles it with
  `compileTimelineSource` and paints frames with the same `drawComposition` the exporter and
  snapshot use. (Never the DOM tree: the HTML parser mangles `<track>`/`<clip>`.)
- Media URLs follow the page: on an http(s) hub page, filesystem sources become same-origin
  `/api/media?path=…` and relative ones resolve under `/api/html/…`; on a `craft-local://timeline-…`
  page, filesystem sources become `craft-local://media/?path=…` and relative ones resolve on the
  timeline origin; on a `file://` page they stay file URLs.
- Sources: images via `Image`; videos via hidden `<video>` seeked to `clipSourceTime`; relative
  sources resolve against the page URL, `file://` URLs and Windows absolute paths are handled.
- Sound: served pages decode each sounding source into an `AudioBuffer` and schedule it against
  `AudioContext.currentTime` through the shared preview graph (`timeline/preview/` — the same class
  the NLE preview uses, volume, fades, automation, mute/solo, speed, picture-in-picture sound,
  the same tone chain and mastering curves as the exporter). The transport waits for the buffers in
  its look-ahead before starting the clock, so the first play does not skip a cold head. A
  `file://` page cannot `fetch` its neighbours, so only there the sound stays on hidden `<audio>`
  elements (with live estimation / real-time expander fallbacks for `normalize` / `denoise`).
- `window.__timeline`: `doc`, `duration`, `fps`, `frameCount`, `time`, `playing`,
  `applyFrame(n)`, `seek(seconds)`, `play()`, `pause()`.
- `#t=12.5` seeks on load and on `hashchange`; seeking writes the hash back.
- Compile errors replace the page with the issue list (code/line/hint/example).

Rebuild after editing the runtime:

```bash
./node_modules/.bin/esbuild.exe packages/shared/src/timeline/runtime/index.ts \
  --bundle --format=iife --platform=browser --target=es2020 --minify \
  --outfile=packages/shared/src/timeline/runtime/timeline-runtime.js
```

## Origin & addressing

Each bundle has a stable identity: `slug` (directory name, immutable), with the source's `<title>` as
its display name.
`timeline_tool preview` returns a URL of the source with the runtime copied beside it:

- **Hub with a public WebUI address** (`CRAFT_WEBUI_WS_URL` / `CRAFT_WEBUI_URL`): the bundle folder is
  served on the hub origin at `/api/html/<encoded-folder>/index.tlml.html`; the page itself is HTTP,
  filesystem media paths resolve to same-origin `/api/media?path=…`, and relative bundle assets are
  served by the same folder route (with Range). `fetch`/`decodeAudioData` therefore run unblocked.
- **Desktop app browser**: the desktop registers each bundle as its own custom origin,
  `craft-local://timeline-<slug>-<hash>/index.tlml.html` (served by `timeline-origin.ts` with Range
  and no login); the preview answer carries it as `craftUrl`. Filesystem media paths map to
  `craft-local://media/?path=…`, relative assets stay on the timeline origin.
- **Local desktop without either HTTP hub or app-browser origin**: a `file://` URL of
  `index.tlml.html`.

## Tool commands (Craft `timeline_tool`)

`list · check · vocabulary · create · state · probe · snapshot · poster · storyboard ·
preview · export · bake · subtitles · voice · fcpxml · jianying · apply · help`

- `check` — validation issues `{severity, code, path?, message, hint?, example?}`
- `vocabulary` — machine-readable names (tracks, transitions, easings, presets, ops, commands)
- `storyboard` — contact sheet HTML; `poster` — cover frame (snapshot at 0s by default)
- `preview` — copy runtime beside the source and answer the path/URL
- `fcpxml` / `jianying` — NLE exports, each appending a **fidelity report**
  (`native / approximable / opaque`, plus the clips a bake would flatten)
- `bake` — render the cut once and wrap the file as one clip in a new timeline, for NLEs that
  cannot replay craft's keyframes, grades, chroma keys or masks

## Fidelity contract

- **native**: track/clip timing (`start`, `in`, `duration`), sources, track names
- **approximable**: transforms/opacity, transitions, crops, audio levels/fades/automation,
  track flags, markers, clip markers (OTIO `Marker.2`) — metadata only (no standard field)
- **opaque**: keyframes, effects/grades (regional blur, chroma keys and outlines included), masks,
  caption/text/media overlays — a plain NLE needs these baked into media
