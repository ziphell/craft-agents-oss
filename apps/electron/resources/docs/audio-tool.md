# audio_tool — audio generation with Seed-Audio 1.5

This is the reference for `audio_tool`; its tool description points here.

One prompt becomes one audio clip through **Doubao Seed-Audio 1.5 on 火山方舟 (Ark)**. The prompt
carries the spoken lines, speaker, delivery, music, sound effects and ambience together — the model
does not invent dialogue. Unlike `tts_tool` (one voice, one script, mp3), the input is a prompt and
the result can be speech, dialogue, music or a full mix. Set the Ark API key in Settings → Speech;
the API base URL can also be overridden there to point at a compatible gateway (default
`https://ark.cn-beijing.volces.com/api/v3`).

## Commands

```
generate (--prompt-file <path> | --prompt "…" | <path>)
         [--out <path>] [--format mp3|wav] [--sample-rate 44100]
         [--voice <voice_id>]
         [--ref-audio <file>]... [--ref-image <file>]
         [--speed 0.5-2] [--loudness 0.5-2] [--pitch -12..12]
         [--srt [<path>]] [--json]
separate --audio <file> (--prompt-file <path> | --prompt "…")
         [--out-dir <dir>] [--format mp3|wav] [--sample-rate 44100] [--json]
voices [--search <text>] [--limit <n>]
help [prompt]
```

- `generate` writes one audio file (default under this conversation's `assets/`) and answers its
  path, length and format. `--voice` pins a preset voice id from `voices`; leave it out to describe
  the voice in the prompt.
- Reference material is local files only: `--ref-audio` takes wav/mp3 files (≤ 15 MB, 2–30 s each,
  up to 6 with the voice and ≤ 180 s in total); `--ref-image` takes one image file (≤ 10 MB; aspect
  ratio 0.4–2.5, side 300–6000 px are checked by the provider). An image cannot be mixed with
  audio or a voice.
- `separate` splits one recording (local wav/mp3, 2–360 s, ≤ 90 MB) into up to 6 tracks — `speaker`,
  `sfx`, `bgm` or `composite` — with the prompt saying how to split or group them.
- `--srt [<path>]` writes the provider's sentence-level SubRip beside the audio (or at `<path>`);
  `--json` returns the path, duration, format and written SRT.
- `voices` lists the Doubao TTS 2.0 preset voices usable as `--voice`; `--search` narrows the
  466 ids by id, name or language/scene.
- `help` prints the flags; `help prompt` is the prompt-writing reference (lines, speaker, mood,
  `[start:end]` timing, music/sfx, multi-speaker `@音频1` references).

## Prompt writing

Generation prompts are covered by `~/.craft-agent/docs/seed-audio-1-5.md` — the three description
granularities plus a scenario-by-scenario guide with introductions and examples: 文生音频（T2A）、
文 + 参考音频 → 音频（TA2A）、文 + 参考音色生音频（TA2A）、含背景配乐的三人对话时间轴、单人配音：
控制停顿与情绪变化、文 + 参考图片 → 音频（TI2A）— along with voice/dialogue/ambience/music rules
and reference `@音频N` usage.
`help prompt` prints the short version.

Audio separation is a separate task with its own guide:
`~/.craft-agent/docs/seed-audio-1-5-separate.md` (`help separate` prints the short version).

## Limits and scope

- Prompt ≤ 10000 characters; one clip ≤ 6 minutes; `mp3` (default) or `wav`; sample rate 8000–48000.
- `--speed` and `--loudness` are 0.5–2.0; `--pitch` is -12…12 (semitones).
- Generation is synchronous: a long clip takes time to make before the output file appears.
- When session masking is on, the prompt is masked before it leaves.
