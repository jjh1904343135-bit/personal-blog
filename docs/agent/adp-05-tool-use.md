---
title: 第 5 章：Tool Use（Function Calling / 工具调用）
description: 让模型不只在脑子里想，而是能调用外部工具拿数据、做动作。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - tool-use
  - function-calling
  - 面试
readingTime: 约 12 分钟
---

# 第 5 章：Tool Use（Function Calling / 工具调用）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 5 章，书 p72–92
> 去重说明：本章与 [4.2 工具调用 + Agent 前沿（MCP / Computer Use / Browser Use / A2A / CLI Agent）](/agent/tools-frontier) 重叠。4.2 已讲透 Function Calling 的本质（结构化 JSON vs 自由文本）、JSON Schema、三步流程、训练时如何学会"何时调工具"，以及 MCP/Computer Use/Browser Use/A2A/CLI Agent 一整套前沿。本章的**增量**是：六步完整流程、"function calling vs tool calling" 概念辨析、三套框架可运行代码、6 个应用场景与 4.2 前沿方向的映射。故**引用 4.2 + 补增量**，不重复 4.2 已讲透的部分。

---

## 一、这是什么（上下文）

前四章（Chaining/Routing/Parallelization/Reflection）都在**编排 agent 内部的信息流**——它们共同的前提是"模型自己在脑子里想"。但一个真正有用的 agent 必须能**和外部世界交互**：查 API、查数据库、执行代码、发邮件、控制设备。

Tool Use 就是让这件事发生的模式。它最常见的实现机制叫 **Function Calling**。

**一句话定义**：Tool Use 让 agent 能**调用外部函数/API/服务/代码**，由 LLM 决定"**什么时候调、调哪个、传什么参数**"。

> 与 4.2 的衔接：4.2 已讲透 Function Calling 的"本质"（把工具决策标准化成结构化 JSON `{"name":..., "arguments":...}`，而不是 ReAct 那种要正则解析的自由文本）。本章往下讲"完整流程"和"工具可以不只是函数"这件事。

---

## 二、原理本质（六步完整流程）

4.2 给了三步（定义工具 → 模型输出指令 → 执行并喂回），本章给出更细的**六步**，面试答完整六步更能体现深度：

```
1. Tool Definition（定义工具）    ：把外部函数/能力描述给 LLM（名字、用途、参数类型和说明）
2. LLM Decision（模型决策）      ：模型看用户请求 + 工具定义，决定要不要调工具
3. Function Call Generation（生成）：模型输出结构化 JSON（工具名 + 参数）
4. Tool Execution（执行工具）    ：编排层拦截 JSON，真正执行那个外部函数
5. Observation/Result（观察结果）：工具输出返回给 agent
6. LLM Processing（模型再处理，可选但常见）：模型拿到结果，组织最终回答或决定下一步
```

**本质**：Function Calling 是**架在"模型推理能力"和"海量外部功能"之间的桥**——它打破训练数据的限制，让模型能访问实时信息、做它内部做不到的计算、操作用户专属数据、触发真实世界动作。

---

## 三、关键概念辨析：function calling vs tool calling（本章独有，面试加分）

作者明确点出一个措辞问题：

> "function calling" 只描述了"调用预定义的函数"；但 agent 的能力其实远超"调函数"。一个"工具（tool）"可以是：传统函数、复杂的 API 端点、一次数据库请求、甚至**发给另一个专职 agent 的指令**。

所以更准确的说法是 **tool calling（工具调用）**——它把 agent 想象成一个"**编排者（orchestrator）**"，跨一个多样化的数字资源 + 智能实体的生态去调度：主 agent 可以把复杂数据分析任务委派给"分析师 agent"，也可以通过 API 查外部知识库。

**面试一句话**：function calling 是"调函数"的窄概念，tool calling 是"调一切可执行单元（函数/API/DB/别的 agent）"的宽概念——后者才体现 agent 作为编排者的全貌。

---

## 四、6 个应用场景（广度）

