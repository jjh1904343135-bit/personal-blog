---
title: 第 8 章：Memory Management（记忆管理）
description: ⚠️ 两种"三层"的区分（避免混淆）：4.4 的三层是按时间跨度（工作/短期/长期），本章第五节的三层是按内容类型（语义/情景/程序性）——两者维度不同、不冲突，后者是长时记忆内部的再切分。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - memory
  - 记忆
  - 面试
readingTime: 约 12 分钟
---

# 第 8 章：Memory Management（记忆管理）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 8 章，书 p128–147
> 去重说明：本章与 [4.4 Agent 记忆：让模型「记得住」历史](/agent/agent-memory) 重叠。4.4 已讲透**按"时间跨度"分的三层记忆（工作记忆/短期记忆/长期记忆）**、记忆的**提取/检索/更新机制**（多路融合检索、冲突更新、遗忘）、MemGPT/Mem0 前沿实现。本章的**增量**是：短时/长时记忆二分法、ADK 的 Session/State/Memory 三件套（含 State 的 key 前缀作用域）、LangChain/LangGraph 记忆实现代码、Vertex Memory Bank、以及**按"内容类型"分的三层长时记忆（语义/情景/程序性）**。故**引用 4.4 + 补增量**，不重复 4.4 已讲透的时间跨度三层和提取/检索/更新机制。

> ⚠️ 两种"三层"的区分（避免混淆）：4.4 的三层是**按时间跨度**（工作/短期/长期），本章第五节的三层是**按内容类型**（语义/情景/程序性）——两者维度不同、不冲突，后者是长时记忆内部的再切分。

---

## 一、这是什么（上下文）

没有记忆的 agent 是**无状态的**——每轮对话都从零开始，无法维持上下文、无法从经验学习、无法个性化。这对"多轮对话、多步任务、持续改进"是致命的。

**一句话定义**：Memory 是 agent **保留并利用过往交互/观察/学习信息**的能力，让它能做出明智决策、维持对话上下文、随时间改进。

本书用的是**二分法**（和 4.4 的三层互补，见第五节）：

| 类型 | 类比 | 存什么 | 特点 |
|---|---|---|---|
| **短时记忆（Short-Term / Contextual）** | 工作记忆 | 当前处理的、最近访问的信息 | 在**上下文窗口**里，容量有限、随会话结束丢失 |
| **长时记忆（Long-Term / Persistent）** | 知识库 | 跨会话、跨任务、长期保留的信息 | 存在**外部**（DB/知识图谱/向量库），语义检索 |

**两个关键机制（面试必考）**：
- **短时记忆的本质**：对 LLM 来说，短时记忆就是**上下文窗口**——放最近的消息、回复、工具结果、反思。容量有限，所以要"高效管理"：总结旧段落、强调关键细节。所谓"长上下文模型"只是**扩大了短时记忆的容量**，但仍是**易失的**（会话结束就丢）、且每次都要重新处理（贵、低效）。
- **长时记忆的检索**：信息转成向量存进向量库，agent 需要时**查询外部存储 → 检索相关数据 → 整合进短时上下文**。这样把"先验知识"和"当前交互"结合。

---

## 二、6 个应用场景

| # | 场景 | 短时记忆 | 长时记忆 |
|---|---|---|---|
| 1 | 聊天机器人/对话 AI | 记住前几轮输入维持连贯 | 记住用户偏好、历史问题，个性化 |
| 2 | 任务型 agent | 跟踪已完成步骤、当前进度 | 查用户相关数据 |
| 3 | 个性化体验 | — | 存/取偏好、行为、个人信息 |
| 4 | 学习与改进 | — | 存成功策略、错误、新信息（RL agent 也这么存） |
| 5 | 信息检索 RAG | — | 知识库即长时记忆 |
| 6 | 自主系统（机器人/自动驾驶） | 周边环境 | 地图、路线、物体位置 |

---

## 三、ADK 的三件套：Session / State / Memory（本章核心，4.4 没有）

ADK 用三个概念管记忆，这是理解"agent 记忆工程化"的最好入口：

| 概念 | 是什么 | 类比 |
|---|---|---|
| **Session** | 单个对话线程，记录消息/动作（Event）+ 临时数据（State） | 一次会话 |
| **State（session.state）** | Session 里的临时数据，只对当前对话有效 | 会话草稿纸 |
| **Memory** | 可搜索的知识库，来自多个过去会话或外部源 | 长期知识库 |

**为什么要拆成三个概念（设计动机）**：三者的**职责边界**不同——Session 管"会话生命周期"（这段对话的完整事件记录，需要能恢复、能删）；State 管"当前对话的临时工作状态"（小而活、只对当前线程有效）；Memory 管"可搜索的长期知识"（跨会话、语义检索）。拆开才能分别选择不同的存储/持久化策略。

