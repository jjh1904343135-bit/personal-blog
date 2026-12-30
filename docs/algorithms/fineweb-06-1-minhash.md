---
title: FineWeb 06-1：去重目的与 MinHash、LSH
description: 本节属于跨文档近似去重。05处理单篇内部的重复，本篇问：不同网页、域名或记录中哪些文本相同／高度相似，怎样规模化发现？
date: 2026-12-29
category: 算法
tags:
  - 精读
  - FineWeb
  - 数据去重
  - MinHash
  - LSH
  - 面试
readingTime: 约 21 分钟
---

# FineWeb 06-1：去重目的与 MinHash、LSH

> **原文位置**：The FineWeb recipe → Deduplicating the data的开头、Why deduplicate?、Our deduplication parameters。
> **本篇范围**：目的、表面重复、词级shingles、Jaccard、MinHash性质、LSH参数／原图及匹配聚类边界。后面的去重范围与效果实验另成06-2、06-3，不提前下结论。
> **核验日期**：2026-12-29（Asia/Shanghai），实际读取完整原文、原PNG及曲线JSON、原文链接的历史代码与固定较新代码。
> **上一篇**：[05 · 基础过滤](/algorithms/fineweb-05-filtering)。
> **目录**：[FineWeb 阅读目录](/algorithms/fineweb-index) · [大模型学习笔记总览](/algorithms/llm-notes-overview)。

## 阅读导航

