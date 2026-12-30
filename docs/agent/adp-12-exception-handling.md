---
title: 第 12 章：Exception Handling and Recovery（异常处理与恢复）
description: 真实环境里，agent 一定会遇到意外情况、错误、故障——工具失败、网络抖动、非法数据、服务不可用。没有结构化处理，agent 就会脆弱、不可靠、一遇意外就整个崩溃。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - exception-handling
  - 容错
  - 面试
readingTime: 约 8 分钟
---

# 第 12 章：Exception Handling and Recovery（异常处理与恢复）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 12 章，书 p194–201
> 去重说明：本章与 [4.7 调度 Harness：任务编排层（后端工程能力）](/agent/scheduling-harness) 部分重叠（4.7 侧重"调度/Harness 任务编排"，有涉及容错/重试/状态恢复）。本章的**增量**是：完整的"检测→处理→恢复"三阶段框架、5 种处理策略 + 4 种恢复机制的清单、ADK 的 fallback handler 代码、6 个应用场景。故**引用 4.7 + 补增量**，不重复 4.7 已讲透的调度框架设计。

---

## 一、这是什么（上下文）

真实环境里，agent 一定会遇到**意外情况、错误、故障**——工具失败、网络抖动、非法数据、服务不可用。没有结构化处理，agent 就会**脆弱、不可靠、一遇意外就整个崩溃**。

**一句话定义**：这个模式让 agent **预见潜在问题，并制定策略缓解它们**，出错后能**恢复到稳定状态**。

**和 Reflection 的关系（本章点出）**：这个模式有时会配合 Reflection 用——初次尝试失败抛异常，反思过程分析失败原因，用改进的 prompt 重试。**异常处理是"兜底"，反思是"改进重试"**。

---

## 二、三阶段框架（本章核心）

```
检测（Detection）→ 处理（Handling）→ 恢复（Recovery）
```

### 2.1 Error Detection（错误检测）——怎么发现出错了

- 工具输出**无效/畸形** → 用 **JSON Schema / 字段校验**检查结构是否符合预期；
- 特定 **API 错误码**（404 Not Found、500 Internal Server Error）→ 直接判读错误码；
- 服务/API 响应**异常慢** → **三类超时**：单步超时、任务级超时、心跳检测（4.7 已讲）；
- **不连贯、偏离预期格式**的响应 → 格式/正则校验；
- 其他 agent 或专门监控系统的**主动异常检测**（异常分数/看板阈值，在问题升级前抓到）。

### 2.2 Error Handling（错误处理）——发现后怎么应对（5 种策略）

| # | 策略 | 含义 |
|---|---|---|
| 1 | **logging** | 记录错误详情供调试分析 |
| 2 | **retries** | 重试，可能微调参数（尤其适合瞬时错误） |
| 3 | **fallbacks** | 用替代策略/方法，保住部分功能 |
| 4 | **graceful degradation** | 无法完全恢复时，维持部分功能，至少给点价值 |
| 5 | **notification** | 需要人工介入时，通知人类操作员或其他 agent |

### 2.3 Recovery（恢复）——把 agent 拉回稳定态（4 种机制）

| # | 机制 | 含义 |
|---|---|---|
| 1 | **state rollback** | 回滚最近的变更/事务，撤销错误影响。**落地前提**：要有事务/快照/版本号记录，否则无从回滚（4.7 已讲）。现代框架如 LangGraph 用 **checkpoint** 实现 |
| 2 | **diagnosis** | 彻底调查错误原因，防止复发 |
| 3 | **self-correction / replanning** | 调整计划/逻辑/参数，避免同样的错 |
| 4 | **escalation** | 严重情况交给人工或更高层系统 |

**本质**：把 agent 从"脆弱不可靠"变成"健壮可信赖"——遇到挑战也能维持功能、最小化停机、无缝体验。

---

## 三、6 个应用场景

| # | 场景 | 异常 | 应对 |
|---|---|---|---|
| 1 | 客服 chatbot | 数据库临时宕机 | 检测 API 错误 → 告知用户稍后再试 → 或升级人工 |
| 2 | 自动交易 | "资金不足"/"市场关闭" | 记录错误、不反复试无效交易、通知用户或调策略 |
| 3 | 智能家居 | 网络故障关灯失败 | 检测失败 → 重试 → 仍失败就通知用户手动处理 |
| 4 | 数据处理 | 损坏文件 | 跳过坏文件、记日志、继续处理其他、最后报告 |
| 5 | 网页爬虫 | CAPTCHA/结构变了/503 | 暂停、换代理、或报告失败的 URL |
| 6 | 机器人/制造 | 机械臂抓取失败 | 传感器检测 → 重新对准重试 → 持续失败则报警或换零件 |

---

## 四、具体怎么做（代码，ADK 版）

核心是**用 state 标志位 + SequentialAgent 做 fallback 降级**——三段 agent 顺序跑：

