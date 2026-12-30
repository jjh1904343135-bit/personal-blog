---
title: 第 7 章：Multi-Agent Collaboration（多智能体协作）
description: 第 6 章 Planning 讲"一个 agent 先规划后执行"，但单体 agent 面对跨领域复杂任务时，能力会被约束。第 7 章把系统结构化成一群分工明确的专职 agent 协作。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - multi-agent
  - 多智能体
  - 面试
readingTime: 约 13 分钟
---

# 第 7 章：Multi-Agent Collaboration（多智能体协作）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 7 章，书 p110–127
> 去重说明：本章与 [4.5 多智能体 + 规划：Agent 专项收尾](/agent/multi-agent-planning) 中"多智能体"部分重叠。4.5 已讲透单 Agent 局限、核心思想（拆角色分工）、两种经典协作结构（顺序流水线/群聊协调）、三框架（AutoGen/CrewAI/LangGraph）、多智能体缺点（通信开销大等）。本章的**增量**是：6 种协作形式、6 种通信/关系结构谱系、Google ADK 五段代码、Critic-Reviewer 多 agent 版完整展开。故**引用 4.5 + 补增量**，不重复 4.5 已讲透的部分。

---

## 一、这是什么（上下文）

第 6 章 Planning 讲"一个 agent 先规划后执行"，但单体 agent 面对**跨领域复杂任务**时，能力会被约束。第 7 章把系统结构化成**一群分工明确的专职 agent 协作**。

**一句话定义**：把复杂目标**分解成子问题**，每个子问题分配给**拥有对应工具/数据/推理能力**的专职 agent，让它们协作完成。

一个典型例子：一个复杂研究查询，拆给 **Research Agent**（检索）、**Data Analysis Agent**（统计）、**Synthesis Agent**（写报告）。

**关键洞察（本章核心）**：多智能体系统的效果**不只是"分工"，更关键在"agent 之间的通信机制"**——需要一个**标准化通信协议 + 共享本体（shared ontology）**，让 agent 能交换数据、委派子任务、协调行动，保证最终输出一致。

**分布式架构的优势**：模块化、可扩展、**鲁棒**——单个 agent 挂了不一定全盘崩溃。协作产生的**协同效应（synergy）**让整体能力超过任何单个 agent。

**为什么"通信机制"才是核心（原理推导，不只是结论）**：

> 多个 LLM 各自产生输出，但它们的输出**格式、术语、语义空间互不对齐**。如果没有任何统一协议/共享本体，agent A 的输出喂给 agent B 时，B 可能：① 读不懂 A 的结构化字段名；② 对同一个词理解不一致（"state"在 A 指对话状态、在 B 指数据库状态）；③ 无法委派子任务。于是聚合困难、错误逐级放大。**正因如此，才需要"标准化通信协议 + 共享本体 + 委派/协调机制"**——协议统一格式、本体统一语义、协调机制统一节奏。

**共享本体（shared ontology）的具体作用**：让不同 agent 对**同一概念用同一套定义和字段**（比如都认 `order_id`、`customer_id` 这些键），否则两个 agent 交换数据时会对不上号。

---

## 二、6 种协作形式（广度，比 4.5 的 2 种更全）

| # | 协作形式 | 含义 |
|---|---|---|
| 1 | **Sequential Handoffs**（顺序交接） | 一个 agent 完成后把输出交给下一个（类似 Planning，但明确是不同 agent） |
| 2 | **Parallel Processing**（并行处理） | 多个 agent 同时处理问题的不同部分，之后合并 |
| 3 | **Debate and Consensus**（辩论与共识） | 不同视角的 agent 讨论、评估选项，最终达成共识或更明智的决策 |
| 4 | **Hierarchical Structures**（层级结构） | 管理者 agent 按能力动态委派任务给 worker，并综合结果；每个 agent 管一组工具，而非一个 agent 管所有工具 |
| 5 | **Expert Teams**（专家团队） | 不同领域的专家（研究员/作者/编辑）协作产出复杂输出 |
| 6 | **Critic-Reviewer**（批评-审查） | 一组 agent 产出初稿，另一组**批评评估**（政策/安全/合规/正确性/质量），原作者或最终 agent 据此修订 |

