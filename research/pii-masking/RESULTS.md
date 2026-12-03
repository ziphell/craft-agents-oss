# 中文 PII 脱敏：实测记录

> 全部数字来自本目录脚本，在本机（RTX 4090 / 16 核 / Windows）跑出。语料、金标、命令都在仓库里，可复跑。
> 结论与取舍见 [README.md](README.md)。

---

## 1. 语料

| 语料 | 规模 | 性质 | 用途 |
|---|---|---|---|
| CLUENER2020（`xusenlin/clue-ner`） | train 10,748 / **dev 1,343** 句 | 真实新闻，有人名/公司/机构/政府/地址 | 训练 + 主评测（模型没见过） |
| pii-bench-zh（`wan9yu/pii-bench-zh`） | eval 800 / train ~5,000 篇 | 模板生成的公文 | 补商务域 + 回归 |
| 真实文书（`data/real/`） | 5 篇 / 3,763 字 | 最高法官网 + 政府采购网原文 | 端到端验收 |

真实文书的来源与金标见 [`data/real/gold.json`](data/real/gold.json)。

**为什么要三套**：同一套系统在三处的分数差得极远——模板 0.999、真实新闻 0.55~0.92、真实文书 1.00（人名）。只看其中任何一套都会得出错误结论。

---

## 2. 模型阶梯

| 模型 | 参数 | int8 体积 | CLUENER dev person F1 | pii-bench person F1 | 真实文书人名 |
|---|---|---|---|---|---|
| `ickma2311/zh-pii-tagger-35m`（现成） | 35M | 36 MB | **0.551** | 0.996 | 22/22 |
| MacBERT-base 微调（教师） | 102.3M | 无法量化 | **0.917** | 1.000 | 21/21 |
| rbt3 硬标签 | 38.5M | 38 MB | 0.858（fp32 0.890） | 1.000 | 21/21 |
| rbt3 + KD | 38.5M | 38 MB | 0.880（fp32 0.898） | 1.000 | 21/21 |
| **ELECTRA-small + KD**（交付） | **12.3M** | **13 MB** | **0.880**³ | **1.000** | **22/22** |

rbt3 的 dev 数字是单一 seed；ELECTRA-small 是 3 个 seed 的结果，见 §5。

**参数量为什么差这么多**：`hfl/rbt3` 不是"tiny"，而是 **L3 × H768 × ffn3072**——保留 BERT-base 的宽度，只留 3 层。拆开是词嵌入 16.62M（占 43%）+ 注意力 7.09M + 前馈 15.94M。所以砍层数有下限：**砍到 0 层还剩 16.6M**。真变小要压宽度，`chinese-electra-small` 是 L12 × H256（嵌入只有 128 维，2.8M），总参 12.3M。

---

## 3. 机构名：交付模型的真正增量

真实文书上（同一批 5 篇）：

| | 现成 36M 模型 | ELECTRA-small 交付 |
|---|---|---|
| 人名 | 22/22 | 22/22 |
| **机构名** | **2/17 = 0.118** | **17/17 = 1.000** |
| 手机/邮箱/账号/地址（正则） | 9/9 | 9/9 |

**人名召回旧模型在真实文书上已经是 100%**——这类文本里人名都有明确语境（`联系人：`、`被告人`）。差距全在机构名：旧模型**没有这个标签类**，只能靠后缀规则，而那条规则在 CLUENER 上的召回只有 **0.098**（新闻里的机构多是球队名和缩写：那不勒斯、北约、工行、unicef）。

---

## 4. 训练数据必须覆盖部署域

只用 CLUENER（新闻）训练：

| | 新闻 dev | 我写的商务邮件（12 个人名） |
|---|---|---|
| 只训新闻 | 0.918 | **9/12** |
| 混入 pii-bench 商务模板（×3） | 0.917 | **21/21** |

新闻分不掉，商务从 9/12 回到 21/21。**这是本轮最重要的工程结论**——模型能力没问题，训练分布偏了。

---

## 5. 蒸馏：收益几乎全在量化之后

`loss = α·CE(硬标签) + (1−α)·KL(teacher/T ‖ student/T)·T²`，教师与学生会话同一 21,128 词表（tokenize 逐 id 相同），所以 logits 直接对齐，不需要任何映射。

rbt3 学生：

| 训练方式 | fp32 dev | **int8 dev** | 量化损失 |
|---|---|---|---|
| 硬标签 6ep | 0.888 | 0.858 | −0.030 |
| **KD T=2 α=0.5 6ep** | 0.898 | **0.880** | **−0.018** |
| KD T=4 α=0.5 6ep | 0.894 | — | — |
| KD T=2 α=0.3 6ep | 0.894 | — | — |
| KD T=2 α=0.5 **10ep** | **0.902** | 0.876 | −0.026 |
| MacBERT 教师 | 0.917 | 无法量化 | — |

三条可直接用的结论：

1. **按 fp32 选型会否掉这个方案。** KD 只让 fp32 涨 0.010，却让 int8 涨 0.022——软标签教的是"边界有多不确定"，而这正是 8 bit 权重丢掉的信息。
2. **训太久反而更差（量化后）。** 10 epoch fp32 最高、int8 最低。
3. **以 int8 分数作为选型标准**，因为交付的是 int8。

