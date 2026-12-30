---
title: FineWeb 01：数据来源与规模处理
description: 合并精读原文的两个铺垫小节：原始网页从哪来，以及怎样大规模处理。
date: 2026-12-23
category: 算法
tags:
  - 精读
  - 预训练
  - 数据工程
  - FineWeb
  - CommonCrawl
  - 面试
readingTime: 约 41 分钟
---

# FineWeb 01：数据来源与规模处理

> **文件组织**：本文件只合并原文中连续的两个铺垫小节 Finding the raw data 与 Processing at scale。后续核心小节分别成文，不再向本文件追加全篇内容。
> **本篇范围**：第一章 Web data 的前两个小节，均已讲解并通过独立审查。下一个阅读单元是 What is good data?。
> **核验日期**：第一单元 2026-12-23；第二单元 2026-12-28，均为客户端本地日期（Asia/Shanghai）。第二单元原文使用已核验快照，当前实现另行复核；统计口径分别标注。
> **前置笔记**：[2.1 预训练：基座模型是怎么来的](/algorithms/pretraining)。只用于连接学习路线，不代表本次对旧笔记全文做过准确性审核。
> **返回目录**：[FineWeb 阅读目录](/algorithms/fineweb-index) · [大模型学习笔记总览](/algorithms/llm-notes-overview)。

## 阅读导航

