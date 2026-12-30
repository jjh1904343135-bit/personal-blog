---
title: 第 4 章：Reflection（反思/自省）
description: 前三章解决怎么执行，这一章让 Agent 检查并改进自己的输出。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - reflection
  - reflexion
  - 面试
readingTime: 约 12 分钟
---

# 第 4 章：Reflection（反思/自省）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 4 章，书 p60–71
> 去重说明：本章与 [4.1 Agent 与 ReAct：把大模型变成「能行动的主体」](/agent/react) 中"范式比较"表的 **Reflexion** 一行重叠。4.1 只一句话带过（"失败后反思，存教训再试"），本书第 4 章给出完整的 Generator-Critic 模式、两套可运行代码、trade-off 与决策规则，是明显增量，故**引用 4.1 + 补增量**，不重复 4.1 已讲透的 ReAct 地基。

---

## 一、这是什么（上下文）

前三章解决的是"**怎么执行**"：Chaining 管顺序、Routing 管选路、Parallelization 管并发。但它们有个共同盲区：

> **agent 的第一次输出，往往不是最优、不准确、或不完整。**

没有反思的 agent，是"**一次性作答**"——不管产出质量如何，第一版就是最终版。Reflection 要解决的就是这件事：**让 agent 检查自己的产出，并据此改进。**

**一句话定义**：Reflection 是让 agent **评估自己的工作/输出/内部状态，并用评估结果来改进**的机制——一种自我纠错、自我改进。

它和前面三个模式的关键区别（本章核心）：

| 模式 | 结构 | 关键 |
|---|---|---|
| Chaining | 顺序链，输出直接传下一步 | 无回头 |
| Routing | 选一条路 | 无回头 |
| Parallelization | 并发+汇总 | 无回头 |
| **Reflection** | **反馈循环（feedback loop）** | **产出后会回头检查再改** |

---

## 二、原理本质（为什么有效）

典型四步循环：

```
1. Execution（执行）       ：生成初始输出
2. Evaluation/Critique（评估）：分析上一结果（事实准确性/连贯性/风格/完整性/是否符合指令）
3. Reflection/Refinement（改进）：基于批评，决定怎么改（生成新版本/调参数/改计划）
4. Iteration（迭代，可选但常见）：重复，直到满意或命中停止条件
```

**本质**：给 agent 加一层**元认知（meta-cognition）**——它不只是"做"，还会"回头看做得对不对"。

**最关键的实现洞察——Producer/Critic 分离**（也叫 Generator-Critic、Producer-Reviewer）：

> 虽然单个 agent 也能自我反思，但**用两个专职 agent（或两次带不同 system prompt 的调用）更稳健、更少偏见**。

- **Producer（生产者）**：只负责产出——写代码、写博客、列计划，心无旁骛；
- **Critic（批评者）**：只负责挑错——用不同的角色设定（"你是资深工程师""你是严谨的事实核查员"），按明确标准审视产出，找瑕疵、给结构化反馈。

**为什么分离更有效**：防止"**自己审自己**"的认知偏差。批评者以全新视角、专职找错，反馈再传回生产者去改进。

**两个协同点（面试加分）**：
- **和目标设定/监控（第 11 章）协同**：目标是自我评估的终极基准，监控追踪进度，Reflection 是"纠偏引擎"；
- **和记忆（第 8 章）协同**：有对话记忆时，反思变成**累积过程**——每轮在上轮基础上改进、避免重复犯错；没有记忆，每次反思都是孤立的。

---

## 三、6 个应用场景

| # | 场景 | 反思动作 | 收益 |
|---|---|---|---|
| 1 | 创意写作/内容生成 | 草稿 → 挑流畅度/语气/清晰度 → 重写 → 重复 | 更精炼、更有效 |
| 2 | 代码生成与调试 | 写码 → 跑测试/静态分析 → 找错/低效 → 改 | 更健壮、可用的代码 |
| 3 | 复杂问题求解 | 提一步 → 评估是否更接近解/是否引入矛盾 → 回溯或换步 | 更好驾驭复杂问题空间 |
| 4 | 摘要与信息综合 | 初稿摘要 → 对照原文要点 → 补漏/改准确性 | 更准确全面的摘要 |
| 5 | 规划与策略 | 生成计划 → 模拟执行/评估可行性 → 修订 | 更现实有效的计划 |
| 6 | 对话 agent | 回顾对话历史 + 上一条回复 → 保连贯、纠正误解 | 更自然有效的对话 |

---

## 四、具体怎么做（代码，两套框架）

### 4.1 LangChain 版 —— for 循环 + 双角色 prompt

用 `for` 循环实现反射循环，关键是一个"**资深工程师**"system prompt 做 critic，用 `CODE_IS_PERFECT` 当停止条件。以下为**可运行代码**（按原书 p66–68 复原，略去环境配置）：

