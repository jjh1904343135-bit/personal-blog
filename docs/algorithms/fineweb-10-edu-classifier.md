---
title: FineWeb 10：教育质量分类器
description: 用合成标签训练一个便宜的分类器，给预训练网页的教育质量打分。
date: 2026-12-29
category: 算法
tags:
  - 精读
  - FineWeb-Edu
  - 回归
  - 教师学生
  - MSE
  - F1
readingTime: 约 33 分钟
---

# FineWeb 10：教育质量分类器

> **原文位置**：FineWeb-Edu → Training a classifier；10为阅读编号，不是官方章节号。
> **范围**：教师标签迁移、实际网络与冻结边界、MSE和梯度、训练版本、token观察范围、分数离散化、F1核验、代码与方案比较。筛选规模、阈值对照及训练结果留到11。
> **核验日期**：2026-12-29（Asia/Shanghai）；实时读取原文、固定revision模型配置／代码／卡片、Arctic基础模型和论文、对应BERT实现、DCLM论文v4。实际运行标准库教学代码及公开矩阵计算；未下载教师／分类器权重、未运行真实BERT训练或推理，未执行上传。
> **上一篇**：[09 · 教育价值标注](/algorithms/fineweb-09-edu-annotation)。
> **目录**：[FineWeb阅读目录](/algorithms/fineweb-index) · [大模型学习笔记总览](/algorithms/llm-notes-overview)。

## 阅读导航

