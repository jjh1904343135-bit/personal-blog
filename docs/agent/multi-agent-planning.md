---
title: 4.5 多智能体 + 规划：Agent 专项收尾
description: 多智能体分工协作 + 规划，以及 Agent 面试八股补充。
date: 2026-12-01
category: Agent
tags:
  - agent
  - 多智能体
  - 规划
readingTime: 约 7 分钟
---

# 4.5 多智能体 + 规划：Agent 专项收尾

> 所属：阶段4 · Agent 专项
> 本篇定位：多智能体分工协作 + 规划，以及 Agent 面试八股补充。
> 写法约定：上下文 → 原理 → 代码 → 前沿 → 面试怎么答。

---

## 一、上下文：为什么要「多个 Agent」，为什么要「规划」

### 1.1 单个 Agent 的局限

前面讲的都是「**一个** Agent」（一个 LLM + 工具 + 记忆 + 循环）。但单个 Agent 有两个问题：

1. **角色混乱**：一个 Agent 又要查资料、又要写代码、又要审代码——**职责太杂，prompt 太长，容易顾此失彼**；
2. **缺乏全局规划**：ReAct 是「走一步看一步」，但复杂任务需要「先想清楚全盘，再动手」。

所以催生两个进阶方向：

- **多智能体（Multi-Agent）**：让多个 Agent 各司其职、分工协作（一个写码、一个审码、一个查资料）；
- **规划（Planning）**：让 Agent 动手前先列完整计划，再逐步执行。

> 一句话：**单 Agent 职责太杂、缺全局观；多智能体解决「分工」，规划解决「全局」。**

---

## 二、多智能体：让多个 Agent 分工协作

### 2.1 核心思想

> **把一个复杂任务拆成几个「角色」，每个角色由一个专门 Agent 扮演，互相通信、协作完成。**

类比：一个公司不是一个人干所有活，而是产品、开发、测试、运维各司其职，靠开会协作。多智能体就是把「公司协作」搬到 Agent 上。

### 2.2 两种经典协作结构（面试必考）

**① 顺序（Sequential / Pipeline）**
像流水线，Agent A 的输出喂给 Agent B：

```
Agent A（写代码）→ Agent B（审代码）→ Agent C（跑测试）
```

**② 群聊（Group Chat / 中心协调）**
多个 Agent 在一个「群聊」里，一个「管理者 Agent」负责协调，决定「下一个该谁发言」：

```
用户 → [群聊：Agent A、B、C 都在]
        ↑
      管理者 Agent（决定谁说话、谁总结）
```

### 2.3 具体怎么实现（三个主流框架）

**① AutoGen（微软）**
核心概念：
- **Agent**：专门化的助手（`AssistantAgent`，各配一个 system message，如「数学专家」「化学专家」）；
- **多智能体编排**：把 Agent 包装成工具（`AgentTool`），让通用助手能委派任务给专家 Agent；
- **架构**：事件驱动 + 分层设计（Core API 管消息传递，AgentChat 做快速原型）。

> ⚠️ 前沿更新：AutoGen 仓库已归档，微软推荐接替者是 **Microsoft Agent Framework**（企业级）。

**② CrewAI**
核心概念（角色扮演式协作）：
- **Agents**：可配置「角色」，带工具、记忆、知识、结构化输出（Pydantic）；
- **Tasks & Processes**：任务和执行方式（顺序 sequential / 层级 hierarchical / 混合 hybrid）；
- **Crews**：协作的 Agent 小组；
- **Flows**：事件驱动、有状态的长流程编排。

**③ LangGraph**
把多智能体建模成**图（graph）**——每个 Agent 是一个节点，边表示消息流转，用图状态机精确控制协作流程。适合复杂、可回溯的工作流。

### 2.4 多智能体的核心问题（面试会问）

**Q：多个 Agent 怎么协调？**
> 「靠一个'协调者'（管理者 Agent）或一套编排逻辑（图/流程），决定谁发言、谁接任务。AutoGen 用群聊 + AgentTool 委派，CrewAI 用 Crew + 顺序/层级流程，LangGraph 用图状态机。」

**Q：多智能体有什么缺点？**
> 「通信开销大（Agent 之间传消息要多次 LLM 调用，慢、贵）；协调复杂；错误会在 Agent 间传播放大。」

---

## 三、规划（Planning）：先想清楚，再动手

### 3.1 核心思想

ReAct 是「走一步看一步」（reactive）。规划（Planning）是**先制定完整计划，再逐步执行**（proactive）。

对比：

- **ReAct**：遇到啥干啥，灵活但可能走弯路；
- **Planning**：先列计划「第1步查资料、第2步分析、第3步写报告」，再按计划走，全局清晰但计划错了难修正。

### 3.2 具体怎么做（Plan-and-Execute 范式）

