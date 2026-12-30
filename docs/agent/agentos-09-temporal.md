---
title: 第 9 章：长任务运行时 —— 队列、Worker 与 Temporal
description: 任务不再是一问一答时，怎么用队列、Worker 和 Temporal 撑住长流程。
date: 2026-12-30
category: Agent
tags:
  - agentos
  - temporal
  - 长任务
  - 队列
  - 恢复
  - 幂等
readingTime: 约 11 分钟
---

# 第 9 章：长任务运行时 —— 队列、Worker 与 Temporal

> 出处：*企业级 AgentOS 架构设计与工程实践* 第 9 章，书 p176–201
> 幂等/超时/容错基础见 `../4.7-调度Harness任务编排层.md`，本章只精讲**长任务恢复的新内容**。

---

## 一、这一章要解决什么问题（上下文）

前 8 章的任务基本是"一次请求能跑完"的。但真实业务的 Agent 很少只是一问一答：

- 采购经理可能第二天才审批；
- ERP 写回可能需要排队；
- 设备工单可能等现场工程师补照片；
- 文档索引可能跑几十分钟。

这一章回答：

> 如果一件事**不能在一次请求中做完**，该怎么办？请求断了、Worker 重启了、审批晚到了一天，任务怎么**找得到、接得上、说得清**？

**核心矛盾**：用户点按钮后，系统不能一直靠一个 HTTP 请求硬撑着，也不能把任务状态只放在内存中。

---

## 二、问题起点：一次可能跑丢的采购任务（原理本质）

同步函数写法的危险：

```python
def handle_purchase_exception(request):
    evidence = collect_evidence(...)
    patch = draft_business_patch(evidence)
    grant = wait_for_manager_approval(patch)   # 审批可能几小时后才回来！
    result = write_back_erp(patch, grant)      # 可能超时/冲突
    audit(result)
    return result
```

这段代码最大的问题：**把用户请求、任务状态、审批等待、外部写回、记录归档压在同一个执行栈中**。服务重启后只知"请求失败了"，不知任务停在哪一步；审批回调进来也不知恢复哪张变更单。

**两条基本原则（本质）**：
1. **长任务不能依赖请求一直存活**——API 尽快创建 TaskRun 并返回任务 ID；
2. **恢复时不能重新创造业务事实**——读取同一个任务、同一张变更单、同一组依据、同一个幂等键，而不是让模型重新"想一遍"。

第 2 条尤其重要：恢复时如果让模型重新"想一遍"，就会像第 1 章事故那样重新生成建议、重新创建单据。**恢复的本质是"接着上次继续"，而不是"从头再来"。**

---

## 三、队列和 Worker：先把任务放后台

生活化类比：**前台窗口只收单给回执，真正办事在后台；缺材料就暂停通知申请人；材料补齐后继续处理同一张单，而不是重新开一张。**

三步：
1. API 创建 TaskRun，返回 task_id；
2. API 投递一条轻量队列消息；
3. Worker 获取消息，从任务库读业务对象，执行当前步骤。

**RuntimeJob 与 Checkpoint**：

```python
class RuntimeJob:
    job_id: str
    task_id: str      # 接回业务任务
    step_name: str    # collect_evidence / draft_patch / write_back_erp
    status: Literal["queued","running","waiting","done","failed"]
    attempt: int = 0
    max_attempts: int = 3

class Checkpoint:
    task_id: str
    step_name: str
    saved_fields: dict   # 恢复所需关键字段，不存凭据明文/完整敏感材料
```

**队列、Worker、AgentOS 对象的职责分工**：

| 组件 | 负责什么 | 不负责什么 |
|---|---|---|
| Queue | 缓冲、削峰、交任务给 Worker | 保存最终业务事实 |
| Worker | 消费消息、执行步骤、写检查点 | 自行发明业务状态、绕过审批 |
| TaskRun | 保存任务状态、当前步骤 | 替代队列投递 |
| Checkpoint | 保存恢复所需中间结果 | 存凭据明文 |

