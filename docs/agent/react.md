---
title: 4.1 Agent 与 ReAct：把大模型变成「能行动的主体」
description: Agent 的地基——什么是 Agent、核心循环 ReAct、范式比较、代码实现、以及前沿（含 DeepAgents）。
date: 2026-12-01
category: Agent
tags:
  - agent
  - ReAct
  - 智能体
readingTime: 约 10 分钟
---

# 4.1 Agent 与 ReAct：把大模型变成「能行动的主体」

> 所属：阶段4 · Agent 专项
> 本篇定位：Agent 的地基——什么是 Agent、核心循环 ReAct、范式比较、代码实现、以及前沿（含 DeepAgents）。
> 写法约定：上下文 → 本质 → 代码 → 范式比较 → 前沿。

---

## 一、上下文：大模型有「嘴」，但没有「手脚和眼睛」

回顾前三个阶段，大模型是这样一件事：

> **输入一段文字 → 输出一段文字。**

它很聪明（有知识、会推理），但有三个**致命局限**：

1. **不知道实时信息**：参数训练时冻结，2024 年之后的事它不知道（除非你告诉它）；
2. **不能做精确计算**：它算数学靠「背」和「猜」，不是真的算；
3. **不能和外部世界交互**：不能查数据库、调 API、执行代码。

所以，一个**裸的大模型**，就像一个「**被关在房间里的天才**」——满脑子知识，但看不到外面、也碰不到外面，只能靠你塞给它的文字来猜。

**Agent（智能体）要解决的核心**：**给这个天才装上「眼睛」（观察外部）和「手脚」（执行动作），让它能自己动手解决问题。**

---

## 二、Agent 的核心：ReAct 循环（地基中的地基）

### 2.1 一句话定义

> **Agent = 大模型 + 一个「思考 → 行动 → 观察」的循环。** 大模型不只是「答一次」，而是反复地：想一步 → 做一件事 → 看结果 → 再想下一步……直到问题解决。

这个循环的名字叫 **ReAct**（Reasoning + Acting，推理 + 行动）。

### 2.2 ReAct 循环长什么样

```
思考(Thought) → 行动(Action) → 观察(Observation) → 思考 → 行动 → 观察 → ... → 最终答案
```

**逐个拆这三个词：**

- **Thought（思考）**：大模型在心里盘算「现在我该干嘛」（纯文字推理）；
- **Action（行动）**：大模型**调用一个工具**（查资料、搜网页、执行代码、查数据库……），伸出「手脚」；
- **Observation（观察）**：工具执行完，把**结果返回**给大模型（它睁开「眼睛」看到结果）。

然后它基于新观察，**再思考、再行动、再观察**……直到认为「已有足够信息回答」，才输出最终答案。

### 2.3 为什么需要这个循环？（本质）

为什么不能让大模型「一步到位」直接答？因为**很多问题，大模型一次性答不出来，需要「边做边看」**：

**例子 1：需要实时信息**
> 问：「今天北京天气怎么样？」
> 裸大模型：瞎编（参数里没有今天天气）。
> Agent：思考「我要查天气」→ 行动「调天气 API」→ 观察「晴，25℃」→ 答「今天北京晴，25℃」。

**例子 2：需要精确计算**
> 问：「7321 × 4389 = ?」
> 裸大模型：可能算错。
> Agent：思考「得用计算器」→ 行动「调计算器」→ 观察「32131869」→ 答正确结果。

**本质**：

> **大模型的强项是「语言理解和推理」，弱项是「实时性、精确性、外部交互」。ReAct 循环的本质，是让大模型「扬长避短」——它只负责「想」和「决策」，把「需要实时/精确/外部」的事交给工具，自己看结果再继续。**

一句话：**ReAct 把大模型从「只能一次作答」，升级成「能边做边看、多轮交互地解决问题」。**

---

## 三、具体怎么做（代码版）

### 3.1 核心：一个特殊 prompt，教会模型「用这个格式说话」

ReAct 不改模型架构，而是**用 prompt 让模型按固定格式输出**：

```
Thought: （我的思考）
Action: （工具名[参数]）
Observation: （工具返回的结果）
...
Final Answer: （最终答案）
```

### 3.2 一个完整的 few-shot 示例

给模型看几个示例（few-shot），让它学会格式。经典示例：

```
Question: 科罗拉多奥罗维尔山脊的长度是多少？

Thought: 我需要搜索奥罗维尔山脊的信息。
Action: Search[奥罗维尔山脊]
Observation: 奥罗维尔山脊是一条在科罗拉多州的山脊。

Thought: 结果没直接给长度，需要更具体的信息。
Action: Lookup[长度]
Observation: 这条山脊的长度是 11.1 公里。

Thought: 找到长度了。
Final Answer: 奥罗维尔山脊的长度是 11.1 公里。
```