```
第 1 步：让模型先输出一个完整计划
  Plan:
  1. 搜索相关信息
  2. 分析整理
  3. 写出报告

第 2 步：逐步执行计划（每步还是可以调工具）
  执行步骤 1 → 执行步骤 2 → 执行步骤 3

第 3 步：汇总所有步骤结果，给出最终答案
```

### 3.3 规划的进阶（前沿）

- **树搜索规划（Tree-of-Thoughts / MCTS）**：不是一条计划走到底，而是像下棋一样**搜索多条计划路径**，选最优——这是 o1 类模型的思路（2.7 讲过测试时计算）；
- **反思（Reflexion）**：执行完发现失败，**反思失败原因、把教训存进记忆**，下次改计划重试；
- **动态重规划**：执行中发现计划不对，**中途修改计划**（而不是死守原计划）。

> 一句话：**规划从「固定计划」进化到「可搜索、可反思、可中途修正」的动态规划。**

---

## 四、多智能体 + 规划的代码（简版）

```python
class Planner:
    def __init__(self, llm):
        self.llm = llm

    def make_plan(self, task):
        prompt = f"请把以下任务拆成分步计划（每步一行）：\n{task}"
        plan_text = self.llm(prompt)
        return [s.strip() for s in plan_text.split("\n") if s.strip()]

class MultiAgentCrew:
    def __init__(self, agents, coordinator):
        self.agents = agents            # {"写码": agentA, "审码": agentB, ...}
        self.coordinator = coordinator  # 协调者（本身也是 Agent）

    def run(self, task):
        plan = self.coordinator.make_plan(task)   # 先规划
        results = {}
        for step in plan:
            role = self.coordinator.route(step)          # 协调者决定交给哪个角色
            results[step] = self.agents[role].run(step)  # 该 Agent 执行
        return self.coordinator.summarize(results)       # 汇总
```

**读代码对照原理：**

1. `make_plan` 对应「规划」——先拆分步计划；
2. `route` 对应「多智能体协调」——决定每个步骤交给哪个 Agent；
3. 各 Agent 执行自己的步骤，最后协调者汇总。

---

## 五、面试八股补充（参考小林coding 的 Agent 板块）

**Q1：Agent 的架构有哪些设计范式？**
> 「主流三种：① ReAct（思考-行动-观察循环，最基础）；② Plan-and-Execute（先规划后执行）；③ Multi-Agent（多角色分工协作）。此外还有 Reflexion（自我反思）、树搜索等进阶。」

**Q2：多智能体怎么协作？有什么模式？**
> 「常见两种：顺序流水线（A 输出喂给 B）和群聊协调（管理者决定谁发言）。框架上 AutoGen 用群聊+委派，CrewAI 用角色+顺序/层级流程，LangGraph 用图状态机。」

**Q3：Agent 的评测怎么做？（工程岗常问）**
> 「从几个维度：任务完成率（最终目标达没达成）、工具调用准确率（该调的工具调对没）、轨迹质量（中间步骤合不合理）、效率（步数、成本）。常见坑是幻觉（编造工具结果）和无限循环（加最大步数限制）。」

**Q4：什么是 Deep Research？（前沿）**
> 「Deep Research 是'深度研究智能体'——Agent 自主进行多轮搜索、阅读、交叉验证、综合，产出研究报告。本质是'规划 + 多轮 RAG + 反思'的组合，是当前 Agent 能力的高阶展示。」

---

## 六、阶段 4 全景总结

| 篇 | 核心 |
|---|---|
| 4.1 Agent 与 ReAct | Agent = LLM + 思考-行动-观察循环 |
| 4.2 工具调用 + 前沿 | Function Calling / MCP / A2A / Computer Use / CLI Agent |
| 4.3 RAG | 向量检索 + 生成，Hybrid/Rerank/Self-RAG/GraphRAG/Agentic RAG |
| 4.4 记忆 | 三层记忆 + 提取/检索/更新，MemGPT/Mem0 |
| 4.5 多智能体 + 规划 | 分工协作（AutoGen/CrewAI/LangGraph）+ 先规划后执行 |

---

## 面试怎么答（汇总版）

**Q：单 Agent 和多 Agent 怎么选？**
> 「任务简单、角色单一用单 Agent（ReAct）；任务复杂、需要多种角色（写码+审码+测试）或并行处理时用多 Agent。多 Agent 表达力强但通信开销大、协调复杂。」

**Q：规划（Planning）和 ReAct 的区别？**
> 「ReAct 是反应式，走一步看一步；Planning 是先列完整计划再执行，全局清晰但计划错了要重规划。现在趋势是两者结合——Plan-and-Execute + 动态重规划。」

---

**阶段 4（Agent 专项）至此全部完成。** 下一步可进入阶段 5（数学基础）或阶段 6（工程能力），或做全阶段复习串讲。
