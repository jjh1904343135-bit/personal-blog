---
title: Chapter 4：Software（软件）
description: 从 CUDA、PyTorch 到三大推理引擎，软件怎么贴合硬件。
date: 2026-12-30
category: 部署
tags:
  - 精读
  - Inference-Engineering
  - 推理
  - 部署
  - 面试
  - 推理框架
readingTime: 约 21 分钟
---

# Chapter 4：Software（软件）

> 出处：*Inference Engineering* 第 4 章，书 p95–117

---

## 这一章要回答什么问题

前两章我们建立了两个"硬件事实"：

1. **Ch2**：decode 是 memory-bound——推理最怕的不是算不动，而是**等数据从内存过来**；
2. **Ch3**：GPU 是分层硬件——片上 SRAM（L1/L2）快但小，显存 DRAM 慢但大。

现在问题来了：**软件该怎么写，才能贴合这两个硬件事实？**

这一章就回答这个问题。它讲推理的软件栈，从底层到上层，抽象层次递增：

```
CUDA（直接操控 GPU）→ 框架（PyTorch）→ 推理引擎（vLLM/SGLang/TensorRT-LLM）→ Dynamo（分布式编排）
```

先记住这个栈的意义：

> **越往底层，控制越多、性能上限越高，但门槛也越高**；越往上层，越省事、越通用，但离硬件越远。

大多数推理工程师工作在上层（配置引擎、跨卡编排），但**必须对相邻层有清晰的心智模型**，才能在出问题时知道"该下沉到哪里"。

还有一个重要的行业背景：**软件迭代远比硬件快**。硬件一年甚至两年才出一代，但一个新开源模型发布当天，整个生态（框架、引擎）要在一夜之间跟上支持——所以推理工程师常常要用 **nightly build（夜间构建的预发布版）** 才能 day-0 跑新模型。这也是为什么软件层有这么多玩家、变化这么快。

---

## 4.1 CUDA：直接和 GPU 对话

### 4.1.1 CUDA 是什么

CUDA 是 NVIDIA 的**专有计算平台 + 编程模型**，是"怎么写代码让 NVIDIA GPU 跑并行任务"这件事的基础。

**它不是一个编程语言**，而是一套平台。拆成四个组件：

| 组件 | 作用 |
|---|---|
| **CUDA kernel** | 一个在 GPU 上并行执行的用户自定义函数 |
| **CUDA graph** | 由多个 kernel 和其他 GPU 操作组成的 DAG（有向无环图），用于优化重复执行的流程 |
| **CUDA driver** | 应用和 GPU 硬件之间的低层接口，管理内存和执行 |
| **CUDA runtime** | 面向开发者的 API，用于启动 kernel、管理内存 |

> 关键理解：**kernel = 跑在 GPU 上的一段并行代码**。看到"CUDA kernel"这个词，直接替换成"写给 NVIDIA GPU 的一段代码"就对了。CUDA 程序一般用 C++ 写，再由编译器（如 `nvcc`）拆成 CPU 代码和 GPU 代码两部分。

### 4.1.2 一个 CUDA kernel 长什么样

![图 4.1 CUDA kernel 示例：把数组每个元素翻倍](/images/notes/inference-engineering/fig4_1_cuda_kernel.png)

> **读图引导**：这张图是 CUDA kernel 的"Hello World"——一个把长度为 n 的数组每个元素翻倍的函数。**看点是它的执行方式**：同样的"翻倍"操作，在 CPU 上要按顺序一个元素一个元素地算（线性时间），在 GPU 上却是**成千上万个元素同时算**。**为什么这个例子被放在最前面**：它揭示了 GPU 编程的本质——不是"更快的 CPU"，而是"同一份简单操作，铺到海量数据上并行做"。这和第 3 章"GPU 是吞吐机器"完全呼应。

### 4.1.3 写 kernel 不用从零开始：现成的 kernel 库

