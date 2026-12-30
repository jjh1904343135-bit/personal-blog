---
title: 《企业级 AgentOS 架构设计与工程实践》精读 · 目录
description: 判断是否需要 AgentOS，不要问"有没有用大模型"，而要问"系统是否已经在替业务做决定"。 只要系统可能改变企业真实记录（创建采购单、派工单、冻结预算），就必须当业务任务来设计。
date: 2026-12-30
category: Agent
tags:
  - agentos
  - 企业级
readingTime: 约 3 分钟
---

# 《企业级 AgentOS 架构设计与工程实践》精读 · 目录

> 书名：*企业级 AgentOS 架构设计与工程实践*（许家誉，清华大学出版社，2026）
> 本书用「恒远装备集团」的 MOTOR-42 采购异常 + 设备工单两个案例贯穿 12 章，讲如何把演示级 Agent 升级成**可审计、可恢复、可运营**的企业级智能体系统。

## 全书主线

```
聊天助手（能回答） → Agent（能查能调能生成） → AgentOS（能把事做完且过程可检查）
```

判断标准（全书最重要的一句话）：

> **判断是否需要 AgentOS，不要问"有没有用大模型"，而要问"系统是否已经在替业务做决定"。** 只要系统可能改变企业真实记录（创建采购单、派工单、冻结预算），就必须当业务任务来设计。

## 章节索引

| 章 | 主题 | 定位 | 已有文档覆盖情况 |
|---|---|---|---|
| 1 | [从聊天助手到第一个 Agent](/agent/agentos-01-first-agent) | 概念地基：三层区别 + 6 对象 | **新** |
| 2 | [Pydantic 对象契约](/agent/agentos-02-pydantic) | 把文本变"可校验对象" | **新** |
| 3 | [LangGraph 状态图](/agent/agentos-03-langgraph) | 用状态机组织流程 | **新** |
| 4 | [LiteLLM 模型网关](/agent/agentos-04-litellm) | 统一模型入口 + 路由降级成本 | **新** |
| 5 | [MCP/FastMCP](/agent/agentos-05-mcp) | 工具协议 | 基础见 `4.2`，**工程治理是新** |
| 6 | [LlamaIndex/RAG](/agent/agentos-06-rag) | 证据检索 | 基础见 `4.3`，**证据对象是新** |
| 7 | [OPA/Rego](/agent/agentos-07-opa) | 策略审批 + 幂等写回 | **新** |
| 8 | [OpenTelemetry/评测](/agent/agentos-08-opentelemetry) | 观测 + 测试 | **新** |
| 9 | [队列/Temporal](/agent/agentos-09-temporal) | 长任务恢复 | 基础见 `4.7`，**Temporal 是新** |
| 10-12 | [组合工程 + 平台化](/agent/agentos-10-platform) | 能力目录、成熟度 | **新** |

## 贯穿全书的 6 个基础对象（核心骨架）

| 对象 | 回答的问题 |
|---|---|
| TaskRun | 这件事走到哪里了 |
| EvidenceRef | 依据来自哪里 |
| BusinessPatch | 准备改什么 |
| ApprovalRequest | 谁确认过 |
| WriteBackResult | 外部系统到底有没有变化 |
| AuditEvent | 事后怎么复盘 |

## 阅读建议

- 先读第 1 章（概念地基 + 6 对象），这是全书坐标系；
- 第 2、3 章是"对象 + 流程"两个地基，串起后面所有框架；
- 第 4、5、6 章是"模型入口 + 工具 + 证据"三个输入侧；
- 第 7、8、9 章是"策略 + 观测 + 恢复"三个治理侧；
- 第 10-12 章是把前面组合成平台的方法论。

## 与已有文档的关系

- 第 5 章 MCP 基础 → 引用 [4.2-工具调用与Agent前沿](/agent/tools-frontier)
- 第 6 章 RAG 基础 → 引用 [4.3-RAG](/agent/rag)
- 第 9 章 幂等/超时/容错基础 → 引用 [4.7-调度Harness任务编排层](/agent/scheduling-harness)


---

## 阅读导航与关联

- [学习笔记总览](/algorithms/llm-notes-overview)
- [任务编排与 Harness 主线](/agent/scheduling-harness)
