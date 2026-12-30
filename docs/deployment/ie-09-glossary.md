---
title: 附录 A：Inference Glossary（推理工程术语表）
description: 推理工程常见术语速查。
date: 2026-12-30
category: 部署
tags:
  - 精读
  - Inference-Engineering
  - 推理
  - 部署
  - 面试
  - 术语表
readingTime: 约 8 分钟
---

# 附录 A：Inference Glossary（推理工程术语表）

> 出处：*Inference Engineering* 附录 A，书 p211–231
> 本附录是书里的完整术语表，按主题归类，方便速查。

---

## 核心概念

| 术语 | 定义 |
|---|---|
| **Inference** | 在生产环境服务 AI 模型 |
| **Training** | 用反向传播和优化从数据学习模型权重（产出推理用的权重） |
| **Foundation model** | 在广泛数据上训练、服务多个下游任务的基础模型 |
| **LLM** | 输入文本 prompt、输出新文本序列的生成式模型 |
| **Generative AI** | 学习训练数据潜在模式、跨模态创作新内容的模型类别（区别于预测式 ML） |
| **Agent** | 采取行动而非仅提供信息的 AI 应用，通常依赖多次推理调用、跨多模型多模态、需工具访问 |
| **AI-native application** | 核心体验和价值依赖生成式模型的产品 |

## 模型与架构

| 术语 | 定义 |
|---|---|
| **Transformer** | 生成式 AI 的基础架构 |
| **Attention** | transformer 核心机制，经 Q/K/V 投影和 softmax 关联 token 与前序 token |
| **Self-attention / Cross-attention** | Q/K/V 同序列 / Q 来自一序列、K/V 来自另一序列 |
| **Causal language model (CLM)** | decoder-only，预测下一个 token |
| **Mixture of Experts (MoE)** | 线性层权重拆成稀疏专家，路由器每前向激活子集 |
| **KV cache** | 存每个 token 的 K/V 张量，避免重算注意力（二次→线性） |
| **Context window** | 模型单请求能处理+生成的总 token 数 |
| **Chat template** | 模型特有的消息格式化（角色、分隔符、起止 token） |
| **Tokenizer / Vocabulary** | 字符串↔token 映射 / token 全集（通常 10 万+） |
| **Logits** | 每次 decode 前向生成的非归一化概率向量（每词表 token 一个） |

## 推理的两阶段

| 术语 | 定义 |
|---|---|
| **Prefill** | compute-bound 阶段，处理输入序列、构建 KV cache |
| **Decode** | memory-bound 阶段，自回归循环每次前向出一个 token |
| **Input/Output sequence** | 请求提供的 token / 模型生成的 token |
| **ISL / OSL** | 输入序列长度 / 输出序列长度 |
| **Autoregressive token generation** | 每个 token 依赖每个前序 token 的迭代生成（分 prefill + decode） |

## 瓶颈与性能分析

| 术语 | 定义 |
|---|---|
| **Compute-bound / Memory-bound** | 受 FLOPS 限制 / 受内存带宽限制 |
| **Arithmetic intensity** | 算法每移动一字节做的运算次数 |
| **Ops:byte ratio** | GPU 在给定精度下"峰值算力 ÷ 内存带宽" |
| **Roofline model** | 画算术强度 + 带宽/算力天花板，判断优化内存还是算力 |
| **FLOPS** | 每秒浮点运算次数（通常测 Tensor Core） |
| **Bandwidth** | 内存/互联每秒通过的数据量 |
| **Benchmark (performance) / (intelligence)** | 测延迟吞吐 / 测答对率 |
| **Baselines** | 优化前记录的初始测量，用于归因 |

## 硬件

| 术语 | 定义 |
|---|---|
| **GPU / SM / Core** | 图形处理器 / 流多处理器 / 计算单元 |
| **Tensor Core** | 专门做混合精度 MMA 的硬件单元，推理最重要 |
| **CUDA Core / SFU** | 标量算术单元 / 加速 sin/cos/log 的专用单元 |
| **VRAM / HBM** | 片上显存 / 高带宽内存（HBM3/3e/4） |
| **L0/L1/L2 cache** | 片上缓存层级（指令/共享/全局） |
| **NVLink / NVSwitch / InfiniBand** | GPU 一对一 / 节点内 all-to-all / 节点间互联 |
| **MIG** | 把大 GPU 切成最多 7 个算力切片 |
| **Node / NVL72** | 8 GPU 单元 / 72 GPU 全机架系统 |
| **Grace / Vera CPU** | NVIDIA ARM CPU，高带宽 CPU-GPU 互联 |

