---
title: FineWeb 08：最终数据集与对照
description: 本节面向英语网页语料的语言模型预训练，属于语料管线的收束与验证。前面分别选择提取、过滤与去重；本篇问：最终管线产生了什么，代理训练与评价合同下的对照证明什么，实际使用还缺什么？
date: 2026-12-29
category: 算法
tags:
  - 精读
  - FineWeb
  - 数据集对照
  - 预训练
  - 版本复现
  - 面试
readingTime: 约 24 分钟
---

# FineWeb 08：最终数据集与对照

> **原文位置**：The final FineWeb dataset及其Comparisons with other web-scale datasets子节。
> **范围**：全管线、阶段模型对照、跨语料比较、发布字段与版本、使用限制。不提前讲FineWeb-Edu。
> **实际核验**：2026-12-29（Asia/Shanghai）实时读取原文、两张原PNG／JSON、当前卡片及固定revision、相关论文与部分模型元信息。未重训模型，未流式下载真实样本。
> **上一篇**：[07 · 额外质量过滤](/algorithms/fineweb-07-quality-filters)。
> **目录**：[FineWeb阅读目录](/algorithms/fineweb-index) · [大模型学习笔记总览](/algorithms/llm-notes-overview)。

## 阅读导航

- [全景与证据](#一这一节大概是干什么的)
- [管线与操作不交换](#二最终配方和实际顺序)
- [增量与范围](#三原图一处理阶段的对照)
- [规模与复现](#四语料池训练曝光与版本)
- [数据范围及小池曝光](#五对照哪些数据集)
- [成绩与结论强度](#六原图二跨语料比较)
- [记录结构及示例](#七发布字段与使用入口)
- [代码与边界](#八可运行的本地字段核验)
- [PII、安全和Agent用途](#九用途与治理限制)
- [工程步骤及研究](#十怎样做数据选择与后续比较)
- [面试与收束](#十一面试答案与下一篇)
- [一手来源](#参考资料)

---

## 一、这一节大概是干什么的？

### 1.1 类别、问题与全景

本节面向**英语网页语料的语言模型预训练**，属于语料管线的收束与验证。前面分别选择提取、过滤与去重；本篇问：最终管线产生了什么，代理训练与评价合同下的对照证明什么，实际使用还缺什么？例如，为英语技术文档模型选语料，需要同时检查正文覆盖、处理版本、训练曝光与评测，而不是只看数据集容量。[^original]

```text
加入处理步骤 → 阶段代理模型对照
最终FineWeb → 不同语料训练的代理模型比较
```

规模、曝光和成绩是三个不同问题。FineWeb-Edu在下一章，不把其成绩混入FineWeb本体。

### 1.2 贡献与局限

原文总结15T初始语料和实验阶段，并比较七份数据。它是相应模型、预算和评价条件下的证据，不证明所有用途通用最优。本篇补充当前发布卡片与版本、用途限制，不用今天的规模倒改旧实验。

前置背景与实验定义分别见：

- [01 · 文章全景、来源与规模处理](/algorithms/fineweb-01-source)。
- [02 · 质量定义与代理评价](/algorithms/fineweb-02-good-data)。
- [03 · 消融与评测合同](/algorithms/fineweb-03-ablation)。
- [07 · 最终质量规则及证据边界](/algorithms/fineweb-07-quality-filters)。

只链接所需背景，不重复旧篇，也不修改旧笔记。

---

## 二、最终配方和实际顺序

### 2.1 原文列出的实验路线

原文总结：基础过滤→每dump独立MinHash→所选C4→自定义规则，初始最终约15T。[^original]

正文提取是更早的起点；C4规则不等于整个C4数据集，也不包括未采用的逐行terminal punctuation规则。07的阈值冲突仍保留，不能到总结章节就假装历史配置全部恢复。

### 2.2 当前发布流程与报告阶段不完全相同

当前官方卡片列：URL→Trafilatura→英语筛选→质量（Gopher/C4/custom）→独立MinHash→PII格式处理。[^card]

原文阶段顺序与实际卡片／代码顺序分别记录，不强行当一模一样的可执行程序。复现要固定代码、配置与输入，不能把步骤名字任意交换。

教学例子：近似重复簇里A质量差但成为代表，B质量好。如果先去重选A删B，再过滤A，簇全没；先过滤A再去重，可留B。这不是对原数据损失的实测，只说明非交换风险。

### 2.3 补充原文的重要管线总览图

![FineWeb原文：完整数据处理管线总览](/images/notes/fineweb/08-fineweb-pipeline.png)

*原图来源：FineWeb博客“The FineWeb recipe”主节开头、正文提取小节之前；网页没有独立图号。资源为`assets/images/fineweb-recipe.png`，本次固定在Space revision `1b55b511817f80d5ceaa822a58070ed3685831c5`，2026-12-29保存并目视核对。它是全管线示意，因此归入本篇配方总结，不另建一篇重复正文。*

**怎样读箭头**：从左上角向右读到Gopher filtering，再向下到MinHash dedup，沿下排向左经过C4 filters、Custom filters，最后到PII removal。不能把下排也从左向右读。图中依次包括URL filtering、Text extraction、Language filtering、Gopher filtering、MinHash dedup、C4 filters、Custom filters和PII removal。

**与前文的关系**：正文提取对应04；语言／Gopher等基础过滤对应05；MinHash对应06；C4及自定义规则对应07。本图补全整体位置关系，不能替代各篇对参数、消融与版本的解释。

**证据边界**：这是作者的总览示意，不是逐阶段成绩图，不证明每个步骤都单独提高模型能力。图示中MinHash位于C4／自定义规则之前；2.2已经说明当前发布卡片／配置所列顺序与报告阶段不同，因此不能把这张图直接当作所有版本的精确可执行顺序。图中的“PII removal”也是步骤标签，不能据此保证最终语料完全匿名或没有任何个人信息。

原图出处：[FineWeb源HTML](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/1b55b511817f80d5ceaa822a58070ed3685831c5/src/index.html) · [原始管线PNG](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/1b55b511817f80d5ceaa822a58070ed3685831c5/assets/images/fineweb-recipe.png)。

---

## 三、原图一：处理阶段的对照

![FineWeb原图：处理步骤的代理训练对照](/images/notes/fineweb/08-filtering-steps.png)

**来源及图注**：The final FineWeb dataset小节，资源filtering_steps.png，无网页独立图号。横轴十亿训练token，纵轴Aggregate Score；绿基础过滤、粉独立MinHash、蓝加所选C4、橙再加custom。原图已查看，图例与坐标可读。下面表格取公开aggregate JSON的未平滑单个末点，不是从PNG读值，也不是滚动均值；静态PNG的精确绘图处理尚未恢复，不把它认定为最后五点平均。[^figure1]

**读图顺序（2026-12-29补充核验）**：先按图例还原累计配方：绿基础过滤→粉加独立MinHash→蓝再加所选C4→橙再加custom；固定相同训练曝光，比较相邻阶段的增量。这不是各规则分别对原始数据的独立效应，不能把去掉任一步时的结果直接从图中读出来。总览图讲操作路径，本图讲训练对照；两者用途不同。最后custom增量很小，不因正数就判定显著。

### 3.1 最后共同检查点

公开JSON的未平滑单个最后共同检查点，曝光350.224384B：[^steps-data]

| 版本 | aggregate |
|---|---:|
| 基础过滤 | 0.4696521014 |
| 独立MinHash | 0.4865870923 |
| 加所选C4 | 0.4897000454 |
| 加custom | 0.4899616949 |

百分点增量：

$$
\Delta_i=100(S_i-S_{i-1})
$$

$S_i$是第i个阶段score，前一阶段为$S_{i-1}$，乘100转换到百分点，不是相对百分比。

增量约1.6935、0.3113、0.0262，总2.0310个百分点。最后custom很小，不因为正数就称统计显著。

### 3.2 原文结论的条件

原文称各步骤带来改善；图支持相应实验趋势。累计对照不等于所有顺序／组合均验证，也不分离全部交互。

07短实验custom组合对自身baseline约0.522pp，本长训练最后点约0.0262pp，预算／基线／运行不同，不强求一致，不将其直接算作重复实验。

无完整seed区间，不证明所有任务或大模型同提升；aggregate可掩盖任务退化。

---

## 四、语料池、训练曝光与版本

### 4.1 三类量分别理解

| 量 | 意义 |
|---|---|
| 15T | 原报告最终语料池token |
| 350B | 代理训练曝光预算量级 |
| 约0.49 | 特定aggregate任务组合score |

$$
\frac{350B}{15T}=\frac{350}{15000}\approx2.33\%
$$

B为十亿、T为万亿，这只是规模比，不是模型学会知识比例，也不保证训练无重复或数据抽样完全均匀。图未训练完15T，不预测满池最终成绩。

### 4.2 当前版本要固定

本次卡片写超过18.5T，原始15T；changelog记录追加批次和修复。原实验用原口径，实际使用固定版本／commit，不把18.5T倒填为旧实验输入。[^card]

本次可见仓库revision：

```text
9bb295ddab0e05d785b879661af7260fed5140fc
```

卡片较新变更v1.4.0为2025-07-11；修复与新增记录可影响总量。同名不保证同输入，不声称其他位置没有后续发布。本次固定卡片与main内容一致。[^repo-meta]

---

## 五、对照哪些数据集？

### 5.1 原文数据范围和近似规模

| 数据集 | 原文公开规模 | 条件 |
|---|---:|---|
| RefinedWeb | 500B | 公开版本，不等于其全部内部语料 |
| C4 | 172B | 本节约数，前文还有约175B口径 |
| Dolma v1.6 | 3T | 本节Common Crawl部分 |
| The Pile | 340B | 混合来源，不仅纯网页 |
| SlimPajama | 627B | 版本／处理应固定 |
| RedPajama2 | 20T | 原文标deduplicated版本 |
| FineWeb | 15T | 原报告版本 |

以上是原文报告，不是2026全部数据集最新规模。数据名不代替具体配置，尤其不把完整Dolma其他混合成绩当本节CC部分。[^original]

### 5.2 C4小池与350B曝光的复现缺口

原文C4约172B，训练量约350B：

$$
350/172\approx2.03
$$

当前官方卡片说明：较大集合抽取约350B，小于350B的集合使用整个集合。这个说明描述所用训练集合，不完整定义重复遍历、packing与最终累计曝光。[^card]

因此，若严格只用172B池并达到350B曝光，就需重复或其他补足方式；但本篇没有恢复C4实际曝光／遍历政策，也可能存在原文总体预算说明与小数据实际训练量之间的口径差异。不能凭这些约数认定实际训练一定有2.03次遍历，更不能宣布原实验自相矛盾。不把 [03 · 消融与评测设计](/algorithms/fineweb-03-ablation) 的单epoch子集说明无条件套给全部对照。

本次检查一个公开C4代理模型卡，它含自动模板与占位内容，未提供足够训练细节；没有恢复原始每数据集epoch／采样配置。此缺口不自动否定比较，但完整复现必须核对。[^c4-model-card]

---

## 六、原图二：跨语料比较

![FineWeb原图：不同语料的代理模型对照](/images/notes/fineweb/08-dataset-comparisons.png)

**图注**：Comparisons with other web-scale datasets，资源dataset_ablations.png，无网页独立图号。横轴训练曝光十亿token，纵轴aggregate；各线是对应语料训练模型成绩，不是数据自带分数。原图查看可读。表格取公开aggregate JSON的未平滑单个末点，不是PNG读数或滚动均值。静态PNG的精确绘图处理未恢复，不能根据索引中的slider默认值就认定PNG采用最后五点平均。[^figure2]

**读图顺序**：先辨认每条线对应的语料，再在共同训练预算处比较模型成绩；图中没有FineWeb-Edu，它属于后续11的对照。线不是数据自带的教育分，外部语料也不是同一数据的去除组件版本。PNG局部排序与JSON未平滑单点不完全相同，应分别说明，不挑选一种呈现来夸大领先；也不把原文当时的有限对照当作今天的全语料排名。

### 6.1 公开最后共同检查点

公开JSON最后共同检查点约350.224384B，以下为未平滑单点数值：[^comparison-data]

| 数据 | score | FineWeb减它／百分点 |
|---|---:|---:|
| FineWeb | 0.4899616949 | — |
| RefinedWeb | 0.4861010462 | 0.3861 |
| C4 | 0.4839635268 | 0.5998 |
| Dolma | 0.4816214181 | 0.8340 |
| SlimPajama | 0.4769017845 | 1.3060 |
| RedPajama2 | 0.4709850252 | 1.8977 |
| The Pile | 0.4645387642 | 2.5423 |

本表的RefinedWeb／C4排序仅指这个原始末点：RefinedWeb高于C4；静态PNG右端却展示C4线在RefinedWeb之上。两种呈现不是同一读数口径，不能将单点排序扩展为整段曲线或所有展示处理的排序；本篇不推测造成静态图差异的具体窗口或绘图流程，也不修改正确的JSON数值。

这些结果支持相应代理、预算与评价下FineWeb较高，不证明任何架构／所有任务／所有语言通用最优。不能把作者当时“领先开放语料”的描述当2026当前所有语料排名。

### 6.2 两图复用结果与不确定性

本次两张JSON的最终FineWeb曲线逐点一致，不计作两次独立训练增强置信度。公开CSV并非只有八列，本篇选取八个acc_norm任务家族列求平均；具体列和聚合说明见 [03 · 公开aggregate的实际口径](/algorithms/fineweb-03-ablation#六公开-aggregate-score-的实际口径)。本次再次检查1176行，与报告顶层平均一致，不由此断言所有子任务内部聚合。[^csv]

无完整seed误差／污染／逐任务详细分析时，不宣称所有差值显著或能力全面提高；小模型排序外推需验证。

---

## 七、发布字段与使用入口

### 7.1 官方字段的三组职责

卡片列text、id、dump、url、date、file_path、language、language_score、token_count。[^card]

| 职责 | 字段 | 注意 |
|---|---|---|
| 内容／数量 | text、token_count | token_count为GPT-2，不自动适用于其他tokenizer |
| 溯源 | id、dump、url、date、file_path | id是原记录标识，不是内容语义hash；date是抓取不保证发布日期 |
| 处理标签 | language、language_score | 语言分类结果不是word英语比例或质量分 |

来源和记录定位便于回溯、抽查、污染分析，但不保证事实正确。

### 7.2 从小配置开始，不整体下载

官方提供完整、dump配置、sample-350BT／100BT／10BT；采样继承关系见卡片。10BT约10Btoken，不是10条记录。[^card]

先固定revision，选小配置，流式检查少量字段，用目标tokenizer计数，再安排训练样本。流式不保证每次仅下载返回记录的字节。

未执行的API示意：

```python
from itertools import islice
from datasets import load_dataset

rows = load_dataset(
    "HuggingFaceFW/fineweb",
    name="sample-10BT",
    split="train",
    streaming=True,
    revision="9bb295ddab0e05d785b879661af7260fed5140fc",
)
for row in islice(rows, 3):
    print(row["dump"], row["token_count"])
```

输入配置和revision来自本次官方卡片／元信息，作为使用示意。**本次未安装或执行datasets联网读取，也未下载真实三条样本**；运行仍需匹配依赖、访问条件和相应数据分片。

---

## 八、可运行的本地字段核验

### 8.1 合成记录的最小检查

不完整校验官方schema，也不真正分词。

```python
def inspect_record(row):
    required = (
        "text", "id", "dump", "url", "date",
        "file_path", "language", "language_score", "token_count",
    )
    missing = [key for key in required if key not in row]
    if missing:
        raise ValueError(f"missing fields: {missing}")
    if not isinstance(row["text"], str) or not row["text"].strip():
        raise ValueError("empty text")
    if type(row["token_count"]) is not int or row["token_count"] <= 0:
        raise ValueError("invalid token count")
    return row["dump"], row["token_count"]

example = {
    "text": "The request timeout is thirty seconds.",
    "id": "toy-1",
    "dump": "CC-MAIN-2024-10",
    "url": "https://example.com/docs",
    "date": "2024-04-01T00:00:00Z",
    "file_path": "toy-source.warc.gz",
    "language": "en",
    "language_score": 0.9,
    "token_count": 8,
}
print(inspect_record(example))
```

输出`('CC-MAIN-2024-10', 8)`。8是人工教学数，不声称这个英文字符串真实GPT-2数为8。

required只检查存在，strip拒绝空白，严格int排除bool；返回元信息不验证计数正确。其他字段类型、score范围与时间格式仍需完整检查，不能因本函数通过称语料合格。

### 8.2 实际核验范围

本地检查成功记录、缺字段、空文本、非正计数和bool。辅助脚本另检查有限语言分数，区别于上面简化函数，不冒称其已实现。

两图JSON有限值、横轴、共同点及相同FineWeb曲线已检查；阶段增量求和匹配总增量，公开CSV1176行顶层平均再次核算。

仅执行标准库／合成数据，不进行真实语料流式下载、完整治理审核、模型训练或效果测量。

---

## 九、用途与治理限制

### 9.1 PII处理不能保证全移除

官方卡片报告对email和公共IP格式替换，不对phone regex统一处理（误报考虑），仍可能残留PII；并报告有害内容与偏差残留。[^card]

这仅转述卡片范围，不声称本次验证真实所有敏感信息。URL列表和PII formatter不等于完整安全体系；卡片示例IP是当时替换选择，不能当永久安全清单推广。

### 9.2 用途匹配

卡片提示代码可能较少，代码任务可考虑专门语料；某些网站专门整理版本可能更合适，因为此管线未对各网站单独定制。[^card]

FineWeb主要网页正文，不自动包含工具动作、执行反馈和纠错轨迹；不等于Agent后训练数据。英语网页aggregate成绩不能替代代码／中文／Agent能力证据。

### 9.3 条款仅报告，不作法律判断

卡片声明ODC-By 1.0及Common Crawl条款。本文仅报告来源说明，不提供法律结论；实际用途需核对版本、条款和权限，不能因名字“开放”忽略约束。[^card]

---

## 十、怎样做数据选择与后续比较？

工程建议分四层：目标匹配、版本处理、训练合同、治理评价。

1. 目标是英语网页、代码、数学、多语言还是Agent轨迹？
2. 固定哪批／版本、提取器和去重／质量顺序？
3. tokenizer、预算、重复曝光和模型规模如何？
4. 来源、PII、安全、污染、任务覆盖和不确定性怎样检查？

例如训练代码Agent，不因为本篇英语网页图第一就省略代码／行动反馈数据；曾经某图领先不等于每项目最佳。

后续FineWeb2论文明确其本体不含英语，建议与FineWeb补充；不只凭名称“2”自动替代英语集。[^fineweb2]

本次核对范围为原文、图表、当前及固定卡片、元信息、部分模型卡与FineWeb2。一个查询的FineWeb模型卡路径未取到（401），不称已完整读全部模型卡。原公开checkpoint每1000训练步的说明保留来源，不证实全部文件完整可访问。[^original]

---

## 十一、面试答案与下一篇

**问：最终配方是什么？**

> 原报告基础过滤、独立批MinHash、所选C4和自定义规则形成约15T。实际发布还需固定代码顺序、版本及PII处理，报告阶段不等于可交换程序。

**问：比其他数据好是什么意思？**

> 作者代理模型、约350B曝光及指定aggregate下较高，不是所有规模、语言、用途最优。还要检查版本、重复曝光、逐任务与不确定性。

**问：15T与350B区别？**

> 可用池与实际训练曝光，模型未在本图吃完15T，也不表示学习了某知识比例。

**问：为什么要固定版本？**

> 新增批次、修复、删除会改变输入，同名不保证同数据；记录revision、tokenizer和管线才能复现。

**问：能直接用作Agent训练吗？**

> 主要是网页文本，不自动含行动和反馈轨迹；目标、后训练与评价需单独设计，基础分数不等于Agent能力。

自测：

- ☐ 区分报告阶段与当前卡片执行顺序。
- ☐ 用先去重／后过滤例说明非交换风险。
- ☐ 算阶段增量，解释最后0.0262pp不能夸大。
- ☐ 区分池、曝光、成绩和版本。
- ☐ 说明15T／18.5T不能倒填历史。
- ☐ 说明对照公开版本与Dolma CC部分。
- ☐ 解释172B池与350B曝光复现缺口。
- ☐ 解读七条模型曲线和条件领先。
- ☐ 说明两图FineWeb复用，非独立重复。
- ☐ 区分记录id、抓取时间与token计数。
- ☐ 区分未执行网络例与已执行合成核验。
- ☐ 说明PII、安全、代码和Agent用途限制。

四句总结：最终配方也需版本顺序；池曝光成绩分别看；领先带合同；处理仍有用途治理边界。

**下一篇：09 · 教育价值标注（FineWeb-Edu）。**本次停在此处，不提前创建下一文件或讲教育筛选。

---

## 参考资料

[^original]: HuggingFaceFW，[FineWeb原文](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1)及[源HTML](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/src/index.html)，The final FineWeb dataset与Comparisons。2026-12-29实时读取，原15T／对照规模／checkpoint说明按当时口径。
[^figure1]: FineWeb，[filtering_steps.png](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/main/assets/images/filtering_steps.png)，最终数据小节图，无独立图号。
[^steps-data]: FineWeb，[阶段aggregate JSON](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/all_filtering_steps/agg_score.json)，各阶段末点350.224384B；与07不同预算／基线不强混。
[^figure2]: FineWeb，[dataset_ablations.png](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/main/assets/images/dataset_ablations.png)，不同语料对照图，无独立图号。
[^comparison-data]: FineWeb，[dataset_ablations aggregate JSON](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/dataset_ablations/agg_score.json)，同点比较七线，不称所有今日语料通用排名。
[^card]: HuggingFaceFW，[固定revision数据集卡](https://huggingface.co/datasets/HuggingFaceFW/fineweb/blob/9bb295ddab0e05d785b879661af7260fed5140fc/README.md)。2026-12-29核对与main内容一致；用于当前18.5T、字段、流程、sample、PII及用途说明，不充当旧实验完整配置。
[^repo-meta]: HuggingFaceFW，[FineWeb官方仓库](https://huggingface.co/datasets/HuggingFaceFW/fineweb)。本次API元信息revision `9bb295ddab0e05d785b879661af7260fed5140fc`，卡片较新记录v1.4.0为2025-07-11；不声明别处无后续版本。
[^csv]: FineWeb，[eval_results.csv](https://huggingface.co/datasets/HuggingFaceFW/fineweb/blob/main/eval_results.csv)。本次1176行八列均值复算，不把所有图当独立seed重复。
[^c4-model-card]: HuggingFaceFW，[ablation-model-c4模型卡](https://huggingface.co/HuggingFaceFW/ablation-model-c4/blob/main/README.md)。本次读到自动模板，未提供完整训练流程；不凭该卡恢复C4重复曝光政策。
[^fineweb2]: Penedo等，[FineWeb2原论文](https://arxiv.org/html/2506.20920v1)，Creating the FineWeb2 dataset部分，说明其本体不含英语并建议补充FineWeb；后续研究不混为v1对照。
