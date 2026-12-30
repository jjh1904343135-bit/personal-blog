---
title: FineWeb 07：额外质量过滤
description: 本节属于数据质量启发式的发现与训练验证。正文提取、基础过滤、独立MinHash后，原文发现C4在部分任务仍有优势，于是问：怎样进一步改善，并避免破坏性过度删除？
date: 2026-12-29
category: 算法
tags:
  - 精读
  - FineWeb
  - 数据质量
  - C4
  - Wasserstein
  - 消融实验
readingTime: 约 27 分钟
---

# FineWeb 07：额外质量过滤

> **原文位置**：Additional quality filtering开头及两个连续子节，C4规则研究与统计规则发现。
> **本篇范围**：基线拆解、统计距离、文档级规则、实验原图与实现差异。不提前讲最终数据集或FineWeb-Edu。
> **实际核验**：2026-12-29（Asia/Shanghai），实时读取原文、三张原PNG、相关JSON、历史及较新固定代码、一手研究与文档；没有运行全量过滤／代理训练。
> **上一篇**：[06-3 · 去重效果测量与其他全局方案](/algorithms/fineweb-06-3-dedup-results)。
> **目录**：[FineWeb阅读目录](/algorithms/fineweb-index) · [大模型学习笔记总览](/algorithms/llm-notes-overview)。

## 阅读导航

