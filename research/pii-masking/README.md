# 中文 PII 脱敏：模型、评测与结论

> 调研与实验：2026-12-03　目标：让 Craft 能在把文本交给云端大模型之前，本地把个人信息换成占位符，回来再还原。

这个目录是**自包含的实验资产**：训练脚本、评测脚本、真实语料与金标、全部实测数字。它不参与 `bun run` 的任何构建，也不在 `tsconfig` 的 `include` 范围内（`include: ["src/**/*"]`）。

完整的数字在 [RESULTS.md](RESULTS.md)。这里是结论和入口。

---

## 0. 结论先行

1. **能用。** 交付模型 **12.3M 参数、int8 后 13 MB**，在真实新闻上人名 F1 **0.880**，在真实公开文书上人名 22/22、机构名 17/17、手机/邮箱/账号/地址 9/9。冷加载 165 ms、常驻内存 +41 MB、40k 字扫描 0.91 s、**每轮增量 50 ms**。
2. **机构名是这一轮最大的增量。** 现成的 `zh-pii-tagger-35m` 在真实文书上人名同样 22/22，但机构名只有 **2/17**——它根本没有这个标签类。训练后是 17/17。
3. **蒸馏的价值几乎只在量化之后体现。** KD 让 fp32 只涨 0.010，却让 int8 涨 0.022（0.858 → 0.880）。**如果按 fp32 选型会否掉这个方案。** 同理，训到 10 epoch 时 fp32 更高、int8 反而更低。
4. **量化只有动态量化可用。** `quantize_dynamic(per_channel=False)` 保住了小模型；静态 QDQ 在教师和学生上都是全零预测，原因是 onnxruntime 把这个导出图里的 LayerNorm 量化坏了（`Axis 1 out-of-range`）。大模型（102M）连动态量化都掉 0.23。
5. **训练数据必须覆盖部署域。** 只用新闻语料训，商务邮件从 21/21 掉到 9/12；混入商务模板后恢复，新闻分不掉。
6. **guard 类模型方向不匹配。** Qwen3Guard 的税则里有 `PII`，但只对身份证/手机/邮箱报 Unsafe，人名全漏，而且**对已脱敏文本反而报 Unsafe**——当不了"漏没漏"的闸门。
7. **0.88 不是 1.0。** 这是过滤器，不是匿名化工具。真实新闻上每 10 个名字仍会放走 1 个多。

---

## 1. 三档设计（建议）

| 档 | 组成 | 体积 | dev person F1 | 增量延迟 |
|---|---|---|---|---|
| 轻量 | 正则：手机/身份证/银行卡/邮箱/车牌/日期 | 0 | — | ~0 |
| **标准（默认）** | + ELECTRA-small KD int8 | **13 MB** | **0.880** | **50 ms** |
| 精确（按需下载） | + MacBERT fp32 | 407 MB | 0.917 | 293 ms |

标准档就够交付：0.88 是在真实新闻上测的，而真实公文/合同上人名已经是满召回；13 MB 与 50 ms 意味着可以默认开启。

---

## 2. 目录

```
research/pii-masking/
├── README.md            本文件
├── RESULTS.md           全部实测数字（含失败的路）
├── common.py            路径、BIOES 解码、分块、指标
├── fetch_corpora.py     CLUENER / pii-bench 下载
├── train_hard.py        硬标签微调
├── train_kd.py          软标签蒸馏
├── export_onnx.py       导出 + 动态 int8
├── evaluate.py          cluener | pii-bench | real | prod
├── probe-updated-input.ts  验证 PreToolUse 改写不进 SDK 转录（自带本地桩，bun 直接跑）
├── probe-outbound-surface.ts  用本地桩接住请求体，量出每个字段携带多少文本
├── probe-call-llm.ts   验证 call_llm 把附件正文内联进 prompt
├── probe-seal-detection.ts  印章文字模型为何不适合打码
├── probe-seal-layout.ts     版面模型的 seal 类，实测框准不准
├── requirements.txt
├── data/real/           5 篇真实公开文书 + 人工核对的金标
├── models/electra-kd/   **随仓库提交的 int8 权重（12.3 MB）** + 模型卡
└── .work/               生成物（语料、训练产物、导出），git 忽略
```

`PII_WORK` 环境变量可以把 `.work/` 挪到别处（默认在本目录下）。

