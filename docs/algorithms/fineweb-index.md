---
title: FineWeb 精读目录
description: FineWeb 是一份关于预训练网页数据构建的长篇技术报告。它主要研究怎样将网页抓取档案经过提取、过滤和去重，构造成训练语料，以及怎样通过消融与模型评测判断处理选择是否有效。
date: 2026-12-30
category: 算法
tags:
  - 精读
  - FineWeb
  - 预训练数据
readingTime: 约 14 分钟
---

# FineWeb 精读目录

## 一、这篇文章是干什么的？

FineWeb 是一份关于**预训练网页数据构建**的长篇技术报告。它主要研究怎样将网页抓取档案经过提取、过滤和去重，构造成训练语料，以及怎样通过消融与模型评测判断处理选择是否有效。

本目录只负责阅读顺序、范围和进度，不代替正文。文章类别、贡献边界、版本说明与数据来源已在 [01 · 数据来源与规模处理](/algorithms/fineweb-01-source) 的第一节说明。

## 二、文件组织规则

1. **核心小节单独一个 Markdown 文件**：原理、公式、算法、实验和关键取舍充分展开，不再累加到全篇大文件。
2. **连续的铺垫小节可合并**：只按原文相邻顺序合并，不跨章节拼接，不硬凑公式或代码。
3. **编号按阅读顺序**：文件名以 `01、02、03…` 开头，目录明确其覆盖的原文位置。
4. **先讲、再审查、合格后保存**：只有已完成的文件才提供笔记链接；待讲内容不创建空文件。
5. **原图随正文保存**：有重要原图时在对应正文附近嵌入，放入本目录的 `assets/`，使用相对路径与来源图注；原文没有相关图则明确说明，不杜撰。
6. **停在下一阅读单元前**：用户说“继续”才启动下一单元。

去重章节采用06-1／06-2／06-3子编号，后续07等编号不变；每篇覆盖连续原文主题，不跨章节拼接。

下面编号是当前阅读计划；后续若某核心小节过长，只有明确阅读边界后才细分，并同步调整目录。编号不表示原文的官方章节编号。

## 三、按原文顺序的阅读目录

| 编号 | 笔记／计划标题 | 覆盖的原文位置 | 组织方式 | 进度 |
|---:|---|---|---|---|
| 01 | [数据来源与规模处理](/algorithms/fineweb-01-source) | Web data → Finding the raw data；Processing at scale | 连续铺垫合并 | **已完成** |
| 02 | [什么是好数据](/algorithms/fineweb-02-good-data) | Web data → What is good data? | 核心小节独立 | **已完成** |
| 03 | [消融与评测设计](/algorithms/fineweb-03-ablation) | Web data → Ablations and evaluation setup | 核心小节独立 | **已完成** |
| 04 | [正文提取](/algorithms/fineweb-04-extraction) | The FineWeb recipe → Starting point: text extraction | 核心小节独立 | **已完成** |
| 05 | [基础过滤](/algorithms/fineweb-05-filtering) | The FineWeb recipe → Base filtering | 核心小节独立 | **已完成** |
| 06-1 | [去重目的与MinHash、LSH](/algorithms/fineweb-06-1-minhash) | Deduplicating the data开头；Why deduplicate?；Our deduplication parameters | 核心连续主题独立 | **已完成** |
| 06-2 | [去重范围与单批次实验](/algorithms/fineweb-06-2-dedup-scope) | More deduplication is always better, right?；Taking a step back: individual dump dedup | 连续实验主题独立 | **已完成** |
| 06-3 | [去重效果测量与其他全局方案](/algorithms/fineweb-06-3-dedup-results) | A note on measuring the effect of deduplication；Other (failed) global approaches | 连续测量与对照主题独立 | **已完成** |
| 07 | [额外质量过滤](/algorithms/fineweb-07-quality-filters) | The FineWeb recipe → Additional quality filtering | 核心小节独立 | **已完成** |
| 08 | [最终数据集与对照](/algorithms/fineweb-08-final-dataset) | The FineWeb recipe → The final FineWeb dataset；Comparisons with other web-scale datasets | 主节及其对照子节一起讲 | **已完成** |
| 09 | [教育价值标注](/algorithms/fineweb-09-edu-annotation) | FineWeb-Edu引入 → Annotating for educational quality at scale | 引入铺垫随核心标注小节独立成文 | **已完成** |
| 10 | [教育质量分类器](/algorithms/fineweb-10-edu-classifier) | FineWeb-Edu → Training a classifier | 核心小节独立 | **已完成** |
| 11 | [教育筛选与实验结果](/algorithms/fineweb-11-edu-results) | FineWeb-Edu → Filtering and results；引入部分结果总览曲线随本节讲 | 核心小节独立，结果图集中到对应实验讲解 | **已完成** |
| 12 | [时间批次与合成数据](/algorithms/fineweb-12-crawls-synthetic) | Bonus: CommonCrawl over time → Benchmark performance by crawl；Synthetic data | 相邻补充主题合并，两图／统计机制完整保留 | **已完成** |
| 13 | [总结与后续方向](/algorithms/fineweb-13-summary) | Conclusion and looking forward | 单独收束，不重复整篇正文 | **已完成** |

