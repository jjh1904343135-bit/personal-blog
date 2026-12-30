---
title: Chapter 5：Techniques（五大核心技术）
description: 量化、投机解码、缓存、并行、拆解，各自在治哪个瓶颈。
date: 2026-12-30
category: 部署
tags:
  - 精读
  - Inference-Engineering
  - 推理
  - 部署
  - 面试
  - 量化
readingTime: 约 19 分钟
---

# Chapter 5：Techniques（五大核心技术）

> 出处：*Inference Engineering* 第 5 章，书 p119–154

---

## 这一章要回答什么问题

前面四章，我们建立了一个完整的心智模型：

- **Ch2**：一次推理分 prefill（compute-bound）和 decode（memory-bound）两个阶段；
- **Ch3**：硬件有"算力"和"带宽"两个资源，要匹配瓶颈选卡；
- **Ch4**：软件要贴合硬件，kernel fusion 是"把中间结果留在片内、少进显存"。

现在问题来了：**在这个模型之上，还能做什么让推理更快、更便宜？**

这一章给五个答案，就是五大核心技术：

1. **量化（Quantization）**——把数字变小，省带宽又省算力；
2. **投机解码（Speculative Decoding）**——用闲置算力，一次出多个 token；
3. **缓存（Caching）**——复用已经算过的结果；
4. **模型并行（Model Parallelism）**——多卡协同；
5. **拆解（Disaggregation）**——把两个阶段分到不同的硬件上。

**先给一个统领全章的心法**：

> 这五招不是孤立的技巧，而是**针对 Ch2 那个"decode 卡带宽、prefill 卡算力"的结论，从五个不同角度"对症下药"**：
> - 量化 → 让 decode 少读数据、让 prefill 用更快算力；
> - 投机 → 把 decode 闲置的算力用起来；
> - 缓存 → 干脆不重复算已经算过的；
> - 并行 → 把算力/带宽分到多张卡；
> - 拆解 → 让 prefill 和 decode 各自在适合自己的硬件上跑。

读这一章时，每学一招，都想一想"它在治哪个瓶颈"。

**还有两条原则**（书里反复强调）：

1. **约束越多，性能越好**（贯穿全书）；
2. **流量越大，可做的优化越多**——多 GPU 并行、KV 感知路由、动态拆解，只在你有大量 GPU 时才划算。

**技术会互相成全，也会互相打架**。例如：量化 KV cache 能缓解拆解的瓶颈，但增大 batch 会挤掉投机解码需要的空闲算力。目标永远是"一套平衡的优化，产出大于各部分之和"。书里一个真实案例：Baseten 的工程师为代码补全模型试了 **77 种配置**，才找到一个不明显的组合把 TPS 翻倍。

---

## 5.1 量化（Quantization）：把数字变小

### 5.1.1 核心机制：为什么变小就能快

量化 = 把模型权重从 BF16/FP16 降到更低精度（如 FP8、FP4）。

**它同时治两个瓶颈**：

- **prefill（compute-bound）**：低精度的 Tensor Core 算力翻倍（还记得 Ch3 说的"精度减半 FLOPS 翻倍"吗？）；
- **decode（memory-bound）**：每个数字少读一半字节，等效带宽翻倍。

**但有个反直觉的真相**：降一级精度，实际只快 **30–50%**，不是线性两倍。为什么？因为量化本身有开销——要存 **scale factor（缩放因子）**、要做**反量化**（把低精度值映射回高精度）。

### 5.1.2 风险：精度误差会累积

量化最怕的是**误差累积**。看一个 π 的例子：

| π 精度 | π² | π³ |
|---|---|---|
| 3.14159 | 9.869588 | 31.006198 |
| 3.14 | 9.8596 | 30.959144 |
| 3 | 9 | 27 |

π 从 3.14159 缩到 3，π² 误差还不大，π³ 就偏得离谱了。**每一次运算都把误差放大一点。**

在推理里，这个"累积"更致命：KV cache 里每个 token 都被后续每个 token 使用，误差会**逐 token 累积**。这正是后面"attention 最不能量化"的根本原因。