## 软件

| 术语 | 定义 |
|---|---|
| **CUDA** | NVIDIA 的 GPU 编程模型与平台 |
| **CUDA kernel / driver / runtime / graph** | 并行函数 / 低层接口 / 开发 API / kernel DAG |
| **cuBLAS / cuDNN / CUTLASS / CuTe / FlashInfer** | 线性代数库 / 神经网络原语 / GEMM 模板库 / tiled tensor 抽象 / LLM kernel 库 |
| **GEMM** | 通用矩阵乘，推理最常用操作 |
| **DeepGEMM** | DeepSeek 的 FP8 GEMM kernel 库 |
| **Kernel fusion** | 多个 kernel 合成一个，避免内存往返 |
| **FlashAttention** | 最小化内存流量的优化注意力 kernel 系列 |
| **PagedAttention** | KV cache 分页存储，减少碎片 |
| **vLLM / SGLang / TensorRT-LLM** | 三大推理引擎 |
| **NVIDIA Dynamo** | 分布式服务平台（KV 复用、拆解、多节点编排） |
| **NIM** | NVIDIA 预打包的容器化微服务 |
| **torch.compile** | 针对特定 GPU 的图捕获 + kernel 选择/融合 |

## 量化

| 术语 | 定义 |
|---|---|
| **FP16 / BF16 / FP8 / FP4** | 16/8/4 位浮点格式 |
| **INT8 / INT4** | 8/4 位整数格式 |
| **Microscaling formats (MXFP8/MXFP4/NVFP4)** | 小块 scale factor 的浮点格式 |
| **Dynamic range / Granularity** | 能表示的值范围 / 量化粒度 |
| **Scale factor** | 把低精度值映射回原格式的乘数 |
| **PTQ / QAT** | 训练后量化 / 量化感知训练 |
| **Weights-only quantization** | 只量化线性层权重，最保守 |

## 五大优化技术

| 术语 | 定义 |
|---|---|
| **Speculative decoding** | 生成并验证 draft token，一次前向多出 token |
| **EAGLE / Medusa / N-gram / Lookahead** | 四种投机算法 |
| **Prefix caching** | 复用共享前缀的 KV cache |
| **Continuous batching (in-flight)** | token 级交织请求 |
| **Tensor / Expert / Pipeline Parallelism** | 切张量 / 切专家 / 切层 |
| **Context Parallelism (CP)** | 复制权重、切注意力上下文（视频用） |
| **Disaggregation** | prefill/decode 拆到独立引擎 |
| **Chunked prefill** | 长输入分块，与 decode 交错 |

## 生产

| 术语 | 定义 |
|---|---|
| **Autoscaling** | 按流量/利用率自动增减副本 |
| **Cold start** | 副本从零到首次成功响应的时间 |
| **Scale to zero** | 空闲缩到 0 副本，按需拉起 |
| **Blue-green / Canary deployment** | 双环境切换 / 逐步切流量 |
| **Active-active / Active-passive** | 多区域同时服务 / 热备待命 |
| **Shadow traffic** | 把真实生产请求镜像到候选部署 |
| **SLA / SLO** | 服务协议承诺 / 内部目标 |

## 度量指标

| 术语 | 定义 |
|---|---|
| **TTFT / TTFB** | 首 token 时间 / 首字节时间 |
| **TPS / ITL** | token 每秒 / token 间隔 |
| **Perceived TPS / Total TPS** | 每用户 / 服务整体 |
| **RTF** | 实时因子（ASR 转写速度） |
| **Latency percentiles (P50/P90/P99)** | 延迟百分位 |


---

## 阅读导航与关联

- [Inference Engineering 阅读目录](/deployment/ie-index)
