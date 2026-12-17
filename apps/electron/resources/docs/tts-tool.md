# tts_tool — text into speech

This is the reference for `tts_tool`; its tool description points here.

One script becomes one mp3, through the workspace's configured provider (Settings → 语音合成):
火山 Seed TTS 3.0 (default), 百炼 Qwen-Audio-TTS, or an OpenAI-compatible server. The provider is
chosen once for the workspace, so a call never names one — `--voice`, `--language`, `--speed` and
`--instructions` override the saved defaults for that call only.

## Commands

```
synthesize (--text-file <path> | --text "…" | <path>) [--out <path>] [--srt [<path>]]
           [--voice <id>] [--language auto|zh|en|…] [--speed 0.5-2] [--instructions "温柔自然,…"]
           [--json]
voices
help
```

- `synthesize` writes an mp3 (default under this conversation's `assets/`) and answers its path,
  length and voice. Prefer `--text-file` for long scripts: the text is read here once instead of
  repeated in every call.
- `--srt` writes SubRip beside the audio (or at `<path>`) from the provider's timings: 百炼
  returns sentence clocks on its streaming route, 火山 returns word clocks grouped into readable
  cues.
- `--json` returns `audio`, `duration`, `voice`, `cues` (when timings exist) and `srt` (when
  written), so a caller can place or time the next clip without parsing prose.
- `voices` lists the voices; `help` prints the flags.
- Only mp3 is produced. When session masking is on, the script is masked before it leaves.

## Provider-specific reference

This file stays generic; provider-only detail is requested on demand so a session pays for it only
when it writes for that provider:

- **Inline tags** (emotion, style and inserted sounds written as `[tag]` inside the script):
  `tts_tool help inline-tags` prints the set and rules for the configured provider — 火山 Seed
  TTS 3.0 has 82 tags, 百炼 Qwen-Audio-TTS has 30, with different spellings (e.g. `[laughs]` vs
  `[laughing]`). OpenAI-compatible providers have no inline tags — brackets are spoken as written.
