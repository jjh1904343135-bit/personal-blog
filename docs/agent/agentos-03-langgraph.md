---
title: 第 3 章：LangGraph —— 用状态图组织采购审批流程
description: 第 2 章解决了"把自然语言建议变成可校验对象"。但只有对象还不够——一次真实采购任务还要经历收集证据、生成变更单、判断风险、等待审批、写回 ERP、记录结果。
date: 2026-12-30
category: Agent
tags:
  - agentos
  - langgraph
  - 状态图
  - 审批
  - 幂等
  - 面试
readingTime: 约 10 分钟
---

# 第 3 章：LangGraph —— 用状态图组织采购审批流程

> 出处：*企业级 AgentOS 架构设计与工程实践* 第 3 章，书 p51–72

---

## 一、这一章要解决什么问题（上下文）

第 2 章解决了"把自然语言建议变成可校验对象"。但**只有对象还不够**——一次真实采购任务还要经历收集证据、生成变更单、判断风险、等待审批、写回 ERP、记录结果。

这一章回答：

> 这些步骤**怎么组织、怎么推进、中途怎么暂停、失败后怎么恢复**？

如果用一串 `if/else` 写，代码会很快失控：审批可能几小时后才回来、ERP 可能已建单但超时、摘要可能要重生成。把这些都塞进一个函数，短期能演示，长期难维护。

**LangGraph 的思路一句话**：把流程从"一口气跑到底的函数"拆成"可以观察、暂停、恢复、检查的状态图"。

---

## 二、为什么 if/else 会失控（原理本质）

先看一个很容易写出来的"失控"版本：

```python
def run_purchase_task(request):
    evidence = collect_evidence(request)
    patch = draft_business_patch(evidence)
    if patch["risk_level"] == "high":
        approval = request_approval(patch)   # 真实审批不会立刻返回！
        if approval["status"] != "approved":
            return {"status": "rejected"}
    try:
        result = write_back_erp(patch)
        record_audit(result)
        return {"status": "success"}
    except TimeoutError:
        return run_purchase_task(request)     # 最危险的一行！
```

问题**不是语法，而是流程没被清楚表达**。缺三样：任务状态、显式分支、恢复位置。

**最危险的是最后一行 `return run_purchase_task(request)`**——从头收集证据、重新生成变更单、重新审批，最后可能再次写 ERP。第 1 章的事故就这么来的。

**核心洞察（原理本质）**：

- `request_approval()` 看起来像普通函数，但真实审批**不会立刻返回**——采购经理可能几小时后才处理，函数不可能一直阻塞等待；
- `write_back_erp()` 是有副作用的动作，它可能**已经创建了单据**，只是网络在返回前超时。

**这两类"不立即返回"和"副作用不确定"的动作，正是 if/else 写法的致命伤。**

| 手写流程问题 | 可能后果 | LangGraph 思路 |
|---|---|---|
| 函数一口气跑到底 | 审批/重启后难恢复 | 拆成节点，状态随节点流动 |
| 分支藏在函数内部 | 复盘难知为何走到某结果 | 用条件边显式表达 |
| 超时后从头重跑 | 重复审批、重复写回 | 从检查点恢复 + 复用幂等键 |
| 调试日志代替业务记录 | 出事后翻日志猜过程 | 关键步骤写入任务状态和审计事件 |

---

## 三、三个基本概念（State / Node / Edge）

### 3.1 State（状态）：任务流动时携带的数据

State 是节点间共享的数据，像一张跟着任务流动的"记录表"。前一个节点写入，后一个节点读取。

```python
class ReviewState(TypedDict):
    question: str
    answer: str
    risk_level: Literal["low", "medium", "high"]   # 用 Literal 限制取值（对齐第2章 RiskLevel 三值）
    review_status: str
```

**为什么 State 不能只存函数局部变量？** 因为流程一停，局部变量就丢。真实任务里审批要等几小时、Worker 可能重启、进程可能崩溃——状态必须跟着任务走才能恢复。

### 3.2 Node（节点）：每一步都是一个普通函数

节点就是普通函数，接收当前状态，返回**要更新的字段**（不必返回完整状态）。

```python
def call_model(state) -> dict:
    return {"answer": "库存低于安全线，建议创建采购申请。", "risk_level": "high"}

def decide_review(state) -> dict:
    if state["risk_level"] == "high":
        return {"review_status": "required"}
    return {"review_status": "not_required"}
```

**关键**：节点只返回"这一站新增/修改了什么"，LangGraph 会把返回值合并回状态。每个节点职责单一，容易测试。

### 3.3 Edge（边）：把节点连成流程

普通边 = 固定顺序；条件边 = 根据状态选下一步。

```python
def route_after_decide(state) -> str:
    if state["review_status"] == "required":
        return "human_review"
    return "finish"

graph.add_conditional_edges("decide_review", route_after_decide,
    {"human_review": "human_review", "finish": "finish"})
```

**关键**：条件边的路由函数**只返回下一跳名称，不修改外部系统**。这样分支逻辑能单独测试，复盘时也能看出"为什么走到这一步"。