```python
from langchain_core.messages import SystemMessage, HumanMessage

# task_prompt: 要求写一个计算阶乘的 Python 函数（含 docstring、0! = 1、负数抛 ValueError）
max_iterations = 3
message_history = [HumanMessage(content=task_prompt)]   # 任务 + 历史

for i in range(max_iterations):
    # 1. 生成/精修：第一轮生成，之后基于批评精修
    if i == 0:
        response = llm.invoke(message_history)
    else:
        message_history.append(HumanMessage(content="Please refine the code using the critiques provided."))
        response = llm.invoke(message_history)
    current_code = response.content
    message_history.append(response)                     # 把代码加进历史

    # 2. 反思：换一个"资深工程师"角色来审
    reflector_prompt = [
        SystemMessage(content="""You are a senior software engineer and an expert in Python.
            Your role is to perform a meticulous code review.
            Critically evaluate the provided Python code based on the original task requirements.
            Look for bugs, style issues, missing edge cases, and areas for improvement.
            If the code is perfect and meets all requirements, respond with the single phrase
            'CODE_IS_PERFECT'. Otherwise, provide a bulleted list of your critiques."""),
        HumanMessage(content=f"Original Task:\n{task_prompt}\n\nCode to Review:\n{current_code}"),
    ]
    critique = llm.invoke(reflector_prompt).content

    # 3. 停止条件
    if "CODE_IS_PERFECT" in critique:
        break
    message_history.append(HumanMessage(content=f"Critique of the previous code:\n{critique}"))
```

**关键点**：
- **同一套对话历史贯穿始终**（任务 → 代码 → 批评 → 精修 → 代码 → 批评……），这是"反思有记忆"的落地；
- critic 用**不同的 system prompt**（资深工程师），和生产者（写代码）角色区分开；
- 停止条件 = `CODE_IS_PERFECT` **或** 达到 `max_iterations`（防死循环）。

### 4.2 Google ADK 版 —— 两个 LlmAgent + SequentialAgent

用两个 `LlmAgent` + `SequentialAgent`，通过 `output_key` 写共享 state 交接：

```python
from google.adk.agents import SequentialAgent, LlmAgent

# 1. 生产者：写初稿，结果存 state['draft_text']
generator = LlmAgent(
    name="DraftWriter",
    instruction="Write a short, informative paragraph about the user's subject.",
    output_key="draft_text")

# 2. 批评者：读 state['draft_text']，做事实核查，输出结构化 dict
reviewer = LlmAgent(
    name="FactChecker",
    instruction="""
    You are a meticulous fact-checker.
    1. Read the text provided in the state key 'draft_text'.
    2. Carefully verify the factual accuracy of all claims.
    3. Your final output must be a dictionary containing two keys:
       - "status": a string, either "ACCURATE" or "INACCURATE".
       - "reasoning": a string explaining your status, citing specific issues if any.
    """,
    output_key="review_output")

# 3. SequentialAgent 保证先写后审
review_pipeline = SequentialAgent(
    name="WriteAndReview_Pipeline",
    sub_agents=[generator, reviewer])
```

**关键对比（面试亮点）**：LangChain 版是**一个循环里两段 prompt**（显式 for + 停止条件），ADK 版是**两个 agent 串行**（generator → reviewer），本质都是 Generator-Critic，只是"循环 vs 线性"的实现差异。注意 ADK 这个例子其实只做**一轮**写→审（不是完整循环），原书提示完整循环可用 ADK 的 `LoopAgent` 实现。

---

## 五、代价（面试常考，作者明确列出的 trade-off）

1. **成本高**：每轮精修都是一次新 LLM 调用；
2. **延迟高**：迭代串行叠加，不适合时间敏感场景；
3. **内存密集**：历史随迭代膨胀（初始输出 + 批评 + 精修……），token 消耗增大。

> **决策规则（Rule of thumb，作者原话）**：当**最终输出的质量、准确性、细节比速度和成本更重要**时用 Reflection；当任务**需要高客观性或专业评估**（通才生产者容易漏）时，用**独立 critic agent**。

---

## 六、形式化（把 Reflection 写成一个循环）

Reflection 的骨架可以抽象成一个函数复合：

$$\text{output}_{k+1} = \text{generate}\big(\text{critique}(\text{evaluate}(\text{output}_k))\big)$$

- $\text{evaluate}(\cdot)$：critic 对第 $k$ 版产出打分/挑错；
- $\text{critique}(\cdot)$：把评估结果转成可执行的改进指令；
- $\text{generate}(\cdot)$：producer 据此生成第 $k+1$ 版。

**RL 视角（面试加分）**：generator 对应 **policy**，critic 对应 **reward model / verifier**——Reflection 的每次"生成→评估"就是一次 policy 采样 + 反馈，迭代精修等价于"用外部奖励做 test-time 的在线改进"（不更新权重）。这也是它能与后文"推理时计算（test-time compute）"打通的原因。

---

## 七、前沿对照（2026，作者补充）

> 本节为**作者补充**（原书第 4 章正文无专门前沿小节，但其 References 列了 *Training Language Models to Self-Correct via Reinforcement Learning*, arXiv:2409.12917），用于对齐 2026 现状。

Reflection 这条线的技术演进，从"用 prompt 让模型自我纠错"到"训练模型学会自我纠错"，再到"推理时用外部验证器纠错"：