**交付权重在仓库里**（`models/electra-kd/model_int8.onnx`，12.3 MB）——克隆下来就能评测，不需要先训练或回下载。`evaluate.py` 在 `.work/onnx/<run>/` 找不到时会自动回落到它。由来、许可、校验和见 [models/README.md](models/README.md)。

---

## 3. 复现

```bash
# CUDA 版 torch（Windows + uv）：别用 pytorch 官方源，219 KB/s 下不动 2.6 GB 的轮子。
uv venv .venv --python 3.12 --system-site-packages
uv pip install --python .venv/Scripts/python.exe -r requirements.txt

python fetch_corpora.py
python train_hard.py --base hfl/chinese-macbert-base --epochs 3 --out teacher
python train_kd.py  --teacher teacher \
                    --student hfl/chinese-electra-small-discriminator --epochs 6 --out electra-kd
python export_onnx.py --run electra-kd
python evaluate.py cluener --run electra-kd
python evaluate.py real    --run electra-kd
```

4090 上的耗时：教师 3 epoch ≈ 8 分钟，学生 6 epoch ≈ 3 分钟，教师 logits 缓存 ≈ 13 秒。

解码层的两个补丁（真实文书上的碎片问题）：

```bash
python evaluate.py real --run electra-kd --min-len 2 --longest-per-start
```

---

## 4. 与 Craft 的接入点

早期的判断是"落在传输层，因为出口太多"。核实之后**不需要网络层**：外发内容都从我们构造的几处进入，而且改写的机制仓库里已经在用。

### 两个副本

| 副本 | 内容 |
|---|---|
| 应用存储 / 显示 | **明文** |
| 送给模型的那份 | **掩码** |
| 工具实际收到的参数 | **明文**——分派前还原 |

模型只见过掩码，所以它产出的参数只可能是占位符；还原发生在应用侧，用于执行，不进入模型视图。

```
list → 明文（应用拿到）
     ↓ 发给模型时打码
     模型看到 ⟦P1⟧
     ↓ 传参
     get("⟦P1⟧.docx")
     ↓ 分派前还原
     工具读到真文件
     ↓ 结果明文
     再打码后才回到模型
```

### 落点

| 内容 | 入口 | 机制 | 现状 |
|---|---|---|---|
| 用户消息、附件 | `buildSDKUserMessage` / `buildTextPrompt`（`claude-agent.ts:2523` / `:2572`） | 掩码 | 新增 |
| 系统提示（项目记忆、`AGENTS.md`、`<sources>`） | `getSystemPrompt` | 掩码 | 新增 |
| **工具定义**（`tools[].description`、`input_schema.*.description`） | 工具装配处 / MCP 源配置 | 掩码 | **新增，实测漏掉过** |
| **`call_llm` 的 prompt** | `buildCallLlmRequest`（`llm-tool.ts:222`） | 掩码 | **新增**：它把附件正文内联进 prompt |
| 工具结果 | `PostToolUse` hook | `updatedToolOutput` | **已在用**：`guardLargeMcpToolOutput`（`claude-agent.ts:2895`）压缩大输出 |
| 工具参数（还原） | `PreToolUse` hook | `updatedInput` | **已在用**：`claude-agent.ts:1379` 换图片路径 |
| 助手显示文本 | 完整消息（落盘/渲染） | 还原 | 新增 |

### 实测：同一份文件有两个出口

`call_llm` 是第二条出站路径——一个由我们组装 prompt、再交给同一个 `query()` 的工具。`probe-call-llm.ts` 直接调 `buildCallLlmRequest`，结果是：

```
<file path="交接-周敏.txt">
庭审记录：FILECONTENT-J54ZWI
当事人周敏，电话 13812345678。
</file>

总结这份材料。USERPROMPT-S5H3AV
```

**它把附件正文整段内联进 prompt，连文件名一起。** 两个后果：

- 掩码必须跑在**拼好的 prompt** 上，不能只处理调用方传进来的 `prompt` 参数——否则附件内容原样出去。
- 同一份文件因此有**两个出口**：agent 用 `Read` 读过一次（可被 `PostToolUse` 掩），`call_llm` 又从磁盘读一次并内联。**在 `Read` 那层做掩码盖不住后者。**

好在这条路是我们自己拼的，只有一个组装点（`buildCallLlmRequest`），掩一次就够。

### 实测：请求体里谁最大

`probe-outbound-surface.ts` 用本地桩接住 4 个请求体，逐字段量了长度（一次最小会话，27 个工具）：