| # | 场景 | 工具 | Agent 流程 |
|---|---|---|---|
| 1 | 外部信息检索 | 天气 API | 问伦敦天气 → 调 weather 工具("London") → 拿数据 → 组织回答 |
| 2 | 数据库/API 交互 | 库存 API | 问"X 有货吗" → 调库存 API → 返回库存数 |
| 3 | 计算与数据分析 | 计算器、行情 API | 查 AAPL 现价 + 算 100 股@150 的盈利 → 先调行情再调计算器 |
| 4 | 发通信 | 发邮件 API | 提取收件人/主题/正文 → 调发邮件工具 |
| 5 | 执行代码 | 代码解释器 | 给 Python 片段问"这段干嘛" → 解释器跑代码看输出 |
| 6 | 控制设备/系统 | 智能家居 API | "关客厅灯" → 调智能家居工具 |

**与 4.2 前沿方向的映射**（本章是"为什么"，4.2 是"发展成什么"）：

| 本章场景 | 对应前沿 | 说明 |
|---|---|---|
| 1、2、4、6 检索/API/通信/设备 | MCP | 统一连接工具与服务，解决接口碎片化 |
| 5 执行代码 | 代码执行器（Code Interpreter / ADK `BuiltInCodeExecutor`） | 沙箱里跑确定性代码，不是 GUI 操作 |
| 第三章"tool=发给另一个 agent 的指令" | A2A（Agent↔Agent） | 委派给专职 agent，才是 A2A 的原始出处 |

> 澄清：**Computer Use / Browser Use** 是"从有 API 的工具延伸到无 API 界面"的独立延伸（4.2 已讲），**不挂在场景 5** 下——场景 5 的"执行代码"对应的是沙箱代码执行器，不是"操作浏览器/看屏幕"。

---

## 五、具体怎么做（三套框架代码）

### 5.1 LangChain 版 —— `@tool` + `create_tool_calling_agent`

以下为**可运行代码**（按原书 p80–82 复原，略去环境配置）：

```python
import asyncio
from langchain_core.tools import tool as langchain_tool
from langchain_core.prompts import ChatPromptTemplate
from langchain.agents import create_tool_calling_agent, AgentExecutor

# 定义工具：用装饰器 + docstring（docstring 就是工具的"描述"，会被喂给模型）
@langchain_tool
def search_information(query: str) -> str:
    """Provides factual information on a given topic. Use this tool to find answers
    to phrases like 'capital of France' or 'weather in London?'."""
    simulated_results = {
        "weather in london": "The weather in London is currently cloudy, 15°C.",
        "capital of france": "The capital of France is Paris.",
    }
    return simulated_results.get(query.lower(), f"No specific info for '{query}'.")

tools = [search_information]

# prompt 里的 agent_scratchpad 是必须占位符，存 agent 的中间思考步骤
agent_prompt = ChatPromptTemplate.from_messages([
    ("system", "You are a helpful assistant."),
    ("human", "{input}"),
    ("placeholder", "{agent_scratchpad}"),
])

agent = create_tool_calling_agent(llm, tools, agent_prompt)
agent_executor = AgentExecutor(agent=agent, tools=tools, verbose=True)

# 以下 await 需在 async 函数内执行（原书用 asyncio.run 驱动）
async def run_agent(query: str):
    return await agent_executor.ainvoke({"input": query})

result = asyncio.run(run_agent("What is the capital of France?"))
```

**关键点**：
- `@tool` 装饰器的 **docstring 就是工具的 description**（模型的"说明书"）；
- `agent_scratchpad` 是必须占位符（存 agent 的中间思考步骤）。

### 5.2 CrewAI 版 —— `@tool` + Agent + Task + Crew

强调工具**返回干净数据或抛异常**（不返回错误字符串）：

