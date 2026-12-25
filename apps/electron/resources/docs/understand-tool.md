# understand_tool — one question about a recording

This is the reference for `understand_tool`; its tool description points here.

Ask a model one question about a video, a screen capture, an audio file, or a still image. One
call, one answer.
The call samples the frames and compresses the soundtrack itself: nothing is uploaded whole, nothing
has to be extracted first, and no frame files or paths are produced. When the pictures themselves
are the deliverable, that is `recording_tool frames`.

## Asking a follow-up

Every answer ends with its own thread handle:

```
The answer.

— looked at 6 frames at 0.00s, 1.00s, 5.00s, 5.60s, 15.30s, 30.60s, via frames, model qwen-omni.
— thread media-3f2a
```

Pass it back as `thread` with a new `prompt` — no `path`, no media options — when the new question
needs that thread's earlier context: it refers to or builds on the earlier answer ("explain the
second point", "which of those frames shows the error"), or it takes a different direction from an
earlier answer — pass that earlier handle to branch from it. The model then has the earlier turns
(frames, soundtrack, transcript and answers) in view. Each follow-up returns a new handle of its
own; old answers never change, so other branches stay as they were.

A thread is not the default. It replays the whole earlier conversation on every question — the
media again plus every earlier prompt and answer — so tokens grow with the thread and the request
can eventually exceed the model's body limit. For a question that needs none of the earlier
context — even about the same recording or images — make a fresh call with `path` (and any
options) instead: it reuses the media without replaying the earlier Q&A.

- A follow-up takes only `thread` and `prompt`; passing `path`, `mode`, `sampling`, `fps`, `from`,
  `to`, `frames` or `audio` together with `thread` is refused. Start a new call without `thread`
  for another window, another file, or a question that needs none of the earlier context.
- If a handle no longer works, the error says so; start a new call without `thread`.

## What this door buys you

Your own model can already answer from a recording: `recording_tool frames` puts the pictures in
your context when you can see them, and `asr_tool transcribe` turns the soundtrack — or a video,
separated first — into words. That path spends your context on every frame and every transcript
line, and it cannot hear tone, music, or a sound with no words.

This door moves the reading out of your context: the frames and transcript go to the model (the
connected one by default, or the provider configured in 多模态理解), and only the answer comes
back. If that provider accepts audio it also hears what recognition cannot describe. The door is
always available; the setting only changes which model answers.

## Timelines

