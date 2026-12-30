---
title: FineWeb 11：教育筛选与实验结果
description: 09解决教育标签怎样产生，10解决怎样训练便宜的预测器。本节问的是：用预测分筛掉大量网页后，训练模型是否更好？评分器拟合标签与数据训练效用不是同一命题。
date: 2026-12-29
category: 算法
tags:
  - 精读
  - FineWeb-Edu
  - 数据选择
  - 阈值
  - 实验设计
  - 预训练
readingTime: 约 33 分钟
---

# FineWeb 11：教育筛选与实验结果

> **原文位置**：FineWeb-Edu → Filtering and results。引入部分的结果总览曲线在09已说明延后，现随本节训练结果一起解释，不把阅读编号冒充官方章节编号。
> **范围**：阈值与训练分布、短／长实验、三张原图、逐任务与总分、token效率、保留规模及GPU成本、版本复现、本地筛选代码和相关后续研究。不继续讲12的时间批次／合成数据。
> **实际核验**：2026-12-29（Asia/Shanghai）。实时读取固定源HTML、三张原PNG及对应JSON、官方数据卡与revision、论文版本；本地运行JSON复算、合成JSONL筛选及边界测试。未运行评分器或预训练、未下载全量语料、未上传数据；原图逐张目视核对。
> **上一篇**：[10 · 教育质量分类器](/algorithms/fineweb-10-edu-classifier)。
> **目录**：[FineWeb阅读目录](/algorithms/fineweb-index) · [大模型学习笔记总览](/algorithms/llm-notes-overview)。

## 阅读导航

