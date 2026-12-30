---
title: 大模型学习笔记总览
description: 这是一份面向「大模型算法岗 / Agent 算法岗」的系统学习笔记。 按 6 个阶段组织，从 Transformer 地基到 Agent 前沿，持续补充专题精读。
date: 2026-12-01
category: 算法
tags: []
readingTime: 约 7 分钟
---

# 大模型学习笔记总览

> 这是一份面向「大模型算法岗 / Agent 算法岗」的系统学习笔记。
> 按 6 个阶段组织，从 Transformer 地基到 Agent 前沿，持续补充专题精读。

## 📍 从这里开始

- [大模型 / Agent 算法岗学习地图](/algorithms/llm-learning-map) —— 学习路线图（先看这个）
- [Metis：Memory Foundation Model](/agent/metis) —— 论文精读（记忆基础模型）

---

## 阶段 1 · Transformer 地基

- [1.1 自注意力（Self-Attention）](/algorithms/self-attention)
- [1.2 Transformer Block：残差 + 归一化 + 前馈网络](/algorithms/transformer-block)
- [1.3 位置编码：从正弦编码到 RoPE](/algorithms/rope)
- [1.4 完整模型：从输入到「下一个词」](/algorithms/gpt-model)
- [1.5 面试八股补充：原理篇](/algorithms/transformer-interview)
- [1.6 前沿补充：MoE、MLA、长上下文](/algorithms/moe-mla)

### 专题精读（架构前沿）

- [GLM-5.4 精读：Loop Transformer 与门控渐进更新](/algorithms/glm-5-4)

## 阶段 2 · 训练全流程

- [2.1 预训练：基座模型是怎么来的](/algorithms/pretraining)
- [2.2 SFT：把「会接龙」变成「会听指令」](/algorithms/sft)
- [2.3 对齐方法全景：RLHF、DPO、GRPO 及流行变体](/algorithms/alignment)
- [2.4 LoRA / QLoRA：参数高效微调](/algorithms/lora-qlora)
- [2.5 优化器与训练细节（本质版）](/algorithms/optimizer)
- [2.6 分布式训练：为什么单卡放不下，怎么切](/algorithms/distributed-training)
- [2.7 前沿补充：测试时计算、RLVR、过程奖励](/algorithms/test-time-compute)
- [2.8 Eval Harness：评测框架（考模型）](/algorithms/eval-harness)

### 专题精读（预训练数据工程）

- [FineWeb 精读目录（按核心小节分篇）](/algorithms/fineweb-index)

## 阶段 3 · 推理与部署

- [3.1 KV Cache：为什么自回归会重复计算，怎么省](/deployment/kv-cache)
- [3.2 量化：用更少的比特存模型](/deployment/quantization)
- [3.3 vLLM / PagedAttention：KV cache 的碎片化怎么治](/deployment/vllm-paged-attention)
- [3.4 投机解码（Speculative Decoding）](/deployment/speculative-decoding)
- [3.5 推理部署前沿：P/D 分离、前缀缓存、MoE 推理](/deployment/inference-frontier)

### 专题精读（推理工程）

- [Inference Engineering 全书精读目录](/deployment/ie-index)

## 阶段 4 · Agent 专项

- [4.1 Agent 与 ReAct：把大模型变成「能行动的主体」](/agent/react)
- [4.2 工具调用 + Agent 前沿（MCP / Computer Use / Browser Use / A2A / CLI Agent）](/agent/tools-frontier)
- [4.3 RAG：让模型「外接知识库」](/agent/rag)
- [4.4 Agent 记忆：让模型「记得住」历史](/agent/agent-memory)
- [4.5 多智能体 + 规划：Agent 专项收尾](/agent/multi-agent-planning)
- [4.6 Dream 离线记忆复盘：架构解析](/agent/dream-memory)
- [4.7 调度 Harness：任务编排层（后端工程能力）](/agent/scheduling-harness)
- [4.8 Agent 自我改进（RSI）：让 harness 自己进化](/agent/agent-rsi)

### 全书精读（设计模式与企业工程）

- [Agentic Design Patterns 全书精读目录](/agent/adp-index)
- [企业级 AgentOS 精读目录](/agent/agentos-index)

### 专题精读（深度论文/文章）

- [Agent 专题精读目录（常驻、记忆与自我改进）](/agent/deep-reads-index)

- [Agent 长期记忆架构：Claude 的 Dreaming 机制](/agent/claude-dreaming)
- [MemT-1.0：Memory-Native Evolution](/agent/memt)
- [RSI 与 Agent 持续执行/自我改进](/agent/rsi-harness)
- [Personal Agent 的记忆机制（哲学视角）](/agent/personal-agent-memory)

## 阶段 5 · 数学基础

- [5.1 线性代数（上）：向量、点积、矩阵乘法](/algorithms/linear-algebra)
- [5.2 SVD：为什么「低秩」能压缩信息](/algorithms/svd)
- [5.3 概率与 softmax：模型为什么「输出概率」](/algorithms/probability-softmax)
- [5.4 梯度与反向传播：误差怎么「传回」每一层](/algorithms/backpropagation)

## 阶段 6 · 工程能力

- [6.1 PyTorch：张量、autograd、手写 nanoGPT](/algorithms/pytorch-nanogpt)
- [6.2 HuggingFace Transformers + vLLM 实战](/deployment/huggingface-vllm)

---

## 🏷️ 按主题快速检索

| 主题 | 相关笔记 |
|---|---|
| **Transformer / 注意力** | 1.1~1.6 |
| **训练** | 2.1~2.8 |
| **推理 / 部署** | 3.1~3.5 |
| **Agent** | 4.1~4.8 |
| **记忆（跨阶段主题）** | [4.4 Agent 记忆：让模型「记得住」历史](/agent/agent-memory)、[4.6 Dream 离线记忆复盘：架构解析](/agent/dream-memory)、[Metis：Memory Foundation Model](/agent/metis)、[MemT-1.0：Memory-Native Evolution](/agent/memt) |
| **数学** | 5.1~5.4 |
| **工程** | 6.1~6.2 |
