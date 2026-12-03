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
├── probe-request-path.ts  验证掩码/解掩码能挂在请求路径上（bun 直接跑）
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

脱敏要落在**传输层**，不是工具层——出口太多（`Read`、Bash stdout、Grep、浏览器、MCP 源、系统提示），逐处打补丁必然漏。

**但"传输层"在当前的 Craft 里不等于 `unified-network-interceptor.ts`。** 核实过（2026-12-03）：

- 那个拦截器靠 Bun 的 `--preload` 注入，而 Claude 后端从 SDK 0.2.113 起改成**原生二进制，不吃 `--preload`**。`interceptorBundlePath` 在全仓只有一个消费者：`drivers/pi.ts`。
- `apps/electron/scripts/build-dmg.sh` 与 `build-win.ps1` 的注释写得很直白：*"the Claude native binary doesn't accept Bun's --preload, so the Claude code path no longer uses these… Phase 2 will reintroduce equivalent functionality for Claude via SDK hooks or a local proxy."*

所以 **Pi 后端有现成钩子，Claude 后端没有**。对 Claude 那条路，需要的是**本地 HTTP 代理**：

```
Claude 原生二进制 --HTTP--> 127.0.0.1:<port>（代理：请求侧掩码、SSE 侧解掩码）--> api.anthropic.com
```

现有 plumbing 已经支持：`SessionManager` → `claude-agent` → SDK 子进程的 `envOverrides` 里可以放 `ANTHROPIC_BASE_URL`（`factory.ts:771`、`llm-connections.ts:1534`）。代理这一层的好处是**对所有后端一致**，不用去碰 SDK 内部。

### 只处理出站，不在流里还原

脱敏保护的是**外发内容**，响应不是威胁面。所以三处，没有 SSE：

| 位置 | 做什么 | 为什么在这里 |
|---|---|---|
| 出站请求（代理，或 Pi 的拦截器） | 掩码 | 唯一的外发路径，安全属性的全部 |
| PreToolUse hook | 还原工具参数 + 校验残留 | 完整 JSON、执行之前；SDK 原生支持 `updatedInput`，本仓库已在 `claude-agent.ts:1379` 用它换图片路径 |
| 助手消息落盘/渲染 | 还原显示文本 | 文本已完整，一次遍历，无缓冲 |

**不做 SSE 变换**是刻意的。在流里还原要付出行缓冲、占位符滞留、逐事件 `JSON.parse` 的代价，还要对付"占位符被切在两个 delta 之间"这类 bug——而它换来的只是"用户早一条 delta 看到真名"。把还原放在落盘时，文本是完整的，同一段代码也没有分块假设。

附带好处：本地转录始终是明文，压缩、搜索、导出、回滚看到的都是真值。

**必须还原的两处，理由是能用而非安全**：模型只能拿占位符回答（不还原用户读到 `存款人是 ⟦P1⟧`）；模型会拿 `⟦P1⟧` 去调 `Read`（不还原，凡是指向具体对象的工具全部失败）。若这两点都可接受（纯"丢文档给模型摘要、不操作文件"），那就只掩出站、`⟦P1⟧` 原样出现——最省的一档，安全属性仍然完整。

**已验证**（`probe-request-path.ts`）：请求体可达且可重写，`system` / `tool_result` / `tool_use.input` 同在一个 body，`tool_use_id` 不被字符串遍历误伤。6 项断言全通过。

**未验证**：Claude 订阅（OAuth）连接能否接受自定义 `baseUrl`——技术上只是换个 host 转发同一个 `Authorization` 头，但 SDK 是否允许 OAuth 走非默认 host，没实测。这是代理方案唯一的前提假设。

三个已知漏点，接入时必须处理：

- **PDF / 图片附件**是 base64 字节，不走文本——开脱敏时应转本地文本（PDF 文本层 + OCR）或明确拒绝。
- **系统提示**里的项目记忆、`AGENTS.md`、source guide 同样每轮外发，掩码要覆盖 `system` 字段（但别掩工具定义和 schema）。
- **工具参数**要还原并校验：模型输出 `⟦P3⟧` 当路径时必须还原成真名；还原后若仍残留占位符，拒绝这次调用。

## 5. 还没做

- **接入层本身**：本地代理（或 Pi 的钩子）、PreToolUse 还原工具参数、落盘前的文本还原、映射表加密——本目录只到"模型可用"与"机制可行"为止。
- **人名召回的最后 0.12**：漏的主要是音译外国人名（穆里尼奥、鲁斯科），中文公文里少见。
- **int8 种子方差收紧**：目前 3 个 seed 给出 0.869–0.893，对外报 0.88 ± 0.01。要写进产品说明应跑 5–10 个 seed。
- **机构名的合并规则**：`内蒙古自治区党委` 现在会被拆成三片，覆盖是全的但可读性差。