### 5.1.3 为什么浮点优于整数（关键认知）

- **整数格式**（INT8/INT4）：只有"符号位 + 数值位"，动态范围固定；
- **浮点格式**（FP8/FP4）：**sign（符号）+ exponent（指数）+ mantissa（尾数）** 三段。

![图 5.1 浮点格式的 sign/exponent/mantissa 三段结构](/images/notes/inference-engineering/fig5_1_float_format.png)

> **读图引导**：看点是三个字段各占多少位。**为什么 exponent 是灵魂**：指数段决定"这个数能多大/多小"（动态范围）。整数没有 exponent，只能表示固定范围、等间隔的数；浮点靠 exponent 能同时覆盖很大和很小的数。

**为什么动态范围重要？** 推理里有 **outlier（离群值）**——极少数激活值特别大，对结果影响又特别大。浮点格式量化后能更好地保留这些 outlier，整数格式则会把它削平。

> 一句话：**浮点用"指数"换来了"动态范围"，动态范围保住了 outlier，outlier 决定了质量。** 这就是为什么生产系统里浮点优于整数。

### 5.1.4 Granularity（粒度）：量化质量的关键权衡

量化需要一个 **scale factor（缩放因子）** 把低精度值映射回高精度。按 scale factor 的作用范围分三档：

- **tensor-level**：整个张量共用一个 scale；
- **channel-level**：每个特征向量一个 scale；
- **block-level**：向量内每 N 个值一个 scale。

**为什么粒度越细越保质量？** 一个 scale 覆盖的范围越大，越容易把 outlier 和普通值"平均"掉；分块后每个 block 单独缩放，outlier 不会被埋没。代价是：存更多 scale factor、多一次反量化计算。

**Microscaling 格式（Blackwell 的 FP4 救命稻草）**：MXFP8/MXFP4 每 32 个参数一个 block scale，NVFP4 每 16 个参数 + 一个 32 位全局 scale。**为什么 FP4 能这么低还不崩？** 靠的就是超细的 block 粒度，把 4-bit 的动态范围劣势补回来。

### 5.1.5 量化敏感度排序（量化的"安全地图"）

**weights < activations < KV cache < attention**。为什么是这个顺序：

- **weights**：线性层的大矩阵，单个权重不重要，量化风险最低；
- **activations**：中间输出，略敏感；
- **KV cache**：每个 token 被后续每个 token 用，误差累积；
- **attention**（尤其 softmax）：对动态范围极度敏感，误差逐 token 累积。**所以 softmax 几乎总保持原精度。**

![图 5.2 量化风险：weights/activations 低、KV cache 中、attention 高](/images/notes/inference-engineering/fig5_2_quant_risk.png)

> **读图引导**：把敏感度排序画成风险阶梯。**看点是"哪些能碰、哪些不能碰"**：weights/activations 大胆量化，KV cache 谨慎，attention 几乎不碰。**为什么它是量化的"安全地图"**：它回答最实际的问题——量化从哪下手、哪里避开。答案：大胆量化权重，别碰 softmax。

### 5.1.6 量化的方式与质量检验

**两种方式**：
- **QAT（量化感知训练）**：训练时一起算 scale factor，最终权重在目标精度下收敛；
- **PTQ（训练后量化）**：对成品权重算 scale factor + 校准。**工程师只能做这个**（拿到的是成品权重）。工具：NVIDIA ModelOpt。

**质量检验三法**：perplexity（越低越好）、智力基准（MMLU/SWE-bench）、自定义 evals。目标是**差异小到与噪声不可区分**。

> 一句话记住量化：**量化是刻度，不是开关**。FP8 比 FP4 安全，只量化 weights 比全量化安全。实在不能冒险降质，本章其余技术（缓存、并行、拆解）都是无损的。

---

## 5.2 投机解码（Speculative Decoding）：用闲置算力

### 5.2.1 为什么能加速

回忆 Ch2 的结论：**decode 是 memory-bound**——意味着在低 batch 时，**算力是闲置的**（带宽饱和了，但 Tensor Core 闲着）。

