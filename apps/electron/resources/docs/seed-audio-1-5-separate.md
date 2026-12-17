# Seed-Audio 1.5 — audio separation prompts

Agent-facing guide for `audio_tool separate --audio <file> --prompt "…"` (Doubao Seed-Audio 1.5 on
火山方舟). It is a separate task from generation: one existing recording goes in, up to 6 tracks
come out. Commands and limits are in `~/.craft-agent/docs/audio-tool.md`; generation prompts are
in `~/.craft-agent/docs/seed-audio-1-5.md`.

The prompt tells the model which tracks to return. Returned track `type`s are `speaker`, `sfx`,
`bgm` and `composite`; when several categories are asked to stay together the model may return a
`composite` track whose `description` says what it contains.

## Writing the prompt

Use `从原音频分出 N 条音轨：①…；②…`, or for one track
`从原音频提取一条仅含……的独立音轨`. Keep it short and concrete.

### 1. One target per track, positive first

- State how many tracks and what each track **keeps**. Broad targets such as "所有人声" or
  "所有音效" merge into one track; number the tracks when they must be separate.
- State positive goals before exclusions. "去掉音乐和雨声" alone leaves the remaining grouping
  undefined — if the remaining target is unclear, ask what each track should keep.
- Keep conditional tracks exactly: "如有 BGM 另给一轨，没有则不用" — do not invent a BGM track that
  is not there, and do not drop the condition.
- Do not split when the user asked for one combined track; do not merge when separate tracks were
  asked. Tracks may combine categories by the user's grouping (e.g. male voice + BGM in one
  track).

### 2. Use audible features only

Identify speakers by gender, age, pitch, timbre, accent or what they said; identify sfx by
material + action + texture. Never by clothing, colour, screen position or a silent character.
If only a name is given with no audible match, say separation needs an audible anchor and suggest
quoting lines or giving a trait.

| ✅ Recommended | ❌ Not useful |
|---|---|
| 把嗓音低沉的中年男性的全部语音提取为一条音轨 | 提取穿蓝色西装的男人的语音 |
| 只把雨声提取为一条音轨，不要包含人声和背景音乐 | 把环境音提取为一条音轨 |
| 刀剑的金属劈砍和撞击声 / 玻璃杯清脆的碰撞声 / 球鞋摩擦地板的尖锐吱响 | 刀剑的声音 / 杯子或水的声音 / 球员移动的声音 |

### 3. Quote lines as anchors

With 3+ speakers, similar same-gender voices or animation/processed voices, quote recognizable
lines (1–2 lines; 2–3 from different moments when they alternate quickly). To pull one speaker
from a long recording, list **all** of that speaker's lines, otherwise other voices leak in. To
keep only certain lines, list those exact quotes and say "只保留列出的台词".

Quoted lines are anchors: keep their characters and punctuation **verbatim**, never adjust
performance punctuation, and never re-perform them. In the output prompt they must remain exactly
as in the recording, not rewritten as new dialogue.

Example:
```text
从原音频分出两条人声轨：①说过"Oh, yes. I like that."的说话人的全部人声；②其他说话人的
全部人声。引用仅用于定位人物，不重新朗读或改写。
```

### 4. Same person = same track

A speaker's calm speech, screaming or phone/radio-filtered voice stays one track; do not split by
emotion, volume or channel. Requested breathing, coughing or laughter joins that speaker's track;
do not invent separate breath or laughter tracks. Preserve original content, order and
performance — no new lines, no re-voicing, no added style or sfx.

### 5. Music and singing

- `纯器乐背景配乐` / plain "背景音乐" normally excludes singing. If the user wants singing in the
  music track, say `背景音乐，包含……演唱部分`.
- A speaker's singing and speech follow the user's grouping: do not move singing into the speech
  track just because the same person sang it. If that boundary would change the goal and is
  unstated, briefly confirm.
- Merging requested categories is fine ("男性口白和背景音乐合并一轨，不要包含女性人声"); skip it
  unless the prompt says so.

### 6. Ambience and concrete sound effects

Name the specific sound, not a broad class: "只把雨声提取为一条音轨" rather than "环境音"; only
say "所有音效" when the user wants all non-music sfx merged. Describe the acoustic action, not the
object name alone: "液体倒入杯中的咕嘟声", "拔剑时的金属摩擦声", "类似唱片刮擦的尖锐转场声",
"巨石滚动产生的低沉轰鸣声". If an action/material is ambiguous and would change the target, ask
instead of guessing.

### 7. Length and clean-up

- The clip can be up to 6 min; for better results cut long recordings into 45–60 s segments and
  process one at a time.
- A separation prompt does not add a generation header, new sound layers, re-performance, new
  style or unauthorized time slicing.
- If the user asks for one pass that creates new audio *and* returns all separate tracks, this
  tool only does extraction from an existing recording — do not promise multi-track output from a
  new generation.

## Examples of turning a request into a prompt

| User asks | Prompt to send |
|---|---|
| 把这段吵架的两个人分开：女生一轨、男生一轨；有背景音乐就再单独给一轨。 | 从原音频分出音轨：①女生人声；②男生人声；如有背景音乐，另给一条背景音乐轨，没有则不用。保持原录音的台词、先后与表演，不新增声音。 |
| 把@音频1里说过"你给我闭嘴！"的人的全部台词提取成一轨，其他声音不要。 | 从原音频中提取说过"你给我闭嘴！"的说话人的全部台词为一条音轨，排除音乐与其他说话人，保留原有人声内容与顺序。 |
| 男声口白一轨，老奶奶一轨，音乐一轨，包含男声演唱。 | 将原混音分为三轨：①男性口白；②老年女性人声；③整段背景音乐，包含男声演唱部分。按所指定类别分组，保留原有内容和时序。 |
| 去掉背景音乐和雨声。 | （目标不明确，先问）去掉背景音乐和雨声后，你希望每条音轨分别保留什么人声或音效？ |