- [本节全景](#一这一节大概是干什么的)
- [动作粒度与误删](#二拆c4规则不直接照搬)
- [HellaSwag与aggregate](#三原图一c4规则的收益与代价)
- [方法流程](#四从统计分布发现新规则)
- [公式与手算](#五wasserstein分布距离不是质量分数)
- [图解与假设](#六原图二直方图提供候选阈值)
- [定义、阈值和版本](#七三个文档统计及证据冲突)
- [组合、分数和边界](#八原图三代理训练验证)
- [代码与测试](#九可运行统计与核验范围)
- [实践取舍](#十可迁移方法与后续研究)
- [面试与收束](#十一面试答案与下一篇)
- [一手来源](#参考资料)

---

## 一、这一节大概是干什么的？

### 1.1 类别、问题与方法全景

本节属于**数据质量启发式的发现与训练验证**。正文提取、基础过滤、独立MinHash后，原文发现C4在部分任务仍有优势，于是问：怎样进一步改善，并避免破坏性过度删除？[^original]

```text
强基线C4 → 拆规则 → 单项／组合训练对照
已有较好／较差语料 → 统计距离 → 阈值假设 → 抽查与代理训练
```

目标不是最大删除率，而是相同训练合同下的效用、保留量、误删和成本。本文先建立全景再讲公式与实现。

### 1.2 贡献与局限

原文给出从现有配方和统计差异寻找规则的方法，用训练筛选候选。统计差异不是逐文档人工质量标签，单任务改善不是全面能力证明。

本次发现原文、图数据与源码在重复字符阈值及边界上不完全一致，明确记录来源，不自行补齐每次历史实验参数。原图保留原样，真实模型结果与教学代码分开。

---

## 二、拆C4规则，不直接照搬

### 2.1 对照的起点

原文介绍C4来自2019-18，包含语言、行／文档过滤、行去重和词表筛选；本节将一些C4规则应用到独立去重的FineWeb 2019-18基线。[^original]

完整C4数据集不等于“FineWeb基线加C4规则”，两者来源／处理仍不同。比较时区分baseline、单项、组合和完整C4，不把来源差异算成一条规则的因果效果。

原文引用C4约175B GPT-2 token和历史使用情况，属于当时报告背景，不当作2026年的最新使用统计。

### 2.2 行操作与文档操作不同

原文列规则：删不带句末标点的行、JavaScript或cookie提示；删不满足长度条件、lorem ipsum或某些含花括号的文档。下面按固定较新DataTrove封装的实际顺序说明，不把它当作完整原C4构建环境：[^c4-code]

1. 默认按行切分；对当前行执行strip，再用空白split得到words。
2. 若任何word超过默认1000字符，跳过当前行。这是**单词长度上限**，不是整行长度上限。
3. 默认清理类似[12]、[edit]、[citation needed]的引用标记。words列表已在这一步之前计算，后面词数检查不会自动用清理后的行重新分词。
4. 开启terminal punctuation时，若行末不在指定标点集合，或以省略号结尾，跳过该行。
5. 若原words列表少于默认3词，跳过该行。
6. 对进入此步的行，若含lorem ipsum，立即拒绝整篇文档。
7. 否则若含JavaScript，跳过该行，**不再继续检查这行的花括号或policy条件**。
8. 否则若含花括号 `{`，立即拒绝整篇。
9. 否则若含匹配的policy短语，跳过该行。
10. 对保留行累计分句器得到的句子数；全部行结束后，默认少于5句则拒绝整篇，否则用保留行更新doc.text。

1000字符、3词、5句是本次固定封装的默认值，不是声称原文所有单项消融都采用这些默认值。strip去两端空白，引用清理发生于词列表生成之后；早跳过的行不会触发后面的整文条件。

**冲突例子**：一行同时含JavaScript和 `{`，且通过前置检查，会先因JavaScript被跳过；若其他保留行达到5句，整篇可保留。若同一行还含lorem ipsum，则更早拒绝整篇。只含 `{` 且通过前置条件的行，则在花括号步骤拒绝整篇。

**执行顺序影响触发，不能把封装简化成无条件全文关键字扫描。**本篇只隔离核验该方法及其顺序，真实分句器和完整原C4构建仍需对应配置。

### 2.3 为什么可能误伤？

```text
Configure timeout
timeout = 30
Retries
Stop waiting after the deadline.
```

前三行不带句末标点，但标题／代码有用。`{"timeout":30}`有花括号，仍是有效配置。英语散文风格规则可能排斥代码、表格或列表，不认识所有有价值信息。

---

## 三、原图一：C4规则的收益与代价

![FineWeb原图：C4规则对HellaSwag的影响](/images/notes/fineweb/07-c4-hellaswag.png)

**图注**：C4: A dataset that has stood the test of time小节，网页无独立图号；原资源c4_filters_hellaswag.png。横轴十亿训练token，纵轴**HellaSwag**，不是总分。图例包含C4、baseline、单项与组合，原PNG已打开检查可读。[^figure1]

**读图顺序（2026-12-29补充核验）**：先确认纵轴仅为HellaSwag；以本图baseline比较各单项与组合，再用C4作语料对照。“All filters except terminal_punct”是排除句末标点规则后的组合，不是terminal_punct单项。图例完整对应：橙All filters、蓝C4、粉排除terminal_punct的组合、绿terminal_punct、紫word_lengths、黄褐curly_bracket、棕baseline。成绩之外还要看删除token代价；两条曲线接近不等于删除集合相同。PNG与JSON终点口径见3.2，不混读。

### 3.1 原文的效果与删除量

原文报告：[^original]

- All filters接近C4的HellaSwag表现。
- 花括号和长度规则分别删约2.8%、4.3%，单项收益较小。
- terminal punctuation单项提升较大，但删约30%token。
- 去掉terminal punctuation的组合优于其单项，删除约7%。
- lorem ipsum、JavaScript、policy每项删除<0.5%，未分别训练单项。

因此作者选择相关C4规则但排除逐行terminal punctuation，并称进行了更长验证；本篇不凭该段未展示的长训练细节造数值。

收益和删除量共同考虑，不因删30%就一定坏，也不因删7%就一定更优；逐任务能力与误删仍需检查。

### 3.2 单任务与总分排序不一样

该图对应JSON最后记录曝光28.311552B；静态PNG显示的右端约为23B。因此下表读的是公开JSON最后记录，不是直接从PNG右端读数；不推测未核验的绘图／平滑过程。[^c4-data]

| 路线 | HellaSwag | 对应aggregate |
|---|---:|---:|
| All filters | 0.489500 | 0.431038 |
| C4 | 0.485333 | 0.432761 |
| All except terminal_punct | 0.471000 | 0.427913 |
| terminal_punct单项 | 0.454500 | 0.427111 |
| baseline | 0.437500 | 0.422524 |

在HellaSwag中All高于C4，aggregate相反。单任务图不能证明全面优于C4；未展示完整seed区间，不宣布统计显著。

---

## 四、从统计分布发现新规则

### 4.1 原文流程

原文：收集超过50种统计，选择两组分布Wasserstein距离较大的指标，查看直方图经验设阈值，再在参考数据上小规模训练验证。[^original]

作者比较2013-48／2015-22的独立与全局MinHash版本；“较好／较差”依据前文训练结果，不是每篇文档的真质量标签。

例如短行多可能是菜单，也可能是诗歌／代码。分布差异只能提供候选假设，不能直接因果判断每篇文本。

### 4.2 统计分组与验证集要分开

原文在旧批次找统计差异，再在2019-18进行28B消融。这样并非完全在同一批数据上看图选阈值，但仍需检查对评价任务和时间来源的过拟合；不把“换批次”当绝对独立泛化证明。

本博客写17个候选；后续FineWeb原论文相应段落写16，属于来源差异。本文按当前博客17说明流程，不恢复未公开的每个实验清单。[^original][^fineweb-paper]

---

## 五、Wasserstein：分布距离不是质量分数

### 5.1 一维公式与含义

$$
W_1(P,Q)=\int_{-\infty}^{+\infty}|F_P(x)-F_Q(x)|\,dx
$$

P/Q为同一统计指标在两组语料的分布；F是累积分布函数，表示指标≤x的概率；绝对值取差的大小；积分累积面积；W1是距离，不是单文档质量分数。相关分布须有有限一阶矩。[^wasserstein]

可理解为最小搬运成本，概率质量乘移动距离。两个分布均值相同也可能距离不为0。

### 5.2 等样本手算

A=[0.1,0.2,0.9]、B=[0,0.1,0.2]。一维等权等样本量可排序配对：

$$
W_1=\frac{|0.1-0|+|0.2-0.1|+|0.9-0.2|}{3}=0.3
$$

A=[0,1]、B=[0.5,0.5]均值都0.5，但W1=0.5。样本数／权重不同时不能直接zip；需完整经验分布算法。

### 5.3 跨指标的尺度风险

词长是字符、标点比例在0–1；W1有指标单位，扩大指标100倍会把距离扩大100倍，不等于解释力更大。

原文未在该小节提供完整跨指标尺度处理、抽样权重和排序协议。工程上应明确尺度／标准化，不把未披露处理补成官方做法。

---

## 六、原图二：直方图提供候选阈值

![FineWeb原图：句末标点行比例的直方图](/images/notes/fineweb/07-statistics.png)

**图注**：A statistical approach…小节中段，资源stats.png，网页无独立编号。静态PNG只有**标点行比例**面板，横轴比例、纵轴Document Frequency；红全局MinHash2013-48，蓝独立MinHash；阴影约0～0.12。原图已打开检查。[^figure2]

**读图顺序**：先确认横轴是“每篇文档中以标点结尾的行比例”，纵轴是对应区间的文档频率；比较同一区间的红／蓝分布，再看阴影候选区域。阴影不是已经验证的逐文档质量标签：它给出检查低标点比例文本的线索，不能从某一峰的高度直接推算整体删除比例，也不能读成质量概率。该PNG只展示这一指标，不包含交互页面的其他指标面板。

原文交互图还有重复字符／短行视图，其JSON可获取；不把该静态PNG说成三个面板均已展示。[^stats-data]

### 6.1 怎样读图？

全局版本低标点比例区密度更多；作者检查删除样本发现短列表或布局文字，如Home/Sign up。于是提出低于候选标点阈值的文档也许低质量。

这是依据分布和抽样的假设，不是所有无标点文本无用。代码／表格都可能在低比例区，必须训练验证并检查误删。

原文报告重复字符统计在旧批全局与独立版本有差异；不把宏观均值当逐文档质量，也不由名称推断跨文档计算。

---

## 七、三个文档统计及证据冲突

### 7.1 标点行比例：文档判定，不等于C4逐行删除

$$
r_{\mathrm{punct}}=\frac{N_{\mathrm{punct\ lines}}}{N_{\mathrm{lines}}}
$$

N为参与统计行数，分子为以指定标点结尾的行，r是比例。10行只有1行带标点，r=0.1可能触发文档过滤。

C4逐行删除会改变文档内部；FineWeb该统计通常决定整篇保留／删除，可保留正文足够文章里的无标点代码，但纯代码页也可能误删。空行和尾空白的处理随版本不同，不能只背阈值。

### 7.2 重复行字符比例

固定实现：

$$
r_{\mathrm{dup}}=\frac{C_{\mathrm{extra\ duplicate\ lines}}}{C_{\mathrm{text\ without\ newline}}}
$$

C是字符数，额外相同行不含首份；分母移除换行。aa/bb/aa/cc/aa有4重复字符、10非换行字符，r=0.4。05某统计分母含换行，因此名字相同不保证定义相同。

固定规则在单文档内部计算，原文部分文字称inter-document不可直接用来说明该实现能跨文档匹配；它不替代MinHash。

### 7.3 短行比例与长度边界

固定实现：

$$
r_{\mathrm{short}}=\frac{N_{\mathrm{lines\ length}\le30}}{N_{\mathrm{lines}}}
$$

长度按字符串字符；代码包括恰好30，原文prose说shorter than30，需区分。100行67个短，r=0.67；是不是删除还取决于比较符号和版本。

### 7.4 0.1与0.01的不一致必须显式记录

| 来源 | 重复字符阈值证据 |
|---|---|
| 当前博客项目符号 | ≥0.1删除 |
| 历史e996…源码默认 | 0.01 |
| 较新441…源码默认 | 0.01 |
| 重复字符直方图JSON阴影 | 起点0.01 |
| 单项曲线runname | 包含0.01 |
| 组合曲线runname | 包含0.1 |
| 后续FineWeb论文附录表 | ≤0.01保留；其正文仍有0.1描述 |

这是材料不一致，不在缺少运行配置时宣布每条历史曲线真正阈值。[^original][^historical-code][^current-code][^stats-data][^custom-data][^fineweb-paper]

本文原文说明保留0.1并标冲突，代码说明按固定0.01；12.47%删除是作者报告，不是本次按某阈值重新跑出的结果。

### 7.5 精确边界与空行也变化

| 条件 | 历史固定源码 | 较新固定源码 |
|---|---|---|
| 标点r与0.12 | ≤删除 | <删除 |
| 短行r与0.67 | ≥删除 | >删除 |
| 重复r与0.01 | ≥删除 | >删除 |
| 前两项的行集合 | 原split结果含空白行 | 先去白行 |

默认line_punct_exclude_zero=False，不自动豁免r=0；若开启，该选项改变政策。较新stop_chars默认来自其标点集合，历史固定五字符，不能说全部标点行为恒同。[^historical-code][^current-code]

固定实现还包括换行数/word数>0.3的list_ratio条件。本篇说明其存在，但不把它算入原文选出的三项，也不假定所有曲线都启用它。空文本、词数分母需相应前置与输入条件。

---

## 八、原图三：代理训练验证

### 8.1 规则要经过训练，不直接凭距离保留

原文在2019-18上做28B消融，挑出三项较有效规则。报告单项删10.14%、12.47%、3.73%，组合约22%。[^original]

单项合26.34%，但删除集合重叠，不能简单相加；顺序和上游条件也影响计数。只把删除比例当质量目标会误导。

### 8.2 原图及其自己的baseline

![FineWeb原图：自定义质量规则的训练对照](/images/notes/fineweb/07-custom-filters.png)

**图注**：统计方法小节末图，资源custom_filters.png，无网页独立图号。横轴十亿训练token，纵轴Aggregate Score；橙三项组合，蓝标点，粉重复行字符，绿短行，紫baseline。原PNG已检查可读。[^figure3]

**读图顺序**：先分别比较蓝／粉／绿单项与紫baseline，再比较橙色组合与单项；同一训练曝光处作对照。曲线有交叉，不能只挑某个有利点；精确末点用下方JSON表。单项和组合测试不同保留集合，成绩增量及删除比例都不能简单相加。这张图承担训练验证，前面的统计图只承担提出候选，两者不能互相替代。

公开JSON最后记录约28.311552B；静态PNG显示右端约23B，下表不是对PNG右端的估读。两种呈现分别标注，不推测未取得的绘图过程。[^custom-data]

| 方案 | aggregate |
|---|---:|
| Filters combined | 0.4301733393 |
| Punctuation | 0.4284590501 |
| Line duplicates | 0.4277621992 |
| Short lines | 0.4264796097 |
| 本图Baseline | 0.4249534272 |

组合减baseline乘100约**0.5220个百分点**，不是本次训练结果，不造显著性。

前面C4 aggregate baseline约0.422524且runname不同，不直接拼终点作严格同条件比较。本图无C4曲线，不能凭这一图单独宣布全面超过C4；作者整体描述与图证据分别看。

### 8.3 不能无限外推

图不证明每任务改善，17候选中筛最优可能对任务偏好；缺完整seed区间时不宣布统计显著。原论文的“约1%”描述与此公开JSON终点差也不直接等同，本文用可复算终点值并保留来源条件。

---

## 九、可运行统计与核验范围

### 9.1 三种统计的教学代码

下面接近较新固定实现的前三统计，但标点集合明确自定，不声称完整复现默认语言／切词链。

```python
def line_metrics(text):
    lines = [line for line in text.split("\n") if line.strip()]
    if not lines:
        return None
    seen = set()
    duplicate_chars = 0
    for line in lines:
        if line in seen:
            duplicate_chars += len(line)
        else:
            seen.add(line)
    return {
        "punctuation_ratio": sum(
            line.endswith((".", "'", '"', "!", "?")) for line in lines
        ) / len(lines),
        "short_line_ratio": sum(len(line) <= 30 for line in lines) / len(lines),
        "duplicate_char_ratio": duplicate_chars / len(text.replace("\n", "")),
    }

print(line_metrics("aa\nbb\naa\ncc\naa"))
```

实际输出：

```text
{'punctuation_ratio': 0.0, 'short_line_ratio': 1.0, 'duplicate_char_ratio': 0.4}
```

输入假定字符串；白行不参与前两个比例，但text分母保留非换行字符；保留行不自动rstrip，`Complete sentence. `结尾空格不算指定标点。重复是原始字符串相等，非语义。

### 9.2 等权等样本量W1

```python
import math

def wasserstein_equal_size(a, b):
    if len(a) != len(b) or not a:
        raise ValueError("need nonempty equal-size samples")
    if any(not math.isfinite(value) for value in [*a, *b]):
        raise ValueError("samples must be finite")
    return sum(abs(x - y) for x, y in zip(sorted(a), sorted(b))) / len(a)

print(wasserstein_equal_size([0.1, 0.2, 0.9], [0.0, 0.1, 0.2]))
```

输出0.3。仅一维等权等样本量数值序列；不实现一般带权最优传输，不处理任意极端浮点溢出。

### 9.3 实际验证范围

- 候选两代码块实际运行，空／空白、尾空格、重复、30字符等教学边界检查。
- AST提取历史和较新FineWebQualityFilter.filter，以假word splitter测试r=.12／.67／.01、白行与list_ratio。不是完整word tokenizer或库集成。
- AST提取固定C4QualityFilter.filter，用明示的简单分句替身验证JavaScript／花括号／lorem ipsum冲突顺序、1000字符词长、3词及5句条件、引用清理前词列表。本测试不运行真实语言分句器或完整C4管线。
- W1相同均值不同分布、排序不变、空／长度不等／非有限输入已检查。
- 三图及对应JSON终点、直方图分组和1、阈值阴影0.01已核验；没有运行图notebook写盘代码。
- 原文28B／长训练只读证据，未复现模型或全量过滤；所有删除量是作者报告。

---

## 十、可迁移方法与后续研究

### 10.1 迁移的是发现与验证流程

工程建议：固定较可靠基线→检查统计差异→看删除内容→设阈值→同合同代理训练→单项与组合→检查误删和成本→关键结果扩大验证。

要防止多指标／多阈值选择后只报最好，反复在同benchmark挑规则，来源／主题差异冒充质量，以及英语散文规则损失代码数学。

原文跨旧批发现／2019-18验证有所区分，仍不是证明所有时间和语言有效。需要代表性输入和独立评价，不用“像好数据”代替训练证据。

### 10.2 后续语言适配

FineWeb2进一步比较不同语言上的过滤阈值适配方法；相关启示是英语功能词、字符尺度和默认阈值不能未验证照搬。它不证明一种方法对所有语言最优，也不倒写为v1本节原规则。[^fineweb2]

### 10.3 核验范围与原图状态

2026-12-29成功读取FineWeb原文、三原PNG、对应曲线和统计JSON、历史／较新固定源码、FineWeb原论文、FineWeb2及SciPy官方W1说明。

只使用这三张关键静态原图；交互重复／短行视图取得JSON而非额外静态PNG，已在图解中说明。没有以自绘替代原图；相对assets路径及图注保留来源，不声称查遍全部前沿。

---

## 十一、面试答案与下一篇

**问：怎样发现新质量规则？**

> 先比较已有较好／较差语料的统计分布，距离用于提出候选，直方图经验设阈值，再抽查和代理训练验证。分布差不是逐文档质量标签，也不是因果证明。

**问：为什么不直接用C4逐行标点过滤？**

> 有单项收益但删约30%，可能损失标题和代码。FineWeb选择更保守的组合，再用文档标点比例判断整篇，动作和代价不同。

**问：三个新规则是什么？**

> 标点行比例、重复行字符比例、短行比例。要连版本定义一起讲：0.1／0.01有来源冲突，比较符号、空行和分母也变化，不能只背阈值。

**问：W1大就删吗？**

> 不行，它测分布差且受尺度与权重影响。可能是主题或来源差异，需抽查设阈值，再同合同训练验证。

**问：图说明什么？**

> 相应语料与评测下组合优于自己的baseline。单任务／总分和不同运行baseline不能混用，无误差证据不夸大显著或普遍性。

自测：

- ☐ 区分完整C4与FineWeb基线加C4规则。
- ☐ 说明行删除、文档判断及顺序的不同。
- ☐ 看懂HellaSwag与aggregate排序可以不同。
- ☐ 拆解W1及等权排序手算，指出指标尺度问题。
- ☐ 说明直方图只提出假设，静态PNG只一视图。
- ☐ 解释标点、重复字符、短行统计的分母与边界。
- ☐ 区分0.1／0.01材料与当前代码，不猜历史全部运行参数。
- ☐ 说明空行、尾空格、不同标点集合与第四保护项。
- ☐ 核算26.34%不等于组合22%，0.522pp非通用收益。
- ☐ 说明多候选、多benchmark使用与过拟合风险。
- ☐ 区分隔离代码核验与未运行全量训练。

四句总结：拆强基线；统计提假设而训练验效用；定义和版本比指标名字重要；证据冲突明确记录。

**下一篇：08 · 最终数据集与对照（The final FineWeb dataset）。**本单元结束，待“继续”后启动，不创建待讲空文件。

---

## 参考资料

[^original]: HuggingFaceFW，[FineWeb原文](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1)及[源HTML](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/src/index.html)，Additional quality filtering及两个子节。2026-12-29实时取得；原文17候选和0.1按其文字标注，不替换为未经锁定的运行参数。
[^c4-code]: DataTrove，[固定C4封装](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/filters/c4_filters.py)。用于较新代码的行／文档动作与执行顺序，不冒充原C4全部构建环境。
[^figure1]: FineWeb，[C4规则HellaSwag原PNG](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/main/assets/images/c4_filters_hellaswag.png)，C4子节图，无独立网页图号。
[^c4-data]: FineWeb，[HellaSwag JSON](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/c4_filters_hellaswag/hellaswag_acc_norm.json)与[aggregate JSON](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/c4_filters_hellaswag/agg_score.json)。本篇各自同点读取，不混指标。
[^wasserstein]: SciPy，[scipy.stats.wasserstein_distance官方说明](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.wasserstein_distance.html)。用于一维Wasserstein-1、CDF形式与权重定义；代码为等样本教学实现。
[^figure2]: FineWeb，[stats.png](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/main/assets/images/stats.png)，统计小节中段，仅标点视图，无独立网页图号。
[^stats-data]: FineWeb，[标点分布](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/stats/lines_ended_with_punct.json)、[重复字符分布](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/stats/lines_chars.json)、[短行分布](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/stats/short_lines.json)。阴影与发布视图定义，不根据直方图证明效用。
[^historical-code]: DataTrove，[e996…历史FineWebQualityFilter](https://github.com/huggingface/datatrove/blob/e9963f69f1fbab1a61339bd1b497f6e138b9f47f/src/datatrove/pipeline/filters/fineweb_quality_filter.py)。0.01默认、≤／≥边界及行集合，不能锁定全部原实验配置。
[^current-code]: DataTrove，[441…较新FineWebQualityFilter](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/filters/fineweb_quality_filter.py)。默认0.01、<／>、空白行过滤和第四保护项；隔离word替身测试非完整集成。
[^figure3]: FineWeb，[custom_filters.png](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/main/assets/images/custom_filters.png)，统计子节末图，无独立网页图号。
[^custom-data]: FineWeb，[自定义规则aggregate JSON](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/custom_filters/agg_score.json)。包括单项名0.01和组合名0.1，终点与自己的baseline相减；不凭名字锁定真实参数。
[^fineweb-paper]: Penedo等，[FineWeb原论文](https://arxiv.org/html/2406.17557)，相关过滤正文及附录E.4。正文也有0.1、表格有0.01，候选数16与博客17分开；本文不强行统一材料。
[^fineweb2]: Penedo等，[FineWeb2](https://arxiv.org/html/2506.20920v1)，过滤阈值选择相关部分。后续语言适配研究不当作v1规则或普遍最优证据。