**Critic-Reviewer 特别说明**（这是第 4 章 Reflection 的**多 agent 版**——注意这是本书跨章类比，原书第 7 章未明文将二者划等号）：它特别适合代码生成、研究写作、逻辑检查、伦理对齐；优势是鲁棒性↑、质量↑、幻觉/错误↓。

**一个闭环例子**：写代码 agent 产出初稿 → 审查 agent 按"安全/合规/正确性"标准批评 → 原 agent 或最终 agent 修订 → 再审查……这正好对应第 4 章 Producer/Critic 的"多 agent 化"。

---

## 三、6 种通信/关系结构谱系（本章最独到，4.5 没有）

这是本章的精华——多智能体的"关系模型"从简单到复杂有 6 种：

| # | 模型 | 结构 | 优点 | 缺点 |
|---|---|---|---|---|
| 1 | **Single Agent** | 单 agent 自主，不通信 | 简单好管理 | 能力受限于单 agent |
| 2 | **Network**（网状） | 多 agent **点对点**去中心化通信 | 弹性好，单个挂不崩 | 通信开销大、难统一决策 |
| 3 | **Supervisor**（监督者） | 一个 supervisor 居中协调、分配任务、解决冲突 | 权责清晰、好控制 | 单点故障、可能成瓶颈 |
| 4 | **Supervisor as a Tool** | supervisor 不直接指挥，只提供资源/工具/分析支持 | 利用 supervisor 能力又不强加控制 | 边界需设计清楚 |
| 5 | **Hierarchical**（多层） | 多层 supervisor，上层管下层，最底层是执行 agent | 适合可分层分解的复杂问题 | 结构复杂 |
| 6 | **Custom**（自定义） | 按需求混合前面几种，或全新设计 | 最大灵活度 | 需要深度理解多智能体原理 |

**面试一句话**：选哪种模型取决于任务复杂度、agent 数量、期望自主度、鲁棒性需求、可接受的通信开销——这是一个**关键设计决策**。

**两个最小化例子帮助理解**：

- **Network（网状）**：多个 peer agent 点对点直连、互相传消息，像无中心的群聊。适合"去中心化、容错优先"的场景；缺点是难统一决策。
- **Supervisor as a Tool**：supervisor 不指挥谁干什么，而是**把自己变成"工具库/资源池"**（提供检索、计算、知识等服务），其他 agent 按需调用——用 supervisor 的能力，但不给它"指挥权"。

---

## 四、7 个应用场景

| # | 场景 | Agent 分工 |
|---|---|---|
| 1 | 复杂研究分析 | 搜学术库 + 总结 + 找趋势 + 综合成报告 |
| 2 | 软件开发 | 需求分析 + 代码生成 + 测试 + 文档 |
| 3 | 创意内容生成 | 市场研究 + 文案 + 图像生成 + 社媒排期 |
| 4 | 金融分析 | 抓股价 + 新闻情绪 + 技术分析 + 投资建议 |
| 5 | 客服升级 | 一线处理 → 复杂问题升级给技术/账单专家 |
| 6 | 供应链优化 | 供应商/制造商/分销商节点协作优化库存 |
| 7 | 网络分析与修复 | 多 agent 分诊 + 修复，可接传统 ML 模型 |

---

## 五、具体怎么做（代码，两套框架）

### 5.1 CrewAI 版 —— researcher + writer，`context` 建立依赖

```python
from crewai import Agent, Task, Crew, Process

researcher = Agent(role='Senior Research Analyst',
    goal='Find and summarize the latest trends in AI.', allow_delegation=False)
writer = Agent(role='Technical Content Writer',
    goal='Write a clear blog post based on research findings.', allow_delegation=False)

research_task = Task(description="Research top 3 AI trends in 2024-2025.",
    expected_output="Detailed summary...", agent=researcher)
writing_task = Task(description="Write a 500-word blog post based on the research.",
    expected_output="Complete blog post...", agent=writer,
    context=[research_task])   # 关键：写作依赖研究任务

crew = Crew(agents=[researcher, writer], tasks=[research_task, writing_task],
    process=Process.sequential)
result = crew.kickoff()
```

**关键点**：`context=[research_task]` 显式声明"写作任务依赖研究任务的输出"——这是 CrewAI 里多 agent 顺序交接的落地。

### 5.2 Google ADK 版 —— 五段代码对应五种结构

**① 层级（parent-child）**——`sub_agents` 建立父子关系（示意版，省略了 `InvocationContext`/`AsyncGenerator` 类型注解）：

