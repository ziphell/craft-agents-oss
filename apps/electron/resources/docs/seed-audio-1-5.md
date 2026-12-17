# Seed-Audio 1.5 — writing the prompt

Agent-facing guide for `audio_tool generate` (Doubao Seed-Audio 1.5 on 火山方舟), built from the
official tutorial, prompt guide and prompt-writing rules, narrowed to what this tool supports.
Commands and limits are in `~/.craft-agent/docs/audio-tool.md`; `audio_tool help` prints the flags.
Audio separation (`separate`) is a separate task with its own guide:
`~/.craft-agent/docs/seed-audio-1-5-separate.md`.

The prompt is both the script and the stage direction. **The model does not invent dialogue**:
write every line to be spoken; for pure music or ambience, no lines are needed. Write only the
prompt itself — no field names, model names, technical modes, explanations or self-check notes.

## 任务类型速查

任务类型由传入的参数决定，一次调用只对应一种任务；工具内部会区分，提示词里不需要写字段名。

| 任务类型 | 输入（工具面） | 输出 |
|---|---|---|
| 文生音频（T2A） | 只传提示词，不传参考素材 | 1 段音频；可选 SRT（`--srt`） |
| 多模态参考生音频（TA2A / TI2A） | 提示词 + 以下之一：≤6 段参考音频/预置音色（`--ref-audio` / `--voice`）；1 张参考图片（`--ref-image`） | 1 段音频；可选 SRT（`--srt`） |
| 音频分轨（`separate`） | 提示词 + 1 段待分轨音频 | 多条音轨（最多 6 条） |

说明：

- 参考图片**不能**与参考音频或预置音色同时传入；一次只能走一种任务形态，混用互斥素材或超过
  数量上限会在请求前被拒绝。
- **参考音频编号**：按传入顺序为 `@音频1`、`@音频2` …；预置音色 `--voice` 算第一段参考音频
  （即 `@音频1`），同时传 `--ref-audio` 时它们从 `@音频2` 顺延。音色/参考音频合计最多 6 段。
- 音频分轨是独立命令（`separate`）与独立指南：`~/.craft-agent/docs/seed-audio-1-5-separate.md`。

## Fidelity rules (read first)

- **Lines stay verbatim.** Keep every spoken word, name, number, order, repetition, language and
  speaker. Punctuation inside a line may only be lightly adjusted between clauses (commas, full
  stops, ellipses, question/exclamation marks) to serve delivery without changing meaning. Keep
  word-internal symbols (apostrophes, hyphens, decimals, URLs, code) untouched. If the user asks
  for verbatim text / fixed punctuation / strict subtitle alignment, lock every mark.
- **Never invent spoken words.** Do not add "唉", "哈哈" or filler words for a sigh/laugh; put the
  sound as a direction outside the quotes ("a soft sigh, then: …"). Only add lines when the user
  asks you to write them.
- **Separate fixed requirements from wishes.** Preserve speaker identity/count, plot, sound types,
  style, mood, foreground/background roles, order, counts, timing, ending and exclusions. Never
  quietly drop or soften a fixed requirement; if two explicit requirements conflict, clarify
  instead of picking one.
- **Do not infer unstated character traits.** From a name or a line you cannot add age, gender,
  identity, register, texture, huskiness or accent. If the user gave only "男声/女声", keep that
  and add per-line delivery only. With reference audio, bind it as `@音频N` and do not claim to
  know the reference's timbre or age.
- **References keep their number and job.** Normalise spellings such as `{{Audio 1}}`, `@Audio1`
  to `@音频1`; never renumber or swap roles. One known unnumbered reference → `@音频1`. Several
  references whose mapping to speakers is unclear → ask, do not pair them arbitrarily. Never
  reference material that was not given.
- **Language stays mixed.** Keep each line in its original language; keep directions in the
  language the user wrote them; do not translate unless asked.

## Choosing a description granularity

Pick the lightest that gives enough control; do not turn a simple request into a dense control
sheet.

1. **Simple description** — short narration, single sound. Formula: `subject` + `listening traits`
   + `necessary constraints`. Abstract praise ("好听", "高级") is useless — turn it into audible
   traits.
