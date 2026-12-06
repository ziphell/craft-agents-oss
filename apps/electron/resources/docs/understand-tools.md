# understand_tool — one question about a recording

Call `understand_tool` with `help: true` to print this guide at any time; it spends no model call.

Ask a model one question about a video, a screen capture, or an audio file. One call, one answer.
The call samples the frames and compresses the soundtrack itself: nothing is uploaded whole, nothing
has to be extracted first, and no frame files or paths are produced. When the pictures themselves
are the deliverable, that is `recording_tool frames`.

## Choosing a route

Every route is answered by the workspace's **全模态理解** (full-modal) model. It does not borrow a
chat connection's vision model: with nothing configured, the call is refused with a sentence that
names the setting.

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
names the provider and its limit.

## Choosing how frames are picked

`sampling` decides which moments become pictures, and that changes what the answer can see.

- `auto` (default) — a clip under a minute is sampled uniformly (predictable, and there is nothing
  to optimise); above a minute it samples where the picture changed. A recording that barely moves
  falls back to an even spread so a still clip is not answered from one frame.
- `changes` — movement only. Right for screen recordings, slide changes, dashboards and sparse
  events. A drift slower than the threshold is skipped, so it is wrong for "did anything move
  slowly over these ten minutes".
- `timeline` — uniform. Right when pacing matters (sport, dance, animation, a gesture at a known
  moment) or when the scene changes too slowly for `changes`. Static scenes produce near-duplicate
  frames, so it spends the ceiling on repetition.

`fps` (0.1–10) sets the uniform rate: one frame every `1/fps` seconds. It is a density request, not
a promise — the frame ceiling still applies, so `fps: 1` on a minute-long clip still yields only
`frames` pictures. The first and last frames of the recording are always kept.

How many pictures:

- `frames` is the ceiling (default grows with length: one frame per 15 seconds, never fewer than 4
  nor more than 12). `"off"` means no picture at all.
- Fewer frames answer "what is this about" cheaply. More frames answer "what happened, in what
  order" — that is where a thin answer comes from.
- A very long recording with `frames: 4` sees almost nothing. Raise it, or ask a narrower question.

## A window in time

`from` and `to` (seconds from the start) ask about one stretch instead of the whole recording: a
three-minute segment of a two-hour meeting, a pass at 12:30, the last minute of a demo. Either end
may be omitted. The cut happens locally — frames are sampled only inside the window, the soundtrack
is sliced from the extracted PCM, and speech recognition gets the window as its own file — so the
provider sees exactly that stretch, and its length is what the provider's audio ceiling is checked
against. Everything keeps the recording's clock: frame times are absolute, and the attached
soundtrack — though the file itself starts at 0 — is described to the model as beginning at `from`,
so "at 2:14" means the same thing inside the call as in the question. The opening and closing frames
are the window's own ends. An empty window is refused rather than answered.

## What it costs

Frames are the cost driver: twelve full-resolution pictures are several times the tokens of four.
The soundtrack is compressed automatically, at the highest bitrate that fits the provider's budget,
so long recordings cost less audio quality rather than a refusal. If an answer about a long
recording feels shallow, prefer more frames or a time-bounded question over a bigger `prompt`.

## When another door is the right one

- The pictures themselves — `recording_tool frames` (`--changes`, `--from`/`--to`, `--max-edge`,
  `--out`), then `call_llm` with the moments.
- Words only — `recording_tool audio` then `asr_tool transcribe`.
- One stretch of a long recording — `understand_tool` with `from`/`to` (seconds); no cutting needed.
- Several recordings in one question — one `understand_tool` call each, then compare the answers.

## Limits

Up to two hours per recording; past it, cut the recording or ask about segments. One recording per
call. The decoder is Chromium's: mp4 (H.264), webm and most mov read; HEVC needs a hardware decoder
and ProRes does not read at all.
