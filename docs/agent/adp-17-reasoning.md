---
title: 第 17 章：Reasoning Techniques（推理技术）
description: 复杂问题求解需要的不止一次直接回答，而是多步逻辑推理、分解、战略规划。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - reasoning
  - CoT
  - ToT
  - 推理
readingTime: 约 12 分钟
---

# 第 17 章：Reasoning Techniques（推理技术）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 17 章，书 p259–281
> 去重说明：本章与 [4.1 Agent 与 ReAct：把大模型变成「能行动的主体」](/agent/react) 重叠。4.1 已讲透 ReAct 循环（Thought→Action→Observation）、ReAct 完整实现代码、Agent 本质（LLM 当策略函数）。本章的**增量**是：Scaling Inference Law（推理缩放定律）、CoT / ToT / Self-Correction / PALM 的详细机制与 prompt、RLVR（推理模型训练策略）、CoD / GoD（辩论式多智能体推理）、MASS（多智能体系统搜索）。故**引用 4.1 + 补增量**，不重复 4.1 已讲透的 ReAct。

---

## 一、这是什么（上下文）

复杂问题求解需要的**不止一次直接回答**，而是多步逻辑推理、分解、战略规划。这一章的核心原则是：**在推理时分配更多计算资源**——给 agent/底层 LLM 更多处理时间或步骤，用迭代精炼、探索多条路径、调用外部工具，换更高的准确率。

**一句话定义**：这一章讲一套**让 agent 的内部推理显式化**的技术，让它能分解问题、考虑中间步骤、得出更稳健准确的结论。

---

## 二、Scaling Inference Law（推理缩放定律，本章最核心）

这是本章的理论基石（面试必考）：

> **模型的性能，随着推理时分配的计算资源增加而可预测地提升。**

**和训练缩放定律的区别**：训练缩放定律管"**训练时**数据量+算力如何提升模型质量"；推理缩放定律管"**推理时**怎么动态权衡"生成一个答案"的过程。

**最反直觉的结论（面试亮点）**：

> **一个较小的 LLM，如果在推理时给它更多"思考预算"，可能超过一个只做简单生成的大模型。** "思考预算"= 推理时额外的计算步骤或复杂算法——让模型探索更广的可能性、做更严格的内部检查。这挑战了"大模型一定更好"的直觉。

**三种权衡**：模型大小（小模型省内存）、响应延迟（推理时计算会增加延迟）、运营成本（大模型功耗/基建贵）。推理缩放定律帮你找到"性能提升何时超过延迟增加"的点。

**一个具体策略**：让模型**生成多个候选答案**（diverse beam search、self-consistency），再用选择机制挑最优——多花计算，但显著提升质量。

---

## 三、核心推理技术（逐个）

### 3.1 CoT（Chain-of-Thought，思维链）

模仿逐步思考过程，引导模型生成中间推理步骤。把难题拆成小问题，提升多步推理（算术/常识/符号操作）的准确率和透明度。实现：few-shot 示例示范逐步推理，或直接说"think step by step"。书里给了个信息检索 agent 的**五步 CoT prompt**：

```
1. Analyze the Query：理解核心主题和具体要求，识别实体/关键词
2. Formulate Search Queries：生成精确检索查询
3. Simulate Information Retrieval：预想检索结果、识别歧义/缺口
4. Synthesize Information：综合成连贯完整答案
5. Review and Refine：批判性评估（准确？全面？易懂？简洁？）
```

### 3.2 ToT（Tree-of-Thought，思维树）

在 CoT 基础上**分支成多条推理路径**，形成树结构——支持**回溯、自我纠正、探索替代方案**。维护一个"可能性树"，在定案前评估多条推理轨迹。

**搜索算法（伪代码，BFS 变体）**：