投机解码的思路：**把闲置的算力用起来，一次前向多生成几个 token。**

### 5.2.2 机制：数独比喻

一个绝妙的类比：

- **生成一个 token** = 解一道数独（难）；
- **验证一个 draft token** = 检查一个已解的数独对不对（易）。

机制三步：

1. speculator（投机器）生成 N 个 draft（草稿）token；
2. target（目标）模型**验证**这些 draft；
3. 接受对的 draft + 自己再生成 1 个。

**一次前向出 N+1 个 token。**

![图 5.3 投机解码：草稿生成 → 验证 → 前缀接受 + 后续生成](/images/notes/inference-engineering/fig5_3_speculative.png)

> **读图引导**：看点是"草稿→验证→接受/拒绝"循环。便宜的 speculator 一口气猜 N 个，target **一次性验证**（验证比生成便宜得多），接受对的、遇到第一个错就截断，target 再自己补一个。**为什么这重要**：它讲清了"一次前向出 N+1 个 token"这个反直觉说法——关键在"验证 N 个"和"生成 1 个"的花费几乎一样，所以净赚。

### 5.2.3 性能三要素

1. draft token 成本（越小越好）；
2. draft 序列长度（越长越好，但有上限）；
3. **接受率**（最核心——draft 越深越不可靠，一个被拒后面全拒）。

**为什么温度越高接受率越低**：高温度让 token 分布更随机、更难预测，draft 更容易猜错。

### 5.2.4 四种算法

**① Draft-Target（小模型当草稿）**

用一个更小的模型生成 draft。上手快，但**开销最大**——要存 draft 模型的权重 + KV cache。经验法则：draft 应比 target 小 **10 倍以上**。

**② Medusa（多头草稿）**

在目标模型上"嫁接"2–4 个额外 decoder head，每个 head 并行预测一个 draft token。

![图 5.4 Medusa 每个 head 生成一个 draft token](/images/notes/inference-engineering/fig5_4_medusa.png)

> **读图引导**：Medusa 不用单独 draft 模型，而是在目标模型上嫁接额外 head，每个 head 并行出一个 draft token。**为什么最终被 EAGLE 取代**：head 数量有限（2–4 个），draft 数量和接受率都上不去。

**③ EAGLE（通用首选）**

专门训练的小 draft 模型，输入是**隐藏状态（hidden states）**而非 token。

![图 5.5 EAGLE 吃隐藏状态、出 draft token](/images/notes/inference-engineering/fig5_5_eagle.png)

> **读图引导**：看点是"输入变成 hidden states"（早/中/晚三层）。**为什么这是质变**：LLM 前向里已经积累了大量"接下来该是什么"的信息在隐藏状态里，普通 decode 只用最后一层、把这中间信息浪费了。EAGLE 喂给专门小模型，draft 又快又准——这就是它接受率高、一次出 8 个的根本原因。还记得 Ch2 埋的"隐藏状态"伏笔吗？在这里兑现了。

**④ N-gram / Lookahead（代码专用）**

无 draft 模型，用 n-gram 字典匹配前缀。**为什么代码场景碾压 EAGLE**：代码语法高度可预测、输出近输入，n-gram 序列可超 10 个 token 且命中率高。

> 边界：投机只提升 **TPS/ITL，不提升 TTFT**（TTFT 由 prefill 决定）；只在**低 batch**（算力空闲）时有效，高 batch 要动态关闭。

---

## 5.3 缓存（Caching）：复用已算过的结果

### 5.3.1 前缀缓存（Prefix Caching）

回忆 Ch2：KV cache 是每个 token 的 K/V 张量，decode 用它避免重算注意力。

**前缀缓存的思路**：两个请求共享前缀时，第二个请求可以**跳过前缀的 prefill**，直接读第一个请求已经算好的 KV cache。这就是"cache hit 输入 token 更便宜"的本质。

![图 5.7 两个四 token 序列共享两 token 前缀（有缓存收益）](/images/notes/inference-engineering/fig5_7_prefix_match.png)

> **读图引导**：两个序列前两个 token "Weather in" 完全相同，第三个分叉（Paris vs London）。第二个请求可跳过前两个 token 的 prefill，复用第一个请求的 KV cache。

