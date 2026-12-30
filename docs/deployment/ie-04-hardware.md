---
title: Chapter 3：Hardware（硬件）
description: GPU 架构、带宽阶梯、互联和代际，以及怎么按瓶颈选卡。
date: 2026-12-30
category: 部署
tags:
  - 精读
  - Inference-Engineering
  - 推理
  - 部署
  - 面试
  - GPU
readingTime: 约 15 分钟
---

# Chapter 3：Hardware（硬件）

> 出处：*Inference Engineering* 第 3 章，书 p73–94

---

## 这一章要回答什么问题

上一章（Ch2）我们用数学严格证明了一个结论：

> **prefill 是 compute-bound（卡算力），decode 是 memory-bound（卡带宽）。**

现在问题来了：**既然知道了瓶颈，该用什么硬件去匹配它？**

这一章就回答这个问题。它讲 GPU 是怎么设计的、各代有什么差别、多块 GPU 怎么连起来，最后落到一句选卡口诀和一张"带宽阶梯"图——这两样东西，直接决定了第 5 章"并行策略"该怎么选。

先记住这条贯穿本章的主线：

> **硬件的一切设计，都是在"算力"和"带宽"这两个资源之间做权衡。** 你选硬件，本质就是选"把哪个资源多给一点"。

---

## 3.1 为什么是 GPU：吞吐机器

CPU 擅长复杂的顺序执行（一个任务做得又快又聪明）；GPU 擅长**对成千上万份独立数据做同一个操作**（海量任务同时做）。

推理的本质是什么？是一连串**向量和矩阵乘法**。矩阵乘正是"对大量独立数据做同一操作"的典型——所以 GPU 是推理的天然搭档。

> 一句话：CPU 是"一个快脑子"，GPU 是"一万个普通脑子"。推理要的是后者。

三种 GPU 类型（按部署规模分）：

| 类型 | 例子 | 用途 |
|---|---|---|
| Datacenter（数据中心） | B200 | 大规模推理主力 |
| Workstation（工作站） | RTX Pro 6000 | 专业工作流 |
| Personal（个人） | RTX 5090 | 日常使用 |

大规模推理用**数据中心 GPU**，它们不止单卡最强，更重要的是有**高带宽 GPU 间互联**、标准化配置、全球百万级可用。

数据中心 GPU 有三种部署模式：**Cloud**（租云，AWS/GCP 或 Coreweave/Nebius）、**On-premise**（自购自装）、**Air-gapped**（本地+物理隔离）。大多数工程师用云。

---

## 3.2 GPU 架构：两个资源的物理实现

### 3.2.1 Compute（算力）——SM 和三类计算单元

GPU 的计算单元叫 **Streaming Multiprocessor（SM，流多处理器）**，每个 SM 里有多类 core。三类计算单元各司其职：

| 单元 | 干什么 | 在推理里的角色 |
|---|---|---|
| **CUDA Core** | 对标量（单个数字）操作 | 一般运算 |
| **Tensor Core** | 对向量/矩阵操作 | **推理主力**，负责 MMA |
| **SFU** | 加速 sin/cos/log | softmax 靠它 |

**MMA（Matrix Multiply Accumulate，矩阵乘累加）** 是推理的基础指令：矩阵 A × 矩阵 B + 矩阵 C → 矩阵 D。Tensor Core 就是专门干这个的硬件。

GPU 有成千上万个线程并发，能在单时钟周期内切换任务——这是它"吞吐"的物理基础。

**看 spec 的两个坑（选卡必知）**：

1. **Dense vs Sparse（稠密 vs 稀疏）**：稀疏（2:4 结构化，50% 值为 0）的 FLOPS 常是稠密的两倍，因为 Tensor Core 能跳过乘 0。但**默认推理是 dense**——别被稀疏数字骗了。

2. **精度减半，FLOPS 翻倍**：16-bit 能跑 1 petaFLOPS 的卡，8-bit 能跑 2 petaFLOPS。所以**比较卡必须在同一精度下比**，否则数字没有意义。

> 这两个坑的背后，是 Ch2 的结论在起作用：prefill 是 compute-bound，所以它关心"这张卡在低精度下能跑多少 FLOPS"——精度越低 FLOPS 越高，但这是用第 5 章要讲的"量化风险"换来的。

### 3.2.2 Memory（内存）——VRAM 和缓存层级