2. **Sound script** — dialogue, audiobooks, scenes, teaching. Formula: `opening sound + space` →
   `voices / sfx / music in order` → `how they connect and change` → `how it ends`. State what is
   continuous (rain, room tone, underscore) and what is momentary (a knock, a door), and how they
   interact. Write a continuous background once, not after every line.
3. **Timeline sound script** — only when timing is authorized. Use `[start s:end s]` before a
   segment, line or effect (e.g. `[2.7s:5.7s]"第一句"`), or a structured `[Speakers]`/`[Timeline]`
   block.

**Authorization rule:** add time labels only when the user gave those time points/intervals or
explicitly asked you to design a timeline. A total duration alone does not authorize splitting
into segments — write "总时长 16 秒" and order events naturally ("开头/随后/说完后/结尾"); do not
add segment seconds or wrap everything in `[0s:16s]`. Partial times stay partial; relative pauses
("停两秒") stay relative; never turn them into computed absolute intervals. Keep a given total
and intervals intact, in order, with start < end, all within the total and within 6 min.

## 音频生成场景

### 1. 文生音频（T2A）

**介绍**：只给文本提示词，不传参考素材。人声、环境声、动作音效和背景音乐都由提示词描述；
可做旁白、对白、纯音乐或纯环境音。没有台词时模型只生成音乐/音效，不会自行添加台词；有台词
时必须把要说的每一句写进提示词。适合短配音、旁白、广告口播、简单场景或纯音乐。

**示例（旁白，干声）**：
```text
只需要人声，无背景音乐、无环境声。成熟女声，声线温暖柔和，咬字清晰，语速舒缓，像在近处
轻声讲述回忆，讲述道："小时候，夏天很长，长到一个午后，就装得下所有的心事。"句尾自然轻收。
```

**示例（纯音乐）**：
```text
纯音乐，无人声。温暖舒缓的背景音乐：开头钢琴独奏，用稀疏轻柔的音符引出旋律；随后柔和弦乐
长音缓缓进入铺在钢琴下方；中段加入轻量打击乐，节奏逐渐清晰；结尾打击乐先退出，弦乐减弱，
钢琴落在一个稳定和弦上，余音自然消散。时长约 15 秒。
```

### 2. 文 + 参考音频 → 音频（TA2A）

**介绍**：在提示词之外通过 `--ref-audio <file>` 传入本地参考音频（2–30 秒的 wav/mp3，最多
6 段、总时长不超过 180 秒），让生成的人声/表达参考其音色或风格。提示词用 `@音频1`、`@音频2` 按 `--ref-audio` 的
顺序绑定说话人；不要声称听过素材或凭文字猜测其年龄、性别、声线。适合固定角色音色、复用人
物声线、有声书多角色对话。

**示例（单人播音，参考音频 1 段）**：
```text
男子（中青年男性，播音腔，声音低沉浑厚、有磁性，沉稳，电台播音风格，@音频1）咬字有力，语调
平稳，正式地宣布："最佳流行音乐演唱专辑奖入围的有：歌手甲的作品、歌手乙的作品、歌手丙的作品。"
```

调用：`audio_tool generate --ref-audio host.wav --prompt-file script.txt --out clip.mp3`

**示例（双人对话，参考音频 2 段，顺序对应 @音频1 / @音频2）**：
```text
有声书场景。旁白（中年男性，嗓音低沉、沙哑、有鼻音，气质沉稳，有声书风格，@音频1）语调平稳地
讲述道："她直接抢了母亲原本要说的台词。"女子（青年女性，音调稍低，轻微沙哑，柔和，@音频2）
表面上满不在乎、实则带着威胁与压迫地说："没关系，咱们一家有福同享，有难同当，大不了一起饿死
就是了。"
```

### 3. 文 + 参考音色生音频（TA2A）

**介绍**：通过 `--voice <voice_id>` 指定预置音色（id 可用 `audio_tool voices` 查询），让指定
角色始终用这个音色说话。参考音色在请求里同样会被当作一段参考音频，因此它是 `@音频1`（如果
另外还有 `--ref-audio`，它们从 `@音频2` 开始顺延）。适合想固定一个已知女声/男声，又不想每
次上传参考文件的旁白、广告、短剧和对话。

**示例（单人配音，预置音色）**：
```text
室内近景，干净人声，无音乐、无环境声。主播（年轻女性，@音频1）以亲切、元气而不过分夸张的语气，
自然偏快的语速说道："早上好！今天这三件事，和你接下来的一个月都有关系，先听完第一条。"重点落在
"三件事"上，句尾轻扬。
```

