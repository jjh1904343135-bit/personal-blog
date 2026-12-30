---
title: 《Agentic Design Patterns》全书精读 · 目录
description: 核心论点：光有强大的 LLM 不够，可靠完成复杂目标需要结构 + 设计。设计模式是"agentic canvas（智能体画布）"上的成熟技法。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - 面试
readingTime: 约 5 分钟
---

# 《Agentic Design Patterns》全书精读 · 目录

> 书名：*Agentic Design Patterns: A Hands-On Guide to Building Intelligent Systems*（Antonio Gullí）
> 本书提取 **21 个 Agentic 设计模式**，每个模式配 LangChain/LangGraph、CrewAI、Google ADK 三套框架的实战代码，是 Agent 设计模式的系统化手册。

## 全书主线（一个完整的故事）

> 核心论点：光有强大的 LLM 不够，可靠完成复杂目标需要**结构 + 设计**。设计模式是"agentic canvas（智能体画布）"上的成熟技法。

按"从简单到复杂"组织成四幕：

```
第一幕 基础模式   —— 让一个 LLM 会做事（Prompt Chaining → Routing → Parallelization）
第二幕 认知模式   —— 让 Agent 会思考（Reflection → Tool Use → Planning）
第三幕 协作模式   —— 让多个 Agent 会协作（Multi-Agent Collaboration）
第四幕 工程化能力 —— 让 Agent 能上生产（记忆、MCP、异常、HITL、RAG、A2A、护栏、评测…）
```

## 章节索引 + 去重映射

**原则**：与已有 `阶段4-Agent专项` 笔记重叠的，**引用 + 补增量**，不重复写；全新主题**新建**。

| 章 | 模式 | 类型 | 处理 | 状态 |
|---|---|---|---|---|
| 1 | [Prompt Chaining](/agent/adp-01-prompt-chaining) | 全新 | 新建 | ✅ 完成 |
| 2 | [Routing](/agent/adp-02-routing) | 全新 | 新建 | ✅ 完成 |
| 3 | [Parallelization](/agent/adp-03-parallelization) | 全新 | 新建 | ✅ 完成 |
| 4 | [Reflection](/agent/adp-04-reflection) | 重叠 `4.1` | 引用+补增量 | ✅ 完成 |
| 5 | [Tool Use](/agent/adp-05-tool-use) | 重叠 `4.2` | 引用+补增量 | ✅ 完成 |
| 6 | [Planning](/agent/adp-06-planning) | 重叠 `4.5` | 引用+补增量 | ✅ 完成 |
| 7 | [Multi-Agent Collaboration](/agent/adp-07-multi-agent) | 重叠 `4.5` | 引用+补增量 | ✅ 完成 |
| 8 | [Memory Management](/agent/adp-08-memory) | 重叠 `4.4`/`4.6` | 引用+补增量 | ✅ 完成 |
| 9 | [Learning and Adaptation](/agent/adp-09-learning) | 重叠 `4.8` RSI | 引用+补增量 | ✅ 完成 |
| 10 | [MCP](/agent/adp-10-mcp) | 重叠 `4.2` | 引用+补增量 | ✅ 完成 |
| 11 | [Goal Setting and Monitoring](/agent/adp-11-goal-setting) | 全新 | 新建 | ✅ 完成 |
| 12 | [Exception Handling and Recovery](/agent/adp-12-exception-handling) | 重叠 `4.7` | 引用+补增量 | ✅ 完成 |
| 13 | [Human-in-the-Loop](/agent/adp-13-human-in-the-loop) | 重叠 `AgentOS` | 引用+补增量 | ✅ 完成 |
| 14 | [RAG](/agent/adp-14-rag) | 重叠 `4.3` | 引用+补增量 | ✅ 完成 |
| 15 | [A2A](/agent/adp-15-a2a) | 重叠 `4.2` | 引用+补增量 | ✅ 完成 |
| 16 | [Resource-Aware Optimization](/agent/adp-16-resource-aware) | 全新 | 新建 | ✅ 完成 |
| 17 | [Reasoning Techniques](/agent/adp-17-reasoning) | 重叠 `4.1` | 引用+补增量 | ✅ 完成 |
| 18 | [Guardrails / Safety](/agent/adp-18-guardrails) | 重叠 `AgentOS` | 引用+补增量 | ✅ 完成 |
| 19 | [Evaluation and Monitoring](/agent/adp-19-evaluation) | 重叠 `AgentOS` 第8章 | 引用+补增量 | ✅ 完成 |
| 20 | [Prioritization](/agent/adp-20-prioritization) | 全新 | 新建 | ✅ 完成 |
| 21 | [Exploration and Discovery](/agent/adp-21-exploration) | 全新 | 新建 | ✅ 完成 |

**附录**（待处理，是否继续由用户决定）：
- 附录A 高级提示技术（CoT/ToT/ReAct/APE）→ 重叠 `4.1`，补增量
- 附录C Agent 框架对比（LangChain/LangGraph/ADK）→ 引用
- 附录E CLI Agent（Claude Code/Gemini CLI/Aider/Copilot）→ 补全 `4.2` CLI 部分
- 附录F 推理引擎内幕（各模型"思考过程"）→ 全新，可选

## 关键概念速查

- **Agentic System**：感知环境 → 决策 → 执行动作的计算实体
- **五步循环**：Get Mission → Scan Scene → Think It Through → Take Action → Learn
- **Agent 复杂度四级**：Level 0 推理引擎 → Level 1 连接 → Level 2 战略 → Level 3 协作多智能体
- **Context Engineering**：战略性选择/打包/管理每个步骤最相关的信息，防注意力过载


---

## 阅读导航与关联

- [学习笔记总览](/algorithms/llm-notes-overview)
- [Agent 与 ReAct 主线](/agent/react)
