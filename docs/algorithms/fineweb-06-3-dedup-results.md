---
title: FineWeb 06-3：去重效果测量与其他全局方案
description: 06-1讲重复识别算法，06-2讲去重范围。本节属于去重收益的测量与替代方案实验：全量重复很高，为什么短训练仍可能很少遇到重复？独立MinHash之后再全局删URL或行，能否提高模型？
date: 2026-12-29
category: 算法
tags:
  - 精读
  - FineWeb
  - 数据去重
  - 训练曝光
  - 去重测量
  - 面试
readingTime: 约 20 分钟
---

# FineWeb 06-3：去重效果测量与其他全局方案

> **原文位置**：去重章最后两个连续小节，测量注意事项与其他全局方案。
> **范围**：极端重复模拟、训练曝光指标、URL／行／三行方案与模型对照。额外质量过滤在07，不提前讲。
> **实际核验**：2026-12-29（Asia/Shanghai）成功读取原文、两图与JSON、公开绘图notebook及后续研究；未取得原始模拟CSV／完整生成程序，未复现全量去重或训练。
> **上一篇**：[06-2 · 去重范围与单批次实验](/algorithms/fineweb-06-2-dedup-scope)。
> **目录**：[FineWeb阅读目录](/algorithms/fineweb-index) · [大模型学习笔记总览](/algorithms/llm-notes-overview)。

## 阅读导航