调用：`audio_tool generate --voice zh_female_vv_uranus_bigtts --prompt-file script.txt --out clip.mp3`

**示例（双人短剧，预置音色 + 一段参考音频：声线为 @音频1，参考音频为 @音频2）**：
```text
夜晚的街角，远处车流低鸣，近处有风。林医生（@音频1）以冷静、克制的语气、稳定语速说：
"别动，先让我看看伤口。"阿杰（青年男性，略沙哑、疲惫，@音频2）喘着气、语速偏快地说：
"我没事……就是刚才跑得太急了。"林医生轻声补了一句："先别说话。"
```

### 4. 含背景配乐的三人对话时间轴

**介绍**：多角色对白 + 持续背景音乐 + 明确时间编排。适合有声书、广播剧、剧情短片等需要按秒
安排对白、音乐和音效的场景。提示词用 `[Speakers]` 固定每个角色的声音设定，用 `[Timeline]`
按时间顺序列出 `[Background]`、`[Music]`、`[Sound Effect]`、`[Pause]`、`[Ending]`；同时
说明"只朗读台词，不朗读角色名、时间码和说明文字"。时间标签必须在用户给了时间点/区间或明确
要求设计时间轴时使用。

**示例**：
```text
Audio Drama。只朗读台词，不朗读角色名、时间码和说明文字。
[Speakers]
妈妈（约 35 岁女性，声音温暖耐心，像在讲故事）：舒缓、有节奏的讲述语气。
小雨（8 岁女孩，声音清亮好奇）：认真、轻声回应。
小凯（14 岁男孩，声音偏低沉稳）：思考后平稳地说话。
[Timeline]
00:00-00:40 [Background] 安静的客厅，轻微的室内底噪，人声近景清晰。
00:00-00:40 [Music] 轻柔缓慢的钢琴配少量弦乐长音，平静、略带回忆感；始终低于人声。
00:00-00:03 妈妈（温和，慢慢开口）："好，我们上次说到……"
00:03-00:20 妈妈（平稳的讲述节奏）："从前有一个很明亮的声音，他总希望别人都看着他。可是当他太在意这些的时候，就慢慢忘记了自己原本要做什么。"
00:20-00:21 小雨（轻声，认真听）："然后呢？"
00:21-00:28 小凯（沉稳、若有所思）："所以骄傲会让人摔跟头，对吗？"
00:28-00:30 [Sound Effect] 纸张轻轻翻动。
00:30-00:36 小雨（好奇地）："那接下来呢，妈妈？"
00:36-00:40 妈妈（温柔地收尾）："接下来，就要看你愿意怎么做了。"最后一句结束后，钢琴和弦乐缓缓淡出。
```

调用：`audio_tool generate --prompt-file script.txt --out drama.mp3`（若某角色用参考音频，加
`--ref-audio` 并在 `[Speakers]` 中以 `@音频N` 绑定）。

### 5. 单人配音：控制停顿与情绪变化

**介绍**：一个角色在短段落内完成情绪转折、停顿、呼吸或哽咽等变化。提示词先给稳定音色设定，
再用连续叙述或 `[Timeline]` 按句标注情绪、语速、重音和 `[Pause]`，让人声在时间上可控；适合
独白、旁白、情绪口播、角色台词。不要为每句话都加同一条情绪标签，只在转折处写变化。

**示例（时间轴写法）**：
```text
影视剧单人独白。只朗读引号内台词。
[Speakers]
女声：青年女性，音色偏低，略带沙哑，情绪克制。
[Timeline]
00:00-00:08 [环境声] 只有近距离人声，带轻微空旷混响，无环境噪声、无音乐。
00:00-00:01 女声（压抑情绪，轻轻吸气）
00:01-00:03 女声（低声，略带哽咽）："梦还没碎……"
00:03-00:04 [Pause] 人物停顿，前一句的混响自然衰减。
00:04-00:07 女声（逐渐坚定，最后两字清楚有力）："人，就不能认输。"
00:07-00:08 [Ending] 人声停止，混响自然消散。
```