配套两个服务：
- **SessionService**：管理会话生命周期（创建/恢复/记录/删除），有 `InMemorySessionService`（测试，重启即失）/ `DatabaseSessionService`（自管数据库，需 SQLAlchemy）/ `VertexAiSessionService`（GCP 托管，生产可扩展）三种实现；
- **MemoryService**：管理长期知识的存取。

**关键——State 的作用域前缀**（很工程化，面试亮点）：

| 前缀 | 作用域 |
|---|---|
| 无前缀 | 只对当前 session 有效 |
| `user:` | 关联某个用户，跨所有 session |
| `app:` | 所有用户共享 |
| `temp:` | 只对当前处理轮次有效，不持久化 |

> **State 值的类型约束（工程细节）**：State 是 **string key + 可序列化 Python 基本类型**（字符串/数字/布尔/列表/字典）。设计原则：用基本类型、key 命名清晰、**避免深嵌套**、用前缀正确划分作用域。

**更新 State 的两种方式**：
1. **简单方式 `output_key`**：`LlmAgent(output_key="last_greeting")`，Runner 自动把 agent 的最终文本回复存进 state；
2. **标准方式 `EventActions.state_delta`**：复杂更新（一次改多个 key、存非文本、指定 `user:`/`app:` 作用域）时，手动构造 state_delta 字典。

> **重要告诫（原书强调）**：**不要直接改 `session.state` 字典**——绕过标准事件处理机制，改动不会被记录、可能不持久化、有并发问题、不更新时间戳。正确做法是通过 `append_event` 或 `output_key`。

**MemoryService 的实现**：
- `InMemoryMemoryService`：测试用，重启即失；
- `VertexAiRagMemoryService`：生产用，走 Vertex AI RAG，可配置 `similarity_top_k` 和 `vector_distance_threshold`；
- `VertexAiMemoryBankService`：**Memory Bank**——用 Gemini **异步分析对话历史，提取关键事实和用户偏好**，持久化、按 user_id 组织、智能合并新数据并消解矛盾。这是"自动记忆提取"的托管服务。

---

## 四、LangChain / LangGraph 的记忆（代码）

### 4.1 短时记忆 —— 三个层次

```python
# ① 手动管理
from langchain.memory import ChatMessageHistory
history = ChatMessageHistory()
history.add_user_message("I'm heading to New York next week.")
history.add_ai_message("Great! It's a fantastic city.")

# ② 自动集成进 chain
from langchain.memory import ConversationBufferMemory
memory = ConversationBufferMemory()   # memory_key 默认 "history"
memory.save_context({"input": "What's the weather like?"}, {"output": "It's sunny today."})

# ③ 完整例子：{history} 占位符注入 prompt
template = """Previous conversation:\n{history}\n\nNew question: {question}\nResponse:"""
prompt = PromptTemplate.from_template(template)
memory = ConversationBufferMemory(memory_key="history")   # 与 prompt 变量名一致
conversation = LLMChain(llm=llm, prompt=prompt, memory=memory)
```

**关键点**：`memory_key` 必须和 prompt 里的变量名一致；chat model 场景建议 `return_messages=True`（返回 message 对象列表，而非拼接字符串）。

### 4.2 长时记忆 —— LangGraph Store

LangGraph 用 `InMemoryStore`，记忆以 **JSON 文档**存，按 **namespace（像文件夹）+ key（像文件名）** 组织：

```python
from langgraph.store.memory import InMemoryStore

# 占位嵌入函数（真实场景用 embedding 模型）
def embed(texts: list[str]) -> list[list[float]]:
    return [[1.0, 2.0] for _ in texts]

store = InMemoryStore(index={"embed": embed, "dims": 2})

namespace = ("my-user", "chitchat")   # (user_id, application_context)
store.put(namespace, "a-memory", {
    "rules": ["User likes short, direct language"],
    "my-key": "my-value",   # search 的 filter 依赖这个字段
})

item = store.get(namespace, "a-memory")
items = store.search(namespace, filter={"my-key": "my-value"}, query="language preferences")
```

---

## 五、三层长时记忆（本章增量，按"内容类型"分）

本书把长时记忆再按**内容类型**分三层（注意：这与 4.4 的"时间跨度"三层是**不同维度**——4.4 是"工作/短期/长期"按持久性分，这里是"语义/情景/程序性"按"记什么"分）：

| 类型 | 记什么 | 实现 |
|---|---|---|
| **语义记忆** | 事实、概念（用户偏好、领域知识） | 用户 profile（JSON）或事实文档集合 |
| **情景记忆** | 过去的经历、怎么完成任务的 | few-shot 示例 |
| **程序性记忆** | 怎么做（核心指令、行为规则） | system prompt，可用 **Reflection 自我更新** |

