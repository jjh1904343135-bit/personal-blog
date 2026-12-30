---
title: 4.2 工具调用 + Agent 前沿（MCP / Computer Use / Browser Use / A2A / CLI Agent）
description: 工具调用的工程标准 + 当前 Agent 最前沿方向，含具体实现机制。
date: 2026-12-01
category: Agent
tags:
  - agent
  - 工具调用
  - MCP
  - A2A
  - ComputerUse
readingTime: 约 12 分钟
---

# 4.2 工具调用 + Agent 前沿（MCP / Computer Use / Browser Use / A2A / CLI Agent）

> 所属：阶段4 · Agent 专项
> 本篇定位：工具调用的工程标准 + 当前 Agent 最前沿方向，含具体实现机制。
> 写法约定：上下文 → 本质 → 具体怎么实现 → 面试怎么答。

---

## 一、上下文：先讲「工具调用」这个地基

4.1 讲了 ReAct——模型靠「思考→行动→观察」循环用工具。但 ReAct 有工程问题：**让模型输出 `Search[奥罗维尔山脊]` 这种自定义格式，再靠正则解析，太脆**——格式一错就崩。

**Function Calling（函数调用）** 就是把这个机制**标准化**。它是所有 Agent 工具机制的地基，先讲透。

### 1.1 Function Calling 的本质

> 不再让模型输出「自由文本格式」，而是输出一个「结构化、机器可读」的函数调用指令，指定调哪个函数、传什么参数。

你把「有哪些工具」以 **JSON Schema** 形式告诉模型，模型要调工具时输出标准 JSON：

```json
{"name": "get_weather", "arguments": {"city": "北京"}}
```

而不是写一段需要正则解析的话。**稳定、可靠、好对接。**

### 1.2 具体流程（三步）

```
第1步：定义工具（JSON Schema）→ 告诉模型「你有这些工具」
第2步：模型决定调工具时，输出结构化指令 {"name":..., "arguments":...}
第3步：程序执行工具，把结果作为一条消息喂回模型，模型继续
```

### 1.3 模型怎么学会「什么时候调工具」

训练时，把大量「**问题 + 该不该调工具 + 调哪个 + 传什么参**」的数据喂给模型，让它学会：

- 看到「今天天气怎么样」→ 需要调 `get_weather`；
- 看到「你好」→ 不调工具，直接回答。

> 本质：**Function Calling 把「工具决策」也当成一种「语言任务」来训练。模型学的不是新能力，而是「识别这个输入需要用工具、用哪个、参数填什么」。**

---

## 二、MCP：给「工具连接」定一个「USB-C」标准

### 2.1 上下文：工具的「接口地狱」

Function Calling 解决「模型怎么调工具」，但没解决「**工具怎么连到 Agent**」。现实中每个工具、数据源都有自己的接口，让 Agent 连 100 个工具就得写 100 个适配器，换一个 AI 应用就要重写一遍。

### 2.2 MCP 的本质（官方类比）

> **MCP 之于 AI 应用，就像 USB-C 之于电子设备。**

USB-C 之前每个设备有自己的接口；定了一个统一标准后，一个接口通吃。MCP 做同样的事，对象是「**AI Agent 和工具/数据源之间的连接**」：工具按 MCP 标准暴露一次，任何支持 MCP 的应用都能连。

### 2.3 具体怎么实现（技术细节）

MCP 是**客户端-服务器架构**，分两层：

**① 数据层（Data Layer）——基于 JSON-RPC 2.0**

核心是三个「原语（primitive）」和对应的标准方法：

| 原语 | 作用 | 对应方法 |
|---|---|---|
| **Tools（工具）** | 可执行函数（查库、调 API） | `tools/list`（发现）、`tools/call`（执行） |
| **Resources（资源）** | 数据源（文件内容、数据库记录） | `resources/list`、`resources/read` |
| **Prompts（提示）** | 可复用的模板（system prompt、few-shot） | `prompts/list`、`prompts/get` |

**发现（Discovery）**：客户端先发 `initialize` 请求问「你支持哪些能力/版本」。

**② 传输层（Transport Layer）——两种传输方式**

- **STDIO transport**：本地进程间通过标准输入/输出通信（本地 MCP 服务器用，无网络开销）；
- **Streamable HTTP transport**：远程服务器用 HTTP POST + SSE 流式（支持 OAuth/API key 认证）。

**一个完整的工具调用流程（JSON-RPC）：**

```json
// 1. 发现工具
{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
// → 服务器返回工具列表（每个含 name、description、inputSchema）

// 2. 调用工具
{"jsonrpc":"2.0","id":3,"method":"tools/call",
 "params":{"name":"weather_current","arguments":{"location":"北京","units":"metric"}}}
// → 服务器执行，返回结果 content
```

