---
title: 第 15 章：Inter-Agent Communication (A2A)
description: 单个 agent 即使能力很强，面对复杂多面问题也有局限。A2A 让不同框架构建的 agent 协作——无缝协调、任务委派、信息交换。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - A2A
  - 多智能体
  - agent-card
  - 面试
readingTime: 约 10 分钟
---

# 第 15 章：Inter-Agent Communication (A2A)

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 15 章，书 p228–241
> 去重说明：本章与 [4.2 工具调用 + Agent 前沿（MCP / Computer Use / Browser Use / A2A / CLI Agent）](/agent/tools-frontier) 中"A2A"一节重叠。4.2 已讲透 A2A 的本质（Agent↔Agent）、和 MCP 的对比、三层结构（Protobuf / SendMessage/GetTask 等核心操作 / 三种传输绑定）、Agent Card 概念。本章的**增量**是：三大核心角色、4 种交互机制、Agent Card 完整 JSON 示例、3 种发现方式、JSON-RPC 消息格式（sendTask/sendTaskSubscribe）、安全机制、ADK 的 A2A server 代码。故**引用 4.2 + 补增量**，不重复 4.2 已讲透的协议机制。

---

## 一、这是什么（上下文）

单个 agent 即使能力很强，面对复杂多面问题也有局限。A2A 让**不同框架构建的 agent 协作**——无缝协调、任务委派、信息交换。

**一句话定义**：A2A（Agent2Agent）是**让不同 AI agent 框架（LangGraph/CrewAI/ADK）之间通信协作的开放标准**，确保互操作性，不管它们来自哪、用什么框架。

**生态背书（面试加分）**：Atlassian、Box、LangChain、MongoDB、Salesforce、SAP、ServiceNow 支持；微软计划集成进 Azure AI Foundry 和 Copilot Studio。

---

## 二、6 大核心概念（本章骨架）

### 2.1 三大核心角色

- **User**：发起请求；
- **A2A Client（客户端 agent）**：代表用户请求动作/信息；
- **A2A Server（远程 agent）**：提供 HTTP 端点处理请求。关键是**"不透明（opaque）系统"**——client 不需要理解它的内部实现细节。

### 2.2 Agent Card（代理名片）

agent 的数字身份，一个 JSON 文件，包含身份、端点 URL、版本、能力（流式/推送/状态历史）、技能（skills）、默认输入输出模式、认证要求。这是 4.2 已讲的概念，本书给了**完整 JSON 示例**（以 WeatherBot 为例）：

```json
{
  "name": "WeatherBot",
  "description": "Provides accurate weather forecasts and historical data.",
  "url": "http://weather-service.example.com/a2a",
  "version": "1.0.0",
  "capabilities": {
    "streaming": true,
    "pushNotifications": false,
    "stateTransitionHistory": true
  },
  "authentication": { "schemes": ["apiKey"] },
  "defaultInputModes": ["text"],
  "defaultOutputModes": ["text"],
  "skills": [
    {
      "id": "get_current_weather",
      "name": "Get Current Weather",
      "description": "Retrieve real-time weather for any location.",
      "inputModes": ["text"], "outputModes": ["text"],
      "examples": ["What's the weather in Paris?", "Current conditions in Tokyo"],
      "tags": ["weather", "current", "real-time"]
    }
  ]
}
```

> 关键：每个 skill 自带 `examples`（示例问法）和 `tags`，供其他 agent 理解和匹配能力——这是"自动发现 + 理解"的基础。

### 2.3 Agent Discovery（发现，3 种方式）

| 方式 | 做法 | 适用 |
|---|---|---|
| **Well-Known URI** | Agent Card 放标准路径 `/.well-known/agent.json` | 公共/领域专用的广泛自动访问 |
| **Curated Registry** | 中心化目录，可查询 | 企业，需集中管理 + 访问控制 |
| **Direct Configuration** | 直接嵌入或私下共享 | 紧耦合/私有系统 |

### 2.4 Communication and Tasks（通信与任务）

