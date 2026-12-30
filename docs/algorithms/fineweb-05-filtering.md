---
title: FineWeb 05：基础过滤
description: 本节属于预训练数据工程的初步筛选。正文提取后仍可能存在非目标语言、排除来源、大量重复和异常格式。因此问：用哪些可解释规则筛掉部分不适合目标训练设置的文本，怎样避免把规则当作质量真理？
date: 2026-12-28
category: 算法
tags:
  - 精读
  - FineWeb
  - 预训练数据
  - 基础过滤
  - fastText
  - MassiveText
readingTime: 约 23 分钟
---

# FineWeb 05：基础过滤

> **原文位置**：The FineWeb recipe → Base filtering。
> **本篇范围**：来源、语言、MassiveText质量与文档内重复过滤。跨文档MinHash与额外质量过滤分别留到后续章节。
> **核验日期**：2026-12-28（Asia/Shanghai）成功读取FineWeb原文、Gopher附录、RefinedWeb及固定DataTrove源码。原文与当前实现、教学推导分别标注。
> **上一篇**：[04 · 正文提取](/algorithms/fineweb-04-extraction)。
> **目录**：[FineWeb精读目录](/algorithms/fineweb-index) · [大模型学习笔记总览](/algorithms/llm-notes-overview)。

## 阅读导航