| 路径 | 字符数 | 占比 |
|---|---|---|
| `tools[].description` + `input_schema` | **86,125** | **89%** |
| `messages[].content[].text` / `.content` | 9,785 | 10% |
| `system[].text` | 321 | <1% |

**工具定义是请求体里最大的文本块，而它原本不在我的清单里。** 内置工具（Bash 9,765 字符、Agent 6,915）是 SDK 的静态文本，不含用户数据；但**接入 MCP 源之后，工具描述是服务方提供的**，可以包含任意内容——配置里的客户名、内嵌的文档片段，都会每轮随请求发出。

同一个探针还确认了各字段的实际位置：`$.system[].text`、`$.messages[].content[].text`、`$.messages[].content[].content`（工具结果）、`$.messages[].content[].input.*`（工具参数）。

### 已验证：参数还原不会漏进历史

这是整个方案唯一真正需要验证的前提——如果 `updatedInput` 被写进 SDK 的会话记录，真值就会随下一轮请求重发，一次还原变成永久泄露。

`probe-updated-input.ts` 用本地桩冒充 API（不花真实请求、不需要凭证），让 SDK 执行一次 `Bash`，hook 把命令从占位符改成真值，然后读 SDK 自己的会话文件（`~/.claude/projects/<slug>/*.jsonl`）：

```
hook fired: true
tool executed, output: "REALVALUE-9f3a"            ← 执行用的是改写值
recorded tool_use.input = {"command":"echo ⟦P1⟧"}  ← 转录存的是占位符
```

**改写只作用于执行，不进转录。** 实测于 SDK 0.3.280。

顺带两个结论：原生二进制**尊重 `ANTHROPIC_BASE_URL`**（桩收到了全部请求），所以"OAuth 会话能否指自定义地址"在传输层是成立的；同一次工具调用 SDK 打了 4 次请求（`/hello` 预热 + 两次 `messages` + 一次带 tool_result），直连无害，但将来若做代理要注意重复请求。

### 代价：完整性靠纪律而非结构

网络层是"必然经过"，这几处是"必须记得经过"——以后加一个新工具、一种新附件类型，漏一处就是一次静默泄露，而且不会报错。缓解只能靠：只暴露一个 `maskText()`，并加测试断言每个构造点都调用了它。

两个已知边界：

- `updatedToolOutput` 必须保持 SDK 的形状（字符串或 content-block 数组）。传对象会让工具调用直接失败——`guardLargeMcpToolOutput` 的注释里写着，不是推测。
- **PDF / 图片是 base64，不走文本**——单独一节，见 §5。

## 5. 图片与 PDF

文本掩码对它们完全不适用，而这是整个方案里唯一"看不出来"的漏洞：文本漏掉时用户能看到一个真名，图片漏掉时什么都没有。

### 前提：文件本身永远不发出去

当前 `claude-agent.ts:2625` 把 PDF 作为 `document` 块、base64 原样送给 API——服务端自己抽文本、自己渲染。这条路没法脱敏，**开脱敏时必须整条换掉**。

换掉之后就没有"把坐标映射回 PDF"这回事了：**发出去的东西只有两种，文本或图片**，两种我们都已经会处理。

| 发什么 | 怎么脱敏 | 代价 |
|---|---|---|
| **文本**（默认） | 文本掩码 | 丢版面：表格、分栏要靠阅读顺序还原 |
| **图片**（按需：版面重要时） | 保留行内的正文照掩 + 印章/未识别墨迹盖掉 | 每页都算图，token 明显更贵；版面信息保留，但 OCR 读不出的部分直接消失 |

本地能力齐了：`pdf-raster.ts` 逐页既给 `pageText` 也页图像。扫描件抽不出文本 → 走本地 OCR；OCR 也读不出 → **拒绝**，不发原文件。

### 附件类型：谁会被原样发出去

`FileAttachment.type` 有六种（`files.ts:54`），当前只有两种把**字节**送出去：

| 类型 | 现在怎么走 | 脱敏模式下 |
|---|---|---|
| `image` | base64 `image` 块 | 打码后发图，或转文本 |
| `pdf` | base64 `document` 块 | **必须改路**：发文本，或打码后的页图 |
| `office` | 转 markdown 落盘，只把**路径**给模型，agent 用 `Read` | 安全：内容走 `Read` → `PostToolUse` 掩 |
| `text` | 同上，只给路径 | 安全 |
| `audio` | 本地转写，之后当文本处理 | 取决于 ASR 走本地还是云 |
| `unknown` | 只给路径 | 视内容而定 |