写 CUDA kernel ≠ 从零造轮子。有几十年的先例可以搭：

- **BLAS**（Basic Linear Algebra Subprograms）：1970 年代为 Fortran 定的一套线性代数操作规范（点积、矩阵乘等）。
- **cuBLAS**：BLAS 的 CUDA 实现，提供现成的线性代数 kernel。
- **cuDNN**：面向深度神经网络的 kernel 原语库。
- **CUTLASS**：写高性能 kernel 的模板库（FlashAttention 3 就用了它）。
- **CuTe**：为 tiled tensor（分块张量）操作提供抽象的模板库。
- **FlashInfer**：专门为 LLM 推理优化的 kernel 库（含各种优化注意力 kernel、融合采样函数）。

其中最关键的一个名词是 **GEMM（General Matrix-Matrix Multiplication，通用矩阵乘）**——它是 BLAS 里推理最常用的操作，**模型的每个线性层都在做矩阵乘**。cuBLAS 提供了强力的 GEMM 起点。

### 4.1.4 Kernel 选择：为什么 kernel 和硬件深度绑定

大多数推理工程师**一辈子都不需要自己写 kernel**，但**选择 kernel**（从一堆现成选项里挑最好的那个）是优化的重要一环。

为什么 kernel 要选？因为 **kernel 高度绑定特定硬件**：

- kernel 里常常**写死**内存带宽、Tensor Core 的数量和布局；
- 为 H100 写的 kernel，拿到 B200 上很可能**无法发挥**新架构的性能；
- 反过来，为 B200 写的 kernel 可能**不兼容**上一代 Hopper。

所以每代 GPU 换代时，"把手写 kernel 移植到新架构上跑出最优性能"都是巨大的工程量。这也是为什么 FlashAttention 为 H100 写的代码和为 B200 写的代码是**不同的两份**。

一个经典案例：DeepSeek 发布 DeepSeek-V3 时，同时发布了 **DeepGEMM**——专门为 Hopper 架构优化的 FP8 GEMM kernel。你可以把它作为插件插进推理流程，加速特定维度矩阵的乘法。**但要小心兼容性**：如果升级到 B200，就得换回 cuBLAS、等 DeepGEMM 出 Blackwell 版、或者自己移植。

> 心法：**大部分 kernel 选择是自动的**（PyTorch、TensorRT-LLM 的编译步骤里都有自动 kernel 选择），只有对最关键的几个算法（如 GEMM、注意力），才值得手动挑 kernel 榨性能。

### 4.1.5 Kernel Fusion：本章的"命门"（软件贴合硬件的核心手段）

这是本章最重要的一节，因为它**直接回答了 Ch2 和 Ch3 埋下的两个硬件事实**。

**先回忆那两个事实**：

1. decode 是 memory-bound（Ch2）——推理卡在"等数据从内存过来"；
2. GPU 有片内 SRAM（快小）和显存 DRAM（慢大）的分层（Ch3）。

**问题**：两个 kernel 背靠背跑同一份数据，会产生浪费的读写。看这个例子——先 `multiply_by_2`，再 `multiply_by_3`：

```
1. 读 [1,2,3] → 2. 乘 2 → 3. 写 [2,4,6] → 4. 读 [2,4,6] → 5. 乘 3 → 6. 写 [6,12,18]
```

**第 3、4 步是一次完全没必要的内存往返**：把中间结果写回内存（DRAM），马上又读出来。

![图 4.2 Kernel fusion 减少 GPU 内存与计算之间的读写](/images/notes/inference-engineering/fig4_2_kernel_fusion.png)

> **读图引导**：这张图对比"未融合"和"融合"两种情况。**看点**：左边两个 kernel 各做一次"读内存→算→写内存"，中间多了一次往返；右边融合成一个 `multiply_by_6`，只读一次、写一次。**为什么这是"命门"而非"锦上添花"**：回到 Ch2 的结论——decode 是 memory-bound，卡的就是内存带宽。而带宽的浪费，主要来自这种"不必要的读写"。kernel fusion 直接消灭多余读写，等于**直接给瓶颈松绑**。这就是为什么 FlashAttention 能让长序列推理从"跑不动"变成"跑得动"。