- [全景与证据类型](#一这一节大概是干什么的)
- [原文极端模拟](#二全量重复与训练曝光并不相同)
- [公式、指标与手算](#三概率教学模型为什么小样本少见重复)
- [原图、标题、区间和边界](#四原模拟图与材料不一致)
- [测量取舍](#五为什么需要更长训练检查去重)
- [URL、行、三行方案](#六额外全局去重方法具体改了什么)
- [曲线、数值与范围](#七原图二额外方案的模型结果)
- [小模拟及删行](#八可运行教学代码与核验)
- [落地指标与研究边界](#九项目测量与后续研究)
- [面试与收束](#十面试答案与下一篇)
- [一手来源](#参考资料)

---

## 一、这一节大概是干什么的？

### 1.1 类别、问题与方法全景

06-1讲重复识别算法，06-2讲去重范围。本节属于**去重收益的测量与替代方案实验**：全量重复很高，为什么短训练仍可能很少遇到重复？独立MinHash之后再全局删URL或行，能否提高模型？[^original]

```text
极端重复情形 → 改变抽样／训练规模 → 观察重复曝光
独立去重20T池 → 额外URL／行级处理 → 相同训练规模对照
```

前者是作者明确标为极端非真实的模拟，后者是模型实验；模拟不直接证明模型胜负，删得更多也不自动等于质量更好。

### 1.2 贡献与边界

本节解释怎样读测量证据和不同删除粒度的风险，并如实说明原图标题／分组标签问题。正文现象、教学概率模型、模型实验和后续研究分开，不用未取得材料填空。

消融条件与不确定性背景见 [03 · 消融与评测设计](/algorithms/fineweb-03-ablation)；不重讲已完成内容。

---

## 二、全量重复与训练曝光并不相同

### 2.1 原文的极端情形

原文设定100批、每批200B token，每份文档1000 token，单批完美去重且各批完全相同。[^original]

$$
U=\frac{200\times10^9}{1000}=200000000
$$

U为不同文档身份数，约2亿；单批无重复。100批合计20T，每个身份在全量100份副本。

这是极端教学模拟，不是测得真实FineWeb每篇恰好重复100次。单文档长度、批次之间完全相同等假设均不现实。

### 2.2 抽1B为什么仍可能基本唯一？

$$
m=\frac{10^9}{1000}=1000000
$$

m为抽样记录数，1B仅约100万份记录，而身份2亿。小样本可能每个身份只遇到一次，即使全量每个有100份。

**原料副本次数与训练遇到的重复次数是不同量。**大重复簇和来源组成变化仍可能在小训练中显现，本节不声称所有去重收益都只能长训练发现。

---

## 三、概率教学模型：为什么小样本少见重复？

### 3.1 明确抽样假设

下面为独立、有放回、均匀抽身份的教学模型；作者只描述模拟，没有在已取得材料中提供完整原生成过程，不声称这就是其唯一实现。

$$
\lambda=\frac{m}{U}
$$

lambda为平均每身份曝光次数；m是抽样记录数，U是不同身份数。指定身份出现次数K在U很大、单次命中很小时可用Poisson(lambda)近似二项分布。

平均1.75不意味着每个身份出现1.75次，仍有零次、一次和多次。

### 3.2 样本记录的singleton比例

任选一条抽样记录，其身份在另外m−1次未再出现的概率：

$$
P_{\mathrm{single}}=\left(1-\frac1U\right)^{m-1}\approx e^{-\lambda}
$$

1/U为再抽中同身份概率；1−1/U为未抽中；m−1是其他抽样次数；幂表示独立概率连乘。e为自然常数。此为**出现一次身份对应的记录占全部样本记录的比例期望**，不是全部原料去重率。

| 训练token | m | lambda | 教学指数近似 |
|---:|---:|---:|---:|
| 1B | 100万 | 0.005 | 99.50% |
| 10B | 1000万 | 0.05 | 95.12% |
| 100B | 1亿 | 0.5 | 60.65% |
| 350B | 3.5亿 | 1.75 | 17.38% |
| 1T | 10亿 | 5 | 0.67% |

表格用等长文档假设转换token，不是实际语料长度分布的统计。

### 3.3 重复组与额外副本的分母不同

350B情形，约82.62%记录属于出现至少两次的身份，不意味着82.62%都可删。身份出现两次，第一次也属于重复组，但额外副本只有一份。

教学不同身份数期望：

$$
D=U\left[1-\left(1-\frac1U\right)^m\right]\approx U(1-e^{-\lambda})
$$

D为样本中遇到的不同身份数期望。只保留每身份一份时，保留记录比例期望：

$$
\frac{D}{m}\approx\frac{1-e^{-\lambda}}{\lambda}
$$

lambda=1.75约47.2%保留，约52.8%额外副本；与重复组记录82.6%不同。此假设按精确身份去重，非软MinHash聚类。

要分别报告全量副本、样本曝光、重复组记录、额外副本、不同身份数。各指标有不同意义，不统称一个“重复率”。

---

## 四、原模拟图与材料不一致

![FineWeb原图：重复曝光模拟](/images/notes/fineweb/06-3-duplicates-simulation.png)

**来源位置**：A note on measuring the effect of deduplication的图，网页无独立图号；资源duplicates_simul.png。横轴采样token规模，纵轴Dataset fraction，图例按出现次数分组。原PNG未改动，坐标与图例可读。[^figure1]

**读图顺序（2026-12-29补充核验）**：先选横轴的一种采样规模，再看该堆叠柱的颜色组成，颜色按图例表示内容出现次数分组；比较小样本与大样本时，重点看“只出现一次”组缩小、多次组增大的趋势。纵轴是样本组成比例，不是训练成绩；柱高约1不能解释为模型能力一样。标题及分组边界存在材料冲突，以下4.1／4.2专门保留，不根据图形补造精确生成机制。这是极端重复假设的模拟，不是实测FineWeb重复率。

### 4.1 标题1000与正文100

原图标题和发布JSON布局写1000 identical buckets，每批200B则是200T；正文是100批、总20T。两者不一致。公开绘图notebook也存在1000和100两个标题字符串。[^original][^simulation-data][^simulation-notebook]

本次未取得notebook所读取的原始duplicates-simulation.csv或完整生成过程，因此不凭标题猜生成代码。原图保留，图注明确差异；本篇数学推导按正文100批设定，不称完整复现作者模拟。

### 4.2 次数区间标签不能直接视作精确边界

图例4–8／8–16，绘图notebook实际用iloc[3:9]、iloc[9:17]合并行。若原CSV按1、2、3…依次列行，前者对应4–9；本次未取得原索引，故只能说明条件性标签风险，不宣称已恢复原次数分组。[^simulation-notebook]

引用JSON已发布分组比例，不仅凭图例反推每个具体次数。这里是绘图证据边界，不改造原图冒充正确版。

### 4.3 已发布singleton值与理论近似

JSON“1”组：[^simulation-data]

| 样本 | 已发布比例 |
|---|---:|
| 1B | 0.994974 |
| 10B | 0.9515081 |
| 100B | 0.60887281 |
| 350B | 0.1741474886 |
| 1T | 0.006232416 |

这些比例呈同样趋势，与独立抽样指数近似接近但非完全一致。本次验证每个样本的全部分组比例和为1；不能因此推断已恢复作者模拟的全部抽样与分母定义。

有限100份副本无放回抽样应使用相应超几何关系，不直接套独立式。真实文本长度与簇大小不等，极端等长情形不等于实际数据模型。

---

## 五、为什么需要更长训练检查去重？

原文认为28B短切片可能难看清去重效应，因此在350B评价去重。[^original]

同重复结构下曝光更多更容易再次遇到相同内容；350B不是通用魔法阈值。更长训练成本高，簇分布不同信号时间不同，来源变化可能早显现，seed和评测波动仍需要检查。

小规模无明显改善不直接证明无效，长规模有差异也不证明只来自重复。拉长训练不修复坏删除策略；前篇范围偏差仍需考虑。

---

## 六、额外全局去重方法具体改了什么？

### 6.1 输入是独立MinHash后的20T池

原文尝试在约20T独立批次MinHash池上进一步全局去重，不是直接处理原始HTML。[^original]

### 6.2 URL去重

每个规范化、小写URL保留一篇；删除约71.5%token，剩约5.6T。原文未在本节完整指定代表策略。

同URL跨时间更新可能丢失，不同URL仍可能转载；小写不等于完整语义规范化，某些路径／参数大小写可有意义。/Api/timeout与/api/timeout是否同资源取决于服务，不能仅看本条规则就作通用判断。

### 6.3 全局单行去重

每条重复行只随机保留一份；删除约77.8%，剩约4.4T。

共同句子可能是不同文章的必要上下文。删去B中的共同超时说明，即使B后文是独有连接池分析，也可能破坏连贯性。它不同于删除整文副本的影响。

### 6.4 至少10词的重复行＋删后3句条件

只删至少10个word的重复行，并丢弃删后不足3句的文档；删除约85%，剩约2.9T。

“只删长行”不必然总体更保守，因为新增整文丢弃条件会删除剩余内容。word、sentence的实现规则需具体核对，原文这一小节未提供足够细节完整复现。

### 6.5 三行跨度与数字规范化

重复三行span保留一份，查重时把数字当0；删除约80.9%，剩约3.7T。

教学：timeout=30/retry=2/status=ok与timeout=60/retry=5/status=ok在数值归零后的模式相同。可找模板，也可能合并语义上不同的配置。

**规范化用于查重，不等于保留文本的数字都写成0。**数字模式、窗口重叠和代表选择未在当前原文完整指定，不用一个自拟正则冒充复现。

### 6.6 百分比与池规模皆为约数

| 方法 | 删除率 | 按精确20T算剩余 | 原文近似剩余 |
|---|---:|---:|---:|
| URL | 71.5% | 5.70T | 5.6T |
| 单行 | 77.8% | 4.44T | 4.4T |
| 长行＋句数 | 85% | 3.00T | 2.9T |
| 三行 | 80.9% | 3.82T | 3.7T |

20T和输出数均近似，不能强乘到精确一致或修改原文。剩余池仍不是训练曝光，也不把删除80%直接当训练节省80%。

---

## 七、原图二：额外方案的模型结果

![FineWeb原图：额外全局去重方法对照](/images/notes/fineweb/06-3-dedup-attempts.png)

**图注**：Other (failed) global approaches末图，网页无独立图号，资源dedup_attempts.png。横轴十亿训练token、纵轴Aggregate Score；按原图图例识别8条线，不能沿用其他章节颜色。原图已打开检查，未改绘。[^figure2]

**读图顺序**：把独立MinHash设为主要基线，逐一辨认行去重、带最小词数约束的行去重、三行去重和URL去重等路线；在共同训练预算处看相对基线的位置，再检查整段趋势。图例中的RefinedWeb是外部参照，不是某个新增去重步骤。标题所说额外全局去重未改善表现，限定于这些方案和实验；不能外推成“所有去重越少越好”。

### 7.1 最后共同曝光约350.224384B

| 路线 | 分数 | 相对独立MinHash差／百分点 |
|---|---:|---:|
| independent MinHash | 0.4865870923 | — |
| RefinedWeb | 0.4861010462 | −0.0486 |
| line dedup w/min words | 0.4778990671 | −0.8688 |
| URL dedup | 0.4766297415 | −0.9957 |
| line dedup | 0.4750100896 | −1.1577 |
| 3-line dedup | 0.4721779749 | −1.4409 |
| 本图full MinHash | 0.4704593606 | −1.6128 |
| filtered only | 0.4696521014 | −1.6935 |

精确数值来自对应JSON，不靠图像估读；百分差由分数差乘100。[^attempts-data]

### 7.2 能支持的结论与同名曲线问题

作者这些额外方案在相应实验里未改善独立MinHash基线，没有选择进一步全局去重。不是所有数据、预算或模型下通用失败；无完整seed资料，不自造显著性。

本图full MinHash终点0.470459，与06-2公开full MinHash终点0.469262不同；标签相近不能自动当同一实验。只用本图JSON，不拼接曲线、不臆测差异原因。

同样，最后点不能证明每任务都退化或只有删行破坏导致全部差异；来源、权重与代表策略也可能变化。

---

## 八、可运行教学代码与核验

### 8.1 缩小的独立抽样，不是原模拟复现

```python
import random
from collections import Counter

rng = random.Random(0)
num_types = 100_000
num_samples = 50_000
counts = Counter(rng.randrange(num_types) for _ in range(num_samples))
singleton_records = sum(count for count in counts.values() if count == 1)
singleton_record_fraction = singleton_records / num_samples
singleton_identity_fraction = (
    sum(count == 1 for count in counts.values()) / len(counts)
)
theory = (1 - 1 / num_types) ** (num_samples - 1)
print(singleton_record_fraction)
print(singleton_identity_fraction)
print(theory)
```

实际输出：

```text
0.60612
0.7705176446659209
0.6065352087312381
```

最后浮点尾数随计算实现可能有小差异；本例给定Python表达式的实际打印值按验证记录核对。

Counter统计每身份出现次数；randrange均匀抽身份；第一个分母是抽样记录，第二个是看到的身份。二者不同并非程序错误。种子0固定这个小测试，未模拟原文2亿身份的全部流程。

### 8.2 行级删除改变上下文

```python
def first_copy_line_dedup(documents):
    seen = set()
    output = []
    for document in documents:
        kept = []
        for line in document.splitlines():
            if line not in seen:
                seen.add(line)
                kept.append(line)
        output.append("\n".join(kept))
    return output

print(first_copy_line_dedup([
    "Common rule\nold fact",
    "Common rule\nnew fact",
]))
```

输出 `['Common rule\nold fact', 'new fact']`。本例先保留第一份，不是原文随机代表政策。仅处理字符串精确行、大小写敏感；空输入返回空列表；保留空字符串的文档不执行3句规则。它展示上下文变化，不等于完整数据管线。

### 8.3 实际验证范围

两段候选代码实际运行。辅助标准库脚本验证独立抽样公式、缩小模拟、singleton指标分母、行级教学边界、数字模式碰撞、发布分组和为1、曲线终点及有限值。

辅助脚本还以缩小有限副本设置检查无放回公式的边界，不称原文抽样已完全复现。没有原CSV、完整全量去重或训练模型，不作普遍性能结论。

---

## 九、项目测量与后续研究

### 9.1 先明确报告指标与合同

工程建议分别记录：

1. 原料簇大小和副本。
2. 抽样后曝光次数。
3. 不同身份、singleton记录、重复组与额外副本。
4. token预算和有／无放回、按文档／token采样方式。
5. 来源、主题与长度变化。
6. 删除后文档结构、句数和失败。
7. 代表政策和输入顺序。
8. 逐任务表现、训练seed与评测不确定性。

原料删除80%不等于节省80%训练，样本99%singleton不等于原料99%无重复。大簇早显现、小簇可能需长曝光，应对应实际簇分布而非只凭极端模拟。

### 9.2 后续研究的相关边界

FineWeb2研究去重后用簇大小和过滤率质量代理调整采样权重，提醒删除不是唯一改变曝光的方法；权重也需要评价依据。[^fineweb2]

不同语言、管线、预算，不当作相同英语实验的严格反证，也不替换原文失败方案的结果。

本次于2026-12-29核对原文、两图、发布JSON与绘图notebook、FineWeb2论文。未取得原模拟CSV和生成程序，不声称覆盖所有最新研究或完整重现模拟。新单元新文件，旧笔记不顺带改写。

---

## 十、面试答案与下一篇

**问：为什么短训练不一定测出去重收益？**

> 全量重复与实际曝光不同。身份多时小样本可能每个只见一次，去掉大簇后的剩余重复可能需要更长曝光；但来源变化和大簇可早显现，无短期改善不等于完全无效。

**问：怎样解释重复率？**

> 先明确分母：全量副本、样本曝光、重复组记录、额外副本和不同身份都是不同指标。singleton记录比例不直接表示原料质量或可节省训练量。

**问：全局删行有什么风险？**

> 公共行可能是不同文档需要的上下文，删后结构残缺；句数规则可再丢整篇。数字规范化发现模板，也可能合并数值语义不同的跨度，匹配规范化不等于改写保留文本。

**问：原图证明什么？**

> 作者语料、预算和评价下额外全局方案未改善独立MinHash。不是通用失败，无完整误差资料不宣称显著性，也不凭同名把不同图曲线当同实验。

自测：

- ☐ 算100批×200B=20T、单批2亿身份。
- ☐ 说明独立有放回教学假设与有限无放回不同。
- ☐ 推导singleton记录概率及指数近似。
- ☐ 区分82.6%重复组与52.8%额外副本。
- ☐ 解释原图1000标题与正文100、分组标签未恢复的证据边界。
- ☐ 说明350B非通用阈值。
- ☐ 列四类方案的动作、删除率和近似池量。
- ☐ 解释长行方案新增句数为何可删更多。
- ☐ 区分数字用于匹配与原文改写。
- ☐ 解读8条曲线与本图full不同于06-2。
- ☐ 说明小模拟和第一代表代码不是原实验复现。

四句总结：全量与曝光分开；指标分母分开；不同粒度有不同风险；约数与证据缺口如实说明。

**下一篇：07 · 额外质量过滤（Additional quality filtering）。**去重三单元至此结束，本次停在下一篇前，不创建空文件。

---

## 参考资料

[^original]: HuggingFaceFW，[FineWeb原文](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1)及[源HTML](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/src/index.html)，A note on measuring the effect of deduplication、Other (failed) global approaches。2026-12-29实时读取；正文极端100批设定与方法比例保持原义。
[^figure1]: FineWeb，[重复模拟原PNG](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/main/assets/images/duplicates_simul.png)，测量小节图，网页无独立图号。原标题1000与正文100不一致，本文明确注明，不改图。
[^simulation-data]: FineWeb，[发布模拟JSON](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/duplicates-simul/default.json)。用于已发布分组与singleton值，布局也有1000标题；不据此恢复未取得的生成程序。
[^simulation-notebook]: FineWeb，[plot_dedup_simul.ipynb](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/notebooks/plot_dedup_simul.ipynb)。只读代码，未执行其写文件操作；读取duplicates-simulation.csv，本次未取得该原CSV。分组与标题差异明确说明。
[^figure2]: FineWeb，[额外去重对照原PNG](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/main/assets/images/dedup_attempts.png)，其他全局方案末图，网页无独立图号，原样保存。
[^attempts-data]: FineWeb，[dedup_attempts aggregate JSON](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/dedup_attempts/agg_score.json)。8路线终点约350.224384B，差值不混其他图同名曲线。
[^fineweb2]: Penedo等，[FineWeb2](https://arxiv.org/html/2506.20920v1)，Rehydration部分，2025后续研究；相关采样重平衡不当作本节原文方案或同条件反证。
