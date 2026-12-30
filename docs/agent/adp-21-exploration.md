---
title: 第 21 章：Exploration and Discovery（探索与发现）
description: 前二十章讲的是"在预定义解空间内做优化"。但开放、复杂、快速演化的领域里，静态知识/预编程方案不够用——agent 要能主动探索未知、发现"未知的未知（unknown unknowns）"。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - exploration
  - discovery
  - 科学发现
  - 面试
readingTime: 约 10 分钟
---

# 第 21 章：Exploration and Discovery（探索与发现）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 21 章，书 p332–345
> 类型：全新（新建），与已有笔记无重叠。

---

## 一、这是什么（上下文）

前二十章讲的是"在**预定义解空间**内做优化"。但开放、复杂、快速演化的领域里，静态知识/预编程方案不够用——agent 要能主动**探索未知、发现"未知的未知（unknown unknowns）"**。

**一句话定义**：Exploration and Discovery 让 agent **主动搜寻新颖信息、发现新可能、识别未知的未知**——主动闯入陌生领域、尝试新方法、生成新知识。

**和反应式行为/优化的区别**：反应式是"被动响应"、优化是"在已知解空间里找最优"；探索发现是"**主动拓展理解边界**"。其理论根基是 RL 中的 **exploration-exploitation dilemma（探索-利用困境）**——探索新可能 vs 利用已知最优（原书参考文献 #1）。

---

## 二、6 个应用场景

| # | 场景 |
|---|---|
| 1 | 科研自动化（设计跑实验、分析结果、形成新假设，发现新材料/药物/原理） |
| 2 | 游戏与策略生成（探索游戏状态、发现涌现策略，如 AlphaGo） |
| 3 | 市场调研与趋势（扫社媒/新闻/报告，找趋势/机会） |
| 4 | 安全漏洞发现（探测系统/代码找漏洞） |
| 5 | 创意内容生成（探索风格/主题/数据组合） |
| 6 | 个性化教育（按学生进度/学习风格/薄弱点排学习路径） |

---

## 三、Google Co-Scientist（AI 合作科学家，本章重点）

Google Research 开发的**计算科学协作者**，帮人类科学家做假设生成、提案精炼、实验设计。基于 Gemini，用 **multi-agent 框架** + **异步任务执行**（可弹性扩展算力）。

**核心 agent 分工（6 个，面试亮点）**：

| agent | 职责 |
|---|---|
| **Generation** | 通过文献探索 + 模拟科学辩论，生成初始假设 |
| **Reflection** | 当同行评审，评估假设的正确性/新颖性/质量 |
| **Ranking** | 用 **Elo 锦标赛**（tournament）比较、排序假设 |
| **Evolution** | 持续精炼 top 假设（简化概念、综合想法、探索非常规推理） |
| **Proximity** | 算**邻近图（proximity graph）**聚类相似想法，辅助探索假设景观 |
| **Meta-review** | 综合所有评审和辩论，找共性模式、给反馈 |

**核心方法论**："**generate, debate, and evolve**"（生成 → 辩论 → 进化）——镜像科学方法的迭代自改进循环。

**关键机制：test-time compute scaling**——分配更多算力迭代推理，增强输出（呼应第 17 章 Scaling Inference Law）。

**实际成果（面试亮点）**：
- **GPQA benchmark** top-1 准确率 **78.4%**（diamond set）；Elo 评分和准确率一致；
- 200+ 研究目标验证：**扩展 test-time compute 一致提升假设质量**（用 Elo 衡量）；
- **药物重定位**：为 AML（急性髓系白血病）提出 KIRA6 等全新候选药，体外实验证实其抑制肿瘤细胞活性；
- **新靶点发现**：识别肝纤维化的表观遗传靶点，人类肝脏类器官实验验证抗纤维化活性（其中一个药已 FDA 批准用于其他病症）；
- **抗菌耐药**：**两天**内复现了另一个团队**十多年**才做出的未发表发现（cf-PICIs 通过多样噬菌体尾巴扩展宿主范围）；
- **15 道难题集**：超越 SOTA AI 模型和人类专家的"最佳猜测"；
- **专家评价**：生物医学专家评价其输出 novelty/impact 高于基线模型；6 位肿瘤学家评审其 NIH Specific Aims 页质量高。

