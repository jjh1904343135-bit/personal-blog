---
title: 第 19 章：Evaluation and Monitoring（评估与监控）
description: agent 和 LLM 在复杂动态环境里运行，性能会随时间退化；而且它们是概率性、非确定的，传统软件测试（可预测的 pass/fail）不够用。需要持续评估。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - evaluation
  - monitoring
  - LLM-as-a-Judge
  - 面试
readingTime: 约 13 分钟
---

# 第 19 章：Evaluation and Monitoring（评估与监控）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 19 章，书 p303–321
> 去重说明：本章与 [第 8 章：OpenTelemetry、测试与评测 —— 让任务看得见、查得清](/agent/agentos-08-opentelemetry) 互补。AgentOS 第 8 章讲的是**观测的工程实现**（OpenTelemetry trace/metrics/logs、测试、评测管道）。本章讲的是**评估方法论的概念框架层**——4 种评估方法对比、Agent Trajectory 轨迹评估、LLM-as-a-Judge rubric、AI Contract/Contractor。故**引用 AgentOS + 补增量**，两者是"概念框架 vs 工程实现"的关系。

---

## 一、这是什么（上下文）

agent 和 LLM 在复杂动态环境里运行，性能会**随时间退化**；而且它们是**概率性、非确定**的，传统软件测试（可预测的 pass/fail）不够用。需要**持续评估**。

**一句话定义**：这一章讲**系统评估 agent 性能、监控目标进展、检测异常**的方法论——定义指标、建立反馈循环、实现报告系统。

> 和第 11 章、第 17 章的区别：第 11 章讲"目标设定 + 监控"（agent 内部），第 17 章讲推理机制，本章讲"**持续的、往往是外部的**"效果/效率/合规度量。

---

## 二、7 个应用场景

| # | 场景 |
|---|---|
| 1 | 生产环境性能追踪（准确率/延迟/资源消耗） |
| 2 | A/B 测试（并行比较不同 agent 版本/策略） |
| 3 | 合规与安全审计（自动生成审计报告） |
| 4 | 企业 AI 治理（"AI Contract"新控制手段） |
| 5 | 漂移检测（概念漂移/环境变化导致性能退化） |
| 6 | agent 行为异常检测（错误/攻击/涌现不良行为） |
| 7 | 学习进度评估（学习曲线/技能改进/泛化） |

---

## 三、评估的三个层次（从简单到复杂）

### 3.1 响应准确性（基础）

精确匹配有致命缺陷：`"The capital of France is Paris."` vs `"Paris is the capital of France."` 语义相同但精确匹配得 0 分。

```python
def evaluate_response_accuracy(agent_output: str, expected_output: str) -> float:
    """简单精确匹配（仅示意，真实场景不够用）"""
    return 1.0 if agent_output.strip().lower() == expected_output.strip().lower() else 0.0
# 上面的例子：语义相同但字符不同 → 错误地返回 0.0
```

所以要用更高级指标：

- **字符串相似度**（Levenshtein 距离、Jaccard 相似度）；
- **关键词分析**（特定关键词有无）；
- **语义相似度**（embedding 余弦相似度）；
- **LLM-as-a-Judge**（评估细微的正确性和 helpfulness）；
- **RAG 专用指标**（faithfulness 忠实度、relevance 相关性）。

### 3.2 延迟监控 + Token 用量

- **延迟**要持久化存储：JSON 日志 / 时序库（InfluxDB、Prometheus）/ 数仓（Snowflake、BigQuery、PostgreSQL）/ 观测平台（Datadog、Splunk、Grafana Cloud）；
- **Token 用量**：LLM 按 token 计费，追踪 input/output token 直接降成本，也能发现 prompt 优化的空间。

### 3.3 LLM-as-a-Judge

评估"helpfulness"这类主观质量，用 LLM 当裁判。书里给了完整 rubric（法律调查问卷质量评估，5 维度各打 1-5 分）：

| 维度 | 1 分（差） | 3 分（中） | 5 分（好） |
|---|---|---|---|
| **Clarity & Precision** | 极模糊、歧义、混乱 | 较清晰，可更精确 | 完全清晰、无歧义、法律术语精确 |
| **Neutrality & Bias** | 高度引导/有偏见 | 略引导 | 完全中立客观 |
| **Relevance & Focus** | 离题/越界 | 松散相关 | 直接相关、聚焦单一概念 |
| **Completeness** | 缺关键信息 | 大体完整，缺小细节 | 提供全部必要上下文 |
| **Audience Appropriateness** | 行话难懂或过度简化 | 大体合适 | 完全贴合目标受众 |

**输出 JSON**：`overall_score`（1-5）、`rationale`（总结）、`detailed_feedback`（逐维度反馈）、`concerns`（法律/伦理/方法学顾虑）、`recommended_action`（建议动作）。

**代码骨架**：