**Kernel fusion = 把两个 kernel 合成一个**，省掉中间往返：

```
1. 读 [1,2,3] → 2. 乘 6 → 3. 写 [6,12,18]
```

**fusion 可以自动，也可以手动**：

- 编译器能识别简单的融合机会（如两个连续乘常数）自动做；
- 但 FlashAttention 这种复杂算法，必须**手写融合 kernel**，再作为插件接入推理。

> **这里把整本书串起来了**：Ch2 证明了"decode 卡带宽" → Ch3 揭示了"片内 SRAM 快、显存 DRAM 慢" → Ch4 的 kernel fusion 就是"让中间结果留在片内 SRAM 里算完，别反复进出显存"。FlashAttention 的实质，就是把注意力里所有中间矩阵（S、P）的读写全部融合掉。**三个章节是一条完整的因果链。**

---

## 4.2 深度学习框架（PyTorch）

### 4.2.1 PyTorch：为什么它是行业标准

PyTorch 是一个描述张量操作的 Python 包，起源于 Meta，现属 Linux 基金会。它是生成式 AI 训练和推理的**事实标准**。

**它为什么这么强**——同时服务两个场景：

- **训练**：`autograd` 模块自动对任何可微函数算梯度。你定义计算图，就得到梯度去训练。
- **推理**：内置函数 + 自动性能优化 + 需要时的手动控制，三者的平衡很好。

**从训练到推理的关键一步是编译**：`torch.compile` 针对特定 GPU 做**自动 kernel 选择 + kernel 融合**，确保最优性能。

但 `torch.compile` 有一个**明确的局限**：它**不能融合插件 kernel**（DeepGEMM、FlashAttention、自定义 kernel）。这限制了它在 LLM 推理上的用途——因为 LLM 推理里大多数 kernel 恰恰是这些自定义的。不过它对**少见架构**和**长串轻量 kernel**的编译优化很有用。

![图 4.3 PyTorch 里的一个基础神经网络](/images/notes/inference-engineering/fig4_3_pytorch_nn.png)

> **读图引导**：这张图是 PyTorch 官方文档的基础神经网络示例。**看点**：你会认出第 2 章讲过的 `Linear` 层和 `ReLU` 激活函数——它们就是神经网络的积木。**为什么放这张图**：它说明 PyTorch 的价值在于"用 Python 就能写出高性能的推理代码（CPU/GPU 通吃），需要时再下沉到 CUDA 插 kernel"。大多数推理工程师是在这个抽象层工作的。

### 4.2.2 模型文件格式：safetensors vs ONNX

**safetensors**（Hugging Face 创建）是序列化模型权重的**主导格式**。它的"safe"体现在：不像通用格式（如 `bin`）在反序列化时可能执行任意 Python 代码，safetensors **只存张量数据、不存可执行代码**——所以加载是安全的。

它还有一个性能优势：**memory mapping（内存映射）**。生成式模型动辄几百 GB 权重，拆成几十个 safetensors 文件。memory mapping 让文件能**不分配全部内存就加载**，加载更快也更安全。

**ONNX**（Open Neural Network Exchange）是另一种主流格式：它不仅存权重，还**把执行图一起打包**。区别在于：

- safetensors：权重和架构**分离**（架构在代码里）；
- ONNX：权重 + 执行图**打包在一起**，高度可移植。

### 4.2.3 ONNX Runtime 与 TensorRT：两个推理运行时

两者都是高性能推理运行时，PyTorch 模型可以导出成 ONNX，再由它们执行或编译。

