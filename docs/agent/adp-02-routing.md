---
title: 第 2 章：Routing（路由）
description: 顺序流程只能一步步固定走，路由让 Agent 根据输入选择下一步。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - routing
  - 面试
readingTime: 约 9 分钟
---

# 第 2 章：Routing（路由）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 2 章，书 p34–47

---

## 一、这是什么（上下文）

第 1 章 Prompt Chaining 是**确定性的顺序流程**（一步步固定走）。但它有个局限：

> 顺序流程没法"根据情况做选择"——真实世界的 agent 常常要**在多个可能的动作之间仲裁**，取决于环境状态、用户输入、或前一步的结果。

Routing 就是引入**条件逻辑**，让 agent 从"固定路径"变成"动态选择路径"。

**一句话定义**：Routing 让 agent 先分析输入，再**根据分析结果，把流程导向最合适的工具、子流程、或子 agent**。

---

## 二、原理本质（为什么需要）

举个客服的例子。一个客服 agent，如果没有 routing，只能走固定的一条回答路径。有了 routing，它先**分类**用户意图，再分派：

```
用户查询 → 分类意图 → 路由：
  是"查订单状态" → 路由到查订单数据库的子流程
  是"产品信息"   → 路由到搜产品目录的子流程
  是"技术支持"   → 路由到排障指南，或升级给人工
  意图不明       → 路由到澄清子流程
```

**本质**：Routing 把"决定走哪条路"这个动作，从硬编码的 if-else，变成 agent 的**动态决策**。注意 routing 和"一个 agent 挂多个 tool"有本质区别——routing 是**在进入处理前先做一次分类决策**，把请求整个交给某个专门的处理器；而多 tool 是让模型在生成过程中自行决定调用哪个工具。

---

## 三、四种路由实现方式（有比较，这是本章核心）

作者列出了 4 种实现 routing 的机制，从简单到复杂：

| 方式 | 怎么做 | 优点 | 缺点 |
|---|---|---|---|
| **Rule-based**（规则） | 用关键词/正则/结构化字段做 if-else、switch | 快、确定、可预测、零成本 | 不灵活，处理不了新颖/含混输入，规则要人工维护 |
| **LLM-based**（大模型） | 让 LLM 分析输入，输出一个分类标识（如 `'booker'`） | 灵活，能处理微妙/新颖输入 | 慢、有不确定性、可能分错、每次调用都要付 token 成本 |
| **Embedding-based**（嵌入） | 输入转成向量，和每条"候选路由"的代表向量比语义相似度，取最高者 | 语义路由，不只看关键词；快于 LLM | 需预先构造每条路由的代表向量；对"语义相近但意图不同"的边界易混 |
| **ML 模型**（分类器） | 训练一个判别式分类器，直接输出类别概率 | 快且准，可针对业务专门优化 | 需要标注数据训练；类别变动要重新训练 |

**Embedding-based 的落地细节**：先为每条候选路由准备若干**代表样本**（如"查订单"的典型问法），算它们的向量并取平均作为该路由的"锚点向量"；推理时把用户输入编码成向量，分别和所有锚点算**余弦相似度**，取 argmax（可加相似度阈值，低于阈值走兜底分支）：

```python
import numpy as np

def route_embedding(query_vec, anchors, names, threshold=0.0):
    """query_vec: 用户输入向量; anchors: 每条路由的锚点向量矩阵"""
    sims = [np.dot(query_vec, a) / (np.linalg.norm(query_vec) * np.linalg.norm(a) + 1e-8)
            for a in anchors]           # 余弦相似度
    best = int(np.argmax(sims))
    if sims[best] < threshold:          # 低于阈值 → 兜底（澄清/人工）
        return "unclear"
    return names[best]
```

**ML 分类器的落地细节**：不是微调大模型，而是训练一个**轻量判别器**（如小 BERT / DistilBERT），在分类头后面接 softmax，用**交叉熵损失**在标注数据上训练。与 embedding 路由的本质区别：embedding 路由是"无监督的相似度比对"，ML 分类器是"有监督地把路由边界学进权重"。

**关键区分（面试常考）**：LLM-based routing 是**生成式模型在推理时执行 prompt** 做决策；ML 模型 routing 是**把路由逻辑编码进微调后的模型权重**里，推理时不调 LLM，只做一次前向。原书原话：*"the routing logic is encoded within the fine-tuned model's learned weights … not a generative model executing a prompt at inference time."*

