---
title: 第 9 章：Learning and Adaptation（学习与适应）
description: 前八章让 agent 能执行、能反思、能记忆，但都是"预定义好的行为"。真实世界是动态、不确定的——预编程逻辑不够用，agent 遇到新情况会退化。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - learning
  - RSI
  - self-improvement
  - 面试
readingTime: 约 14 分钟
---

# 第 9 章：Learning and Adaptation（学习与适应）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 9 章，书 p151–161
> 去重说明：本章与 [4.8 Agent 自我改进（RSI）：让 harness 自己进化](/agent/agent-rsi) 重叠。4.8 已讲透 RSI（递归自我改进）的核心与 Agent 自我改进机制（改 prompt/代码/权重）。本章的**增量**是：6 种学习范式全景图、PPO/DPO 两个 RL 对齐算法、SICA 自我改进编码 agent 案例、AlphaEvolve/OpenEvolve 进化算法。故**引用 4.8 + 补增量**，不重复 4.8 已讲透的 RSI 核心。

---

## 一、这是什么（上下文）

前八章让 agent 能执行、能反思、能记忆，但都是"**预定义好的行为**"。真实世界是动态、不确定的——预编程逻辑不够用，agent 遇到新情况会退化。Learning and Adaptation 就是让 agent **超越预定义参数，通过经验自主改进**。

**一句话定义**：Learning 是 agent **基于新经验/数据改变自己的思考、行动或知识**；Adaptation 是这种学习带来的**可见的行为/知识变化**。

> 关键区分（面试考点）：**Learning 是过程，Adaptation 是结果**——"适应"是学习带来的可见变化。agent 通过改变策略、理解、或目标来适应，这对"不可预测、变化、新颖"的环境至关重要。

---

## 二、6 种学习范式（全景图，广度）

| # | 范式 | 机制 | 适用 |
|---|---|---|---|
| 1 | **强化学习（RL）** | 试错，正向奖励/负向惩罚，学最优行为 | 控制机器人、玩游戏 |
| 2 | **监督学习** | 从标注样例学输入→输出映射 | 邮件分类、趋势预测 |
| 3 | **无监督学习** | 在无标注数据里发现隐藏模式 | 探索数据、建环境心智地图 |
| 4 | **Few-Shot/Zero-Shot** | LLM 靠少量示例或清晰指令快速适应新任务 | 快速响应新命令 |
| 5 | **在线学习** | 持续用新数据更新知识 | 实时反应、数据流处理 |
| 6 | **记忆学习** | 回忆过去经验调整当前行动 | 有记忆能力的 agent |

**怎么选（比较维度）**：有标注 → 监督；要试错优化决策 → RL；只想发现隐藏结构 → 无监督；靠 LLM 快速上手新任务 → few-shot；数据持续流入要实时更新 → 在线；要结合历史上下文 → 记忆学习。对 LLM-based agent 而言，**few-shot（prompt 层）+ 记忆学习（记忆层）+ RL/DPO（训练层）**是最常见的三条路径。

---

## 三、两个 RL 对齐算法：PPO 和 DPO（本章重点，4.8 没有）

### 3.1 PPO（Proximal Policy Optimization）

训练 agent 的稳定策略优化算法（既用于**连续动作**如控制机器人关节，也用于**离散动作**如 RLHF 里的 token 生成）。

> 核心思想是**对策略做小步、谨慎的更新**，避免剧烈变化导致性能崩塌。三步：① 用当前策略收集一批 (state, action, reward)；② 算一个"代理（surrogate）目标"评估更新对期望奖励的影响；③ **Clipping 机制**——围绕当前策略造一个"信任域（trust region）"，防止更新偏离太多。

**PPO 的 clipped surrogate objective（核心公式，面试必背）**：

$$L^{CLIP}(\theta) = \mathbb{E}_t\Big[\min\big(r_t(\theta)\,\hat{A}_t,\ \operatorname{clip}(r_t(\theta),\,1-\varepsilon,\,1+\varepsilon)\,\hat{A}_t\big)\Big]$$

其中 **重要性采样比** $r_t(\theta)=\dfrac{\pi_\theta(a_t|s_t)}{\pi_{\theta_{old}}(a_t|s_t)}$，$\hat{A}_t$ 是优势函数（advantage，衡量"这个动作比平均好多少"），$\varepsilon$ 是裁剪系数（常取 0.2）。

**这个公式在干什么**：它想最大化 $r_t\hat{A}_t$（提高好动作概率），但 `min + clip` 把 $r_t$ 限制在 $[1-\varepsilon, 1+\varepsilon]$——**当 $r_t$ 偏离 1 太多时，梯度被裁掉**，等价于给策略更新加一个隐式的 KL 约束。这就是"安全刹车"的数学形式：既能提升，又不让新策略离旧策略太远。

### 3.2 DPO（Direct Preference Optimization）

对齐 LLM 的更简单方法：

> 传统 **PPO 对齐是两步**：① 先训一个 **reward model**（用人类偏好数据"A 比 B 好"训练，让它预测人类给任意回答的打分）；② 再用 PPO 微调 LLM。但复杂且不稳定——LLM 可能"黑掉"reward model，用烂回答骗高分。
>
> **DPO 直接跳过 reward model**：把偏好数据直接连到最优策略。