- [全景与迁移目标](#一这一节大概是干什么的)
- [回归、离散化与分类](#二为什么分类器用回归)
- [CLS、pooler与参数量](#三实际网络和冻结边界)
- [冻结表示与可训练映射](#四前向公式逐个拆解)
- [为什么学到标签规律](#五mse梯度与手算)
- [配置与checkpoint选择](#六训练流程与版本口径)
- [字符与token截断](#七教师与学生的观察范围)
- [舍入边界](#八离散化和整数阈值)
- [82%的证据边界](#九f1口径与公开矩阵核验)
- [教学实验和使用边界](#十可运行代码与cli)
- [拟合与下游收益](#十一替代方案与后续研究)
- [面试与收束](#十二面试答案与下一篇)
- [一手来源](#参考资料)

---

## 一、这一节大概是干什么的？

**类别：合成标签监督学习、教师—学生迁移，以及预训练数据的质量评分。**

09已经讲清Llama-3-70B-Instruct怎样按教育量表给网页打0～5分。问题是：如果给全部FineWeb网页都运行大教师，成本很高。本节把少量教师评分迁移给便宜的预测模型，以扩展到更多网页。[^blog]

```text
教师：理解教育量表，对一批网页产生0～5标签              ← 09
  ↓ (网页text, 教师score)
学生：Arctic基础模型＋可训练pooler和标量输出
  ↓ 连续分数 → 离散化 → 保留决策的解释                  ← 本节
大规模筛选、阈值取舍与目标模型训练评测                  ← 11
```

作者使用Snowflake/snowflake-arctic-embed-m，接单标量回归输出，冻结embeddings和encoder。它不生成理由，而是前向输出一个数字。[^blog][^config][^train]

主要贡献是把昂贵语义评分变成低成本可扩展的预测；局限是学生学习教师标签规律，不自动得到客观教育真值。本节中的梯度和参数量是基于公开结构的教学拆解，不能冒充作者的额外消融。

例如，教师把某篇教程标为3，学生输入网页文本后输出2.73，再按既定规则转成等级。学生没有重演教师的完整理由，更不等于核验了全部知识。

本节原文**没有独立架构图或实验图**；因此不伪造原图、不重复09的提示图，也不提前借用11的最终收益图。以下文本结构图明确是教学组织；第九节保留与机制直接相关的公开混淆矩阵。

## 二、为什么分类器用回归？

### 2.1 三个环节分别回答不同问题

1. **回归**：预测一个实数分数，如2.73。
2. **离散化**：将分数转换为0～5整数等级，如2.73→3。
3. **二分类**：按照整数等级是否达到阈值，判断是否属于教育内容。

所以**训练做分数回归，最终用途是筛选分类**。`AutoModelForSequenceClassification`是支持多种任务的接口，不等于必须使用交叉熵。发布配置为`problem_type="regression"`，脚本设置`num_labels=1`且标签为浮点数；对应BERT实现进入MSE分支。[^config][^train][^bert]

例如，不能对单输出logit做softmax来“得到六类概率”；模型并没有六个类别输出。

### 2.2 与替代方案的实质比较

下表为方法分析，不是FineWeb提供的完整对照实验：

| 方案 | 表达什么 | 取舍 |
|---|---|---|
| 标量回归＋MSE | 连续分数，数值上惩罚大误差 | 将等级间距近似作为数值距离；输出可能越界 |
| 六分类＋交叉熵 | 六类别概率 | 普通交叉熵本身不表达相邻错误与远距离错误的等级关系 |
| 直接二分类 | 是否达到保留标准 | 丢失0～5的细粒度信息，对其他阈值不灵活 |
| 序数建模 | 等级顺序或跨越等级边界 | 更贴近有序标签，但需要额外建模、约束及验证 |

例子：预测1而标签2，与预测1而标签5，在MSE中受到不同惩罚；普通六分类交叉熵对真实类别概率的惩罚不自动利用这种数字距离。

09已经说明量表没有被证明等距。**使用MSE是建模近似，不是证明“教育价值可以等距离测量”。**

## 三、实际网络和冻结边界

### 3.1 公开配置与真实路径

发布配置及BERT结构：[^config][^bert]

| 项目 | 数值／类型 |
|---|---|
| 模型类 | BertForSequenceClassification |
| 隐藏维度 | 768 |
| encoder层数 | 12 |
| 注意力头数 | 12 |
| 最大位置数 | 512 |
| 输出 | 单标量回归 |

```text
网页text
  → tokenizer：token IDs、截断、padding、attention mask
  → 冻结的BERT embeddings与encoder
  → 第一个token（[CLS]）的最终隐藏状态
  → BERT pooler：Dense → tanh（可训练）
  → 标量线性层（可训练）
  → 原始连续分数
```

例如长度不同的两个网页组成批次，padding用于对齐，attention mask告诉模型哪些位置是有效输入；不能把padding当作正文。

### 3.2 不要混用检索embedding接口

Arctic基础模型卡的检索示例使用CLS、归一化、查询前缀，并且示例可关闭pooling layer。FineWeb脚本直接使用网页`text`和BERT序列预测接口。[^arctic][^train]

因此不能擅自加检索查询前缀、换成mean pooling或L2归一化后声称完全复现相同评分器。这里的“embedding model”描述基础模型来源，不代表FineWeb使用了所有检索预处理。

### 3.3 代码到底冻结了什么？

公开脚本只有以下冻结循环：[^train]

```python
for param in model.bert.embeddings.parameters():
    param.requires_grad = False
for param in model.bert.encoder.parameters():
    param.requires_grad = False
```

`model.bert.pooler`与最终`classifier`未被冻结。结合BERT定义，pooler为768→768的Dense加tanh，classifier为768→1的Linear。[^bert]

可训练参数量按该结构计算：

\[
(768\times768+768)+(768+1)=591{,}361
\]

逐项：pooler权重589,824，pooler偏置768，最终权重768，最终偏置1。若只训练最后线性层，则只有769个参数；公开冻结代码不是这种情况。这里按结构推导，没有下载权重逐张量统计。

FineWeb论文使用“linear regression on top of embedding model”概括，但在实现级讲解中，不能丢掉仍可训练的非线性pooler。[^paper]

### 3.4 冻结与运行模式不能混为一谈

冻结能减少待更新参数、相应优化器状态和反向计算，但**不消除每篇网页的encoder前向**。

`requires_grad=False`控制参数梯度，`model.eval()`控制dropout等行为。配置中classifier dropout为0、hidden dropout为0，但attention dropout仍为0.1；仅冻结权重不保证训练时表示完全确定。[^config]

例如，同一文本的权重不变，在启用随机dropout时仍可能产生不同表示。若要预缓存特征，必须明确eval模式、截断、数据处理和与历史训练方式的差异；公开脚本没有直接实现预缓存。推理时显式eval是清晰的工程实践，而非声称原作者一直使用某个未恢复的运行状态。

## 四、前向公式逐个拆解

以下是公开网络在评估模式下的教学形式化，省去训练模式的随机dropout：

\[
u_i=E_\phi(x_i)_{\mathrm{CLS}}\in\mathbb R^d
\]

\[
p_i=\tanh(Au_i+a)
\]

\[
s_i=w^\top p_i+b
\]

| 符号 | 含义／形状 | 作用与训练状态 |
|---|---|---|
| \(i\) | 样本编号 | 区分网页 |
| \(x_i\) | tokenizer与截断后的输入及相应mask | 不保证整页均可见 |
| \(E_\phi\) | embeddings＋encoder，参数\(\phi\) | 冻结文本表示主体 |
| CLS | 第一个token的最终隐藏状态 | 本接口的聚合起点 |
| \(d\) | 768 | 隐藏维度 |
| \(u_i\) | \(\mathbb R^d\) | 冻结主体输出 |
| \(A\) | \(\mathbb R^{d\times d}\) | pooler权重，可训练 |
| \(a\) | \(\mathbb R^d\) | pooler偏置，可训练 |
| tanh | 逐元素非线性 | 不等于mean pooling |
| \(p_i\) | \(\mathbb R^d\) | pooler输出，随训练参数变化 |
| \(w\) | \(\mathbb R^d\) | 标量头权重，可训练 |
| \(b\) | 标量 | 标量头偏置，可训练 |
| \(s_i\) | 原始实数分数 | 无需已经落在0～5 |

**最终层对\(p_i\)线性，但整个可训练映射对\(u_i\)不只是线性。**

例子：tanh将每个pooler分量限制到(-1,1)，但任意权重和偏置的线性组合仍可能得到5.4或-0.2。因此后处理范围不等于原始输出范围；这里没有限制评分为0～5的最终sigmoid。

## 五、MSE、梯度与手算

### 5.1 损失的本质

公开单输出BERT回归分支使用MSE：[^bert]

\[
\mathcal L=\frac1B\sum_{i=1}^B(s_i-y_i)^2
\]

- \(\mathcal L\)：当前批次均方误差。
- \(B\)：批次样本数，正整数。
- \(s_i\)：学生连续预测。
- \(y_i\)：教师0～5标签。
- 平方：偏差越大，惩罚越强。
- \(1/B\)：批次平均，不是除以标签类别数。

例子：2预测成3的误差平方为1，0预测成5为25。模型因此把较大的数值偏差看得更重，但这仍是对有序量表的数值近似。

### 5.2 梯度怎样穿过pooler？

对第四节的确定性前向，令：

\[
\delta_i=\frac{2(s_i-y_i)}B
\]

\[
\nabla_w\mathcal L=\sum_i\delta_i p_i,
\qquad\nabla_b\mathcal L=\sum_i\delta_i
\]

进一步令：

\[
q_i=\delta_i\,w\odot(1-p_i^2)
\]

\[
\nabla_A\mathcal L=\sum_iq_i u_i^\top,
\qquad\nabla_a\mathcal L=\sum_iq_i
\]

逐项解释：\(\delta_i\)是损失对分数的导数；\(\odot\)是逐元素乘法；\(p_i^2\)逐元素平方；\(1-p_i^2\)是tanh导数；\(q_i\)是传到pooler变换前的向量梯度；\(q_i u_i^\top\)为外积，形状\(d\times d\)，与\(A\)一致。公式使用同一次前向的旧参数，不能边改\(w\)边算该步的pooler梯度。

SGD教学更新：

\[
\theta\leftarrow\theta-\eta\nabla_\theta\mathcal L
\]

\(\theta\)代表本处可训练参数，\(\eta\)为学习率；冻结\(\phi\)不更新。真实Trainer优化器不等同于本节手写SGD，不能把教学更新当成已经恢复的完整历史优化配置。

### 5.3 手算：固定pooler输出，只更新最后层

取教学特征与参数：

\[
p=(0.5,0.5),\quad w=(2,2),\quad b=0.6,\quad y=3
\]

\[
s=2\times0.5+2\times0.5+0.6=2.6,
\qquad\mathcal L=(2.6-3)^2=0.16
\]

单样本\(B=1\)，所以\(\delta=-0.8\)、\(\nabla_w=(-0.4,-0.4)\)、\(\nabla_b=-0.8\)。取**教学学习率0.1，不是原文学习率**：

\[
w'=(2.04,2.04),\quad b'=0.68
\]

\[
s'=2.04\times0.5+2.04\times0.5+0.68=2.72
\]

\[
\mathcal L'=(2.72-3)^2=0.0784<0.16
\]

这次更新把分数拉向标签。此例仅手算最终层；第十节代码额外验证pooler完整梯度，不能把本例固定\(p\)误解为真实脚本冻结了pooler。

### 5.4 教师噪声与条件均值

这是平方损失的教学推导，不是FineWeb额外实验。在标签平方可积、预测函数不受限制的理想条件下：

\[
\mathbb E[(s-y)^2\mid u]
=s^2-2s\,\mathbb E[y\mid u]+\mathbb E[y^2\mid u]
\]

对标量\(s\)求导并令其为0：

\[
2(s-\mathbb E[y\mid u])=0
\quad\Rightarrow\quad s^*(u)=\mathbb E[y\mid u]
\]

\(u\)为给定表示，\(s^*(u)\)是理想最优预测，\(\mathbb E[\cdot\mid u]\)为条件期望。实际网络受到容量、输入和训练限制，不保证达到该最优。

例子：不可区分的输入一半标签1、一半标签5，条件均值3，平方误差均值4。学生输出3不意味着证实样本都具有“3分教育价值”。**拟合教师标签分布，不等于修正教师偏差。**本方法使用标签监督，不是教师logit分布KL蒸馏，也没有监督学生生成原始评分理由。

## 六、训练流程与版本口径

### 6.1 数量必须分来源

| 来源 | 训练／验证叙述 | 核验边界 |
|---|---|---|
| FineWeb博客 | 450,000／45,000 | 博客Training a classifier段 |
| FineWeb论文v2，2024-10-31 | 410,000／50,000 | 同版本的总标注460,000 |
| 固定模型卡 | 450,000；报告hold-out 46,867 | 卡片训练叙述与分类报告 |
| 公开训练脚本 | 加载数据按90%／10%分层切分 | 不由此恢复历史数据总量 |

以上均来自对应材料。[^blog][^paper][^card][^train]09的数据卡列467,424条，也不能无提示地与450,000训练及46,867验证合成一套已恢复实验。没有足够日志解释数量差异，本节不猜原因。

### 6.2 可确认的训练机制

固定模型仓库脚本：[^train]

- 将标签裁剪到0～5、cast为`ClassLabel`以支持分层切分。
- `train_test_split(train_size=0.9, seed=42, stratify_by_column="score")`。
- 输入使用`text`，不是教师完整prompt；tokenizer设置truncation。
- 标签转为浮点；`num_labels=1`，走回归损失。
- 用`DataCollatorWithPadding`做批次动态padding。
- 冻结embeddings和encoder。
- 学习率\(3\times10^{-4}=0.0003\)，20 epoch。
- 每1000 step评估／保存，每100 step日志；训练seed为0。
- 每设备训练batch size 256，评估128；bf16。
- `load_best_model_at_end=True`，`metric_for_best_model="f1_macro"`。

例子：分层切分按score分组保持大致比例；`ClassLabel`用于数据切分，不意味着模型就使用六分类交叉熵。

### 6.3 选checkpoint的F1是什么？

脚本对连续预测先舍入、裁剪，再按0～5类别计算`average="macro"`，返回`f1_macro`。因此公开脚本是按**六类macro-F1**选最佳checkpoint，不能改写成“按阈值3的正类F1挑最佳模型”。[^train]

例如一个checkpoint六类macro-F1更高，不保证保留边界上的二分类F1也最高。选模型指标、最终筛选决策和下游训练效用是不同环节。

### 6.4 两份代码也不是完全相同的历史环境

模型仓库固定revision的脚本与GitHub固定提交在tokenizer最大长度设置及Trainer参数上存在差异：前者直接加载tokenizer，使用`evaluation_strategy`；GitHub版本显式限制到`min(max_position_embeddings,512)`，使用`eval_strategy`并有其他配置。[^train][^github]

发布tokenizer最大长度为512，模型配置也为512。[^tokenizer][^config]不能把两份脚本随意拼接并称为精确原始环境。这里检查的Transformers v4.40.1源码与模型配置所标版本对应，不是证明已恢复全部安装依赖。

### 6.5 分层不是去泄漏或跨分布验证

分层能帮助保留少数等级，但不能自动防止同模板／近重复文本跨集合，也不能验证跨域名、时间批次或语言变化。

例子：同一个网站模板的两篇文章随机进入训练和验证，可能让模型利用共享格式。本节只指出验证风险，不声称已发现原实验泄漏。真正部署应另做分组或跨分布检查。

## 七、教师与学生的观察范围

09已讲教师按字符截取的材料差异；本节学生按token截断。发布tokenizer为右侧截断、最大长度512。[^tokenizer]

512是总token序列上限，包含特殊token，不是512个字符、词或完整页面。单段BERT输入通常包含CLS和SEP；具体正文长度应以实际tokenizer结果为准。

例子：网页开头是作者介绍，后面才有教程。教师字符前缀可能包含教程的一部分，学生token截断却未包含；也可能反过来。于是系统可能用学生可见片段拟合另一观察范围生成的标签。

**输入—标签观察范围不一致**会限制预测，不一定只因学生参数少。把完整`text`交给tokenizer不代表完整网页都进入encoder。多窗口评分或重新对齐标注是可研究的改进，但本节不把它说成原方法已使用的机制。

## 八、离散化和整数阈值

### 8.1 分数到等级，再到分类

公开推理代码采用：[^card][^run]

```python
int_score = int(round(max(0, min(score, 5))))
```

教学形式化：

\[
r(s)=\operatorname{round}(\operatorname{clip}(s,0,5))
\]

\[
\hat z=\mathbf1[r(s)\ge3]
\]

- \(s\)：有限的原始连续分数。
- clip：裁剪到0～5。
- round：舍入到整数，本处固定Python／NumPy最近偶数规则。
- \(r(s)\)：整数分数。
- \(\hat z\)：预测二分类，教育内容为1。
- \(\mathbf1\)：条件指示函数。

训练指标代码是先NumPy舍入再裁剪；推理示例先裁剪再Python舍入。对这里的有限实数及整数边界，得到相同等级；NaN／无穷值等应显式处理，本节教学代码拒绝它们，不声称原脚本都已处理。

### 8.2 手算边界

| 原始分数 | 整数分数 | 按整数分数≥3 |
|---:|---:|---|
| -1 | 0 | 不保留 |
| 2.49 | 2 | 不保留 |
| 2.50 | 2 | 不保留：半整数取最近偶数 |
| 2.5001 | 3 | 保留 |
| 2.90 | 3 | 保留 |
| 3.50 | 4 | 保留 |
| 6 | 5 | 保留 |

**整数阈值3不等于原始分数阈值3。**例如2.9已经舍入成3。此处讲分类器解释；不同保留阈值、数据规模和目标模型成绩放在11。

## 九、F1口径与公开矩阵核验

### 9.1 公式先说清楚

以教育内容为正类：

\[
\mathrm{Precision}_+=\frac{TP}{TP+FP},\qquad
\mathrm{Recall}_+=\frac{TP}{TP+FN}
\]

\[
F1_+=\frac{2TP}{2TP+FP+FN}
\]

- TP：教师正、学生正。
- FP：教师负、学生正。
- FN：教师正、学生负。
- TN：教师负、学生负。
- 正负参考来自教师标签，不是客观教育真值。

二类macro-F1：

\[
F1_{\mathrm{macro,2}}=\frac{F1_++F1_-}{2},
\qquad F1_-=\frac{2TN}{2TN+FP+FN}
\]

六类macro-F1是六个等级各自F1的算术平均，不是二类macro；accuracy是全部预测正确的比例，不是F1。公式假设分母非零，教学代码在零分母时约定返回0。

### 9.2 保留公开六类矩阵

来自固定模型卡；**行是教师标签，列是学生离散预测**：[^card]

| 教师\学生 | 0 | 1 | 2 | 3 | 4 | 5 | 行总数 |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | 2791 | 2858 | 45 | 0 | 0 | 0 | 5694 |
| 1 | 919 | 22343 | 3180 | 69 | 1 | 0 | 26512 |
| 2 | 3 | 3225 | 6330 | 757 | 7 | 0 | 10322 |
| 3 | 1 | 66 | 1473 | 1694 | 173 | 0 | 3407 |
| 4 | 0 | 4 | 98 | 420 | 283 | 2 | 807 |
| 5 | 0 | 0 | 18 | 85 | 21 | 1 | 125 |

**读表顺序（2026-12-29补充核验）**：先读行／列方向，再看每行总数与对角线，随后检查相邻等级错误和远距离错误；最后才按阈值合并区域。3～5组成的右下块都计入二分类TP，不只计对角线：例如教师4、学生3虽然等级不一致，仍是二分类正类判断一致。各行样本量差异很大，不能由总体指标推断5分等级可靠。参考标签来自教师，所以本表首先度量学生与教师的一致性。

总数46,867。将0～2归为负类、3～5归为正类：

| 教师\学生 | 负 | 正 |
|---|---:|---:|
| 负 | TN=41,694 | FP=834 |
| 正 | FN=1,660 | TP=2,679 |

例如FP来自前三行后三列：\(69+1+757+7=834\)。TP来自右下3×3块；不能只把3、4、5的对角线相加，因为正类内部错等级仍是二分类TP。

### 9.3 正类F1手算与其他指标

\[
F1_+=\frac{2\times2679}{2\times2679+834+1660}
=\frac{5358}{7852}\approx68.24\%
\]

\[
F1_-=\frac{2\times41694}{2\times41694+834+1660}
\approx97.10\%
\]

\[
F1_{\mathrm{macro,2}}\approx82.67\%
\]

同一矩阵得到六类macro-F1约49.60%，六类accuracy为\(33442/46867\approx71.36\%\)。计算已实际运行，见第十节。

### 9.4 不能把原文82%升级为已复现正类F1

博客和模型卡文字报告阈值3的F1为82%，没有明确平均方式。[^blog][^card]二类macro-F1重算接近这一量级，但不能据此确认报告所用平均方式、checkpoint与评估集合完全一致。

可靠写法：**原文报告82%；公开矩阵在上述合并规则下正类F1为68.24%、二类macro-F1为82.67%；口径尚未完全对齐。**

不能写“82%的网页判断正确”或“已复现正类F1=82%”。更不能把教师一致性解释为客观教育准确率。

### 9.5 少数等级与教师一致性的边界

教师标签5仅125条，其中预测5正确的只有1条；该等级召回率\(1/125=0.8\%\)。这不是总体高分判断可靠的证据。

类别不平衡、教师噪声、表示或优化都可能影响结果；矩阵不能证明哪个是主因。模型卡将误差与标注噪声联系起来，属于作者解释，不是本节已完成的因果验证。

另外，六类选择指标与最终二分类决策不一致，可能导致不同模型偏好。部署应同时看每类、边界和目标任务，不只看一个平均数。

## 十、可运行代码与CLI

### 10.1 实验到底验证什么？

以下是**纯标准库、二维教学实验**，不是作者训练脚本：

- 输入表示固定，模拟冻结encoder的输出；无BERT、无dropout。
- 训练Dense→tanh的pooler及标量头，验证第四／五节的确定性公式。
- 对9个参数做中心有限差分检查，验证链式梯度。
- 运行300步教学SGD，只证明该小例子损失下降。
- 检查8个舍入案例、3个非有限值；重算公开矩阵。

有限差分原理是\(\partial\mathcal L/\partial\theta_j\approx[\mathcal L(\theta_j+\epsilon)-\mathcal L(\theta_j-\epsilon)]/(2\epsilon)\)，其中\(\theta_j\)是一项标量参数、\(\epsilon=10^{-6}\)是小扰动；其他参数保持不变。这是解析梯度的数值检查，不是训练真实网络。

### 10.2 完整教学代码

保存为`classifier_demo.py`：

```python
"""标准库教学实验：2维pooler/标量回归头、MSE梯度及指标；没有真实模型。"""
import copy
import math

CM = [
    [2791, 2858, 45, 0, 0, 0],
    [919, 22343, 3180, 69, 1, 0],
    [3, 3225, 6330, 757, 7, 0],
    [1, 66, 1473, 1694, 173, 0],
    [0, 4, 98, 420, 283, 2],
    [0, 0, 18, 85, 21, 1],
]


def int_score(score):
    if not math.isfinite(score):
        raise ValueError("score must be finite")
    return int(round(max(0.0, min(score, 5.0))))


def f1(tp, fp, fn):
    denom = 2 * tp + fp + fn
    return 2 * tp / denom if denom else 0.0


def metrics(cm):
    # 行是真标签，列是预测标签；3及以上为正。
    tp = sum(cm[i][j] for i in range(3, 6) for j in range(3, 6))
    fp = sum(cm[i][j] for i in range(3) for j in range(3, 6))
    fn = sum(cm[i][j] for i in range(3, 6) for j in range(3))
    tn = sum(cm[i][j] for i in range(3) for j in range(3))
    class_f1 = []
    for k in range(6):
        t = cm[k][k]
        p = sum(row[k] for row in cm) - t
        n = sum(cm[k]) - t
        class_f1.append(f1(t, p, n))
    return {"tp": tp, "fp": fp, "fn": fn, "tn": tn,
            "positive_f1": f1(tp, fp, fn),
            "binary_macro_f1": (f1(tp, fp, fn) + f1(tn, fn, fp)) / 2,
            "six_class_macro_f1": sum(class_f1) / 6,
            "six_class_accuracy": sum(cm[k][k] for k in range(6)) / (tp+fp+fn+tn)}


def forward(theta, u):
    p = [math.tanh(sum(a * b for a, b in zip(row, u)) + bias)
         for row, bias in zip(theta["A"], theta["a"])]
    return p, sum(w * h for w, h in zip(theta["w"], p)) + theta["b"]


def loss_and_grad(theta, data):
    d, n = len(theta["w"]), len(data)
    if n == 0:
        raise ValueError("empty data")
    g = {"A": [[0.0]*d for _ in range(d)], "a": [0.0]*d,
         "w": [0.0]*d, "b": 0.0}
    loss = 0.0
    for u, y in data:
        p, s = forward(theta, u)
        loss += (s-y)**2 / n
        delta = 2 * (s-y) / n
        g["b"] += delta
        for j in range(d):
            g["w"][j] += delta * p[j]
            q = delta * theta["w"][j] * (1-p[j]**2)
            g["a"][j] += q
            for k in range(d):
                g["A"][j][k] += q * u[k]
    return loss, g


def paths(d):
    return [("b",)] + [(k, j) for k in ("a", "w") for j in range(d)] + [
        ("A", j, k) for j in range(d) for k in range(d)]


def get(obj, path):
    for key in path:
        obj = obj[key]
    return obj


def set_value(obj, path, value):
    for key in path[:-1]:
        obj = obj[key]
    obj[path[-1]] = value


def main():
    theta = {"A": [[0.2, 0.0], [0.0, 0.2]], "a": [0.0, 0.0],
             "w": [0.5, -0.5], "b": 1.0}
    data = [([1.0, 0.0], 3.0), ([0.0, 1.0], 1.0), ([1.0, 1.0], 2.0)]
    start, g = loss_and_grad(theta, data)
    eps = 1e-6
    for path in paths(2):
        plus, minus = copy.deepcopy(theta), copy.deepcopy(theta)
        v = get(theta, path)
        set_value(plus, path, v+eps)
        set_value(minus, path, v-eps)
        numerical = (loss_and_grad(plus, data)[0]-loss_and_grad(minus, data)[0])/(2*eps)
        assert math.isclose(numerical, get(g, path), rel_tol=1e-5, abs_tol=1e-6)
    frozen_inputs = copy.deepcopy(data)
    for _ in range(300):
        _, g = loss_and_grad(theta, data)
        for path in paths(2):
            set_value(theta, path, get(theta, path)-0.05*get(g, path))
    end, _ = loss_and_grad(theta, data)
    assert end < start and data == frozen_inputs
    # 此处测试Python舍入：恰好半整数时取最近偶数。
    for raw, expected in [(-1, 0), (0, 0), (2.49, 2), (2.5, 2),
                          (2.5001, 3), (2.9, 3), (3.5, 4), (6, 5)]:
        assert int_score(raw) == expected
    for raw in [math.nan, math.inf, -math.inf]:
        try:
            int_score(raw)
        except ValueError:
            pass
        else:
            raise AssertionError("non-finite value accepted")
    m = metrics(CM)
    assert [m[k] for k in ("tp", "fp", "fn", "tn")] == [2679, 834, 1660, 41694]
    assert sum(map(sum, CM)) == 46867
    assert f1(0, 0, 0) == 0.0
    assert math.isclose(0.4**2, 0.16)
    assert math.isclose((2.04*0.5+2.04*0.5+0.68-3)**2, 0.0784)
    print("9 gradient checks; 300 toy SGD steps; 11 rounding/error checks passed")
    print(f"toy MSE: {start:.6f} -> {end:.6f}; no BERT or real training")
    for k, v in m.items():
        print(f"{k}: {v:.8f}" if isinstance(v, float) else f"{k}: {v}")


if __name__ == "__main__":
    main()
```

### 10.3 CLI与实际结果

将上述代码保存在任意临时目录后，只需：

```bash
python3 classifier_demo.py
```

本次实际运行：

```text
9 gradient checks; 300 toy SGD steps; 11 rounding/error checks passed
toy MSE: 1.541576 -> 0.000004; no BERT or real training
tp: 2679
fp: 834
fn: 1660
tn: 41694
positive_f1: 0.68237392
binary_macro_f1: 0.82666704
six_class_macro_f1: 0.49598268
six_class_accuracy: 0.71355111
```

同时检查数据表示未被教学训练改变，矩阵总数、零分母约定与手算数值。梯度验证和300步训练不能证明真实分类器效果，也不能验证教师标签有效性。

### 10.4 真实模型的接口示例：未执行

下面是基于固定模型与已核对接口的示例，**未下载权重、未在本环境运行**，不是完整历史依赖锁定文件。执行会下载模型，需要自行准备兼容的PyTorch／Transformers环境和资源。

```python
import torch
from transformers import AutoTokenizer, AutoModelForSequenceClassification

model_id = "HuggingFaceFW/fineweb-edu-classifier"
revision = "284663cbb2dabf9bda30d8f8cc49601251ee1631"
tokenizer = AutoTokenizer.from_pretrained(model_id, revision=revision)
model = AutoModelForSequenceClassification.from_pretrained(model_id, revision=revision)
model.eval()

texts = ["A short tutorial explaining fractions."]
inputs = tokenizer(texts, return_tensors="pt", padding=True,
                   truncation=True, max_length=512)
with torch.no_grad():
    scores = model(**inputs).logits.squeeze(-1).float().cpu().tolist()
print(scores)
```

`eval()`与`no_grad()`职责不同；`squeeze(-1)`保留batch维，避免batch size 1时无条件squeeze造成标量形状变化。这里不伪造真实输出数值，不加入检索前缀或归一化。

公开训练CLI入口确实包含`--base_model_name`、`--dataset_name`、`--target_column`和`--checkpoint_dir`；但直接运行需要大模型／数据下载、bf16与依赖条件，不能当作无需准备的标准库示例。GitHub推理脚本含上传逻辑及配置问题，不原样执行，也不为验证讲解而上传任何内容。[^train][^github]

## 十一、替代方案与后续研究

### 11.1 为什么不是换更大模型就一定更好？

本节方法可类比以合成标签训练任务专用学生，但不是教师全部能力的压缩。一个拟合分数更好的模型，也可能依赖教师偏差或格式捷径。

应分开评估：标签一致性、边界与保留率、评分成本、跨来源稳定性、筛选数据对目标训练任务的收益。例子：学生更会识别“像教材”的格式，但新数据中这种格式含有错误内容，它的拟合指标不保证实际收益。

### 11.2 DCLM的一手对照提醒

本次读取*DataComp-LM: In search of the next generation of training sets* **v4，2025-04-21**。它比较多种模型化质量筛选方法，并在1B-1x的Table 4设置下报告fastText方案优于该表若干更复杂的筛选方法；其正样本来源、筛选目标及训练协议不同于FineWeb-Edu。[^dclm]

它不是Arctic与fastText的同条件直接排名，不能据此说fastText一定胜过本节模型。相关启示是：**评分器复杂度或标签拟合，不等于筛选数据的下游价值；需在明确计算预算和目标任务下验证。**

例如，廉价词／短语特征在某种正样本定义下能筛出有效训练数据，但换成教育量表或其他语言时未必适用。这里不另开整篇DCLM精读，不借其结果证明本节82%口径。

### 11.3 当前核验与最新研究的边界

09核对的2025年FineWeb2及多语言质量治理提醒，继续适用于目标分布验证；这里只链接引用，不重复整篇背景。见[09 · 用途与后续研究](/algorithms/fineweb-09-edu-annotation#九标签有效性用途与后续研究)。

本次调用网页搜索，但未获得可用检索结果，随后直接读取指定一手材料和当前仓库。这里是已核对的相关后续研究，**不宣称穷尽截至2026-12-29的全部最新数据选择论文**，也不把2024发布的基础模型宣称为当前唯一最先进方案。

## 十二、面试答案与下一篇

### 问：FineWeb-Edu分类器怎么训练？

> 它使用Llama 3产生的0～5教育标签监督基于Arctic Embed的小模型。实现采用BERT序列预测接口、单标量输出和MSE回归，冻结embeddings与encoder，但公开脚本没有冻结pooler，因此不只是固定向量上训练最后一个线性层。预测后裁剪、舍入，再用整数阈值做筛选。教师标签是监督参考，不是客观教育真值；训练／验证规模要按材料版本分别说明。

### 问：冻结encoder为什么更便宜？

> 冻结减少需要更新的参数、对应反向计算和优化器状态，但每个样本仍需encoder前向。冻结不等于eval，dropout行为需另处理；缓存特征也需要明确模式、截断和预处理，不能未经验证就认为等价于公开训练方式。

### 问：为什么不用交叉熵？

> 回归保留分数的数值顺序，MSE更重惩罚大跨度误差，但把有序标签间距近似为数值距离。六分类能输出类别概率，但普通交叉熵不自动表达等级距离；二分类更贴近保留决策，却丢失细粒度信息。应按最终用途和实验取舍，不由接口名称决定损失。

### 问：82% F1是什么意思？

> 必须问清正类F1、二类macro-F1还是六类macro-F1，以及谁提供参考标签。原文报告阈值3的F1为82%，未明确平均方式。公开矩阵按3及以上为正类重算，正类F1约68.24%、二类macro-F1约82.67%，不能把82%说成网页判断准确率，更不能当作客观教育准确率。公开脚本选checkpoint用的还是六类macro-F1。

### 问：怎样判断值得部署？

> 不只看拟合教师，还要核对教师与学生观察范围、每类与边界表现、跨分布稳定性、推理成本及筛选后的训练收益。语言或任务改变时需重新验证标准；Agent工具轨迹需要任务结果和执行质量等专门信号，不能直接套基础教学量表。

### 本节收束

**这是一个冻结主体表示、训练pooler与标量回归头、离散化后做筛选的教师标签迁移系统；训练损失、模型选择指标、最终决策及下游收益必须分开理解。**

下一单元：**11 · 教育筛选与实验结果**（Filtering and results）。下一次“继续”才讲，不提前创建正文或空文件。

## 参考资料

[^blog]: [FineWeb原文](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1)，本节Training a classifier；2026-12-29实时读取[源HTML](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/raw/main/src/index.html)。该小节没有独立图，数据集筛选结果图留到11。
[^config]: [分类器config：固定revision](https://huggingface.co/HuggingFaceFW/fineweb-edu-classifier/blob/284663cbb2dabf9bda30d8f8cc49601251ee1631/config.json)，BERT架构、768维、12层、512位置、regression与dropout配置。只读取小型配置与仓库元信息，未下载权重。
[^train]: [模型仓库训练脚本：固定revision](https://huggingface.co/HuggingFaceFW/fineweb-edu-classifier/blob/284663cbb2dabf9bda30d8f8cc49601251ee1631/src/train_edu_bert.py)，实际冻结循环、输入字段、浮点标签、分层切分及六类macro-F1 checkpoint选择。
[^bert]: [Transformers v4.40.1 modeling_bert.py](https://github.com/huggingface/transformers/blob/v4.40.1/src/transformers/models/bert/modeling_bert.py)，BertPooler、BertForSequenceClassification和单输出MSE分支；与模型config所标版本对应，但不当作完整历史安装环境的证明。
[^arctic]: [Arctic基础模型卡：本次固定revision](https://huggingface.co/Snowflake/snowflake-arctic-embed-m/blob/fc74610d18462d218e312aa986ec5c8a75a98152/README.md)与[Arctic-Embed论文v1，2024-05-08](https://arxiv.org/html/2405.05374v1)。检索CLS／归一化使用方式与FineWeb分类接口分开说明。
[^paper]: [FineWeb论文v2，2024-10-31](https://arxiv.org/html/2406.17557v2)，410,000训练与50,000验证、线性回归概括等；与博客和卡片分别列口径。
[^card]: [分类器模型卡：固定revision](https://huggingface.co/HuggingFaceFW/fineweb-edu-classifier/blob/284663cbb2dabf9bda30d8f8cc49601251ee1631/README.md)，训练叙述、46,867样本分类报告及6×6矩阵。矩阵已逐项读取并本地汇总，未由原始预测重现评估流程。
[^tokenizer]: [发布tokenizer配置：固定revision](https://huggingface.co/HuggingFaceFW/fineweb-edu-classifier/blob/284663cbb2dabf9bda30d8f8cc49601251ee1631/tokenizer_config.json)，512最大长度、右侧截断、特殊token等；没有执行实际tokenization或确认每篇网页保留多少正文。
[^run]: [发布推理脚本：固定revision](https://huggingface.co/HuggingFaceFW/fineweb-edu-classifier/blob/284663cbb2dabf9bda30d8f8cc49601251ee1631/src/run_edu_bert.py)，原始score及int_score。未执行脚本或上传数据。
[^github]: [cosmopedia classification固定提交](https://github.com/huggingface/cosmopedia/tree/6d646fbedc372cd51958af6d9781a5bad7ce4b4c/classification)，本次目录与代码核对，相关提交日期2024-07-16。与模型仓库src存在细节差异，不混成未经核验的历史环境。
[^dclm]: [DataComp-LM论文v4，2025-04-21](https://arxiv.org/html/2406.11794v4)，Table 4的1B-1x模型化筛选对照及相关方法描述。属于不同训练协议的后续一手对照，不直接证明FineWeb-Edu分类器的相对排名。