通信围绕**异步 task**（长流程的工作单元，唯一 ID，状态机 submitted → working → `input-required` → completed / failed / canceled，支持并行）。`input-required` 是 A2A 的特色：agent 可**请求补充信息**并维持上下文（多轮对话）。通信通过 **Message**（attributes 元数据 + parts 实际内容，如文本/文件/JSON），产出叫 **artifact**（也可流式增量）。用 **contextId** 分组相关任务、保持上下文。全部走 HTTP(S) + JSON-RPC 2.0。

### 2.5 4 种交互机制（本章重点，4.2 没系统列）

| 机制 | 方法 | 适用 |
|---|---|---|
| 同步 Request/Response | `sendTask` | 快速、立即操作，等一个完整回答 |
| 异步 Polling | `sendTask`（服务端返回 working 状态 + task ID） | 较长任务，client 轮询直到 completed/failed |
| 流式 SSE | `sendTaskSubscribe` | 实时增量结果，持久单向连接 |
| 推送 Webhook | 注册 webhook URL | 超长/资源密集任务，状态变化时服务端推送 |

**A2A 是模态无关的（modality-agnostic）**——不只文本，也支持音频、视频等多模态。

### 2.6 Security（安全机制）

- **mTLS**：加密 + 认证连接，防未授权访问和数据拦截；
- **审计日志**：所有通信留痕，用于问责、排障、安全分析；
- **Agent Card 声明认证**：认证要求显式写在 Agent Card；
- **凭据处理**：OAuth 2.0 token / API key 走 HTTP headers（不暴露在 URL/消息体）。

---

## 三、A2A 的 JSON-RPC 消息格式

**同步（sendTask）**：

```json
{
  "jsonrpc": "2.0", "id": "1", "method": "sendTask",
  "params": {
    "id": "task-001", "sessionId": "session-001",
    "message": {"role": "user", "parts": [{"type": "text", "text": "What is the exchange rate from USD to EUR?"}]},
    "acceptedOutputModes": ["text/plain"], "historyLength": 5
  }
}
```

**流式（sendTaskSubscribe）**：方法名换成 `sendTaskSubscribe`，建立持久连接，服务端持续推增量更新。

> ⚠️ **方法名辨析（面试准确性）**：原书正文写 `sendTask` / `sendTaskSubscribe`，但**原书 Key Takeaways（p240）及现行 spec 用的是 namespaced 方法名 `tasks/send` / `tasks/sendSubscribe`**。书本身前后不一致，面试若被追问"真实 spec 方法名"，答 `tasks/send` 系更准确。

---

## 四、A2A vs MCP（4.2 已讲，这里补精确定位）

> MCP 关注"**为 agent 结构化上下文 + 与外部数据/工具交互**"；A2A 关注"**agent 之间的协调和通信、任务委派**"。MCP 连 Agent↔工具/数据，A2A 连 Agent↔Agent，互补。

---

## 五、4 个应用场景

| # | 场景 |
|---|---|
| 1 | 多框架协作（ADK/LangChain/CrewAI 各自 agent 互通） |
| 2 | 自动化工作流编排（收集 → 分析 → 报告三段 agent 通过 A2A 协作） |
| 3 | 动态信息检索（主 agent 向"数据抓取 agent"要实时行情） |
| 4 | 模块化架构（专职 agent 各自独立跑在不同端口，可扩展分布式） |

---

## 六、具体怎么做（代码，ADK 版）

核心：**AgentCard 定义能力 + ADKAgentExecutor + A2AStarletteApplication**（示意版，省略认证细节）：

```python
from a2a.server.apps import A2AStarletteApplication
from a2a.server.request_handlers import DefaultRequestHandler
from a2a.types import AgentCard, AgentCapabilities, AgentSkill

agent_card = AgentCard(
    name='Calendar Agent',
    url=f'http://{host}:{port}/',
    version='1.0.0',
    defaultInputModes=['text'], defaultOutputModes=['text'],
    capabilities=AgentCapabilities(streaming=True),
    skills=[AgentSkill(id='check_availability', name='Check Availability',
        description="Checks a user's availability...", examples=['Am I free tomorrow?'])],
)

agent_executor = ADKAgentExecutor(runner, agent_card)
request_handler = DefaultRequestHandler(agent_executor=agent_executor, task_store=InMemoryTaskStore())
a2a_app = A2AStarletteApplication(agent_card=agent_card, http_handler=request_handler)
app = Starlette(routes=a2a_app.routes())
uvicorn.run(app, host=host, port=port)
```