---

## 四、具体怎么做（代码）

作者给了两个框架的实现——LangChain 和 Google ADK，两者架构思路不同（这个对比很有价值）。以下两段均为**可运行代码**（按原书 p37–43 复原，略去 LLM 初始化部分）。

**LangChain 版**（显式用 RunnableBranch 路由）：

```python
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnableBranch, RunnablePassthrough

# 1. 三个子处理器（模拟子 agent）
def booking_handler(request: str) -> str:
    return f"Booking Handler processed request: '{request}'."
def info_handler(request: str) -> str:
    return f"Info Handler processed request: '{request}'."
def unclear_handler(request: str) -> str:
    return f"Coordinator could not delegate request: '{request}'. Please clarify."

# 2. 路由器：LLM 分析请求，只输出一个词
router_prompt = ChatPromptTemplate.from_messages([
    ("system", "分析用户请求，只输出一个词：'booker'、'info' 或 'unclear'。"),
    ("user", "{request}"),
])
coordinator_router_chain = router_prompt | llm | StrOutputParser()

# 3. 分派分支：注意输入 shape 是 {"decision": ..., "request": {"request": ...}}
branches = {
    "booker":  RunnablePassthrough.assign(output=lambda x: booking_handler(x['request']['request'])),
    "info":    RunnablePassthrough.assign(output=lambda x: info_handler(x['request']['request'])),
    "unclear": RunnablePassthrough.assign(output=lambda x: unclear_handler(x['request']['request'])),
}
delegation_branch = RunnableBranch(
    (lambda x: x['decision'].strip() == 'booker', branches["booker"]),
    (lambda x: x['decision'].strip() == 'info',   branches["info"]),
    branches["unclear"],   # 默认分支：'unclear' 或任何其他输出
)

# 4. 组合：先路由得 decision，连同原始 request 一起分派，最后提取 output
coordinator_agent = (
    {"decision": coordinator_router_chain, "request": RunnablePassthrough()}
    | delegation_branch
    | (lambda x: x['output'])
)

# 5. 调用
result = coordinator_agent.invoke({"request": "Book me a flight to London."})
```

> **关键数据流（本章最易踩坑）**：`{"decision": ..., "request": RunnablePassthrough()}` 把输入 `{"request": "..."}` 原样放进 `request` 字段，于是分派时输入是 `{'decision': 'booker', 'request': {'request': '...'}}`——所以 handler 里取的是 `x['request']['request']`（两层）。最后 `| (lambda x: x['output'])` 把 handler 的返回值提取出来作为最终输出。

**Google ADK 版**（用 sub_agents 自动委派）：

```python
from google.adk.agents import Agent
from google.adk.tools import FunctionTool

def booking_handler(request: str) -> str:
    return f"Booking request handled: {request}"
def info_handler(request: str) -> str:
    return f"Info request handled: {request}"

booking_tool = FunctionTool(booking_handler)
info_tool    = FunctionTool(info_handler)

booking_agent = Agent(
    name="Booker",
    model="gemini-2.0-flash",
    description="处理所有航班和酒店预订请求",
    tools=[booking_tool],
)
info_agent = Agent(
    name="Info",
    model="gemini-2.0-flash",
    description="回答一般信息问题",
    tools=[info_tool],
)

coordinator = Agent(
    name="Coordinator",
    model="gemini-2.0-flash",
    instruction="你是主协调者，只负责分析请求并委派给合适的专家 agent，不要自己回答。",
    description="A coordinator that routes user requests to the correct specialist agent.",
    sub_agents=[booking_agent, info_agent],   # 关键：定义 sub_agents，ADK 默认启用 LLM 委派（Auto-Flow）
)
```

**关键对比（面试亮点）**：
- **LangChain（LCEL）**：显式把路由逻辑写在代码里（`RunnableBranch` 的条件 lambda），看得见、可控、可单测。注意 `RunnableBranch` 是 **LangChain LCEL** 的组件；**LangGraph** 的显式路由机制是另一回事——用 `add_conditional_edges` 在状态图上定义条件边。
- **Google ADK**：只要给 agent 定义 `sub_agents`，框架**自动**用 LLM 做委派（Auto-Flow），代码更简洁，但路由决策是"隐式"的、由框架内部逻辑完成。