```python
def tot_solve(problem, max_depth=4, beam_width=5):
    tree = [{"state": problem, "path": []}]   # 根节点
    for depth in range(max_depth):
        candidates = []
        for node in tree:                      # 对每个节点生成多个"想法"
            thoughts = llm_generate_thoughts(node["state"], k=beam_width)
            for t in thoughts:
                candidates.append({"state": t, "path": node["path"] + [t]})
        # 用评估函数打分，保留 top-k 继续展开
        scores = [evaluate(c["state"]) for c in candidates]
        tree = [candidates[i] for i in argsort(scores)[-beam_width:]]
    return tree[0]["path"]                     # 取最优路径
```

**关键权衡（面试）**：ToT 的**搜索代价**（生成 + 评估每个候选想法）远高于 CoT 的单链，但换来**回溯能力**——经典演示是"24 点游戏"：给定 4 个数字用加减乘除凑出 24，ToT 通过分支不同运算顺序、回溯死路，显著优于 CoT 的单条链。

### 3.3 Self-Correction（自我纠正）

agent 内部评估自己生成的内容和中间思维，识别模糊/缺口/错误，迭代精炼。书里给了"Self-Correction Agent"的**五步 prompt**（Understand Requirements → Analyze Content → Identify Weaknesses → Propose Improvements → Generate Revised），和一个社媒文案从烂到好的例子——这正是第 4 章 Reflection 章节有专门演示的内容。

**完整 before/after 例子（GreenTech Gadgets）**：

```
原要求：写一条 ≤150 字符的社媒帖，宣布环保新品 "GreenTech Gadgets"
初稿（64 字符，烂）：
  "We have new products. They are green and techy. Buy GreenTech Gadgets now!"

自纠后的修订稿（148 字符，好）：
  "🌱 Discover GreenTech Gadgets! Our new eco-friendly line blends
   innovation with sustainability. Go green, go smart! Shop now!
   #EcoFriendly #GreenTech"
```

**自纠识别出的弱点**：不够吸引人（generic）、"环保"没被显式强调为卖点、CTA（"Buy now!"）太弱、缺兴奋感。改进：强动词 + emoji + 显式环保 + 更强 CTA + hashtag。

### 3.4 PALM（Program-Aided Language Models）

LLM + 符号推理，让 LLM **生成并执行代码**（Python）作为解题的一部分，把复杂计算/逻辑操作交给确定性编程环境。结合 LLM 的理解 + 精确计算（解决 LLM 算不准数学的老问题）。

> 注意：这里是 **Program-Aided Language Models**（程序辅助语言模型），不是 Google 的大模型 **PaLM**（Pathways Language Model）——两者无关。

**ADK 实现（代码）**：

```python
from google.adk.tools import agent_tool, google_search
from google.adk.agents import Agent
from google.adk.code_executors import BuiltInCodeExecutor

# 搜索 agent：用 google_search 工具
search_agent = Agent(model='gemini-2.0-flash', name='SearchAgent',
    instruction="You're a specialist in Google Search", tools=[google_search])

# 代码执行 agent：用 BuiltInCodeExecutor 沙箱跑 Python
coding_agent = Agent(model='gemini-2.0-flash', name='CodeAgent',
    instruction="You're a specialist in Code Execution", code_executor=[BuiltInCodeExecutor])

# root agent 把两个子 agent 当工具用
root_agent = Agent(name="RootAgent", model="gemini-2.0-flash",
    tools=[agent_tool.AgentTool(agent=search_agent),
           agent_tool.AgentTool(agent=coding_agent)])
```

**关键点**：`search_agent` 用 `google_search` 工具，`coding_agent` 用 `BuiltInCodeExecutor`（沙箱代码执行），两者是不同 agent 不同工具；root_agent 用 `AgentTool` 把两个子 agent 包装成可调用工具。

### 3.5 RLVR（Reinforcement Learning from Verifiable Rewards）

**推理模型（reasoning models）** 的训练策略：

> 标准 CoT 是"一条预定思路"；推理模型会**先花可变"思考时间"，生成可能几千 token 的动态 CoT**，支持自我纠正和回溯。

关键创新：在**有已知正确答案的问题（数学/代码）**上训练，试错学会生成有效的长推理——**无需人类监督**。最终产出"推理轨迹"，展示规划/监控/评估能力。

