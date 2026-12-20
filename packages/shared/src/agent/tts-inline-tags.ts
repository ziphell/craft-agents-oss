/**
 * `tts_tool help inline-tags` — the inline tag reference of 火山 Seed TTS 3.0 and MiniMax TTS.
 *
 * Each reads its tags inside the script text with its own syntax and spelling. Kept out of the
 * tool brief and out of `tts-tool.md`: only the provider's own paragraph is briefed, and the full
 * list enters the context when a session asks for it. Plain markdown tables so the answer is
 * equally readable to a person and to a model.
 */
export const TTS_INLINE_TAGS_HELP = `火山 Seed TTS 3.0 inline tags — emotion, pace, pitch, volume and inserted sounds.

Write [tag] directly inside the script text: no extra flag is needed and the tag is never read aloud.
Example: [happy] 这家路边摊的麻辣烫绝了呀。[coughs] 我的妈呀，辣死我了。[hurried] 快点快点，把冰水递给我！[sighs] 总算活过来了。

The tool requests the 82-tag tier (fidelity_boost: false), so the whole set below is active.
OpenAI-compatible providers have no inline tags: brackets are spoken as written there.

Rules
1. English square brackets only: [happy] works; 【开心】, (happy) or [*happy*] are filtered out silently.
2. English or Chinese tags both work; prefer English. Keep the spaces inside multi-word tags:
   [very low pitch], [clears throat], [inhales deeply], [smacks lips], [laughing hysterically].
3. Only tags from the lists below: an invented tag like [开心到飞起] is dropped silently. Unknown tags are never read aloud either.
4. A control tag applies to the text after it — until the next control tag, or until the server splits the text into another round. Re-tag at every mood turn:
   weak:   [sad] 原以为这次没机会了。刚收到通知，我们入选了！
   better: [sad] 原以为这次没机会了。[happy] 刚收到通知，我们入选了！
5. A paralinguistic tag inserts a sound at that spot and does not change the mood around it.
   Write [laughs] 这个主意太好了！ — never [laughs] 哈哈哈，这个主意太好了！.
6. Tag length ≤ 100 characters; a longer bracket is read aloud as ordinary text.
7. One idea per tag: [happy excited] is not a tag; use [excited].
8. Inline tags and SSML are mutually exclusive. Inline tags combine freely with --speed.
9. Markdown links collide with tags: [文字](url) may be parsed as a tag and dropped. Keep URLs and Markdown links out of the synthesized text.
10. Paralinguistic tags add real time to the audio ([laughs] + [sighs] measured about +2.1 s). When the voice-over must match a video or subtitle track, synthesize first, check the length, or place the sound between sentences.

Control tags (54) — mood, pitch, pace, volume, delivery. Set the expression of the text that follows.

| English | 中文 | English | 中文 | English | 中文 | English | 中文 |
|---|---|---|---|---|---|---|---|
| [happy] | [开心] | [commanding] | [命令] | [indifferent] | [冷漠] | [whispering] | [耳语] |
| [excited] | [兴奋] | [pleading] | [恳求] | [very low pitch] | [音高很低] | [soft] | [轻柔发声] |
| [bored] | [无聊] | [reassuring] | [安抚] | [low pitch] | [音高低] | [shouting] | [大喊] |
| [sad] | [伤心] | [sarcastic] | [讽刺] | [high pitch] | [音高高] | [muttering] | [咕哝] |
| [distressed] | [心理痛苦] | [laughing] | [边笑边说] | [very high pitch] | [音高很高] | [weak] | [无力] |
| [angry] | [生气] | [crying] | [边哭边说] | [very slow] | [语速很慢] | [tired] | [疲惫] |
| [nervous] | [紧张] | [disappointed] | [失望] | [slow] | [慢速] | [in pain] | [疼痛中说话] |
| [fearful] | [恐惧] | [hopeless] | [无望] | [fast] | [快速] | [panting] | [边喘气边说] |
| [panicked] | [恐慌] | [desperate] | [急切无助] | [very fast] | [语速很快] | [trembling] | [声音颤抖] |
| [surprised] | [惊讶] | [frustrated] | [挫败] | [very quiet] | [极低音量] | [stammering] | [结巴] |
| [disgusted] | [厌恶] | [worried] | [担心] | [quiet] | [低音量] | [sympathetic] | [同情] |
| [curious] | [好奇] | [embarrassed] | [尴尬] | [loud] | [高音量] | [serious] | [严肃] |
| [puzzled] | [疑惑] | [guilty] | [愧疚] | [very loud] | [极高音量] | [hurried] | [急促] |
| [confident] | [自信] | [thoughtful] | [若有所思] |  |  |  |  |

Paralinguistic tags (28) — inserted sounds. Insert a non-verbal sound at that spot; mood before and after is unchanged.

| English | 中文 | English | 中文 |
|---|---|---|---|
| [laughs] | [笑声] | [sighs] | [叹气] |
| [chuckles] | [轻笑] | [pants] | [喘息] |
| [giggles] | [咯咯笑] | [wheezing] | [喘鸣] |
| [whimpers] | [呜咽] | [clears throat] | [清嗓] |
| [cries] | [哭声] | [coughs] | [咳嗽] |
| [sobs] | [抽泣] | [grunts] | [闷哼] |
| [wails] | [嚎哭] | [groans] | [呻吟] |
| [screams] | [尖叫] | [sniffs] | [抽鼻子] |
| [scoffs] | [轻蔑哼声] | [sneezes] | [打喷嚏] |
| [inhales] | [吸气] | [smacks lips] | [咂嘴] |
| [inhales deeply] | [深吸气] | [clicks tongue] | [啧舌] |
| [gasps] | [倒吸气] | [yawns] | [打哈欠] |
| [exhales] | [呼气] | [laughing hysterically] | [失控狂笑] |
| [exhales sharply] | [急促呼气] | [swallows] | [吞咽] |

Choosing tags
| Want | Tags |
|---|---|
| Marketing voice-over, warm recommendation | [happy] → [excited] → [laughs] / [chuckles] |
| Tutorial, clear and steady | [serious] or none; [confident] for key lines; [thoughtful] for transitions |
| Suspense, story hook | [nervous] / [fearful] / [panicked] + [gasps] [inhales deeply] |
| Confession, heartbreak, mood shift | [sad] → [crying] → [sobs] / [sniffs] / [sighs] |
| Urgent call to action | [hurried] / [fast] / [very fast], [shouting] at the end |
| Whisper, reveal | [whispering] / [quiet] / [soft] |
| Sarcasm, sharp commentary | [sarcastic] + [scoffs] |
| Bad news, resignation | [sighs] + [tired] / [disappointed] |
| Shock, twist reveal | [surprised] + [gasps] |
| Weak, sick, in pain | [weak] / [tired] / [in pain] + [panting] [groans] [coughs] |
| Speechless, awkward, guilty | [embarrassed] / [nervous] + [stammering] [clears throat] |

Checking the result
- Tone, laughter, sighs: understand_tool with mode: "audio" — ask what was said and whether the mood, pace or inserted sounds came through.
- asr_tool transcribe only checks whether a tag was read aloud; it is weak at emotion and inserted sounds, so do not use it to judge delivery.
- Read the returned duration and adjust the script or the video/subtitle timing; paralinguistic tags lengthen the audio.

Typical mistakes
| Mistake | Result | Fix |
|---|---|---|
| 【开心】 / (happy) / [*happy*] | filtered out | only [happy] |
| [开心到飞起] | dropped | use a tag from the list |
| [laughs] 哈哈哈… | laughter repeated | drop the written laughter |
| [sad] once at the top, never again | later turns keep the old mood | re-tag at each turn |
| [happy] read aloud | brackets not half-width, or tag misspelled | fix brackets and spelling |
| Markdown [文字](url) in the script | link text parsed as a tag | keep links out of the script |
| No room for inserted sounds | audio longer than the video/subtitles | synthesize first, or move sounds between sentences |`;

export const TTS_MINIMAX_INLINE_TAGS_HELP = `MiniMax TTS inline tags (语气词标签) — inserted sounds.

Only speech-2.8-hd and speech-2.8-turbo read these; other MiniMax models speak the brackets as written.
Write them in half-width parentheses inside the text — a tag is never read aloud.
Example: 今天是不是很开心呀(laughs)，当然了！

Tags (19): (laughs) (chuckle) (coughs) (clear-throat) (groans) (breath) (pant) (inhale) (exhale) (gasps) (sniffs) (sighs) (snorts) (burps) (lip-smacking) (humming) (hissing) (emm) (sneezes)

Rules
1. Half-width parentheses only: (laughs) works; [laughs] or （laughs） are read aloud.
2. Each tag inserts a sound at that spot; it does not change the mood of the surrounding text.
3. Plain text only — SSML is not supported by MiniMax. --speed still applies alongside the tags.`;