---

## 四、invoke 与 stream：运行和观察

| 方法 | 适合做什么 |
|---|---|
| invoke() | 看最终状态是否正确 |
| stream() | 看每个节点更新了什么 |
| 调试日志 | 排查开发问题（**不能替代业务记录**） |
| AuditEvent | 事后说明谁做了什么（业务复盘用） |

> **stream() 不是审计记录**——它帮开发者观察任务路径，但业务复盘仍需 AuditEvent（第 8 章）。这是"调试路径 ≠ 业务审计"的边界。

---

## 五、MOTOR-42 采购状态图

### 5.1 节点分工要清楚

判断、审批、写回、记录**不要混在同一个函数中**：

| 节点 | 只做什么 | 不做什么 |
|---|---|---|
| collect_evidence | 收集证据 | 不生成采购单、不做审批判断 |
| draft_business_patch | 生成变更单草稿 | 不直接写 ERP |
| policy_check | 判断是否需要审批 | 不替代审批人 |
| request_approval | 请求审批 | 不做权限校验 |
| write_back_erp | 写回 ERP | 不判断是否该写 |
| record_audit | 记录审计 | — |

**为什么分工这么细？** 因为只有分工清楚，才能单独测试每个节点、才能在某个节点失败时精准定位。如果"判断+审批+写回"混在一起，出了问题你根本不知道是哪一步错。

### 5.2 条件边：把业务分支摆在图上

```python
def route_after_policy(state):
    if state["policy_decision"]["status"] == "approval_required":
        return "request_approval"
    if state["policy_decision"]["status"] == "allowed":
        return "write_back_erp"
    return "finish_denied"

def route_after_approval(state):
    if state["approval_status"] == "approved":
        return "write_back_erp"
    return "finish_rejected"

def route_after_writeback(state):
    result = state["writeback_result"]
    if result["status"] == "success":
        return "record_audit"
    if result["status"] == "timeout" and state["retry_count"] < 2:
        return "write_back_erp"          # 重试，但有上限
    return "finish_failed"
```

关键点：
- 审批拒绝后**不继续写 ERP**；
- 写回超时且未超重试次数 → 回写回节点（**循环必须有出口**）。

> **三个不同结束节点（finish_denied/rejected/failed）不要合并成一个 failed**——否则复盘时分不清"是被策略拒绝、审批拒绝、还是写回失败"。三种失败的原因和责任人完全不同。

---

## 六、人工审批：interrupt

真实审批不是同步函数。`interrupt()` 表达"等外部输入"：

```python
from langgraph.types import interrupt

def request_approval_with_interrupt(state):
    approval_input = {"task_id": state["task_id"], "patch": state["business_patch"]}
    approval_result = interrupt(approval_input)  # 图暂停，把信息交给外部
    return {"approval_status": approval_result["status"]}
```

恢复时用**同一个 thread_id**：

```python
config = {"configurable": {"thread_id": "task_motor42_001"}}
purchase_app.invoke(initial_state, config=config)   # 第一次启动
purchase_app.invoke(Command(resume={"status": "approved"}), config=config)  # 审批后恢复
```

两个关键注意点：

1. **恢复时换新 thread_id，系统会认为是另一个任务**；
2. **不要在 interrupt 之前写 ERP、扣预算**——被暂停的节点恢复时可能重新进入函数，副作用应放在后续节点。

---

## 七、checkpointer 与幂等键（本章最重要的区分）

`interrupt()` 解决"在哪里暂停"，`checkpointer` 解决"暂停时状态存哪"。

教学用内存检查点 MemorySaver()，真实系统用持久化（内存检查点在服务重启后会丢）。

**这是全书最容易混淆、也最重要的一个区分**：

> **checkpointer 记录"图运行到哪里"；idempotency_key 约束"外部业务动作是否重复"。检查点不能替代幂等键。**

用场景说明：任务在 write_back_erp 节点超时，从检查点恢复后，图**重新进入**这个节点。这时：

- 没有幂等键 → ERP 当成新请求，建第二张单；
- 有幂等键 → ERP 识别"这是刚才那件事"，返回已有结果。

所以：**检查点解决"流程不从头跑"，幂等键解决"外部不重复写"。两者缺一不可。** 第 1 章的事故，就是两个都缺。

---

## 八、失败路径与重试出口

| 失败类型 | 图中怎么走 | 需检查什么 |
|---|---|---|
| 证据缺失 | 暂停等待补证 | 不生成没依据的变更单 |
| 审批拒绝 | 进入拒绝结束节点 | 不继续写 ERP |
| 策略拒绝 | 进入阻断结束节点 | 保留拒绝原因 |
| ERP 超时 | 重试预算内回写回节点 | **复用同一个 idempotency_key** |
| ERP 冲突 | 进入人工处理 | 不覆盖已有单据 |

> **验证的是流程行为，不是命令行输出。** 超时重试场景里 write_back_erp 可以出现两次，但 idempotency_key 必须不变——这样才能说明"恢复执行"和"防重复写回"是两件事。