```python
class LLMJudgeForLegalSurvey:
    def __init__(self, model_name='gemini-1.5-flash-latest', temperature=0.2):
        self.model = genai.GenerativeModel(model_name)
        self.temperature = temperature   # 低温度保证评估确定性

    def judge_survey_question(self, survey_question):
        full_prompt = f"{LEGAL_SURVEY_RUBRIC}\n\n---\n问题：{survey_question}\n---"
        response = self.model.generate_content(full_prompt,
            generation_config=genai.types.GenerationConfig(
                temperature=self.temperature, response_mime_type="application/json"))
        if not response.parts:   # 内容被安全过滤/空响应
            return None
        return json.loads(response.text)
```

**三个评测样例（原书，展示 rubric 的区分度）**：
- **Good（该高分）**："To what extent do you agree or disagree that current IP laws in Switzerland adequately protect emerging AI-generated content..."（中立、精确、完整）；
- **Biased（该低分）**："Don't you agree that overly restrictive data privacy laws like the FADP are hindering innovation...?"（引导性问法）；
- **Vague（该低分）**："What are your thoughts on legal tech?"（太模糊）。

---

## 四、4 种评估方法对比（完整框架）

| 方法 | 优点 | 缺点 |
|---|---|---|
| **Human Evaluation** | 捕捉细微行为 | 难扩展、贵、耗时 |
| **LLM-as-a-Judge** | 一致、高效、可扩展 | 可能忽略中间步骤、受 LLM 能力限制 |
| **Automated Metrics** | 可扩展、高效、客观 | 可能无法捕捉完整能力 |
| **Agent Trajectories** | 评估决策过程和中间步骤 | 需定义 ground-truth 轨迹 |

---

## 五、Agent Trajectory（轨迹）评估（本章核心）

传统软件测试不够，因为 agent 是概率性的——要**同时评估最终输出 + 轨迹（到达解的步骤序列）**。

**做法**：把 agent 实际动作和"理想轨迹（ground truth）"比较。比较方法 6 种：

| 方法 | 含义 |
|---|---|
| **exact match** | 精确匹配理想序列 |
| **in-order match** | 顺序正确，允许额外步骤 |
| **any-order match** | 顺序不限，允许额外步骤 |
| **precision** | 预测动作的相关性 |
| **recall** | 抓住了多少必要动作 |
| **single-tool use** | 检查某个特定动作 |

**多智能体评估**（像评估团队项目，4 个问题）：
1. agent 是否**有效协作**（订票 agent 有没有把正确日期传给订房 agent）；
2. **计划好不好、有没有坚持**（是否订房早于订票、是否卡在"找完美租车"上）；
3. 是否**选了正确的 agent**（问天气该用天气 agent 还是通用知识 agent）；
4. **加更多 agent 是否真的提升性能**（还是制造冲突、拖慢系统）。

### 5.1 轨迹比较的伪代码

```python
def compare_trajectory(actual: list, ideal: list, mode="in_order"):
    """actual: agent 实际动作序列; ideal: 理想轨迹"""
    if mode == "exact":
        return actual == ideal
    if mode == "in_order":
        # 顺序正确，允许额外步骤
        i = 0
        for a in actual:
            if i < len(ideal) and a == ideal[i]:
                i += 1
        return i == len(ideal)
    if mode == "any_order":
        return set(ideal).issubset(set(actual))   # 顺序不限
    # precision / recall
    tp = len(set(actual) & set(ideal))
    precision = tp / len(actual) if actual else 0
    recall = tp / len(ideal) if ideal else 0
    return precision, recall
```

### 5.2 ADK 的 test file vs evalset file

| 维度 | test file | evalset file |
|---|---|---|
| 用途 | 单元测试（快速、简单会话） | 集成测试（复杂多轮、长会话） |
| 结构 | 单个 session、多 turn | 多个 eval，每个含多个 turn |
| 内容 | 用户 query + 预期工具轨迹 + 中间响应 + 最终响应 | 同左，但批量 |
| 适用 | 开发期快速执行 | 模拟复杂多轮对话 |

**ADK 三条评测路径**：① **Web UI**（`adk web`，交互式评测 + 数据集生成）；② **pytest 集成**（`AgentEvaluator.evaluate`，纳入 CI/CD）；③ **CLI**（`adk eval`，自动化评测，适合定期构建）。

---

## 六、从 Agent 到 Contractor（承包人）——本章最前沿

> 从"简单 agent"（基于简短、欠明确的指令，脆弱）进化到"**advanced contractor（承包人）**"——从概率性、常不可靠的系统，走向**确定性、可问责**的系统。

**四个支柱**：

