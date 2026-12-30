---
title: 第 6 章：Planning（规划）
description: 智能行为不只是"对输入即时反应"，还需要前瞻：把复杂任务拆成小步，谋划怎么达成目标。Planning 就是这件事。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - planning
  - plan-and-execute
  - 面试
readingTime: 约 10 分钟
---

# 第 6 章：Planning（规划）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 6 章，书 p96–108
> 去重说明：本章与 [4.5 多智能体 + 规划：Agent 专项收尾](/agent/multi-agent-planning) 中"规划"部分重叠。4.5 已讲透 Plan-and-Execute 范式、Planning vs ReAct 对比（反应式 vs 先规划）、树搜索/动态重规划进阶、Deep Research 一句话定义。本章的**增量**是：核心决策问题（"how 需要被发现还是已知道"）、flexibility vs predictability 权衡、CrewAI 规划代码、Google DeepResearch 完整机制、OpenAI Deep Research API 代码。故**引用 4.5 + 补增量**，不重复 4.5 已讲透的部分。

---

## 一、这是什么（上下文）

智能行为不只是"对输入即时反应"，还需要**前瞻**：把复杂任务拆成小步，谋划怎么达成目标。Planning 就是这件事。

**一句话定义**：Planning 是 agent **从初始状态出发，规划一串动作序列，走向目标状态**的能力。

作者给了一个很形象的比喻：

> 把 planning agent 想成**你委托复杂目标的一个专家**。你跟它说"组织一次团队团建"，你定义的是 **what**（目标和约束），不是 **how**（怎么做）。agent 的核心任务就是**自主规划一条通往目标的路线**——先理解初始状态（预算、人数、日期），再理解目标状态（成功订好团建），然后找到连接两者的最优动作序列。

**关键点**：**计划不是预先知道的，是响应请求时才被创造出来的**。

---

## 二、原理本质（本章最独到的观点）

### 2.1 一个核心决策问题（面试必考）

> 用 planning agent，还是用简单 task-execution agent？判断标准只有一个：**"how" 需要被"发现"，还是"已经知道"？**

- 如果解题方法**已经明确、可重复**（比如固定的 onboarding 流程）→ 用**固定工作流**约束 agent，限制它的自主性，换来可靠、一致的结果；
- 如果"怎么做"**需要探索**（比如组织团建，场馆没了、餐饮满了都要重新谋划）→ 用 **planning agent**。

### 2.2 flexibility vs predictability 的权衡

> 动态规划是**特定工具，不是万能解**。问题解法已知时，反而要**限制 agent 自主性**来降低不确定性、避免不可预测行为。

这引出一个关键权衡：**灵活性（flexibility）vs 可预测性（predictability）**——动态规划换来了适应能力，代价是结果更难预测；固定工作流换来了确定性，代价是遇到新情况就僵住。

### 2.3 标志性特征：适应性（adaptability）

初始计划只是起点，不是僵化脚本。agent 真正的能力在于**吸收新信息、绕开障碍**——首选场馆订不到了，它不是失败，而是登记新约束、重新评估选项、提出替代方案（换场馆、换日期）。

---

## 三、4 个应用场景（广度）

| # | 场景 | 规划动作 |
|---|---|---|
| 1 | 程序化任务自动化 | 新员工 onboarding 拆成：建账号 → 分培训 → 跨部门协调，按依赖顺序执行 |
| 2 | 机器人/自主导航 | 状态空间遍历：从初始态到目标态生成路径，优化时间/能耗、避开障碍、遵守交规 |
| 3 | 结构化信息综合 | 研究报告中规划出"信息收集 → 总结 → 内容组织 → 迭代精修"分阶段 |
| 4 | 客服多步解决 | 诊断 → 方案实施 → 升级的成体系计划 |

**本质**：Planning 让 agent 从"简单反应式动作"升级为"目标导向行为"——它提供解决"需要一串有依赖关系的操作"问题所需的逻辑框架。

---

## 四、具体怎么做（代码 + 两大产品）

### 4.1 CrewAI 版 —— 先规划后写

一个 agent 先规划后写，plan 和 summary 在同一输出里。（**示意版**，省略了 `llm = ChatOpenAI(model="gpt-4-turbo")` 的定义，完整版见原书 p99）：

```python
from crewai import Agent, Task, Crew, Process
from langchain_openai import ChatOpenAI

llm = ChatOpenAI(model="gpt-4-turbo")

planner_writer_agent = Agent(
    role='Article Planner and Writer',
    goal='Plan and then write a concise, engaging summary on a specified topic.',
    backstory='You are an expert technical writer... create a clear, actionable plan before writing.',
    allow_delegation=False,
    llm=llm,
)

task = Task(
    description="1. Create a bullet-point plan for a summary on the topic.\n"
                "2. Write the summary based on your plan, around 200 words.",
    expected_output="A final report with two distinct sections:\n"
                    "### Plan\n...\n### Summary\n...",
    agent=planner_writer_agent,
)

crew = Crew(agents=[planner_writer_agent], tasks=[task], process=Process.sequential)
result = crew.kickoff()
```

**关键点**：规划被**内置到 task 描述里**（"先列 plan，再写 summary"），expected_output 也强制分两段——这是"用 prompt 诱导规划行为"的落地（原书 Key Takeaways 专门提了这条："显式 prompt 或设计任务要求规划步骤，能诱导 agent 框架里的规划行为"）。

### 4.2 Google DeepResearch（产品案例）—— 完整多步 agentic 流水线

1. 把用户 prompt **拆成多点研究计划**；
2. 计划**先给用户审阅和修改**（协作式塑造研究方向）；
3. 批准后进入**迭代搜索-分析循环**：动态构造/精炼查询 → 识别知识缺口 → 交叉验证数据点 → 消解矛盾；
4. **异步管理**，分析上百个来源，抗单点故障，用户可中途离开、完成时通知；
5. 最终输出**结构化多页报告**，带引用、图表、音频概览，并显式返回完整来源列表。