> 一句话本质：**MCP = 「工具连接的 USB-C」。用 JSON-RPC 定义 `tools/list`/`tools/call` 等标准方法 + STDIO/HTTP 两种传输，让工具写一次、到处可用，解决接口碎片化。**

### 2.4 为什么重要

它解决了 Agent 生态的碎片化。2024 年底 Anthropic 提出后几乎被全行业采纳（Claude、ChatGPT、VS Code、Cursor 都支持），是当前 Agent 最核心的基础设施标准。

---

## 三、Computer Use：让 Agent「像人一样操作电脑」

### 3.1 上下文：工具调用的局限

Function Calling 和 MCP 解决「调定义好的工具/API」。但大量工作**没有 API**：老旧内部系统、网页表格、桌面软件。

### 3.2 本质（Claude Computer Use 为例）

Claude 的 Computer Use 让模型能：

> **看着屏幕（截图）→ 移动鼠标 → 点击按钮 → 键盘打字**，像人一样用电脑。

**具体机制（循环）：**

1. 模型「看」当前屏幕**截图**；
2. 决定下一步动作（移动到坐标点击、输入文字……）；
3. 执行动作，再截图看结果，循环。

### 3.3 和 Function Calling 的本质区别（面试重点）

| | Function Calling | Computer Use |
|---|---|---|
| 能做的事 | 只有「有 API」的事 | 「人能用鼠标键盘做的事」几乎都能做 |
| 通用性 | 受限 | 天花板极高 |
| 可靠性 | 稳定 | 难、慢、易错（官方承认滚动/拖拽仍困难） |

> 一句话：**Function Calling 只能调 API，Computer Use 能操作任意无 API 的界面，通用性天花板更高，但还不够可靠。** 这是 Agent 能力的上限方向。

---

## 四、Browser Use：让 Agent 操作浏览器

### 4.1 上下文：浏览器是「最常用的电脑操作」

Computer Use 范围最大但最难。**Browser Use** 聚焦「只操作浏览器」，性价比更高——大量 Agent 任务就是上网查资料、填表单、点按钮。

### 4.2 本质（Browser Use 库为例）

官方 readme 一句话点破核心：

> **「模型 + 一个 REPL + CDP，这就是整个 Agent。」**

逐个拆：

- **模型**：决策「下一步在网页做什么」；
- **REPL**：持久的 Python 执行环境，模型生成的操作是 **Python 代码**，由 REPL 执行；
- **CDP（Chrome DevTools Protocol）**：直接控制 Chrome/Chromium 的底层协议，真正导航、点击、填表。

**流程**：任务给 Agent → 模型生成「浏览器动作」的 Python 代码 → REPL 执行、驱动真实浏览器 → 结果返回模型 → 继续。

### 4.3 为什么重要

它让 Agent 做**真实网页操作**：导航、点元素、填表单、上传下载、甚至解验证码。把「Agent 推理」和「人类式浏览器操作路径」结合起来。

> 一句话：**Browser Use = 模型 + 代码执行 + 浏览器控制协议，让 Agent 真刀真枪操作浏览器，而非只调搜索 API。**

---

## 五、A2A：Agent 与 Agent 之间怎么「对话」

### 5.1 上下文：Agent 越来越多了，怎么协作

MCP 解决「Agent 连工具」。但多个 Agent 之间怎么通信协作？LangChain 写的 Agent 怎么和 CrewAI 写的配合？

### 5.2 A2A 的本质

A2A（Agent2Agent）是**开放协议**，让不同框架、不同厂商的 Agent 互相通信协作。它和 MCP 是一对，官方对比很精辟：

> **「MCP 把 Agent 连接到工具、API、数据；A2A 把 Agent 连接到其他 Agent。」**

- MCP：Agent ↔ 工具；
- A2A：Agent ↔ Agent。

### 5.3 具体怎么实现（技术细节）

A2A 分三层：

**① 数据模型（Protocol Buffers 定义）**：规范消息结构。

**② 核心操作：**

| 操作 | 作用 |
|---|---|
| **Send Message** | 发起交互，返回 Task |
| **Get Task / List Tasks** | 查任务状态、产物 |
| **Cancel Task** | 取消进行中的任务 |
| **Subscribe to Task** | 建立流式连接收更新 |
| **Push Notification Config** | 配置 webhook 推送 |

**③ 传输绑定**（三种等价）：
- **JSON-RPC 2.0**（方法如 `SendMessage`）；
- **gRPC**（原生 Protocol Buffers）；
- **HTTP+JSON/REST**（流式用 SSE）。

**关键概念：Agent Card（代理名片）**——一个「自描述清单」，通过 `.well-known/agent.json` 发布，包含身份、能力、技能、安全方案、接口。别的 Agent 靠它来**发现**和**理解**这个 Agent。