- [全景与拆分边界](#一这一节大概是干什么的)
- [目的及边界](#二去重的目的与重复的类型)
- [表示、例子与相似目标](#三词级shingles与jaccard)
- [理论与手算](#四minhash的核心性质最小值为什么有用)
- [估计、复杂度与匹配](#五签名与lsh分组)
- [推导、数字与参照点](#六概率公式与软阈值)
- [原图与对比](#七原图参数曲线不是模型成绩)
- [官方行为与风险](#八匹配聚类代表选择是三个决定)
- [算法步骤、代码与边界](#九规模实现与核验代码)
- [相关研究](#十后续进展和证据状态)
- [面试与收束](#十一面试答案与下一单元)
- [一手来源](#参考资料)

---

## 一、这一节大概是干什么的？

### 1.1 类别、问题与方法全景

本节属于**跨文档近似去重**。05处理单篇内部的重复，本篇问：不同网页、域名或记录中哪些文本相同／高度相似，怎样规模化发现？[^original]

```text
规范化文本 → 词级5-gram集合 → MinHash签名
   → LSH分组键匹配 → 重复关系 → 聚类与删除
```

MinHash估计相似性，LSH降低候选发现成本，两者不是同一概念。FineWeb当前范围是表面文本，不是语义embedding去重。

### 1.2 长章节按连续主题拆分

- 06-1：本篇，去重目的与参数算法。
- 06-2：More deduplication is always better, right?；Taking a step back: individual dump dedup。
- 06-3：A note on measuring the effect of deduplication；Other (failed) global approaches。

三篇保持原文顺序，后两篇只列计划；不为避免拆分而把算法、实验和测量混成一篇大笔记。后续07等主编号保持不变。

本篇解释算法并核验理论参数，不声称已完成后面全量去重实验。既有处理框架见 [01 · 数据来源与规模处理](/algorithms/fineweb-01-source)；训练与评价合同见 [03 · 消融与评测设计](/algorithms/fineweb-03-ablation)。按需引用，不重新大篇展开。

---

## 二、去重的目的与重复的类型

### 2.1 为什么删除重复？

网页重复来自转载、镜像、模板或多链接同页。原文讨论减少冗余、降低记忆与改善训练效率，并引用已有研究；结论有实验背景，不是每种去重都必然提高能力。[^original][^dedup-paper]

固定曝光时删除副本，可能让模型接触更多不同内容，但内容分布、代表选择和去重范围也改变。不能自动等同于更多有效知识。采样权重教学例子见 [01 · 数据规模与重复](/algorithms/fineweb-01-source#五数据规模与重复先统一口径再讨论质量)，这里不重复代码。

### 2.2 三种重复目标

| 类型 | 判断依据 | 示例及限制 |
|---|---|---|
| 精确 | 原始／规范化文本完全相同 | 同教程转载；规范化协议影响“相同” |
| 表面近似 | 字符／词片段大量重合 | 修改结尾；不理解重要数字差异 |
| 语义 | 概念相近、改写、同义表达 | 不同说法同知识；不属于本节方法 |

原文明确fuzzy仍基于表面匹配，不把MinHash叫作理解语义。原文提及语义去重的可能价值，但不在本节讨论。[^original]

---

## 三、词级shingles与Jaccard

### 3.1 为什么局部片段而非整文哈希？

整文哈希适合精确相同，改一字可能改变哈希却不提供“相近”的度量。近似方法先拆局部片段。

FineWeb使用5个**word**的shingle，不是GPT-2 token。原文链接代码先simplify_text规范化，再用对应语言word tokenizer，然后生成5-grams；协议影响匹配，不能自行换成任意tokenizer。[^historical-code][^tokenizer]

### 3.2 手算5-gram集合

教学句：the request timeout is thirty seconds for network calls。9词产生5个窗口：

```text
the request timeout is thirty
request timeout is thirty seconds
timeout is thirty seconds for
is thirty seconds for network
thirty seconds for network calls
```

改最后calls为requests，各5个窗口，交集4、并集6。集合建模不会因同窗口重复出现而增加不同成员；与05的出现次数统计不同。

短句改中间thirty为sixty，会影响此例全部窗口，交集0。长文改一个重要数字仍可能极高表面相似；高Jaccard不保证事实一致。

### 3.3 Jaccard的对象与包含关系

$$
J(A,B)=\frac{|A\cap B|}{|A\cup B|}
$$

A/B是两份不同shingle集合；交集是共同片段，并集是任一方出现的片段；竖线表示不同成员数。非空并集时J在0–1，空并集需要定义单独政策，不随手套0/0。

本例：$J=4/6=2/3\approx0.667$。不是相同word数、相同字符量或单边覆盖率。

短文集合A有10个成员且包含于100成员的B，则J=10/100=0.1。它不自动解决包含重复跨度的问题。

### 3.4 无shingle短文

不足5词时集合可能为空，不能给所有短文同一个默认签名导致全部匹配。原文链接的历史代码对无shingle文档不写签名，不等于它们自动删除。[^historical-code]

短文可以单独做精确匹配或另定义规则；这是工程选择，不声称FineWeb已采用所有选项。

---

## 四、MinHash的核心性质：最小值为什么有用？

### 4.1 理想定义

对全体可能shingle做均匀随机排列π，取集合中最早元素或其唯一排名：mπ(A)。不是文本中第一词，不是高频片段。

$$
\Pr[m_\pi(A)=m_\pi(B)]=J(A,B)
$$

Pr为概率，π为随机排列，m为对应最小元素／唯一排名。条件是非空集合与均匀随机排列；有限工程哈希是近似，不能假定无碰撞或严格minwise独立。

### 4.2 为什么成立？

1. 看并集A∪B最早的元素。
2. 如果属于交集，两边都选它。
3. 如果只属于一边，两边最小元素不同。
4. 并集每个成员等概率排第一，因此概率为交集／并集大小。

这是数学推导；原文MinHash实现用随机化hash近似排列，理论不是对任意hash函数的精确保证。

### 4.3 枚举小例子

A={1,2,3}、B={2,3,4}，J=2/4=0.5。四元素有4!=24种排列，12种匹配。

| 排列 | A选中 | B选中 | 相同 |
|---|---:|---:|---|
| 1,2,3,4 | 1 | 2 | 否 |
| 4,3,2,1 | 3 | 4 | 否 |
| 2,1,4,3 | 2 | 2 | 是 |
| 3,4,1,2 | 3 | 3 | 是 |

阶乘4!=4×3×2×1，12/24=0.5。本次完整枚举核验，而不是用四条样本宣称普遍证明。

---

## 五、签名与LSH分组

### 5.1 多行签名与估计

$$
\mathbf v(A)=[m_1(A),\ldots,m_H(A)]
$$

$$
\widehat J=\frac1H\sum_{i=1}^{H}\mathbf1[m_i(A)=m_i(B)]
$$

H是排列／签名行数，v是向量，i是行编号；1[条件]是指示函数，成立1否则0；帽号表示估计值。理想独立模型下增加H可降低估计波动，但增加计算和存储。

共享片段及随机行匹配构成估计，而不是签名某个坐标等于真实相似度。

### 5.2 为什么还要LSH？

M份文档有M(M−1)/2对。M=1000000时为499999500000对，约五千亿。小签名不自动消除两两比较成本。

LSH（Locality-Sensitive Hashing，局部敏感哈希）用分组键发现相似候选，减少不必要比较。并不保证任何分布下都比两两快，高频模板可能产生巨大匹配组。

### 5.3 FineWeb的band合同

$$
H=br=14\times8=112
$$

b是band数，r是每band行数。原文称14 buckets，但不是全数据只有14个键；每个band的不同8值组合形成不同匹配键。

相同编号band八行全相同即可匹配。不是任一行相同、112行75%相同或112行全部相同。[^original]

---

## 六、概率公式与软阈值

### 6.1 推导

设真实Jaccard为s。理想独立MinHash行下：单行相同概率s；r行全相同s^r；一band不匹配1−s^r；b个band都不匹配(1−s^r)^b。

取补集：

$$
P_{\mathrm{match}}(s)=1-(1-s^r)^b
$$

Pmatch为至少一个band匹配概率，s在0–1，b/r是正整数；幂表示相应独立事件概率连乘。有限hash关联／碰撞会偏离理想模型，不据此称所有工程结果严格服从该式。

### 6.2 FineWeb数字与75%误解

$$
P_{\mathrm{match}}(s)=1-(1-s^8)^{14}
$$

| s | 理论匹配概率 |
|---:|---:|
| 0.70 | 0.564504，约56.45% |
| 0.75 | 0.771634，约77.16% |
| 0.80 | 0.923548，约92.35% |
| 0.85 | 0.988366，约98.84% |

原文相应约数一致。75%是设计参照，不是硬阈值；0.75也可能漏匹配，0.70也可能命中。

固定seed的一次运行结果确定，概率描述随机选择hash的理想分布，不能把77%说成固定一对在执行中“有77%重复”。

### 6.3 形状参照不是50%点

常见近似参照：

$$
s_*=(1/b)^{1/r}
$$

FineWeb约0.719，是形状参照，不是严格阈值；代入匹配概率约0.646，不是0.5。

解Pmatch=0.5：

$$
s_{50}=\left(1-0.5^{1/b}\right)^{1/r}
$$

s50表示50%匹配点，FineWeb约0.6847。这里为公式推导与数值补充，不冒充原文额外实验。

---

## 七、原图：参数曲线不是模型成绩

![FineWeb原图：MinHash参数与匹配概率](/images/notes/fineweb/06-1-minhash-params.png)

**图注**：FineWeb，Our deduplication parameters正文中段，无独立图号；原资源assets/images/minhash_params.png。横轴Document similarity(s)，纵轴Matched as dups probability。橙色FineWeb为1−(1−s^8)^14，蓝色RefinedWeb为1−(1−s^20)^450；竖虚线约0.75为设计参照，不是分类硬边界。原PNG未改动，文字／轴／图例已打开检查可读。[^figure]

**读图顺序（2026-12-29补充核验）**：固定横轴相似度，再读纵轴匹配概率。例如在同一相似度处，哪条线更高表示该参数配置更容易匹配，并不表示文档更有价值；比较曲线转变的陡峭程度，才能理解低相似误匹配与高相似漏匹配之间的取舍。竖虚线只是设计参照，不能读成确定的匹配开关。下面数值来自公式／JSON，不是肉眼估图。

### 7.1 参数对比

| 方法 | band×rows | 总行数 | s=.70匹配 | s=.80匹配 |
|---|---:|---:|---:|---:|
| FineWeb | 14×8 | 112 | 约56.45% | 约92.35% |
| RefinedWeb | 450×20 | 9000 | 约30.18% | 约99.46% |

蓝线转变更陡；提高检出高相似和减少部分较低相似匹配，代价是更多签名行。配置变化共同决定曲线，不把“更多行”单独当唯一原因。

原图对应JSON每条1000点，本次逐点对公式验证一致；这是理论数据，不是训练成绩。[^plot]

### 7.2 证据边界

不能据此证明蓝线模型更好、更严格去重更好，或9000/112倍就是全流程时间比。图没有回答去重范围和训练结果，后两单元才讨论。

---

## 八、匹配、聚类、代表选择是三个决定

### 8.1 候选检索与FineWeb直接判重不同

一般LSH可把碰撞仅作候选，再算精确Jaccard二次过滤。FineWeb原文直接把同band八值相同视为重复；历史桶匹配代码据签名相同写重复关系，没有在该路径重新验证精确J≥0.75。[^original][^historical-code]

不把一般工程建议冒充官方已做。表面文本差异与hash偶然匹配都可能影响边；是否增加复核是明确的设计选择。

### 8.2 相似性不传递，聚类会传递

教学集合A={1,2,3,4}、B={1,2,3,4,5}、C={2,3,4,5}：

$$
J(A,B)=0.8,\quad J(B,C)=0.8,\quad J(A,C)=0.6
$$

若A-B/B-C成边，连通分量会合并ABC，不意味着每两篇都超过0.75。

### 8.3 代表不自动是质量最高

固定DataTrove聚类用union-find（并查集）合并边；较新源码说明代表来自根及合并顺序规则，不做质量排序。[^current-code]

匹配、聚类与代表选择分别影响删什么。簇内一些版本含重要更新，不必然可以任意互换；需要明确定义保留策略，不声称源码自动挑最好来源。

---

## 九、规模实现与核验代码

### 9.1 可落地的阶段

1. 固定规范化、word tokenizer和shingle长度。
2. 用所有worker相同随机seed／hash参数计算签名。
3. 按band写签名与文档标识，排序或索引同键记录。
4. 输出重复关系，不必对全部文档逐对扫描。
5. 聚类并确定代表，输出删除标识。
6. 以一致输入顺序和标识重读文档，执行过滤。

原文历史代码与当前示例均体现分阶段签名、桶匹配、聚类、过滤。[^historical-code][^current-example]

重读顺序变了可能错套删除编号；高频模板可能造成大匹配组；朴素shingle×hash矩阵可能很大；排序、索引和并查集需要额外内存／I/O。流式框架不自动消除算法状态。

教学仅估签名数值：100万文档、每行64bit=8字节，112行是896000000字节，9000行是72000000000字节，十进制约0.896/72GB。未计元数据、中间文件和索引；不能推出总资源恰差80.36倍。

### 9.2 精确枚举MinHash性质

```python
from itertools import permutations

A = {1, 2, 3}
B = {2, 3, 4}
matched = 0
orders = list(permutations(A | B))
for order in orders:
    first_a = next(x for x in order if x in A)
    first_b = next(x for x in order if x in B)
    matched += first_a == first_b
print(matched, len(orders), matched / len(orders))
```

输出12 24 0.5。permutations枚举顺序，next取该集合最早元素，布尔相同为计数加1。输入非空小集合，枚举不适用于真实巨大词表；这是验证小例，不是生产MinHash实现。

### 9.3 band全匹配规则

```python
def band_match(a, b, bands=14, rows=8):
    if type(bands) is not int or type(rows) is not int or bands <= 0 or rows <= 0:
        raise ValueError("invalid band shape")
    if len(a) != len(b) or len(a) != bands * rows:
        raise ValueError("signature shape mismatch")
    # 统一容器表示，避免列表与元组虽同值却比较为False。
    a, b = tuple(a), tuple(b)
    return any(
        a[i * rows:(i + 1) * rows] == b[i * rows:(i + 1) * rows]
        for i in range(bands)
    )

a = list(range(112))
b = [x + 1000 for x in a]
b[0] = a[0]
print(band_match(a, b))
b[:8] = a[:8]
print(band_match(a, b))
```

输出False、True。bands/rows为正整数，按同编号切片；一行相同不够，一个band全相同才够。输入为有长度的Python数值序列（如列表／元组），先统一为tuple，再按值比较，因此列表／元组混用不会静默漏匹配。本例不作为通用NumPy比较器。已验证列表／列表、元组／元组、双向混用，以及不同编号band不能互相匹配。

### 9.4 理论概率的直接计算

```python
for s in (0.70, 0.75, 0.80, 0.85):
    probability = 1 - (1 - s ** 8) ** 14
    print(s, round(probability, 6))
```

输出0.564504、0.771634、0.923548、0.988366；**幂作用顺序不可颠倒**。

本次标准库核验包括：全24排列、5-gram手算、端点／单调概率、完整band和形状边界、空集合策略、聚类链、参数及存储。还用固定seed+SHA256教学签名演示min值，不把它称作严格独立的工程MinHash证明，也不替代DataTrove原算法。

没有运行Common Crawl全量去重，没有训练模型；直接理论/代码输出不证明模型改善。

---

## 十、后续进展和证据状态

本次2026-12-29成功读取原文、原PNG/JSON、原文明确链接的历史DataTrove提交e9963f69…及固定较新提交441859a…、去重原论文与FineWeb2。[^historical-code][^current-code][^dedup-paper][^fineweb2]

历史代码与当前代码不能默认同一行为；本篇在具体处说明来源。MinHash理想证明为数学推导，有限hash实现不宣称严格满足全部独立性。

后续FineWeb2讨论同时利用重复次数及质量信息重平衡采样；此处质量信息具体指按MinHash簇大小统计的过滤率质量代理，不应误读为对每篇文档按精确质量排序。相关启示是：重复识别、删副本与保留后的权重是不同决策。这里只给研究关联，不展开其公式，也不声称它是当天最新或所有场景最优。

原文当前阅读边界有MinHash参数原图，已取得并嵌入。后续实验图不拿来为本篇提前宣判“越多去重越好／越差”。

---

## 十一、面试答案与下一单元

**问：MinHash为什么估计Jaccard？**

> 理想随机排列下两集合最小元素相同，当且仅当并集中最早元素在交集中，概率为交／并大小。多行独立匹配比例估计Jaccard，工程有限hash还需考虑碰撞与近似独立。

**问：LSH banding是什么？**

> 签名分b组，每组r行，同编号一组全相同就形成匹配。至少一组匹配概率为1−(1−s^r)^b，是软曲线，不是硬相似度阈值。

**问：112与9000行有什么取舍？**

> 配置让曲线陡峭程度、检出与误匹配发生变化，签名计算存储也变。理论曲线不证明模型更好，也不等于全流程资源固定倍数。

**问：同簇文档都相似吗？**

> 连通聚类会传递合并，但Jaccard不传递；代表也不自动按质量选。匹配、聚类、代表策略需分别定义。

自测：

- ☐ 区分内部重复、精确、表面近似与语义去重。
- ☐ 拆解word5-gram及Jaccard，解释包含关系盲点。
- ☐ 说明空shingle不能统一匹配，短文本需政策。
- ☐ 用最早并集元素证明MinHash性质。
- ☐ 区分签名估计与LSH候选发现。
- ☐ 推导单行／band／补集公式。
- ☐ 算0.75对应77.16%，不能当硬阈值。
- ☐ 区分0.719参照和0.6847的50%点。
- ☐ 解读原图不是训练结果。
- ☐ 解释官方直接判重与一般二次验证差别。
- ☐ 用0.8/0.8/0.6解释簇内非两两相似。
- ☐ 列出重读一致性、签名矩阵和大匹配组风险。

四句总结：表面不是语义；MinHash估计而LSH索引；概率不是硬阈值；匹配聚类代表分开。

**下一单元：06-2 · 去重范围与单批次实验。**本次停在原文More deduplication is always better, right?之前，不创建后续空文件。

---

## 参考资料

[^original]: HuggingFaceFW，[FineWeb原文](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1)及[源HTML](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/src/index.html)，Deduplicating the data开头、Why deduplicate?、Our deduplication parameters。2026-12-29成功读取；112行、14×8、word5-gram及概率来源。
[^historical-code]: DataTrove，[原文链接的历史minhash.py](https://github.com/huggingface/datatrove/blob/e9963f69f1fbab1a61339bd1b497f6e138b9f47f/src/datatrove/pipeline/dedup/minhash.py)。用于shingles、签名、同band关系和无精确J二次验证的该路径；不默认为现版本。
[^tokenizer]: DataTrove，[同历史提交word_tokenizers.py](https://github.com/huggingface/datatrove/blob/e9963f69f1fbab1a61339bd1b497f6e138b9f47f/src/datatrove/utils/word_tokenizers.py)。用于语言对应word tokenizer，不混GPT2训练tokenizer。
[^current-code]: DataTrove，[固定较新minhash.py](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/dedup/minhash.py)。用于并查集、代表根与顺序、非质量排序的当前实现说明。
[^current-example]: DataTrove，[固定MinHash示例](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/examples/minhash_deduplication.py)。用于多阶段实现与输入对应，不声称运行全量。
[^figure]: FineWeb，[原PNG](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/main/assets/images/minhash_params.png)，Our deduplication parameters中段，无独立图号；本笔记保留原始图。
[^plot]: FineWeb，[匹配概率JSON](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/minhash_params/prob.json)。两曲线各1000点，本次逐点与理想公式核验；不是模型实验。
[^dedup-paper]: Lee等，[Deduplicating Training Data Makes Language Models Better](https://arxiv.org/html/2107.06499v2)。原文引用的去重研究背景；不将其结果泛化为任何去重方式都有效。
[^fineweb2]: Penedo等，[FineWeb2](https://arxiv.org/html/2506.20920v1)，2025。用于重复次数与质量信息重平衡的相关方向，不倒填为v1算法参数。