![图 5.8 首 token 就不同，即使后面三个相同也无缓存收益](/images/notes/inference-engineering/fig5_8_no_prefix_match.png)

> **读图引导**：反例——**第一个 token 就不同**，虽然后面三个一样。前缀缓存只能从开头连续匹配，第一个不同就彻底断了。**这两张图合起来推出那条铁律**：见下。

**关键工程铁律**：前缀从序列开头到**第一个不重复的 token** 为止。所以——

> **让 novel（新的）token 尽量靠后**。System prompt、固定指令放最前面，用户新输入放最后。

### 5.3.2 适用场景

复杂 system prompt（agent/RAG/工具调用）、代码补全（千行共享上下文）、文档检索、多轮对话（每轮重复所有历史）。

### 5.3.3 KV cache 存哪（为什么分层）

KV cache 很值钱，但很占内存，GPU 显存有限。所以分层存储，按带宽降序：

| 层级 | 内存类型 | 速度 | 容量 |
|---|---|---|---|
| G1 | GPU VRAM | TB/s | 几十到几百 GB |
| G2 | CPU RAM | 几十到上百 GB/s | 百 GB 到 TB |
| G3 | 本地 SSD | 5-10 GB/s | TB 级 |
| G4 | 网络 SSD | GB/s | 几十 TB |

**为什么分层**：热的（常用）cache 放高带宽层，冷的放慢层，用最少的钱买最大的有效缓存。

### 5.3.4 Cache-aware Routing（缓存感知路由）

让同一用户的连续请求路由到同一副本，提高 cache 命中率。或用 G4 建全局 KV cache（但热的 G1 仍最快）。

### 5.3.5 长上下文

KV cache 大到出问题的序列。解法：FlashAttention（省读写）、PagedAttention（分页防碎片）、Chunked Prefill（长输入分块，与 decode 交错）。

---

## 5.4 模型并行（Model Parallelism）：多卡协同

### 5.4.1 为什么需要

回忆 Ch3 的显存经验法则：FP8 下 1B 参数 ≈ 1GB 显存。DeepSeek-V3.1（671B）单张 B200 直接 OOM；而且就算勉强塞下权重，也没有余量给 KV cache（KV cache 常占权重后剩余显存的 80%+）。所以需要一整节点 8×B200。

### 5.4.2 三种并行对比

| 方法 | 机制 | 缺点 | 为什么这样取舍 |
|---|---|---|---|
| **PP**（流水线） | 按层切 | 延迟差、利用率低 | 一层算完才能传下一层，串行等待 |
| **TP**（张量） | 每层内切张量 | 需跨 GPU 同步 | 结果要 all-reduce 汇总，通信多 |
| **EP**（专家） | 每专家完整放一 GPU | 需 GPU 间路由 | 路由组件小可复制，通信比 TP 少 |

### 5.4.3 TP = 低延迟默认

把每层权重分片，读权重 + 矩阵乘的开销被多卡分担；结果 all-reduce 汇总。适合节点内（NVLink 快）。

![图 5.12 张量并行：权重分片到多卡，共享 VRAM 资源](/images/notes/inference-engineering/fig5_12_tp.png)

> **读图引导**：看点是"切权重矩阵"——每层权重分片到多卡，各算一小块，最后 all-reduce 汇总。**为什么 TP 降延迟**：读权重和矩阵乘开销被多卡分担。**但代价**：每层都要 all-reduce 同步，通信频繁——只适合 NVLink 快的节点内（呼应 Ch3 的带宽阶梯）。

### 5.4.4 EP = 高吞吐

每个专家完整放一张卡上，专家内部推理快；跨卡只传"该去哪个专家"的路由，通信比 TP 少。

![图 5.14 专家并行：每个专家完整放在单卡内](/images/notes/inference-engineering/fig5_14_ep.png)

> **读图引导**：看点是"切专家而非切矩阵"——每个专家完整放在一张卡上，不做 TP 那种内部切分。**为什么 EP 通信少**：一个 token 只被路由到它激活的少数专家所在卡，专家内部推理完全本地。**一句话对比：TP 切权重（低延迟、限节点内），EP 切专家（高吞吐、可跨节点）。**

