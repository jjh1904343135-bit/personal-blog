---
title: Agent 专题精读：目录
description: 本文件夹收录 Agent 主题的精读笔记（区别于主目录 4.x 的面试向系统笔记）。 每篇都是"来源文章 + 逐点精讲 + 与其他篇交叉标注"。
date: 2026-12-30
category: Agent
tags:
  - 专题精读
readingTime: 约 3 分钟
---

# Agent 专题精读：目录

> 本文件夹收录 Agent 主题的**精读笔记**（区别于主目录 `4.x` 的面试向系统笔记）。
> 每篇都是"来源文章 + 逐点精讲 + 与其他篇交叉标注"。

## 阅读顺序（按逻辑递进，非文件名）

| 序 | 笔记 | 讲什么 | 在能力图谱里的位置 |
|---|---|---|---|
| 1 | [常驻Agent-事件驱动架构精读](/agent/event-driven-agent) | 让 AI 7×24 自主干活的骨架（Inbox/Timer/Outbox/Memory/Permissions） | **持续执行**（地基） |
| 2 | [记忆架构-Claude Dreaming精读](/agent/claude-dreaming) | Claude 的四层记忆金字塔 + Dreaming 离线整理 | **记忆 · 工程层** |
| 3 | [记忆原生进化-MemT-1.0精读](/agent/memt) | 记忆长进模型参数里（线性注意力矩阵 + 稳定更新） | **记忆 · 模型层** |
| 4 | [记忆机制-Personal Agent哲学视角](/agent/personal-agent-memory) | 记忆为了什么、属于谁（连贯/自由/主权） | **记忆 · 价值层** |
| 5 | [自我改进-RSI与Harness精读](/agent/rsi-harness) | RSI 概念坐标系 + 五级验证证据链 + Harness²/HarnessPro/Super-agent | **自我改进**（顶层） |

## 为什么是这个顺序

整组笔记围绕一个递进的 Agent 能力图谱：

```
持续执行 → 记忆 → 自我改进
```

- **持续执行**（第 1 篇）是地基：先解决"任务不中断、能接着跑、事件能可靠唤醒"。
- **记忆**（第 2~4 篇）是中间层：让 Agent 跨会话记住东西。内部再分三层——工程层（怎么可靠存）、模型层（怎么长进参数）、价值层（为了什么、属于谁）。
- **自我改进**（第 5 篇）是顶层：让 Agent 把经验转成对自身的持久修改。

## 交叉关系速查

| 关系 | 篇 A | 篇 B |
|---|---|---|
| "顶层是目录不是仓库" = "用户模型≠聊天摘要" | 记忆架构（Claude Dreaming） | 记忆机制（Personal Agent） |
| "白天轻写夜里整理" = "Dreaming" | 记忆架构（Claude Dreaming） | 记忆机制（Personal Agent） |
| Memory 分层 = 常驻索引 + 按需读取 | 常驻Agent | 记忆架构（Claude Dreaming） |
| Permissions 确认闸门 = 主权 | 常驻Agent | 记忆机制（Personal Agent） |
| 常驻 Agent = RSI 三阶段的"持续执行" | 常驻Agent | 自我改进（RSI） |


---

## 阅读导航与关联

- [学习笔记总览](/algorithms/llm-notes-overview)
- [Agent 记忆主线](/agent/agent-memory)