```python
from google.adk.agents import LlmAgent, BaseAgent
from google.adk.events import Event

class TaskExecutor(BaseAgent):   # 自定义非 LLM agent
    name: str = "TaskExecutor"
    description: str = "Executes a predefined task."
    async def _run_async_impl(self, context):
        yield Event(author=self.name, content="Task finished successfully.")

greeter = LlmAgent(name="Greeter", model="gemini-2.0-flash-exp", instruction="You are a friendly greeter.")
task_doer = TaskExecutor()

coordinator = LlmAgent(name="Coordinator", model="gemini-2.0-flash-exp",
    instruction="When asked to greet, delegate to the Greeter. When asked to perform a task, delegate to the TaskExecutor.",
    sub_agents=[greeter, task_doer])   # 自动建立 parent-child 关系
```

**② LoopAgent（迭代循环）**——`max_iterations` + 条件停止：

```python
from google.adk.agents import LoopAgent, LlmAgent, BaseAgent
from google.adk.events import Event, EventActions

class ConditionChecker(BaseAgent):   # 检查 state['status']，完成则 escalate 停循环
    name: str = "ConditionChecker"
    async def _run_async_impl(self, context):
        status = context.session.state.get("status", "pending")
        if status == "completed":
            yield Event(author=self.name, actions=EventActions(escalate=True))
        else:
            yield Event(author=self.name, content="Condition not met, continuing loop.")

process_step = LlmAgent(name="ProcessingStep", model="gemini-2.0-flash-exp",
    instruction="... 最后一步把 state['status'] 设为 'completed'")

poller = LoopAgent(name="StatusPoller", max_iterations=10, sub_agents=[process_step, ConditionChecker()])
```

**③ SequentialAgent（顺序）**——`output_key` 交接：

```python
from google.adk.agents import SequentialAgent, Agent

step1 = Agent(name="Step1_Fetch", output_key="data")   # 输出存 state['data']
step2 = Agent(name="Step2_Process", instruction="Analyze state['data'] and provide a summary.")

pipeline = SequentialAgent(name="MyPipeline", sub_agents=[step1, step2])
```

**④ ParallelAgent（并行）**——`output_key` 写共享 state（第 3 章已详述）：

```python
from google.adk.agents import Agent, ParallelAgent

weather_fetcher = Agent(name="weather_fetcher", model="gemini-2.0-flash-exp",
    instruction="Fetch the weather...", output_key="weather_data")
news_fetcher = Agent(name="news_fetcher", model="gemini-2.0-flash-exp",
    instruction="Fetch the top news story...", output_key="news_data")

data_gatherer = ParallelAgent(name="data_gatherer", sub_agents=[weather_fetcher, news_fetcher])
```

**⑤ Agent as a Tool（AgentTool）**——一个 agent 把另一个 agent 当工具调：

```python
from google.adk.agents import LlmAgent
from google.adk.tools import agent_tool

image_generator_agent = LlmAgent(name="ImageGen", model="gemini-2.0-flash", tools=[generate_image])
image_tool = agent_tool.AgentTool(agent=image_generator_agent,
    description="Use this tool to generate an image. The input should be a descriptive prompt.")

artist_agent = LlmAgent(name="Artist", model="gemini-2.0-flash", tools=[image_tool])  # 把子 agent 当工具
```

**关键对比（面试亮点）**：ADK 用**原语**表达多智能体结构——`sub_agents`（层级）、`SequentialAgent`（顺序）、`ParallelAgent`（并行）、`LoopAgent`（迭代）、`AgentTool`（agent 当工具）。这和 CrewAI 的"角色 + 任务 + context 依赖"是两种风格：**ADK 显式原语，CrewAI 角色扮演**。

---

## 六、前沿对照（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状，也把本章"核心在通信机制"落到具体协议上。

