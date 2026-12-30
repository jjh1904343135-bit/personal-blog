---
title: 第 11 章：Goal Setting and Monitoring（目标设定与监控）
description: agent 光会处理信息、用工具还不够——它需要明确的方向感，以及判断自己是否真的在做对的方法。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - goal-setting
  - monitoring
  - SMART
  - 面试
readingTime: 约 8 分钟
---

# 第 11 章：Goal Setting and Monitoring（目标设定与监控）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 11 章，书 p181–193
> 类型：全新（新建）。与已有笔记有少量交叉（第 4 章 Producer/Critic、第 6 章 initial/goal state、第 9 章 RLVR），已做去重引用 + 增量，不重复。

---

## 一、这是什么（上下文）

agent 光会处理信息、用工具还不够——它需要**明确的方向感**，以及**判断自己是否真的在做对**的方法。

**一句话定义**：给 agent **具体的、可度量的目标**，并**持续跟踪进度、判断目标是否达成**。

作者用"规划旅行"做比喻：你不会凭空出现在目的地——你先定"去哪"（目标态）、"从哪出发"（初始态）、考虑选项（交通/路线/预算），再排出步骤序列（订票→打包→去机场→登机→到达→找住宿）。这个"考虑依赖和约束、逐步推进"的过程，就是 agent 的规划。

> 注意：这一章和第 6 章 Planning 有交集，但侧重点不同——第 6 章讲"**怎么拆计划**"，本章讲"**怎么定目标 + 怎么判断达成了没**"（目标设定 + 监控反馈闭环）。

---

## 二、本质：目标 + 监控 = 反馈循环

这个模式的核心是把**目标设定**和**监控**结合起来，构成一个**反馈循环**：

```
明确目标 → 监控进度/环境状态 → 对照目标评估 → 偏离则纠偏/改计划/升级
```

**关键（和 SMART 挂钩，面试考点）**：目标要 **SMART**——Specific（具体）、Measurable（可度量）、Achievable（可实现）、Relevant（相关）、Time-bound（有时限）。**明确定义度量指标和成功标准，是有效监控的前提。**

**监控看什么**（三样）：agent 的动作、环境状态、工具输出。反馈循环让 agent 能评估表现、纠正路线、偏离时改计划。

---

## 三、6 个应用场景

| # | 场景 | 目标 | 监控什么 |
|---|---|---|---|
| 1 | 客服自动化 | 解决客户账单问题 | 对话、数据库条目、工具操作，确认账单已改 + 客户正反馈，否则升级 |
| 2 | 个性化学习 | 提升学生代数理解 | 练习进度、调整教材、追踪准确率/完成时间 |
| 3 | 项目管理助手 | 里程碑 X 在 Y 日前完成 | 任务状态、团队沟通、资源可用性，延迟则纠偏 |
| 4 | 自动交易 bot | 在风险容忍内最大化收益 | 行情、组合价值、风险指标，越阈值调策略 |
| 5 | 机器人/自动驾驶 | 安全地把乘客从 A 送到 B | 环境（车/行人/信号）、自身状态（速度/油量）、路线进度 |
| 6 | 内容审核 | 识别并移除有害内容 | 输入内容、分类模型、误报/漏报指标 |

---

## 四、具体怎么做（代码，LangChain 版）

核心是"**生成 → 自我评估 → 改进**"的迭代循环，用一个 LLM 当"**目标达成判定器**"，只回 True/False 来决定停不停。以下是**示意版**（原书 p183–186，略去部分工具函数）：

```python
def run_code_agent(use_case: str, goals_input: str, max_iterations: int = 5) -> str:
    goals = [g.strip() for g in goals_input.split(",")]   # 目标列表
    previous_code, feedback = "", ""

    for i in range(max_iterations):
        # 1. 生成/精修：第一轮生成，之后把 feedback 带进 prompt
        prompt = generate_prompt(use_case, goals, previous_code, feedback)
        code = clean_code_block(llm.invoke(prompt).content)

        # 2. 评估：让 LLM 当 code reviewer，对照 goals 批评
        feedback = get_code_feedback(code, goals)
        feedback_text = feedback.content.strip()

        # 3. 判定：让 LLM 判断 goals 是否已满足，只回 True/False
        if goals_met(feedback_text, goals):   # 解析 LLM 的 True/False
            break
        previous_code = code

    return save_code_to_file(add_comment_header(code, use_case), use_case)
```

**关键机制——`goals_met` 的二值判定**：

```python
def goals_met(feedback_text: str, goals: list[str]) -> bool:
    review_prompt = f"""
    Here are the goals: {goals}
    Here is the feedback on the code: \"\"\"{feedback_text}\"\"\"
    Based on the feedback above, have the goals been met?
    Respond with only one word: True or False.
    """
    response = llm.invoke(review_prompt).content.strip().lower()
    return response == "true"
```