**两张"三层"对照表**：

| 维度 | 4.4（时间跨度） | 本章（内容类型） |
|---|---|---|
| 工作/短期/长期 | 按持久性、存哪里分 | — |
| 语义/情景/程序性 | — | 长时记忆内部按"记什么"分 |

**关键连接（面试加分）**：程序性记忆的自我更新正是第 4 章的 Reflection——agent 被喂"当前指令 + 近期交互"，然后**改写自己的指令**，写回 LangGraph Store（伪代码里的 `store.put(("agent_instructions",), ...)`）。

---

## 六、前沿延伸（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状（4.4 已覆盖 MemGPT/Mem0，此处补 4.4 也没有的增量）。

1. **Memory Bank 类托管服务兴起**：Vertex Memory Bank 用 Gemini **异步**从对话历史自动提取事实/偏好，智能合并、消解矛盾——记忆从"手动存 key-value"走向"模型自动抽取 + 结构化"。
2. **记忆与 RAG 的边界融合**：长时记忆的检索（向量相似度 + 阈值 + top-k）本质就是 RAG，第 8 章和第 14 章 RAG 共享同一套向量检索机制。2026 的实践：**个人记忆**（用户偏好、事实）和**知识库检索**（文档、数据）用同一条检索管线，只是 namespace 和更新策略不同。
3. **记忆的作用域治理**（对应 State 前缀）：`user:`/`app:`/`temp:` 这套"按前缀定作用域和持久性"的思想，2026 年在多租户、隐私合规（GDPR 遗忘权）场景下越发重要——谁能访问、存多久、怎么删，都要靠作用域前缀管理。
4. **程序性记忆的自我进化**：Reflection 改写 system prompt 已经产品化（MemGPT 的 self-editing memory、反思式指令更新），呼应第 9 章 Learning and Adaptation。

---

## 七、和已有笔记的去重衔接

- **4.4 已讲透**：三层记忆分类、记忆的提取/检索/更新机制、MemGPT/Mem0 前沿。
- **本章增量**：短时/长时二分法、ADK Session/State/Memory 三件套、State 作用域前缀、LangChain/LangGraph 记忆代码、Vertex Memory Bank。

---

## 八、面试怎么答

**Q0（Rule of thumb）：什么时候用记忆管理？**

> 只要 agent 需要"不止回答一个问题"——维持对话上下文、跟踪多步任务进度、或靠记忆偏好/历史做个性化——就用记忆管理。凡是期望 agent 基于过去的成功/失败/新信息**学习或适应**的场景，都要实现记忆。

**Q1：短时记忆和长时记忆的本质区别？**

> 短时记忆在上下文窗口里，容量有限、随会话结束丢失、每次都要重新处理；长时记忆存在外部（DB/向量库），跨会话持久、语义检索。所谓"长上下文"只是扩大短时记忆容量，仍是易失的。

**Q2：ADK 的 Session / State / Memory 分别是什么？**

> Session 是单个对话线程（记录事件+临时数据）；State 是 Session 里的临时数据（草稿纸）；Memory 是可搜索的长期知识库。SessionService 管会话，MemoryService 管长期记忆。

**Q3：State 的 key 前缀作用域？**

> 无前缀=当前 session；`user:`=跨会话关联某用户；`app:`=所有用户共享；`temp:`=只当前轮次不持久化。值用可序列化基本类型、避免深嵌套。更新 state 要用 `output_key` 或 `state_delta`（通过 append_event），不要直接改字典。

**Q4：程序性记忆怎么自我更新？**

> 用 Reflection——把"当前指令 + 近期交互"喂给模型，让它改写自己的指令，写回 store。这正是第 4 章 Reflection 在记忆上的应用。

**Q5：三层长时记忆是什么？**

> 语义记忆（事实/概念，存 profile）、情景记忆（经历/怎么做事，存 few-shot）、程序性记忆（规则/指令，存 system prompt，可 Reflection 自我更新）。

---

## 本章小结

1. Memory = 保留并利用过往信息；二分：短时（上下文窗口，易失）vs 长时（外部存储，持久语义检索）。
2. ADK 三件套：Session（线程）/ State（临时数据）/ Memory（长期知识库）。
3. State 作用域前缀：无前缀 / `user:` / `app:` / `temp:`；更新用 `output_key` 或 `state_delta`。
4. LangChain：ChatMessageHistory / ConversationBufferMemory；LangGraph Store：namespace + key 存 JSON。
5. 三层长时记忆：语义/情景/程序性，程序性用 Reflection 自我更新。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