GPU 有高速板载内存叫 **VRAM**（"V" 是 video，历史遗留，GPU 原本是显卡）。今天 VRAM 用 **HBM**（High-Bandwidth Memory，高带宽内存），分 HBM3、HBM3e、HBM4 几代。

**两种内存的根本区别（这是理解后面一切优化的关键）**：

| | DRAM | SRAM |
|---|---|---|
| 全称 | 动态 RAM | 静态 RAM |
| 位置 | 片外 | 片上 |
| 速度 | 慢 | 快（贵） |
| 容量 | GB 级 | KB/MB 级 |

VRAM 是 DRAM。GPU 片上还有 SRAM，就是三级缓存：

- **L0**：单个 Tensor Core 的指令缓存；
- **L1**：每个 SM 的共享内存；
- **L2**：跨 SM 的全局缓存。

![图 3.2 GPU 内部：多个 SM，每个 SM 含多个 Tensor Core，L1 在 SM 内、L2 共享](/images/notes/inference-engineering/fig3_2_gpu_sm.png)

> **读图引导**：这张图讲 GPU 的物理结构。**看点是缓存层级**：L1 在**每个 SM 内部**（快、小），L2 是**所有 SM 共享**（慢、大）。**为什么这个层级是后面一切优化的前提**：还记得 Ch2 说的"decode 是 memory-bound"吗？解决它的核心思路（第 4 章 kernel fusion、FlashAttention）就是**把中间结果留在片上 SRAM 里算完，而不是反复写回显存 DRAM**。理解了 L1/L2/显存的速度差，你才能理解为什么"少一次内存往返"这么值钱。

**一条显存经验法则**：VRAM 要装下模型权重 + **至少 50% 余量**给 KV cache（长上下文、高 batch、视频模型要更多）。不够 → **OOM（Out of Memory，显存不足）**。

### 3.2.3 两个资源如何对应两个阶段（把 Ch2 的结论落地）

现在我们把 Ch2 的结论，和这一章的硬件对应起来：

- **prefill 是 compute-bound** → 要 FLOPS 高的卡 → **选算力强的卡**；
- **decode 是 memory-bound** → 要带宽高的卡 → **选带宽强的卡**。

一个绝佳的例子是 **H100 vs H200**：

| GPU | FP8 算力（dense） | 显存 | 带宽 |
|---|---|---|---|
| H100 | 1979 teraFLOPS | 80 GB | 3.35 TB/s |
| H200 | 1979 teraFLOPS | 141 GB | **4.8 TB/s** |

两张卡**算力完全一样**，但 H200 的带宽比 H100 高 43%。所以：

- 如果你的瓶颈是 decode（memory-bound）——几乎所有聊天/代码补全场景——**H200 更划算**，因为它更快地喂数据；
- 如果你的瓶颈是 prefill（compute-bound）——长输入、大量并发的场景——两者 FLOPS 相同，选便宜的。

> **这就是"选卡口诀"的完整逻辑**：不是"越贵越好"，而是"匹配你的瓶颈"。Ch2 的结论，到这里变成了可以落地的采购决策。

---

## 3.3 GPU 架构代际：为什么每一代都在变

GPU 命名规则：**字母 = 架构代**（用科学家命名），**数字 = 代内型号**（越大越强越贵）。每 1–2 年一代新架构。

### 各代关键特性（为什么每一代都在"降精度 + 提带宽"）

| 架构 | 命名来源 | 年份 | 关键特性 |
|---|---|---|---|
| Hopper | Grace Hopper | 2022 | **FP8**、异步传输 |
| Ada Lovelace | Ada Lovelace | 2022 | 图形导向，**无 NVLink** |
| Blackwell | David Blackwell | 2024 | **FP4**、microscaling 格式 |
| Rubin | Vera Rubin | 2026（将） | **HBM4**、CPX 芯片 |

**看出规律了吗？** 每一代都在做两件事：

1. **降精度**：Hopper 引入 FP8（Tensor Core 比 FP16 快两倍），Blackwell 再降到 FP4——因为 Ch2 说了"精度减半 FLOPS 翻倍"，而 prefill 是 compute-bound，越低精度越快。
2. **提带宽**：Blackwell 到 8 TB/s，Rubin 用 HBM4——因为 Ch2 说了 decode 是 memory-bound，带宽越高 decode 越快。