**Elo 锦标赛为什么比绝对打分稳（面试追问点）**：Elo 是**两两对局**——每次比较两个假设谁更好，胜者加分、败者减分。好处：① 只依赖"相对优劣"，不依赖"绝对校准"（模型给每个假设打绝对分容易漂移，Elo 只比 A vs B）；② 传递性好——多次两两比较后自然收敛出全局排序。对比：绝对打分（受校准影响）、列表排序（难处理大量假设）、Bradley-Terry（Elo 的统计基础模型）。

**局限与安全**：知识受限于开放文献（漏掉付费墙后的工作）、缺负面实验结果（很少发表但对专家关键）、继承 LLM 幻觉；安全上用 1200 个对抗性研究目标测试，能稳健拒绝危险输入，并通过 Trusted Tester Program 收集反馈。

---

## 四、Agent Laboratory（代码案例）

Samuel Schmidgall 开发的**自主研究工作流框架**，用专用 LLM 自动化科研各阶段。**4 个阶段**：

1. **Literature Review**：专用 LLM agent 自主收集、批判性分析文献（用 arXiv 等外部库），建立知识库；
2. **Experimentation**：协作制定实验设计、数据准备、跑实验、分析结果（用 Python 写跑代码、Hugging Face 取模型），迭代精炼；
3. **Report Writing**：自动化生成研究报告（综合实验 + 文献，LaTeX 格式化）；
4. **Knowledge Sharing**：AgentRxiv 去中心化仓库，让 agent 分享、访问、协作推进发现。

**多 agent 学术层级（模拟人类研究团队）**：

| agent | 职责 |
|---|---|
| **Professor** | 研究主管：定议程、定义问题、委派任务、定战略方向 |
| **PostDoc** | 执行研究：文献综述、设计实现实验、写论文，能写跑代码 |
| **Reviewer** | 同行评审（3 个不同视角的评审员） |
| **ML Engineer / SW Engineer** | 对话式协作写数据处理代码（PhD 学生指导 ML engineer） |

**三方评审机制（tripartite judgment）**：3 个评审 agent 各从不同视角评分——"严格但公正、期待好实验"、"严格批判、寻找领域影响力"、"严格开放、寻找前所未见的新颖性"。评审输出结构化 JSON。

**代码（ReviewersAgent 三方评审 + get_score 结构化输出）**：

```python
class ReviewersAgent:
    def __init__(self, model="gpt-4o-mini", notes=None, openai_api_key=None):
        self.model = model
        self.openai_api_key = openai_api_key

    def inference(self, plan, report):
        # 三个不同视角的评审员，模拟人类评审的多面性
        reviewer_1 = "You are a harsh but fair reviewer and expect good experiments that lead to insights."
        review_1 = get_score(outlined_plan=plan, latex=report, reward_model_llm=self.model,
                             reviewer_type=reviewer_1, openai_api_key=self.openai_api_key)
        reviewer_2 = "You are a harsh and critical but fair reviewer looking for an idea impactful in the field."
        review_2 = get_score(outlined_plan=plan, latex=report, reward_model_llm=self.model,
                             reviewer_type=reviewer_2, openai_api_key=self.openai_api_key)
        reviewer_3 = "You are a harsh but fair open-minded reviewer looking for novel ideas never proposed before."
        review_3 = get_score(outlined_plan=plan, latex=report, reward_model_llm=self.model,
                             reviewer_type=reviewer_3, openai_api_key=self.openai_api_key)
        return f"Reviewer #1:\n{review_1}\nReviewer #2:\n{review_2}\nReviewer #3:\n{review_3}"
```

`get_score` 让评审输出结构化 JSON（16 个字段，关键在"**Decision 只用 Accept/Reject，不用 Weak Accept/Borderline 等模糊档**"以便程序解析）：

```python
def get_score(outlined_plan, latex, reward_model_llm, reviewer_type=None, attempts=3):
    for _ in range(attempts):   # 多次尝试防解析失败
        try:
            # template 要求输出 THOUGHT（先写直觉）+ REVIEW JSON
            # JSON 字段：Summary/Strengths/Weaknesses/Originality(1-4)/
            #   Quality(1-4)/Clarity(1-4)/Significance(1-4)/Questions/
            #   Limitations/Ethical Concerns(boolean)/Soundness(1-4)/
            #   Presentation(1-4)/Contribution(1-4)/Overall(1-10)/
            #   Confidence(1-5)/Decision(Accept|Reject)
            ...
        except Exception:
            continue   # 解析失败重试
```