### 3.3 完整实现（Python 代码，含注释）

```python
import re

class ReActAgent:
    def __init__(self, llm, tools):
        """
        llm:  大模型，调用 llm(messages) 返回一段文字
        tools: 字典 {工具名: 工具函数}，如 {"Search": search_fn, "Calc": calc_fn}
        """
        self.llm = llm
        self.tools = tools

    def run(self, question, max_steps=10):
        # 1. 构造系统提示词，教会模型 ReAct 格式
        prompt = (
            "请按以下格式回答，循环直到能给出最终答案：\n"
            "Thought: 你的思考\n"
            "Action: 工具名[参数]\n"
            "Observation: 工具返回的结果\n"
            "...\n"
            "Final Answer: 最终答案\n\n"
            f"Question: {question}"
        )
        context = prompt
        history = []  # 保存整个「思考-行动-观察」轨迹

        for step in range(max_steps):
            # 2. 让模型生成下一步
            response = self.llm(context)

            # 3. 解析模型输出：是「行动」还是「最终答案」
            action = self._parse_action(response)
            if action is None:
                # 模型给出了 Final Answer，直接返回
                return self._parse_final_answer(response)

            tool_name, arg = action
            # 4. 执行工具，得到观察结果
            observation = self.tools[tool_name](arg)

            # 5. 把「模型输出 + 观察」接回上下文，进入下一轮
            history.append(f"{response}\nObservation: {observation}")
            context = prompt + "\n" + "\n".join(history)

        return "达到最大步数，未解决"

    def _parse_action(self, text):
        """从模型输出里解析 Action: 工具名[参数]，没有则返回 None"""
        m = re.search(r"Action:\s*(\w+)\[(.*)\]", text)
        return (m.group(1), m.group(2)) if m else None

    def _parse_final_answer(self, text):
        m = re.search(r"Final Answer:\s*(.+)", text, re.DOTALL)
        return m.group(1).strip() if m else text
```

**关键点（读代码时对照 3.1 的格式）：**

1. `prompt` 里教了格式（Thought/Action/Observation/Final Answer）；
2. 每轮让模型生成 → **用正则解析 `Action[参数]`** → 真正执行工具 → 把 `Observation` 填回去；
3. 循环直到模型吐出 `Final Answer` 或超过 `max_steps`。

**这就是 ReAct 的全部实现骨架。** 真实框架（LangChain、AutoGen、DeepAgents）都是在这个骨架上加：更好的解析、并发、记忆、错误处理等。

### 3.4 关键设计点（面试会问）

**① 为什么要有 Thought？**
让模型把「它打算做什么」写出来。一方面帮它自己理清思路（提高正确率），另一方面方便 debug（看它到底怎么想的）。

**② Action 和工具怎么对接？**
模型输出的 `Search[奥罗维尔山脊]` 被程序**解析**成「调 Search 工具，参数'奥罗维尔山脊'」，执行后把结果填进 Observation。

**③ 循环什么时候停？**
模型输出 `Final Answer` 就停；或超过最大步数强制停，防无限循环。

---

## 四、形式化（把 ReAct 写成公式）

把 ReAct 循环抽象成数学语言：

$$a_t = \pi(o_t), \qquad o_{t+1} = \text{Env}(a_t)$$

- $o_t$：第 $t$ 步的**观察**（历史对话 + 工具返回结果）；
- $a_t$：第 $t$ 步的**行动**（调哪个工具、传什么参）；
- $\pi$：**策略**，就是「大模型」——给定观察，输出行动；
- $\text{Env}(a_t)$：**环境**，执行行动后返回新观察。

> 这些是强化学习的符号（$\pi$、$a$、$o$），揭示了 Agent 的本质：**Agent = 把 LLM 当作策略函数 $\pi$ 的强化学习系统**——LLM 负责决策，工具/环境负责执行和反馈。

---

## 五、范式比较（广度：ReAct 不是唯一答案）

Agent 的「循环」有好几种范式，ReAct 只是最基础的一个：

| 范式 | 核心 | 适用场景 | 优点 | 缺点 |
|---|---|---|---|---|
| **ReAct** | 思考→行动→观察，逐步来 | 需要边查边推的任务 | 灵活、通用 | 可能步数多、慢 |
| **Function Calling** | 标准化「调工具」接口（OpenAI 官方） | 工具明确的场景 | 稳定、易对接 | 本质还是单步决策 |
| **Plan-and-Execute** | 先列完整计划，再逐步执行 | 复杂、多步骤任务 | 全局规划好 | 计划错了难修正 |
| **Reflexion** | 失败后反思，存教训再试 | 需要自我改进的任务 | 能从错误学习 | 需要多轮、慢 |
| **Multi-Agent** | 多个 Agent 分工协作 | 需要不同角色（写码+审码） | 专业化、并行 | 复杂、通信开销 |