- [文章全景与原文结构](#一这篇文章是干什么的)
- [数据来源与方案取舍](#二获取数据与构建训练集不是一回事)
- [批次、URL 与内容身份](#三一个抓取批次意味着什么)
- [原始文件格式](#四warcwetwat保留了什么决定还能做什么)
- [规模、公式与可运行例子](#五数据规模与重复先统一口径再讨论质量)
- [工程落地](#六实际项目先建立可追溯的原料清单)
- [后续资料及证据边界](#七后续进展核验不要混淆原文与当前版本)
- [面试与章节衔接](#八面试答案配图核验与下一节)
- [规模处理的原文主线与版本](#九processing-at-scale这一单元要解决什么)
- [Document、管线与生成器](#十模块化与流式怎样连接数据处理步骤)
- [任务切分与并发](#十一分片与并发taskworkerrankshard-的区别)
- [速度、恢复与边界](#十二速度与可靠性为什么并行不等于越多越好)
- [统计与全局去重结构](#十三统计与多阶段系统能否解释处理结果)
- [接口示例和核验状态](#十四当前接口示例验证状态与复现边界)
- [规模处理面试与下一节](#十五本单元面试答案与下一节)
- [参考资料](#参考资料)

---

## 一、这篇文章是干什么的？

### 1.1 所属类别与核心问题

*FineWeb: decanting the web for the finest text data at scale* 是长篇技术报告，不是传统教材。它属于：

> **大模型预训练 → 数据工程 → 网页数据清洗、去重与质量评测。**

它研究：**怎样把大规模网页抓取结果变成适合语言模型预训练的文本，并通过实验检验处理方法是否有效？**[^original]

FineWeb v1 主要处理英语网页文本；后续多语言范围在第七节单独说明，不将英语配方视为跨语言通用结论。[^fineweb-card]

它不是主要讲 Transformer 架构、SFT、Agent 或推理服务。来源代码的页面元信息标注发布于 2024-05-28；本篇精读把原文与截至 2026-12-23 核对的后续资料分开。

### 1.2 任务场景与方法全景

一篇网页可能同时包含教程、导航、广告、版权声明和重复模板。抓取成功只代表获得了内容，不代表得到可用训练样本。

教学流程概览：

```text
获取网页 → 提取文本 → 过滤 → 去重 → 进一步筛选
                         ↓
              用训练与评测检验处理效果
```

例如，技术教程正文解释“请求超时”，同一页面还带导航与页脚。我们关心的不只是页面下载了没有，而是哪些文本进入训练、留下了什么分布、删掉了什么信息。

本文值得读的原因是：它不仅列处理步骤，还用消融与模型评测比较设计选择。本篇学习目标不是背“爬取、清洗、去重”，而是回答每一步的目的、实现、成本和证据。[^original]

**贡献与边界**：原文提供网页语料构建、过滤与去重的开放实验，以及教育价值子集 FineWeb-Edu；不能据此推出其配方适用于所有语言、领域和训练设置。后续章节再具体审视实验条件。

### 1.3 原文目录及当前阅读位置

下表按原文大章节排列；中文标题为本笔记译名。[^original]

| 原文章节 | 主问题 | 进度 |
|---|---|---|
| Web data | 数据来源、规模处理、好数据定义与评测 | 已完成数据来源与规模处理，后两小节待讲 |
| The FineWeb recipe | 正文提取、过滤、去重及最终数据 | 待讲 |
| FineWeb-Edu | 教育价值标注、分类与筛选 | 待讲 |
| Bonus: CommonCrawl over time | 不同时间批次的差异 | 待讲 |
| Conclusion and looking forward | 总结与下一步 | 待讲 |

第一章 Web data 的顺序是：

1. **Finding the raw data**：原始数据来源——已完成。
2. **Processing at scale**：如何扩展处理规模——本次单元。
3. **What is good data?**：如何定义好数据。
4. **Ablations and evaluation setup**：如何设置消融与评测。

第一单元的格式说明、身份区分和数字推演，以及第二单元的实现展开均是必要补充，不冒充原文新增小节；未完成的内容不提前写成结论。

---

## 二、获取数据与构建训练集不是一回事

### 2.1 两个阶段解决不同问题

原文区分自行抓取与使用公开抓取档案，FineWeb 采用 Common Crawl（CC）作为起点。[^original]

以收集技术文档为例：

| 阶段 | 主要问题 | 教学例子 |
|---|---|---|
| 获取 | 收集到了什么？ | 保存一篇超时配置教程 |
| 文本处理 | 哪些部分值得保留？ | 去掉导航，保留解释与代码 |
| 训练样本构建 | 文本怎样被模型使用？ | 用指定 tokenizer 编码并构造序列 |

**Common Crawl 提供抓取档案，不是已经完成所有训练质量处理的数据集。**原始档案和 FineWeb 成品处于不同处理阶段。

### 2.2 自行抓取与公开档案的取舍

以下是基于原文两条路线的工程分析，不是原文逐项给出的实验结论。

| 维度 | 自行抓取 | 公开抓取档案 |
|---|---|---|
| 来源控制 | 可设计采集目标 | 受已有覆盖范围和时间约束 |
| 主要投入 | 采集系统加后处理 | 重点放在后处理 |
| 复现实验 | 需记录抓取版本、来源与结果 | 可指定公开批次，并记录所选记录 |
| 质量保证 | 自己抓取不自动保证质量 | 公开档案不自动保证质量 |

例子：想收集特定项目的最新版文档，自行抓取可以主动选择该站点；公开快照可能没有该版本，但便于复用已有的大规模档案。

**本质**：来源控制与处理能力是两个维度。公开档案不意味着不能再筛选，自行抓取也不意味着无需清洗。

---

## 三、一个抓取批次意味着什么？

### 3.1 批次不是互联网的完整镜像

原文用 crawl 和 dump 指代相关抓取批次，也讨论多个时间快照。档案记录该批次实际获得的内容，而不是某一天互联网的完整镜像；没有记录不等于网页不存在。[^original][^cc-overview]

**本节不声称每批包含相同网页，不声称每个 URL 都完整重抓。**

### 3.2 记录、URL 与内容是三种身份

教学例子：

| 批次 | 地址 | 内容情况 |
|---|---|---|
| 批次 1 | 教程原站 | 教程 A |
| 批次 2 | 教程原站 | 教程 A，没有变化 |
| 批次 2 | 转载站 | 相同教程 A |
| 批次 3 | 教程原站 | 教程 A，增加新章节 |

三种身份分别是：

- **记录身份**：哪次获取产生的哪条记录。
- **地址身份**：哪个 URL。
- **内容身份**：正文完全相同、近似相同，还是已经变化。

URL 不足以作为完整内容去重的唯一依据：相同 URL 可能更新，不同 URL 可能转载同一内容。

这也说明跨时间收集可以带来新信息，也会增加重复。不能在未比较内容前，把所有重复 URL 都当成无用数据，也不能把不同 URL 都当成独立信息。

本节建立概念；精确／近似去重算法与“保留哪份”的策略，在原文去重章节讲。

---

## 四、WARC、WET、WAT：保留了什么，决定还能做什么

### 4.1 三种格式的职责

以下格式定义来自 Common Crawl 官方说明，作为理解数据来源的补充。[^cc-formats]

| 格式 | 主要保存内容 | 主要用途 |
|---|---|---|
| WARC（Web ARChive） | 抓取记录，如 HTTP 信息和资源内容 | 保留重新解析与选择提取器的空间 |
| WET（WARC Encapsulated Text） | 从网页提取的纯文本 | 直接开展文本分析 |
| WAT | 由抓取记录解析的结构化元数据 | 分析链接与相关元信息 |

WARC 是归档记录容器，不应理解为里面只有正文 HTML；WAT 不是另一份正文训练集；WET 也不是完成所有预训练质量过滤的成品。

### 4.2 去掉 HTML 标签，不等于识别正文

自拟网页片段：

```html
<nav>首页　登录　联系我们</nav>
<article>超时值为 30 秒。超过该时间后请求失败。</article>
<footer>版权声明</footer>
```

若只是去标签，可能得到：

```text
首页 登录 联系我们
超时值为 30 秒。超过该时间后请求失败。
版权声明
```

文本已经不是 HTML，但导航和页脚仍可能存在。**格式变成纯文本不自动解决正文提取与质量筛选问题。**

### 4.3 为什么保留重新提取的空间？

FineWeb 从 WARC 重新提取文本，而非直接将 WET 当作最终起点。[^extraction]

WET 便于直接使用；WARC 保留重新解析和选择提取器的机会，代价是增加解析、存储读取与计算工作。

例如，同一教程上不同提取器对代码块、正文与导航的处理可能不同。哪种更适合训练不能仅靠格式名称判断，需要后面的对照实验。这里不提前给出提取器比较的数字结论。

---

## 五、数据规模与重复：先统一口径，再讨论质量

### 5.1 四个数不能互相替代

原文描述的初始 FineWeb 约为 **15 万亿 token**，使用 **96 个快照**；当前小节举例的 **2024 年 4 月**批次约有 27 亿网页、386 TiB 未压缩 HTML。[^original]

| 数字／单位 | 在统计什么 | 不能混成什么 |
|---|---|---|
| 386 TiB | 一个特定批次的未压缩 HTML 体积 | 不是最终训练 token 数 |
| 27 亿网页 | 同一示例批次的网页规模 | 不保证同等数量的不同内容 |
| 15 万亿 token | 初始 FineWeb 处理后文本计数 | 不是当前永远固定的规模 |
| 96 个快照 | 多个来源批次 | 不是 96 次模型训练 |

TiB 是二进制单位，$1\ \mathrm{TiB}=2^{40}$ 字节；TB 是十进制单位，$1\ \mathrm{TB}=10^{12}$ 字节。$2^{40}$ 表示 2 连乘 40 次，$10^{12}$ 表示 1 后面 12 个零。原文总磁盘空间与本节的未压缩批次体积也不能混同。

token 数取决于 tokenizer。原文以 GPT-2 tokenizer 计数；换 tokenizer，切分可能变化。字符数不是 token 数，不能用平均比例反推出精确规模。[^original]

### 5.2 重复会改变训练分布，不仅改变体积

教学假设：五条记录都长 100 token，内容分别为 A、A、A、B、C。A 的三份文本完全相同，使用同一个 tokenizer。

原始 token 总量：

$$
T_{\mathrm{raw}}=5\times100=500
$$

- $T$：token 总数。
- 下标 $\mathrm{raw}$：原始记录。
- 5：记录数量。
- 100：本例指定的每条长度，不是网页平均长度。
- $\times$：乘法。

若按原始数据的 token 位置均匀抽取，落入内容 A 的概率是：

$$
p_A=\frac{3\times100}{500}=0.6
$$

- $p_A$：抽到属于内容 A 的 token 的概率。
- 分子：A 的三份记录贡献的 token。
- 分母：全部 token。

相同内容每份只保留一次：

$$
T_{\mathrm{unique}}=3\times100=300,\qquad
p_A=\frac{100}{300}=\frac13
$$

下标 $\mathrm{unique}$ 表示本教学例子中按相同内容只保留一份；$\qquad$ 只是排版间隔。

A 的占比从 60% 变成约 33.3%。如果各 token 位置以相同权重参与经验训练目标，重复文本的相对贡献就相应增加；实际贡献还受采样权重、训练步数等因素影响。

**本质**：去重同时改变总量与相对内容权重。这个例子不证明“去重越多越好”；是否改善模型要控制实验条件验证。

### 5.3 可运行教学代码与接口说明

下面接收预先给出的内容标记与 token 数，检查统计关系。它不是实际网页去重器，也不实现 MinHash 或正文提取。

```python
from collections import Counter

def summarize(records):
    if not records:
        raise ValueError("records must not be empty")

    # records 中每项为 (内容标记, 教学 token 数)
    lengths = {}
    total_tokens = 0
    tokens_by_content = Counter()

    for content_id, token_count in records:
        if type(token_count) is not int or token_count <= 0:
            raise ValueError("token_count must be a positive integer")

        if content_id in lengths and lengths[content_id] != token_count:
            raise ValueError("same content must have the same token count")

        lengths[content_id] = token_count
        total_tokens += token_count
        tokens_by_content[content_id] += token_count

    unique_tokens = sum(lengths.values())

    return {
        "records": len(records),
        "unique_contents": len(lengths),
        "raw_tokens": total_tokens,
        "unique_tokens": unique_tokens,
        "a_share_before": tokens_by_content["A"] / total_tokens,
        "a_share_after": lengths.get("A", 0) / unique_tokens,
    }

print(summarize([
    ("A", 100), ("A", 100), ("A", 100),
    ("B", 100), ("C", 100),
]))
```

- `content_id`：教学内容身份，不是算法发现的近似重复。
- `lengths`：每份不同内容只记一次长度。
- `Counter`：按内容身份累积 token 数。
- `total_tokens`：全部记录总量。
- `unique_tokens`：同内容保留一份的总量。
- `lengths.get("A", 0)`：没有 A 时返回 0。
- 使用严格整数类型检查，排除布尔值、浮点数和非法计数。

同内容要求长度一致，是因为本例假定相同文本用同一个 tokenizer 统计。真实内容指纹、规范化、哈希碰撞与近似重复尚未实现。

实际主例输出：

```text
{'records': 5, 'unique_contents': 3, 'raw_tokens': 500,
 'unique_tokens': 300, 'a_share_before': 0.6,
 'a_share_after': 0.3333333333333333}
```

此处为阅读方便换行，数值与程序一致。本次最小验证包括：主例、单条记录、没有 A、不同长度的不同内容、空输入、非正／非整数计数，以及同内容计数矛盾。代码只做教学内存计算，不访问网络、不写文件。

---

## 六、实际项目先建立可追溯的原料清单

以下是工程建议，不是声称 FineWeb 原始数据包含同名字段。

```text
source：Common Crawl
selected_dumps：明确的批次清单
url：来源地址
record_locator：归档文件及记录定位
capture_time：抓取时间
input_format：WARC
extraction_version：尚未提取；后续记录实际版本
tokenizer：尚未确定；计数前必须确定
```

以超时教程为例：

1. 固定批次，选定一小组记录，记录定位信息。
2. 核对取得的是网页抓取记录还是已提取文本。
3. 保留原始定位与后续处理版本，方便回溯。
4. 比较提取器时，保证双方输入的是同一组记录。
5. 统计 token 前固定 tokenizer，记录统计阶段。

作用是避免实验的输入在不知情的情况下改变。提取异常时可以回到原料；数据量变化时，可以区分是记录、文本还是计数方法改变。

**可追溯不自动保证正确**。具体规模处理机制已收录在本文件第九至十五节（Processing at scale）。

---

## 七、后续进展核验：不要混淆原文与当前版本

### 7.1 核验范围与实际日期

本次于 **2026-12-23** 核对：

- FineWeb 原文与源 HTML；
- Common Crawl 官方格式说明与概览；
- FineWeb 当前官方数据集卡；
- FineWeb2 官方数据集卡与原论文。

这些是一手来源；不声称覆盖所有后续研究，也不为了“最新”添加不相关的模型榜单。

### 7.2 FineWeb 原始规模与当前数据集卡

当前卡片写的是 **超过 18.5 万亿 token，最初为 15 万亿**。这属于版本更新；解释原文实验时仍用当时输入和预算，不能直接将较新规模代入旧实验。[^fineweb-card]

例子：比较原文的一次过滤消融时，要确认它用的是哪一批数据，不因为今天卡片更大就推断当时实验也使用了更大数据。

### 7.3 FineWeb2 是后续多语言研究，不是 v1 实验的替代标签

*FineWeb2: One Pipeline to Scale Them All — Adapting Pre-Training Data Processing to Every Language*（arXiv:2506.20920）于 2025-06-26 首次提交。本次核对的原论文研究跨语言过滤与去重适配，并扩展到超过 1000 种语言；论文在九种语言上进行设计选择的实验。[^fineweb2-paper][^fineweb2-card]

FineWeb2 卡片说明其数据来自 96 个 Common Crawl 快照，覆盖 2013 年夏至 2024 年 4 月的抓取。这个数据来源区间与论文首次提交日期是不同概念，不用后者代替数据时间范围。[^fineweb2-card]

相关增量是：公共抓取档案仍只是原料，处理策略还要适配语言和评测条件。例如基于英语的词语／字符统计阈值不能仅因同为网页就未经验证地照搬。

**证据状态**：以上是后续论文及数据发布的报告，不是“所有语言均证明最优”，也不倒填为 FineWeb v1 的实验结论。详细机制留到对应主题，不在本节扩写成另一份论文精读。

---

## 八、面试答案、配图核验与下一节

### 8.1 能答出口的面试答案

**问：FineWeb 的原始数据来自哪里？**

> FineWeb 使用 Common Crawl 的公开抓取档案。获取网页只是起点，后面还要提取文本、过滤、去重，并通过训练与评测检查效果。公共档案不能直接等同于高质量训练集。

**问：为什么相同 URL 不一定是相同内容？**

> 页面可以随时间更新；不同 URL 也可以转载同一文本。需要区分抓取记录、地址和内容身份，因此 URL 去重与内容去重不是同一问题。

**问：为什么从 WARC 重新提取，而不直接用 WET？**

> WET 方便直接处理文本，WARC 保留重新解析和选择提取方式的空间，代价是额外解析和计算。格式本身不保证提取质量，需用对照实验判断。

**问：去重为什么会影响模型，不只是省存储？**

> 重复改变内容在训练分布中的相对权重。去重会同时改变总量和分布，所以不能预设越多越好，应固定训练与评测条件验证。

### 8.2 自测

- ☐ 说明抓取档案、正文与训练样本分别处在哪个阶段。
- ☐ 比较自行抓取与公开档案的控制范围和成本。
- ☐ 用跨批次更新和跨 URL 转载解释三种身份。
- ☐ 区分 WARC、WET、WAT，解释纯文本不等于正文。
- ☐ 区分未压缩 HTML 字节、记录数量、token 与快照数量。
- ☐ 手算 A 的占比从 60% 变为约 33.3%。
- ☐ 说明教学代码没有实现真实内容去重。
- ☐ 区分初始 FineWeb 与当前卡片、FineWeb2 的口径。

### 8.3 原图核验

原文 **Web data → Finding the raw data** 的完整 HTML 中没有机制图、实验图或对应图号，只有文字、链接和脚注。本节没有应嵌而未取得的关键原图，因此不从后续实验章节借图来暗示结论，也不杜撰原图。

本节的流程、表格、网页片段和数字例子均是教学说明。后续有原图的单元，按机制／实验需要在正文附近嵌入，图片存于本笔记目录的 `assets/`，使用相对路径及明确来源图注。

### 8.4 本节收束与下一节

三句总结：

1. Common Crawl 是原料来源，不是最终训练集。
2. 抓取记录、URL、内容、token 数是不同口径。
3. 重复影响分布，处理效果需要实验，而不是只看变干净。

第一单元收束后连接到 **Web data → Processing at scale**。第二单元现已收录于第九至十五节；不重讲已完成内容。

后续只在用户说“继续”时启动下一阅读单元；完成讲解并独立审查合格后，按阅读目录保存为相应编号文件。核心小节单独成文，只有原文中连续的铺垫小节可以合并。

---

## 九、Processing at scale：这一单元要解决什么？

> **原文位置**：Web data → Processing at scale，接在 Finding the raw data 后；下一小节为 What is good data?。
> **核验日期**：2026-12-28（Asia/Shanghai）。2024 原文、当前官方实现及教学分析分别标注。

### 9.1 原文的短段落与本节主线

原文提出：需要模块化、可扩展、方便迭代的代码，使工作能够适当并行，并清楚观察数据处理结果。作者为此开发 DataTrove，说明 FineWeb 的数据处理使用该库，过滤与去重扩展到数千 CPU 核心。[^processing-original]

这不是“所有步骤都无限线性加速”的证据，也不是当前接口与当年实验环境完全相同的保证。

本单元的核心问题：**有了大量网页，怎样可靠处理，并反复验证不同的数据方案？**

贯穿例子仍是超时配置教程。小规模时可以读入全部网页，逐个提取、过滤再保存；规模增加后，会遇到内存、执行时间、失败恢复、实验控制与可观察性问题。

```text
Reader → 提取／过滤等处理 → Writer
                ↑
   Executor：分片、并发、日志、完成状态
```

这是自绘文字示意，不是原图。处理逻辑、数据流和执行调度分开，才能定位问题。“跑完一次”和“可靠比较两个方案”不是同一个目标。

### 9.2 证据状态与版本说明

本次重新获取原文源 HTML 返回 HTTP 429（限流），因此当前单元正文使用上一轮 2026-12-23 已核验的完整源 HTML 快照。当前段落可读，来源与原文位置明确，但**没有声称已在本次成功刷新该页面**。

DataTrove 实现于 2026-12-28 重新核对到固定提交：

```text
441859a817523971db38ced2612b08f80b194d76
提交时间：2026-12-14 14:40:20 UTC
pyproject.toml 标记版本：0.11.0
```

这是源码快照与项目标记版本，不声明它是包管理器的最新发布版。后面的实现说明引用该提交，不将它倒写为 2024 年的实验接口。[^dt-readme][^dt-project]

---

## 十、模块化与流式：怎样连接数据处理步骤？

### 10.1 Document 约定模块交换的对象

如果 reader 输出字符串，提取器需要 HTML 与 URL，filter 需要来源、文本和语言，各模块自行定义接口就难组合。

DataTrove 的主要对象是 `Document`，当前实现包括 `text`、`id`、`metadata` 和 `media`：[^dt-data]

| 字段 | 意义 | 教程例子 |
|---|---|---|
| text | 当前文本内容 | HTML 或提取后的教程正文，取决于阶段 |
| id | 记录标识 | 用于辨认这份输入记录 |
| metadata | 其他信息 | URL、批次等，具体取决于 reader／配置 |
| media | 关联媒体信息 | 可为空，不是本次示例的重点 |

**id 不自动等于内容去重指纹。**上一单元区分记录与内容身份，这里通过统一对象把相关信息跨步骤携带。

当前常见模块职责：reader 产生文档；extractor 提取文本；filter 保留或移除；stats 收集统计；writer 保存输出。不是每条管线恰好只用这五步，也不是所有模块都必须一对一输出。[^dt-readme]

比较两个提取器时，可以尽量保持 reader、filter 和评测不变，只替换 extractor；但模块化不会自动固定输入版本与随机性，实验公平仍需要额外控制。

### 10.2 生成器按需传递数据，不保存所有中间列表

逐文档处理可以把一个文档流变成另一个文档流：

```text
读取一个记录 → 处理 → 检查是否保留 → 写出 → 再取一个
```

标准库教学例子：

```python
def clean_and_filter(documents, stats):
    for doc in documents:
        stats["seen"] += 1
        text = doc["text"].strip()
        if not text:
            stats["empty"] += 1
            continue
        stats["kept"] += 1
        yield {**doc, "text": text}

stats = {"seen": 0, "empty": 0, "kept": 0}
stream = clean_and_filter(iter([
    {"id": "a", "text": "  timeout = 30  "},
    {"id": "b", "text": "   "},
    {"id": "c", "text": "retry = 2"},
]), stats)
print("before consumption:", stats.copy())
print("output:", list(stream))
print("after consumption:", stats)
```

- `documents`：上游可迭代对象。
- `stats`：统计本步骤看到、删除及保留的数量。
- `strip()`：只去掉两端空白，不识别 HTML 正文。
- `continue`：跳过空文本。
- `{**doc, "text": text}`：创建新字典，保留其他字段，不修改输入字典。
- `yield`：交给下游一份结果，再等待继续消费。
- `iter`：获取迭代器。
- `list(stream)`：本小例子中触发消费并收集输出，生产大数据不应这样收集全部流。

实际运行：

```text
before consumption: {'seen': 0, 'empty': 0, 'kept': 0}
output: [{'id': 'a', 'text': 'timeout = 30'}, {'id': 'c', 'text': 'retry = 2'}]
after consumption: {'seen': 3, 'empty': 1, 'kept': 2}
```

本例假定输入符合上述字典结构。空数据流输出为空；全空白文本被移除；输出修改不改变原字典，已最小验证。

### 10.3 为什么必须消费管线？

调用带 yield 的函数创建生成器时，正文循环尚未执行。如果只构造链而不消费，实际工作可能没有发生。

DataTrove 当前 executor 顺序连接步骤，并使用 `deque(pipelined_data, maxlen=0)` 消费最终结果，随后保存统计与完成标记。`maxlen=0` 表示不保留消费到的元素，并不是只消费零项。[^dt-base]

这个细节解释了为什么“管线函数调用过”不能当作处理成功的证据。

### 10.4 流式不消除算法所需状态

逐文档过滤较易流式实现，但提取器可能解析完整 HTML，batch filter 会缓存一批，模型分类需要模型与推理内存，全局去重会涉及签名、桶、排序或聚类结构。

因此“用了生成器，所有处理都常数内存”不成立。生成器控制数据产生方式，无法替算法消除状态。DataTrove 的 filter 支持 batch，官方去重示例采用多个阶段。[^dt-filter][^dt-fineweb]

---

## 十一、分片与并发：task、worker、rank、shard 的区别

### 11.1 两种粒度必须区分

官方 README 中：[^dt-readme]

| 术语 | 含义 |
|---|---|
| job | 一次执行某条管线的作业 |
| task | 单独调度、记录完成状态的工作单元 |
| shard | 分配给 task 的输入子集 |
| rank | task 编号 |
| worker | 同时执行一个 task 的计算资源 |

本地 executor 的 workers 控制同时执行多少 task，一个 worker 完成后可以处理其他等待 task；不是把每份数据复制给所有 worker。[^dt-local]

### 11.2 手算分片及为什么不重叠

12 个文件，设 `tasks=4`、`workers=2`。普通文件路径分片为 `paths[rank::tasks]`：[^dt-io]

| rank | 文件位置 |
|---:|---|
| 0 | 00、04、08 |
| 1 | 01、05、09 |
| 2 | 02、06、10 |
| 3 | 03、07、11 |

rank 是切片起始位置，tasks 是步长。四个 task 最多两项同时执行。

对任意非负文件位置：

$$
j=qT+r,\qquad 0\le r<T
$$

- $j$：文件在固定列表中的位置。
- $T$：task 总数，正整数。
- $q$：商，非负整数。
- $r$：余数，也是 task rank。
- $\le$ 和 $<$：余数允许 0，但不能达到 $T$。

一个位置只有一个余数，因此属于一个分片。**所有 task 必须使用同一份顺序一致的输入清单**，否则跨 task 或重启时无法据此保证内容分配一致。

标准库教学函数：

```python
def shard(paths, rank, tasks):
    if type(tasks) is not int or tasks <= 0:
        raise ValueError("tasks must be positive")
    if type(rank) is not int or not 0 <= rank < tasks:
        raise ValueError("invalid rank")
    return paths[rank::tasks]

paths = [f"part-{i:02d}.jsonl" for i in range(12)]
print([shard(paths, r, 4) for r in range(4)])
```

`type(...) is int` 排除布尔值与非整数。`02d` 将文件编号格式化为两位十进制；列表推导为四个 rank 分别求分片。

已验证空输入、1/12/37 个文件、1/2/4/50 个 task 时分片并集覆盖原列表且互不重叠；非法 rank 和非正 task 被拒绝。此例演示官方切片逻辑，不启动真实 executor。

### 11.3 一个大文件不会自动变成很多子任务

官方说明：普通文件分片中，每个文件由一个 task 处理，不自动将单文件切为多个片段。因此 1 个巨大 JSONL 文件设 100 tasks，不会自动获得 100 份均匀工作，许多 task 没有输入。[^dt-readme]

可以准备可独立读取的文件分片，或使用明确支持内部拆分的读取机制；不声称所有类型 reader 都只支持普通文件分片。

文件数量均衡也不代表计算均衡。三个大压缩文件与三个小文件耗时可以差很多，最后的大分片会成为拖尾。

---

## 十二、速度与可靠性：为什么并行不等于越多越好？

### 12.1 教学时间模型

假设 12 个文件，每个纯处理 4 秒，2 worker，每 task 开销 1 秒，文件耗时相同，没有 I/O 竞争、依赖或资源争用。

串行纯处理基线：

$$
t_{\mathrm{serial}}=12\times4=48\text{ 秒}
$$

4 个 task，每个 3 文件：

$$
t_{\mathrm{task}}=3\times4+1=13\text{ 秒}
$$

两个 worker 分两轮：

$$
t_{\mathrm{job}}=2\times13=26\text{ 秒}
$$

$t$ 表示时间；下标 serial/task/job 分别指串行纯处理、单 task、作业。比较的是教学纯处理基线，未把启动等开销算入串行；不是框架的实际性能测试。

task 小有利于减小失败重跑范围，但增加调度和日志开销；task 大减少开销，但失败后重新处理更多输入。workers 增多还可能争用磁盘、网络、内存或底层多线程。应测代表性负载，不根据 CPU 数自动认定最优并发。

### 12.2 本地与集群 executor 的区别

本地 executor 组织本机的 task 运行；Slurm executor 把任务提交给相应集群调度系统。官方 FineWeb 示例使用 Slurm，配置 time、partition、日志和任务资源。[^dt-local][^dt-slurm][^dt-fineweb]

例如本机两进程验证管线接口，与在集群上调度几千 task，是不同执行环境。可以复用处理模块，但数据路径、环境依赖和资源配置必须分别检查。

### 12.3 默认恢复是 task 级，不是自动逐行恢复

当前 executor 消费完管线、保存 task 统计后写完成标记；默认 `skip_completed=True`，重启同一作业可以跳过完成 task。[^dt-base]

教学情形：

```text
task 0 完成，task 1 处理中失败，task 2 完成，task 3 未运行
重启 → 跳过 0、2，重新运行 1、3
```

它不自动保证 task 1 从失败行继续。官方 README 说明失败 task 的重跑成本也是切分粒度的取舍。[^dt-readme]

改了过滤规则却继续使用旧 logging_dir，旧完成标记可能让新规则不在全部输入上执行。不同管线／实验应隔离日志与输出，固定输入和任务划分。

完成标记不是数据库事务；失败 writer 的部分文件如何清理、覆盖或重试取决于 writer 和存储。不要把 task 级恢复说成端到端 exactly-once（每记录恰好一次）保证。

---

## 十三、统计与多阶段：系统能否解释处理结果？

### 13.1 统计帮助定位，不直接证明质量

假设剩下 40% 数据，需区分 reader 解析问题、哪条规则过滤、哪个来源批次异常。官方 FineWeb 示例给多个 filter 配置 `exclusion_writer`，保留不同步骤移除的数据。[^dt-fineweb]

对于每输入只被保留或删除、无拆分复制且全部正确统计的 filter，可以检查：

$$
N_{\mathrm{seen}}=N_{\mathrm{kept}}+N_{\mathrm{removed}}
$$

$N$ 为记录数，seen/kept/removed 分别是本步骤实际看到、保留和移除的数量。本节三条生成器输入满足 $3=2+1$。

reader 先前解析失败的输入不自动属于该 filter 删除量。抽查被移除教程可发现规则是否误伤代码或公式；但统计自洽不代表训练效果提高，质量评价留给下一单元。

### 13.2 全局去重不能仅靠孤立文档循环

本节只讲系统结构，不提前讲 MinHash 数学。官方示例分阶段：[^dt-fineweb]

```text
文档签名 → 桶整理与比较 → 聚类及删除标识 → 重读文本并过滤
```

为什么：文档流处理某篇教程时，还需要与其他分片的文档建立关系；不能仅凭当前一篇文本得出跨文档去重结论。中间数据把跨文档计算组织起来，阶段依赖保证下游等上游完成。

官方示例用 `depends` 表达阶段顺序；聚类阶段配置为一个 task。因此不把“数千 CPU 核心”理解为每阶段都按同样方式并行，也不宣称聚类没有内存或运行成本。

---

## 十四、当前接口示例、验证状态与复现边界

### 14.1 DataTrove 最小接口示例（未集成运行）

下列代码对照固定源码中的 JsonlReader、LambdaFilter、JsonlWriter 和 LocalPipelineExecutor 检查，并通过 Python 语法解析；**未安装／运行该 DataTrove 环境，不声称验证了多进程或远端存储**。[^dt-jsonl-reader][^dt-lambda][^dt-jsonl-writer][^dt-local]

```python
from datatrove.executor import LocalPipelineExecutor
from datatrove.pipeline.readers import JsonlReader
from datatrove.pipeline.filters import LambdaFilter
from datatrove.pipeline.writers import JsonlWriter

def nonempty(doc):
    return bool(doc.text.strip())

if __name__ == "__main__":
    executor = LocalPipelineExecutor(
        pipeline=[
            JsonlReader("prepared_input/", glob_pattern="*.jsonl"),
            LambdaFilter(nonempty),
            JsonlWriter(
                "runs/nonempty-v1/output/",
                output_filename="${rank}.jsonl",
                compression=None,
            ),
        ],
        tasks=4,
        workers=2,
        logging_dir="runs/nonempty-v1/logs/",
    )
    executor.run()
```

- prepared_input：事先准备的多个 JSONL 文件，包含字符串 text 等字段；代码不创建输入。
- JsonlReader：每行一份记录；`glob_pattern` 限定普通 JSONL 文件。
- nonempty：空白判定，不是 FineWeb 质量过滤配方。
- LambdaFilter：True 保留，False 移除；布尔意义来自 BaseFilter 实现。
- `${rank}`：task 名称占位符，避免 task 写入同名文件。
- compression=None：本例不压缩输出。
- `__main__`：避免多进程启动时重复执行顶层启动逻辑。
- logging_dir：本实验独立目录，不能改规则后直接沿用旧完成标记。

如果实际运行，需要匹配环境安装 DataTrove 与相应 I/O 依赖，准备输入并保证路径权限。本次不下载网页语料、不启动作业、不产生示例 runs 输出。

### 14.2 核验结果与原图

本次实际运行了标准库生成器和分片例子，检查消费前后计数、空输入、全空白输入、输入对象不变、互不重叠分片和非法参数。另用内存教学模型推演 task 失败后不标完成、成功后跳过；该教学模型不等于 DataTrove writer 的事务实现。

当前原文 Processing at scale 只有两个正文段落、链接和引用标记，**无机制图、实验图或图号**。没有缺失应嵌原图，不从后续去重图借来暗示本节结论。

后续资料核验范围是官方 README、固定源码、原 FineWeb 示例及项目元信息。没有添加未核实的最新工具比较，也不声称覆盖全部数据框架。

---

## 十五、本单元面试答案与下一节

**问：为什么预训练数据需要专门处理框架？**

> 不只是为了快，还需要模块化组合读取、提取、过滤和写入，控制中间内存，通过任务分片与并发处理，记录失败和完成状态，并统计每一步的数据变化。这些能力支持可复现的数据实验。

**问：tasks 与 workers 有什么区别？**

> tasks 控制工作切分粒度，workers 控制并发资源。一个 worker 可以依次执行多个 task。增加 task 不等于增加并发，按文件分片也不保证计算负载均匀。

**问：生成器有什么限制？**

> 下游按需消费上游结果，避免全部中间数据变成列表。但 batch、模型和全局去重仍要保存状态；只构造生成器不消费，不代表完成处理。

**问：失败恢复怎么保证？**

> 默认完成标记帮助跳过成功 task，失败 task 通常重跑，不能自动当成逐行恢复。输入与配置要和日志输出对应；改规则不能复用旧标记，部分输出和幂等性也需单独设计。

**问：如何判断数据处理真的改善质量？**

> 先用统计和抽样确认执行与规则合理，再固定模型、预算和评测条件比较处理方案。删除比例或任务跑完不能代替模型质量证据。

自测：

- ☐ 解释统一 Document 对象与模块化如何支持实验，但不自动控制变量。
- ☐ 说明生成器创建与消费的区别、deque(maxlen=0) 的作用。
- ☐ 手算 12 文件、4 task、2 worker 的分片与并发。
- ☐ 区分文件数量平衡和工作负载平衡。
- ☐ 解释一个大文件为什么不自动产生很多普通文件 task。
- ☐ 手算教学时间 48 秒与 26 秒，列出假设。
- ☐ 解释 task 级恢复与逐行 checkpoint、端到端恰好一次的区别。
- ☐ 说明过滤统计、解析失败和质量证据的区别。
- ☐ 解释全局去重的多阶段依赖，不提前推导算法。
- ☐ 区分已运行标准库实验与未运行 DataTrove 集成示例。

四句总结：模块化解决组合；流式解决传递；task/worker 分别解决粒度与并发；恢复与统计支持可靠执行但不证明质量。

**本阅读单元已结束。下一单元：Web data → What is good data?（什么是好数据）。**用户说“继续”后再启动；通过独立审查后单独保存为下一篇编号笔记，不追加到本文件。

---

## 参考资料

[^original]: HuggingFaceFW，[FineWeb 原文](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1)，以及[源 HTML](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/src/index.html)。本单元位置：引言、Web data → Finding the raw data；发布元信息为 2024-05-28，核验于 2026-12-23。用于来源路线、批次示例、章节结构与初始规模口径。
[^cc-overview]: Common Crawl，[官方概览](https://commoncrawl.org/overview)。用于说明其提供公开网页抓取档案；不将抓取批次理解为全互联网完整镜像。
[^cc-formats]: Common Crawl，[Web Archiving File Formats Explained](https://commoncrawl.org/blog/web-archiving-file-formats-explained)。位置：WARC、WAT、WET 对应段落。用于三种格式职责；本次核验于 2026-12-23。
[^extraction]: FineWeb 原文，The FineWeb recipe → Starting point: text extraction。用于核对从 WARC 重新提取文本；本节不提前讲解提取对照实验。
[^fineweb-card]: HuggingFaceFW，[FineWeb 官方数据集卡](https://huggingface.co/datasets/HuggingFaceFW/fineweb/blob/main/README.md)，What is it?。2026-12-23 核对时为超过 18.5T token，原始为 15T；属于当前卡片口径。
[^fineweb2-paper]: Penedo 等，[FineWeb2 原论文](https://arxiv.org/abs/2506.20920)，首次提交 2025-06-26。用于后续跨语言处理研究的范围与证据边界。
[^fineweb2-card]: HuggingFaceFW，[FineWeb2 官方数据集卡](https://huggingface.co/datasets/HuggingFaceFW/fineweb-2/blob/main/README.md)，What is it? 与 Dataset Summary。用于核对多语言数据发布，不将其结果混为 FineWeb v1 结论。

[^processing-original]: FineWeb 原文，Web data → Processing at scale。当前正文使用 2026-12-23 核验的源 HTML 快照；2026-12-28 直接刷新受 HTTP429 限流。两段正文支持模块化、迭代、并行、观察数据及 DataTrove 使用情况；没有本节原图。
[^dt-readme]: DataTrove，[README.md](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/README.md)。2026-12-28 核对固定提交 `441859a817523971db38ced2612b08f80b194d76`；用于任务、worker、文件分片、管线类型与日志目录／恢复约定。
[^dt-project]: DataTrove，[pyproject.toml](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/pyproject.toml)。2026-12-28 核对固定提交 `441859a817523971db38ced2612b08f80b194d76`；用于源码标记版本与依赖范围，不证明最新包发布状态。
[^dt-data]: DataTrove，[src/datatrove/data.py](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/data.py)。2026-12-28 核对固定提交 `441859a817523971db38ced2612b08f80b194d76`；用于Document 对象与字段。
[^dt-base]: DataTrove，[src/datatrove/executor/base.py](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/executor/base.py)。2026-12-28 核对固定提交 `441859a817523971db38ced2612b08f80b194d76`；用于管线消费、统计与 task 完成标记。
[^dt-local]: DataTrove，[src/datatrove/executor/local.py](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/executor/local.py)。2026-12-28 核对固定提交 `441859a817523971db38ced2612b08f80b194d76`；用于本地 task 与 worker 调度。
[^dt-io]: DataTrove，[src/datatrove/io.py](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/io.py)。2026-12-28 核对固定提交 `441859a817523971db38ced2612b08f80b194d76`；用于固定文件清单的 rank 步长分片。
[^dt-filter]: DataTrove，[src/datatrove/pipeline/filters/base_filter.py](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/filters/base_filter.py)。2026-12-28 核对固定提交 `441859a817523971db38ced2612b08f80b194d76`；用于保留／移除与 batch 处理。
[^dt-fineweb]: DataTrove，[examples/fineweb.py](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/examples/fineweb.py)。2026-12-28 核对固定提交 `441859a817523971db38ced2612b08f80b194d76`；用于FineWeb 管线、排除 writer、去重多阶段及依赖。
[^dt-slurm]: DataTrove，[src/datatrove/executor/slurm.py](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/executor/slurm.py)。2026-12-28 核对固定提交 `441859a817523971db38ced2612b08f80b194d76`；用于集群执行环境与调度参数。
[^dt-jsonl-reader]: DataTrove，[src/datatrove/pipeline/readers/jsonl.py](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/readers/jsonl.py)。2026-12-28 核对固定提交 `441859a817523971db38ced2612b08f80b194d76`；用于JSONL 读取接口。
[^dt-lambda]: DataTrove，[src/datatrove/pipeline/filters/lambda_filter.py](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/filters/lambda_filter.py)。2026-12-28 核对固定提交 `441859a817523971db38ced2612b08f80b194d76`；用于自定义布尔 filter。
[^dt-jsonl-writer]: DataTrove，[src/datatrove/pipeline/writers/jsonl.py](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/writers/jsonl.py)。2026-12-28 核对固定提交 `441859a817523971db38ced2612b08f80b194d76`；用于JSONL 输出与压缩参数。
