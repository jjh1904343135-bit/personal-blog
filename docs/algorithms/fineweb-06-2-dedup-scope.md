---
title: FineWeb 06-2：去重范围与单批次实验
description: 本节属于数据去重范围的选择与训练实验。06-1讲如何发现重复，本篇问：MinHash定义不变时，只在单批次去重与跨历史批次去重，为什么可能产生不同模型结果？
date: 2026-12-29
category: 算法
tags:
  - 精读
  - FineWeb
  - 数据去重
  - 跨批次去重
  - 采样权重
  - 面试
readingTime: 约 20 分钟
---

# FineWeb 06-2：去重范围与单批次实验

> **原文位置**：Deduplicating the data的两个连续小节More deduplication is always better, right?与Taking a step back: individual dump dedup。
> **范围**：跨批次失败、旧批次保留／移除池实验、独立批次去重、分布解释及边界。不提前讲效果测量与其他全局方案。
> **实际核验**：2026-12-29（Asia/Shanghai）成功读取完整原文、三张原PNG及对应JSON、一手后续资料；没有训练模型或全量去重。
> **上一篇**：[06-1 · 去重目的与MinHash、LSH](/algorithms/fineweb-06-1-minhash)。
> **目录**：[FineWeb阅读目录](/algorithms/fineweb-index) · [大模型学习笔记总览](/algorithms/llm-notes-overview)。

## 阅读导航