三个要注意的点：

- **`office` / `text` 的"安全"是有条件的**：它们的正文从不直接外发，而是被 agent `Read` 进来，再经 `PostToolUse` 掩。**那条链断了，这两种就不安全了。**
- **路径信息块本身带文件名**：`[Attached file: 交接-周敏.docx]` 是一段文本，会被掩成 `[Attached file: ⟦P1⟧.docx]`，模型随后用 `⟦P1⟧.docx` 去 `Read`——**必须靠 PreToolUse 还原**，否则附件直接打不开。这是"还原"这条链最容易被忽略的依赖方。
- **音频是另一条出站路径**：`asr-tool` 支持云端（DeepSeek / OpenAI 兼容），选择云端时音频字节是发给**那个服务商**的，不是模型服务商。脱敏开关不该管到它，但用户需要知道。

### 三档，默认第一档

| 方式 | 保留版面 | 承诺得了吗 |
|---|---|---|
| **拒绝**（默认，仅对扫描件） | — | ✅ 完全可承诺 |
| **文本**：本地抽文本 → 掩码 → 发文本 | ✗ | ✅ 可承诺 |
| **图片**：本地渲染 → 打码 → 发图 | ✓ | ⚠️ 只能"尽力" |

### 实测：印章该用哪个模型

`research/pii-masking/probe-seal-*.ts`，在合成发票页上跑（画的章在 `690,1200→1070,1460`）：

| 模型 | 体积 | 结果 |
|---|---|---|
| `PP-OCRv4_mobile_seal_det` | 4.8 MB | ❌ 检测的是**印章里的文字**，框只盖住右半边的星与部分环，左半边露在外面 |
| **`PP-DocLayout-S`** | **4.9 MB** | ✅ 有 `seal` 类别，给的是整个印章的区域 |

版面模型的框：

| 页面 | 框 | 分数 | 耗时 |
|---|---|---|---|
| 厚油墨 | `691,1201→1079,1457` | 0.957 | 31 ms |
| 彩色 | `683,1197→1076,1460` | 0.948 | 25 ms |
| **灰度** | `683,1195→1075,1459` | 0.953 | 16 ms |
| 无章对照 | **无** | — | 19 ms |

三条值得记下的结论：

1. **框是准的**，误差几个像素，整枚章被包住。
2. **灰度也中**——所以"红色阈值 + 圆检测"那套规则可以不做，它恰好死在灰度件上。
3. **对照组没有误报**——空白页只出 `doc_title`，不会硬凑一个 seal。

体积上两者几乎一样（4.8 vs 4.9 MB），差别在语义：一个是**读**章上的字，一个是**找**章。

### 于是图片的处理是一条链

```
ocr（行 + 框 + 置信度）
   ↓
runtime.maskLines：所有行跑检测，只取 PII span
   ↓
layout（仅 seal 开时）：seal 盒整块盖
   ↓
renderOverlay：PII span 子框 + 印章盒；其余原样
```

**layout 现在只为印章服务**：不再做整页遮罩骨架。标准模式的判据与文字路径一致——内容默认保留，检测到什么才盖什么。

**印章由 layout 的 `seal` 盒处理；签名不做专项处理**：不检测、不分割，产品层不提及；OCR 读得出按普通文字走 PII 检测，读不出则保留。

粒度是 **span 子框**：OCR 给行框，`spanBox` 再按字符区间和墨迹收紧；某行掩完仍有残余时，这一行退回实心块而不是写占位符。

实现：`packages/shared/src/agent/masking-media.ts`（编排）、`masking/image-policy.ts`（seal 盒）、`masking/image.ts`（画）。

### 还缺的

| 目标 | 方案 | 状态 |
|---|---|---|
| 印章 | `PP-DocLayout-S` 的 `seal` 类 | ✅ 4.9 MB，已接成 `img-tool layout` + 印章盒（`seal` 设置，默认开） |
| 人脸（照片） | SCRFD-10G，16.1 MB，Apache-2.0 | ❌ 已移除：只处理文字，不做人脸检测 |
| **签名** | 已决定不做专项处理，产品层不提；OCR 读得出按普通文字，读不出保留 | ✅ 已定（PicoDet 自训因缺少中文数据放弃） |
| PDF 附件改路 | 不再发 `document` 字节；`text` 抽文本，`image` 逐页打码 | ✅ 已接（`masking-media.ts`） |
| PDF 本地抽文本 / 渲染 | `pdf-raster.ts` 逐页给 `pageText` 与页图像 | ✅ 已有 |

