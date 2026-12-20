# tts_tool — text into speech

This is the reference for `tts_tool`; its tool description points here.

One script becomes one mp3, through the workspace's configured provider (Settings → 语音合成):
火山 Seed TTS 3.0 (default), MiniMax 语音合成 or an OpenAI-compatible server. The provider is
chosen once for the workspace, so a call never names one — `--voice` and `--speed` override the
saved defaults for that call only. The provider detects the spoken language from the text — there
is no `--language` flag.

## Commands

```
synthesize (--text-file <path> | --text "…" | <path>) [--out <path>] [--srt [<path>]]
           [--voice <id>] [--speed 0.5-2] [--json]
voices [--search <text>] [--language <code>] [--limit <n>]
help
```

- `voices` lists one page of the configured provider's catalogue (30 entries by default); narrow
  it with `--search` (id, name or hint) and/or `--language` (filters by the voice's own language
  attribute — a code such as `zh`, `yue`, `en`, or the language word itself), or ask for more with
  `--limit`. The voice's language is only metadata for finding it; pronunciation follows the text.
- `synthesize` writes an mp3 (default under this conversation's `assets/`) and answers its path,
  length and voice. Prefer `--text-file` for long scripts: the text is read here once instead of
  repeated in every call.
- `--srt` writes SubRip beside the audio (or at `<path>`) from the provider's timings: 火山
  returns word clocks grouped into readable cues; MiniMax and an OpenAI-compatible server return
  none on this route.
- `--json` returns `audio`, `duration`, `voice`, `cues` (when timings exist) and `srt` (when
  written), so a caller can place or time the next clip without parsing prose.
- `help` prints the flags.
- Only mp3 is produced. When session masking is on, the script is masked before it leaves.

## Provider-specific reference

This file stays generic; provider-only detail is requested on demand so a session pays for it only
when it writes for that provider:

- **Inline tags** (emotion, style and inserted sounds written inside the script):
  `tts_tool help inline-tags` prints the set and rules for the configured provider — 火山 Seed
  TTS 3.0 has 82 `[tag]` tags; MiniMax speech-2.8 models have 19 parenthesised tags such as
  `(laughs)` (other MiniMax models read them as written). OpenAI-compatible providers have no
  inline tags — brackets are spoken as written.