> **队列消息不是业务事实源**：消息只负责"提醒 Worker 处理某个 job"，业务事实应保存在数据库和对象存储中，通过版本号、幂等键、状态检查保护。**消息可以重复，业务动作不能因此重复发生。**

---

## 四、什么时候普通队列足够，什么时候需要 Temporal（有比较）

| 场景 | 普通队列 | Temporal |
|---|---|---|
| 任务时长 | 秒级到分钟级 | 分钟、小时、跨天，等待点多 |
| 状态复杂度 | 数据库状态足以描述 | 需恢复到流程中的等待点 |
| 外部副作用 | 单个工具调用或简单重试 | 多个 Activity，存在补偿和审批 |
| 定时能力 | 简单延迟队列/定时任务 | 需 Timer、Schedule、Signal、长等待 |

**两条反向的坑**：
- 不要因为 Temporal 很强就把所有后台任务都改成 Workflow——任何运行时都有成本（部署、监控、SDK 规范、历史清理、版本兼容）；
- 也不要用普通队列硬拼复杂长流程——会遇到回调丢失、等待超时、恢复位置不清。

**判断标准**：如果"回调丢失、等待超时、恢复位置不清"已成为主线问题，就该考虑 Temporal。

---

## 五、Temporal 四个入门概念

| 概念 | 理解 | 采购场景 |
|---|---|---|
| Workflow | 长流程本身，安排步骤和等待 | 一次 MOTOR-42 采购任务 |
| Activity | 真正访问外部系统的动作 | 查库存、起草变更单、写回 ERP |
| Worker | 后台执行进程 | 从队列取任务执行 |
| Client | 启动/查询 Workflow 的入口 | API 用它启动任务 |
| **Task Queue** | Worker 轮询的队列，Workflow/Activity 任务的分发通道 | 采购任务队列 |

> **Task Queue 是第五个核心概念**（面试高频）：Worker 启动时注册到某个 Task Queue，然后轮询它；Client 启动 Workflow 时指定 Task Queue，任务就进入那个队列，由注册了它的 Worker 领走执行。注意 Task Queue 和"第 3 节的轻量消息队列"是两码事——Task Queue 是 Temporal 内部的分发机制，不需要你手动投递消息。

**关键分工**：Workflow 做编排（不直接访问外部系统）；Activity 做外部动作（模型调用、DB 查询、MCP 工具、ERP 写回）。

**WorkflowID 必须与 task_id 对齐**（不要用随机值）——前端重试、审批回调、人工处理都要靠这个 ID 找到同一个长任务。

---

## 六、确定性要求（Temporal 最重要的约束，原理本质）

Workflow 在恢复时会根据历史事件**回放代码**。如果 Workflow 代码里直接调用当前时间、随机数、HTTP、DB 查询、模型接口，重放时可能得到不同结果，恢复就不可预测。

| 逻辑类型 | 放 Workflow | 放 Activity |
|---|---|---|
| 流程分支 | ✅ 根据已记录结果选下一步 | ❌ |
| 定时等待 | ✅ Timer/Schedule | ❌ |
| 模型调用 | ❌ | ✅ 通过网关调用并记成本 |
| 工具写回 | ❌ | ✅ 检查策略、审批、幂等后执行 |
| 数据查询 | ❌ | ✅ 查只读服务生成 EvidenceRef |
| 随机数/当前时间 | 用确定性接口 | 可作为外部结果返回 |

**为什么确定性重要？** 因为 Temporal 的恢复机制是"重放历史事件"。如果 Workflow 里写了 `time.now()` 或调了模型，重放时这些值会变，Workflow 就可能走不同分支——恢复就不可靠。**模型调用天然不确定、检索结果随索引版本变、ERP 查询随库存变**，这些都不能写在 Workflow 普通代码中。

