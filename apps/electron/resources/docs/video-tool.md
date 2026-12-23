# video_tool — single-file media transforms

`recording_tool` looks at a recording (probe / frames); `video_tool` changes one file. Every
command writes a new file (`--out`) and never overwrites the source. One command per call; no
ffmpeg. Lossless commands run in plain Node (MediaBunny); picture transforms reuse the timeline
export host (WebCodecs).

## Commands

```
probe <path>
trim <path> --from <dur> [--to <dur>] --out <file> [--reencode]
     [--width n] [--height n] [--fps n] [--bitrate kbps] [--quality tier] [--container mp4|webm]
split <path> --at <t[,t...]> --out <dir>
compress <path> --out <file> [--width n] [--height n] [--fps n] [--bitrate kbps]
         [--quality low|medium|high|very-high] [--container mp4|webm]
crop <path> --w n --h n --out <file> [--x n] [--y n] [--width n] [--height n]
     [--quality tier] [--bitrate kbps] [--container mp4|webm]
mute <path> --out <file>
extract-audio <path> --out <file> [--copy] [--format wav|mp3] [--bitrate kbps]
help
```

- **Times**: `2s`, `500ms`, `1m`; a bare number is seconds.
- **trim / split** — lossless packet copy by default (fast, keeps audio; cuts snap to packet
  boundaries). `--reencode` or any size/fps/bitrate/quality option switches to WebCodecs.
  `split --out <dir>` writes `segment-01.mp4`, `segment-02.mp4`, ….
- **compress** — one side (`--width` or `--height`) keeps the source aspect; `--bitrate` is in kbps.
- **crop** — `--x/--y/--w/--h` are source pixels; output defaults to the cropped size. `--width` /
  `--height` resize the cropped result.
- **mute** — remove the audio track without re-encoding the picture.
- **extract-audio** — 16 kHz mono WAV (default) or MP3 (32 kbps unless `--bitrate`). `--copy` keeps
  the original audio stream untouched into the container named by `--out` (`.m4a` for AAC,
  `.webm`/`.ogg` for Opus, …).

`compress`, `crop` and `--reencode` need the host renderer (the same timeline export host
`timeline_tool export` uses). Lossless trim / split / mute / `--copy` work without a browser.
`probe` is a convenience alias of `recording_tool probe`.