```python
from crewai import Agent, Task, Crew
from crewai.tools import tool

@tool("Stock Price Lookup Tool")
def get_stock_price(ticker: str) -> float:
    """Fetches the latest simulated stock price for a ticker. Raises ValueError if not found."""
    simulated_prices = {"AAPL": 178.15, "GOOGL": 1750.30, "MSFT": 425.50}
    price = simulated_prices.get(ticker.upper())
    if price is not None:
        return price
    raise ValueError(f"Simulated price for ticker '{ticker.upper()}' not found.")

analyst = Agent(
    role='Senior Financial Analyst',
    goal='Analyze stock data using provided tools and report key prices.',
    tools=[get_stock_price],
    allow_delegation=False,
)
task = Task(
    description="查 AAPL 当前模拟股价；找不到就明确说无法获取。",
    expected_output="一句话报出 AAPL 股价，找不到就明确说明。",
    agent=analyst,
)
crew = Crew(agents=[analyst], tasks=[task])
result = crew.kickoff()
```

**关键点（工程最佳实践）**：工具**成功返回干净数据（float），失败抛 Python 异常**，而不是返回错误字符串——这样 agent 能正确处理成功/失败两种情况，工具也更可复用。

### 5.3 Google ADK 版 —— 原生内置工具

ADK 提供大量**原生内置工具**，直接挂，代码最简洁：

```python
from google.adk.agents import LlmAgent
from google.adk.code_executors import BuiltInCodeExecutor
from google.adk.tools import google_search

# 搜索 agent：内置 google_search 工具
root_agent = LlmAgent(name="basic_search_agent", model="gemini-2.0-flash-exp",
    instruction="I can answer your questions by searching the internet.",
    tools=[google_search])

# 代码执行 agent：内置沙箱 Python 解释器（做确定性计算，弥补 LLM 算不准）
code_agent = LlmAgent(name="calculator_agent", model="gemini-2.0-flash",
    code_executor=BuiltInCodeExecutor(),
    instruction="当给定数学表达式时，写并执行 Python 代码计算，只返回数值结果")
```

**关键点**：ADK 的 `google_search`（网络搜索）、`BuiltInCodeExecutor`（沙箱代码执行，用于"需要确定性逻辑和精确计算"的场景）、`VSearchAgent`（企业知识库检索）都是开箱即用的原生工具。

**三套框架对比（面试亮点）**：

| 维度 | LangChain | CrewAI | Google ADK |
|---|---|---|---|
| 定义工具 | `@tool` 装饰器 | `@tool("名字")` | 原生内置工具 |
| 绑定方式 | `create_tool_calling_agent` | `Agent(tools=[...])` | `LlmAgent(tools=[...])` |
| 编排 | `AgentExecutor` | `Task` + `Crew.kickoff()` | `Runner` |
| 特点 | 显式、可控 | 角色/目标/任务三层 | 开箱即用、代码最简洁 |

### 5.4 Vertex Extensions（原书本节特有，企业级工具）

原书在 ADK 之后还专门讲了 **Vertex Extensions**（Vertex AI 的扩展机制），这是 4.2 没覆盖的原生内容：

- **是什么**：把外部 API 包装成**结构化的 API wrapper**，供 agent 调用，重点是**企业级安全、隐私、性能**（统一鉴权、审计、配额管理）。
- **关键区别（面试加分）**：**Vertex AI 会自动执行 extensions**；而 **function calls 需要用户/客户端手动执行**。换句话说，extension 是"平台托管、自动执行"的工具，function calling 是"模型提议、外部执行"的工具——一个是托管服务，一个是协议。

> 这一区别也解释了为什么企业倾向用托管的 extension：安全边界、执行责任、审计都在平台侧统一管理。

---

## 六、前沿延伸（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状（4.2 已覆盖 MCP/Computer Use/Browser Use/A2A/CLI Agent 的机制细节，此处补 4.2 也没有的增量）。

