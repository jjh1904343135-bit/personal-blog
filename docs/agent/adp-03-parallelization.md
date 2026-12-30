---
title: 第 3 章：Parallelization（并行化）
description: 前两章分别是「顺序」（Prompt Chaining）和「条件分派」（Routing）。但真实任务里，很多子任务互不依赖，完全可以同时做。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - parallelization
  - 面试
readingTime: 约 9 分钟
---

# 第 3 章：Parallelization（并行化）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 3 章，书 p47–59

---

## 一、这是什么（上下文）

前两章分别是「顺序」（Prompt Chaining）和「条件分派」（Routing）。但真实任务里，很多子任务**互不依赖**，完全可以**同时做**。串行做是浪费——尤其当子任务卡在外部 I/O（查 API、查数据库、搜索）时，总耗时 = 所有子任务耗时**相加**。

作者给的对照例子（研究一个主题并总结）：

```
串行（慢）：
  搜索源A → 总结A → 搜索源B → 总结B → 综合
  （每步等上一步）

并行（快）：
  同时【搜索源A + 搜索源B】→ 同时【总结A + 总结B】→ 综合
  （综合这步是串行的，必须等并行步都完成）
```

**一句话定义**：把工作流里**不依赖彼此输出**的部分找出来，让它们**并发执行**（LLM 调用、工具调用、甚至整个子 agent），最后再汇总。

---

## 二、原理本质（为什么有效）

本质是**消除"伪依赖"下的串行等待**。串行慢的真正原因往往不是 CPU，而是**在等外部服务返回**（网络延迟）。并行让这些 I/O 等待**重叠**，总耗时趋近于「最慢的那个子任务」而不是「所有子任务之和」。

**关键区分（面试考点）**：原书特别强调——

> 用 asyncio 实现的是 **concurrency（并发），不是 parallelism（并行）**。它单线程跑事件循环，在某个任务等网络时切换到另一个任务，制造"同时推进"的效果——但仍受 Python 的 **GIL** 约束，是单线程。

也就是说：agent 工作流的"并行"大多是**并发**（I/O 密集场景下效果已经足够好），真正的多进程/多线程并行要视计算性质（CPU 密集 vs I/O 密集）而定。

---

## 三、核心判断：什么时候能并行

**规则（Rule of thumb）**：工作流里存在**多个互相独立的操作**——比如从多个 API 拉数据、处理不同数据块、生成多段内容供后续综合——就能并行。

反面：只要 A 的输出是 B 的输入，A、B 就是**有依赖**，不能并行，只能串行（回到第 1 章）。所以作者说，复杂任务常常是「并行 + 顺序」的组合——对应书末第 21 章 Combining Patterns（模式组合）的主题。

**三个基础模式的关系**（本章把前三章收口）：

| 模式 | 执行方式 | 判断标准 |
|---|---|---|
| Prompt Chaining（第1章） | 顺序 | 有数据依赖（上一步输出是下一步输入） |
| Routing（第2章） | 条件 | 根据输入/状态选一条路 |
| Parallelization（第3章） | 并发 | 子任务互相独立、无依赖 |

---

## 四、7 个典型应用场景（广度）

| # | 场景 | 并行子任务 | 收益 |
|---|---|---|---|
| 1 | 信息搜集/研究 | 同时搜新闻、拉股价、查社媒、查公司库 | 全景视图，远快于串行 |
| 2 | 数据处理分析 | 情感分析、关键词、分类、紧急项识别（一批反馈同时跑） | 多维度分析快 |
| 3 | 多 API/工具 | 同时查机票价、酒店、本地活动、餐厅 | 完整旅行方案快 |
| 4 | 内容多组件生成 | 同时生成标题、正文、配图、CTA 按钮文案 | 高效组装 |
| 5 | 校验验证 | 同时校验邮箱格式、电话、地址、敏感词 | 输入反馈快 |
| 6 | 多模态处理 | 文本（情感+关键词）+ 图片（物体+场景）同时分析 | 跨模态洞察整合快 |
| 7 | A/B 测试/多版本生成 | 用不同 prompt 同时生成 3 个标题 | 快速比较选最优 |

---

## 五、具体怎么做（代码，两套框架）

### 5.1 LangChain 版 —— `RunnableParallel`

核心是 `RunnableParallel`：把多个 chain 塞进一个 dict，LCEL 运行时**并发执行**它们。以下为**可运行代码**（按原书 p51–53 复原，略去 LLM 初始化）：

