---
title: 第 10 章：MCP（Model Context Protocol）
description: LLM 要当 agent，必须能访问当前数据、用外部软件、执行具体操作。但如果没有标准化通信，每接一个工具/数据源都要写一套定制集成——不可复用、难扩展。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - MCP
  - 工具连接
  - 面试
readingTime: 约 9 分钟
---

# 第 10 章：MCP（Model Context Protocol）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 10 章，书 p164–179
> 去重说明：本章与 [4.2 工具调用 + Agent 前沿（MCP / Computer Use / Browser Use / A2A / CLI Agent）](/agent/tools-frontier) 重叠。4.2 已讲透 MCP 的本质（USB-C 类比）、客户端-服务器架构、三个原语（tools/resources/prompts）+ JSON-RPC 方法、两种传输（STDIO / Streamable HTTP）、发现机制。本章的**增量**是：核心反思（MCP 是"agentic interface 契约"、底层 API 质量、agent 友好数据格式）、MCP vs Tool Function Calling 完整对比表、四大组件+五步交互流程、9 个应用场景、ADK + FastMCP 可运行代码。故**引用 4.2 + 补增量**，不重复 4.2 已讲透的协议机制。

---

## 一、这是什么（上下文）

LLM 要当 agent，必须能**访问当前数据、用外部软件、执行具体操作**。但如果没有标准化通信，每接一个工具/数据源都要写一套定制集成——不可复用、难扩展。

**一句话定义**：MCP 是**标准化 LLM 和外部资源通信的开放标准**——一个"万能适配器"，让任何 LLM 插进任何外部系统/数据库/工具，不用每个都做定制集成。

**客户端-服务器架构**：MCP server **暴露**三类东西（resources 数据、prompts 模板、tools 可执行函数），MCP client（LLM 宿主应用或 agent 本身）**消费**它们。

---

## 二、本章最独到的反思（4.2 没有，面试加分）

作者给出两个深刻的告诫：

> **MCP 是"agentic interface 的契约"，但它的效果严重依赖底层 API 的设计。**

**告诫 1：别只把遗留 API 原样包一层**。如果工单系统的 API 只能一条条取完整工单详情，agent 想"总结高优先级工单"就会又慢又不准。真正有效的做法是**给底层 API 加确定性能力（filtering、sorting）**，帮助非确定性的 agent 高效工作。**agent 不会魔法般地替代确定性工作流，反而更需要强确定性支持。**

**告诫 2：数据格式要 agent 友好**。如果一个文档存储的 MCP server 返回 PDF 文件，而消费的 agent 不会解析 PDF，那基本没用。更好的做法是先做一个返回 **Markdown 文本**的 API，让 agent 真正能读。**开发者要关心的不只是"连接"，更是"交换的数据本身"。**

---

## 三、MCP vs Tool Function Calling（完整对比，本章核心）

| 维度 | Tool Function Calling | MCP |
|---|---|---|
| **标准化** | 专有、厂商特定（各家格式不同） | 开放标准，跨 LLM/工具互操作 |
| **范围** | LLM 请求执行某个特定预定义函数的直接机制 | LLM 和外部工具**发现**和**通信**的框架 |
| **架构** | LLM 和应用工具处理逻辑的一对一 | 客户端-服务器 |
| **发现** | 显式告知有哪些工具 | **动态发现**（client 查询 server 的能力清单） |
| **复用** | 工具和特定应用/LLM 紧耦合 | 可复用的独立 MCP server，任何兼容应用都能用 |

**一个比喻**：function calling 是"给 AI 一套定制的扳手螺丝刀"（固定任务高效）；MCP 是"万能标准插座系统"（不提供工具，但让任何厂商的合规工具都能插上用，动态扩展）。

**补充考量（本章列出的 8 个方面）**：Tool vs Resource vs Prompt 的角色区分、Discoverability（动态发现）、Security（认证授权）、Implementation（FastMCP 等 SDK 简化）、Error Handling（错误回传让 LLM 换方案）、Local vs Remote Server、On-demand vs Batch、Transportation（STDIO vs Streamable HTTP/SSE）。

---

## 四、四大组件 + 五步交互流程

**四大组件**：**LLM**（核心智能，决策何时访问外部）→ **MCP Client**（包装 LLM，翻译意图为符合 MCP 标准的请求）→ **MCP Server**（外部世界的网关，暴露 tools/resources/prompts）→ **3P Service**（可选，真正的外部工具/数据源）。

**五步流程**：
1. **Discovery**：client 代 LLM 查询 server 的能力清单；
2. **Request Formulation**：LLM 决定用某个工具，指定参数；
3. **Client Communication**：client 发标准化调用；
4. **Server Execution**：server 认证、校验、执行，调底层 API；
5. **Response and Context Update**：标准化响应回传，更新 LLM 上下文。

---

## 五、9 个应用场景

