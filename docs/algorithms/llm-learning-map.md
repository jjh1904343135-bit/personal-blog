---
title: 大模型 / Agent 算法岗学习地图
description: 按阶段列出读什么、做什么、练到能回答什么，附论文清单和自测题。
date: 2026-12-01
category: 算法
tags:
  - 学习路线
  - 大模型
  - agent
  - 面试
readingTime: 约 8 分钟
---

# 大模型 / Agent 算法岗学习地图

> 面向：大模型算法岗、Agent 算法岗。
> 用法：按阶段顺序走，每个阶段「读什么 → 做什么 → 练到能回答什么」三件事齐全。论文清单做成了可勾选表格，读完一项勾一项。

---

## 阶段 0：先看全景（半天）

建立一张地图，知道每块在哪、互相什么关系：

```
一条数据流贯穿始终：
[数据] → 预训练 → 基座模型 → SFT → 对齐(RLHF/DPO) → 部署推理 → (作为 Agent 的引擎)
                    ↑                                  ↓
              Scaling Law 决定投入              KV cache / 量化 决定成本
```

六大块：**① Transformer 地基 → ② 训练 → ③ 推理 → ④ Agent → ⑤ 数学 → ⑥ 工程**。

---

## 阶段 1：Transformer 地基（最重要，先做）

**目标**：能脱稿讲清 + 手写 GPT 的前向、训练、推理。

### 读什么

- ☐ **Attention Is All You Need**（Vaswani 2017, arXiv:1706.03762）—— Transformer 原始论文
- ☐ **RoFormer / RoPE**（arXiv:2104.09864）—— 旋转位置编码，现在主流模型都用
- ☐ **Root Mean Square Layer Normalization**（arXiv:1910.07467）—— 对比 LayerNorm
- ☐ SiLU（Swish）/ GELU 激活函数 —— 动机与区别

### 做什么

- ☐ 手写 **nanoGPT**（Karpathy「Let's build GPT from scratch」或 [nanoGPT 仓库](https://github.com/karpathy/nanoGPT)）
  - ☐ tokenizer（BPE 原理）、embedding
  - ☐ multi-head attention（含 causal mask、RoPE）
  - ☐ FFN + 残差 + LayerNorm / RMSNorm
  - ☐ 前向 + 反向 + 训练循环 + 采样解码

### 检验标准（面试题）

1. 手写 self-attention 的 PyTorch 代码，讲清 `QK^T/√d_k` 每一项为什么。
2. 为什么要 multi-head？head 维度 d_k 变小了，参数量变了吗？
3. RoPE 为什么能表示相对位置？和绝对位置编码（sinusoidal）差在哪？
4. Pre-Norm 和 Post-Norm 区别，为什么现在都用 Pre-Norm？
5. 为什么 transformer 里要有 FFN，不能只有 attention？

---

## 阶段 2：训练全流程（和岗位最直接相关）

**目标**：把「预训练 → SFT → 对齐 → 微调」讲成完整故事。

### 读什么

- ☐ **Scaling Laws**（Kaplan, arXiv:2001.08361）
- ☐ **Chinchilla**（arXiv:2203.15556）—— 修正算力/数据配比
- ☐ **InstructGPT**（arXiv:2203.02155）—— 指令微调 + RLHF
- ☐ **DPO**（arXiv:2305.18290）—— 直接偏好优化
- ☐ **LoRA**（arXiv:2106.09685）
- ☐ **QLoRA**（arXiv:2305.14314）
- ☐ **AdamW / Decoupled Weight Decay**（arXiv:1711.05101）
- ☐ **Megatron-LM**（张量并行, arXiv:1909.08053）
- ☐ **GPipe**（流水线并行, arXiv:1811.06965）
- ☐ **ZeRO**（arXiv:1910.02054）

### 做什么

- ☐ 用 **LoRA** 在 Qwen/Llama 上做一次 SFT（`trl` / `peft`），跑通一个小任务
- ☐ 推导 DPO 损失函数，理解为什么能省掉 reward model
- ☐ 搞清 DP / TP / PP 各自「切」什么（ZeRO 讲解）

### 检验标准（面试题）

1. 预训练、SFT、RLHF 三阶段各自的目标函数是什么？分别解决什么问题？
2. Scaling Law 的核心结论？Chinchilla 修正了什么？
3. LoRA 为什么「低秩」就够？相比全参微调省了什么？QLoRA 又省了什么？
4. DPO 和 RLHF 的损失函数各是什么，DPO 凭什么能直接优化？
5. 为什么需要 warmup + 学习率衰减？梯度裁剪防止什么？
6. 7B 模型用 BF16 训练，粗略估算：参数、梯度、优化器状态、激活各占多少显存？

---

## 阶段 3：推理与部署

**目标**：理解「模型训好后，怎么又快又省地跑」。

### 读什么

