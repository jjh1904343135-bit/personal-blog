---
title: 第 13 章：Human-in-the-Loop（人在环）
description: 随着 AI 进入关键决策流程，"全自主"在高复杂度、高模糊度、高风险领域往往是不审慎的——AI 犯错可能带来严重的安全/财务/伦理后果。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - HITL
  - 人在环
  - escalation
  - 面试
readingTime: 约 9 分钟
---

# 第 13 章：Human-in-the-Loop（人在环）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 13 章，书 p201–209
> 去重说明：本章与 [第 7 章：OPA 与工具工程 —— 策略、审批、幂等和补偿](/agent/agentos-07-opa) 互补（不重复）。AgentOS 第 7 章讲的是 **HITL 的工程实现层**——OPA 策略审批、幂等键、错误分类、补偿任务（"能不能执行"怎么用代码落地）。本章讲的是 **HITL 的概念框架层**——6 个关键维度、human-on-the-loop 变体、代价权衡、escalation 语义。故**引用 AgentOS + 补增量**，两者是"概念框架 vs 工程实现"的关系。

---

## 一、这是什么（上下文）

随着 AI 进入关键决策流程，"全自主"在高复杂度、高模糊度、高风险领域往往是**不审慎的**——AI 犯错可能带来严重的安全/财务/伦理后果。

**一句话定义**：HITL 是**把人类判断、创造力、细致理解，与 AI 的计算力、效率刻意编织在一起**的策略。核心是**协同（synergy）**——AI 不是替代人类，而是**增强（augment）**人类能力。

> 关键立场：即使 AI 技术飞速进步，**人类的监督、战略输入、协作交互仍然不可或缺**。HITL 确保 AI 在伦理边界内、遵守安全协议、以最优效果达成目标。

**三种实现形态（从轻到重）**：
1. **人类做验证者/审查者**：检查 AI 输出，确保准确、找错；
2. **实时引导纠错**：人类实时给反馈、纠正 AI 行为；
3. **作为伙伴协作**：人类和 AI 通过交互式对话/共享界面**共同解决问题、做决策**。

---

## 二、6 个关键维度（完整框架，本章核心）

| # | 维度 | 含义 |
|---|---|---|
| 1 | **Human Oversight**（监督） | 监控 agent 表现和输出（日志审查/实时看板），确保遵守准则、防不良结果 |
| 2 | **Intervention and Correction**（干预纠正） | agent 遇错/模糊场景请求人类介入，人类纠错、补数据、引导，也反哺 agent 后续改进 |
| 3 | **Human Feedback for Learning**（反馈学习） | 收集人类反馈精炼模型，最典型是 **RLHF** |
| 4 | **Decision Augmentation**（决策增强） | AI 给分析和建议，**人类做最终决定**（AI 提供洞察，非全自主） |
| 5 | **Human-Agent Collaboration**（人机协作） | 各自贡献长处：agent 处理常规数据处理，人类做创造性问题解决/复杂谈判 |
| 6 | **Escalation Policies**（升级策略） | 规定 agent **何时、如何**把任务升级给人类，防止超出能力时出错。**必要**：agent 的置信度边界无法靠模型自身可靠自评，必须预先显式定义升级阈值 |

**两个领域的典型例子**：金融——大额企业贷款的最终审批需要人类信贷员评估"领导力品格"这类定性因素；法律——正义和问责的核心原则要求人类法官对量刑等关键决定保留最终权威。

---

## 三、Caveats（诚实反思，面试加分）

1. **不可扩展（最核心）**：人类监督精度高，但操作员管不了百万级任务——**精度和规模是根本权衡**，需要"自动化管规模 + HITL 管精度"的混合方案；
2. **依赖专家**：AI 能生成代码，但只有熟练开发者能找出微妙错误、给出正确引导；生成训练数据时标注员也需要专门培训；
3. **隐私**：敏感信息暴露给人类操作员前必须**严格匿名化**，增加流程复杂度。

---

## 四、human-on-the-loop 变体（本章独有，面试亮点）

这是 HITL 的**变体（variation，仍属广义 HITL 范畴）**：**人类专家定义顶层策略，AI 执行即时动作来确保合规**——"人在环外、人在策略层"。

两个例子：
- **自动交易**：人定策略"70% 科技股 + 30% 债券，单只不超过 5%，跌 10% 自动卖"→ AI 实时监控市场、满足条件立刻执行。AI 管**高频即时动作**，人管**慢速战略策略**；
- **现代呼叫中心**：人定规则"提到'服务中断'立刻转技术专员""客户语气高度沮丧就转人工"→ AI 实时听辨、自动路由，无需逐案人工干预。

> **关键区别**：**HITL 是"逐案人工介入"，human-on-the-loop 是"人定规则、AI 批量执行"**——后者解决了 HITL 的扩展性问题。

---

## 五、8 个应用场景

| # | 场景 | HITL 介入点 |
|---|---|---|
| 1 | 内容审核 | 边界/模糊案例升级人工审核 |
| 2 | 自动驾驶 | 复杂/危险场景交还人类驾驶员 |
| 3 | 金融欺诈检测 | 高风险/模糊警报交分析师 |
| 4 | 法律文档审查 | AI 初筛 + 律师终审 |
| 5 | 客服 | 复杂/情绪化问题转人工 |
| 6 | 数据标注 | 人提供 ground truth |
| 7 | 生成式 AI 精炼 | 人编辑润色 |
| 8 | 自主网络 | 高风险警报升级 |

---

## 六、具体怎么做（代码，ADK 版）

### 6.1 escalation 工具 + 个性化 callback（**简化版伪代码，非可运行**，完整 import 见原书 p205）