**面试一句话**：「ReAct 是地基，Function Calling 是它的工程标准化版，Plan-and-Execute 强调先规划，Reflexion 强调自我改进，Multi-Agent 强调分工。现在框架往往混合使用。」

---

## 六、前沿：DeepAgents（OpenAI 的 Agent 框架）

> ⚠️ 说明：以下基于公开信息整理，具体 API 细节请以官方仓库 `openai/deepagents` 文档为准。

### 6.1 它是什么

DeepAgents 是 OpenAI 开源的一个**轻量级 Agent 框架**。定位介于「手写 ReAct 循环」和「重量级框架 LangChain」之间——**不引入庞大抽象，但把几个「造 Agent 时最常用的能力」内置成开箱即用的组件。**

### 6.2 核心组件（这是它的精髓）

DeepAgents 把 Agent 的几个「一等公民」抽象直接内置：

1. **Planning（规划）**：内置一个规划工具，让 Agent 在开始任务前先生成计划，按计划推进（对应 Plan-and-Execute 范式）；
2. **Subagents（子代理）**：可以把任务**委派**给子 Agent（类似 AutoGen 的 group chat），实现「一个总控 + 多个子执行」；
3. **Filesystem（文件系统）**：给 Agent 一个「工作目录」，用来**存中间状态、长上下文**——这是它很独特的地方，把「Agent 的长期记忆」落到文件系统上，而不是全塞进 prompt；
4. **Tools（工具）**：和 OpenAI Responses API / function calling 对接，可直接挂接内置工具（搜索、文件、代码执行等）。

### 6.3 为什么 Filesystem 是个重要设计（面试加分点）

传统 Agent 把「中间结果、记忆」都存在**对话上下文（context）**里，但 context 越长越贵、越乱（token 爆炸）。

DeepAgents 给 Agent 一个**真实的文件系统**，让它把长内容写到文件里，需要时再读回来。**本质：用文件系统代替「无限膨胀的对话上下文」来存中间状态**——这解决了长任务里「上下文窗口不够用」的问题。

### 6.4 和 LangChain / AutoGen 的区别

| 框架 | 定位 | 特点 |
|---|---|---|
| **LangChain** | 全家桶 | 组件极多、抽象重、学习成本高 |
| **AutoGen** | 多智能体对话 | 强调 Agent 间对话协作 |
| **DeepAgents** | 轻量、原生 | 直接基于 OpenAI SDK，内置规划/子代理/文件系统，抽象轻 |

> 一句话：**DeepAgents 代表一个趋势——Agent 框架从「堆组件」走向「轻量 + 内置关键能力（规划/子代理/文件系统）」。**

---

## 七、面试怎么答

**Q：Agent 和大模型的区别？**

> 「大模型只能'输入文字→输出文字'，看不到实时信息、做不了精确计算、无法和外部交互。Agent 在大模型外面套一个'思考→行动→观察'的循环（ReAct），让模型能调用工具、看结果、再决策，从而自己动手解决需要外部交互的问题。」

**Q：ReAct 的核心思想？**

> 「ReAct = Reasoning + Acting。让模型按'Thought → Action → Observation'循环，模型只负责思考和决策，执行交给工具，看结果再继续。本质是扬长避短——模型管'想'，工具管'做'。」

**Q：Agent 有哪些范式？**

> 「ReAct（边想边做）、Function Calling（工程标准化）、Plan-and-Execute（先规划后执行）、Reflexion（自我反思）、Multi-Agent（分工协作）。DeepAgents 把规划、子代理、文件系统做成了内置组件。」

---

## 小结：这一篇你该带走什么

1. **Agent = LLM + ReAct 循环**，解决「裸大模型不能和外部交互」的问题。
2. **ReAct 循环**：思考 → 行动 → 观察，本质是「扬长避短」——模型管想，工具管做。
3. **代码**：核心是「prompt 教格式 + 正则解析 Action + 执行工具 + 填回 Observation + 循环」。
4. **范式比较**：ReAct / Function Calling / Plan-and-Execute / Reflexion / Multi-Agent。
5. **前沿**：DeepAgents = 轻量框架，内置 Planning / Subagents / Filesystem（文件系统存中间状态）。

---

**下一篇（4.2）**：讲 **工具调用 / Function Calling**——ReAct 的工程标准化版，模型怎么学会「什么时候调工具、调哪个、传什么参数」。


---

## 🔗 相关笔记

- [4.2 工具调用 + Agent 前沿（MCP / Computer Use / Browser Use / A2A / CLI Agent）](/agent/tools-frontier)
- [4.5 多智能体 + 规划：Agent 专项收尾](/agent/multi-agent-planning)