1. **MCP 成为事实标准**：2025 年 MCP 已被 Claude、ChatGPT、VS Code、Cursor 等主流应用采纳，从"提案"变成"基础设施"，工具调用进入"一次暴露、到处可用"时代。
2. **函数调用评测 BFCL**（Berkeley Function Calling Leaderboard）：用标准化的函数调用数据集评估各模型"调哪个工具、传什么参数"的准确率，已成为横向比较模型工具调用能力的通用基准——面试里提到 BFCL 能体现你对评测的了解。
3. **Tool-selection 挑战**：工具数量一多（几十上百个），模型在"海量工具里选对那个"会出错、延迟上升。2026 的应对：工具分组/命名空间、先做一次**工具路由**（回顾第 2 章 Routing）、工具描述做 RAG 检索只注入相关的几个。
4. **Structured Outputs / JSON Schema 强制**：主流模型现在能**强制**按给定 JSON Schema 输出（OpenAI Structured Outputs、Gemini response_schema 等），让"模型生成的工具调用参数"结构保证正确，减少解析失败——这是 Function Calling 可靠性的一次重要升级。

---

## 七、和已有笔记的去重衔接

- **4.2 已讲透**：Function Calling 本质（结构化 JSON）、JSON Schema、三步流程、训练时如何学会调工具、MCP/Computer Use/Browser Use/A2A/CLI Agent 前沿全景。
- **本章增量**：六步完整流程、function calling vs tool calling 辨析、三套框架可运行代码（LangChain/CrewAI/ADK）、6 个应用场景与 4.2 前沿方向的映射、工具"返回干净数据或抛异常"的工程实践。

---

## 八、面试怎么答

**Q0（Rule of thumb）：什么时候用 Tool Use？**

> 只要 agent 需要**突破模型内部知识去和外部世界交互**——实时数据、私有数据、精确计算、执行代码、触发动作——就用 Tool Use。这是把"语言模型"升级成"能感知、推理、行动的 agent"的关键一步。

**Q1：function calling 和 tool calling 的区别？**

> function calling 是"调预定义函数"的窄概念；tool calling 更广——工具可以是函数、API 端点、数据库请求、甚至另一个 agent 的指令。tool calling 体现 agent 作为"编排者"跨资源生态调度的全貌。

**Q2：Tool Use 的完整流程？**

> 六步：定义工具 → 模型决策是否调 → 生成结构化调用（JSON 名字+参数）→ 编排层执行工具 → 结果返回 → 模型再处理（组织答案或调下一个工具）。

**Q3：为什么工具要"返回干净数据或抛异常"，而不是返回错误字符串？**

> 返回错误字符串会让 agent 难以判断成败、把错误当正常结果处理；抛 Python 异常让框架能捕获、让 agent 明确知道"这一步失败了"并决定下一步。同时工具更可复用。

**Q4：三套框架实现 Tool Use 的差异？**

> LangChain 用 @tool + create_tool_calling_agent + AgentExecutor 显式绑定；CrewAI 用 @tool + Agent/Task/Crew 三层；ADK 靠原生内置工具（google_search、BuiltInCodeExecutor）开箱即用。

**Q5：MCP 和 Function Calling / Tool Calling 的区别？**

> Function Calling / Tool Calling 是"模型怎么决定并调用工具"的机制（协议层面）；MCP 是"工具怎么连接到 agent"的标准（连接层面）。一个解决"调"，一个解决"连"，互补——MCP 让按标准暴露的工具能被任何 agent 通过 function calling 调用。

**Q6：Vertex Extensions 和 Function Calling 的关键区别？**

> Extension 是"平台托管、自动执行"的工具（企业级安全/隐私/性能统一管理）；Function Calling 是"模型提议、外部执行"的工具（用户/客户端手动执行）。前者是托管服务，后者是协议。

---

## 本章小结

1. Tool Use = 让 agent 调外部函数/API/服务/代码，由 LLM 决定何时调、调哪个、传什么参。
2. 六步流程：定义 → 决策 → 生成调用 → 执行 → 观察 → 再处理。
3. function calling（窄，调函数）→ tool calling（宽，调一切可执行单元，体现编排者定位）。
4. 三套框架：LangChain `@tool` / CrewAI `@tool`+Crew / ADK 原生内置工具。
5. 工程实践：工具返回干净数据或抛异常，而非错误字符串。
6. 与 4.2 衔接：本章讲"为什么"，4.2 讲"前沿形态"（MCP/Computer Use/Browser Use/A2A/CLI Agent）。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
