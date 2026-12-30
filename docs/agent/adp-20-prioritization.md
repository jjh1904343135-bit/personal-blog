---
title: 第 20 章：Prioritization（优先级排序）
description: 复杂动态环境里，agent 常面对大量潜在动作、冲突目标、有限资源。没有"决定下一步做什么"的明确流程，就会效率下降、延误、或完不成关键目标。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - prioritization
  - 优先级
  - 面试
readingTime: 约 7 分钟
---

# 第 20 章：Prioritization（优先级排序）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 20 章，书 p322–332
> 类型：全新（新建），与已有笔记无重叠。

---

## 一、这是什么（上下文）

复杂动态环境里，agent 常面对**大量潜在动作、冲突目标、有限资源**。没有"决定下一步做什么"的明确流程，就会效率下降、延误、或完不成关键目标。

**一句话定义**：Prioritization 让 agent **评估并排序任务/目标/动作**，按重要性、紧迫性、依赖关系、既定标准排序，把精力集中在最关键的任务上。

> 类比：像人类团队组织——管理者综合所有成员输入，给任务排优先级。

---

## 二、四个基本要素（本章骨架）

| # | 要素 | 含义 |
|---|---|---|
| 1 | **Criteria Definition（标准定义）** | 定评估规则/指标：紧迫性（时间敏感度）、重要性（对主目标的影响）、依赖关系（是否是他任务的前提）、资源可用性（工具/信息是否就绪）、成本/收益、用户偏好 |
| 2 | **Task Evaluation（任务评估）** | 按标准评估每个任务——从简单规则到 LLM 复杂打分/推理 |
| 3 | **Scheduling/Selection Logic（调度选择）** | 基于评估选最优下一步——用队列或高级规划组件 |
| 4 | **Dynamic Re-prioritization（动态重排）** | 情况变化时改优先级（新紧急事件/临近 deadline），保证适应性 |

**三个层级**：① 选总目标（高层目标优先级）；② 排计划内步骤（子任务优先级）；③ 从可选动作选下一步（动作选择）——对应"战略目标 → 战术决策"的谱系。

**为什么必须拆成四个环节（追到根）**：没有"标准定义"就没法客观排序（纯拍脑袋）；没有"任务评估"标准就落不了地；没有"调度选择"评估结果变不成动作；没有"动态重排"就应对不了变化——少了任何一环，优先级排序都会退化。尤其**动态重排**：如果死守初始优先级，新紧急事件（如系统宕机）出现时 agent 还在处理低优先级任务，就会误事。

**优先级算法比较**：

| 算法 | 做法 | 适用 | 局限 |
|---|---|---|---|
| **重要性×紧迫性矩阵**（Eisenhower） | 两维四象限 | 简单直观 | 只两维，覆盖不了依赖/成本 |
| **加权打分** | 各标准打分 × 权重求和 | 标准明确可量化 | 权重难定 |
| **优先级队列/EDF**（最早截止优先） | 按 deadline 排序 | 实时系统 | 忽略重要性 |
| **LLM 排序** | LLM 理解语义打分/排序 | 标准模糊、需语义理解 | 不稳定、慢、贵 |

> 选型：标准明确可量化 → 加权打分；实时 deadline 驱动 → 优先级队列；标准模糊需语义理解 → LLM 排序（低 temperature + rubric 保证可复现）。

---

## 三、7 个应用场景

| # | 场景 | 优先级逻辑 |
|---|---|---|
| 1 | 自动客服 | 系统宕机 > 密码重置；高价值客户优先 |
| 2 | 云计算 | 峰值时优先关键应用，批量任务挪到低峰 |
| 3 | 自动驾驶 | 刹车避撞 > 保持车道 > 省油 |
| 4 | 金融交易 | 按行情/风险/利润/实时新闻排序 |
| 5 | 项目管理 | 按 deadline/依赖/团队可用性/战略重要性 |
| 6 | 网络安全 | 按威胁严重性/影响/资产关键性排序告警 |
| 7 | 个人助理 | 按用户定义重要性/临近 deadline/上下文排日程 |

---

## 四、具体怎么做（代码，LangChain 版）

核心：**Project Manager agent**，用 P0/P1/P2 三级优先级 + 四个工具（建任务/设优先级/分配工人/列任务）：