**DPO 的 loss（核心公式，面试必背）**：

$$\mathcal{L}_{DPO} = -\mathbb{E}_{(x,\,y_w,\,y_l)}\Big[\log\sigma\Big(\beta\log\frac{\pi_\theta(y_w|x)}{\pi_{ref}(y_w|x)} - \beta\log\frac{\pi_\theta(y_l|x)}{\pi_{ref}(y_l|x)}\Big)\Big]$$

其中 $y_w$ 是偏好回答、$y_l$ 是不偏好回答，$\pi_{ref}$ 是参考模型（通常是 SFT 后的冻结模型），$\beta$ 是温度系数。

**为什么它"跳过 reward model"**：推导中用到了 **Bradley-Terry 模型**，把"隐式 reward"写成 $r_\theta(x,y)=\beta\log\frac{\pi_\theta(y|x)}{\pi_{ref}(y|x)}$——**reward 直接从策略和参考模型的比值读出来**，不需要单独训练。loss 的意义：**最大化"偏好回答相对不偏好回答的隐式 reward 差距"**，等价于"提高生成偏好回答的概率、降低生成不偏好回答的概率"，且用 $\pi_{ref}$ 作正则防止跑偏。

**一个最小算例帮助理解（DPO）**：

```
给定同一问题 x，偏好回答 y_w、不偏好回答 y_l。
若当前策略下 log(πθ(y_w|x)/π_ref(y_w|x)) = +0.5，
           log(πθ(y_l|x)/π_ref(y_l|x)) = -0.3，
则 β=1 时，括号内 = 0.5 - (-0.3) = 0.8，
σ(0.8)≈0.69，loss = -log(0.69)≈0.37。
训练会继续把 y_w 的概率往上推、y_l 往下压，直到差距拉开、loss 下降。
```

**面试一句话**：PPO 两步（reward model + RLHF）、复杂易不稳定；DPO 一步（直接用偏好数据）、简单更稳。核心区别：**要不要显式训 reward model**。

---

## 四、8 个应用场景

| # | 场景 | 适应机制 |
|---|---|---|
| 1 | 个性化助手 | 纵向分析用户行为优化响应 |
| 2 | 交易 bot | 按实时行情动态调参 |
| 3 | 应用 agent | 按用户行为动态改 UI/功能 |
| 4 | 机器人/自动驾驶 | 传感器数据 + 历史动作分析 |
| 5 | 欺诈检测 | 用新欺诈模式精炼预测模型 |
| 6 | 推荐 | 用户偏好学习算法 |
| 7 | 游戏 AI | 动态改策略增挑战性 |
| 8 | 知识库学习 agent | 用 RAG 维护"问题描述+已验证解法"动态知识库（对应第 14 章） |

---

## 五、案例：SICA（自我改进编码 agent，本章最出彩）

**SICA（Self-Improving Coding Agent）** 的独特点：**agent 修改自己的源代码**——传统是"一个 agent 训练另一个"，SICA **既是修改者又是被修改者**（呼应 4.8 的 RSI 主题）。

**迭代循环**：
1. 审查**自己过去版本的档案 + benchmark 表现**；
2. 选**表现最高分**的版本（加权公式：成功 + 时间 + 计算成本）；
3. 分析档案找改进点，**直接改自己的代码库**；
4. 跑 benchmark，结果记入档案，循环。

**实际进化出的能力**（从基础 file-overwrite 一路进化）：
- **Smart Editor**（智能上下文编辑）→ **Diff-Enhanced Smart Editor**（用 diff 做定向修改）；
- **Minimal Diff Output Optimization**、**Context-Sensitive Diff Minimization**（用 AST 解析提效）；
- **AST Symbol Locator**（用代码结构图定位定义）→ **Hybrid Symbol Locator**（快速搜索 + AST 校验）。

**三个关键设计（面试亮点）**：
1. **异步 overseer（监工）**：另一个 LLM **并发监控** SICA 的行为，识别 loop/停滞，可**发送通知或直接叫停**。它收到 callgraph + 消息/工具调用日志，检测低效模式或重复劳动；
2. **上下文窗口的结构化组织**：System Prompt（目标/工具文档）+ Core Prompt（问题/文件内容/目录图）+ Assistant Messages（推理/工具调用记录）——这种组织方式**大幅降成本提效**；
3. **Docker 容器隔离**：因为 agent 能执行 shell 命令，必须隔离，防误操作文件系统。

> **一个诚实的重要挑战（原书指出）**：SICA 初期最大的困难是"**让 LLM agent 独立提出新颖、创新、可行、吸引人的修改**"——这仍是"开放式学习/真正创造力"的未解研究问题。

---

## 六、AlphaEvolve / OpenEvolve（进化算法 + LLM）

### 6.1 AlphaEvolve（Google）