```python
from google.adk.agents import Agent
from google.adk.tools.tool_context import ToolContext
from google.adk.callbacks import CallbackContext
from google.adk.models.llm import LlmRequest
from google.genai import types
from typing import Optional

def troubleshoot_issue(issue: str) -> dict: ...      # 基础排障
def create_ticket(issue_type: str, details: str) -> dict: ...  # 建工单
def escalate_to_human(issue_type: str) -> dict: ...       # 升级给人工专家（核心 HITL 工具）

technical_support_agent = Agent(
    name="technical_support_specialist",
    model="gemini-2.0-flash-exp",
    instruction="""先查 state['customer_info']['support_history']，若有则引用。
    技术问题：troubleshoot_issue 分析 → 引导排障 → 仍失败 create_ticket。
    超出排障的复杂问题：escalate_to_human 转人工专家。
    保持专业而共情的语气。""",
    tools=[troubleshoot_issue, create_ticket, escalate_to_human])

# 个性化 callback：调 LLM 前从 state 取客户信息注入 prompt
def personalization_callback(callback_context, llm_request):
    customer_info = callback_context.state.get("customer_info")
    if customer_info:
        # 把姓名/等级/购买史拼成 system message 插到 prompt 最前
        ...
```

**关键点**：`escalate_to_human` 是 HITL 的核心工具——保证复杂/敏感案例转给人类专家。`personalization_callback` 展示 HITL 系统如何在调 LLM 前注入上下文做个性化。

---

## 七、前沿延伸（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状（AgentOS 第 7 章已覆盖 OPA 策略审批、幂等键、补偿等工程实现）。

1. **HITL 的工程化形态**：AgentOS 第 7 章讲的 **OPA 策略审批 + ApprovalRequest/ApprovalGrant** 正是 HITL 的"结构化授权"落地——策略判断（机器规则）和人工审批（人的决定）分离，人工审批"谁批、批什么"通过 Grant 短期令牌落地。
2. **框架内置 HITL 原语**：OpenAI Guardrail、CrewAI 的 HITL trigger、Microsoft Agent Framework 的 checkpoints，都内置了"暂停等人"的原语，把 escalation 从手写工具变成框架能力。
3. **human-on-the-loop 的兴起**：面对"精度 vs 规模"的根本权衡，2026 的趋势是尽量**把人上移到策略层**（human-on-the-loop）而非逐案介入（HITL）——人定规则，AI 批量执行，用确定性策略替代逐案人工。
4. **隐私与合规前置**：GDPR 遗忘权、敏感数据匿名化成为 HITL 的硬约束，与第 8 章记忆的作用域治理（`user:`/`app:`/`temp:` 前缀）呼应。

---

## 八、和已有笔记的去重衔接

- **AgentOS 第 7 章已讲透（工程实现层）**：OPA 策略审批、Rego 默认拒绝、ApprovalRequest/Grant、幂等键、错误分类、补偿任务。
- **本章增量（概念框架层）**：HITL 的 6 个维度、human-on-the-loop 变体、3 个代价、escalation 语义、8 场景、ADK escalation 代码。

---

## 九、面试怎么答

**Q0（Rule of thumb）：什么时候用 HITL？**

> 部署在**错误有重大安全/伦理/财务后果**的领域（医疗、金融、自主系统）时用；任务涉及 LLM 不可靠处理的**模糊和细微之处**（内容审核、复杂客服升级）时用；需要**持续用高质量人工标注数据改进模型**或精炼生成式输出时用。

**Q1：HITL 的本质？**

> 把人类判断和 AI 效率编织在一起，核心是协同（AI 增强人，非替代人）。6 个维度：监督、干预纠正、反馈学习（RLHF）、决策增强、人机协作、升级策略。

**Q2：HITL 和 human-on-the-loop 的区别？**

> HITL 是"逐案人工介入"（每次关键决策都有人）；human-on-the-loop 是"人定策略、AI 批量执行"（人在策略层，不在每个案子里）。后者解决 HITL 的扩展性问题。

**Q3：HITL 的代价？**

> 三个：① 不可扩展（精度 vs 规模的根本权衡，需混合方案）；② 依赖专家（只有熟练开发者能正确纠错）；③ 隐私（敏感信息要匿名化）。

**Q4：HITL 和 OPA 策略审批（AgentOS 第 7 章）的关系？**

> OPA 策略审批是 HITL 的工程实现：策略判断（机器规则，OPA 判"是否需审批"）和人工审批（人的决定，谁批/批什么）分离，人工审批通过 ApprovalGrant 短期授权落地。HITL 是概念框架，OPA 是实现手段。

**Q5：怎么在代码里落地 escalation？**

> 四个组件：① escalation 工具（`escalate_to_human` 转人工队列）；② 状态机/条件判定（何时触发升级，如置信度低于阈值）；③ 人工队列（审批/工单系统）；④ 短期授权（ApprovalGrant 令牌，AgentOS 第 7 章）。串起来：agent 触发 escalation → 进人工队列 → 人审批后发 Grant → agent 凭 Grant 继续。

---

## 本章小结

1. HITL = 把人类判断和 AI 效率编织在一起，核心是协同（增强，非替代）。
2. 6 个维度：监督/干预纠正/反馈学习/决策增强/人机协作/升级策略。
3. human-on-the-loop 变体：人定策略、AI 批量执行，解决扩展性问题。
4. 3 个代价：不可扩展、依赖专家、隐私。
5. 落地：escalation 工具 + 个性化 callback；工程实现见 AgentOS 第 7 章 OPA 策略审批。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