- [全景与证据分层](#一这一节大概是干什么的)
- [范围、时间方向与保留](#二范围不同同批与跨批次)
- [教学推演](#三为什么删得更多可能改变权重)
- [4T语料池与350B训练](#四实验一跨所有批次去重)
- [数据来源与限制](#五实验二2013-48的保留池与移除池)
- [20T与模型表现](#六实验三独立批次去重)
- [巨大簇、低频与来源偏差](#七机制解释证据与假设要分开)
- [代码与核验](#八可运行的范围例子)
- [工程步骤](#九项目怎样选择去重范围)
- [相关增量与范围](#十后续研究及原图状态)
- [收束与衔接](#十一面试答案与下一单元)
- [一手来源](#参考资料)

---

## 一、这一节大概是干什么的？

### 1.1 类别、问题与方法全景

本节属于**数据去重范围的选择与训练实验**。06-1讲如何发现重复，本篇问：MinHash定义不变时，只在单批次去重与跨历史批次去重，为什么可能产生不同模型结果？[^original]

原文过程：

```text
跨全部批次去重 → 训练几乎不改善
    ↓
检查旧批次保留／移除池 → 移除池训练反而更好
    ↓
改为各批次独立去重 → 表现接近RefinedWeb
```

本节不是全局去重永远有害的定理。关键是：去重改变删除量，还会改变来源、保留集合和训练权重。

### 1.2 证据类型

- 原文与曲线：相应数据池、预算和评价下的结果。
- 作者假设：巨大簇收益、低重复内容偏差与可能的过滤改善。
- 教学例子：范围改变权重的算术，不标记真实质量。
- 工程建议：检查来源与代表策略，不冒充作者全部做过。

原图只供本篇所需的实验解释，不借用06-3的对照；真实数值引自对应JSON。训练合同与平均分口径见 [03 · 消融与评测设计](/algorithms/fineweb-03-ablation)。

---

## 二、范围不同：同批与跨批次

### 2.1 独立批次去重不是不去重

每批仅与自身文档比较，一篇相同教程若每批出现一次，合并后可以保留每批一份。若每批内部有十万副本，仍可消除绝大多数内部重复。

跨批次把多个批次放入比较范围，相同内容可能全部只保留一份。算法与相似参数可以相同，比较范围与保留过程不同。

### 2.2 原文的迭代方向

原文最初从当时较新的2023-50开始，处理2023-40时既内部去重，又与已处理的新批次比较，再向旧批次推进。[^original]

越旧的批次面对更多已处理批次，原文观察到一些最旧批次删除超过90%。这给新记录优先进入已处理集合的机会，不是按质量排序。

不把“旧批比较更多”泛化为每个任意批次比例严格单调；匹配覆盖、输入及代表策略也影响结果。

### 2.3 三个问题分别定义

- 重复怎么判断：见06-1的表面匹配。
- 跟谁比较：本篇同批／跨批范围。
- 保留哪篇：时间、顺序、来源等策略。

同一教程的新旧版本可能有不同价值；新优先不等于质量优先，独特性不等于新知识。

---

## 三、为什么删得更多可能改变权重？

### 3.1 相对上采样，不一定真的复制

某重复教程H从多份压为一份，低重复页面U仍一份。总量缩小，U相对比例增加。若U有价值可能有益，若U为广告／异常文本可能有害。

**独特≠高质量，重复≠低质量。**该变化不证明U被复制，常是剩余分布重平衡。

### 3.2 等长度教学例子

三个批次各有H1四份、H2三份、本批独有U一份；每条100token。H1/H2跨批完全相同，U1/U2/U3不同。

原始24份：

$$
p_U^{\mathrm{raw}}=\frac{3}{24}=0.125
$$

独立去重每批H1/H2/U，合计9份：

$$
p_U^{\mathrm{ind}}=\frac39=\frac13\approx0.333
$$

跨批仅H1/H2/U1/U2/U3共5份：

$$
p_U^{\mathrm{cross}}=\frac35=0.6
$$

$p_U$是U类在等长度记录中的比例，也等于本例token比例；raw/ind/cross分别指原始、独立批、跨批处理。三个U一直只有三份，但比例12.5%→33.3%→60%。

两种去重都保留五种内容，副本权重不同。若真实文档长度不同，要按实际token和抽样权重计算，不用条数直接替代。

U只标记低重复，不是质量标签；这里不声称60%必然坏，代码也不实现MinHash。

---

## 四、实验一：跨所有批次去重

### 4.1 4T池与350B曝光

原文跨90+历史批次迭代MinHash后得到约4T token池，随机抽约350B训练代理模型。与基础过滤但不做这层MinHash的语料相比几乎无改善，低于RefinedWeb。[^original]

4T是可用池，350B是累计训练预算；不是把整个4T跑一遍。基础filtered only仍经过基础过滤，不是原始HTML。

### 4.2 原图一

![FineWeb原图：跨全部批次去重的对照](/images/notes/fineweb/06-2-all-dumps.png)

**原图来源及位置**：More deduplication is always better, right?第一张图，网页未单独编号；资源dedup_all_dumps_bad.png。横轴十亿训练token，纵轴Aggregate Score；橙RefinedWeb、蓝filtered only、粉full MinHash。标题不作为跨全部任务的普遍定理。原图已打开检查可读。[^figure1]

**读图顺序（2026-12-29补充核验）**：先把full MinHash与filtered only配成主要对照，在同一训练曝光处看是否拉开差距；再用RefinedWeb判断外部参照水平。三条线都随训练上升，不等于去重本身有效；要看处理路线之间的差，而不是只看一条线从左到右提高。约4T是候选语料池，不是横轴训练量。

### 4.3 最后共同点与结论强度

JSON最后共同曝光约350.224384B：[^plot1]

| 路线 | aggregate |
|---|---:|
| RefinedWeb | 0.4861010462 |
| filtered only | 0.4696521014 |
| full MinHash | 0.4692615271 |

full减filtered乘100约−0.0391个百分点。说明没有看到预期实质改善，不根据微小最后点差异称统计显著退化。图未展示完整多seed区间。

与RefinedWeb有差距，引出作者检查旧批次。不能只用总删除量替代模型结果。

---

## 五、实验二：2013-48的保留池与移除池

### 5.1 具体规模与粗略百分比

原文2013-48：去重前约490B，迭代后保留约31B，被移除约460B。[^original]

$$
p_{\mathrm{keep}}=\frac{31}{490}\approx6.33\%,\qquad
p_{\mathrm{remove}}=1-\frac{31}{490}\approx93.67\%
$$

分子分母是原文约数，不假装精确；与“删约94%”相容。后文“10%/90%”为更粗概括，不强改这些池规模为精确10%/90%，也不将约490−31与约460的舍入差异当作数据错误。

### 5.2 Originally removed data不是未经处理460B

| 标签 | 实际训练池来源 |
|---|---|
| Originally kept data | 跨批去重保留下来约31B |
| Originally removed data | 原移除约460B，在此集合内部独立去重后约171B |

两边各随机抽约28B训练，不拿460B原池直接比31B。原文估计两池相似重叠约4B，非保证严格不相交。[^original]

这不是训练／测试分割，因此不能仅凭池间相似就叫测试泄漏；但重叠影响两组差异的解释。

### 5.3 原图二

![FineWeb原图：原移除池与原保留池的训练对照](/images/notes/fineweb/06-2-removed-vs-kept.png)

**图注**：同小节2013-48实验图，无网页独立编号；资源removed_data_cross_dedup.png。橙Originally removed是171B再独立去重池，蓝Originally kept是31B池；横轴训练曝光，不是候选池大小。[^figure2]

**读图顺序**：先核对两条线对应的实际训练池，尤其橙线的移除数据已经再做内部独立去重；再固定同一横坐标比较模型成绩。图的意义是检查跨批保留策略是否留下了更适合训练的内容，而不是给每篇被删网页贴上“优质”标签。两池同样抽约28B，不代表两个候选池同样大。

JSON最后曝光约28.311552B：移除池0.4236117732，保留池0.4050002694，相差约**1.8612个百分点**。[^plot2]

作者视觉观察保留池广告、关键词列表和差排版较多，支持保留集合偏差的机制解释，不等于每篇被删内容都更好。

### 5.4 实验能证明到哪里？

它说明这个旧批次两种池**单独训练**时的效果差异。不能据此断言把全部移除数据放回完整混合池必然增益。

两池大小、组成、相似重叠不同；移除池又内部去重。等28B控制曝光，不自动分离全部影响，也不是对每篇文本质量的标注。

---

## 六、实验三：独立批次去重

### 6.1 20T不是训练五倍

作者改为每批单独MinHash，再合并约20T池。相比4T池大五倍，代理比较仍约350B曝光，不是训练量五倍。[^original]

池更大影响可抽样内容与权重，不能单独用大小解释结果。20T仍是该阶段池，不是全部后续处理完成的最终FineWeb。

### 6.2 原图三及颜色变化

![FineWeb原图：独立批次与跨批次去重的比较](/images/notes/fineweb/06-2-independent.png)

**图注**：Taking a step back: individual dump dedup的图，无网页独立编号；资源cross_ind_unfiltered_comparison.png。橙independent MinHash、蓝RefinedWeb、粉filtered only、绿full MinHash；颜色与第一图不同，按图例识别。横轴十亿训练token，纵轴aggregate。[^figure3]

**读图顺序**：重新读本图图例，橙色是独立MinHash、蓝色是RefinedWeb，不能沿用第一图颜色；先看独立与跨批full MinHash的差距，再看独立路线是否接近外部参照。20T／4T的池大小变化与相同350B训练曝光分别记录，不能把池增大五倍误读成多训练五倍。它改变的是范围及其引起的数据组成，不把全部差异唯一归因于池大小。

最后共同曝光约350.224384B：[^plot3]

| 路线 | aggregate |
|---|---:|
| independent MinHash | 0.4865870923 |
| RefinedWeb | 0.4861010462 |
| filtered only | 0.4696521014 |
| full MinHash | 0.4692615271 |

independent比full约高1.7326个百分点；比RefinedWeb约高0.0486个百分点。原文“匹配RefinedWeb表现”比宣称微小优势显著更恰当。

### 6.3 图不是独立重复试验

本次逐项核对：第一图三条基线数据与第三图对应序列一致，是复用基线。不能把两张图当两次独立重复训练或置信度加倍。

本篇看aggregate，不宣称每任务均改善；图没有完整训练seed不确定性资料，不补造误差条。

---

## 七、机制解释：证据与假设要分开

### 7.1 作者提出的假设

原文认为：[^original]

- 同批中极大重复簇的清理可能贡献主要收益。
- 进一步消除跨近百批的较低频重复，可能伤害性能。
- 没在其他批找到匹配的内容，可能质量更差／更偏目标分布。
- 更强质量过滤也许减轻低质量内容相对抬高的问题。

巨大簇例子可参考RefinedWeb附录H.1，列出跨数十万文档的模板类簇。[^refinedweb]

**状态区别**：前面曲线与池实验是结果；上面各项是机制假设和可能性，不已完成全部逐因素因果验证。原文提“少于约100副本”也是其解释尺度，不是硬质量阈值。

### 7.2 大簇与跨时间少量重复的层次

教学：模板每批十万份，独立去重可大幅压缩；教程每批一次，则跨批仍保留数十次。这减弱内部巨大重复，同时保留一部分时间重复权重。

重复次数不是质量标签：广告也会广泛传播，小众资料可能独特且有用。不能把本节现象变成奖励所有重复文本。

### 7.3 来源与时间顺序的筛选偏差

处理旧文档时问“是否在较新批次出现相似版本”。频繁再出现的资料更容易找到匹配，低重复剩余可能来自新知识、消失页面、抓取覆盖差异、广告或小众来源。

剩余不是随机抽出的精华。时间优先不等于质量优先；不声称旧网页总差或新版本总好。范围、代表、混合分布共同决定结果。

---

## 八、可运行的范围例子

### 8.1 预设精确标签，不是MinHash

```python
from collections import Counter

records = []
for dump in (1, 2, 3):
    records += (
        [(dump, "H1")] * 4
        + [(dump, "H2")] * 3
        + [(dump, f"U{dump}")]
    )

def dedup_scope(records, cross_dump):
    seen = set()
    kept = []
    for dump, content in sorted(records, key=lambda item: -item[0]):
        key = content if cross_dump else (dump, content)
        if key not in seen:
            seen.add(key)
            kept.append((dump, content))
    return kept

def summary(records):
    counts = Counter(content for _, content in records)
    total = len(records)
    unique_records = sum(
        count for content, count in counts.items()
        if content.startswith("U")
    )
    return total, unique_records / total if total else 0.0

print(summary(records))
print(summary(dedup_scope(records, False)))
print(summary(dedup_scope(records, True)))
```

实际输出：

```text
(24, 0.125)
(9, 0.3333333333333333)
(5, 0.6)
```

dump为教学批次整数，越大越新；content为人工内容标签；sorted负编号实现新先，同批顺序保留；key决定跨批共用还是分批独立；seen保存已保留键；Counter统计标签。

代码假定输入是上述整数批次／字符串内容元组，每份等长；U类低重复非低质量。函数不计算真实文本相似、软LSH和聚类，不能当生产算法。

### 8.2 已执行的核验范围

- 实际运行本篇代码及空输入、单批、不重复、跨批重复、新批优先、输入不变的教学边界。
- 辅助脚本用dataclass版本同样验证24/9/5和比例，非法token计数被拒绝；该检查不是上面简化函数全部支持的输入校验。
- 原文约数31/490、171/460、20/4与模型终点差异实际核算。
- 三张JSON的x/y长度、单调训练坐标和基线复用已检查。
- 没有重跑全量Common Crawl去重、原始模型训练或多seed统计。

代码仅证明范围与权重的算术关系，不证明某类文本真实质量。

---

## 九、项目怎样选择去重范围？

工程建议先独立定义：重复标准、比较范围、代表策略、训练抽样权重。只调LSH而不检查后三项不足。

可以检查各批删除比例、来源／主题变化、簇大小、保留与移除池抽样、相同曝光的训练结果、seed波动、不同代表／顺序的稳定性。

例如某批只剩6%，不要先称清洗成功，要问“剩下什么，为什么剩下”。具体测量方式和其他对照留06-3，不提前讲完下一单元。

---

## 十、后续研究及原图状态

### 10.1 不把此失败推广为全局去重错误

后续FineWeb2包含全局MinHash与去重后重加权方案，并讨论按簇大小的过滤率质量代理设置抽样权重。[^fineweb2]

说明范围、质量过滤与权重可共同设计，不是相同英语／模型／预算下对v1的严格反证，也不证明所有全局方案更好。数据与评价变化需保留条件。

### 10.2 核验范围

2026-12-29成功读取FineWeb原文及三图／JSON、RefinedWeb、FineWeb原论文和FineWeb2。旧原文证据与后续研究分开，不称全部是当天最新，不声称检索了所有后续工作。

本篇需要的三张重要原图均已取得、打开检查，正文附近嵌入，计划保存来源目录assets的相对路径。网页无独立图号，图注不杜撰编号。未取得完整seed误差资料，不因此制造统计显著性结论。

---

## 十一、面试答案与下一单元

**问：更多去重为什么不一定更好？**

> 去重还改变来源和权重。跨批压到一份可能抬高低重复内容的比例，低重复不等于高质量。固定训练预算比较范围、代表和剩余分布，不以删除率为目标。

**问：FineWeb为什么选独立批次去重？**

> 原跨历史批方案4T池在350B代理训练中几乎没改善；旧批移除后再内部去重池单独训练更好。独立批次去重20T池在相同预算下接近RefinedWeb。这是相应管线与评价下的选择。

**问：20T比4T大五倍，是否训练五倍？**

> 不是，可用池不同，比较仍约350B曝光。池组成和抽样权重影响结果，不等于累计训练更多。

**问：原移除池更好，全部加回来就会更好吗？**

> 不一定。实验是旧批两池单独训练，不是全量混合边际增益；移除池又独立去重且两池有相似重叠，不能无限外推。

自测：

- ☐ 区分同算法与不同去重范围。
- ☐ 说明新先旧后不等于按质量选择。
- ☐ 手算24/9/5与U类权重，解释不是实际复制。
- ☐ 区分4T／20T语料池与350B训练曝光。
- ☐ 解释filtered only不是未处理HTML。
- ☐ 说明31/490约6.33%、94%与粗10/90%口径。
- ☐ 说明移除池460B→内部去重171B再抽28B。
- ☐ 区分池间重叠与训练测试泄漏。
- ☐ 解读三图颜色、精确终点与复用基线。
- ☐ 区分作者巨大簇／低频假设与已验证结果。
- ☐ 说明FineWeb2不是相同实验的简单反证。

四句总结：算法与范围分开；删除率不是质量；池曝光来源权重分开；实验与机制假设分开。

**下一单元：06-3 · 去重效果测量与其他全局方案。**本次停在A note on measuring the effect of deduplication之前，不创建后续空文件。

---

## 参考资料

[^original]: HuggingFaceFW，[FineWeb原文](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1)及[源HTML](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/src/index.html)，本篇两个连续范围小节。2026-12-29实时取得，规模及作者假设按原文约数解释。
[^figure1]: FineWeb，[跨全批次原PNG](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/main/assets/images/dedup_all_dumps_bad.png)。More deduplication…第一图，网页无独立图号；本笔记原样保存。
[^plot1]: FineWeb，[all_dumps_bad aggregate JSON](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/all_dumps_bad/agg_score.json)。终点和序列核验，不自行推导误差。
[^figure2]: FineWeb，[2013-48池对照原PNG](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/main/assets/images/removed_data_cross_dedup.png)。同小节旧批实验图，网页无独立图号。
[^plot2]: FineWeb，[removed_data_dedup aggregate JSON](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/removed_data_dedup/agg_score.json)。171B／31B池标签来自原文，曲线曝光28.311552B。
[^figure3]: FineWeb，[独立去重原PNG](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/main/assets/images/cross_ind_unfiltered_comparison.png)。Taking a step back…原图，注意颜色与第一图不同。
[^plot3]: FineWeb，[ind_dedup_better aggregate JSON](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/ind_dedup_better/agg_score.json)。本次核对与第一图共用基线，不当独立重复。
[^refinedweb]: Penedo等，[RefinedWeb原论文](https://arxiv.org/html/2306.01116)，附录H.1／Table15，列举巨大重复簇；不证明所有重复低质。
[^fineweb2]: Penedo等，[FineWeb2原论文](https://arxiv.org/html/2506.20920v1)，相关去重与Rehydration部分。2025后续研究，多语言设置及全局去重／权重设计，不与v1本实验混为相同条件。