> **具体 API 名（面试加分）**：`time.now()` 是错的，用 `workflow.now()`；`random.random()` 是错的，用 `workflow.random()`。Temporal 提供这套确定性接口，让"当前时间/随机数"在重放时返回相同的值。

---

## 七、审批等待、Signal 与跨天恢复

审批可能几分钟或几天后回来。Temporal 用 **Signal** 处理：审批系统回调时，不重启流程，而是向已有 Workflow 发送 Signal：

```python
@workflow.signal
async def approve(self, grant: dict):
    self.approval_grant = grant

await workflow.wait_condition(lambda: self.approval_grant is not None)
```

审批回调按固定 WorkflowID 获取任务句柄，发送 Signal（**不重新生成变更单**——审批人批准的是原来那张）。

> 审批超时不是"简单失败"，它意味着要提醒审批人、升级负责人、或进人工接管（如 24h 提醒一次、48h 进人工接管）。

> **Signal 的通用定位**：它是"外部世界向运行中 Workflow 注入状态"的通道，审批只是其中一种。还常用于：取消任务、人工修数、外部事件到达（如"物料到货了"）。一句话记住：Signal = 外部主动 push 消息进 Workflow。

---

## 八、死信、人工接管与幂等补偿

**死信队列（DLQ）的正确用法**：DLQ 常被误用成"没人看的失败仓库"。AgentOS 中，死信任务应是**结构化接管包**：

```python
dead_letter = {
    "dead_letter_id": "dlq_motor42_001",
    "task_id": "task_motor42_001",
    "step_name": "write_back_erp",
    "error_type": "writeback_conflict",
    "patch_id": "patch_motor42_001",
    "trace_id": "trace_motor42_001",
    "owner_role": "procurement_manager",
    "suggested_action": "人工确认ERP是否已创建采购申请",
}
```

进入 DLQ 后做三件事：**停止自动写回**、**生成 AuditEvent**、**推送接管包给负责人**。

> **DLQ 不是"垃圾箱"，而是"交接单"**——它要包含足够信息，让接手的人不用翻日志就能知道"任务停在哪、为什么停、下一步该做什么"。

**幂等补偿**：写回 Activity 每次执行前，先检查是否已有相同幂等键的成功结果——有就返回已有 WriteBackResult，不再调 ERP。

---

## 九、LangGraph vs Temporal：谁表达流程，谁保障时间跨度

| 维度 | LangGraph | Temporal |
|---|---|---|
| 关注点 | 任务内部怎么分支 | 长任务怎么等待和恢复 |
| 时间跨度 | 一次任务阶段内 | 分钟、小时、跨天 |

**实用分层**：Temporal Workflow 负责外层长生命周期，LangGraph 负责某阶段内的推理和状态转移。关键是**让 thread_id 与 task_id 对齐**。排查顺序：先看 TaskRun → 再看 Temporal history → 再看 LangGraph checkpoint → 再看 trace。

---

## 十、完整伪代码（长任务恢复流程）

> 注意：下面分两种模式，不要混为一谈。普通队列要"手动投消息"；Temporal 不用，靠 `Client.start_workflow()` 让 Worker 轮询 Task Queue。

**模式 A：普通队列 + Worker（轻量场景）**

```
function 提交任务(request):
    task = 创建TaskRun(request)          # 只创建任务，不执行
    投递队列消息(task.task_id)            # 轻量消息，只提醒"有活"
    return task.task_id                  # 立刻返回任务号，不等执行

# Worker 消费消息，从任务库读状态，执行当前步骤，写检查点
Worker 循环:
    msg = 队列取消息()
    task = 任务库读(msg.task_id)
    执行当前步骤(task, msg.step_name)
    写检查点(task)                        # 记录走到哪一步
```

**模式 B：Temporal（跨天、多等待点、复杂补偿）**