- [全景与最终目标](#一这一节大概是干什么的)
- [阈值的本质](#二筛选集合与训练分布)
- [坐标、任务与对照](#三原图一短实验的阈值取舍)
- [覆盖与版本边界](#四为什么还要长实验)
- [改善不是全面胜出](#五原图二350b跨语料与逐任务结果)
- [横向和纵向比较](#六原图三曲线与token效率)
- [92%和1.3T](#七保留规模分母与重复曝光)
- [GPU-hours及固定来源](#八评分成本与数据版本)
- [代码、手算和测试](#九本地筛选实现与cli)
- [风格鲁棒性与多维目标](#十相关后续研究与验证改进)
- [面试与收束](#十一面试答案与下一篇)
- [一手来源](#参考资料)

---

## 一、这一节大概是干什么的？

**类别：预训练数据选择、阈值决策与下游消融验证。**

09解决教育标签怎样产生，10解决怎样训练便宜的预测器。本节问的是：**用预测分筛掉大量网页后，训练模型是否更好？**评分器拟合标签与数据训练效用不是同一命题。[^original]

```text
FineWeb → 连续score／整数int_score → 选择保留阈值
        → 不同数据子集 → 同模型／训练预算／评测下比较
                       → 逐任务、训练曲线、保留规模与成本
```

作者选择阈值3，知识类任务改善明显，但存在任务间取舍。主要贡献是验证合成标注训练的评分器能用于大规模数据筛选；局限是单批／代理模型／有限任务与版本条件，不能推广成每个任务、模型和语言都受益。[^original]

贯穿例子：分数更高的教材可能有利于知识学习，却不保证覆盖真实操作、对话或其他语域。筛选应围绕目标模型与任务，而不是单纯最大化教育分或删除量。

本节三张重要原图紧邻对应解释，保留原图而非自绘替代。前两张静态PNG只展示MMLU；第三张展示aggregate曲线。其他任务用对应公开JSON转写表格，不谎称它们全部出现在静态图片里。

## 二、筛选集合与训练分布

### 2.1 同一评分器下的集合关系

以下是教学形式化：

\[
\mathcal D_\tau=\{x\in\mathcal D:r(s(x))\ge\tau\}
\]

- \(\mathcal D\)：筛选前网页集合。
- \(x\)：一篇网页。
- \(s(x)\)：固定评分器输出的连续教育分。
- \(r\)：既定裁剪／舍入过程，得到0～5整数。
- \(\tau\)：整数阈值。
- \(\mathcal D_\tau\)：保留集合。

固定输入和评分器，必有：

\[
\mathcal D_4\subseteq\mathcal D_3\subseteq\mathcal D_2
\]

这只是集合单调性，**模型成绩没有相同的单调性保证**。示例：阈值3保留两篇，4保留其中一篇；那一篇分更高，并不保证用它训练的模型覆盖更广。

### 2.2 改变的不只是数量

筛选可能非均匀地改变题材、表达、来源及长度分布。例如教材、论坛、产品说明、故事不必以相同比例保留，有限训练预算因而投向不同内容。

机制上，知识解释可能更利于MMLU／ARC，而某些日常活动、操作或社会语境的覆盖可能减少。**本节曲线不能单独证明退化的唯一原因**；还可能涉及表示局限、观察范围、样本权重等。不是“知识内容好、其他内容都坏”。

文档采样与token采样也可能产生不同权重：一篇长文和短文各抽一次，并不意味着贡献相同token比例。因此要同时记录筛选协议与训练抽样协议。

### 2.3 整数阈值与原始阈值不能交换

沿用公开推理约定，以`int_score >= 3`解释本节筛选。原文说分数阈值，具体离散化以10核对的脚本／卡片为依据，不声称恢复全部生产管线。[^scorer]

示例：连续2.9舍入为3，可通过整数阈值，却不满足原始`score >= 3`。固定模型、截断、舍入、阈值才有明确的保留集合。详情见[10 · 离散化](/algorithms/fineweb-10-edu-classifier#八离散化和整数阈值)。

## 三、原图一：短实验的阈值取舍

![FineWeb原图：教育阈值的MMLU对照](/images/notes/fineweb/11-education-thresholds.png)

*图源：博客Filtering and results第一张图，资源`assets/images/edu-8k.png`，无独立图号。2026-12-29固定Space revision `1b55b511817f80d5ceaa822a58070ed3685831c5`保存、目视核对；静态PNG只显示MMLU，其他任务来自交互JSON。图标题及目录名不是完整训练配置。[^short]*

### 3.1 先读轴、实验范围与柱子

- 横轴是四种语料：阈值4、3、2和FineWeb，不是训练进度。
- 纵轴MMLU，不是教育分、F1或aggregate。
- 在相同代理训练预算下比较四根柱子。
- 纵轴截断而非从0开始；不能用柱高比例宣称成绩翻倍。

博客说明：**1.82B模型、单个CC-MAIN-2024-10批次、8B训练token**。[^original]这是短实验的来源叙述；不从目录`edu-8k`或通用batch大小自行反推出精确日志。候选池大小与训练曝光仍需区分。

### 3.2 同一行比较不同阈值

以下来自固定JSON的原始数值乘100，显示两位小数；`acc_norm`相关评测口径见03，并非随机基线归一化。[^short]

| 任务 | FineWeb | 阈值2 | 阈值3 | 阈值4 |
|---|---:|---:|---:|---:|
| MMLU | 26.93 | 28.38 | 29.39 | 30.72 |
| ARC | 35.10 | 38.85 | 42.75 | 46.75 |
| OpenBookQA | 27.60 | 35.00 | 34.00 | 35.40 |
| HellaSwag | 41.20 | 42.20 | 43.90 | 37.20 |
| PIQA | 70.30 | 69.70 | 68.20 | 64.00 |
| SIQA | 40.30 | 38.00 | 39.00 | 37.80 |
| WinoGrande | 49.30 | 51.40 | 48.70 | 50.80 |

MMLU／ARC在所示阈值上提高，但HellaSwag从3到4下降6.70个百分点，PIQA下降4.20个百分点；OpenBookQA也不是逐阈值严格单调。

因此3是作者在此设置下的整体取舍，不是每一行最优，也不是数学唯一最优。不把各任务绝对分数高低当难度或质量排名，不因为柱子更高就认定差值统计显著。

### 3.3 原文“六任务”与发布索引的差异

博客段落说six benchmarks；当前固定交互索引列出七个任务指标（包括SIQA、WinoGrande），默认MMLU。[^original][^short]本表保留所有七个发布指标，不为凑“六个”删掉数据，也不猜原因。

短实验不代表完整数据集。图没有完整多seed区间，不凭这一组柱图宣布全模型、全语言或全部阈值范围的普遍排序。

## 四、为什么还要长实验？

### 4.1 验证覆盖与训练阶段

单个批次可能有来源偏差，短训练的领先可能被后续追平，任务趋势也可能反转。作者用全部FineWeb批次、约350B训练token继续检查。[^original]

短→长同时改变数据覆盖与训练预算，不是只改变一个变量。因此不能把差异唯一归因于“训练更久”。它扩大了验证范围，但不自动提供更大模型外推或统计显著性。

例子：短实验阈值3的HellaSwag高于FineWeb，长实验却低于FineWeb；只报告短实验就会错判最终取舍。

### 4.2 博客与论文模型规模分别记录

| 来源 | 长实验模型 | 训练量 |
|---|---:|---:|
| 博客Filtering and results | 1.82B | 350B token |
| FineWeb论文v2，2024-10-31 | 1.71B | 350B token |

论文与博客明确使用不同数字，本节不拼为一套已恢复的精确配置。[^original][^paper]主图／JSON按博客来源讲，论文版本仅做有来源的补充；也不根据差值猜测参数计数原因。

其余代理训练及评测背景链接[03 · 消融与评测设计](/algorithms/fineweb-03-ablation)，不重复整篇，不把03的教学误差区间移植成这里的真实误差条。

## 五、原图二：350B跨语料与逐任务结果

![FineWeb原图：350B训练后的MMLU跨语料对照](/images/notes/fineweb/11-education-350b-comparison.png)

*图源：Filtering and results第二张图，`assets/images/edu-100k.png`，无独立图号。静态PNG展示MMLU而不是全部任务；固定源和核验日期同上。横轴各语料名称，纵轴相应代理模型MMLU；不是语料直接获得的教育分。[^long]*

### 5.1 比较对象与共同曝光

C4、Dolma、FineWeb、RedPajama2、RefinedWeb、SlimPajama、The Pile及FineWeb-Edu对应不同训练语料。共同条件是博客的代理实验与约350B预算，不能等同各外部数据集作者的原始模型训练成绩。

公开柱图末点与对应未平滑曲线末点逐项相同，最后曝光约350.224384B；“350B”是标题概括。静态PNG只展示一个默认指标；精确数值读JSON，不靠柱高估计。[^long][^curves]

### 5.2 FineWeb与教育筛选后的逐任务对照

| 指标 | FineWeb | FineWeb-Edu | 变化／百分点 |
|---|---:|---:|---:|
| MMLU | 32.97 | 37.45 | +4.48 |
| ARC | 46.00 | 57.35 | +11.35 |
| OpenBookQA | 39.60 | 41.80 | +2.20 |
| HellaSwag | 62.70 | 59.70 | −3.00 |
| PIQA | 76.10 | 76.90 | +0.80 |
| SIQA | 41.40 | 40.40 | −1.00 |
| WinoGrande | 56.40 | 57.80 | +1.40 |
| aggregate | 49.00 | 50.95 | +1.95 |

逐项JSON核对，乘100后显示两位小数。[^long]aggregate还包含CommonsenseQA，不能只平均本表七行任务。第六节给出实际八任务口径。

**平均提高不等于每个任务提高。**尤其HellaSwag及SIQA下降，不能用“教育数据全面胜出”掩盖。作者报告知识／推理任务收益更明显，不等于量表直接测出了推理能力。

### 5.3 百分点与相对提升：手算

令MMLU基线\(a=0.3296935856\)，教育筛选后\(b=0.3744533956\)：

\[
\Delta_{\mathrm{pp}}=100(b-a)\approx4.475981
\]

\[
\Delta_{\mathrm{rel}}=100\frac{b-a}{a}\approx13.576185\%
\]

- \(a\)、\(b\)：同任务的基线／新成绩，不是保留率。
- pp：百分点单位，乘100把小数准确率差转换为百分点。
- rel：相对变化，以基线\(a\)作分母，要求\(a\ne0\)。

4.48个百分点不是4.48%的相对提升。论文用约33→37描述约12%相对改善，而原始末点得到约13.58%；来源与精度不同，分别说明，不强行等同。[^paper][^long]

ARC原始末点约46.00→57.35，即+11.35个百分点、约24.67%相对提升；论文用46→57概括约24%，同样不冒充精确计算。

### 5.4 结论的层级

公开结果支持本实验设置下知识任务及所用aggregate提高。不能单凭此处证明每任务提升、所有架构／语言通用最佳、收益全部来自去噪而非来源重平衡，或这些差值有充分统计显著性。

柱图与曲线复用同一末点，不计作两份独立训练证据。10的标签F1回答学生是否接近教师，本节训练结果回答数据是否有助于目标模型，两者也不是同一证据。

## 六、原图三：曲线与token效率

![FineWeb原图：FineWeb-Edu与其他语料的训练曲线总览](/images/notes/fineweb/11-education-training-curves.png)

*图源：FineWeb-Edu引入部分，`assets/images/edu_ablations.png`，无独立图号；09已将其结果讲解留到本节。横轴训练token十亿、纵轴Aggregate Score，橙FineWeb-Edu、蓝FineWeb及其他语料曲线；固定源及日期同上。静态曲线与JSON呈现分别看，不从交互平滑默认值猜PNG具体处理。[^curves]*

### 6.1 两种读法，两个问题

- **同预算竖向比较**：固定横轴，哪种语料训练的代理模型成绩更高？
- **同目标横向比较**：固定纵轴目标，哪条曲线更早达到？

橙线总体更高支持相应aggregate趋势，但不证明每个任务也如此。MMLU的token效率必须用对应MMLU曲线，不能从aggregate图直接推出。曲线没有完整多seed区间，不凭视觉差距宣布显著。

例子：橙线以更少token达到某个aggregate，不意味着HellaSwag也以更少token达到更高目标，因为第五节已看到任务取舍。

### 6.2 公开aggregate实际怎样算？

对任务家族成绩\(S_j\)：

\[
S_{\mathrm{agg}}=\frac18\sum_{j=1}^{8}S_j
\]

\(j\)为八个任务家族编号，\(S_j\)是其发布`acc_norm`指标。八项为CommonsenseQA、HellaSwag、OpenBookQA、PIQA、SIQA、WinoGrande、ARC、MMLU。不是每个细分学科都在顶层独立等权，也不是给任务随机基线做统一归一化。[^curves][^notebook]

本次逐数据集复算末点：八项平均与aggregate一致；柱图与曲线末点也一致。具体`acc_norm`、ARC／MMLU内部与提示细节见[03 · 聚合口径](/algorithms/fineweb-03-ablation#六公开-aggregate-score-的实际口径)，不由顶层平均反推所有内部实现。

### 6.3 怎样理解“10x fewer tokens”？

博客报告在MMLU上相对C4／Dolma达到相似成绩时有约十倍token效率。[^original]本次用明确的教学判据复算：

\[
B_{\mathrm{first}}=\min\{B_i:S_{\mathrm{Edu}}(B_i)\ge S_{\mathrm{base}}(B_{\mathrm{end}})\}
\]

\[
R=\frac{B_{\mathrm{end}}}{B_{\mathrm{first}}}
\]

- \(B_i\)：已记录检查点的累计训练token。
- \(S_{\mathrm{Edu}}\)：教育数据模型的同任务成绩。
- \(S_{\mathrm{base}}(B_{\mathrm{end}})\)：对照模型最后记录点成绩。
- \(B_{\mathrm{first}}\)：首次记录越线，不保证后续始终保持。
- \(R\)：这种判据下的曝光比，不是总成本比；没有交点时不能计算。

公开MMLU曲线：[^curves]

| 对照 | 对照最终MMLU | 对照末点B | Edu首个达到点B | 曝光比 |
|---|---:|---:|---:|---:|
| C4 | 0.31620818 | 350.224384 | 20.971520 | 16.7 |
| Dolma | 0.32097137 | 350.224384 | 25.165824 | 13.9167 |

这是明确算法的本地复算，**不是对“10x”的精确复现**。首次越线、持续达到、相近目标、插值和平滑可能产生不同口径，历史声明的完整计算过程未恢复。

后来的论文Fig.11改为Matrix对照：Edu约38B达到约33.6%，Matrix约300B达到相近成绩，文中概括almost 10x；\(300/38\approx7.89\)，不把这个概括强改成精确10，也不与博客C4／Dolma视作同一对照。[^paper]

可靠结论是有限设置下有明显的**任务特定训练token效率优势**。评分成本、I/O、教师标注和其他训练开销不在这项token比中；不能升级为全部任务或总成本节省十倍。

## 七、保留规模、分母与重复曝光

### 7.1 原文规模与约数不闭合

博客报告：对约15T应用评分，阈值3移除约92%，留下约1.3T；阈值2数据约5.4T。[^original]这些是历史叙述，不是本次全量统计。

\[
1.3/15\approx8.67\%,\qquad 1-1.3/15\approx91.33\%
\]

若严格按92%删除，15T余量则是1.2T。因此15T、1.3T、92%不能同时当精确统计；不猜缺失分母，也不把原文悄悄改成准确91.33%。阈值2相对阈值3约有\(5.4/1.3\approx4.15\)倍池规模，只是用约数说明数量取舍，不保证当前所有版本的精确比率。

### 7.2 两种保留率不能混用

\[
\rho_\tau^{\mathrm{tok}}=
\frac{\sum_{x\in\mathcal D_\tau}\ell(x)}{\sum_{x\in\mathcal D}\ell(x)}
\]

\[
\rho_\tau^{\mathrm{doc}}=\frac{|\mathcal D_\tau|}{|\mathcal D|}
\]

- \(\rho\)：保留率，上标标明token或文档。
- \(\ell(x)\)：指定tokenizer下的文档token数，非字符数。
- \(|\cdot|\)：文档个数。
- 比率要求对应分母非零；空集合示例返回`None`而非伪造0%。

第九节的造数示例保留2/4篇，却只保留300/1300 token。删长文与删短文带来的两个比率不同；原文“92%”不能在缺精确统计口径时拿来充当两种分母的共同结论。

### 7.3 删除不等于无价值，池规模不等于曝光

未达教育阈值不等于垃圾，可能仍有其他语域、领域和任务价值。筛选改的是目标分布，不是事实正确率或所有用途的价值判决。

1.3T是候选池，350B是训练曝光，\(350/1300\approx0.269\)。不等于训练了整个池，也不能只凭此比保证不重复；要看实际采样。

教学假设：更高阈值仅余50B池，循环整个池以完成350B预算，则平均7遍。真实阈值4的池大小本节未恢复，不能把50B作为原文事实。严格筛选的代价可能包括覆盖减少和重复训练增加，需在目标预算下检查。

## 八、评分成本与数据版本

### 8.1 GPU-hours与墙钟

博客与论文报告对约15T应用分类器用了**6,000 H100 GPU-hours**。[^original][^paper]它是应用评分器的设备累计时间，不是已恢复的全部数据管线成本，也不能混同教师标注、学生训练或代理预训练。

若假设8卡持续工作、线性分摊且无其他瓶颈：

\[
T_{\mathrm{wall}}\approx\frac{H}{G}=6000/8=750\text{小时}=31.25\text{天}
\]

\(H\)为设备小时，\(G\)为卡数，\(T_{\mathrm{wall}}\)为理想化墙钟估计，不是实际日志。真实调度、I/O、批大小和故障会改变时间。

15T若除以设备秒，只是源语料token的粗处理比；10已说明512-token截断，不能把它当作BERT实际读入token吞吐或H100理论峰值。

### 8.2 历史实验与当前main

本次HF元信息与refs核对：[^dataset]

| 内容 | 固定标识／日期 |
|---|---|
| FineWeb-Edu初始v1.0.0 | 2024-06-02；`fc9850dff5e2d0f8f776efe41b24a1c49556cfc5` |
| 本次main／v1.4.0 | 2025-07-11卡片版本；`87f09149ef4734204d70ed1d046ddc9ca3f2b8f9` |
| score-2本次main | `74a19fcb9c3b0aadb0e000d16838be8c52054ae6` |

当前卡片新增2024／2025批次，2025-01-31版本还修复漏处理，介绍仍沿用1.3T历史规模；**不能拿介绍句当成当前main的精确全量总数**。本次未下载全部parquet统计，不宣称验证当前总token数。

### 8.3 最小复现记录与读取示例

记录：数据revision、config／split／dump，评分器revision和观察范围，score／int_score定义，阈值、tokenizer和计数，候选池与训练曝光，模型及评测协议。[^dataset]

官方卡片提供`default`、逐dump和`sample-10BT`／`sample-100BT`／`sample-350BT`等版本；小样本版本是嵌套抽样，不是三套独立采样。下例为固定初始版本的流式读取接口说明，**未执行**，不代表无需下载任何数据块：

```python
from datasets import load_dataset
rows = load_dataset(
    "HuggingFaceFW/fineweb-edu",
    name="sample-10BT", split="train",
    revision="fc9850dff5e2d0f8f776efe41b24a1c49556cfc5",
    streaming=True,
)
first_row = next(iter(rows))
```

流式限制内存，不意味着完全无网络／I/O。已过滤的数据集也不是原始FineWeb重新评分的同义词；要复现阈值比较，需固定候选输入和评分过程。

## 九、本地筛选实现与CLI

### 9.1 实现范围与流程

只过滤本地已评分JSONL，不调用模型、下载全量数据或上传。该实现是教学示例，不冒充FineWeb原生产程序。

```text
读取记录 → 检查score／int_score／token_count
        → 累计所有文档与token
        → int_score≥阈值则写出记录并累计保留量
        → 分别计算文档与token保留率
```

保留所有原字段，不重新生成文本；字段违反本示例的固定舍入约定时失败，不偷偷更改标签。历史记录若不符合该约定，应追溯版本，而非直接判定它一定错。

### 9.2 完整标准库代码

保存为`filter_demo.py`：

```python
"""仅过滤本地已评分JSONL；不调用模型、不下载或上传真实数据。"""
import argparse
import io
import json
import math


def check_threshold(threshold):
    if type(threshold) is not int or not 0 <= threshold <= 5:
        raise ValueError("threshold must be an integer in [0, 5]")


def validate(row):
    if not isinstance(row, dict):
        raise ValueError("record must be a dict")
    score, level, tokens = row["score"], row["int_score"], row["token_count"]
    if type(score) not in (int, float) or not math.isfinite(score):
        raise ValueError("score must be finite")
    if type(level) is not int or not 0 <= level <= 5:
        raise ValueError("invalid int_score")
    if type(tokens) is not int or tokens < 0:
        raise ValueError("invalid token_count")
    # 本示例固定第10节的舍入约定。历史字段有差异时应查版本，不暗中改写。
    expected = int(round(max(0, min(score, 5))))
    if level != expected:
        raise ValueError("score/int_score mismatch under this convention")
    return level, tokens


def filter_jsonl(source, target, threshold):
    check_threshold(threshold)
    docs = kept_docs = total_tokens = kept_tokens = 0
    for number, line in enumerate(source, 1):
        if not line.strip():
            continue
        row = json.loads(line)
        level, tokens = validate(row)
        docs += 1
        total_tokens += tokens
        if level >= threshold:
            target.write(json.dumps(row, ensure_ascii=False) + "\n")
            kept_docs += 1
            kept_tokens += tokens
    return {"threshold": threshold, "docs": docs, "kept_docs": kept_docs,
            "total_tokens": total_tokens, "kept_tokens": kept_tokens,
            "document_retention": kept_docs/docs if docs else None,
            "token_retention": kept_tokens/total_tokens if total_tokens else None}


def tests():
    # 教学造数，三个阈值共用同一评分集合，不是真实FineWeb统计。
    data = [
        {"id": "a", "score": 1.0, "int_score": 1, "token_count": 900},
        {"id": "b", "score": 2.0, "int_score": 2, "token_count": 100},
        {"id": "c", "score": 2.9, "int_score": 3, "token_count": 200},
        {"id": "d", "score": 4.2, "int_score": 4, "token_count": 100},
    ]
    text = "\n".join(json.dumps(row) for row in data)
    results, ids = [], []
    for threshold in [2, 3, 4]:
        target = io.StringIO()
        r = filter_jsonl(io.StringIO(text), target, threshold)
        results.append(r)
        ids.append({json.loads(line)["id"] for line in target.getvalue().splitlines()})
    assert ids == [{"b", "c", "d"}, {"c", "d"}, {"d"}]
    assert ids[2] <= ids[1] <= ids[0]
    assert [r["kept_tokens"] for r in results] == [400, 300, 100]
    assert [r["kept_docs"] for r in results] == [3, 2, 1]
    assert results[1]["document_retention"] == 0.5
    assert math.isclose(results[1]["token_retention"], 300/1300)
    assert filter_jsonl(io.StringIO(" \n"), io.StringIO(), 3)["token_retention"] is None
    failures = [dict(data[0], score=math.nan), dict(data[0], score=math.inf),
                dict(data[0], int_score=True), dict(data[0], int_score=6),
                dict(data[0], token_count=-1), dict(data[0], token_count=2.5),
                dict(data[0], int_score=3), dict(data[0], score=True)]
    for row in failures:
        try:
            validate(row)
        except ValueError:
            pass
        else:
            raise AssertionError(row)
    for threshold in [-1, 6, True, 3.0]:
        try:
            check_threshold(threshold)
        except ValueError:
            pass
        else:
            raise AssertionError(threshold)
    print("3 threshold outputs, nesting/retention/empty checks, 12 rejection cases passed")
    print(json.dumps(results, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--input")
    parser.add_argument("--output")
    parser.add_argument("--threshold", type=int, default=3)
    args = parser.parse_args()
    if args.self_test:
        tests()
    else:
        if not args.input or not args.output:
            parser.error("provide --input and --output, or --self-test")
        # 禁止同路径覆盖；输出exclusive create，不覆盖已有文件。
        from pathlib import Path
        if Path(args.input).resolve() == Path(args.output).resolve():
            parser.error("input and output must differ")
        check_threshold(args.threshold)
        with open(args.input, encoding="utf-8") as source, open(args.output, "x", encoding="utf-8") as target:
            print(json.dumps(filter_jsonl(source, target, args.threshold), ensure_ascii=False))
```

### 9.3 CLI与造数手算

```bash
python3 filter_demo.py --self-test
# 只对自己的本地已评分记录运行；新输出路径，不能覆盖已有文件
python3 filter_demo.py --input scored.jsonl --output kept-score3.jsonl --threshold 3
```

| 教学文档 | score | int_score | token_count |
|---|---:|---:|---:|
| A | 1.0 | 1 | 900 |
| B | 2.0 | 2 | 100 |
| C | 2.9 | 3 | 200 |
| D | 4.2 | 4 | 100 |

总4篇、1300 token。阈值2保留B/C/D共400；3保留C/D共300；4保留D共100。阈值3文档率50%、token率约23.08%；三种集合嵌套。不是FineWeb真实分布。

实际标准库自测输出：`3 threshold outputs, nesting/retention/empty checks, 12 rejection cases passed`。12个拒绝项是8个非法记录和4个非法阈值，还验证非有限分数、bool、错误等级／计数、固定舍入不一致及空输入。CLI读取／写入也只在隔离临时造数目录验证，不上传、不碰正式语料。

### 9.4 工程边界

输出使用exclusive create防覆盖，输入输出不得同路径。遇到非法JSON、缺字段或中途异常可留下部分输出，**不具备事务性发布**；生产需要临时文件／完成标记、显式失败、分片恢复、来源日志与统计。

标准库检查只验证字段与筛选逻辑，不验证教师真实性、分类器鲁棒性或下游训练收益。`token_count`的来源tokenizer仍需单独固定；代码不从字符数猜token数。

### 9.5 本次图表复算做了什么？

本地读取固定JSON，逐项验证350B柱图与曲线末点相同、每种语料八任务平均等于aggregate，计算短表、任务差值和首次记录交点。结果：

```text
MMLU: +4.475981pp / +13.576185% relative
ARC: +11.349997pp / +24.673906% relative
aggregate: +1.953248pp
HellaSwag: -2.999997pp
PIQA: +0.800002pp
all long bar/curve endpoints and 8-task aggregates match
```

这些复算不是重训或从原始预测重现评测。PNG与JSON分别保留，未修改图片以迎合数值，不把两种展示当作独立实验。

## 十、相关后续研究与验证改进

### 10.1 风格鲁棒性：2026年一手研究

*Is a Document Educational or Just Wikipedia-Style? – Pitfalls of Classifier-Based Quality Filtering*，v1，2026-05-21。[^style]

研究以Qwen2.5-72B-Instruct把网页改写为Wikipedia风格，再对比教育评分；其100,000样本实验中FineWeb-Edu平均分1.19→1.49。正文描述阈值3约6%改写记录从原低分进入保留，摘要概括约7%，本节不把两者硬合成同一精确值。该论文还讨论领域与人类标注差异，但这里不据非随机小样本外推全量标签误差。

重要启示：呈现方式可能影响阈值判断，评分提升不必等于新增知识。**自动改写不能保证语义完全不变**，作者明确承认输出噪声与数字近似；论文未直接测量这种变化对下游预训练造成多少损害。不能据此宣布FineWeb-Edu无效，适合用作格式扰动／域分层／人工抽查设计的依据。

### 10.2 多维目标：Edu-QuRating当前已核对v2

*Edu-QuRating: Multi-Dimensional Educational Data Curation with Distilled Pairwise Judgements*，本次核对最新可读版本为**v2，2026-09-10**，不是只读取v1就宣称最新。[^multidim]

它将教育相关标准、LLM文档对偏好及蒸馏评分器结合，区分事实性、教学结构、吸引力、学习者适配等维度，并在有限matched single-run预训练比较中报告改善集中于部分任务。此处不把其对评判器的一致率当人类正确率，不把其数据集／架构与原FineWeb-Edu实验混成直接排名。

与本节相关的机制是：通用教育总分可能不足以表达特定学习者、领域和用途；让评分维度和下游目标对齐，不等于简单把原阈值提高。这里仅作有来源的后续研究补充，不另行批量创建论文笔记或完整讲其GRPO部分；未来单篇精读时再分别按工作流成文。

### 10.3 怎样改进验证？

以下是工程／研究建议，不是声称原文全部做过：

1. 固定评分器与输入，扫阈值，统计两种保留率、领域／长度／来源组成。
2. 先短实验筛候选，再跨批次、长训练和多seed验证；保留逐任务退化。
3. 对阈值边界抽查标签，对格式改写和提示注入做鲁棒性测试，检查与人工目标是否一致。
4. 结合预算检查小池重复曝光，必要时比较更低阈值、混合语料或多维评分，而不只最大化一个分数。
5. 对Agent数据重新验证任务完成、工具参数、反馈和安全信号；教育分不能直接等同轨迹质量。

本次网页检索接口未返回可用结果，随后直接读取上述一手页面及版本记录；不宣称穷尽截至2026-12-29的全部最新论文。原图／JSON来自固定来源，后续研究与2024历史方法分层说明。

## 十一、面试答案与下一篇

### 问：为什么不选最高教育阈值？

> 高阈值改变数据覆盖，不只是提高单篇分数。短实验中阈值4的MMLU／ARC更好，但HellaSwag／PIQA明显退化，作者因此选3作为整体取舍。长实验进一步检查全部批次与更长预算，仍存在任务退化；它不是所有任务的共同最优。

### 问：怎样证明数据筛选有效？

> 不能只看分类器对教师标签的F1，要固定模型、训练预算和评测协议，比较筛选前后下游结果，并同时看逐任务、曲线、保留率和重复曝光。平均数会掩盖退化，单批短实验也不能代表全部数据；还需跨分布及统计验证。

### 问：删92%为什么还能提高？

> 筛选把有限预算更多投向某些知识相关内容，但被删不等于垃圾，可能仍有其他领域价值。高阈值也可能损失覆盖或增加重复训练。15T、1.3T、92%是原文约数，不能当精确全量统计；文档率和token率还要区分。

### 问：10倍token效率是什么意思？

> 是特定任务、模型和语料对照中达到相近成绩所需训练token的比较，不是所有任务或全部成本降低十倍。首次越线、持续达到、平滑及目标定义会改变比值；评分、I/O与标注成本也要计入总预算。

### 问：怎样让这套流程适合Agent？

> 先明确目标轨迹质量，再验证任务完成、工具调用与安全信号。教育分可作为某些知识用途的辅助特征，但不能直接按教材风格或高教育分决定Agent轨迹价值，仍需验证筛选数据的训练效用。

### 本节收束

**数据筛选最终优化的是目标模型在目标任务上的学习，不是评分器分数或删除比例。**

下一单元：**12 · 时间批次与合成数据**。下一次“继续”才启动，不创建待讲空文件，不把11加入08或09的大文件。

## 参考资料

[^original]: [FineWeb博客固定源HTML](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/1b55b511817f80d5ceaa822a58070ed3685831c5/src/index.html)，Filtering and results及FineWeb-Edu引入。2026-12-29实时重新读取与前次副本字节一致；源段落支持15T、6000GPU-hours、阈值取舍、8B／350B、92%／1.3T和score-2的5.4T叙述。
[^short]: [固定短实验图与任务JSON目录](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/tree/1b55b511817f80d5ceaa822a58070ed3685831c5/assets/data/plots/edu-8k)及[原始阈值PNG](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/1b55b511817f80d5ceaa822a58070ed3685831c5/assets/images/edu-8k.png)。全部7个任务JSON与index已读取；PNG只显示MMLU。
[^long]: [固定350B柱图任务JSON目录](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/tree/1b55b511817f80d5ceaa822a58070ed3685831c5/assets/data/plots/edu-100k)及[原始350B PNG](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/1b55b511817f80d5ceaa822a58070ed3685831c5/assets/images/edu-100k.png)。逐任务与aggregate均已读取并核对，非重新训练。
[^curves]: [固定训练曲线JSON目录](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/tree/1b55b511817f80d5ceaa822a58070ed3685831c5/assets/data/plots/edu_ablations)及[原始总览PNG](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/1b55b511817f80d5ceaa822a58070ed3685831c5/assets/images/edu_ablations.png)。末点聚合、与柱图一致性及MMLU首次记录交点本地复算；不恢复PNG全部处理或历史10x判据。
[^notebook]: [固定绘图notebook](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/1b55b511817f80d5ceaa822a58070ed3685831c5/notebooks/ablation_fw_edu.ipynb)，读取cell中的指标、分组与横轴变换；未运行其下载、安装及绘图程序，不依赖未取得日志证明精确原配置。
[^scorer]: [评分器推理代码固定revision](https://huggingface.co/HuggingFaceFW/fineweb-edu-classifier/blob/284663cbb2dabf9bda30d8f8cc49601251ee1631/src/run_edu_bert.py)。score／int_score规则已在10核对，不执行上传脚本，不视作全部生产过滤流程。
[^paper]: [FineWeb论文v2，2024-10-31](https://arxiv.org/html/2406.17557v2)，教育筛选长实验写1.71B，Fig.11以Matrix／约38B与300B比较，MMLU及ARC改善以粗数概括。与博客、发布图分来源列示。
[^dataset]: [初始v1.0.0固定卡片](https://huggingface.co/datasets/HuggingFaceFW/fineweb-edu/blob/fc9850dff5e2d0f8f776efe41b24a1c49556cfc5/README.md)、[本次main固定卡片](https://huggingface.co/datasets/HuggingFaceFW/fineweb-edu/blob/87f09149ef4734204d70ed1d046ddc9ca3f2b8f9/README.md)及[score-2固定卡片](https://huggingface.co/datasets/HuggingFaceFW/fineweb-edu-score-2/blob/74a19fcb9c3b0aadb0e000d16838be8c52054ae6/README.md)。2026-12-29核对API／refs和卡片，main仍指v1.4.0；仅小型材料读取，未统计全量parquet。
[^style]: [Is a Document Educational or Just Wikipedia-Style?，v1，2026-05-21](https://arxiv.org/html/2605.23721v1)。已读全文、实验与Limitations，区分摘要约7%与正文FineWeb-Edu约6%叙述；自动改写及特定样本结果不能外推为客观标签错误率或下游损害。
[^multidim]: [Edu-QuRating v2，2026-09-10](https://arxiv.org/html/2609.09425v2)及[论文版本记录](https://arxiv.org/abs/2609.09425)。本次从v1页面发现v2后继续读取最新v2全文和版本信息；仅讲与数据选择有关的增量及single-run边界，不宣称全任务胜出或人工正确率。