| | ONNX Runtime | TensorRT |
|---|---|---|
| 归属 | 开源，Linux 基金会 | NVIDIA（部分闭源） |
| 集成 | PyTorch 一等公民导出器 | 经 Torch-TensorRT 集成 |
| 硬件 | 支持多种 GPU | 仅 NVIDIA GPU |

**为什么不是万能**：导出过程对 PyTorch 的数据结构、类型、操作**不是全支持**。复杂模型（如 DeepSeek V3 的 MLA 多头潜注意力）就很难导出。

**行业正在分化**：越来越多的人**跳过中间表示**（ONNX），直接从 PyTorch 到 vLLM/TensorRT-LLM，权重只存 safetensors。两条路线各有取舍——手写 PyTorch 代码要控制力，预构建引擎要省事。

### 4.2.4 Transformers 和 Diffusers：参考实现，不是生产

Hugging Face 的 `transformers` 和 `diffusers` 库**不是为大规模生产推理设计的**，它们是**参考实现**，供工程师学习、适配。

它们仍然有用：模型自带的 `config.json` 包含关键信息；下载权重等工具函数广泛使用。但**生产环境要么直接写 PyTorch 编译，要么用生产级推理引擎**。

---

## 4.3 推理引擎（三巨头）

三个竞争的推理引擎：**vLLM、SGLang、TensorRT-LLM**。它们对 LLM 提供开箱即用的性能，对相似架构的其他模态也适用（第 6 章）。

先看一张总表：

| 引擎 | 性能 | 易用性 | 模型支持 | 硬件 | 许可证 |
|---|---|---|---|---|---|
| **vLLM** | 好 | 易 | 最广 | GPU/TPU | Apache 2.0 |
| **SGLang** | 好 | 易 | 广 | NVIDIA/AMD | Apache 2.0 |
| **TensorRT-LLM** | **最好** | 难 | 一些 | 仅 NVIDIA | Apache 2.0 |

> 心法：**vLLM 和 SGLang 是更通用、易上手、day-0 支持更多模型的工具；TensorRT-LLM 学习曲线陡，但通常能达到最佳性能。** 三个都支持核心优化技术（量化、投机解码、前缀缓存、并行、拆解），也都支持 continuous batching（连续批处理）。

### 4.3.1 vLLM：市场份额之王

- 2023 年夏发布，三者中最早（UC Berkeley 创建，现属 PyTorch 项目 / Linux 基金会）。
- GitHub star 数是 SGLang 和 TensorRT-LLM 之和的两倍。
- **最大卖点是广支持**：硬件最多（NVIDIA/AMD/Intel GPU + Google TPU）、模型架构最多，几乎所有开源 LLM day-0 集成。
- 经 vLLM Omni 支持多模态（图像/音频/视频）。

![图 4.4 vLLM 在 8 卡上的推理示例](/images/notes/inference-engineering/fig4_4_vllm.png)

> **读图引导**：这张图是 vLLM 的启动命令示例。**看点**：配置通过 `vllm serve` 命令的 flag 传入，简单直接。**为什么 vLLM 上手快**：pip 就能装，官方 Docker 镜像预打包好依赖。它的取舍是"广而稳"，性能虽不如 TensorRT-LLM 极致，但几乎什么都能跑。

**什么时候用 vLLM**：想快速起一个几乎任何开源模型都能跑的、开箱即用性能不错的服务；跑 Omni 多模态模型；用小/旧 GPU（TensorRT-LLM 无优势）。

### 4.3.2 SGLang：大 MoE 高吞吐 + 前后端分离

- 2023 年 12 月发布，随 DeepSeek/Qwen 等中文开源模型崛起，是 xAI 的推理引擎。
- **独特卖点：前端语言灵活 + 后端 runtime 快**——可以挑引擎的单个组件深度定制，而不必重写其他部分。
- 与 DeepSeek/Qwen/Kimi/Z AI 紧密合作，对新架构（如 DeepSeek 的 MLA）支持极快。
- 重金投入**大规模 MoE 的多节点部署**（如 GB200 NVL72），为高吞吐提供极高性价比。
- SGLang Diffusion 支持图像/视频生成。