**关键点**：AgentCard 就是 A2A 的"数字名片"，声明能力、技能、端点；ADKAgentExecutor 桥接 ADK agent 和 A2A 协议；A2AStarletteApplication 把 agent 暴露成 HTTP 服务。

---

## 七、前沿对照（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状（A2A 领域 2025 年有重大事件）。

1. **捐给 Linux Foundation（2025-09）**：Google 将 A2A 协议捐给 Linux Foundation，数十家成员公司加入治理——A2A 从"Google 主导的开源协议"变成"社区治理的中立标准"，这是面试必提的关键事实。
2. **协议版本迭代**：A2A 已从 v0.2 迭代到 v0.3，方法名统一为 namespaced 形式（`tasks/send` / `tasks/sendSubscribe`）。
3. **A2A ↔ MCP 统一路线（2025-11）**：A2A 与 MCP 宣布深化协作、统一路线（MCP 也拟转 Linux Foundation）——"连工具（MCP）+ 连 Agent（A2A）"两个标准走向一体化治理。
4. **生态工具**：Trickle AI 等工具可视化/追踪 A2A 通信，帮助监控、调试、优化多 agent 系统。

---

## 八、和已有笔记的去重衔接

- **4.2 已讲透**：A2A 本质（Agent↔Agent）、MCP 对比、三层结构、Agent Card 概念、三种传输绑定。
- **本章增量**：三大核心角色、4 种交互机制、Agent Card 完整 JSON、3 种发现方式、JSON-RPC 消息格式、安全机制、ADK A2A server 代码。

> ⚠️ **顺手纠正 4.2 的一处错误**：4.2 写 Agent Card 路径为 `.well-known/agent-card.json`，**正确应为 `.well-known/agent.json`**（原书 p231、本章均正确），以此章为准。

---

## 九、面试怎么答

**Q0（Rule of thumb）：什么时候用 A2A？**

> 需要编排**两个及以上** AI agent 协作时用，尤其它们用不同框架（ADK/LangGraph/CrewAI）。理想场景：模块化应用里专职 agent 各管一段流程（如一个做数据分析、一个做报告生成）；或 agent 需要**动态发现并消费其他 agent 的能力**时。

**Q1：A2A 和 MCP 的区别？**

> MCP 连 Agent↔工具/数据（结构化上下文 + 外部资源）；A2A 连 Agent↔Agent（协调、任务委派、信息交换）。互补——一个解决"连工具"，一个解决"连智能体"。

**Q2：A2A 的 4 种交互机制？**

> 同步（sendTask，快速）、异步轮询（sendTask 返回 working 状态 + task ID，client 轮询）、流式 SSE（sendTaskSubscribe，实时增量）、Webhook 推送（注册 URL，状态变化推送）。超长任务用 webhook，实时用 SSE。

**Q3：Agent Card 是什么？怎么发现？**

> agent 的数字身份（JSON），包含身份、端点、能力、技能、输入输出模式、认证要求。靠它实现自动发现和理解能力。发现方式 3 种：Well-Known URI、Curated Registry、Direct Config。

**Q4：A2A 的安全机制？**

> mTLS（加密认证）、审计日志、Agent Card 声明认证要求、OAuth 2.0/API key 走 HTTP headers。

**Q5：A2A 的 2025–2026 现状？**

> 2025 年 9 月 Google 把 A2A 捐给 Linux Foundation（社区治理中立标准）；协议迭代到 v0.3（方法名 namespaced 化 `tasks/send`）；2025 年 11 月 A2A 与 MCP 宣布统一路线（MCP 拟转 Linux Foundation），"连工具 + 连 Agent"走向一体化治理。

---

## 本章小结

1. A2A = 跨框架 agent 协作的开放 HTTP 标准。
2. 6 概念：三大角色 / Agent Card / 发现 / 通信与任务 / 4 交互机制 / 安全。
3. 4 交互机制：同步 sendTask / 异步轮询 / 流式 sendTaskSubscribe / Webhook。
4. 与 MCP 互补：MCP 连工具，A2A 连 Agent。
5. 落地：AgentCard + ADKAgentExecutor + A2AStarletteApplication 暴露 HTTP 服务。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