**示例（非时间轴写法，只给相对变化）**：
```text
年轻女性，声音干净偏柔，语速自然。开头像是在安慰自己，声音轻、语速偏慢："没事，我……挺好的。"
停顿一下，吸了一口气，语气逐渐坚定起来："明天，我自己去说清楚。"重音落在"自己"上，句尾稳住。
不要背景音乐，只保留干净的近景人声。
```

### 6. 文 + 参考图片 → 音频（TI2A）

**介绍**：通过 `--ref-image <file>` 传入一张人物图片（本地 jpeg/png/webp/bmp/tiff/gif/heic/heif，
≤10 MB，宽高比 0.4–2.5、边长 300–6000 px），模型从图片中提取人物特征来匹配对应音色，再按提示词
生成音频。适合已有角色形象、想让人物用自己的音色说台词或旁白的场景。参考图片不能和
`--ref-audio`/`--voice` 同时传入；提示词仍需写清台词、说话人、情绪语速和背景声，不要指望模型
自行编台词，也不要声称你看过图片内容。

**示例**：
```text
室内近景，干净人声，无音乐、无环境声。图中的人物（年轻女性）以亲切、自然、略微上扬的语气，
平稳偏轻快的语速说道："欢迎回来。今天想从哪一件事开始？"句尾轻轻收起，像在近距离交谈。
```

调用：`audio_tool generate --ref-image portrait.png --prompt-file script.txt --out clip.mp3`

## Element writing rules

### Voice / character

**Stable traits** (only what the user gave): age, gender, register, texture, distinctive traits,
accent. **Per-line performance** (may be conservatively added from the line): mood, pace, pauses,
stress, volume, distance, phone/radio colour, crying/laughing. Keep the two separate; put
phone/distance/crying outside the parenthesised stable traits.

Format: `角色（已给固有属性，@音频N）以……语气、……语速说："原台词"`. Omit unknown traits; omit
`@音频N` when no reference exists; omit the parentheses entirely when there is nothing to put in
them. Use one stable name per character throughout. Do not default every character to an extreme
voice — make them distinguishable, not caricatures.

Abstract word → audible direction (examples, not a fixed dictionary):

| Asked | Write | Avoid |
|---|---|---|
| 温柔 | softer voice, gentle line endings, unhurried with natural variation | turning it into a whisper or dragging every character |
| 高级 / 有质感 | restrained delivery, clean voice, natural pauses; or warm and rounded, clear foreground | repeating "电影级/录音棚/完美音质" in every prompt |
| 有力量 | supported voice, stressed key words, firm endings | automatic shouting or full-volume delivery |
| 紧张 | slightly quick breathing, short pauses, lower or faster on key points | fast and slow at once, trembling and perfectly steady |
| 活泼 | bright, light, colloquial flow, lifted endings on key words | inventing laughter, interjections or exaggerated child voice |
| 冷静 | steady pace, restrained intonation, crisp articulation | deleting a requested sob or emotional turn |

### Dialogue and non-verbal voice

Put exact lines in quotes (`说道："…"`, `问道："…"`); keep performance directions outside. Say
what is read aloud when needed ("only quoted lines; do not read labels or directions"). Add vocal
actions with who / where / intensity when useful: before speaking, during a pause, after the line
— soft inhale, exhale, rapid panting, soft chuckle, hearty laugh, soft sigh, sobbing, muffled
crying, throat clearing, gasp of surprise, grunt of effort, groan. Keep them sparse at real
turns, not on every line. Stress directions go outside the line and point at words already in it
(e.g. 重音落在"挺好") — do not capitalise, bold or rewrite the line.

If the user gives several versions of the same line (a formal line plus performance examples),
use one formal line and bind the performance notes to the original words; do not emit two spoken
versions.

### Ambience and sound effects

**Ambience** is the continuous spatial bed; **action/foley** is an event; **non-verbal voice** is
acting. Arrange them by event — do not pile up "丰富音效".

Formula: `space/scene` + `source and action` + `sound texture` + `distance and level` +
`timing/change`. Event example: a heavy metal door closes — fast heavy impact, brief metallic
resonance, tail decaying naturally; do not add lock turning, footsteps and a gasp unless asked.

- Use audible features only: material, action, texture, distance, direction — not clothes,
  colour, screen position or a silent character.
