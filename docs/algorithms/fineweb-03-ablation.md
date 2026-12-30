---
title: FineWeb 03：消融与评测设计
description: 本节属于数据方案的实验设计与验证。02 讨论怎样判断数据质量，本篇具体问：分数提高怎样归因于某个数据处理步骤，而非模型、训练量、抽样或评分方式改变？
date: 2026-12-28
category: 算法
tags:
  - 精读
  - FineWeb
  - 预训练数据
  - 消融实验
  - 评测
  - LightEval
readingTime: 约 22 分钟
---

# FineWeb 03：消融与评测设计

> **原文位置**：Web data → Ablations and evaluation setup，第一章的第四小节。
> **本篇范围**：单步骤对照、原文训练配置、任务和提示、公开分数聚合、评价统计与复现边界。不提前讲正文提取算法。
> **实际核验**：2026-12-28（Asia/Shanghai）成功读取完整原文、官方任务文件及评价数据。原实验设置与当前库实现分别标注。
> **上一篇**：[02 · 什么是好数据](/algorithms/fineweb-02-good-data)。
> **目录**：[FineWeb 精读目录](/algorithms/fineweb-index) · [大模型学习笔记总览](/algorithms/llm-notes-overview)。

## 阅读导航

- [问题与方法全景](#一这一节大概是干什么的)
- [对照、抽样与条件效应](#二消融必须明确变量和比较对象)
- [预算、步数与较长确认](#三fineweb-的原始训练配置)
- [任务家族、MMLU 与提示](#四任务配置与提示也是实验变量)
- [评分公式及长度取舍](#五选择题-log-likelihood-与规范化)
- [八列平均与复算](#六公开-aggregate-score-的实际口径)
- [任务信号与条件](#七原文三条-early-signal-筛选标准)
- [样本数、成对评价和误差](#八评价上限与不确定性)
- [代码和边界](#九可运行的统计核验)
- [公开内容、未锁定项与比较](#十复现合同与后续研究)
- [面试、收束和衔接](#十一面试答案原图与下一篇)
- [一手来源](#参考资料)

---

## 一、这一节大概是干什么的？

### 1.1 类别、核心问题与方法全景

本节属于**数据方案的实验设计与验证**。02 讨论怎样判断数据质量，本篇具体问：**分数提高怎样归因于某个数据处理步骤，而非模型、训练量、抽样或评分方式改变？**

原文基本方法：[^original]

```text
同一份原始数据
    ├─ 使用待检查步骤 → 语料A → 训练模型A
    └─ 去掉待检查步骤 → 语料B → 训练模型B
                                  ↓
                    同任务、同评分协议 → 比较
```

ablation（消融）是有控制地去掉组件，而不是任意比较两个模型。原文要求两边参数规模、架构超参数、随机抽取的训练 token 数相同；主要区别是训练数据。

### 1.2 本节贡献、边界与贯穿例子

假设检查“移除高度重复页面”的规则：应用／移除规则，其余处理与模型训练评价尽量相同。这样接近测定该步骤在当前设置中的效果。

本篇教你读懂实际配置和评分口径，不宣称复现了完整1.82B训练，也不把一个消融结果推广到所有管线／规模。下文数字统计均区分原文配置、公开数据复算与教学例子。

---

## 二、消融必须明确变量和比较对象

### 2.1 为什么不能同时改数据、模型与训练量？

如果应用过滤的模型还换了 tokenizer、增加训练量、修改架构或使用不同提示，即使分数更高，也不能单独归因于过滤。

应事先列出：待变步骤、其他数据处理、抽样、训练配置、评分协议。原文明确固定参数量、架构超参数和训练 token 数，不在本小节给出所有随机性的完整控制细节。[^original]

### 2.2 去掉一个步骤，仍会改变多个数据属性

过滤影响数量、来源比例、长度和重复。实验测到的是：**该步骤在既定管线、抽样、预算和任务条件下的总体效果**。不能仅凭分数区分提升来自去噪还是来源重平衡。

步骤还可能交互：两个规则分别删除同类教程，各自有效，组合后可能过度删除。单步骤消融不自动测定所有组合的效应。这是实验解释，不是本篇宣称作者已验证了该例子。

### 2.3 等 token 与单 epoch 的解释

原文从两种版本各随机抽取等量 token、单epoch训练。应理解为对各自抽出的训练子集一次遍历，而非对过滤前后完整语料各训练一遍。[^original]

教学例子：过滤前1000B，过滤后600B，两边各抽28B进行一次遍历。如果过滤后只剩10B却循环至28B，重复曝光就是额外变量，不能悄悄称作同样的单epoch实验。

随机抽样还需记录文档边界、token截取和packing等实际协议；本小节没有足够细节逐项复现这些实现，不能编造。

---

## 三、FineWeb 的原始训练配置

### 3.1 原文参数表

| 项目 | 原文设置 | 注意口径 |
|---|---|---|
| 参数量 | 1.82B | 包含embedding |
| 架构 | Llama架构 | 不是自动等同于某个现成checkpoint |
| 序列长度 | 2048 | 训练设置，不是当前模型通用值 |
| global batch | 约200万token | 不是文档数或每卡batch |
| tokenizer | GPT-2 | 与架构名称是不同选择 |
| 多数短消融 | 约28B token | 较低成本筛选 |
| 长训练 | 350B token | 检查相对改善 |
| 训练工具 | Nanotron | 原文工具 |
| 评价工具 | LightEval | 提示与指标也需对应版本 |

以上为原文当时实验，不推荐未经考虑照搬。[^original]

### 3.2 全局token batch与步数估算

全局batch可能由设备、micro-batch和梯度累积组成，原文没有在本小节给出完整分解。

教学估算：

$$
K\approx\frac{D}{B_{\mathrm{tok}}}
$$

- $K$：优化更新次数。
- $D$：累计训练token数。
- $B_{\mathrm{tok}}$：每次更新的全局token数。
- $\approx$：近似，因为原文规模是约数。

$$
K_{28B}\approx\frac{28\times10^9}{2\times10^6}=14000
$$

$$
K_{350B}\approx175000
$$

$10^9$ 是十亿，$10^6$ 是百万，下标表示预算情形。没有精确global batch和训练配置时，不冒充确切训练日志。

### 3.3 Chinchilla不是固定倍数口诀

原文称28B接近此模型规模的Chinchilla optimal预算。[^original][^chinchilla]

$$
\frac{28}{1.82}\approx15.38
$$

即约15.4个token／参数。Chinchilla讨论特定计算预算下模型规模和数据量的联合分配，不是任意模型都必须恰好训练20倍参数量token的定理。

这属于作者近似预算选择；不能为了凑20倍把原文改成36.4B，也不能声称超过这一比例无效。

### 3.4 长训练检查什么？

$$
\frac{350}{28}=12.5
$$

token预算扩大约12.5倍，检查早期相对改善是否保持。可能出现排序稳定、后期追平或某些任务退化。

长训练增强证据，不自动证明最终更大模型相同排序。本文未训练这些模型，不给虚构曲线。

---

## 四、任务配置与提示也是实验变量

### 4.1 八个任务家族与65个配置

原文列八个家族：CommonsenseQA、HellaSwag、OpenBookQA、PIQA、SIQA、WinoGrande、ARC、MMLU。它们涉及常识、情境续写、物理／社会判断、科学与多学科知识等，但名称不等于纯净完整的能力测量。[^original]

公开任务文件具体包含：[^tasks]

- 六个非ARC、非MMLU配置；
- ARC Easy和Challenge两个配置；
- MMLU 57个学科配置。

合计8个非MMLU配置加57个MMLU，共65个。**任务家族数、配置数、最后平均列数不是同一口径。**

### 4.2 预测字母与完整答案的区别

传统教学形式：

```text
问题……
A. 30秒
B. 60秒
答案：
```

只评价字母可能混入答题协议学习。作者文件说明小型／非指令模型在默认字母目标上可能接近随机，因此自定义MMLU用完整答案作为候选。[^tasks]

本次隔离运行官方mmlu_prompt函数，得到自拟问题的结构：

```text
query:
The following are questions about computer science.
Question: Which timeout?
Answer:

choices:
" 30 seconds"
" 60 seconds"

gold_index: 0
```

开头空格属于实际候选文本，不能随意删除；正确答案索引从0开始。函数把subject中的下划线替换成空格。

完整答案评分并不证明所有模型都更好或提示敏感性消失。此处只运行提示构造，未执行模型评价。

---

## 五、选择题 log-likelihood 与规范化

### 5.1 条件对数似然选择

教学评分形式：

$$
\ell_j=\sum_{t=1}^{n_j}\log p_\theta(y_{j,t}\mid q,y_{j,<t})
$$

$$
\hat j=\arg\max_j\ell_j
$$

| 符号 | 意义 |
|---|---|
| $j$ | 候选答案编号 |
| $q$ | 问题及提示上下文 |
| $y_{j,t}$ | 候选$j$第$t$个token |
| $y_{j,<t}$ | 同候选在该位置之前的前缀 |
| $n_j$ | 候选token数 |
| $p_\theta$ | 模型条件概率，$\theta$为参数 |
| $\log$ | 自然对数，连乘概率变成累加 |
| $\ell_j$ | 整个候选对数似然 |
| $\hat j$ | 预测的候选编号 |
| $\arg\max$ | 找到得分最大的编号 |

候选A得-3、B得-4，原始总分选择A。负数大小不能弄反。公式用于说明log-likelihood评价，实际prompt/token边界须按evaluator协议。

### 5.2 长度规范化也在改变评价准则

教学形式：

$$
\tilde\ell_j=\frac{\ell_j}{c_j}
$$

$c_j>0$是明确规定的有效非空候选长度，可能按字符或token；波浪号表示经过规范化的得分，$\tilde\ell_j$不表示概率。

假设按字符：A是-3／3=-1，B是-4／8=-0.5，规范化后选择B。候选更长会受原始累加影响，规范化则引入另一种准则，并非无偏的“真分数”。

官方任务文件同时要求原始log-likelihood准确率与loglikelihood_acc_norm_nospace。[^tasks]

本次核对的较新LightEval字符规范化源码用字符串长度，ignore_first_space=True时只从字符长度分母中扣除一个前导ASCII空格，累计对数似然分子不因此改变。空串或仅空格候选需先拒绝，避免零长度分母。**仅用来解释实现，不锁定为2024年完整评价环境。**字符／token规范化不得混用，acc与acc_norm可能不同。[^metric-code]

---

## 六、公开 aggregate score 的实际口径

### 6.1 公开数据复算，而不是根据字段猜测

作者CSV包含多个指标，本次按以下八列重算：[^results]

```text
commonsense_qa/acc_norm
hellaswag/acc_norm
openbookqa/acc_norm
piqa/acc_norm
siqa/acc_norm
winogrande/acc_norm
arc/acc_norm
mmlu/acc_norm
```

$$
S=\frac18\sum_{j=1}^{8}s_j
$$

$S$为此CSV的aggregate score，$s_j$为上述家族列。1176行均一致，最大浮点误差约$5.6\times10^{-17}$。

CSV另有SciQ列，但不在八列平均中；也不能把所有acc和acc_norm列一起平均。此复算仅证明该公开文件的顶层口径，**未因此证明ARC子任务／MMLU学科内部是题数加权**。

### 6.2 手算与解释

教学八列：$[0.4,0.6,0.3,0.7,0.5,0.6,0.4,0.3]$。

$$
S=\frac{3.8}{8}=0.475=47.5\%
$$

总分更高仍可能掩盖逐任务下降。比较必须记录任务集合、提示、指标、样本上限和聚合方法。

---

## 七、原文三条 early-signal 筛选标准

原文在本节明确列三条；02引用的FineWeb2四条是后续研究，不与本节混淆。[^original]

### 7.1 同数据不同抽样的结果波动较小

希望信号对处理效果比对偶然抽中的数据更敏感。

教学例子：A为47.2/47.4/47.3，B为48.4/48.6/48.5，差异较清楚；如果每方案波动三四分而差异零点几分，则难判断。

原文此标准不等于公布每个步骤所有seed结果；未明确报告时不假定已经做了任意次数重复训练。

### 7.2 随训练总体单调或近似单调改善

频繁剧烈跳动会使checkpoint选择影响结论。但这是选择高信号任务的规则，不是所有非单调曲线都意味着训练错误。

例如A/B曲线只有某一检查点交叉，需要看整体过程，不只挑对自己有利的点。

### 7.3 早期明显超过随机基线

接近随机难区分方案。原文提“至少几倍标准差”，但本小节未规定唯一的方差估计公式。下面Bernoulli推演不能冒充作者实际统计流程。

---

## 八、评价上限与不确定性

### 8.1 1000样本的成本与统计取舍

原文较长benchmark上限1000样本，报告当时单节点8GPU评价少于5分钟、与训练并行。[^original][^tasks]

这是历史运行结果，不是任意八GPU速度保证；不是所有任务都有1000题，也不意味着全MMLU只评价1000题。实际上限的作用范围需对照任务配置与evaluator。

教学假设：每题独立、四选一随机猜测，$p_0=0.25$、$n=1000$。

$$
\mathrm{SE}\approx\sqrt{\frac{p_0(1-p_0)}{n}}
=\sqrt{\frac{0.25\times0.75}{1000}}
\approx0.01369
$$

SE是本假设下样本准确率的标准误，约1.37个百分点；$n$为题数。不包含训练抽样、提示偏差与题目相关性，不能用于所有候选数或加权指标。

10000减为1000时，在相同假设下SE放大：

$$
\sqrt{\frac{10000}{1000}}=\sqrt{10}\approx3.16
$$

省评价成本会降低小差异分辨力。

### 8.2 尽量在同一批题上比较

不同题目子集还会混入难度差异。同题教学数据：

| 情形 | 题数 |
|---|---:|
| 两模型都对 | 580 |
| 仅A对 | 20 |
| 仅B对 | 60 |
| 都错 | 340 |

A为60%，B为64%。差值：

$$
\Delta=\frac{60-20}{1000}=0.04
$$

$\Delta$为B减A，4个百分点，不是相对提升4%；相对A的比例约$4/60=6.67\%$。

定义每题正确性$a_i,b_i\in\{0,1\}$与$d_i=b_i-a_i$；$i$为题号，$d_i$取-1/0/1。

bootstrap应一起重抽同题对／$d_i$，而非独立打乱两模型题目。它衡量给定模型的评价不确定性，不替代多次训练seed实验，也不证明数据改动的因果性。

### 8.3 正态近似与适用条件

对独立题目推演：均值$\bar d=0.04$，样本标准差$s_d$，标准误：

$$
\mathrm{SE}_{\bar d}=\frac{s_d}{\sqrt n}\approx0.0088588
$$

$s_d$使用$n-1$作样本方差分母。近似95%区间：

$$
\bar d\pm1.96\,\mathrm{SE}_{\bar d}
\approx[0.0226,0.0574]
$$

1.96来自标准正态近似，$\pm$表示加减；区间约2.26–5.74个百分点。小样本、题目相关或特殊分布需另行处理，不称精确区间。

本次成对bootstrap教学实验使用 `seed=0`、`reps=2000`：每次对1000个逐题差值有放回抽样并求均值，将2000个均值升序排列，取从0开始的索引50和1950，得到约[0.023,0.058]。这是本文教学分位数取法，不是论文原模型的区间；不能把不同任务、学科或训练seed简单当作这些独立题目。

---

## 九、可运行的统计核验

### 9.1 同题差值与标准误

纯标准库，不训练模型，不运行LightEval。

```python
import math
import statistics

def paired_summary(a, b):
    if len(a) != len(b) or len(a) < 2:
        raise ValueError("need aligned predictions")
    if any(
        type(x) is not int or x not in (0, 1)
        for x in [*a, *b]
    ):
        raise ValueError("correctness must be integer 0/1")
    differences = [y - x for x, y in zip(a, b)]
    mean = statistics.mean(differences)
    se = (
        statistics.stdev(differences)
        / math.sqrt(len(differences))
    )
    return mean, se

a = [1] * 580 + [1] * 20 + [0] * 60 + [0] * 340
b = [1] * 580 + [0] * 20 + [1] * 60 + [0] * 340
print(sum(a) / len(a), sum(b) / len(b))
print(paired_summary(a, b))
```

实际输出：

```text
0.6 0.64
(0.04, 0.008858807960356659)
```

zip对齐同题，differences保存逐题差值，stdev是样本标准差。检查等长度、至少两题、严格0/1整数，排除布尔和非法值。对应题是否真对齐由调用者保证，函数无法凭两条数组识别题目。

### 9.2 顶层八列平均的教学代码

```python
scores = [0.4, 0.6, 0.3, 0.7, 0.5, 0.6, 0.4, 0.3]
print(sum(scores) / len(scores))
```

输出0.475。这里只演示明确的八列合同，不实现通用benchmark聚合器。

### 9.3 本次核验与运行边界

- 两个候选代码块实际运行，输出与手算一致。
- 独立标准库脚本检查配对长度、非法正确性、相同模型、bootstrap、随机基线与预算计算。
- 对公开CSV的1176行重算八列平均，不执行作者notebook或其中联网／文件操作。
- 从官方任务文件AST提取mmlu_prompt函数，用教学Doc替身运行，验证问题、候选与gold_index。未导入完整LightEval、未调用模型。
- 没有复现1.82B训练或真实benchmark评价；示例结果不证明数据方案优劣。

---

## 十、复现合同与后续研究

### 10.1 公开了任务不等于锁定完整环境

原文当时写“soon”会提供Nanotron消融配置。这是历史说明，不能当作本次已取得完整配置的证据。[^original]

本次核对原文参数、公开任务与CSV、作者相关notebook和较新LightEval实现；没有锁定2024原始训练的所有配置。优化器、学习率日程、精确batch分解、全部seed和依赖版本等仍需对应证据。

| 内容 | 本次状态 |
|---|---|
| 原文配置与任务定义 | 读取核对 |
| 预算／统计数字 | 标准库计算 |
| 顶层aggregate与提示函数 | 公开文件核验 |
| 原始训练、完整LightEval运行 | 未复现 |

### 10.2 怎样开始复现，而不是照抄历史CLI？

官方任务文件给出历史命令结构；本篇不把旧CLI宣传为今天保证运行。先固定训练／评价仓库版本，核对依赖与任务格式。

建议记录：

1. 原始数据版本及所变步骤。
2. 抽样seed、固定token、是否重复和边界策略。
3. 模型、tokenizer、packing、优化器与日程。
4. global batch分解、训练步数与checkpoint。
5. 任务版本、prompt、候选目标和metric。
6. 相同题目子集、随机抽样、上限与聚合方法。
7. 多训练seed、题目级不确定性和逐任务表现。

这些是工程复现清单，不声称原文已公开每一项。

### 10.3 后续研究的相关增量

本次于2026-12-28读取DCLM与FineWeb2一手论文：DCLM将数据方案比较组织成共同数据基础、训练与多任务评价平台；FineWeb2更明确给出early-signal选择条件。[^dclm][^fineweb2]

这些是补充研究，不称当天新论文，不证明小模型结果无限外推。范围限于上述来源，不添加无关模型排名。

---

## 十一、面试答案、原图与下一篇

**问：数据消融怎样设计？**

> 固定模型、训练曝光和评价协议，只改变明确的数据处理步骤，并记录数量与分布变化。测到的是该步骤在当前管线与预算下的总体效果，不自动推广到所有规模和组合。

**问：平均分为什么不能直接比较？**

> 先核对任务、提示、指标、子任务聚合和样本上限。原始与规范化准确率、家族平均不是同一口径，还要看逐任务退化和波动。

**问：同题评价为什么还不够？**

> 它控制题目差异，但不控制训练抽样与优化随机性。题目级统计和多seed训练衡量不同不确定性，不能相互替代。

**问：28B与350B各有什么作用？**

> 28B较低成本筛选，350B检查更长训练下改善是否保持。长训练增强证据，但不自动证明更大最终模型相同提升。

自测：

- ☐ 区分组件的条件总体效应与所有组合都有效。
- ☐ 解释等token／随机子集单epoch，不能悄悄重复小语料。
- ☐ 拆解1.82B、global batch和近似更新次数。
- ☐ 说明Chinchilla不是严格20倍token口诀。
- ☐ 区分8家族、65配置与8列顶层平均。
- ☐ 解释完整答案prompt与字母目标、前导空格。
- ☐ 手算log-likelihood和字符规范化导致排序不同。
- ☐ 说明1176行CSV核验只支持顶层聚合。
- ☐ 区分原文三条件与后续FineWeb2四条件。
- ☐ 手算样本上限、4个百分点、相对提升与成对SE。
- ☐ 说明题目级统计不能替代训练seed。
- ☐ 列出尚未锁定的复现项，不夸大运行状态。

**原图状态**：Ablations and evaluation setup完整小节包含正文、列表和aside链接，没有img／figure或相应机制、实验图号。不存在应嵌却未取得的原图，不借后续正文提取／过滤曲线作为本节证据。流程和表格是自拟解释。

四句总结：固定数据训练评分合同；家族配置指标不混用；题目统计与训练随机性分开；长训练不是无限外推。

**下一篇：04 · 正文提取（Starting point: text extraction）。**本次停在此处，不提前创建下一文件或讲解提取算法。

---

## 参考资料

[^original]: HuggingFaceFW，[FineWeb原文](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1)与[源HTML](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/src/index.html)，Web data → Ablations and evaluation setup。2026-12-28成功获取；用于对照设计、1.82B训练配置、三条件、任务列表和历史评价时长。
[^tasks]: HuggingFaceFW，[lighteval_tasks.py](https://huggingface.co/datasets/HuggingFaceFW/fineweb/blob/main/lighteval_tasks.py)。2026-12-28获取，SHA256 `2d8f4eaa627f4bbe987d7e5fe13b291f9fb317e695e25a967f626d25874498a7`。用于65配置、完整答案MMLU提示、metric与1000样本说明；文件的历史CLI不保证当前版本可直接运行。
[^results]: HuggingFaceFW，[eval_results.csv](https://huggingface.co/datasets/HuggingFaceFW/fineweb/blob/main/eval_results.csv)。2026-12-28获取，SHA256 `fdca4a2788c549ecbd8eaa2811a7e8012084382ab3c038441679a304d71ee5e1`。本篇重算1176行8列acc_norm与agg_score；不由此推定内部子任务聚合。
[^metric-code]: LightEval，[normalizations.py](https://github.com/huggingface/lighteval/blob/b97a6533bec22c4184b88526366fdf5d73d502c9/src/lighteval/metrics/normalizations.py)。2026-12-28核对固定提交，提交时间2026-10-29；用于当前字符长度与前导空格规范化解释，不充当2024原始版本证明。
[^chinchilla]: Hoffmann等，[Training Compute-Optimal Large Language Models](https://arxiv.org/html/2203.15556)，2022。用于计算预算与参数／数据共同分配背景；本篇不将其近似规律当任意场景的精确倍数。
[^dclm]: Li等，[DataComp-LM: In search of the next generation of training sets](https://arxiv.org/abs/2406.11794)，2024。用于受控数据实验平台的后续比较，不复现其训练结果。
[^fineweb2]: Penedo等，[FineWeb2原论文](https://arxiv.org/html/2506.20920v1)，2025。用于后续early-signal的明确评价选择，与本节原文三条原则区分。