| 方法 | 年份 | 核心机制 | 与本书 Reflection 的关系 |
|---|---|---|---|
| **Reflexion**（Shinn 等） | 2023 | actor + evaluator + **episodic memory** 存语言化反思，失败后检索复用 | "带记忆的 Reflection" |
| **SELF-REFINE** | 2023 | 同一模型 **generate → feedback → refine** 迭代，无需训练 | 本书 Reflection 的直接学术对应 |
| **Self-Rewarding** | 2024 | 模型自己当 judge 给自己打分，用 LLM-as-a-Judge 代替人工反馈 | critic 角色内化、可扩展 |
| **CRITIC** | 2023 | 让 LLM 用外部工具**验证并修正**自己的输出（如调计算器） | "critic 带工具"的落地 |
| **Self-Correct via RL**（2409.12917） | 2024 | 用 RL 训练模型**学会**自我纠错，而非每次靠 prompt | 把 Reflection 从"推理时技巧"变成"训练目标" |
| **o1 / o3 / DeepSeek-R1** | 2024–25 | test-time compute + 过程奖励/verifier + RLVR，推理时展开长链自我检查 | Reflection 思想在模型层的工业级落地 |

**2026 的一个关键趋势**：Reflection 正在从"**应用层设计模式**"下沉到"**模型层能力**"——o1/R1 这类推理模型在推理时内部做长链自我检查，很多原来要靠 producer/critic 显式搭的反思，模型自己就做了。因此工程上出现了两派：

1. **模型内反思**（推理模型的 hidden reasoning / verifier）：代码简单，但不可见、难审计、难控制；
2. **应用层显式 Reflection**（本书 producer/critic 模式）：可审计、可指定标准、可插工具，但多花 LLM 调用。

2026 的实践倾向：**对"正确性关键、可审计"的场景（代码、合规、金融），仍用显式 Reflection；对"生成类、容错高"的场景，直接依赖推理模型的内生自纠**。二者不互斥，可以"显式 critic + 强推理模型 generator"叠加。

---

## 八、和已有笔记的去重衔接

- **4.1 已讲**：ReAct 循环（思考→行动→观察）、Agent 本质、范式比较表（含 Reflexion 一句话"失败后反思，存教训再试"）。
- **本章增量**：Reflection 的完整四步循环、Producer/Critic 分离的本质与原因、两套可运行代码（LangChain for 循环 + ADK 双 agent）、trade-off、决策规则、形式化、前沿对照。

> 概念辨析（面试易混）见上文"七、前沿对照"表格及"九、面试 Q4"：本书 Reflection 是设计模式，Reflexion 是特定算法（verbal reinforcement + episodic memory），共享内核但不等价。

---

## 九、面试怎么答

**Q1：Reflection 和前三个模式（Chaining/Routing/Parallelization）的本质区别？**

> 前三者都是"单向"的（顺序/选路/并发），产出不会回头检查；Reflection 引入**反馈循环**——产出后评估、识别问题、生成更好版本，是自我纠错机制。

**Q2：为什么用 Producer/Critic 分离，而不是让一个 agent 自我反思？**

> 分离能防止"自己审自己"的认知偏差——批评者用全新视角专职挑错，更客观。单 agent 自我反思在任务简单时够用，需要高客观性/专业评估时用独立 critic。

**Q3：Reflection 的代价？**

> 成本高（每轮新调用）、延迟高（串行迭代）、内存密集（历史膨胀）。所以规则是：**质量>速度成本时**才用，时间敏感场景不合适。

**Q4：Reflection 和 Reflexion 论文的关系？**

> 本书 Reflection 是设计模式（Producer/Critic 迭代精修）；Reflexion 是特定算法，核心是 verbal reinforcement + episodic memory——把成功/失败的语言化反思存进记忆供复用。二者共享"自我评估→改进"内核但不等价，Reflexion 可看作"带记忆的 Reflection"。对应本书与记忆（第 8 章）协同的那支。

**Q5：Reflection 和 o1/R1 这类推理模型的关系？**

> Reflection 正在从应用层模式下沉到模型层能力：o1/R1 靠 test-time compute + verifier/过程奖励，在推理时内部做长链自我检查。工程上分两派——模型内反思（简单但不可审计）vs 应用层显式 Reflection（可审计、可插工具、多花调用）。2026 实践倾向：正确性关键场景仍用显式 Reflection，容错高的生成场景依赖推理模型内生自纠。

---

## 本章小结

1. Reflection = 反馈循环：执行 → 评估 → 改进 → 迭代，给 agent 加元认知。
2. 核心实现：Producer/Critic 分离，防止"自己审自己"的认知偏差。
3. 两套代码：LangChain for 循环（双角色 prompt + CODE_IS_PERFECT 停止）vs ADK 双 agent + SequentialAgent。
4. 代价：成本高、延迟高、内存密集 → 只在"质量 > 速度成本"时用。
5. 协同：与记忆（第 8 章）累积改进、与目标监控（第 11 章）纠偏。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