```python
from typing import Optional
from pydantic import BaseModel, Field

class Task(BaseModel):
    id: str
    description: str
    priority: Optional[str] = None      # P0, P1, P2
    assigned_to: Optional[str] = None

class SuperSimpleTaskManager:
    """内存任务管理器：dict 存 O(1) 查找/更新/删除"""
    def __init__(self):
        self.tasks: Dict[str, Task] = {}
        self.next_task_id = 1

    def create_task(self, description: str) -> Task:
        task_id = f"TASK-{self.next_task_id:03d}"
        new_task = Task(id=task_id, description=description)
        self.tasks[task_id] = new_task
        self.next_task_id += 1
        return new_task

    def update_task(self, task_id: str, **kwargs) -> Optional[Task]:
        task = self.tasks.get(task_id)
        if task:
            # model_copy 做类型安全的更新
            update_data = {k: v for k, v in kwargs.items() if v is not None}
            updated = task.model_copy(update=update_data)
            self.tasks[task_id] = updated
            return updated
        return None

task_manager = SuperSimpleTaskManager()

class PriorityArgs(BaseModel):
    task_id: str = Field(description="任务 ID，如 'TASK-001'")
    priority: str = Field(description="优先级，必须是 'P0'/'P1'/'P2'")

def assign_priority_to_task_tool(task_id: str, priority: str) -> str:
    if priority not in ["P0", "P1", "P2"]:
        return "Invalid priority. Must be P0, P1, or P2."
    task = task_manager.update_task(task_id, priority=priority)
    return f"Assigned priority {priority} to task {task.id}."

pm_tools = [
    Tool(name="create_new_task", func=create_new_task_tool, args_schema=CreateTaskArgs),
    Tool(name="assign_priority_to_task", func=assign_priority_to_task_tool, args_schema=PriorityArgs),
    Tool(name="assign_task_to_worker", func=assign_task_to_worker_tool, args_schema=AssignWorkerArgs),
    Tool(name="list_all_tasks", func=task_manager.list_all_tasks),
]

pm_prompt = ChatPromptTemplate.from_messages([
    ("system", """你是一个 Project Manager agent，管理任务：
    1. 先用 create_new_task 建任务拿到 task_id
    2. 分析请求里是否提到优先级（urgent/ASAP/critical → P0）或工人
    3. 缺信息就用默认值（P1 + Worker A）
    4. 用 list_all_tasks 展示最终状态
    可用工人：Worker A / Worker B / Review Team
    优先级：P0 最高 → P1 中 → P2 最低"""),
    ("placeholder", "{chat_history}"),
    ("human", "{input}"),
    ("placeholder", "{agent_scratchpad}"),
])

pm_agent = create_react_agent(llm, pm_tools, pm_prompt)
pm_agent_executor = AgentExecutor(
    agent=pm_agent, tools=pm_tools, verbose=True, handle_parsing_errors=True,
    memory=ConversationBufferMemory(memory_key="chat_history", return_messages=True))
```

**关键机制**：
- **P0/P1/P2 三级**是最简单的优先级模型（类比软件 bug 的 severity 分级）；
- **`model_copy` 做类型安全更新**（而非直接改属性），`dict` 存储保证 O(1) 查找/更新/删除；
- **prompt 里显式写"缺信息用默认值 P1 + Worker A"**——把"模糊请求"映射到合理默认，而不是卡住；
- 工具用 **Pydantic `args_schema`** 校验参数。

**两个跑通场景（原书 run_simulation，体现"模糊请求→默认值"）**：

| 用户请求 | agent 动作 |
|---|---|
| "Create a task to implement a new login system. It's urgent and should be assigned to Worker B." | 建任务 → "urgent" 映射 P0 → 分配 Worker B |
| "Manage a new task: Review marketing website content."（无优先级/工人信息） | 建任务 → 走默认 P1 + Worker A |

---

## 五、前沿延伸（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状。

1. **优先级与资源感知（第 16 章）的合流**：优先级排序本质是"在资源约束下做选择"，和第 16 章 Resource-Aware Optimization 的"质量 vs 成本权衡"是同一问题的两面——优先级的"紧迫性/重要性"权重，最终要映射到"给多少资源"。
2. **LLM 打分的可复现性**：用 LLM 做任务评估（打分/排序）时，低 temperature + 明确 rubric（如"P0=立即、P1=今天、P2=本周"）保证排序可复现；纯 LLM 打分可能不稳定，可混合确定性规则。
3. **动态重排的工程落地**：优先级队列 + 事件驱动（新紧急事件触发重排）成为 agent 编排框架的标配——LangGraph 的 `interrupt()` + 条件边可表达"检测到高优先级事件就中断当前任务"：

```python
# LangGraph 表达"高优先级事件中断当前任务"的伪代码
def should_interrupt(state):
    return "handle_urgent" if state.get("urgent_event") else "continue"
builder.add_conditional_edges("work_step", should_interrupt, {
    "handle_urgent": "urgent_handler",   # 检测到紧急事件 → 中断去处理
    "continue": "next_step"})
```
4. **与 Goal Setting（第 11 章）衔接**：优先级标准里的"重要性"本质是"对主目标的贡献度"——优先级排序是目标管理的执行层。

---

## 六、面试怎么答

**Q0（Rule of thumb）：什么时候用优先级排序？**

> 当 agent 系统需要**自主管理多个、常冲突的任务/目标，且在资源约束下**在动态环境里有效运作时用。

**Q1：Prioritization 的四个要素？**

> 标准定义（紧迫性/重要性/依赖/资源/成本收益/用户偏好）→ 任务评估（按标准打分）→ 调度选择（选最优下一步）→ 动态重排（情况变化改优先级）。

**Q2：优先级发生在哪些层级？**

> 三层：选总目标（高层）、排计划内步骤（子任务）、选下一步动作（动作选择）。对应战略目标到战术决策。

**Q3：为什么要动态重排？**

> 情况会变——新紧急事件出现、deadline 临近，如果死守原优先级就会误事。动态重排让 agent 实时调整焦点，保证适应性和响应性。

**Q4：LLM 打分排序怎么保证可复现？**

> 低 temperature + 明确 rubric（P0/P1/P2 的定义）+ 混合确定性规则。纯 LLM 打分可能不稳定，关键场景用确定性规则兜底。

---

## 本章小结

1. Prioritization = 评估并排序任务/目标/动作，聚焦最关键任务。
2. 四要素：标准定义 → 任务评估 → 调度选择 → 动态重排。
3. 三层级：选目标 / 排步骤 / 选动作。
4. 落地：P0/P1/P2 三级 + 工具（建/设优先级/分配/列任务）+ prompt 默认值。
5. 前沿：与资源感知合流、LLM 打分可复现、动态重排工程化、衔接目标管理。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
