---
title: 第 1 章：Prompt Chaining（提示链）
description: 一个复杂任务为什么不能塞进一个 prompt，以及怎么拆成一串小步骤。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - prompt-chaining
  - 面试
readingTime: 约 6 分钟
---

# 第 1 章：Prompt Chaining（提示链）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 1 章，书 p21–33

---

## 一、这是什么（上下文）

第 1 章是全书第一个模式，也是最基础的一个。作者先抛出一个问题：

> 一个复杂任务，为什么不能塞进一个 prompt 让 LLM 一次做完？

答案是：**单一 prompt 处理复杂任务会失败**，有 5 个具体原因：

| 问题 | 含义 |
|---|---|
| **Instruction Neglect**（指令遗漏） | 约束和指令太多，模型顾此失彼，漏掉一部分 |
| **Contextual Drift**（上下文漂移） | 模型处理到后面，丢了最初的上下文 |
| **Error Propagation**（错误传播） | 早期的错误在后续被放大 |
| **Context Window 不足** | 信息太多，模型拿到的不够 |
| **Hallucination**（幻觉） | 认知负荷越大，越容易编造 |

例子：一个 prompt 让模型"分析市场报告 + 总结发现 + 找趋势 + 提取数据点 + 写邮件"，模型可能总结得很好，但忘了提取数据、或邮件写得很烂。

**Prompt Chaining 的核心思想（一句话）**：**分治法（divide-and-conquer）**——把大问题拆成一串小问题，每个小问题用一个专注的 prompt 处理，上一步的输出作为下一步的输入。

它也叫 **Pipeline pattern（流水线模式）**。

---

## 二、原理本质（为什么有效）

这个模式有效的**本质**是：**每一步只让模型做一件事，降低认知负荷**。

拆解后，每个 prompt 更聚焦、更不歧义，模型更容易做对。而且每一步可以**指定不同的角色**（比如第一步"市场分析师"、第二步"趋势分析师"、第三步"文档撰写专家"），让模型进入对应的心智模式。

**一个关键机制——结构化输出**：链式处理的可靠性，取决于**步骤之间传递的数据完整性**。如果上一步输出是模糊的自然语言，下一步就会因输入有误而失败。所以要让上一步输出 **JSON/XML** 这种机器可读格式。

举例（市场报告的例子，三步）：

```
步骤1（总结）："总结这份市场研究报告的关键发现：[text]"
    输出 → 一段总结

步骤2（找趋势）："基于这份总结，找出3个新兴趋势，并提取支撑数据：[步骤1的输出]"
    输出 → JSON（结构化，含 trend_name + supporting_data）

步骤3（写邮件）："给市场团队写一封简短的邮件，概述以下趋势和数据：[步骤2的输出]"
    输出 → 邮件
```

> 注意步骤 2 的输出是 **JSON**，不是自然语言——这样步骤 3 能精确解析，不会歧义。

---

## 三、具体怎么做（代码）

最基础的做法是用 LangChain 的 **LCEL（LangChain Expression Language）**，用 `|` 管道把 prompt、模型、解析器串起来：

```python
from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

llm = ChatOpenAI(temperature=0)

# 步骤1：提取信息
prompt_extract = ChatPromptTemplate.from_template(
    "Extract the technical specifications from the following text:\n\n{text_input}"
)

# 步骤2：转成 JSON
prompt_transform = ChatPromptTemplate.from_template(
    "Transform the following specifications into a JSON object with 'cpu', 'memory', 'storage' keys:\n\n{specifications}"
)

# 用 LCEL 管道串起来：上一步输出 → 下一步输入
extraction_chain = prompt_extract | llm | StrOutputParser()
full_chain = {"specifications": extraction_chain} | prompt_transform | llm | StrOutputParser()

final_result = full_chain.invoke({"text_input": "The laptop has 3.5GHz octa-core, 16GB RAM, 1TB NVMe SSD."})
```