| # | 场景 |
|---|---|
| 1 | 数据库集成（查 BigQuery 实时数据、生成报告） |
| 2 | 生成式媒体编排（Imagen 图 / Veo 视频 / Chirp 3 HD 语音 / Lyria 音乐） |
| 3 | 外部 API 交互（天气、股价、邮件、CRM） |
| 4 | 基于推理的信息抽取（比传统搜索精确，抽取精确条款/数字/陈述） |
| 5 | 自定义工具开发（FastMCP 暴露内部函数） |
| 6 | 标准化 LLM↔应用通信 |
| 7 | 复杂工作流编排（取客户数据 → 生成营销图 → 写邮件 → 发送） |
| 8 | IoT 设备控制 |
| 9 | 金融服务自动化 |

---

## 六、具体怎么做（代码，ADK + FastMCP）

### 6.1 用 MCPToolset 连本地文件系统 MCP server

```python
from google.adk.agents import LlmAgent
from google.adk.tools.mcp_tool.mcp_toolset import MCPToolset, StdioServerParameters

root_agent = LlmAgent(
    model='gemini-2.0-flash',
    name='filesystem_assistant_agent',
    instruction='Help the user manage their files. You can list files, read files, and write files.',
    tools=[
        MCPToolset(connection_params=StdioServerParameters(
            command='npx',
            args=["-y", "@modelcontextprotocol/server-filesystem", TARGET_FOLDER_PATH],
        )),
    ],
)
```

**连接方式**：`npx`（Node MCP server）、`python3`（本地 Python 脚本）、`uvx`（隔离 Python 环境）；远程则用 `HttpServerParameters(url=...)`。

### 6.2 用 FastMCP 写 MCP server

```python
from fastmcp import FastMCP
mcp_server = FastMCP()

@mcp_server.tool
def greet(name: str) -> str:
    """Generates a personalized greeting."""   # docstring 自动变成工具的 description
    return f"Hello, {name}! Nice to meet you."

if __name__ == "__main__":
    mcp_server.run(transport="http", host="127.0.0.1", port=8000)
```

**关键点**：FastMCP 的 **docstring + type hints 自动生成 schema**（和 LangChain `@tool` 同理）；`tool_filter` 可以限制暴露哪些工具（如只暴露 `greet`）。

---

## 七、前沿对照（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状（4.2 只覆盖到"2024 底被采纳"，此处补 2025–2026 演进）。

1. **规范演进**：2025 年 3 月和 6 月两次修订，**Streamable HTTP 取代 SSE 成为默认远程传输**（SSE 降级），统一了远程传输方式。
2. **生态成熟**：官方多语言 SDK（TypeScript / Python / Java / Kotlin / C# / Go）、**MCP Registry**（集中发现服务器）、以及 OpenAI ChatGPT / Agents SDK、Gemini、Microsoft Copilot Studio 等**原生采纳**——MCP 从"提案"变成"默认基础设施"。
3. **定位清晰**：**MCP（连工具）与 A2A（连 Agent）互补**，A2A 已捐给 Linux Foundation。企业架构里"工具层用 MCP、Agent 间用 A2A"成为标准分工。

---

## 八、和已有笔记的去重衔接

- **4.2 已讲透**：MCP 本质（USB-C）、客户端-服务器、三个原语 + JSON-RPC 方法、两种传输、发现机制。
- **本章增量**：核心反思（契约 vs 底层 API 质量、agent 友好数据）、MCP vs Function Calling 完整对比、四大组件+五步流程、9 个场景、ADK + FastMCP 代码。

---

## 九、面试怎么答

**Q0（Rule of thumb）：什么时候用 MCP？**

> 构建**复杂、可扩展、企业级** agent 系统、需要和多样化且不断演化的外部工具/数据源/API 交互时用 MCP；当跨 LLM/工具的互操作是刚需、或 agent 需要**动态发现新能力而不用重新部署**时用 MCP。简单固定函数用直接 function calling 就够。

**Q1：MCP 和 Tool Function Calling 的区别？**

> Function calling 是"LLM 直接调某个预定义函数"的一对一机制，专有、厂商特定、工具和应用紧耦合；MCP 是"LLM 和外部工具发现+通信"的开放标准，客户端-服务器、动态发现、可复用独立 server。简单固定场景用 function calling，复杂互操作系统用 MCP。

**Q2：MCP 的三个原语是什么？**

> resources（静态数据）、tools（可执行函数）、prompts（交互模板）——这条 4.2 已讲透。

**Q3：MCP 有哪些坑？**

> 两个：① 只把遗留 API 原样包一层，agent 反而又慢又不准——要给底层 API 加 filtering/sorting 等确定性能力；② 返回 agent 读不了的数据格式（如 PDF），应先转成 agent 友好的 Markdown 文本。本质：agent 不会替代确定性工作流，反而更需要强确定性支持。

---

## 本章小结

1. MCP = 标准化 LLM↔外部资源的开放标准，万能适配器。
2. 核心反思：MCP 的契约保证的是"接口标准化"，不保证底层 API 质量与数据格式是否 agent 友好。
3. MCP vs Function Calling：开放标准/动态发现/可复用 server vs 专有/一对一/紧耦合。
4. 四大组件（LLM/Client/Server/3P）+ 五步流程（发现→构造→通信→执行→更新）。
5. 落地：ADK MCPToolset 连 server，FastMCP 写 server（docstring 自动生成 schema）。
6. 前沿：Streamable HTTP 成默认、MCP Registry、多语言 SDK、与 A2A 互补。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