**整个 GPU 的演进史，就是在同时给"算力"和"带宽"两个瓶颈松绑**——完全对应 Ch2 的两个铁律。这不是巧合，而是硬件厂商早就看懂了同一个道理。

### 各代详细说明

**Hopper（H100/H200）**：2022 年首发。核心贡献是 **FP8**——8-bit 浮点格式，Tensor Core 比 FP16 快两倍，移动 FP8 数据也省一半带宽。还有异步传输特性，FlashAttention 3 就利用了它。H100/H200 是最广泛使用的推理加速器——新到有性能，又老到生态成熟、kernel 高度优化。

**Ada Lovelace（L4/L40）**：和 Hopper 同期，但**图形导向**，关键缺陷是**不支持 NVLink**（GPU 间高速互联）。这意味着它**不能高效多卡并行**——只能单卡用，或用低效的 Pipeline Parallelism。L4 适合小模型（embedding、视觉），L40 对推理不划算（不如用 MIG 切 H100，见 3.5 节）。

**Blackwell（B200/B300）**：2024 年首发，**当前推理黄金标准**。核心贡献是 **FP4** + microscaling 格式（MXFP8/MXFP4/NVFP4）——这些格式用"超细粒度"补回低精度的质量损失（第 5 章量化会细讲）。FlashAttention 4 依赖它的异步流水线。

| GPU | FP8 算力 | 显存 | 带宽 |
|---|---|---|---|
| B200 | ~5 petaFLOPS | 192 GB | 最高 8 TB/s |
| B300 | ~5 petaFLOPS | 288 GB | 最高 8 TB/s |

**Rubin（2026 即将）**：HBM4 提升 decode（memory-bound 受益）；新的 **CPX** 芯片专攻 prefill（compute-bound 受益）。注意——**一代架构里同时为两个瓶颈分别做了硬件**，这正是 Ch2 结论的又一印证。

> 一个小提醒：新架构发布后，软件支持要一年左右才完全成熟。选新硬件时，先跑真实基准，别急着追新。

### Grace 和 Vera CPU

NVIDIA 也有自己的 ARM CPU（**Grace**），和 GPU 组成 superchip（GH200、GB200）。关键在 **CPU-GPU 间的 NVLink-C2C 互联**（最高 900 GB/s 双向），比 PCIe 快数倍。

**为什么这个 CPU 对推理重要？** 有些推理需要把 LoRA 权重、KV cache **offload 到 CPU 内存**（CPU 内存比 GPU 显存大得多）。Grace 让这个 offload 快很多。Rubin 时代由 **Vera** CPU 接替。

---

## 3.4 实例：GPU 怎么打包卖给你

**实例（instance）** 是云上 GPU 分配的最小单位（虚拟机），含：GPU + CPU + 内存 + 存储 + 网络 + 互联。

一个容易忽略的坑：**同一个 GPU 型号，实例之间也可能不同**。比如 A100 有 PCIe 和 SXM 两种形态，SXM 带宽高 5%，推理主流用 SXM。所以**别只看"几块 A100"，要看"什么形态的 A100"**。

### 3.4.1 多 GPU 实例：互联带宽阶梯（本章最重要的一张图）

大模型（DeepSeek 级）或重模态（视频）需要 2/4/8 甚至更多 GPU。标准单元是**节点（node）** = 8 块 GPU。

GPU 之间怎么连？三层互联，带宽天差地别：

| 互联 | 带宽量级 | 作用范围 |
|---|---|---|
| **NVLink** | 900–1800 GB/s | GPU 一对一（节点内） |
| **NVSwitch** | — | 节点内 all-to-all |
| **InfiniBand** | 400 Gb/s（≈50 GB/s） | 节点间 |

![图 3.4 NVLink、NVSwitch、InfiniBand 三级互联协同](/images/notes/inference-engineering/fig3_4_nvlink.png)

> **读图引导**：这张图展示 GPU 之间怎么连。**看点是三层带宽的巨大落差**——NVLink（节点内）比 InfiniBand（节点间）快一个数量级（900 GB/s vs 50 GB/s）。**为什么这个落差决定了并行策略**：因为通信是并行的最大开销，所以"能在节点内用 NVLink 解决的，绝不要跨节点用 InfiniBand"。这直接引出第 5 章的结论——**TP（张量并行，通信多）只适合节点内，EP（专家并行，通信少）才能跨节点**。先记住这张图，到第 5 章就能理解为什么。