用 LLM + 进化算法**发现和优化算法**：
- Gemini **Flash** 生成大量初始算法提案，**Pro** 做深入分析和精炼；
- 自动评估打分，反馈驱动迭代；
- 实际成果：数据中心调度**全球计算资源省 0.7%**、TPU Verilog 优化、Gemini 核心 kernel **提速 23%**、FlashAttention 低层 GPU 指令**优化 32.5%**、发现 4×4 复矩阵乘法的 48 次标量乘法新算法。

### 6.2 OpenEvolve

进化编码 agent，能**进化整个代码文件**（不只单函数），多语言、OpenAI 兼容 API、多目标优化、分布式评估：

```python
from openevolve import OpenEvolve

evolve = OpenEvolve(initial_program_path="path/to/init.py",
    evaluation_file="path/to/evaluator.py", config_path="path/to/config.yaml")
best_program = await evolve.run(iterations=1000)   # 进化 1000 代；顶层 await 需在 async 环境或 notebook 中执行
print(f"Best program metrics:")
for name, value in best_program.metrics.items():
    print(f"  {name}: {value:.4f}")
```

---

## 七、前沿延伸（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状（4.8 已覆盖 RSI 框架，此处补 4.8 也没有的增量）。

1. **自我改进的安全问题成为主线**：SICA 用 Docker 隔离 + overseer 监控，预示了 2026 年"自我改进 agent"的核心命题——**沙箱隔离 + 外部监督**。agent 能改自己代码、能执行 shell，就必须有"监工 + 沙箱"双保险。
2. **进化算法 + LLM 成为"算法发现"新范式**：AlphaEvolve/OpenEvolve 代表"用 LLM 生成候选 + 进化选择 + 自动评估"的闭环，正在从"优化现有代码"走向"发现新算法"。这是 FunSearch（DeepMind）之后，进化式 AI 在 agent 形态的落地。
3. **open-ended learning（开放式学习）仍是瓶颈**：SICA 指出的"让 LLM 独立提出新颖可行的修改"难题，对应 2026 研究前沿的 open-endedness——如何让 agent 不陷入局部最优、持续产生真正的新行为，仍无解。
4. **RL 对齐的格局**：PPO/DPO 之外，2025–2026 兴起的 **RLVR（RL with Verifiable Rewards）**、**GRPO**（DeepSeek-R1 用）等，用"可验证奖励"（答案对不对可自动判定）代替"人类偏好奖励"，让推理模型的自我改进更规模化。以 GRPO 为例，它**不训单独的 critic（价值模型）**，而是对同一 prompt 采样一组回答，用**组内相对优势（group-relative advantage）**做归一化，省掉了 PPO 里 critic 的开销。这与第 4 章 Reflection 的"verifier"呼应。

---

## 八、和已有笔记的去重衔接

- **4.8 已讲透**：RSI（递归自我改进）核心、Agent 自我改进机制（改 prompt/代码/权重）。
- **本章增量**：6 种学习范式全景图、PPO/DPO 两个 RL 对齐算法、SICA 案例、AlphaEvolve/OpenEvolve 进化算法。

---

## 九、面试怎么答

**Q0（Rule of thumb）：什么时候用 Learning and Adaptation？**

> 当 agent 要运行在**动态、不确定、进化**的环境里时用——凡是需要个性化、持续性能改进、或自主处理新情况的场景都离不开它。

**Q1：Learning 和 Adaptation 的区别？**

> Learning 是过程（基于新经验改变思考/行动/知识）；Adaptation 是结果（学习带来的可见行为/知识变化）。agent 靠改变策略、理解、目标来适应动态环境。

**Q2：PPO 和 DPO 的区别？**

> PPO 两步：先训 reward model，再用 PPO 微调，复杂易不稳定（LLM 可能黑掉 reward model）；DPO 一步：直接用偏好数据更新策略，跳过 reward model，简单更稳。核心区别是"要不要显式训 reward model"。DPO 的代价：对离群偏好敏感、分布外泛化弱、需稳定的参考模型 $\pi_{ref}$。

**Q3：SICA 的自我改进机制？**

> agent 改自己的源代码——审查过去版本档案选最优，分析后直接改代码库，跑 benchmark 记入档案循环。靠三个设计：异步 overseer 监控叫停、上下文结构化组织、Docker 隔离。它进化出了 Smart Editor、AST Symbol Locator 等工具。

**Q4：RLHF（PPO）和 DPO 之外，2026 还有什么对齐方法？**

> RLVR（RL with Verifiable Rewards）——用"可自动判定的奖励"（答案对不对）代替人类偏好奖励，GRPO（DeepSeek-R1 用）等，让推理模型自我改进更规模化。

---

## 本章小结

1. Learning = 基于经验改变思考/行动/知识；Adaptation = 学习带来的可见变化。
2. 6 种学习范式：RL / 监督 / 无监督 / few-shot / 在线 / 记忆学习。
3. PPO（两步、Clipping 信任域、稳但复杂）vs DPO（一步、跳过 reward model、简单）。
4. SICA：改自己代码的自我改进 agent，靠 overseer + 结构化上下文 + Docker 隔离。
5. AlphaEvolve/OpenEvolve：LLM + 进化算法发现/优化算法。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