```python
import asyncio
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnableParallel, RunnablePassthrough

# 三条互不依赖的 chain
summarize_chain = ChatPromptTemplate.from_messages([
    ("system", "Summarize the following topic concisely:"),
    ("user", "{topic}")]) | llm | StrOutputParser()

questions_chain = ChatPromptTemplate.from_messages([
    ("system", "Generate three interesting questions about the topic:"),
    ("user", "{topic}")]) | llm | StrOutputParser()

terms_chain = ChatPromptTemplate.from_messages([
    ("system", "Identify 5-10 key terms, separated by commas:"),
    ("user", "{topic}")]) | llm | StrOutputParser()

# 并行块：三条 chain 并发跑，同时把原始 topic 透传下去
map_chain = RunnableParallel({
    "summary":   summarize_chain,
    "questions": questions_chain,
    "key_terms": terms_chain,
    "topic":     RunnablePassthrough(),
})

# 汇总步：串行，吃并行结果，输出综合答案
# 注意：{summary}/{questions}/{key_terms} 三个占位符必须保留，
# 它们会被 map_chain 的并行结果填充——这是 fan-in 汇聚的关键。
synthesis_prompt = ChatPromptTemplate.from_messages([
    ("system", """Based on the following information:
    Summary: {summary}
    Related Questions: {questions}
    Key Terms: {key_terms}
    Synthesize a comprehensive answer."""),
    ("user", "Original topic: {topic}")])

full_parallel_chain = map_chain | synthesis_prompt | llm | StrOutputParser()

# 异步调用（并发执行）—— 以下 await 需在 async 函数或 notebook 中执行
async def run_parallel_example(topic: str):
    return await full_parallel_chain.ainvoke(topic)

result = asyncio.run(run_parallel_example("The history of space exploration"))
```

**关键机制**：
- `RunnableParallel` 里每个字段就是一个并发任务，LCEL 会自动并发执行它们；
- `RunnablePassthrough()` 把原始输入透传给下一步（否则综合步拿不到 topic）；
- 最后 `map_chain | synthesis_prompt | ...` 是「并行块 → 串行汇总」的经典 fan-out → fan-in 结构；
- 并行结果按 `RunnableParallel` 的字段名（`summary`/`questions`/`key_terms`）注入到汇总 prompt 的同名占位符里——**字段名和占位符名必须一致**，否则汇聚会断。

### 5.2 LangGraph 版 —— 图的拓扑

并行不再靠 `RunnableParallel`，而是靠**图的拓扑**：从一个公共节点同时发起多条无依赖路径（fan-out），各自独立跑，最后汇聚到一个节点做聚合（fan-in）。判定标准依旧是"节点之间没有直接的数据依赖"。示意伪代码（不是可运行代码）：

```python
from langgraph.graph import StateGraph, START, END

# 无依赖的两个节点 + 一个汇总节点
def summarize(state): return {"summary": "..."}      # 分支 1
def extract_terms(state): return {"key_terms": "..."} # 分支 2
def synthesize(state): ...                            # 汇聚点，读 state 里的 summary/key_terms

g = StateGraph(dict)
g.add_node("summarize", summarize)
g.add_node("extract_terms", extract_terms)
g.add_node("synthesize", synthesize)

# fan-out：START 同时连到两个无依赖节点
g.add_edge(START, "summarize")
g.add_edge(START, "extract_terms")
# fan-in：两个节点都连到同一个汇聚节点
g.add_edge("summarize", "synthesize")
g.add_edge("extract_terms", "synthesize")
g.add_edge("synthesize", END)
```

> 要点：LangGraph 里"并行"不是某个 API，而是**图的形状**——一个节点的多条出边、或多个节点指向同一汇聚节点，天然表达 fan-out/fan-in；无直接依赖的节点由执行引擎并发调度。

### 5.3 Google ADK 版 —— `ParallelAgent` + `SequentialAgent`

核心是 `ParallelAgent`（并发跑子 agent）+ `SequentialAgent`（串行编排），用 `output_key` 把每个并行结果写进共享 state：

```python
from google.adk.agents import LlmAgent, ParallelAgent, SequentialAgent
from google.adk.tools import google_search

# 三个研究员，各自把结果写进 state 的不同 key
researcher_1 = LlmAgent(name="RenewableEnergyResearcher", model="gemini-2.0-flash",
    instruction="研究可再生能源最新进展，用 Google Search，1-2 句总结",
    tools=[google_search], output_key="renewable_energy_result")
researcher_2 = LlmAgent(name="EVResearcher", model="gemini-2.0-flash",
    instruction="研究电动车技术最新进展…", tools=[google_search], output_key="ev_technology_result")
researcher_3 = LlmAgent(name="CarbonCaptureResearcher", model="gemini-2.0-flash",
    instruction="研究碳捕集方法现状…", tools=[google_search], output_key="carbon_capture_result")

# 并行块：三个研究员并发跑，全部完成才继续
parallel_research_agent = ParallelAgent(
    name="ParallelWebResearchAgent",
    sub_agents=[researcher_1, researcher_2, researcher_3])

# 汇总 agent：从 state 读并行结果，严格只基于这些输入综合
# ADK 会把 instruction 里的 {state_key} 替换为 session state 中同名 key 的值
merger_agent = LlmAgent(name="SynthesisAgent", model="gemini-2.0-flash",
    instruction="""综合下面三份研究摘要成结构化报告，只准用这些输入：
    Renewable Energy: {renewable_energy_result}
    Electric Vehicles: {ev_technology_result}
    Carbon Capture: {carbon_capture_result}""")

# 串行编排：先并行研究，再合并
pipeline = SequentialAgent(
    name="ResearchAndSynthesisPipeline",
    sub_agents=[parallel_research_agent, merger_agent])
```