### 5.4.5 多节点

TP 通信太多不适合跨节点。密集模型用 **TP8PP2**（节点内 TP + 节点间 PP）；MoE 用 **EP16**。除非模型+KV cache 大到必须多节点，否则不如把多余节点用于水平复制或 disaggregation。

---

## 5.5 拆解（Disaggregation）：把两个阶段分到不同硬件

### 5.5.1 为什么拆

回忆 Ch2：prefill 是 compute-bound、decode 是 memory-bound，两者资源需求**相反**。放同一节点，高负载时抢资源（prefill 要算力、decode 要带宽）。

### 5.5.2 机制

prefill 和 decode 拆到独立引擎。三步：prefill 引擎算首 token + 生成 KV cache → 通过互联传给 decode 引擎 → decode 引擎生成后续 token。

![图 5.17 拆解：prefill worker 出首 token，decode worker 出后续 token](/images/notes/inference-engineering/fig5_17_disagg.png)

> **读图引导**：看点是 prefill worker 和 decode worker 的职责分离——prefill 算首 token + 生成 KV cache，传给 decode，之后所有后续 token 都由 decode 出。**为什么提速**：拆开后可以**分别调参**——compute-bound 的 prefill 用低 TP 压算力，memory-bound 的 decode 用高 TP 压带宽，各自按自己的瓶颈优化。

**Conditional disaggregation（条件拆解）**：请求先发 decode 引擎，若输入已缓存或足够短就本地处理（跳过拆解），否则转 prefill 引擎。更适合真实流量。

### 5.5.3 何时才值得（三条都满足）

1. 流量 ≥ 1 亿–10 亿 token/天；
2. 模型 ≥ 100B 参数；
3. 流量 prefill-heavy（长输入多）。

> 门槛高的原因：拆解要额外 GPU + 额外工程。流量小、模型小、输入短时，不如把多余 GPU 拿去水平复制副本。

### 5.5.4 xPyD 与动态拆解

**xPyD 记法**：5P3D = 5 个 prefill + 3 个 decode 引擎。Dynamo 提供动态 disaggregation（运行时调整 P/D 比例）。新瓶颈：**prefill 队列大小**和 **decode 引擎 KV cache 耗尽**（用量化和 offload 缓解）。

---

## 本章要点回顾（把五大技术串成一条线）

这五招，本质上是**对 Ch2 那个结论（prefill compute-bound / decode memory-bound）的五个对症下药**：

| 技术 | 治的瓶颈 | 一句话机制 |
|---|---|---|
| 量化 | 两个都治 | 把数字变小：decode 少读数据，prefill 用更快算力 |
| 投机 | decode 的算力闲置 | 用闲置算力一次出多 token |
| 缓存 | decode 的重复计算 | 复用已算过的 KV cache |
| 并行 | 单卡放不下 | 把算力/带宽分到多卡 |
| 拆解 | prefill/decode 抢资源 | 让两个阶段各自在适合的硬件上跑 |

**几条心法**：
1. 量化是刻度不是开关；敏感度 weights < activations < KV cache < attention。
2. 投机用闲置算力，只提升 TPS 不提升 TTFT，只适合低 batch。
3. 让 novel token 靠后，前缀缓存才省 TTFT。
4. TP 切权重（低延迟、限节点内），EP 切专家（高吞吐、可跨节点）。
5. 拆解门槛高（流量+模型+prefill-heavy 三条都满足才值得）。

> 下一章（Chapter 6：多模态）会回答："这些 LLM 的优化技术，哪些能搬到语音、视觉、图像、视频上？哪些要改？" 核心区分是"自回归生成 vs 迭代去噪"——你会看到，很多技术是通用的，但图像/视频因为"compute-bound 且注意力极重"，需要反过来用 Context Parallelism（切注意力）而不是 TP（切权重）。


---

## 阅读导航与关联

- [Inference Engineering 阅读目录](/deployment/ie-index)