> 一句话本质：**A2A = Agent 之间的通信协议。靠 Agent Card 自描述 + SendMessage/GetTask 等标准操作 + JSON-RPC/gRPC/REST 传输，让异质 Agent 能发现、委派、协作，且不暴露内部逻辑。MCP 连工具、A2A 连 Agent，互补。**

---

## 六、CLI Agent：终端里的编码智能体（最前沿、发展最快）

### 6.1 上下文：Agent 的最新形态

前面讲的都是「通用 Agent 框架」。但 2025 年以来，**最火、最先进、真正落地**的 Agent 形态，其实是**终端 CLI 编码 Agent**——直接在命令行里干活的全能助手。

代表：**Claude Code**（Anthropic）、**Codex CLI**（OpenAI）。

### 6.2 它们是什么、怎么实现

**Claude Code** 是 Anthropic 的终端编码 Agent，核心能力：

- **文件操作 + 代码库探索**：读文件、改代码、agentic search 理解项目结构；
- **执行命令**：在终端跑测试、脚本；
- **Git 集成**：读 issue、写代码、跑测试、开 PR；
- **权限模式**：控制自治程度，auto 模式下对高风险操作先检查再执行。

安装（CLI 用法）：

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

**Codex CLI** 是 OpenAI 的轻量终端编码 Agent（开源，Apache-2.0），安装：

```bash
npm install -g @openai/codex    # 或 brew install --cask codex
codex                            # 启动交互会话
codex app                        # 桌面应用
```

### 6.3 为什么 CLI Agent 是「当前最重要」的形态（面试必答）

1. **真正落地**：不是框架 demo，是每天被大量开发者实际使用的工作工具；
2. **闭环完整**：能读代码 → 改代码 → 跑测试 → 提 PR，一个完整软件开发闭环；
3. **通过 MCP 扩展**：Claude Code 通过 MCP 连接 GitHub、Git 等，验证了 MCP 的实际价值；
4. **代表了趋势**：Agent 从「聊天里调个工具」进化成「在真实环境里自主完成长任务」（几小时甚至几天）。

> 一句话：**CLI Agent（Claude Code / Codex CLI）是 Agent 从「框架」走向「真实工作工具」的标志——能在终端里自主读码、改码、跑测试、提 PR，并通过 MCP 扩展能力。**

---

## 七、Agent 前沿全景图

```
              Agent（大模型 + 循环）
                    │
   ┌────────┬───────┼────────┬──────────┐
   │        │       │        │          │
 连工具   连Agent  操作电脑  操作浏览器  终端干活
 (MCP)    (A2A)   (Computer  (Browser   (CLI Agent:
  │        │        Use)     Use)      Claude Code/
 标准接口  标准通信                           Codex CLI)
 解决碎片  解决协作
```

**六个方向一句话记忆：**

| 方向 | 一句话 |
|---|---|
| **MCP** | 工具连接的 USB-C，`tools/list`+`tools/call` 标准，Agent↔工具 |
| **A2A** | Agent↔Agent 协议，靠 Agent Card + SendMessage，和 MCP 互补 |
| **Computer Use** | 看屏幕点鼠标打字，操作任意无 API 界面 |
| **Browser Use** | 模型 + REPL + CDP，真操作浏览器 |
| **CLI Agent** | Claude Code / Codex CLI，终端里自主编码，Agent 的真正落地形态 |

---

## 八、面试怎么答

**Q：Function Calling 和 ReAct 的区别？**

> 「ReAct 靠模型输出自由文本、正则解析，脆弱；Function Calling 把工具调用标准化成结构化 JSON（name+arguments），稳定可靠，是 ReAct 的工程标准化版。」

**Q：MCP 是什么？解决了什么？**

> 「MCP 是工具连接标准，类比 USB-C。用 JSON-RPC 定义 tools/list、tools/call 等标准方法，STDIO/HTTP 两种传输。之前每个工具要针对每个应用各写一套适配器，MCP 让工具按标准暴露一次、到处可用，解决碎片化。」

**Q：MCP 和 A2A 的区别？**

> 「MCP 连 Agent 和工具/数据，A2A 连 Agent 和 Agent。一个解决'连工具'，一个解决'连智能体'，互补。」

**Q：Computer Use 和 Function Calling 的本质区别？**

> 「Function Calling 只能调有 API 的工具；Computer Use 让 Agent 像人一样看屏幕、点鼠标、打字，能操作任何无 API 的界面，通用性天花板更高，但更难更慢、还不够可靠。」

**Q：当前 Agent 最前沿的形态是什么？**

> 「终端 CLI 编码 Agent（Claude Code、Codex CLI）——能在终端自主读码、改码、跑测试、提 PR，通过 MCP 扩展，是 Agent 从框架走向真实工作工具的标志。」

---

**下一篇（4.3）**：讲 **RAG（检索增强生成）**——Agent 的核心能力之一：怎么让模型「外接知识库」，检索、重排、生成三步的原理。