![图 4.5 SGLang 在 8 卡上的推理示例](/images/notes/inference-engineering/fig4_5_sglang.png)

> **读图引导**：这张图是 SGLang 的启动命令示例（`sglang.launch_server`）。**看点**：和 vLLM 一样用 flag 配置，但 SGLang 的特色在于**组件级可替换**——你想深度定制某个部分，不用推倒重来。**为什么这对大 MoE 重要**：像 DeepSeek 这种新架构，谁先支持谁就有先发优势，SGLang 靠与实验室的紧密协作抢到了 day-0 支持。

**什么时候用 SGLang**：跑大 MoE 模型（DeepSeek/Kimi）要好的开箱吞吐；要推理引擎跑图像/视频；想要深度定制。

### 4.3.3 TensorRT-LLM：极致性能

- NVIDIA 的开源推理引擎，三者中性能最高、对专家用户最灵活。
- **命名警告**：有两个大版本，只有旧版和 TensorRT 真正相关：
  - **V0（0.X.Y）**：TensorRT 的插件；
  - **V1（1.X.Y）**：基于 PyTorch 的独立包，不依赖 TensorRT（2025 夏发布）。

![图 4.6 TensorRT-LLM 在 8 卡上的推理示例](/images/notes/inference-engineering/fig4_6_trtllm.png)

> **读图引导**：这张图是 TensorRT-LLM 的启动示例。**看点**：除了 flag，还要求一个 `config.yaml` 文件做深度定制——这正是它"灵活但难"的体现。**为什么它最快**：它能拿到 NVIDIA 工程师写的、针对 Hopper/Blackwell 的**手写闭源 kernel**，以及 NVFP4 这类 NVIDIA 专属格式。约束（NVIDIA 硬件专属）换来性能——这又是"约束越多性能越好"的实例。

**什么时候用 TensorRT-LLM**：在 Hopper 或更新 GPU 上跑支持良好的架构；愿意多花工程换取最佳性能；计划用 NVIDIA Dynamo 且要深度集成。

---

## 4.4 NVIDIA Dynamo：为大流量而生的分布式编排

Dynamo 是 NVIDIA 2025 年 3 月 GTC 发布的**分布式模型服务系统**。它**不是**又一个引擎，而是**以三大引擎为后端、在其上提供编排层**。

它支持三大关键模型性能技术（第 5 章详讲）：
1. **KV cache 复用**：请求间保留 KV 信息，按前缀匹配路由；
2. **Disaggregation（拆解）**：prefill 和 decode 拆到独立优化的引擎，独立扩缩；
3. **多节点并行**：单副本用两个以上节点，通常配 Expert Parallelism。

**为什么 Dynamo 是"为规模而生"**：它的分布式 KV 路由、拆解、多节点并行，能实时调整配置应对流量波动（如用 SLA 规划器，按用户定义的 TTFT/TPS 约束自动扩缩 prefill/decode worker）。它擅长服务万亿参数级模型（如 Kimi）给大量并发用户。

> 但**很多部署不需要 Dynamo 的复杂度**。除非流量大到拆解和 KV 路由有意义，否则 Dynamo 是额外的负担。这时候直接用推理引擎就行。

---

## 4.5 基准测试与剖析：你怎么知道优化有效

### 4.5.1 基准测试（Benchmarking）

没有精确的基准，你就无法知道自己做的优化到底有没有用。**高质量基准要尽量模拟真实**。

**最理想的是 shadowing（影子流量）**：把真实生产请求复制到测试系统上跑，既不影响原请求，又能测出真实性能。