### 3.6 ReAct（4.1 已讲透，此处略）

本书把它定位为 CoT + 工具交互：reasoning（内部规划，类似 CoT）+ acting（执行工具）+ 观察反馈，动态适应。

### 3.7 CoD / GoD（辩论链 / 辩论图）

- **CoD（Chain of Debates）**：微软提出的框架，多个不同模型协作辩论——像 AI 委员会，各自提出想法、互相批评、交换反驳，靠**集体智能**提准确率、降偏差；
- **GoD（Graph of Debates）**：把辩论从"链"升级为"非线性网络"——论点当节点，边表示"支持/反驳"关系。结论不是序列末尾得出，而是**找出图中最稳固、支持最充分的论点簇**。

### 3.8 MASS（Multi-Agent System Search）

自动化优化多智能体系统的设计（prompt + 拓扑）。三阶段：

1. **Block-Level Prompt Optimization**：先局部优化每个 agent 的 prompt（确保个体表现好再组合）；
2. **Workflow Topology Optimization**：用影响加权方法搜最优拓扑；
3. **Workflow-Level Prompt Optimization**：整体联合优化 agent 间依赖。

**三个设计原则**：先优化个体 agent 的 prompt 再组合、用有影响力的拓扑、最后联合优化 agent 间依赖。

**"影响加权方法（influence-weighted）"怎么算**：衡量每个拓扑的**增量影响（incremental influence）** = 该拓扑相对 baseline agent 的性能增益，用这些分数引导搜索走向更有潜力的组合。

**三个原书案例**：
- **HotpotQA**：block-level 优化把 "Debator" agent 的 prompt 写成"大刊物的专家事实核查员"，专门审查他人答案、对照上下文、找不一致/无依据声明；
- **MBPP（编码任务）**：拓扑搜索发现最优结构是"1 个 predictor agent 多轮反思 + 1 个 executor agent 跑测试验证代码"——迭代自纠 + 外部验证，优于简单 MAS；
- **DROP**：workflow-level 优化把 "Predictor" prompt 精炼成"为紧急新闻播报提取关键数字的专家"（meta-knowledge + few-shot + 角色扮演）。

---

## 四、Deep Research（推理技术的集大成）

Deep Research 用**时间预算**换深度：AI 自主做「① 初始探索（多次定向搜索）→ ② 推理精炼（分析结果、找缺口矛盾）→ ③ 追问（新搜索补缺口）→ ④ 最终综合」。LangGraph 实现是一个循环图：

```python
builder = StateGraph(OverallState)
builder.add_node("generate_query", generate_query)   # 生成搜索 query
builder.add_node("web_research", web_research)        # 网络研究
builder.add_node("reflection", reflection)            # 反思找知识缺口
builder.add_node("finalize_answer", finalize_answer)  # 定稿
builder.add_edge(START, "generate_query")
builder.add_conditional_edges("generate_query", continue_to_web_research, ["web_research"])
builder.add_edge("web_research", "reflection")
builder.add_conditional_edges("reflection", evaluate_research, ["web_research", "finalize_answer"])  # 反思决定继续研究还是定稿
builder.add_edge("finalize_answer", END)
```

**关键**：`reflection` 节点用条件边判断"知识缺口是否已补全"——够则 `finalize_answer`，不够则回到 `web_research`。这是"反思驱动的多轮检索"在图上的落地（呼应第 4 章 Reflection + 第 14 章 RAG）。

---

## 五、前沿对照（2026，作者补充）

> 本节为**作者补充**，把书内 RLVR/推理模型延伸到 2026 现状。