**多 agent 学术层级（代码骨架）**：

```python
class ProfessorAgent(BaseAgent):   # 研究主管：定方向、生成 readme
    def __init__(self, model="gpt4omini", notes=None, max_steps=100):
        super().__init__(model, notes, max_steps)
        self.phases = ["report writing"]
    def generate_readme(self):
        # 整合所有知识/代码/报告/笔记，生成 github readme.md
        ...

class PostdocAgent(BaseAgent):     # 执行研究：文献综述 + 实验 + 写论文
    def __init__(self, model="gpt4omini", notes=None, max_steps=100):
        super().__init__(model, notes, max_steps)
        self.phases = ["plan formulation", "results interpretation"]
    def context(self, phase):
        # 拼装 文献综述 + 计划 + 上一轮实验代码/结果/解释 + reviewer 反馈
        ...
```

---

## 五、前沿延伸（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状。

1. **AI for Science 成为显学**：Co-Scientist、Agent Laboratory、Deep Research 代表"agent 驱动科学发现"的范式——agent 从"回答问题"走向"生成假设 + 设计实验 + 验证"。2026 年的里程碑是这些系统从"辅助检索/总结"进到"提出可验证的新假设并经湿实验证实"。
2. **Elo 锦标赛排序的通用化**：Co-Scientist 用 Elo 排假设，呼应第 20 章 Prioritization 的"LLM 排序"——Elo 是"两两比较"式排序，比绝对打分更稳（不依赖绝对校准）。
3. **test-time compute scaling 是探索发现的算力引擎**：呼应第 17 章，更多推理预算 = 更深的假设探索，是这类系统质量的直接来源——与 o 系列 reasoning effort 的"可调思考预算"合流。
4. **安全是前提**：探索发现类 agent 能力最强、风险也最高（可能被用于生成危险研究），安全护栏（第 18 章）+ 科学家在环（第 13 章 HITL）是标配——Co-Scientist 的 1200 对抗目标测试就是例证。

---

## 六、面试怎么答

**Q0（Rule of thumb）：什么时候用探索发现？**

> 在开放、复杂、快速演化的领域、解空间未完全定义时用。理想场景：需要生成新颖假设/策略/洞察（科研、市场分析、创意生成）；目标是**发现"未知的未知"**而非优化已知流程时。

**Q1：Exploration 和 Optimization 的区别？**

> Optimization 在"已知解空间"里找最优；Exploration 主动拓展解空间、发现"未知的未知"。核心是 exploration-exploitation 困境——探索新可能 vs 利用已知最优。

**Q2：Google Co-Scientist 的架构？**

> multi-agent 框架：Generation（生成假设）→ Reflection（评审）→ Ranking（Elo 锦标赛排序）→ Evolution（精炼）→ Proximity（邻近图聚类）→ Meta-review（综合）。核心是"generate, debate, evolve"循环 + test-time compute scaling。

**Q3：Agent Laboratory 的多 agent 层级？**

> Professor（定方向）→ PostDoc（执行研究）→ Reviewer（3 方评审）→ ML/SW Engineer（写数据处理代码）。模拟人类研究团队的学术层级。

**Q4：为什么用 Elo 锦标赛排假设，而不是绝对打分？**

> Elo 是"两两比较"式排序——相对比较不依赖绝对校准，比"给每个假设打绝对分"更稳（绝对分受模型校准影响，Elo 只比 A 和 B 谁更好）。

---

## 本章小结

1. Exploration and Discovery = 主动探索未知、发现"未知的未知"，拓展理解边界。
2. 和优化区别：优化在已知解空间，探索拓展解空间（exploration-exploitation 困境）。
3. Co-Scientist：6 agent（generate/debate/evolve + Elo 锦标赛 + test-time compute）。
4. Agent Laboratory：Professor→PostDoc→Reviewer→Engineer 学术层级 + 4 阶段。
5. 前沿：AI for Science、Elo 通用化、test-time compute 引擎、安全护栏前提。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