1. **A2A（Agent-to-Agent 协议）——"标准化通信协议 + 共享本体"的正式落地**：本章强调多智能体的核心是"协议 + 本体"，A2A 正是这条的工业实现（本书第 15 章专门讲）。它靠 **Agent Card**（自描述清单）解决"本体对齐"（别的 agent 靠它发现并理解这个 agent 的能力），靠 `SendMessage`/`GetTask` 等标准操作解决"通信协议"。回顾 4.2 已讲：MCP 连 Agent↔工具，A2A 连 Agent↔Agent。
2. **MCP 作为"共享本体"的另一种落地**：跨 agent 共享同一套工具/资源的语义，靠 MCP 的 `tools/list` + `inputSchema` 统一。多 agent 系统里，各 agent 通过 MCP 用同一批工具，就天然共享了工具语义。
3. **框架生态演进（4.5 已提 AutoGen 归档，本章接上）**：AutoGen 归档后由 **Microsoft Agent Framework** 接替（企业级）；同时 **OpenAI Swarm / Agents SDK**（轻量 handoff 式多 agent）、**Claude Agent SDK**、**LangGraph**（图状态机）构成 2026 多 agent 编排的三条路线。**Swarm/Agents SDK 的 "handoff" 正是本章"顺序交接 + 层级委派"的轻量原生化**。
4. **"原语化 vs 角色扮演"两派现状**：ADK 的 `SequentialAgent`/`ParallelAgent`/`LoopAgent`/`AgentTool` 代表**原语化**（结构显式、可审计）；CrewAI 的 role/goal/backstory 代表**角色扮演**（表达力强、上手快）。2026 生产系统倾向原语化（可测试可审计），原型探索倾向角色扮演（少代码）。这一派别之分，正是面试里"多 agent 编排怎么选型"的深层答案。

---

## 七、和已有笔记的去重衔接

- **4.5 已讲透**：单 Agent 局限、核心思想、两种协作结构（顺序/群聊）、三框架、缺点（通信开销大）。
- **本章增量**：6 种协作形式、6 种通信/关系结构谱系、Google ADK 五段代码、Critic-Reviewer 多 agent 版。

---

## 八、面试怎么答

**Q0（Rule of thumb）：什么时候用多智能体？**

> 当任务复杂到单 agent 搞不定、且能**分解成需要不同专业技能/工具的子任务**时用——理想场景是能从多样化专长、并行处理、或多阶段结构化流程受益的问题，如复杂研究分析、软件开发、创意内容生成。

**Q1：多智能体系统的核心是什么？**

> 核心不只是"分工"，更是"**通信机制**"——需要标准化通信协议 + 共享本体，让 agent 交换数据、委派、协调，保证输出一致。分布式架构带来模块化、可扩展、鲁棒（单个挂了不全崩）。

**Q2：多智能体的协作形式有哪些？**

> 六种：顺序交接、并行处理、辩论共识、层级委派、专家团队、Critic-Reviewer（批评-审查）。其中 Critic-Reviewer 是多 agent 版的 Reflection，适合代码/研究/伦理对齐。选型看任务是否有依赖（顺序 vs 并行）、是否需要多视角校验（辩论/Critic-Reviewer）、是否需要分工管理（层级）。

**Q3：多智能体的通信结构谱系？**

> 从 Single Agent → Network（网状点对点）→ Supervisor（居中协调）→ Supervisor as Tool（只提供资源）→ Hierarchical（多层）→ Custom（混合）。选型看任务复杂度、agent 数量、自主度、鲁棒性、通信开销——agent 少且简单用 Single/Network，需要统一调度用 Supervisor，大规模分层用 Hierarchical。

**Q4：ADK 怎么表达多智能体？**

> 用原语：`sub_agents` 建层级、`SequentialAgent` 顺序、`ParallelAgent` 并行、`LoopAgent` 迭代、`AgentTool` 把 agent 当工具调。相比 CrewAI 的"角色+任务+context 依赖"，ADK 更显式。

**Q5：多智能体有什么缺点？**

> 通信开销大（agent 间传消息要多次 LLM 调用，慢、贵）、协调复杂、错误在 agent 间传播放大——这条 4.5 已讲透。

---

## 本章小结

1. Multi-Agent = 分解任务 → 专职 agent 各司其职 → 协作完成，核心在通信机制（协议 + 共享本体）。
2. 6 种协作形式：顺序交接/并行/辩论共识/层级/专家团队/Critic-Reviewer。
3. 6 种通信结构：Single Agent → Network → Supervisor → Supervisor as Tool → Hierarchical → Custom。
4. ADK 五原语：sub_agents / SequentialAgent / ParallelAgent / LoopAgent / AgentTool。
5. 优势：模块化、可扩展、鲁棒、协同效应 > 单个 agent。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