### 4.3 OpenAI Deep Research API —— 关键在"透明"

用 `responses.create` 直接调用（**示意版**，`system_message` / `user_query` 需自行赋值，完整版见原书 p105）：

```python
from openai import OpenAI

client = OpenAI(api_key="...")
system_message = "You are a professional researcher..."
user_query = "Research the economic impact of semaglutide on global healthcare systems."

response = client.responses.create(
    model="o3-deep-research-2025-06-26",
    input=[
        {"role": "developer", "content": [{"type": "input_text", "text": system_message}]},
        {"role": "user", "content": [{"type": "input_text", "text": user_query}]},
    ],
    reasoning={"summary": "auto"},
    tools=[{"type": "web_search_preview"}],   # 也可加 code_interpreter、自定义 MCP 工具
)

final_report = response.output[-1].content[0].text
```

**三大卖点（面试加分）**：
- **结构化、带引用输出**：inline citations 连到 source metadata，声明可验证；
- **透明**：API 暴露所有中间步骤——reasoning、具体搜索 query、跑的代码（不像 ChatGPT 那样抽象掉过程）；
- **可扩展**：支持 MCP，可连私有知识库/内部数据，把公开网络研究和专有信息混合。

> 模型选择：高质量综合用 `o3-deep-research-2025-06-26`，低延迟场景用更快的 `o4-mini-deep-research-2025-06-26`（原书 p104）。

---

## 五、前沿延伸（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状（4.5 已覆盖树搜索/动态重规划）。

1. **Deep Research 成为产品化 Planning 的标杆形态**：Google DeepResearch、OpenAI Deep Research、Perplexity Deep Research 三者都把"规划 + 迭代搜索 + 综合"打包成产品，是"Planning 模式"最可见的落地。它们共享同一条流水线：拆计划 → 迭代检索补缺口 → 结构化带引用报告。
2. **Planning 与推理模型的合流**：o1/o3/R1 这类推理模型在推理时内部展开"隐式规划"（test-time compute），很多原来靠显式 Plan-and-Execute 的拆分，模型内生地做了。与第 4 章 Reflection 的"模型内 vs 应用层"两派同构：**模型内规划**（简单、不可审计）vs **应用层显式规划**（可审计、可注入约束）。
3. **计划可审阅（plan review）成为 HITL 的默认入口**：DeepResearch 的"计划先给用户审阅修改"预示了一个趋势——在昂贵/长任务执行前，先让人确认计划，把人类判断放在**执行前**而不是执行后（呼应第 13 章 HITL）。
4. **replanning（动态重规划）**：执行中发现计划不对就中途改（4.5 已讲），2026 的框架普遍把"计划状态 + 重规划触发条件"做进状态图（如 LangGraph 的 conditional edges 检测偏差再回到规划节点）。

---

## 六、和已有笔记的去重衔接

- **4.5 已讲透**：Plan-and-Execute 范式、Planning vs ReAct 对比、树搜索/动态重规划、Deep Research 一句话定义。
- **本章增量**：核心决策问题（how 需要被发现还是已知道）、flexibility vs predictability 权衡、适应性特征、CrewAI 规划代码、Google DeepResearch 完整机制、OpenAI Deep Research API 代码。

---

## 七、面试怎么答

**Q0（Rule of thumb）：什么时候用 Planning？**

> 当任务复杂到**单个动作或单个工具搞不定**时用 Planning——理想场景是自动化多步流程，如生成详细研究报告、新员工 onboarding、竞争分析；凡是需要"一串有依赖关系的操作"才能达成最终综合结果的任务，都用 Planning。

**Q1：什么时候用 planning agent，什么时候用固定工作流？**

> 判断标准是"how 需要被发现还是已经知道"。解法已知、可重复 → 固定工作流（限制自主性换可靠性）；解法要探索 → planning agent。本质是灵活性 vs 可预测性的权衡。

**Q2：Planning 和 ReAct 的区别？**

> ReAct 是反应式，走一步看一步；Planning 是先列完整计划再执行，全局清晰、能处理有依赖关系的多步任务。但计划错了要重规划，所以现在趋势是两者结合（Plan-and-Execute + 动态重规划）——这条 4.5 已讲透。

**Q3：Deep Research 的本质？**

> 本质是"规划 + 多轮 RAG + 反思"的组合（4.5 已有一句话）。本书第 6 章补的细节是：它**先把 prompt 拆成多点研究计划给用户审阅**，再迭代搜索-分析，最后输出带引用的结构化报告。OpenAI 的 API 版本还强调**透明**（暴露 reasoning/搜索 query/代码）和 **MCP 可扩展**。

**Q4：怎么诱导 LLM 做规划？**

> 两种：① 显式 prompt——在 task 描述里要求"先列 plan 再执行"，expected_output 强制分节；② 框架设计——用状态图/流程把"规划节点"和"执行节点"分开。原书 Key Takeaways 明确"显式 prompt 或设计任务要求规划步骤"能诱导规划行为。

---

## 本章小结

1. Planning = 从初始态规划动作序列走向目标态，把"what"转成"how"。
2. 核心决策：how 需要被发现（用 planning agent）还是已知道（用固定工作流）→ flexibility vs predictability 权衡。
3. 标志特征：适应性——计划只是起点，能吸收新信息绕开障碍。
4. 落地：CrewAI（prompt 诱导规划）、Google DeepResearch（多步流水线）、OpenAI Deep Research API（透明 + MCP 可扩展）。
5. 前沿：Deep Research 产品化、规划与推理模型合流、计划可审阅、动态重规划。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
