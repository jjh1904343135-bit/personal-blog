---
title: 2.8 Eval Harness：评测框架（考模型）
description: 训完模型后如何统一、可信、可复现地评测它。面向面试。
date: 2026-12-01
category: 算法
tags:
  - 评测
  - harness
  - eval
readingTime: 约 8 分钟
---

# 2.8 Eval Harness：评测框架（考模型）

> 所属：阶段2 · 训练全流程（模型验证）
> 本篇定位：训完模型后如何统一、可信、可复现地评测它。面向面试。
> 写法约定：上下文 → 核心概念 → 框架对比 → 面试怎么答。

---

## 〇、先破题：harness 在这里指什么

英文 harness 原意「挽具」——套在马身上、驱动马干活的装置。引申为**「把模型包装起来、驱动它跑任务的框架」**。

在「评测」语境下，harness = **eval harness（评测框架）**：

> **统一地「加载模型 → 喂题 → 打分 → 出指标」，让任何模型在任何基准上跑出可信、可比、可复现的分数。**

一句话本质：**eval harness = 把「考模型」这件事标准化。**

---

## 一、上下文：为什么需要「统一的评测框架」

训完一个模型，怎么知道它好不好？要跑一堆基准：MMLU（知识）、GSM8K（数学）、HellaSwag（常识推理）、ARC（推理）……

但有一个工程痛点：

> **每个基准的数据格式、打分方式、prompt 模板、少样本（few-shot）设置都不一样。** 自己一个个写，要写几十套代码，还容易「手滑」——漏了清洗、prompt 不标准、打分口径不一致，分数就不准、不可复现。

**Eval harness 就是统一解决这个的**：一条命令跑通几十个基准，分数可信、可对比。

---

## 二、核心概念：一个评测框架由哪几块组成

不管哪个框架，本质都是这四块「积木」（以 UK AISI Inspect 的术语为例，最通用）：

| 概念 | 作用 | 类比 |
|---|---|---|
| **Dataset（数据集）** | 一组「输入 → 标准答案」样本 | 考题 + 参考答案 |
| **Solver（求解器）** | 让模型对每个样本产出答案 | 考生答题 |
| **Scorer（打分器）** | 把模型答案和标准答案比较，打分 | 阅卷老师 |
| **Metric（指标）** | 把一堆分数汇总成最终指标 | 总分统计 |

**一个 Task（评测任务）就是「这三样绑在一起」**：`Task = Dataset + Solver + Scorer`。

### 2.1 Dataset（考题）

- 从 HuggingFace / CSV / JSON / 内存加载；
- 用 `FieldSpec` 把列映射成 `input`（题目）和 `target`（标准答案）。

### 2.2 Solver（答题）

- 最简单：一次 `generate()` 调用；
- 复杂：一个完整 **Agent**（如 `react()`，带工具调用、多轮循环）——这是 Agent 评测的关键。

### 2.3 Scorer（阅卷）

三种打分方式：

| 打分方式 | 说明 | 适用 |
|---|---|---|
| **文本精确匹配** | 答案和标准答案完全一致才算对 | 选择题、短答案 |
| **模型打分（Model Grading）** | 用另一个 LLM 判断「答案对不对」 | 开放问答、长文本 |
| **自定义逻辑** | 自己写规则 | 代码题（跑测试用例）|

### 2.4 一个关键补充：Sandbox（沙箱）

Agent 评测往往涉及「模型写代码」，直接在宿主机跑有安全风险，必须在**沙箱**里隔离执行。

> 一句话：**评测框架 = Dataset（考题）+ Solver（答题）+ Scorer（阅卷）+ Metric（记分），外加 Sandbox（安全跑代码）。**

---

## 三、具体怎么跑一个评测（代码版）

把上面四个积木拼起来，看一个最小评测框架长什么样：

```python
# 1. Dataset（考题）
dataset = [
    {"input": "中国的首都是哪里？", "target": "北京"},
    {"input": "1+1等于几？", "target": "2"},
    {"input": "法国的首都是哪里？", "target": "巴黎"},
]

# 2. Solver（答题）
def solver(sample, model):
    return model.generate(sample["input"])   # 让模型回答

# 3. Scorer（阅卷）
def scorer(pred, target):
    # 精确匹配打分
    return 1.0 if pred.strip() == target.strip() else 0.0

# 4. Metric（记分）—— 把一堆分数汇总
def metric(scores):
    return sum(scores) / len(scores)   # 准确率 = 答对的 / 总数

# 5. 组装成一个评测 Task，跑起来
scores = []
for sample in dataset:
    pred = solver(sample, model)            # 答题
    s = scorer(pred, sample["target"])      # 阅卷
    scores.append(s)

accuracy = metric(scores)                   # 记分
print(f"准确率: {accuracy:.2%}")
```