- ☐ KV cache —— 自回归 + KV cache 的动机（先看优质博文，再补源码）
- ☐ **vLLM / PagedAttention**（arXiv:2309.06180）
- ☐ **FlashAttention**（arXiv:2205.14135）
- ☐ **GPTQ**（arXiv:2210.17323）
- ☐ **AWQ**（arXiv:2306.00978）
- ☐ **Speculative Decoding**（arXiv:2211.17192）

### 做什么

- ☐ 用 vLLM 跑一个模型，感受 continuous batching / PagedAttention
- ☐ 手算推理显存：参数 + KV cache 各多少，KV cache 随 batch 和长度怎么涨
- ☐ 用 GPTQ/AWQ 量化一个小模型，对比精度与速度

### 检验标准（面试题）

1. KV cache 是什么？为什么省算力（不是省显存，是省重复计算）？KV cache 显存怎么估？
2. PagedAttention 解决了什么（KV cache 显存碎片）？
3. INT8 / INT4 量化原理？GPTQ 和 AWQ 的核心区别（AWQ 靠激活感知）？
4. 投机解码为什么能加速？用什么模型来「猜」？
5. temperature、top-p、top-k 分别控制什么？

---

## 阶段 4：Agent 专项（目标岗）

**目标**：把大模型当成「能行动的主体」，补上 Agent 这一层。

### 读什么

- ☐ **RAG**（Lewis 2020, arXiv:2005.11401）
- ☐ **Chain-of-Thought**（arXiv:2201.11903）
- ☐ **ReAct**（arXiv:2210.03629）
- ☐ **Toolformer**（arXiv:2302.04761）
- ☐ **MemGPT**（arXiv:2310.08560）
- ☐ **AutoGen**（多智能体, arXiv:2308.08155）
- ☐ **Reflexion**（arXiv:2303.11366）
- ☐ （前沿补充）**Metis: Memory Foundation Model**（arXiv:2607.26760）—— 已读，见 `Metis论文精读笔记.md`

### 做什么

搭一个**最小完整 Agent**，串起四件事：

- ☐ 工具调用（定义 2~3 个工具，让模型学会选工具、填参数）
- ☐ RAG（检索 + 重排 + 生成）
- ☐ 记忆（存对话、检索相关历史）
- ☐ 规划（ReAct 式：思考→行动→观察→循环）

### 检验标准（面试题）

1. RAG 的完整流程？检索为什么可能拖后腿，重排（rerank）解决什么？
2. ReAct 和纯 CoT 区别在哪（多了一个「行动/观察」环）？
3. 模型怎么知道「什么时候该调工具」（Function Calling 的训练方式）？
4. Agent 记忆有几类（短期/长期/工作记忆），各自怎么实现？
5. Agent 怎么评测？常见的坑（幻觉、无限循环）怎么处理？

---

## 阶段 5：数学（用到哪补哪）

不追求竞赛，够「读懂公式 + 推导关键步骤」即可。

| 块 | 重点 | 对应场景 |
|---|---|---|
| 线性代数 | 矩阵乘法、转置、逆、SVD/特征值 | Metis 低秩分解、LoRA、attention |
| 概率统计 | 条件概率、softmax、采样、期望 | 语言建模、DPO、解码 |
| 微积分 | 梯度、链式法则 | 反向传播 |

> 检验方式：能把任意公式**逐符号拆开**（每个符号是什么、为什么这么写）。你读 Metis 时已经在练了。

---

## 阶段 6：工程（硬门槛）

- ☐ **Python + PyTorch** —— nanoGPT 是最好的练习场
- ☐ HuggingFace Transformers / PEFT / TRL —— 读权重、做微调
- ☐ vLLM —— 跑推理
- ☐ CUDA —— 加分项（走底层推理优化才必需，否则了解即可）

---

## 按周执行顺序（推荐）

| 周 | 做什么 |
|---|---|
| 1–2 | 手写 nanoGPT（阶段1） |
| 3 | 吃透 Transformer + RoPE + LoRA 原论文 |
| 4 | 用 LoRA 做一次真实 SFT（阶段2） |
| 5 | InstructGPT + DPO，理解对齐 |
| 6 | KV cache + vLLM + 量化（阶段3） |
| 7 | 搭最小 Agent：RAG + 工具调用 + 记忆 + 规划（阶段4） |
| 8+ | 回读前沿论文（Metis 这类），补 Agent 记忆、评测、多智能体 |

> 数学和工程不单独排周，**穿插在每一步里练**。

---

## 一句话总结

> 你不是从零补，而是**已经有了一堆「点」（attention、训练目标、显存延迟、低秩），缺一张把点连成线的地图**。第一优先级是**手写 nanoGPT**，把阶段 1 串起来；然后顺着「训练 → 推理 → Agent」的流水线补阶段 2–4，数学和工程随用随练。


---

## 阅读导航与关联

- [学习笔记总览：分阶段笔记与专题入口](/algorithms/llm-notes-overview)