如果不能 shadow，就要模拟，且要在多个维度上匹配生产负载：
- **序列长度**：输入序列长度（ISL）和输出序列长度（OSL）决定 TTFT 和内存占用；
- **流量量级与模式**：并发请求数决定批处理和服务器负载，要加 jitter（抖动）模拟真实；
- **请求内容**：真实的 prompt 影响 cache 命中率和 draft token 接受率；
- **输入参数**：temperature、reasoning effort 等要设成预期生产值。

**常用工具**：
- **SGLang Genai-bench**：SGLang 团队的 CLI + dashboard，可基准任何推理框架；
- **NVIDIA GenAI-Perf**：客户端工具，测多变的流量；
- **Locust**：开源负载测试工具（非 AI 专用），可模拟百万级并发用户。

> 心法：**如果你针对错误输入把基准跑到满分，生产表现一定不如预期**。基准要贴近真实，且要**一致**——多跑几次取平均，别被离群值带偏。**一次只改一个变量。**

### 4.5.2 剖析（Profiling）：Benchmark 告诉你"表现如何"，Profiling 告诉你"为什么"

![图 4.7 kernel profiler 显示每个操作耗时，暴露瓶颈](/images/notes/inference-engineering/fig4_7_profiler.png)

> **读图引导**：这张图是一个 kernel profiler 的输出。**看点是"每个操作耗时被拆开"**：不像 benchmark 只给一个总分（如 P90 TTFT = 350ms），profiler 展示这 350ms 里每一毫秒花在哪。**为什么 profiling 是"深一层的基准"**：benchmark 说"慢了"，profiler 说"慢在哪个操作"——这才是能指导优化的信息。

大多数推理工程师**日常不需要 profiling**（用 TensorRT-LLM 这类高性能工具时，工作流就是"配置→跑分"循环）。但如果你在给 vLLM/SGLang 做贡献、自己用 PyTorch 写推理服务、或做视频生成这类前沿模态，profiling 就是必备工具。

**Profiling 工具**：
- **PyTorch Profiler**：易用，捕获 CPU 时间/GPU 时间/内存占用的逐步指标；
- **NVIDIA Nsight Systems（NSys）**：功能强但复杂，跨多 GPU 及互联做系统级分析；
- **NVIDIA Nsight Compute（NCU）**：深入分析单个 CUDA kernel 的算力和内存使用。

---

## 本章要点回顾（把这一章串起来）

1. **软件栈是"抽象 vs 控制"的阶梯**：CUDA 最底层（控制最强、门槛最高）→ 框架 → 引擎 → Dynamo（最省事、最通用）。多数人在上层工作，但要懂相邻层。
2. **kernel 和硬件深度绑定**：为 H100 写的 kernel 到 B200 可能失效。这是"约束换性能"的又一体现。
3. **kernel fusion 是贴合硬件瓶颈的核心手段**（本章命门）：decode 是 memory-bound（Ch2）+ 片内 SRAM 快、显存慢（Ch3）→ fusion 让中间结果留在片内、消灭多余读写、给瓶颈松绑。FlashAttention 是极致案例。
4. **safetensors 的"安全"是字面意思**：只存张量不存代码，反序列化不会执行任意代码；memory mapping 让它快。
5. **三大引擎的取舍**：vLLM 广而稳、SGLang 快而活（大 MoE）、TensorRT-LLM 极致但难（NVIDIA 专属）。按"约束越多性能越好"选。
6. **Dynamo 为规模而生**：不是引擎，是引擎之上的编排层；流量不够大就是负担。
7. **Benchmark 答"表现如何"，Profiling 答"为什么"**：前者给分数，后者给优化方向。

> 下一章（Chapter 5：技术）是全书精华——量化、投机、缓存、并行、拆解五大技术。它们每一招，都是针对前四章建立的两个事实（prefill compute-bound / decode memory-bound）的"对症下药"。你会看到：量化和投机是"给 decode 的 memory-bound 松绑"，并行和拆解是"按瓶颈把工作分给合适的硬件"。


---

## 阅读导航与关联

- [Inference Engineering 阅读目录](/deployment/ie-index)