ELECTRA-small 学生，3 个 seed（6ep / T=2 / α=0.5）：

| seed | fp32 | int8 |
|---|---|---|
| 7 | 0.895 | 0.893 |
| 77 | 0.894 | 0.869 |
| 123 | 0.884 | 0.877 |

**int8 的种子方差（±0.012）远大于 fp32（±0.001）。** 对外只能报 **0.88 ± 0.01**。

---

## 6. 量化：只有动态量化可用

teacher（12 层 768 宽）与 student（12 层 256 宽）的对比，person F1：

| 方案 | MacBERT 102M | ELECTRA-small 12.3M |
|---|---|---|
| fp32 | 0.917 | 0.895 |
| **`quantize_dynamic(per_channel=False)`** | 0.688 | **0.880** ✅ |
| `quantize_dynamic(per_channel=True)` | **0.000** | — |
| `quantize_static` QDQ (U8) | **0.000** | **0.000** |
| `quantize_static` QDQ (S8 + reduce_range) | 0.008 | — |
| `quantize_static` on fused graph | 崩溃（`matmul.py: quantized_input_names_weight` 为 None） | — |

静态路径全灭的原因：onnxruntime 报 `Axis 1 is out-of-range for ... LayerNorm.weight`，随后 `zero_point` 算出 NaN。官方 `optimum` 链路能绕开，但它要求 transformers 4.x（训练环境是 5.x），且 dynamo 导出会写外部数据文件导致路径错乱。

**结论：小模型 + 动态量化 = 可用；大模型怎么量化都掉一截。**

---

## 7. 生产指标（4 线程，实测）

| | 现成 36M | ELECTRA-small 交付 | MacBERT 教师 |
|---|---|---|---|
| 体积 | 36 MB | **13 MB** | 407 MB |
| 冷加载 | — | **165 ms** | 500 ms |
| 常驻 RSS | — | **+41 MB** | +430 MB |
| 40k 字全量 | ~1.5 s | **0.91 s**（44k 字/s） | 6.1 s |
| **2k 字增量** | — | **50 ms** | 293 ms |

增量那一行才是关键：掩码按内容块缓存，每轮只标新增的工具输出，用户感觉不到。

---

## 8. 精度问题（真实文书上暴露的）

| 现象 | 例子 | 处理 |
|---|---|---|
| 单字碎片 | `委`（来自"内蒙古自治区党委"）、`博` | 跨度最短长度 ≥2 |
| 同起点过切 | `最高人民法院第七法庭` 同时给出 `七法庭` | 同起点取最长跨度 |
| 机构被拆 | `内蒙古自治区党委` → `内蒙古自治区`/`委`/`自治区政府` | 后缀规则合并 |

`evaluate.py --min-len 2 --longest-per-start` 打开前两条。默认关，是为了让数字与本文一致。

---

## 9. 走过但否决的路

| 方向 | 代表 | 实测 |
|---|---|---|
| 专用隐私 token 分类 | `openai/privacy-filter`（q4 ONNX 917MB） | 中文 person F1 **0.301**（R 0.20）、561 字/s |
| | `OpenMed/privacy-filter-multilingual-v2`（1.4B MoE，含 zh） | 中文 person **P 0.659 / R 0.468 / F1 0.547**、org 0.24、**14 字/s** |
| guard 类模型 | Qwen3Guard-Gen-0.6B | 税则里有 `PII`，但只对身份证/手机/邮箱报 Unsafe；人名全漏；**对已掩码文本反而报 Unsafe** |
| 零样本 GLiNER | `gliner_multi_pii-v1` 系列 | PII 版**没有中文**；多语版 `words_splitter_type: whitespace`，中文整句算一个 word，span 粒度失效 |
| 端侧 LLM 挖代号 | Qwen3-1.7B-Q4 | 300 字块 8/9 专名（含 `TP-2026`/`星云`/`Ark-Stream`）；**长输入退化成逐字复读**；50 字/s |

守卫模型那条值得单说：它把"PII"实际理解成"出现了明确的号码"，既答不了"这段清干净了吗"，也看不见人名。

---

## 10. 局限

- **真实带身份证号的判决书拿不到。** 裁判文书网需登录、12309 连接被重置，公开渠道只有法院通稿与采购公告——所以身份证号/住址只在 pii-bench 与合成文书上验过。
- **真实文书样本只有 5 篇 3,763 字**，且 3 篇是人名稀疏的公告类文本。方向性验证，不是基准。
- **人名召回在真实新闻上仍是 0.88，不是 1.0。** 漏的主要是音译外国人名与简称。
- **单 seed 的数字不可引用。** rbt3 系列只跑了一个 seed。

---

## 11. 复跑

```bash
python fetch_corpora.py                  # CLUENER + pii-bench
python train_hard.py --base hfl/chinese-macbert-base --epochs 3 --out teacher
python train_kd.py --teacher teacher \
       --student hfl/chinese-electra-small-discriminator --epochs 6 --out electra-kd
python export_onnx.py --run electra-kd
python evaluate.py cluener  --run electra-kd
python evaluate.py real     --run electra-kd
python evaluate.py prod     --run electra-kd
```

训练在 4090 上：教师 3 epoch ≈ 8 分钟，学生 6 epoch ≈ 3 分钟，教师 logits 缓存 ≈ 13 秒。