```
# API 用 Client 启动 Workflow（Worker 自动轮询 Task Queue，不需要手动投消息）
function 提交任务(request):
    task_id = 创建TaskRun(request)
    Client.start_workflow(采购Workflow, task_id, workflow_id=task_id)  # 固定 workflow_id
    return task_id

# Workflow 只编排（确定性），Activity 做外部动作（不确定）
Workflow 采购任务(task_id):
    evidence = Activity(收集证据)          # Activity 访问外部系统
    patch = Activity(起草变更单)
    等待审批Signal()                      # 暂停，跨天也能恢复
    try:
        result = Activity(写回ERP, 幂等键)  # Activity 自带 RetryPolicy 重试
    except 写回冲突:
        进人工接管(结构化接管包)            # 停止自动写回，转人工
    记录成本、审计、SLO
```

> 关键区别：模式 A 的"重试"要自己在 Worker 里写循环（有出口）；模式 B 的"重试"靠 **Activity 的 RetryPolicy 配置**（`start_to_close_timeout` + `maximum_attempts`），失败由 Workflow `try/except` 接住再走补偿。面试被问"重试在哪配"，答案是 RetryPolicy，不是手写 for 循环。

---

## 十一、前沿对照（2026 现状）

| 本书 Temporal | 2026 对应 |
|---|---|
| Workflow/Activity/Signal | **Temporal 仍是持久执行标准**；竞品有 **Inngest**、**Trigger.dev**、**Windmill**、**Restate**（状态机式持久执行） |
| 队列 + Worker | Celery / RQ / BullMQ 等仍是轻量选择 |
| 死信 + 人工接管 | **Durable Execution** 是各编排框架的标配能力 |
| LangGraph + Temporal 分层 | LangGraph 的 **durable execution** 让"图内持久"成为可能，与 Temporal 有重叠也有分工 |

**关键趋势**：长任务恢复从"自研队列+状态表"演进到"**持久执行运行时**"（Temporal/Restate/Inngest），把"暂停、恢复、重试、死信"做成内置能力。这正是本章"任务不靠一次请求硬撑到底"的思想，2026 年已经标准化。

---

## 十二、面试怎么答

**Q1：为什么长任务不能写成一次同步函数？**

> 因为真实业务有"不立即返回"（审批等几小时）和"副作用不确定"（写回超时但可能已建单）两类动作，压在同一个执行栈里，服务重启就丢状态、审批回调找不到原变更单。应该 API 只创建任务返回 ID，执行交给队列/Worker/Temporal。

**Q2：Temporal 的 Workflow 和 Activity 怎么分工？（高频）**

> Workflow 负责编排（安排步骤、等待），不直接访问外部系统；Activity 负责访问外部系统（模型调用、DB 查询、ERP 写回）。原因是 Workflow 要确定性（恢复时重放历史），不确定的操作必须隔离到 Activity。

**Q3：Temporal 的确定性要求是什么？**

> Workflow 恢复时靠重放历史事件，所以 Workflow 代码不能直接调当前时间、随机数、HTTP、DB、模型——这些会让重放结果不一致。Workflow 决定"调哪个 Activity"，Activity 才访问外部世界。

**Q4：死信队列（DLQ）的正确用法？**

> 不是"失败仓库"，而是"结构化接管包"——含 task_id、step_name、error_type、trace_id、负责人、建议动作。进 DLQ 后：停止自动写回、生成审计事件、推送接管包给负责人。

---

## 本章小结

1. 长任务不能依赖请求一直存活，API 只创建任务，执行交给后台。
2. 恢复时不能重新创造业务事实，要读同一个任务/变更单/依据/幂等键。
3. Workflow 编排（确定性），Activity 访问外部系统（不确定操作隔离）。
4. 死信队列是"结构化接管包"，不是"失败仓库"。
5. 检查点（流程层）和幂等键（数据层）缺一不可。


---

## 阅读导航与关联

- [AgentOS 阅读目录](/agent/agentos-index)