> 把单位看仔细：NVLink 是 **GB/s**（每秒十亿字节），InfiniBand 是 **Gb/s**（每秒十亿**比特**）。换算下来 InfiniBand ≈ 50 GB/s，而 NVLink 是 900–1800 GB/s——**差 18–36 倍**。这就是"一个数量级"的具体含义。

更高级的还有 **NVL72**（GB200）：72 块 Blackwell GPU + 36 块 Grace CPU 的全机架系统，为超大模型提供海量吞吐。

### 3.4.2 MIG：反向问题（GPU 太大，模型太小）

前面是"模型太大，要很多 GPU"。反过来也有问题：用 Hopper/Blackwell 跑几 B 参数的小模型，就算大 batch 也浪费资源。

**MIG（Multi-Instance GPU，多实例 GPU）** 把大 GPU 切成最多 **7 块**（compute slice），每块配 CPU/RAM/存储等形成独立实例。如 H100 MIG 三块 = 约 3/7 算力 + 最多一半显存（40GB）。

> 一个反直觉的细节：**为什么是 7 块不是 8 块？** 因为 SM 数不是 2 的倍数（SXM H100 有 132 个 SM），切成 7 个均匀切片后，剩余的 SM 就闲置了。这是硬件工程里"凑不整"的典型案例。小模型（如 3B 的 Orpheus TTS）用 MIG 跑，比占一整块大 GPU 划算得多。

---

## 3.5 其他加速器与本地推理（快速略过）

### 其他加速器（3.4 节）

NVIDIA 领先但不是唯一。竞争者各有专长：

| 公司 | 产品 | 押注的差异化 |
|---|---|---|
| Cerebras | WSE-3（晶圆级） | 极高内存带宽（解 decode 瓶颈） |
| Groq | LPU | SRAM 高带宽 |
| Qualcomm | Cloud AI 100 | 能效 |
| Google | TPU | AI 专用 ASIC |
| AWS | Inferentia/Trainium | 平台整合 |

**共同难题**：软件（没有 CUDA 要重建整个栈）、制造、分发。这也解释了为什么 NVIDIA 的护城河不只在硬件，更在 CUDA 软件生态。

### 本地推理（3.5 节）

本地推理 = 在终端设备跑。四大优势：**零网络延迟、独立、隐私、成本**（开发者免费）。四大劣势：**硬件弱、散热差、支持碎片化、耗电**。

- **桌面**：Apple 是领导者，靠**统一内存**（M3 Ultra 512GB vs RTX 5090 32GB）——这是"容量 vs 速度"的权衡（Apple 容量大但带宽慢）。工具：Ollama、llama.cpp 跑激进量化的 100B+ 模型。
- **移动**：Gemini Nano（Android）/ Core ML（iOS），1–2B 是上限。转录、TTS 这类延迟敏感的小模型适合端侧。

> **未来不是"本地 vs 云"，而是两者协同**：小模型和快速查询跑终端，重负载跑云 GPU。

---

## 本章要点回顾（把这一章串起来）

1. **GPU 是吞吐机器**：擅长对海量数据做同一操作，矩阵乘正合适。
2. **两个资源对应两个阶段**（Ch2 结论落地）：
   - prefill compute-bound → **选 FLOPS 高的卡**；
   - decode memory-bound → **选带宽高的卡**（H200 比 H100 带宽高 43%，算力相同）。
3. **看 spec 两个坑**：dense vs sparse（默认 dense）；精度减半 FLOPS 翻倍（要同精度比）。
4. **缓存层级是优化的前提**：L1（片内 SRAM，快小）vs 显存（片外 DRAM，慢大）——理解它才能理解 kernel fusion。
5. **互联带宽阶梯（最重要）**：NVLink（节点内，900–1800 GB/s）>> InfiniBand（节点间，≈50 GB/s）——差一个数量级，决定了 TP 限节点内、EP 可跨节点。
6. **每代 GPU 都在降精度 + 提带宽**，正是同时给 Ch2 的两个瓶颈松绑。
7. **MIG 切大卡跑小模型**；本地推理靠 Apple 统一内存。

> 下一章（Chapter 4：软件）会回答："既然硬件长这样（算力+带宽分层），软件该怎么写才能贴合它？" 你会看到 kernel fusion 为什么是"命门"——它正是针对本章讲的"片内 SRAM vs 显存"的速度差。


---

## 阅读导航与关联

- [Inference Engineering 阅读目录](/deployment/ie-index)