**这个技巧很巧妙**：让 LLM **只输出 "True"/"False"**，把模糊的"目标是否达成"变成一个二值判定，方便循环控制（真就停，假就继续改）。

> **健壮性注记**：实际要加**正则兜底**（处理 True/False 之外的输出）+ `temperature=0`，避免解析失败导致循环失控。另外 `run_code_agent` 里 `feedback` 自第 2 轮起是 `AIMessage` 对象而非字符串，原书用 `feedback if isinstance(feedback, str) else feedback.content` 处理——照抄时需注意这个类型细节。

---

## 五、Caveats（本章最诚实、最有价值的反思）

作者明确指出这个简单例子**不是生产可用代码**，有 5 个坑（面试加分）：

1. **LLM 可能没真正理解目标**，误判自己"成功了"；
2. **即使理解了，也可能幻觉**（对代码质量瞎判断）；
3. **同一个 LLM 既写代码又当裁判**，更难发现自己在走错方向（**self-evaluation bias，自我评估偏差**——回到第 4 章 Producer/Critic 分离的道理）；
4. **LLM 不会魔法般产出无 bug 代码**——你仍需**实际运行和测试**生成的代码；
5. **监控太简单，可能永远跑下去**（潜在死循环风险）。

**更稳健的做法——多 agent 角色分离**：作者自己用 Gemini 搭了一个 crew，每个 agent 专职一个角色：

- **Peer Programmer**：写代码、头脑风暴；
- **Code Reviewer**：抓错、提改进（**独立于程序员 agent**，大幅提升评估客观性）；
- **Documenter**：写文档；
- **Test Writer**：写单元测试；
- **Prompt Refiner**：优化和 AI 的交互。

> 关键结论：**把"写代码"和"审代码"分离到不同 agent**，比"一个 LLM 又写又判"客观得多——这正是第 4 章 Producer/Critic、第 7 章 Critic-Reviewer 在 Goal Monitoring 场景的再次落地。

---

## 六、前沿延伸（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状。

1. **目标分解的自动化**：2026 的实践把"目标 → 子目标 → 可执行步骤"的拆解交给 LLM（或推理模型），SMART 目标被结构化成可被状态机跟踪的 `goal_id + metric + threshold`。
2. **可验证监控 vs LLM-as-Judge**：本章的 `goals_met` 是"LLM 自我判定"，2026 的趋势是尽量用**可验证的确定性指标**（跑单测、编译/静态检查、property-based test、确定性 assertion 集、比对数值）代替 LLM 主观判断——呼应第 9 章 RLVR 的"verifiable rewards"思想。LLM-as-Judge 只留给"主观质量"这类无法自动判定的事。
3. **监控与 HITL 的衔接**：当目标偏离、连续判定为 False 时，升级给人工（第 13 章 HITL），而非无限循环——把"监控反馈"和"人工接管"接成闭环。
4. **ADK 里的落地**：目标写在 agent 的 `instruction` 里，监控靠 `state` 管理 + 工具交互（原书 Key Takeaways 明确）。

---

## 七、面试怎么答

**Q0（Rule of thumb）：什么时候用 Goal Setting and Monitoring？**

> 当 agent 需要**自主执行多步任务、适应动态条件、可靠达成特定高层目标、且不能一直靠人盯着**时用。

**Q1：Goal Setting and Monitoring 的本质？**

> 给 agent 明确可度量的目标 + 持续监控进度，构成反馈循环——偏离就纠偏/改计划/升级。目标要 SMART（具体/可度量/可实现/相关/有时限），明确定义度量指标和成功标准是监控的前提。

**Q2：监控看什么？**

> 三样：agent 的动作、环境状态、工具输出。通过反馈循环让 agent 适应、改计划、或升级。

**Q3：一个 LLM 又写又判有什么问题？**

> 同一 LLM 既当生产者又当裁判，更难发现自己在走错方向（认知偏差）。稳健做法是角色分离——Code Reviewer 独立于 Peer Programmer，大幅提升评估客观性。

**Q4：LLM-as-Judge 和可验证监控怎么选？**

> 尽量用**可验证的确定性指标**（跑测试、查数值）代替 LLM 主观判断；只有"主观质量"这类无法自动判定的事才用 LLM-as-Judge。前者可靠、可复现，后者有幻觉/误判风险。

---

## 本章小结

1. Goal Setting and Monitoring = 明确可度量目标 + 持续监控，构成反馈循环。
2. 目标要 SMART；监控看动作/环境状态/工具输出。
3. 落地：生成 → 评估 → LLM 二值判定（True/False）→ 决定停或继续。
4. 坑：LLM 误判/幻觉/又写又判/死循环；稳健做法是角色分离（Code Reviewer 独立）。
5. 前沿：可验证监控优先于 LLM-as-Judge，偏离升级 HITL。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