**全部实测都在合成图上。** 真实扫描件的油墨扩散、压印不均、复印劣化，一张都没测过——这条在上真机之前不能说数字。

## 6. 映射表

占位符同时承担三件事：告诉模型"这里是一类实体"、让还原能够定位、并且**不携带它自己的编号状态**。

### 格式

```
⟦PER-7QX2M⟧   人名        ⟦PHN-K2L8P⟧   手机 / 座机
⟦ORG-3M2FW⟧   机构        ⟦EML-5R3TZ⟧   邮箱
⟦ADR-9WP1K⟧   地址        ⟦IDN-8N4CJ⟧   身份证
⟦BNK-6H2QR⟧   银行卡      ⟦PWD-4V7MD⟧   密码 / token
```

### 为什么不是序号

`⟦P1⟧`、`⟦P2⟧` 好读，但它是**有状态的**：需要一个计数器，而计数器要在这个设计真实存在的每一处保持一致。

| 场景 | 序号会发生什么 |
|---|---|
| 并行工具调用 | SDK 会并发跑多个 tool call，谁先返回不确定，谁先拿到下一个号就不确定 |
| 重试 / 重放 | 同一段内容第二次过掩码，可能拿到不同的号 |
| `rewind` / `fork` | 计数器要跟着分叉走，两条会话不能打架 |
| 合并会话 | 两边的 `P1` 撞车 |

**内容派生就没有这个问题**：同一个实体在任何顺序、任何并发、任何一个分支里都得到同一个 ID。于是掩码是**幂等**的——这一点在系统提示每轮重建、请求失败重试的场景里比省几个 token 重要得多。

### ID 怎么算

```
id = base32(HMAC_SHA256(salt, type + "\0" + 原文))[:5]
```

- **盐按会话生成**：同一个人在两个会话里拿到不同 ID，服务商无法跨文档把人串起来。同一个会话内永远一致。
- **碰撞可检测**：5 位 base32 是 33M 空间，100 个实体的碰撞概率约 0.015%；命中就确定性加长一位，不需要全局计数器。
- **哈希不可逆**：所以映射表必须持久化，它不是缓存，是唯一的还原依据。

### 类型前缀：留下的理由

去掉类型，输出会明显变差——模型要靠类型决定"某人表示"还是"某机构发布"。而**类型不构成新的泄露**：上下文本来就在说这件事（`⟦K7QX⟧`**称**其未违规直播、`⟦3M2FW⟧`**公司**称未查询到记录），显式写出来只是把已有信息变得机器可读。

额外的好处是冗余：模型若把 `PER-7QX2M` 抄成 `ORG-7QX2M`，ID 还在，**能按 ID 还原**，同时留下"模型改过类型"这个信号。

代价是每个占位符多 1–2 个 token。这个数没法在这里实测——本机没有 Claude 的分词器，用 BERT 类词表量会误导。

### 存储

- 追加式 `id → 原文` 字典，不重写、不重排。
- 加密落盘（`safeStorage` / DPAPI / Keychain），与会话目录同级。
- **随会话走**：`rewind` / `fork` 复制盐与字典。因为 ID 由内容派生，分叉不需要"接续编号"，只需要把已有的行带过去——这是选内容派生而非序号的另一半理由。
- 会话删除时可以一并删除；没有它就还原不了历史里的占位符。

## 7. 还没做

- **接入层本身**：构造点的掩码、PreToolUse 还原参数、落盘前的文本还原——本目录只到"模型可用 + 机制已验证"为止。
- **图片链**：§5 的实测只是合成图；真实扫描件要另测，否则数字没有意义。
- **映射表的实现**：设计见 §5，代码未写；加密与随会话复制是其中最容易漏的两块。
- **人名召回的最后 0.12**：漏的主要是音译外国人名（穆里尼奥、鲁斯科），中文公文里少见。
- **int8 种子方差收紧**：目前 3 个 seed 给出 0.869–0.893，对外报 0.88 ± 0.01。要写进产品说明应跑 5–10 个 seed。
- **机构名的合并规则**：`内蒙古自治区党委` 现在会被拆成三片，覆盖是全的但可读性差。