01～13的全部阅读单元均已讲解、审查并保存；06细分为三篇，共15篇独立Markdown正文，README另计。19张重要原图在对应章节旁保存讲解，10的混淆矩阵另以表保留；没有待讲空文件。完成范围是FineWeb博客原文主线，不代表所有引用论文均已独立精读或全部实验精确复现。

## 四、当前进度与衔接

- 已讲解并保存：原始数据来源、格式与规模口径；DataTrove 的模块化、流式、分片、并发、任务级恢复与统计。
- 02 已讲解并保存：质量的条件、PPL与聚合、小模型代理、多任务与人评的边界；只在该篇标注本次核验范围，01历史记录保持不变。
- 03 已讲解并保存：原始训练配置、单步骤消融、任务与提示、公开分数聚合、统计和复现边界。01、02保持不变。
- 04 已讲解并保存：正文选择、Trafilatura机制、原图与WET/WARC实验、固定版本本地fixture；前三篇保持不变。
- 05 已讲解并保存：来源、语言、MassiveText质量与文档内重复；阈值、单位、代码边界和36T口径。前四篇保持不变。
- 去重章06-1／06-2／06-3已完成：算法、范围实验、重复曝光测量及其他全局方案。06-3保存两张原图，并说明模拟标题／标签差异和未取得材料的边界。
- 07 已讲解并保存：C4规则拆解、Wasserstein与统计候选、三项规则／原图及阈值版本冲突；仅核对代码，不声称复现代理训练。
- 08 已讲解并保存：最终管线与阶段／跨语料原图、版本规模、使用字段和限制；只核验数值与本地合成记录，不声称复现训练。 2026-12-29局部补入原文管线总览图及箭头／版本边界说明。
- 09 已讲解并保存：教师与累加教育量表、原始提示图、数量／截取／提示版本差异、合成标签边界和21项本地代码检查；未运行教师推理或训练。01–08保持不变。
- 10 已讲解并保存：实际BERT/pooler冻结边界、MSE与梯度、训练／token版本、舍入规则、公开矩阵的F1口径和标准库教学验证；未运行真实模型或训练。01–09保持不变。
- 11 已讲解并保存：三张教育筛选原图及逐任务对照、短／长实验口径、token效率与规模／GPU成本、固定数据版本和本地筛选验证；不声称重训或全量统计。01–10保持不变。
- 12 已讲解并保存：批次成绩及合成代理两张原图、两run／末checkpoint统计边界、双轴与代理不可识别性、标准库统计与CLI；未重训或测定真实合成比例。01–11保持不变。
- 13 已讲解并保存：全书主线、质量的目标条件、处理／用途评分／下游验证分层、复现与治理边界、多语言后续及面试收束。本节无独立原图，不重复旧图或新增无关代码。
- **本来源精读已完成，没有下一待讲单元。**只更新本篇与目录，旧01～12及19张原图保留；其他书或论文由用户另行启动。

## 五、重要图表导读

**2026-12-29回查范围**：01～10已保存阅读单元。14张重要原图逐张核对、正文解释与图片相对路径均检查；原有数值、公式、来源和不确定性说明保留，本轮局部补充读图顺序和关键对照。10的混淆矩阵以原始数值表保留并补读表步骤，不伪造架构原图。11现新增三张重要原图及读图、数值和结论边界说明，原图共17张。12新增批次成绩与合成代理两张原图，现共19张，均附读图与结论边界。

每张重要图按“问题→坐标／图例／箭头→关键对照→原理或实验条件→结论及边界”讲解。下表只是定位入口，不把图移到目录、不以图集代替正文。