A timeline project is a subject too: pass its id from `timeline_tool list` (its folder name under
the workspace's `timelines/`), the folder holding `index.tlml.html`, or that file itself. There is
no need to know the folder path or export the cut first. Frames are drawn by the same compositor
`timeline_tool snapshot` uses and measured with the same picture-change analysis as a recording;
sound comes from an audio-only render of the timeline, which recognition and omni models read like
any other soundtrack. Everything else — `mode`, `sampling`, `fps`, `from`/`to`, `frames`, `audio`,
threads and masking — behaves as it does for a recording file.

## Still images

One still picture (png, jpeg, webp, gif, avif) — or an array of up to 20 — goes to the model as
images: no probe, no sampling, no soundtrack. Only `frames` applies — an explicit `audio` /
`transcript` mode is refused, and `frames: "off"` is refused because the pictures are the question.
Masking applies to each image. A recording or audio file is still one per call. For a picture
mixed with text files, or a plain image sub-task, `call_llm` with `attachments` is the general
door; this one is for a recording, or when the configured multimodal provider should read the image.

## Choosing a route

Every route is answered by one model. By default that is this conversation's own connection, the
same model `call_llm` uses: it reads frames when it can see and has no native audio. Choosing a
provider in **多模态理解** replaces it outright — there is no fallback to the connected model — and
if that provider accepts audio it also hears the soundtrack.

`auto` takes the highest-fidelity route the settings allow, in this order:

| Route | Needs | Reads |
|---|---|---|
| `frames-audio` | the model accepts audio + images | sampled frames + the soundtrack |
| `audio` | the model accepts audio | the soundtrack only |
| `transcript-frames` | the model accepts images + speech recognition | a transcript + sampled frames |
| `frames` | the model accepts images | sampled frames only |
| `transcript` | speech recognition | words only |

An OpenAI-compatible model declares what it accepts (`audio`, `images`); the presets accept both.
A route whose input the model does not take is simply not offered. An explicit `mode` is refused
when its requirements are unmet, and the message names what is missing rather than silently
choosing another route. `frames: "off"` drops the picture and `audio: false` drops the soundtrack;
a route that reads what was dropped is not eligible.

The route also depends on the person's provider. One request may carry only so much soundtrack —
roughly two hours on Ark, half an hour on DashScope, whose base64 ceiling would otherwise force the
audio down to an unintelligible bitrate. Past that ceiling the sound routes are skipped: with speech
recognition configured the model answers from a transcript instead, and without it the refusal
names the provider and its limit. A model with a shorter native window — Gemma 4's thirty
seconds, for example — declares that in the settings; a longer clip then takes the transcript route
rather than being sent and truncated.

A transcript is recognised once per conversation, per window and per speech model: a second
question about the same clip reuses the words, and switching the recogniser or its language reads
them again. Only the text is kept — masking still runs on every question.

## Choosing how frames are picked

`sampling` decides which moments become pictures, and that changes what the answer can see.

- `auto` (default) — a clip under a minute is sampled uniformly (predictable, and there is nothing
  to optimise); above a minute it samples where the picture changed. A recording that barely moves
  falls back to an even spread so a still clip is not answered from one frame.
- `changes` — movement only. Right for screen recordings, slide changes, dashboards and sparse
  events. It is **frame selection, not cut detection** — a drift slower than the threshold is
  skipped, so it is wrong for "did anything move slowly over these ten minutes". For candidate
  windows, see `recording_tool analyze`.
- `timeline` — uniform. Right when pacing matters (sport, dance, animation, a gesture at a known
  moment) or when the scene changes too slowly for `changes`. Static scenes produce near-duplicate
  frames, so it spends the ceiling on repetition.

`sampling` is the **fallback**: when the local picture-change measurement below finds strong change
windows, frames are placed on those windows (start, peak, end) plus even/`fps` filling regardless of
this value; it decides how the rest is filled and how to sample when nothing strong was measured.

`fps` (0.1–10) sets both the frame density — one frame every `1/fps` seconds — and the local
measurement's sampling rate (default 2 fps, one sample every 0.5s). When `frames` is not named, the default ceiling grows enough to fit the
requested rate, up to 24, so a 2s window at 4fps gives a frame every 0.25s rather than the default
six frames. It is a density request, not a promise — an explicit `frames` ceiling still applies,
and the footer reports the actual frame times. When the requested rate would exceed the ceiling the
footer says so (for example "requested 2fps over 30s is 60 frames, above this call's ceiling of 24"),
so narrow with `from`/`to` or raise `frames` (up to 24). The first and last frames of the recording
are always kept.

A frame that decoded to the exact same picture as the previous one — sampling denser than the
source's frame rate, e.g. 24 frames inside a 1s window of a 15fps recording — is **collapsed**
instead of sent twice. The window's first and last frames are still kept, and the facts line
reports how many were folded (`N duplicate frames collapsed …`) so fewer frames are never silent.

Before sampling, `understand_tool` runs its own local picture-change measurement (the recording-layer
measurement used by `recording_tool analyze`, without calling that tool). It places frames on the
strongest candidate change windows (peak and window edges) and fills the rest evenly or at `fps`,
then passes the numbers — `mad`, `hist`, `ssim`, `aligned`, `score` — to the model in the media
context as evidence, not as cut verdicts: the model reads the frames near each window and decides
whether it is a cut, a transition, or camera movement. The context adds a hard rule: every window
with `score >= 0.60` or `hist >= 0.30` must either be classified from its frames or listed under
"needs verification" — the model may not answer "0 cuts" without addressing each strong window.
When the measurement is unavailable it falls back silently to the selected sampling mode.

When strong candidates exist (`score >= 0.60` or `hist >= 0.30`), the answer is marked as
preliminary: the body starts with `Preliminary, unverified:` and the structured block carries
`preliminary: true`, `needsFollowUp: true`, `motionCandidates` and `followUps: [{fromMs, toMs, fps,
frames}]` — one window per strong candidate (peak ± 0.5s, 10 fps, 12 frames). Weaker change windows
stay in `analyze`'s `peaks` but do not trigger a preliminary answer or `followUps`. `followUps` uses
the **same shape and milliseconds**
as `suggestedFollowUp`; `understand_tool` itself takes seconds, so pass `from = fromMs / 1000` and
`to = toMs / 1000` (e.g. `fromMs 4600, toMs 5600` → `from 4.6, to 5.6`). A preliminary answer is not
a final cut count; the candidate windows remain open until checked.

The footer shows the strongest candidate windows (`local picture-change measurement at … fps:
candidate windows (verify with frames) …`). `recording_tool analyze` remains available when the
agent itself wants the full JSON. Its first-class measured fields are `windowMs`, `peakMs`, `score`,
`needsVerification` and `suggestedFollowUp`; the classification fields `heuristicType` and
`hintOnly` (and the convenience list `hintCuts`) are **heuristic hints only and can be wrong** — not
verdicts. A top-level `note` repeats that.

The analyze JSON also carries three compact **data timelines** (numbers for a model to read — no
rendered barcode image, no ffmpeg): `colorTimeline` (`{tMs, r, g, b, brightness}`, mean frame
colour/rgb 0–255 in ≤60 buckets), `changeTimeline` (`{tMs, score, mad, hist, ssim, aligned}`, the
strongest change step per bucket in ≤60 buckets) and `audioEnergyTimeline` (`{tMs, rms}`, RMS 0..1
in ≤120 points, best-effort — `[]` on a silent or undecodable track). They show colour shifts,
quiet stretches and energy spikes alongside the candidate windows, e.g. a flash or an explosion
can be spotted from a jump in `changeTimeline`/`audioEnergyTimeline`.

### Asking for a good answer

- Start with the defaults for "what is this about". Then narrow: pass `from`/`to` for a specific
  stretch and ask about that stretch, rather than one broad question over a long recording.
- Dense action, many cuts or fast pacing: raise `frames` (12–24) or split the clip into windows.
- Pacing-sensitive footage (sport, dance, animation): `sampling: "timeline"` and/or `fps` gives a
  predictable grid instead of relying on movement.
- "Did a cut happen, and when": a single `analyze` or `understand_tool` call is a coarse first
  pass, not a verdict. When you need higher confidence, inspecting candidates one by one is a
  useful pattern (an example, not a mandatory sequence).

### Example: checking cut candidates in multiple rounds (and how the fields combine)

1. `recording_tool analyze <file>` (default 2 fps; add `--from`/`--to`/`--fps` when needed) returns
   **candidate windows**, not final cuts. Use the measured fields — `windowMs`, `peakMs`, `score`,
   `needsVerification`, `suggestedFollowUp` — to decide what to inspect; treat `heuristicType`
   (`hard_cut` / `transition` / `fast_camera_move` / `flash`) and `hintOnly: true` as hints that
   can be wrong (a real transition can be labelled motion, and a fast move can be labelled
   transition). `hintCuts` is just the cut-like subset of those hints.
2. For a strong candidate (for example `score >= 0.5`, or a window you care about), a closer look
   is `understand_tool` on that window — e.g. take `suggestedFollowUp`/`followUps` (milliseconds),
   pass `from = fromMs / 1000`, `to = toMs / 1000`, `fps = 10`, `frames = 12`, and ask for a
   frame-by-frame description followed by a comparison such as: "H1: edit — cut/dissolve/content
   replacement vs H2: same-space geometry continues (camera movement); give a conclusion with
   evidence from each frame." For a wide window (> ~1.5s), smaller windows usually read better.
3. While any candidate is unchecked, treat an `understand_tool` answer with `preliminary: true` /
   `needsFollowUp: true` as a preliminary reading, not a final count. After checking the windows,
   you can answer with the evidence per window ("cuts at …; the remaining windows look like camera
   movement"). A `hintCuts` entry is still only a hint until the frames support it.

How many pictures:

- `frames` is the ceiling. Left alone it grows with length: one frame per 3 seconds, never fewer
  than 6 nor more than 24 — the same hard ceiling as an explicit request. An explicit `frames` may
  go up to 24 for dense action, many cuts, or a fast-cut edit; `"off"` means no picture at all.
- Fewer frames answer "what is this about" cheaply. More frames answer "what happened, in what
  order" — that is where a thin answer comes from.
- A very long recording with `frames: 6` sees almost nothing. Raise it (up to 24), narrow with
  `from`/`to`, or split the question into windows — a narrowed window at the same ceiling buys much
  more detail per frame than inflating the whole clip.
- The opening and closing frames are always kept, and frames on measured change windows are chosen
  before the even fill.

## A window in time

`from` and `to` (seconds from the start, decimals accepted) ask about one stretch instead of the
whole recording: a three-minute segment of a two-hour meeting, a pass at 12:30, the last minute of
a demo. Either end may be omitted. The cut happens locally — frames are sampled only inside the
window, the soundtrack is sliced from the extracted PCM, and speech recognition gets the window as
its own file — so the provider sees exactly that stretch, and its length is what the provider's
audio ceiling is checked against. Everything keeps the recording's clock: frame times are absolute,
and the attached soundtrack — though the file itself starts at 0 — is described to the model as
beginning at `from`, so "at 2:14" means the same thing inside the call as in the question. The
opening and closing frames are the window's own ends. An empty window is refused rather than
answered.

**Window convention:** an inspection window (`understand_tool` `from`/`to`, and
`recording_tool analyze` `--from/--to`) is **closed `[from, to]`** — both boundary moments are
included, because the tail/end frame is often the evidence you need (a cut at the end of a shot, a
gesture finishing, a held last frame). For example a 4s analysis window at 2 fps yields 9 samples
(0s … 4s), not 8. That is different from a clip/export segment, whose range is half-open
`[start, end)` so that the next clip owns the boundary frame. Seconds are converted once to
integer milliseconds; sample counts and timestamps are computed on that millisecond timebase, so
decimal input like `4.6` does not add float-error frames.

## What it costs

Frames are the cost driver: twelve full-resolution pictures are several times the tokens of four,
and the explicit ceiling of 24 costs accordingly. The soundtrack is compressed automatically, at
the highest bitrate that fits the provider's budget, so long recordings cost less audio quality
rather than a refusal. If an answer about a long recording feels shallow, prefer a time-bounded
question (`from`/`to`) first, then more frames (up to 24), over a bigger `prompt`.

## When another door is the right one

- The pictures themselves, in your own context — `recording_tool frames` (`--changes`,
  `--from`/`--to`, `--max-edge`, `--out`); a model that cannot see can still get them through
  `call_llm`.
- Words only — `asr_tool transcribe <file>` (a video is separated first), or `video_tool extract-audio`
  then transcribe.
- The same answer without this door — frames + transcript, at the cost of your context.
- One stretch of a long recording — `understand_tool` with `from`/`to` (seconds); no cutting needed.
- Several recordings in one question — one `understand_tool` call each, then compare the answers.

## Limits

Up to two hours per recording; past it, cut the recording or ask about segments. One recording per
call. The decoder is Chromium's: mp4 (H.264), webm and most mov read; HEVC needs a hardware decoder
and ProRes does not read at all.