1. **推理模型的代际演进**：从 o1 → o3 → o4-mini（引入 **deliberative alignment**——用推理时的刻意思考对齐安全，而非只靠 RLHF 训练），到 GPT-5 的 **reasoning effort**（用户/开发者可调"思考多少"），再到 Claude 的 **extended thinking**、Gemini 的 **thinking** 模式——"test-time compute"从研究概念变成所有前沿模型的**可调旋钮**。
2. **test-time scaling 成为显学**：2025–2026 的核心共识是"**推理时多算 = 更好的答案**"（呼应 Scaling Inference Law），研究从"更大的模型"转向"更聪明的推理预算分配"——这是资源感知优化（第 16 章）在推理模型上的延伸。
3. **RLVR 与 RLHF/RLAIF 的分野**：RLVR 用**可自动验证的奖励**（答案对不对可判定，如数学/代码），RLHF 用人类偏好、RLAIF 用 AI 偏好——RLVR 能规模化、无需人工标注，是推理模型训练的关键。
4. **辩论式推理的落地**：CoD/GoD 预示"多模型协作推理"方向，2026 年与多智能体框架（第 7 章）合流——多个推理模型互相批评、收敛到更稳的结论。

---

## 六、和已有笔记的去重衔接

- **4.1 已讲透**：ReAct 循环、ReAct 完整实现代码、Agent 本质（LLM 当策略函数）。
- **本章增量**：Scaling Inference Law、CoT/ToT/Self-Correction/PALM、RLVR、CoD/GoD、MASS、Deep Research 的 LangGraph 实现。

---

## 七、面试怎么答

**Q0（Rule of thumb）：什么时候用这些推理技术？**

> 当问题复杂到单次回答搞不定、需要分解、多步逻辑、和外部数据源/工具交互、或战略规划与适应时用。理想场景：需要"展示思考过程"和最终答案同等重要的任务。

**Q1：Scaling Inference Law 是什么？**

> 模型性能随推理时计算资源增加而提升。反直觉结论：小模型 + 更多"思考预算"可能超过大模型 + 简单生成。区别于训练缩放定律（管训练时）。策略如生成多个候选 + 选择机制（self-consistency）。

**Q2：CoT 和 ToT 的区别？**

> CoT 是"单条链"逐步推理；ToT 是"树"，分支多条路径、可回溯、探索替代方案。ToT 在 CoT 基础上加了"探索多条推理轨迹 + 选择最优"。

**Q3：推理模型（o1/R1）和普通 LLM 的区别？**

> 推理模型靠 RLVR 训练——在已知答案的问题（数学/代码）上试错，学会生成几千 token 的长 CoT，支持自我纠正/回溯，先"思考"再回答。普通 CoT 是单条预定思路。

**Q4：CoD/GoD 是什么？**

> CoD（辩论链）多个模型辩论协作，靠集体智能提准确率降偏差；GoD（辩论图）把辩论变成非线性图，论点当节点、支持/反驳当边，结论是图里最稳固的论点簇。

**Q5：Scaling Inference Law 和训练 Scaling Law 的深层区别？**

> 训练 Scaling Law 管"训练时数据+算力如何提升模型质量"；推理 Scaling Law 管"推理时怎么分配计算换答案质量"。核心是 **train-time compute vs test-time compute**——前者改变模型本身，后者不改权重、只改"生成时花多少算力"（多候选、长推理、更多思考步）。

**Q6：RLVR 和 RLHF/RLAIF 的区别？**

> RLVR 用**可自动验证的奖励**（数学/代码答案对错可判定），能规模化、无需人工标注；RLHF 用人类偏好奖励（需人工标注）；RLAIF 用 AI 生成的偏好（省人工但可能引入 AI 偏差）。推理模型（o1/R1）主要靠 RLVR。

---

## 本章小结

1. 核心原则：推理时多分配计算资源（Scaling Inference Law），换准确率。
2. 推理技术：CoT（单链）→ ToT（树）→ Self-Correction → PALM（+代码）→ RLVR（推理模型）→ ReAct（+工具）。
3. 协作推理：CoD（辩论链）→ GoD（辩论图）。
4. 系统优化：MASS（三阶段搜索多智能体设计）。
5. 集大成：Deep Research = 多轮检索 + 反思 + 综合，LangGraph 循环图落地。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