| 图／表 | 对应笔记与讲解入口 | 阅读重点 |
|---|---|---|
| WET／WARC训练对照 | [04 · 对应解读](/algorithms/fineweb-04-extraction#七原图与公开数据怎样解读) | 同曝光比较路线；分清训练成绩与提取准确率 |
| MinHash概率曲线 | [06 · 对应解读](/algorithms/fineweb-06-1-minhash#七原图参数曲线不是模型成绩) | 固定相似度读匹配概率；虚线不是硬开关 |
| 跨全部批次去重 | [06 · 对应解读](/algorithms/fineweb-06-2-dedup-scope#四实验一跨所有批次去重) | 处理与未处理的差距；不是单条曲线上升 |
| 原移除／保留数据对照 | [06 · 对应解读](/algorithms/fineweb-06-2-dedup-scope#五实验二2013-48的保留池与移除池) | 识别再独立去重的移除池；区分池大小和曝光 |
| 每批独立去重 | [06 · 对应解读](/algorithms/fineweb-06-2-dedup-scope#六实验三独立批次去重) | 本图颜色重新识别；范围／数据组成的实验取舍 |
| 重复曝光模拟 | [06 · 对应解读](/algorithms/fineweb-06-3-dedup-results#四原模拟图与材料不一致) | 堆叠组成不是成绩；保留标题／分组冲突 |
| 额外全局去重方案 | [06 · 对应解读](/algorithms/fineweb-06-3-dedup-results#七原图二额外方案的模型结果) | 相对独立MinHash基线逐方案比较 |
| C4规则与HellaSwag | [07 · 对应解读](/algorithms/fineweb-07-quality-filters#三原图一c4规则的收益与代价) | 单任务成绩＋删除代价；单项和组合分开 |
| 标点行比例直方图 | [07 · 对应解读](/algorithms/fineweb-07-quality-filters#六原图二直方图提供候选阈值) | 分布提出候选；不能直接判定质量 |
| 自定义规则训练对照 | [07 · 对应解读](/algorithms/fineweb-07-quality-filters#八原图三代理训练验证) | 单项／组合与本图baseline；结果不相加 |
| FineWeb管线总览 | [08 · 对应解读](/algorithms/fineweb-08-final-dataset#23-补充原文的重要管线总览图) | 蛇形箭头、阶段职责与版本差异 |
| 处理阶段累计对照 | [08 · 对应解读](/algorithms/fineweb-08-final-dataset#三原图一处理阶段的对照) | 相邻阶段增量不等于规则独立效应 |
| 跨语料训练对照 | [08 · 对应解读](/algorithms/fineweb-08-final-dataset#六原图二跨语料比较) | 有限语料／预算比较；PNG与JSON口径分开 |
| 教育标注提示 | [09 · 对应解读](/algorithms/fineweb-09-edu-annotation#四累加量表与原始提示) | 任务定义→五层标准→输出格式；不是性能图 |
| 重要表：混淆矩阵 | [10 · 对应解读](/algorithms/fineweb-10-edu-classifier#九f1口径与公开矩阵核验) | 方向、类别支持量、等级错误与四区域合并 |
| 教育筛选短实验 | [11 · 阈值取舍](/algorithms/fineweb-11-edu-results#三原图一短实验的阈值取舍) | MMLU静态图与七任务JSON；单批短实验边界 |
| 教育筛选350B对照 | [11 · 长实验](/algorithms/fineweb-11-edu-results#五原图二350b跨语料与逐任务结果) | 同预算逐任务；百分点与相对改善分开 |
| 教育数据训练曲线 | [11 · 曲线及效率](/algorithms/fineweb-11-edu-results#六原图三曲线与token效率) | aggregate与MMLU不混读；首次交点不等于总成本 |
| 批次模型成绩 | [12 · 批次比较](/algorithms/fineweb-12-crawls-synthetic#三原图一逐抓取批次的模型成绩) | 两run末checkpoint均值；非连续训练曲线或等距日期 |
| 合成用语代理 | [12 · 双轴与代理](/algorithms/fineweb-12-crawls-synthetic#六原图二合成用语代理的双轴图) | 词频非生成比例；复用成绩非独立因果证据 |

01、02、03、05、10的对应原文小节没有独立机制／实验图；05已有补充阈值表，10已有混淆矩阵，因此不为配图引入无关图。原网页封面及标题区展示不作为本轮机制／实验结论的依据。FineWeb-Edu总览曲线与Filtering and results的两张图已在11保存并讲解；时间批次／合成数据两图现已在12保存讲解；13完成方法论收束，没有独立原图，不增加重复图集。

## 六、原文与返回入口

- [FineWeb 原文](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1)
- [原文源文件与章节顺序](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/main/src/index.html)
- [大模型学习笔记总览](/algorithms/llm-notes-overview)
- [2.1 预训练：基座模型是怎么来的](/algorithms/pretraining)
