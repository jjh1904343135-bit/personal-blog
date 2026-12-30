---
title: FineWeb 04：正文提取
description: 本节进入FineWeb具体数据构建流程，属于预训练数据工程中的正文提取。问题是：网页同时有正文、菜单、推荐和页脚，怎样取得目标文本？重新提取是否值得成本？
date: 2026-12-28
category: 算法
tags:
  - 精读
  - FineWeb
  - 预训练数据
  - 正文提取
  - Trafilatura
  - WARC
readingTime: 约 21 分钟
---

# FineWeb 04：正文提取

> **原文位置**：The FineWeb recipe → Starting point: text extraction。
> **范围**：HTML正文识别、WET/WARC取舍、Trafilatura机制、原图及实验边界、本地验证。基础过滤算法在下一篇讲。
> **实际核验**：2026-12-28（Asia/Shanghai）成功读取完整原文、原图及图表JSON；本地实际运行Trafilatura 1.11.0，非历史完整环境复现。
> **上一篇**：[03 · 消融与评测设计](/algorithms/fineweb-03-ablation)。
> **目录**：[FineWeb精读目录](/algorithms/fineweb-index) · [大模型学习笔记总览](/algorithms/llm-notes-overview)。

## 阅读导航

- [问题与全景](#一这一节大概是干什么的)
- [HTML结构与噪声](#二文本化不等于正文选择)
- [原料路线与能力边界](#三wet与warc控制权和成本)
- [源码机制](#四trafilatura具体怎样做)
- [公式、例子与参数](#五precision与recall保守提取的取舍)
- [实验合同与规模](#六原文实验语料池与训练曝光不要混淆)
- [原图、数值与证据边界](#七原图与公开数据怎样解读)
- [代码、失败与环境](#八本地可运行例子与验证状态)
- [工程步骤](#九项目怎样选择和验证提取器)
- [更新、证据状态](#十后续版本与核验范围)
- [面试与收束](#十一面试答案与下一篇)
- [一手来源](#参考资料)

---

## 一、这一节大概是干什么的？

### 1.1 类别、问题与方法

本节进入FineWeb具体数据构建流程，属于**预训练数据工程中的正文提取**。问题是：网页同时有正文、菜单、推荐和页脚，怎样取得目标文本？重新提取是否值得成本？[^original]

原文比较：

```text
A：Common Crawl WET现成文本
B：WARC中的HTML → Trafilatura重新提取
            ↓
  共同基础过滤＋MinHash → 训练代理模型 → 评价
```

主线不是介绍一种绝对最优工具，而是把提取选择和训练效用联系起来。具体消融合同见03，不重讲完整评测设置。

### 1.2 原文、源码与教学解释的边界

- 原文报告指定批次与共同后处理下的模型对照。
- 源码说明固定版本怎样提取，不冒充原实验完整环境。
- 教学HTML、正文块指标和曝光例子解释机制，不是论文测量。
- 本地库测试证明合成fixture下实际行为，不证明所有网页／语言。

---

## 二、文本化不等于正文选择

### 2.1 HTML去标签会保留什么？

自拟片段：

```html
<nav>首页 文档 登录</nav>
<article>
  <h1>设置请求超时</h1>
  <p>超时值为30秒，超过后停止等待并返回明确错误。</p>
  <p>超时不一定意味着远端写入失败，重试需考虑幂等性。</p>
</article>
<aside>限时优惠 推荐阅读</aside>
<footer>版权声明 联系我们</footer>
```

直接去标签可能连导航、推荐和页脚一起输出。它完成文本化，不一定完成正文选择。

DOM是HTML的树形结构；正文提取利用节点位置、结构与文本特征判断目标区域，再序列化。正文不一定位于article标签，article内部也不保证无广告，不能把通用提取器简化为“只拿article里的文字”。

### 2.2 样板内容怎样占用曝光？

boilerplate（样板文本）包括跨页面重复的菜单、页脚等。教学设定：固定1000训练token，目标正文占比A为90%、B为60%，按位置均匀曝光，目标正文约为900／600token。

这说明样板文本可能降低目标内容相对曝光，不证明这就是原实验全部提升原因，也没有假定所有非主文章内容无用。文档索引、产品表格、论坛回复可能对特定目标有价值。

**主文章正文与所有有用信息不是同一目标。**清理到最短不自动提高训练效用。

---

## 三、WET与WARC：控制权和成本

格式基础见01；本节只保留所需背景。原文WARC包含原始网页HTML和请求元信息，WET是已提取的文本。[^original]

| 路线 | 拥有什么 | 取舍 |
|---|---|---|
| WET | 现成纯文本 | 省解析成本，但从该文本通常无法恢复已丢HTML结构 |
| WARC重提取 | 原始记录中的HTML | 可控提取器，多出读取、解析和计算成本 |

原文作者怀疑WET默认提取保留过多菜单／模板；这是其机制分析，不声称每份WET都如此。

如果抓取的HTML只有动态网页空壳，正文要额外请求后才出现，单纯HTML提取器不会自动成为浏览器渲染器或恢复未获取信息。**来源覆盖、解析和正文选择应分别检查。**这是输入限制的工程分析。

---

## 四、Trafilatura具体怎样做？

### 4.1 先利用结构，再输出文本

以下对照Trafilatura **v1.11.0**源码，并使用原论文主页的摘要与书目信息确认技术背景。没有声称已阅读论文全文；不是完整重写其算法，也不是FineWeb实验依赖锁。[^trafilatura-paper][^core][^main-extractor]

大致链条：

```text
解析HTML树 → 清理／标签转换 → 定位候选正文
     → 剪除不需要区域 → 处理段落／列表／表格等
     → 必要时恢复或比较其他提取路径 → 序列化
```

提前把所有字连起来会丢掉链接、页脚、容器和表格边界，之后更难选择目标区域。

### 4.2 候选容器与规则

源码用XPath定位候选容器，依据article/div/main/section及常见正文class/id等信号。XPath是树定位表达式，不是语言模型生成判断。[^xpaths]

例如class含post-content可能是信号，不是唯一规则，也不保证该容器全部文字都保留。

### 4.3 剪枝与链接密度

源码有页脚、相关推荐、teaser等剪枝规则，处理相关文本节点，并检查一些链接密集区域。[^main-extractor][^html-processing][^xpaths]

菜单常由很多短链接组成，正文段落可能只有引用链接；但参考文献或文档索引也可以很密集。链接密度与节点长度等条件结合，不是“链接多就全删”。

本节不把局部统计写成唯一评分公式，不声称其结构规则适用于所有网站。

### 4.4 恢复和回退并不保证纯净

主提取为空或过短时，可能恢复其他段落；默认设置还可能比较其他提取结果，以及baseline回退。[^core][^main-extractor]

回退增加获得文本的机会，也可能重新带入噪声。输出是一组路径的结果，不是单一标签匹配，也不保证始终完整或始终准确。

---

## 五、Precision与Recall：保守提取的取舍

### 5.1 三类结果与公式

本例用**正文块**作为标注单位，真实benchmark单位和匹配规则应另核对：

- TP：目标正文被保留。
- FP：非目标内容被保留。
- FN：目标正文被遗漏。

$$
P=\frac{TP}{TP+FP},\qquad
R=\frac{TP}{TP+FN},\qquad
F_1=\frac{2PR}{P+R}
$$

P是precision（精确率），R是recall（召回率），F1是调和平均。公式适用于相关分母非零；零输出、零标注等情况需评价协议定义，不能随意除零。

八个正文块的教学例子：

| 模式 | TP | FP | FN | P | R | F1 |
|---|---:|---:|---:|---:|---:|---:|
| 较宽松 | 7 | 3 | 1 | 0.7 | 0.875 | 约0.7778 |
| 较保守 | 5 | 0 | 3 | 1 | 0.625 | 约0.7692 |

较保守结果更干净，却遗漏更多；F1也未更高。**精确率、召回率与训练效用分别评价。**这不是实际Trafilatura两模式测量。

### 5.2 参数是偏好，不是效果保证

原文用trafilatura默认选项并设置favour_precision=True；直接Python入口实际拼写是favor_precision。[^original][^core]

```python
# DataTrove封装的参数名称
Trafilatura(favour_precision=True)

# Trafilatura库入口的参数名称
extract(html, favor_precision=True)
```

这是接口示意，不是可独立执行的完整程序。

本次固定DataTrove封装将英式favour映射到直接函数favor，并显式include_comments=False；封装还有deduplicate等设置，不能把封装调用当作所有库默认值相同。[^wrapper]

偏precision表示倾向少取但更准确，不保证每个页面precision提升。提取器中的重复处理也不是后面的跨文档MinHash。

---

## 六、原文实验：语料池与训练曝光不要混淆

### 6.1 对照合同

原文使用**CC-MAIN-2019-18**：一条WET路线，一条WARC经Trafilatura提取路线，两边施加相同基础过滤和MinHash，再训练代理模型。[^original]

这里“同处理”是同配置／流程，不是两边保留的文档完全相同。提取结果改变后，相同filter也可能产生不同筛选结果。因此整体差异包含提取与后处理相互作用。

### 6.2 可用数据池的近似规模

| 路线 | 原文处理后语料池 |
|---|---:|
| WET | 约254B token |
| WARC＋Trafilatura | 约200B token |

作者称WET约大25%。用原文近似数算254／200－1为27%，不把这些约数当精确统计冲突，也不外推为其他批次固定比例。[^original]

200B／254B是可用语料池，不是图中训练曝光。图横轴才是累计训练token；不能误说WET多训练了54B而更差。

### 6.3 机制解释与因果边界

作者视觉检查发现不少WET额外文本为模板，支持噪声占用曝光的解释。没有独立逐因素对照时，不把全部差异仅归于导航。

本实验支持指定批次、共同后处理及代理设置下的路线选择，不证明所有网页或最终大模型同样收益。

---

## 七、原图与公开数据怎样解读？

### 7.1 原图：相同训练曝光下比较

![FineWeb原图：WET与WARC正文提取的训练对照](/images/notes/fineweb/04-wet-comparison.png)

**原图说明**：FineWeb网页，The FineWeb recipe → Starting point: text extraction小节末尾；网页未单独给图编号。原始资源为assets/images/wet_comparison.png。横轴是十亿训练token，纵轴aggregate score；橙线为Extracted from WARC，蓝线为WET data。原图已打开检查，标题、图例及坐标可读。[^figure]

**读图顺序（2026-12-29补充核验）**：先读横轴训练曝光和纵轴aggregate，再根据图例区分WARC重提取／WET路线；在同一横坐标处比较两条线，最后检查差距是否在多个检查点保持。不能用WARC后期点对WET早期点，也不能把纵轴当作提取器准确率。标题是本实验的观察，不是所有网页、所有提取器的普遍排名。

橙线在所示训练过程总体高于蓝线，不只是最后一个点。不能把曲线当成所有任务都改善的证据。

### 7.2 对应JSON的最后点

本次核对原图对应JSON，最后记录的训练曝光约28.311552B：[^plot-data]

| 路线 | 最后点aggregate |
|---|---:|
| WARC＋提取 | 0.4269919973 |
| WET | 0.4108315110 |

差值约0.0161604863，即**1.616个百分点**；相对WET约3.93%。这些是公开曲线点，不是本次模型训练结果。静态图的阅读与数字引用分开：精确数值来自JSON，不靠估图。

### 7.3 图能与不能支持什么？

支持：该批次、共同后处理、代理训练与评价条件下，重提取路线aggregate更高。

不能单凭此图证明：

- 全部批次或网页类型同样有效；
- Trafilatura是所有提取器中最佳；
- 全部提升仅来自去掉导航；
- 最终大模型同样提升；
- 每个任务均提升；
- 已有误差条证明统计显著。

图没有展示完整多seed置信区间。03的评价原理适用，但不得填入其教学区间冒充本图误差。

---

## 八、本地可运行例子与验证状态

### 8.1 固定版本的合成HTML实验

实际使用隔离环境中的**trafilatura==1.11.0**。不是原实验全依赖锁；其他依赖由本次安装解析所得，记录保存在任务核验环境清单中。

若要在自己的独立实验目录运行下方示例，可以先创建隔离环境：

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install "trafilatura==1.11.0"
```

这是读者的安装入口示例，本次没有用这条pip命令创建环境；本次实际使用uv创建隔离环境和安装该版本。只固定顶层库版本会重新解析依赖，并不保证与本次或2024原实验一致；若需要核对本次环境，请查看8.4的依赖记录。实际Python版本与依赖兼容性也需要检查。

```python
import trafilatura

html = """
<html><body>
<nav><a href="/">Home</a><a href="/login">Sign in</a></nav>
<main><article class="post-content">
<h1>Configure request timeouts</h1>
<p>The request timeout is 30 seconds. Stop waiting when the
 deadline is reached and return a clear error to the caller.</p>
<p>A timeout does not prove that a remote write failed.
 Avoid repeating non-idempotent operations without safeguards.</p>
</article></main>
<footer>Copyright 2024 Example</footer>
<script>window.analytics_id = 'tracking-only';</script>
</body></html>
"""

text = trafilatura.extract(
    html,
    favor_precision=True,
    include_comments=False,
)

if text is None:
    print("No text extracted")
else:
    print(text)
```

html是本地字符串，不自动访问URL；extract执行提取；include_comments=False是教学实验的明确配置；None需要单独处理，不能当普通文本继续分词。

本代码实际运行输出见8.2。正文语义只是合成输入，不涉及真实服务的修复保证。

### 8.2 本例实际结果

```text
Configure request timeouts
The request timeout is 30 seconds. Stop waiting when the deadline is reached and return a clear error to the caller.
A timeout does not prove that a remote write failed. Avoid repeating non-idempotent operations without safeguards.
```

去掉了测试导航、页脚与追踪脚本，保留两段正文。该结果只是小fixture行为，不证明所有代码、论坛、中文、数学或动态页面正确。

另测试包含三段正文、表格和代码的合成页：超时说明、该页表格文字和代码被保留；precision／recall模式在这个结构清晰的页面得到相同输出。不编造“recall必定更多”的结果。

### 8.3 边界与未运行范围

本地1.11.0环境：

- 空输入返回None；
- 仅script内容页面返回None；
- 完整页面 `<html><body><p>x</p></body></html>` 返回 `x`，孤立片段 `<p>x</p>` 在本环境返回None。不能假定所有短文本相同行为，HTML解析与输入形式也会影响提取；
- 当前fixture中的脚本与导航未进入输出。

另运行标准库教学提取器，仅演示main/article深度与脚本排除，验证空输入、main外文本、HTML实体；它不等于Trafilatura算法，也不作为生产实现。

未复现Common Crawl全批次处理、FineWeb代理训练或第三方完整提取benchmark。没有给出性能测速或普遍准确率。

### 8.4 本次核验材料在哪里？

以下材料保留在本任务的工作区证据目录，而非系统临时目录；它们是教学核验附件，不是新增的精读章节：

- 较大合成网页fixture：三段正文、表格、代码、导航和脚本；可替换示例中的html输入。
- 实际环境依赖清单：本次安装得到的版本，不是FineWeb历史锁文件。
- 较大fixture测试结果：记录1.11.0与precision／recall模式的输出。
- 标准库教学核验脚本：简单结构提取器与公开曲线数值核验，不等于Trafilatura实现。

上述绝对路径用于本地工作区定位；在其他机器重跑时，需要复制对应材料并调整路径。所有测试只针对已说明输入，不将附件结果当作普遍准确率。

---

## 九、项目怎样选择和验证提取器？

以下为工程建议：

1. 明确目标：主文章、代码文档、论坛回复、表格等。
2. 选择不同页面类型抽样检查，不只挑漂亮新闻。
3. 标注目标内容与错误输出，区分precision／recall。
4. 检查代码、公式、表格和链接含义是否丢失。
5. 统计None、解析失败和超时，不悄悄混为一类。
6. 比较时固定输入、后处理和训练／评价协议。
7. 测处理成本，必要时用代理模型验证训练效用。

对于超时教程，删除导航正确，但若表格中的30秒配置也被漏掉，就损失重要信息。结构benchmark高分不自动等于该任务训练效用高。

失败策略可选择跳过、其他提取器回退或记录后重处理。回退可能增加噪声，跳过可能损失正文，需定义目标与预算。

原文承認正文提取是较昂贵步骤之一，并认为低预算团队使用WET可为合理取舍。[^original] 不因模型图更高就忽略解析成本，也不设虚构成本倍数。

---

## 十、后续版本与核验范围

### 10.1 后续版本不是历史实验依据

本次官方GitHub release元信息显示**v2.4.0**于**2026-11-23**发布；本篇没有运行它，不推断新版对所有页面更好。[^release]

原文链接的提取benchmark当前页面已包含较新工具／版本。它提供比较候选，不倒写成2024 FineWeb选择依据；本文不引用其当前排名证明预训练收益。[^benchmark]

### 10.2 成功、失败与证据范围

2026-12-28成功取得FineWeb原文、PNG原图、曲线JSON、Trafilatura原论文主页（摘要与书目信息，非全文）、v1.11.0核心／正文／HTML规则源码、固定DataTrove封装及官方release元信息。

官方readthedocs页面直接读取403，未声称成功读到；机制依赖成功取得的一手源码；原论文主页仅作摘要与书目背景，不冒充全文证据。没有为追新添加无关模型榜单，也不声称完整调查所有提取方法。

---

## 十一、面试答案与下一篇

**问：为什么去标签不等于正文提取？**

> 去标签会把正文、导航和页脚都文本化。正文提取要利用DOM结构、候选区域、文本特征与启发式选择目标内容，再序列化；不是简单拿article或正则替换。

**问：FineWeb为什么从WARC重提取？**

> 作者认为WET默认文本包含过多模板，并在同批次、共同后处理和训练预算下验证重提取路线的aggregate优势。重解析成本高，低预算使用WET仍可能合理。

**问：favor_precision是不是越干净越好？**

> 它表达保守偏好，可能降低噪声，也可能遗漏正文。精确率、召回率与训练效用分别评价，不把文本越少当质量越高。

**问：图到底证明什么？**

> 证明指定批次和实验合同下的路线优势，不证明所有网页和大模型通用最优。缺少分项和误差资料时，不夸大归因或显著性。

自测：

- ☐ 区分文本化、正文识别与原料覆盖。
- ☐ 解释模板占曝光的教学例子，不冒充实测。
- ☐ 说明WET便利与WARC控制权的成本。
- ☐ 解释候选容器、剪枝、链接密度与回退，不简化成一条规则。
- ☐ 拆解P/R/F1及其非零分母假设。
- ☐ 区分favour_precision封装与favor_precision直接函数。
- ☐ 区分提取器重复处理与跨文档MinHash。
- ☐ 区分200B/254B语料池与28B附近训练曝光。
- ☐ 解读橙蓝线、1.616个百分点及实验边界。
- ☐ 说明None及本地fixture验证的限度。
- ☐ 不把后续版本或benchmark排名倒填历史依据。

四句总结：先选择内容再输出文本；precision/recall/效用分开；语料池不是训练曝光；效果和成本一起判断。

**下一篇：05 · 基础过滤（Base filtering）。**本次停在此处，核心小节单独成文，不创建下一篇空文件。

---

## 参考资料

[^original]: HuggingFaceFW，[FineWeb原文](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1)及[源HTML](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/src/index.html)，The FineWeb recipe → Starting point: text extraction。2026-12-28成功读取，支持WET／WARC选择、2019-18对照、近似语料量及成本取舍。
[^trafilatura-paper]: Barbaresi，[Trafilatura: A Web Scraping Library and Command-Line Tool for Text Discovery and Extraction](https://aclanthology.org/2021.acl-demo.15/)，2021。本次取得论文主页、摘要和书目信息，未声称阅读全文；用于库的技术背景，不代替固定版本源码。
[^core]: Trafilatura，[v1.11.0 core.py](https://github.com/adbar/trafilatura/blob/v1.11.0/trafilatura/core.py)。用于直接extract签名、清理／提取／回退路径及配置。
[^main-extractor]: Trafilatura，[v1.11.0 main_extractor.py](https://github.com/adbar/trafilatura/blob/v1.11.0/trafilatura/main_extractor.py)。用于候选处理、段落恢复与文本元素。
[^html-processing]: Trafilatura，[v1.11.0 htmlprocessing.py](https://github.com/adbar/trafilatura/blob/v1.11.0/trafilatura/htmlprocessing.py)。用于链接密度及节点处理，不将其概括为无条件删链接。
[^xpaths]: Trafilatura，[v1.11.0 xpaths.py](https://github.com/adbar/trafilatura/blob/v1.11.0/trafilatura/xpaths.py)。用于正文候选与剪枝规则。
[^wrapper]: DataTrove，[固定提交Trafilatura封装](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/extractors/trafilatura.py)。用于favour/favor映射、comments与deduplicate；当前封装不充当原实验完整配置锁。
[^figure]: FineWeb，[原PNG资源](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/main/assets/images/wet_comparison.png)，当前小节末尾，无独立图号；本笔记保存原图，不自绘替代。
[^plot-data]: FineWeb，[对应aggregate曲线JSON](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/assets/data/plots/wet_comparison/agg_score.json)。最后曝光28.311552B，数值来自公开数据而非估图或本地训练。
[^release]: Trafilatura，[官方v2.4.0 release](https://github.com/adbar/trafilatura/releases/tag/v2.4.0)。本次元信息核对于2026-12-28，发布日2026-11-23；本篇未运行此版本。
[^benchmark]: Scrapinghub，[article-extraction-benchmark](https://github.com/scrapinghub/article-extraction-benchmark/blob/master/README.rst)。原文引用的提取比较项目；本次读取当前页面，不把当前排名当2024数据，也不当预训练效用证明。