**关键对比（面试亮点）**：

| 维度 | LangChain | Google ADK |
|---|---|---|
| 并行原语 | `RunnableParallel`（LCEL dict） | `ParallelAgent` |
| 顺序/汇总 | `|` 管道串到下一步 | `SequentialAgent` |
| 跨任务传数据 | 管道/变量透传 | `output_key` 写共享 state |
| 汇合语义 | 并行块全完成后进下一步 | `ParallelAgent` 全子 agent 完成后才继续 |

> **核心区别**：ADK 的并行 agent 之间**不直接通信**，靠 `output_key` 把结果写进共享 session state，再由下一个 agent 读取交接。

---

## 六、前沿对照（2026）

> 本节为**作者补充**（原书第 3 章正文未展开这些点），用于对齐 2026 现状。

- **并发 vs 并行的工程现实**：agent 工作流的"并行"绝大多数是 asyncio 式的**并发**（重叠 I/O 等待），因为瓶颈在网络延迟而非 CPU。真正需要 CPU 并行（如本地大批量 embedding、重计算）才上多进程/多线程。
- **fan-out/fan-in 成为编排标配**：LangGraph 的 fan-out 节点、ADK 的 `ParallelAgent`、以及 LangChain 的 `RunnableParallel`，在 2026 年都收敛到同一个抽象——**"并发执行多个独立单元，全部完成后在汇聚点 join"**。
- **动态 fan-out（LangGraph `Send` API）**：当并行分支的**数量在运行时才知道**（如"对每个检索到的文档各开一条路"），静态 `add_edge` 不够，用 `Send(node, arg)` 从节点内部动态派发 N 条并行任务，再汇聚。这是 map-reduce 类工作流在 LangGraph 的标准实现。
- **Map-Reduce 的 agent 化**：把大输入切块（map）→ 每块并发处理 → 汇总（reduce），是并行化的延伸形态（也是后文 RAG 长文档处理的常见套路）。
- **并行结果保序与容错**：并行分支的**返回顺序不确定**，结果要按分支标识（如 output_key）归位而不是按返回时序；某分支**超时/失败**要有策略——重试、降级（用默认值）、或整批失败，生产上通常配合指数退避限流。
- **注意点**：并行不是无成本的——并发 LLM 调用会放大**速率限制（rate limit）**、**成本**和**结果方差**，生产上要配合重试、限流、以及"是否真的无依赖"的静态检查。

---

## 七、面试怎么答

**Q1：Parallelization 和 Prompt Chaining 的区别？**

> Chaining 是有依赖的串行（上一步输出是下一步输入）；Parallelization 是**无依赖**子任务并发执行。判断标准只有一个：**子任务之间有没有数据依赖**。

**Q2：为什么能加速？本质是什么？**

> 加速来自**重叠外部 I/O 等待**（查 API/库/搜索的网络延迟），总耗时从「子任务之和」降到「最慢子任务」。注意 asyncio 是**并发不是并行**，单线程事件循环，受 GIL 约束。

**Q3：LangChain 和 ADK 怎么实现并行？**

> LangChain 用 `RunnableParallel`（LCEL dict 并发）；LangGraph 靠图拓扑 fan-out；ADK 用 `ParallelAgent` 并发 + `SequentialAgent` 顺序，`output_key` 写共享 state 交接结果。

**Q4：什么任务能并行，什么不能？**

> 子任务互相独立（A 的输出不是 B 的输入）就能并行；有数据依赖只能串行。真实任务常是「并行 + 顺序」的组合：独立的数据收集用并行，有依赖的综合/润色用串行。

**Q5：并行结果怎么保序？超时/部分失败怎么处理？**

> 并行分支返回顺序不确定，要按**分支标识**（如 output_key）归位，不按返回时序。超时/失败三选一：重试、降级（给默认值）、或整批失败，通常配合指数退避限流。动态数量用 LangGraph 的 `Send` API 做运行时 fan-out。

---

## 本章小结

1. Parallelization = 找出无依赖子任务，并发执行，最后汇总。
2. 加速本质：重叠外部 I/O 等待；asyncio 是并发不是并行（GIL）。
3. 判断标准：子任务之间有没有数据依赖。
4. 实现：LangChain `RunnableParallel` / LangGraph fan-out / ADK `ParallelAgent` + `SequentialAgent` + `output_key`。
5. 与 Chaining（顺序）、Routing（条件）并列，是三个基础执行模式之一。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