- [本节全景](#一这一节大概是干什么的)
- [代理与处理范围](#二过滤规则不是逐篇证明训练价值)
- [来源规则与误删](#三url过滤判断来源不是语义审查)
- [fastText、阈值与复现差异](#四语言过滤分数与边界)
- [默认阈值和精确含义](#五质量规则文本统计特征及其偏好)
- [重复计数与默认表](#六文档内部重复行段落与字符)
- [源码算法、例子和局限](#七n-gram重复短窗口和长窗口并不相同)
- [规则重叠与原因](#八顺序排除记录与可观察性)
- [教学代码与测试](#九可运行计数与实际核验边界)
- [规模口径和章节边界](#十36t在管线哪个阶段)
- [取舍与证据](#十一比较后续研究与原图状态)
- [面试与收束](#十二面试答案与下一篇)
- [一手来源](#参考资料)

---

## 一、这一节大概是干什么的？

### 1.1 类别、场景与核心问题

本节属于**预训练数据工程的初步筛选**。正文提取后仍可能存在非目标语言、排除来源、大量重复和异常格式。因此问：**用哪些可解释规则筛掉部分不适合目标训练设置的文本，怎样避免把规则当作质量真理？**

贯穿例子是超时教程：正文中仍可能夹带长日志、代码、数字表格、重复模板或混合语言；这些内容不都等价于噪声，规则可能保留也可能误删。

### 1.2 原文方法全景与边界

FineWeb沿用RefinedWeb的部分设置，列出三类：[^original]

1. URL blocklist排除成人内容来源。
2. fastText语言分类，保留英语分数≥0.65的文本。
3. MassiveText默认质量和重复过滤。

```text
来源过滤／目标语言约束／质量与内部重复规则
                   ↓
          后续跨文档去重和其他处理
```

这是职责示意，不强制所有步骤在正文提取后；官方完整示例把URL过滤放在提取前以避免部分无用计算。[^fineweb-example]

本节的贡献是建立有依据的基础筛选及实现理解，不发布通用质量分类器。原文当前小节不含每条规则独立的分数改善，不能编造。

---

## 二、过滤规则不是逐篇证明训练价值

| 类别 | 主要目的 | 不能直接推导 |
|---|---|---|
| 来源 | 排除部分地址或来源 | 通过URL不代表安全、高质量 |
| 语言 | 限定英语目标语料 | 英语不代表其他语言更差 |
| 质量启发式 | 移除部分异常／不符目标风格的文本 | 通过不保证事实正确 |
| 内部重复 | 排除单文档过度重复 | 不代表跨网页转载已解决 |

原文采用eval-driven数据构建观点；这些是可解释代理条件，不会在每篇文本上直接测出其训练边际价值。效用证据见02、03。

例如50词的自然语言与49词技术指令可能都很有用，但阈值会不同处理。规则定义一个操作集合，并非证明边界两侧存在天然语义分界。

---

## 三、URL过滤：判断来源，不是语义审查

### 3.1 核心流程

原文用地址blocklist；步骤是读取URL、解析主机／地址、比对列表、命中则移除。[^original]

例如排除某域名，可以在正文分析前判断来源。粒度较粗、无需先对全文做复杂分类，但整站排除可能误删有用内容。

### 3.2 子字符串不是域名匹配

假设排除blocked.example：

```text
https://blocked.example/page
https://sub.blocked.example/page
https://good.example/?next=blocked.example
```

第三个主机是good.example，不应仅因查询参数中出现目标字符串就判为该域名。还要处理大小写、子域名、尾点及列表约定。

固定DataTrove URLFilter区分注册域名、完整子域名、完整URL、部分词和子串规则；这些是当前封装能力，不全部倒写为原文那条blocklist。[^url-code]

### 3.3 风险与工程核查

- 整站排除不区分站内不同页面。
- 名单外可能还有排除内容。
- 域名／跳转／内容会变化，列表也需要版本。
- 缺URL元信息不能悄悄当已检查。
- 真实注册域名判定需正确解析，不用普通字符串包含替代。

本节不运行完整blocklist，也不声称完成内容安全审核或事实核查。

---

## 四、语言过滤：分数与边界

### 4.1 对整份文本做分类

fastText用于高效文本分类；这里使用其语言识别模型，不是逐词查词典，也不是大模型逐篇对话判断。[^fasttext-paper][^lid-code]

教学例子：自然语言超时教程可能有充分英语信号；`timeout=30; retries=2; socket_error=110`是有效技术文本，但可能缺少自然语言特征。短文、代码、混合语言与专名需注意误判。

原文阈值：

$$
s_{\mathrm{en}}\ge0.65
$$

$s_{\mathrm{en}}$是英语分类分数，不是65%的词是英语，也不能直接解释为校准后的真实概率。更严格／宽松阈值改变保留与误删的取舍，不保证单方向提高模型能力。

### 4.2 原文≥与固定实现>分别记录

固定代码使用严格大于：[^language-code]

$$
s_{\mathrm{en}}>0.65
$$

| 分数 | 原文条件≥ | 固定实现> |
|---:|---|---|
| 0.649 | 不保留 | 不保留 |
| 0.650 | 保留 | 不保留 |
| 0.651 | 保留 | 保留 |

≥包含等于，>不包含。差异仅在该边界，但应如实记录；不据此证明历史实验有误，也不替换原文口径。

本次隔离执行官方filter方法，以假模型输出检查边界。没有下载真实fastText模型，没有验证实际语言准确率。

### 4.3 最高标签与目标语言分数不同

指定languages=["en"]时，固定LID实现返回目标语言的分数集合，filter检查目标分数；不宜简化为“最高标签必须是英语”。全局最高标签仍可记录在metadata，与是否通过目标过滤是不同判断。[^lid-code][^language-code]

当前封装还支持label_only等模式，不代表原文英语筛选全部采用这些选项。

---

## 五、质量规则：文本统计特征及其偏好

### 5.1 原文规则出处与默认条件

原文说使用MassiveText质量与重复默认阈值，Gopher附录A.1.1说明对应规则；固定DataTrove实现用于解释代码细节，不作为当年全部依赖的证明。[^original][^gopher][^quality-code]

| 统计 | 默认条件 | 主要单位／注意 |
|---|---|---|
| 文档长度 | 50～100000 | word，不是GPT-2 token；固定代码排除纯标点词后计长度 |
| 平均词长 | 3～10 | 参与统计词的字符长度 |
| #数量／词数 | >0.1删除 | 字符出现数，不是含#词比例 |
| 省略号数量／词数 | >0.1删除 | 当前代码数`...`与`…`出现次数 |
| 项目符号起始行比例 | >0.9删除 | 固定代码识别去前空白后的•或- |
| 省略号结尾行比例 | >0.3删除 | 固定代码检查行末...或… |
| 含字母词比例 | <0.8删除 | 至少一个isalpha字符，不等于英语识别 |
| 指定功能词 | <2种删除 | 不同词交集，非总出现次数 |

比较符号严格；等于比例上限不会因该“>”条件删除。多个规则顺序执行，其他条件仍可导致删除。

### 5.2 长度与平均词长不是语义质量

长度太短可能缺上下文，极长可能异常拼接，但短代码和长专业文档也可能有用。

$$
\bar\ell=\frac{1}{M}\sum_{i=1}^{M}\ell_i
$$

$M$是参与统计的词数且应非零，$i$是词编号，$\ell_i$是字符长度，$\bar\ell$是平均值。the/request/timeout长度3/7/7，平均17/3≈5.67。

固定实现按其split_into_words与非纯符号词计算，不等于任意空白split；长函数名、URL、专业名称可能误触阈值。本篇质量示例用手定词序列，不假装已运行完整切词链。

### 5.3 读条件，不按参数名猜

源码参数名max_non_alpha_words_ratio=0.8，但实际检查**含字母的词比例是否小于0.8**。[^quality-code]

10词中8个含字母，8/10=0.8不因本条件删除；7/10=0.7则删除。不能说“非字母词超过80%才删除”。其他语言字母可能满足isalpha，所以这不是英语概率。

默认短文检查通常先拒绝空文本；如果自行关闭前置保护，还需要自行确保后续词数／行数分母有效，不能保证任意自定义阈值都安全。

### 5.4 两种功能词，不是重复两次

词表：the、be、to、of、and、that、have、with。

- the重复十次：只有1种。
- the与and：2种。

代码用词集合与stop_words集合的交集大小。这个filter方法中没有额外lowercase，The／And不能仅凭直觉当作已匹配；完整切词／规范化链需检查。[^quality-code]

这个检查是英语散文特征代理，代码、标题、表格可能有价值却不满足。

---

## 六、文档内部重复：行、段落与字符

### 6.1 范围与删除动作

整行、段落、短语重复有不同形态，单一粒度可能漏掉。默认filter根据比例判断整份文档保留／删除，不等于自动移除多余行并修好文本。[^repetition-code]

网页之间转载是否重复属于后续跨文档去重，不混为本节规则。

### 6.2 额外副本计数与两个分母

固定helper首次出现不计重复。教学行序列：aa、bb、aa、cc、aa。

5行中aa有2份额外副本：

$$
r_{\mathrm{line}}=\frac25=0.4
$$

2重复行各2字符，全文加4个换行共14字符：

$$
r_{\mathrm{char}}=\frac4{14}\approx0.286
$$

$r$是相应统计，line按行数，char按全文字符数；二者不是同一单位。分别超过0.3与0.2。

固定源码的行相等按字符串，不自动视大小写或空白变化为相同；段落／行split具体实现也要固定。

### 6.3 默认重复阈值（补充表）

| 统计 | 阈值 |
|---|---:|
| 重复行数量比例 | 0.30 |
| 重复段落数量比例 | 0.30 |
| 重复行字符比例 | 0.20 |
| 重复段落字符比例 | 0.20 |
| 最常见2-gram字符统计 | 0.20 |
| 最常见3-gram字符统计 | 0.18 |
| 最常见4-gram字符统计 | 0.16 |
| 重复5-gram字符统计 | 0.15 |
| 重复6-gram字符统计 | 0.14 |
| 重复7-gram字符统计 | 0.13 |
| 重复8-gram字符统计 | 0.12 |
| 重复9-gram字符统计 | 0.11 |
| 重复10-gram字符统计 | 0.10 |

出处为Gopher附录Table A1，固定代码默认值对应。此表是转述的补充阈值表，不是FineWeb本小节原图；没有伪造图号。[^gopher][^repetition-code]

阈值是经验筛选设置，不是学习出来的最优概率或所有语言通用标准。

---

## 七、n-gram重复：短窗口和长窗口并不相同

### 7.1 先明确词单位

the/request/timeout/is/thirty的2-gram是the request、request timeout、timeout is、is thirty。这里n表示连续词的窗口长度，不是GPT-2 token的窗口。

2～4检查最常见窗口；5～10累计重复窗口的相关字符并避免重叠重复计数。不能用一个Counter累加所有窗口就声称复现全部规则。[^gopher][^repetition-code]

### 7.2 短窗口启发式可能超过1

固定短helper将词用空格拼接。aa aa aa aa产生3个aa aa窗口，每个5字符，累计15；原文串11字符：

$$
r_{\mathrm{top2}}=\frac{5\times3}{11}\approx1.364
$$

$r_{\mathrm{top2}}$是本实现启发式，不是概率；重叠窗口和拼接空格会参与分子，不能一律解释为0～1实际无重叠覆盖率。

该小例子只是helper行为，不适用于声称一篇四词文本能通过全部基础过滤。

### 7.3 长窗口扫描的具体做法与歧义

固定helper流程：

1. 首次出现窗口：记录键，索引前进1词。
2. 重复窗口：累计窗口字符，索引前进n词。
3. 使用全部文本长度作相应filter比例分母。

避免在已累计的一段重复区域里又逐词计重叠窗口。这是实现选择，不证明全局最大重复覆盖。

实现用无分隔符连接词构造长窗口键。因此`["ab","c"]`与`["a","bc"]`可以得到同键；这是两词说明例，真正长filter使用5～10词，同类歧义也需要意识到。不能当严格无歧义词元组身份。

本次实际执行官方helper，用重复alpha/beta/gamma/delta/epsilon序列验证，第二段按该实现累计26字符，全文含空格61字符。词间空格不在这个helper的累计字符中，分母仍是全文长度，复现时不能混用。

---

## 八、顺序、排除记录与可观察性

默认filter常返回True或(False,原因)，整篇被上游删除后不再进入后续filter。单filter也可能首次触发就返回。

一篇短文同时全数字、缺功能词，如果先短文被删，记录“short”不意味着没有其他问题。删除原因是执行路径，不是互不重叠的语义分类。

工程上保存排除样本、抽查误删，区分各步输入量；若要研究重叠，可另算多条件命中，不能直接用首原因频率当因果效果。

官方FineWeb示例多个exclusion_writer分别保存被移除记录，有利于核查；需要对应版本、输入和管线顺序，不能仅报删除总量。[^fineweb-example][^base-code]

---

## 九、可运行计数与实际核验边界

### 9.1 教学重复行统计

纯标准库，模拟额外副本计数，不是完整MassiveText过滤器。

```python
def duplicate_line_stats(text):
    if not text:
        raise ValueError("text must not be empty")
    lines = text.split("\n")
    seen = set()
    duplicate_count = 0
    duplicate_chars = 0
    for line in lines:
        if line in seen:
            duplicate_count += 1
            duplicate_chars += len(line)
        else:
            seen.add(line)
    return {
        "duplicate_line_ratio": duplicate_count / len(lines),
        "duplicate_char_ratio": duplicate_chars / len(text),
    }

print(duplicate_line_stats("aa\nbb\naa\ncc\naa"))
```

实际输出：

```text
{'duplicate_line_ratio': 0.4, 'duplicate_char_ratio': 0.2857142857142857}
```

seen保存出现过的行；第一份不重复；len(text)含换行。函数假定输入为字符串，空串拒绝。本例使用单个换行split，固定官方filter用正则合并连续换行；该例没有连续空行，所以一致，不宣称任意输入等价。

### 9.2 原文语言边界的教学代码

```python
def keep_english_original(scores):
    return scores.get("en", 0.0) >= 0.65

for score in (0.649, 0.650, 0.651):
    print(score, keep_english_original({"en": score}))
```

输出False、True、True；这只实现原文阈值，scores是假的有限分类分数，没有运行fastText，不等价于全部当前封装逻辑。

### 9.3 实际核验范围

- 上述两段教学代码及数值实际运行，检查单行、重复行、大小写差异及空输入。
- AST提取并运行官方重复helper，无完整库导入，检查额外副本、空列表、短窗口累计和长窗口扫描。
- AST提取实际LanguageFilter.filter，以假LID输出测试0.649/0.65/0.651，验证严格>边界和metadata。
- AST提取实际GopherQualityFilter.filter，用空白切词和均值替身测试49/50词、两种功能词与大小写。**只是隔离逻辑核验，非真实切词链／完整库集成。**
- URL域名反例用标准库教学函数检查，不等同PSL注册域名解析或真实blocklist。

没有下载语言模型、运行完整URLFilter或全量处理，也没有训练模型。本节代码证明计数与边界，不能证明过滤提高多少分。

---

## 十、36T在管线哪个阶段？

原文说96个文本提取批次经过本组基础过滤得到约**36T token**，GPT-2 tokenizer计数。[^original]

```text
正文提取 → 基础过滤（约36T）→ 后续去重／其他处理 → 最终FineWeb
```

不是HTML字节量、不是模型训练曝光、不是已去重最终规模；不能与初始最终15T或当前数据集卡口径混同。

当前examples/fineweb.py把C4和FineWeb额外质量规则也接入同一示例管线，其范围比原文Base filtering更广。不能说当前完整示例恰好复现36T，更不能在本节把额外质量筛选全部提前讲完。[^fineweb-example]

---

## 十一、比较、后续研究与原图状态

### 11.1 可解释启发式的取舍

| 维度 | 优点 | 风险／限制 |
|---|---|---|
| 来源规则 | 不先分析全文，可解释 | 整站粒度、名单覆盖有限 |
| 语言分类 | 限定目标文本，效率较高 | 短文／代码／混合语言误判 |
| 统计质量 | 成本与条件易检查 | 偏好特定长度和英语散文 |
| 重复启发式 | 多粒度发现重复 | 切词／计数依赖、合法模板误删 |

复杂模型筛选也有成本和评价偏差，不因“模型评分”自动更可靠；详细对比留到对应章节。本节重点是把代理、单位、边界和误删说清楚。

### 11.2 后续语言适配与证据状态

2026-12-28成功读取FineWeb当前原文、Gopher附录、RefinedWeb、fastText论文摘要及固定源码。

fastText官方语言说明直接读取403，未声称读到；实现说明使用成功获取的源码。FineWeb2本次重新获取超时，补充范围使用同日此前核验的一手论文快照，不称本次成功刷新。[^fineweb2]

相关后续研究讨论跨语言处理适配，提醒英语功能词、切词和字符阈值不可未验证照搬其他语言。它不证明对所有语言都有一套最优阈值；本篇不扩写另一论文全篇。

### 11.3 原图核验

Base filtering原文只有正文、列表和链接，没有机制图、实验图或对应图号。没有应嵌却未取得的原图；第6.3表是Gopher附录Table A1的补充转述，来源明确，不冒充FineWeb原图。

当前小节也未给每条规则的独立效果曲线，不借后面章节图填补结论。

---

## 十二、面试答案与下一篇

**问：FineWeb基础过滤做什么？**

> 排除部分来源，限定目标英语语料，用MassiveText质量和文档内重复规则移除异常文本。它是后续去重与质量处理的前置，不是完整训练价值判定。

**问：0.65意味着什么？**

> 语言分类分数阈值，不是65%词为英语或校准概率。区分原文≥与固定代码>，注意短文和代码误判；当前目标语言分数也不等于只看最高标签。

**问：重复filter和MinHash有什么区别？**

> 这里检查单篇内部行、段落、短语并常删除整篇；后续MinHash建立跨文档近似重复关系，范围、统计单位与算法不同。

**问：默认质量规则会误删什么？**

> 规则用长度、符号、功能词和格式作为代理，偏向英语散文。代码、数字表、列表和专业词可能有价值却不满足阈值，应抽查和实验验证。

**问：短n-gramfraction为什么可能大于1？**

> 固定实现累计重叠窗口字符串长度后除以全文长度，不是概率或非重叠字符覆盖。必须检查具体计数与分母。

自测：

- ☐ 区分来源、语言、统计质量与训练效用。
- ☐ 区分URL主机与查询参数子字符串。
- ☐ 拆解原文0.65边界与当前代码差别。
- ☐ 区分word、token、字符和行。
- ☐ 解释平均词长、符号比率、字母词比例和两种功能词。
- ☐ 说明默认参数名可能与比较条件不直观对应。
- ☐ 手算额外重复副本2/5与字符4/14。
- ☐ 区分短窗口累计和长窗口跳步，注意键歧义。
- ☐ 说明第一删除原因不是唯一缺陷。
- ☐ 说明36T不是最终语料或训练曝光。
- ☐ 区分实际隔离测试与未运行的语言模型／全量作业。

四句总结：代理不同目的不同；统计单位不混；内部重复与跨文档分开；阈值、顺序和误删都需记录。

**下一篇：06 · 数据去重（Deduplicating the data）。**本单元结束，待用户说“继续”再启动；不提前创建下一篇空文件。

---

## 参考资料

[^original]: HuggingFaceFW，[FineWeb原文](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1)及[源HTML](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/src/index.html)，The FineWeb recipe → Base filtering。2026-12-28实时取得；用于三类基础规则、英语≥0.65及36T口径。
[^gopher]: Rae等，[Scaling Language Models: Methods, Analysis & Insights from Training Gopher](https://arxiv.org/html/2112.11446)，附录A.1.1 Quality Filtering／Repetition Removal和Table A1。用于MassiveText规则及阈值；不将全部原论文训练复现为本篇测试。
[^fasttext-paper]: Joulin等，[Bag of Tricks for Efficient Text Classification](https://arxiv.org/abs/1607.01759)。本次读取论文摘要和书目信息，用于文本分类背景，不冒充完整语言模型权重核验。
[^url-code]: DataTrove，[固定URLFilter](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/filters/url_filter.py)。本篇不运行集成blocklist，当前能力与原文范围分开。
[^language-code]: DataTrove，[固定LanguageFilter](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/filters/language_filter.py)。用于严格>阈值、目标分数和metadata；隔离假输出测试不等于真实语言推理。
[^lid-code]: DataTrove，[固定utils/lid.py](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/utils/lid.py)。用于FT176LID与目标语言字典返回；不下载权重。
[^quality-code]: DataTrove，[固定GopherQualityFilter](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/filters/gopher_quality_filter.py)。用于默认条件、字母词比例及不同功能词计数；stub切词不是完整集成。
[^repetition-code]: DataTrove，[固定GopherRepetitionFilter](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/filters/gopher_repetition_filter.py)。用于额外副本、短窗口和长窗口算法，明确实现与语义覆盖的差别。
[^fineweb-example]: DataTrove，[固定examples/fineweb.py](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/examples/fineweb.py)。用于URL前置、排除writer及更完整管线；不把C4／额外规则混入原文当前小节。
[^base-code]: DataTrove，[固定BaseFilter](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/filters/base_filter.py)。用于True保留／False删除、顺序与排除记录。
[^fineweb2]: Penedo等，[FineWeb2](https://arxiv.org/html/2506.20920v1)，2025。本次读取刷新超时，使用2026-12-28此前核验的原论文快照，仅补充跨语言适配边界，不称当天新发布。