**关键点**：`{"specifications": extraction_chain}` 这一步，把第一个链的输出命名为 `specifications`，作为第二个 prompt 的输入变量。这就是"上一步输出作为下一步输入"的落地。

---

## 四、适用场景（有广度）

作者列了 7 个典型场景：

1. **信息处理流水线**：提取文本 → 总结 → 抽实体 → 查库 → 生成报告
2. **复杂问答**：拆子问题 → 分别检索 → 综合（比如"1929 股灾原因 + 政府应对"）
3. **数据抽取与转换**：OCR 提取 → 归一化 → 调外部计算器（因为 LLM 算不准数学）
4. **内容生成**：选题 → 大纲 → 分段起草 → 润色
5. **有状态的对话**：每轮把上一轮的意图/实体带进新 prompt
6. **代码生成**：理解需求 → 伪代码 → 初稿 → 找错 → 改写 → 加文档
7. **多模态推理**：读图 → 关联标签 → 用表格解释

**一个很有价值的细节**（场景 3）：LLM 数学不好，所以链里可以**插入确定性的外部工具**（计算器）。这一步是关键——**Prompt Chaining 不只串 LLM 调用，还能在步骤之间插入确定性逻辑、校验、条件分支**。

---

## 五、和相邻模式的比较（有比较）

| 模式 | 执行方式 | 何时用 |
|---|---|---|
| **Prompt Chaining**（第1章） | **顺序**（一步步来） | 有依赖关系、需要逐步推理 |
| **Routing**（第2章） | **条件**（选一条路） | 根据输入分派到不同路径 |
| **Parallelization**（第3章） | **并行**（同时跑） | 独立子任务、可同时执行 |

> 一个关键区分：作者明确说，复杂操作常常是**"并行"和"顺序"的组合**——独立的数据收集用并行，有依赖的综合/润色用顺序链。这个"组合"的思想，正是全书最后"Combining Patterns"（模式组合）的伏笔。

---

## 六、前沿延伸：Context Engineering（上下文工程）

第 1 章引入了一个比 Prompt Engineering 更高层的概念——**Context Engineering**：

> Prompt Engineering 只优化"用户当前问题的措辞"；**Context Engineering 是系统性地设计、构建、交付一个完整的"信息环境"给模型**。

它包含多层信息：
- **System Prompt**（系统指令）
- **外部数据**：检索到的文档、工具输出（实时数据）
- **隐式数据**：用户身份、交互历史、环境状态

> 核心主张：**模型输出的质量，更取决于上下文的丰富度，而非模型架构本身**。一个"上下文工程化"的 agent 不会只回答查询，而是先整合用户的日历可用性（工具输出）、与邮件收件人的关系（隐式数据）、之前会议的笔记（检索文档），再生成高度相关、个性化、实用的输出。

---

## 七、面试怎么答

**Q1：Prompt Chaining 是什么？**

> 把一个复杂任务拆成顺序执行的多个小步骤，每个步骤一个专注 prompt，上一步输出作为下一步输入。本质是分治法，降低每步的认知负荷，提高可靠性。也叫 Pipeline 模式。

**Q2：为什么单一 prompt 处理复杂任务会失败？**

> 五个原因：指令遗漏（约束太多顾此失彼）、上下文漂移（丢失初始上下文）、错误传播（早期错误被放大）、上下文窗口不足、幻觉（认知负荷越大越容易编造）。

**Q3：Prompt Chaining 的关键工程细节？**

> 步骤之间传**结构化输出（JSON）**，保证数据完整性；每步可以指定不同角色；步骤之间可以插入**确定性逻辑**（校验、条件分支、外部工具如计算器）。

---

## 本章小结

1. Prompt Chaining = 分治法，拆成大问题→一串小问题，上一步输出→下一步输入。
2. 有效本质：每步只做一件事，降低认知负荷。
3. 关键工程细节：步骤间传结构化输出（JSON），可插入确定性逻辑。
4. 与 Routing（条件）、Parallelization（并行）并列，是三个基础执行模式之一。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