---

## 九、LangGraph 不替代业务对象

LangGraph 负责组织步骤，但**不替代业务对象**。状态图中最好只保存对象的摘要或引用，不把所有业务事实塞进图状态。

| LangGraph 概念 | 接回 AgentOS 后对应什么 |
|---|---|
| State | TaskRun 的运行快照 |
| 节点函数 | 查询证据、起草变更单、写回工具 |
| 条件边 | 策略结果、审批结果、写回结果 |
| interrupt() | ApprovalRequest 与审批回调 |
| checkpointer | 任务恢复能力，不是业务数据库 |
| stream() | 调试和 trace，不是审计 |

**完整伪代码（状态图的运行与恢复流程）**：

```
# 定义状态（跟着任务流动的记录表）
State = { task_id, evidence_refs, business_patch, policy_decision,
          approval_status, writeback_result, retry_count, node_path }

# 定义节点（每个节点只做一件事，返回要更新的字段）
节点 collect_evidence:  查库存/合同/预算 → 写入 evidence_refs
节点 draft_patch:       生成 BusinessPatch 草稿 → 写入 business_patch
节点 policy_check:      判断风险 → 写入 policy_decision
节点 request_approval:  人工审批 → interrupt(审批信息) 暂停
节点 write_back_erp:    写回 ERP（带幂等键）→ 写入 writeback_result
节点 record_audit:      记录审计

# 定义条件边（分支摆在图上，不藏在节点内部）
边 policy_check 之后：
    需要审批 → request_approval
    允许     → write_back_erp
    拒绝     → finish_denied
边 request_approval 之后：
    批准     → write_back_erp
    拒绝     → finish_rejected
边 write_back_erp 之后：
    成功     → record_audit
    超时且重试次数<上限 → write_back_erp   # 循环，复用同一幂等键
    超时且重试次数=上限 → finish_failed

# 运行：用同一 thread_id 启动和恢复
invoke(initial_state, config={"thread_id": task_id})          # 第一次启动
invoke(Command(resume={"status": "approved"}), config={"thread_id": task_id})  # 审批后恢复
```

> 看这个伪代码能抓住 LangGraph 的本质：**流程从"函数"变成"图"**——每个节点是独立可测的函数，分支显式写在条件边上，`interrupt` 暂停等待审批，`checkpointer` 靠 thread_id 恢复到原位置。超时重试时循环回写回节点，但**幂等键不变**（防重复写回）。

---

## 十、前沿对照（2026 现状）

这一章讲的"状态图 + 检查点 + 暂停恢复"，在 2026 年已经演变成主流框架的**标准能力**，但实现范式有分叉：

| 本书 LangGraph 机制 | 2026 对应 |
|---|---|
| checkpointer + interrupt | LangGraph **durable execution**（持久执行）——状态持久化到 DB，进程崩溃后能恢复 |
| 状态图（State/Node/Edge） | LangGraph StateGraph 是**显式图**范式 |
| 多 Agent 协作 | OpenAI Agents SDK 用 **Handoff**（agent 作为工具互相委托），是**非显式图**范式；CrewAI 用 **Crew** 显式编排 |
| 长流程恢复 | Microsoft Agent Framework 的 **Durable Extension + Checkpoints**、CrewAI 的 **Flow 持久化** |

**本质趋势**：无论显式图（LangGraph/CrewAI）还是隐式委托（OpenAI Handoff），**主流框架都在补"持久执行"**——因为 Agent 一旦有外部副作用，就必须能暂停、恢复、追责。这正是本章"检查点 + 幂等键"思想的前沿延伸。

---

## 十一、面试怎么答

**Q1：LangGraph 的 State、Node、Edge 分别是什么？**

> State 是节点间共享的数据（任务流动时携带的数据）；Node 是普通函数，接收状态返回要更新的字段；Edge 连接节点，普通边表示固定顺序，条件边根据状态选下一步。核心是把流程从"函数"变成"可观察、可暂停、可恢复的图"。

**Q2：LangGraph 的 interrupt 和 checkpointer 有什么区别？**

> interrupt 解决"在哪里暂停"——节点执行到需要人工输入的位置时暂停，把信息交给外部；checkpointer 解决"暂停时状态存哪"——把图状态持久化，进程重启后能恢复。两者配合实现"人工审批 → 暂停 → 恢复"。

**Q3：检查点和幂等键有什么区别？（高频）**

> 检查点记录"图运行到哪一步"（流程层面），幂等键约束"外部业务动作是否重复"（数据层面）。超时重试时，检查点让流程从原节点继续，幂等键让外部系统识别"这是同一件事"。两者缺一不可——检查点不能替代幂等键，否则从检查点恢复后重新进入写回节点，会重复创建单据。

---

## 本章小结

1. LangGraph 核心是状态、节点、边。
2. 条件边要把业务分支摆在图上，不要藏在节点内部。
3. 暂停恢复和防重复写回是两件事：检查点不能替代业务幂等键。


---

## 阅读导航与关联

- [AgentOS 阅读目录](/agent/agentos-index)