```python
from google.adk.agents import Agent, SequentialAgent

# 1. 主处理器：用精确工具查位置
primary_handler = Agent(name="primary_handler", model="gemini-2.0-flash-exp",
    instruction="用 get_precise_location_info 工具，传入用户地址",
    tools=[get_precise_location_info])

# 2. 降级处理器：看 state 标志位决定是否走备用方案
fallback_handler = Agent(name="fallback_handler", model="gemini-2.0-flash-exp",
    instruction="""检查 state['primary_location_failed']：
    - 若为 True，从原始查询提取城市，改用 get_general_area_info 工具
    - 若为 False，什么都不做""",
    tools=[get_general_area_info])

# 3. 响应 agent：呈现最终结果
response_agent = Agent(name="response_agent", model="gemini-2.0-flash-exp",
    instruction="呈现 state['location_result']；若不存在/为空，道歉说明无法获取",
    tools=[])

robust_location_agent = SequentialAgent(
    name="robust_location_agent",
    sub_agents=[primary_handler, fallback_handler, response_agent])
```

**关键机制**：主工具失败时**写一个 state 标志位**（`primary_location_failed=True`），fallback handler 读到标志位就**自动降级到备用工具**（精确位置 → 大致区域）。这是"**fallback + graceful degradation**"在 ADK 里的落地。

---

## 五、前沿延伸（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状。

1. **重试的工程化**：retries 不能盲目重试——要**指数退避（exponential backoff）+ 抖动（jitter）**，且只对**幂等**操作重试（否则可能重复扣款/重复下单）。这是"瞬时错误重试"的正确姿势。
2. **熔断器（Circuit Breaker）模式**：下游服务持续失败时，**快速失败**（不再傻等超时），进入"半开"状态试探恢复——比无限重试更稳。这是从微服务借来的成熟容错模式。
3. **确定性兜底优于 LLM 兜底**：能用确定性逻辑（默认值、缓存结果、上次快照）兜底的，别交给 LLM 现编——LLM 兜底本身可能再出错。这与"agent 不会替代确定性工作流，反而更需要强确定性支持"一脉相承（呼应第 16 章 Resource-Aware Optimization 对确定性资源的重视）。
4. **可观测性前置**：异常处理的"检测"依赖**可观测性**（日志、指标、trace），2026 的实践把异常处理和第 19 章 Evaluation/Monitoring 打通，用 OpenTelemetry 等统一观测（呼应 AgentOS 笔记第 8 章）。
5. **框架已内置容错**：LangGraph 的 **checkpointing**（对应 state rollback）、OpenAI Agents SDK / ADK 的**重试与错误捕获**，让"检测→处理→恢复"从手写变成框架能力。

---

## 六、和已有笔记的去重衔接

- **4.7 已讲透**：调度/Harness 任务编排层的整体设计（侧重编排、状态机、容错思想）。
- **本章增量**：检测→处理→恢复三阶段框架、5 处理策略 + 4 恢复机制清单、ADK fallback 代码、6 场景。

---

## 七、面试怎么答

**Q0（Rule of thumb）：什么时候用异常处理？**

> 任何部署在**动态真实环境**的 agent——只要可能出现系统故障、工具错误、网络问题、不可预测输入，且可靠性是关键需求——都要用。

**Q1：异常处理的三阶段？**

> 检测 → 处理 → 恢复。检测看工具输出/API 错误码/timeout/畸形响应/主动监控；处理 5 策略（logging/retries/fallbacks/graceful degradation/notification）；恢复 4 机制（state rollback/diagnosis/self-correction/escalation）。

**Q2：fallback 和 graceful degradation 的区别？**

> fallback 是"换一个替代方案"（精确位置失败改用大致区域）；graceful degradation 是"无法完全恢复时维持部分功能，给点价值"。二者经常一起用——降级到备用方案本身就是一种 graceful degradation。

**Q3：异常处理和 Reflection 什么关系？**

> 异常处理是"兜底"（出错后恢复到稳定态）；Reflection 是"改进重试"（分析失败原因、改进 prompt 重试）。两者常配合：失败抛异常 → 反思分析 → 改进重试。

**Q4：重试要注意什么？**

> 指数退避 + 抖动，且只对幂等操作重试（避免重复扣款）；下游持续失败用熔断器快速失败，别傻等超时。

**Q5：异常处理和 HITL（下一章）的边界？**

> escalation（升级）和 notification（通知）正是异常处理和 HITL 的接口——agent 自己搞不定、恢复不了时，就升级给人工。异常处理是"自动恢复"，HITL 是"人工接管"，两者靠 escalation/notification 衔接。

---

## 本章小结

1. Exception Handling = 预见问题 + 出错后恢复稳定态。
2. 三阶段：检测（工具输出/错误码/timeout/监控）→ 处理（5 策略）→ 恢复（4 机制）。
3. 与 Reflection 配合：异常兜底 + 反思改进重试。
4. 落地：ADK 用 state 标志位 + SequentialAgent 做 fallback 降级。
5. 前沿：指数退避重试、熔断器、确定性兜底优先、可观测性前置。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