---

## 五、适用场景

- 客服系统：区分销售咨询/技术支持/账户管理
- 数据流水线：按内容/格式把邮件、工单、API payload 分派到不同处理流程
- 多工具调度：研究系统里，路由把任务分给"搜索 agent/总结 agent/分析 agent"
- AI 编程助手：识别编程语言 + 用户意图（调试/解释/翻译），再交给对应工具

---

## 六、前沿对照（2026）

Routing 在 2026 年已经是所有 agent 框架的标配能力，但实现范式分两派：

- **显式图路由**（LangGraph 的 `add_conditional_edges`）——决策逻辑可测试、可审计；
- **隐式委派**（OpenAI Agents SDK 的 Handoff、ADK 的 Auto-Flow）——框架自动路由，代码简洁。

趋势：**复杂生产系统倾向显式（可审计），快速原型倾向隐式（少代码）**。

前沿工具/论文（对应上面四种方式的工业落地）：

1. **semantic-router**（开源库，Aurelio AI）——把"embedding-based 路由"产品化，用预置编码器对查询和"路由描述/样本"做语义匹配，支持阈值兜底，是 2024–2026 语义路由的事实标准之一。
2. **RouteLLM**（LMSYS，2024）——"学习型路由器"：训练一个轻量模型在**强模型/弱模型之间**做路由，目标是在**不显著损失质量的前提下降低成本/延迟**（例如简单问题丢给小模型，难题丢给 GPT-4 级大模型）。这正是 ML-based routing 的现代工业形态，把"路由"从"选业务分支"升级成"选模型"。
3. **路由器评测**——路由器的正确性要单独评估：**precision/recall**（该分到 A 的是否都分到了 A）、**校准度**（分错的代价不对称时要看置信度）、以及**端到端收益**（路由省下的成本 vs 分错造成的损失）。

**何时用 routing vs 单 agent 挂多 tool**：当分支**边界清晰、处理器可独立优化/独立计费/独立审计**时用 routing（如不同部门、不同 SLA、不同权限的处理器）；当分支**高度重叠、模型只需换个工具**时，一个 agent 挂多 tool 更简单。

---

## 七、面试怎么答

**Q1：Routing 和 Prompt Chaining 的区别？**

> Chaining 是确定性的顺序流程（固定走）；Routing 是条件流程（根据输入/状态选一条路）。Chaining 解决"复杂任务怎么拆"，Routing 解决"多个可能动作怎么选"。

**Q2：四种路由方式分别什么时候用？**

> 规则路由：场景简单、可枚举、要求确定性；LLM 路由：输入多样、需要语义理解；嵌入路由：语义相似度路由、要快；ML 分类器：有标注数据、要求又快又准。

**Q3：LangChain 和 ADK 实现路由的思路区别？**

> LangChain（LCEL）用 `RunnableBranch` 把路由逻辑显式写在代码里，可审计可测试；LangGraph 用 `add_conditional_edges` 显式定义条件边。ADK 只要定义 `sub_agents`，框架自动委派（Auto-Flow），代码简洁但决策隐式。

**Q4：什么时候该用 routing，而不是一个 agent 挂多个 tool？**

> 当各分支边界清晰、处理器需要独立优化/独立计费/独立权限时用 routing；当分支重叠、模型只需换工具时，单 agent 挂多 tool 更简单。另一个信号：分支如果要在**进入处理前先做一次显式分类决策**（可审计），就选 routing。

**Q5：路由分错 / 意图不明怎么办？**

> 三层兜底：① 路由器输出"unclear"类别，走澄清子流程；② 用置信度/相似度阈值拦截低置信决策；③ 关键业务升级人工（HITL）。这正好是后面第 12 章异常处理、第 13 章 HITL 的伏笔。

---

## 本章小结

1. Routing = 引入条件逻辑，让 agent 根据输入/状态动态选路径。
2. 四种实现：规则 / LLM / 嵌入 / ML 分类器，各有适用场景。
3. 两种框架范式：显式图（LangChain `RunnableBranch` / LangGraph `add_conditional_edges`）vs 隐式委派（ADK `sub_agents` Auto-Flow）。
4. 前沿：semantic-router、RouteLLM（模型级路由）、路由器评测。
5. 与 Chaining（顺序）、Parallelization（并行）并列，是三个基础执行模式之一。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
