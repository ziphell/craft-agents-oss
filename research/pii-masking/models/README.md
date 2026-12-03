# 随仓库提交的权重

`electra-kd/model_int8.onnx` 是本目录里**唯一**进 git 的模型文件，12.3 MB。其余 `.onnx` / `.pt` 一律由 `.gitignore` 挡在外面——这个例外是为了两件事：

1. **跨平台构建不需要重训或回下载。** `git clone` 之后 `python evaluate.py --run electra-kd` 直接能跑，`evaluate.py` 在 `.work/onnx/<run>/` 找不到时会回落到这里。
2. **数字可核对。** 谁都能拿同一份二进制去复现 `RESULTS.md` 里的分数，而不必相信一次训练日志。

## 这是什么

| 项 | 值 |
|---|---|
| 任务 | 中文 token 分类，13 类（O + person/address/organization × BIOES） |
| 结构 | `hfl/chinese-electra-small-discriminator`（L12 × H256，嵌入 128 维）+ 线性头 |
| 训练 | 从 `hfl/chinese-macbert-base` 教师软标签蒸馏（T=2，α=0.5，6 epoch） |
| 参数量 | 12.28M |
| 文件 | `model_int8.onnx` |
| 大小 | 12,319,640 B |
| sha256 | `736ed219524021ad64d7937b408a0e51db8a06cc8b549f5da44a8c6625db7a28` |
| 量化 | `onnxruntime.quantization.quantize_dynamic(weight_type=QInt8, per_channel=False)` |

输入 `input_ids` + `attention_mask`（int64，动态 shape），输出 `logits`（`[batch, seq, 13]`）。分词器在 `electra-kd/` 下，词表 21,128，与所有 `hfl/*` 中文 BERT 一致。

## 分数

| 语料 | 指标 | 值 |
|---|---|---|
| CLUENER2020 dev（1,343 句真实新闻，模型没见过） | person F1 | **0.893**（3 seed：0.893 / 0.869 / 0.877） |
| | address F1 | 0.693 |
| | organization F1 | 0.872 |
| pii-bench-zh（800 篇模板公文） | person F1 | **1.000** |
| 真实公开文书（5 篇 3,763 字） | 人名 | **22/22** |
| | 机构名 | **17/17** |
| | 手机/邮箱/账号/地址（正则层） | **9/9** |

生产指标（4 线程）：冷加载 165 ms、常驻 RSS +41 MB、40k 字扫描 0.91 s、**每轮增量 50 ms**。

## 训练数据与许可

| 来源 | 许可 | 用途 |
|---|---|---|
| `hfl/chinese-electra-small-discriminator` | Apache-2.0 | 学生基座 |
| `hfl/chinese-macbert-base` | Apache-2.0 | 教师 |
| CLUENER2020（`xusenlin/clue-ner`） | Apache-2.0 | 训练：10,748 句真实新闻 |
| pii-bench-zh（`wan9yu/pii-bench-zh`） | Apache-2.0 | 训练：~5,000 篇商务模板；评测：另 800 篇（不重叠） |

四者均为 Apache-2.0，权重可随仓库分发。**但数据集里的文本本身来自真实新闻**，若要商业化发布，应自行复核上游数据集的再分发条款（HF 上标 Apache-2.0 不等于原始来源已授权）。

## 它不是什么

- **不是匿名化工具。** 真实新闻上 person F1 是 0.88，10 个名字仍会放走 1 个多。它是"降低泄露概率的过滤器"。
- **看不见音译人名。** 穆里尼奥、鲁斯科这类漏得最多；中文公文里少见。
- **不做身份证号/银行卡/手机。** 那些由正则层负责，确定性更高。
- **不能替代人审。** 交付时应同时输出"本次掩码了什么、还有哪些不确定"，让使用者知道自己站在哪。

## 校验

```bash
sha256sum models/electra-kd/model_int8.onnx
# 736ed219524021ad64d7937b408a0e51db8a06cc8b549f5da44a8c6625db7a28

python evaluate.py real    --run electra-kd   # 期望 22/22、17/17、9/9
python evaluate.py cluener --run electra-kd   # 期望 person F1 0.893
```