**这就是 eval harness 的骨架**——`dataset → solver → scorer → metric` 四步，和上面的概念一一对应。真实框架（lm-eval、Inspect）只是把这个骨架做成了通用框架、支持几十个基准并行跑。

### 3.1 常见评测指标（面试会问）

| 指标 | 公式 | 适用 |
|---|---|---|
| **准确率（Accuracy）** | 答对 / 总数 | 分类、选择题 |
| **困惑度（Perplexity）** | $e^{\text{交叉熵}}$（即 $2^{\text{loss}}$） | 语言建模 |
| **F1** | 精确率 × 召回率的调和平均 | 抽取式问答 |
| **BLEU / ROUGE** | n-gram 重叠度 | 翻译 / 摘要 |

**重点讲困惑度（Perplexity，PPL）**——语言模型最核心的指标：

$$\text{PPL} = e^{-\frac{1}{L}\sum_{t=1}^{L}\log P(x_{t+1}|x_{\le t})}$$

**逐个符号拆：**

- $\sum_{t=1}^{L}\log P(x_{t+1}|x_{\le t})$：整段文本每个位置"猜下一个词"的对数概率之和——**就是 5.3 讲的交叉熵 loss（还没加负号）**；
- $\frac{1}{L}$：除以长度，取平均；
- 负号 + $e$：把"负的 loss"取指数，变回"困惑度"。

**困惑度的直观含义**：**模型在"猜下一个词"时，平均要在一个"多大的候选集"里纠结。** PPL=10 意味着模型平均在 10 个词里猜；PPL 越小，模型越"确定"，语言能力越强。

**为什么 PPL 和 loss 是一回事？** 看公式：$\text{PPL} = e^{-\text{平均loss}}$。所以 **PPL 就是 loss 的指数形式**——训练时看的 loss 越低，评测时 PPL 就越低，两者是同一个东西的两种表达。

---

## 四、三大代表评测框架（面试必知）

### 3.1 EleutherAI lm-evaluation-harness（最主流、最常用）

> 统一框架，支持 **60+ 标准基准**（MMLU、GSM8K、HellaSwag、ARC、LAMBADA 等），几百个子任务。可对接 HF、vLLM、SGLang、Megatron、NeMo、各种商业 API。

用法一条命令：

```bash
lm_eval --model hf \
        --model_args pretrained=EleutherAI/gpt-j-6B \
        --tasks hellaswag \
        --device cuda:0 \
        --batch_size 8
```

**特点**：覆盖广、命令简单，是 Open LLM Leaderboard 的底层。

### 3.2 Stanford HELM（最全面、多维评测）

> 「整体评测」（Holistic Evaluation）——不只测准确率，而是**七维度**：准确率、校准度（calibration）、鲁棒性、公平性、偏见、毒性、效率。在 16 个核心场景上密集评测。

**特点**：回答「模型不只会做题，它有没有偏见？会不会胡说？效率如何？」这类更全面的问题。

### 3.3 UK AISI Inspect（Agent 评测前沿）

> 英国 AI 安全研究所出品，强化**工具调用、多轮对话、模型打分**，内置 200+ 现成评测。Task = Dataset + Solver + Scorer，Solver 可以是带工具的 Agent。

**特点**：普通 benchmark 只测「单轮问答」，测不了 Agent 的「多轮、调工具、完成任务」。Inspect 把 Agent 评测需要的东西（工具调用、多轮、沙箱）内置了。

### 3.4 三者对比（面试加分）

| 框架 | 定位 | 核心特色 |
|---|---|---|
| **lm-evaluation-harness** | 通用、快速刷分 | 60+ 基准一条命令跑通 |
| **Stanford HELM** | 全面、多维 | 七维度：准确率/校准/鲁棒/公平/偏见/毒性/效率 |
| **UK AISI Inspect** | Agent 评测 | Task=Solver+Scorer，工具调用+多轮+沙箱 |

---

## 五、面试怎么答

**Q：harness 是什么？**

> 「harness 原意'挽具'，引申为'驱动模型干活的框架'。在评测语境下指 eval harness（评测框架），如 lm-evaluation-harness、HELM、Inspect——统一地加载模型、跑基准、标准化打分，保证分数可信可复现。」

**Q：一个评测框架的核心结构？**

> 「四个积木：Dataset（考题）、Solver（答题）、Scorer（阅卷）、Metric（记分），一个 Task 就是把前三者绑在一起。Agent 评测还需要 Sandbox 安全跑模型生成的代码。」

**Q：lm-eval、HELM、Inspect 有什么区别？**

> 「lm-eval 最主流，60+ 基准一条命令跑通；HELM 最全面，测准确率之外还测校准、公平、偏见、毒性、效率七个维度；Inspect 专注 Agent 评测，内置工具调用、多轮、沙箱。」

---

## 六、和阶段2 的关系

评测是训练流程的**收尾**——训完（2.1~2.6）之后，用 eval harness 验证模型好坏，形成闭环。所以放在阶段2 末尾（2.8）。