- Do not invent unstated materials, counts or causes: no default wooden door / porcelain bowl,
  no explosion, no "two steps, three knocks" unless the user specified them.
- Roughly 3–5 sounds per scene (typically 1 ambience + 2 action/event sounds); small inputs do
  not need all layers. When a scene or action justifies it, one specific "适当补充与场景及动作
  相符的音效" is better than a generic "丰富音效". Explicit "no sfx", dry voice, pure music,
  silence or sound exclusions win.

### Background music (BGM)

Two different needs, do not conflate them:

- **Standalone BGM file (no voice)**: a text-only `generate` prompt can create pure instrumental
  music with no voice — lead with `纯音乐，无人声，不要旁白或台词` (no dialogue in the prompt),
  then describe instruments, mood, arrangement and duration. This is the official T2A pure-music
  case.
- **BGM under dialogue / extracting BGM from a mix**: a mixed generation returns **one** audio
  file containing voice + music + sfx — it does not return a separate BGM track. To get a
  standalone BGM from an existing mix, run `separate` and ask for a `bgm` track (see
  `seed-audio-1-5-separate.md`); or generate the pure BGM separately and lay it under the voice
  on the timeline.

Background music is instrumental only — sung vocals are not supported for generated BGM; do not
promise or write sung lyrics for it (if the user asks for singing, say only instrumental music is
supported). For standalone music: genre/use, mood, 1–3 main timbres (who carries the melody, who
pads), melody/rhythm shape, how it enters, develops and ends, approximate duration if asked. Keep
instruments, style, BPM or structure the user gave; do not invent exact BPM/levels or stack ten
instruments. Short ~15 s ads usually use one instrument.

With dialogue: give the voice room — music sits under the voice, softens during lines, expands
between them; for any dialogue or ad, write explicitly that the music stays low volume under the
voice / secondary to dialogue. Pure narration does not need heavy drum beats. If the user says
music stops at an event ("警报响起时配乐停止"), follow that event, do not leave it playing. Pure
music has no voice to duck under; do not add vocals or sfx to a "no voice" request.
Ambient/ASMR/realistic scene requests do not force music in.

### Multi-speaker and reference audio

Assign each `@音频N` to its speaker and keep the given order:
`文珊使用 @音频1 的音色，高谦使用 @音频2 的音色`. Then give each line's delivery separately.
Without references, describe each speaker inline with distinct labels. Do not move a reference
from voice use to background music or extraction without the user saying so.

### Reference image

Use it only as the voice/timbre reference the user asked for; do not invent what the picture
shows or claim you saw it.

## Duration and capacity check

- Hard limits: total and every interval end ≤ 6 min (360 s); prompt ≤ 10000 characters.
- Rough speech capacity for Chinese dialogue: about 3–5 characters per second; slow, crying,
  emphasis, long pauses need more; sighs/laughs, hand-offs, actions and silence also take time.
  Serial actions add up; parallel background music/ambience does not add to speech time. Foreign
  languages: estimate by words/syllables, not Chinese character count.
- Check both a single line's window and the whole clip. If a 2-second window must hold a long
  slow line, or serial events do not fit, say what conflicts and propose extending / splitting
  instead of deleting words, speeding up or silently changing times.
- No duration given: do not default to the 6-minute maximum; if the content clearly cannot fit
  within 6 min, propose splitting.

## Do not over-write

- Do not expand every request into "voice + music + sfx": dry narration stays dry; pure music
  stays instrumental; simple requests stay short.
- Do not replace audible traits with slogans ("高保真、完美、无噪音") or fill in unasked precise
  numbers. If the user asked for low-fi, distortion or noise, keep it.
- Do not duplicate controls or add empty templates; remove repeated directions, keep all unique
  lines and requirements. When the prompt exceeds 10000 characters, compress duplicate control
  text first; if still over, ask to split — never cut lines.

## Clarify instead of guessing

Ask one concise question and give a proposed prompt only when the core result has two
incompatible readings: missing lines when speech is requested with no source or authorization;
unclear reference-to-speaker mapping; conflicting explicit requirements (e.g. verbatim slow line
in 2 s); a word/symbol that looks like a real typo corrupting the spoken text. Normal punctuation,
dialect, repetitions, uncommon names and performance markers are not errors. For small gaps (a
natural pause, which word to stress, style of a short cue), fill conservatively without asking.