1. **Formalized Contract（形式化合同）**：详细规格说明，是任务的"唯一真相源"——不只是"分析上季度销售"，而是"20 页 PDF 报告，分析 Q1 2025 欧洲市场销售，含 5 个数据可视化、和 Q1 2024 对比、基于供应链中断数据集的风险评估"——**明确交付物、规格、数据源、范围、计算成本和完成时间**，结果可客观验证；
2. **Dynamic Lifecycle of Negotiation and Feedback（谈判反馈）**：合同不是静态命令，而是对话的起点——agent 可分析条款并谈判（"指定的 XYZ 数据库访问不了，请提供凭据或批准用替代公共数据库"），在执行前消解误解；
3. **Quality-Focused Iterative Execution（质量优先迭代执行）**：承包商优先正确性和质量，自我验证纠正——不只写代码，而是生成多个方案、编译跑单测、按性能/安全/可读性打分，只提交通过所有验证的版本；
4. **Hierarchical Decomposition via Subcontracts（子合同分解）**：主承包商当项目经理，把大目标拆成子合同（"建电商 app"拆成 UI/UX、认证模块、数据库 schema、支付网关），每个子合同是独立完整合同。

---

## 七、前沿延伸（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状（AgentOS 第 8 章已覆盖 OpenTelemetry 观测工程）。

1. **Agent 评测标准化**：**RAGAS**（四个指标：faithfulness 忠实度 / answer relevancy 答案相关性 / context precision 上下文精确率 / context recall 上下文召回率）、**AgentBench**、**SWE-bench**（给定 GitHub issue 补 patch 的代码 agent 评测）成为事实标准；`Survey on Evaluation of LLM-based Agents`（arXiv:2503.16416）系统梳理了评测方法论。
2. **Agent-as-a-Judge**（arXiv:2410.10934）：让 agent 评 agent——比单个 LLM 评判更全面（能调用工具、看轨迹），是 LLM-as-a-Judge 的升级。
3. **CI/CD 化的 agent 评测**：ADK 支持 `pytest` 集成 + `adk eval` CLI，把 agent 评测纳入持续集成（对应 AgentOS 第 8 章的测试管道）。
4. **Contract/Contractor 是确定性化趋势的体现**：呼应第 11 章"可验证监控"、第 16 章"资源预算"——从"概率 agent"走向"可问责、可验证的系统"，是 2026 企业级 Agent 的核心方向。

---

## 八、和已有笔记的去重衔接

- **AgentOS 第 8 章已讲透（工程实现层）**：OpenTelemetry 观测、trace/metrics/logs、测试、评测管道。
- **本章增量（概念框架层）**：4 种评估方法对比、Agent Trajectory 轨迹评估、LLM-as-a-Judge rubric、AI Contract/Contractor。

---

## 九、面试怎么答

**Q0（Rule of thumb）：什么时候用评估监控？**

> ① 部署在生产、实时性能和可靠性关键时；② 需要系统比较不同 agent 版本/模型时；③ 在受监管/高风险领域需要合规审计时；④ agent 性能可能因数据/环境漂移退化时；⑤ 评估复杂 agent 行为（轨迹 + 主观质量）时。

**Q1：评估 agent 有哪 4 种方法？**

> Human Evaluation（细但贵难扩展）、LLM-as-a-Judge（一致高效可扩展，但受 LLM 能力限制）、Automated Metrics（可扩展客观，但可能漏能力）、Agent Trajectories（评估决策过程，需 ground-truth 轨迹）。

**Q2：为什么传统软件测试对 agent 不够？**

> agent 是概率性的——同样输入可能不同输出。所以要评估最终输出 + 轨迹（到达解的步骤序列）。轨迹比较有 6 种：exact/in-order/any-order match、precision/recall/single-tool。

**Q3：什么是 AI Contract / Contractor？**

> 从"简短 prompt 的脆弱 agent"进化到"形式化合同约束的承包人"——合同精确定义交付物/规格/数据源/成本/时间，agent 可谈判、自我验证、拆子合同。四大支柱：形式化合同、谈判反馈、质量优先迭代、子合同分解。目标是把 agent 从"不可预测工具"变成"可问责可信赖系统"。

**Q4：LLM-as-a-Judge 和 Agent-as-a-Judge 的区别？**

> LLM-as-a-Judge 用单个 LLM 按 rubric 打分；Agent-as-a-Judge 用完整 agent（能调工具、看轨迹）评判，更全面、能评估中间过程。

---

## 本章小结

1. 评估 = 持续度量 agent 的效果/效率/合规，反馈循环 + 报告系统。
2. 三层次：响应准确性（精确匹配不够，要语义/LLM-as-a-Judge）→ 延迟/token → LLM-as-a-Judge rubric。
3. 4 种方法：Human / LLM-as-a-Judge / Automated Metrics / Agent Trajectories。
4. Agent Trajectory：6 种轨迹比较 + 多智能体 4 问。
5. Contractor：形式化合同 + 谈判 + 质量迭代 + 子合同分解，走向可问责系统。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
