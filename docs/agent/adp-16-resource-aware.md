---
title: 第 16 章：Resource-Aware Optimization（资源感知优化）
description: LLM 应用又贵又慢。对每个任务都用最好的模型/工具，往往低效——输出质量和所需资源之间有个根本权衡。简单问题用小模型，复杂问题用大模型，这才是资源感知。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - resource-aware
  - 模型路由
  - 成本优化
  - 面试
readingTime: 约 9 分钟
---

# 第 16 章：Resource-Aware Optimization（资源感知优化）

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 16 章，书 p243–258
> 类型：全新（新建）。与 [第 2 章：Routing（路由）](/agent/adp-02-routing) 互补（第 2 章 Routing 是"选业务分支"，本章是"选模型/资源"，成本维度），聚焦点不同，非重复。

---

## 一、这是什么（上下文）

LLM 应用又贵又慢。对每个任务都用最好的模型/工具，往往**低效**——输出质量和所需资源之间有个根本权衡。**简单问题用小模型，复杂问题用大模型**，这才是资源感知。

**一句话定义**：让 agent **动态监控并管理计算、时间、财务三类资源**，在指定预算内达成目标或优化效率。

**和 Planning 的区别**：Planning 关注"**动作排序**"；Resource-Aware Optimization 关注"**用多少资源做这个动作**"——选择"更准但更贵的模型"还是"更快更便宜的模型"、要不要为更精细的回答加算力。

**fallback 机制（本章关键策略）**：首选模型因过载/限流不可用时，**自动切到默认或更便宜的模型**，保持服务连续性、优雅降级，而不是完全失败。

---

## 二、一个经典例子（travel planner，分层用模型）

作者用旅行规划 agent 说明"按任务难度分配资源"：

- **Planner agent（规划者）**：理解复杂请求、拆多步行程、做逻辑决策 → 用 **Gemini Pro**（贵但强）；
- **Tool 执行（查机票/酒店/餐厅）**：本质是简单重复的 web 查询 → 用 **Gemini Flash**（便宜够用）。

> 核心思想：**复杂的规划阶段需要大模型的理解和推理，简单的工具调用只需便宜模型**——这就是"按任务难度分配资源"。

---

## 三、核心机制：Router Agent + Critique Agent

### 3.1 Router Agent（路由器）

按复杂度把请求分给合适的模型：

- **简单指标**：query 长度（< 20 词 → Flash，否则 → Pro）；
- **更智能**：用 LLM/ML 分析 query 的细微差别和复杂度，做动态路由；
- **优化**：**prompt tuning**（优化路由 prompt）+ **fine-tuning 路由器**（在"query + 最优模型选择"数据集上微调，提高路由精度）。

**路由伪代码（query 长度简单指标）**：

```python
class QueryRouterAgent(BaseAgent):
    name: str = "QueryRouter"
    async def _run_async_impl(self, context):
        user_query = context.current_message.text
        query_length = len(user_query.split())   # 简单指标：词数
        if query_length < 20:                    # 短 query → 便宜模型
            response = await gemini_flash_agent.run_async(context.current_message)
            yield Event(author=self.name, content=f"Flash Agent processed: {response}")
        else:                                    # 长 query → 强模型
            response = await gemini_pro_agent.run_async(context.current_message)
            yield Event(author=self.name, content=f"Pro Agent processed: {response}")
```

### 3.2 Critique Agent（批评者）

评估回答质量，**间接管理预算**：

- **self-correction**：识别错误，让回答 agent 精炼；
- **performance monitoring**：追踪准确率/相关性，用于优化；
- **间接预算管理**：发现"简单 query 被路由到 Pro"或"复杂 query 被路由到 Flash"这类次优路由，反馈调整。

**Critique 的 system prompt 要点（原书给了完整示例，核心是"只提建设性批评、不否定"）**：

```
你是 Critic Agent，研究助手的质量保证环节。职责：
* 评估研究发现的事实正确性、完备性、潜在偏向
* 识别缺失数据或推理不一致
* 提出能精炼/扩展当前理解的关键问题
* 提供建设性改进建议
所有批评必须建设性——目标是加固研究，不是否定它。
```

> 关键：critic 的 prompt 要**明确它是 evaluator**、指定批评焦点、强调给建设性反馈而非单纯否定、引导它同时指出优缺点、并规定如何组织反馈。

---

## 四、三分类路由（OpenAI 代码，实用）

| 分类 | 用什么模型 | 处理 |
|---|---|---|
| `simple` | gpt-4o-mini | 直接回答 |
| `reasoning` | o4-mini | 逻辑/多步推理 |
| `internet_search` | gpt-4o + Google Search | 先搜索拿最新信息再回答 |

流程（示意版，略去 API key 配置）：

```python
def classify_prompt(prompt):        # ① LLM 分类，只回 JSON
    # system message 要求只回 {"classification": "simple|reasoning|internet_search"}
    reply = client.chat.completions.create(model="gpt-4o", ...).choices[0].message.content
    return json.loads(reply)

def generate_response(prompt, classification, search_results=None):
    if classification == "simple":          model = "gpt-4o-mini"
    elif classification == "reasoning":     model = "o4-mini"
    elif classification == "internet_search": model = "gpt-4o"  # + 搜索结果做 context
    ...

def handle_prompt(prompt):
    classification = classify_prompt(prompt)["classification"]
    search_results = google_search(prompt) if classification == "internet_search" else None
    answer, model = generate_response(prompt, classification, search_results)
    return {"classification": classification, "response": answer, "model": model}
```

**关键点**：`classify_prompt` 让 LLM 只回 JSON `{"classification": ...}`，把"复杂度分类"变成一个结构化判定；然后按分类选模型——这是资源感知路由的最小可运行骨架。

---

## 五、具体怎么做（代码，两套框架）

### 5.1 ADK 多代理架构（本章原书主线）

用两个 agent 定义"贵/便宜"两档，再靠 Router 动态分派（示意版）：

```python
from google.adk.agents import Agent

# 贵但强的模型
gemini_pro_agent = Agent(name="GeminiProAgent", model="gemini-2.5-pro",
    description="A highly capable agent for complex queries.",
    instruction="You are an expert assistant for complex problem-solving.")

# 便宜但快的模型
gemini_flash_agent = Agent(name="GeminiFlashAgent", model="gemini-2.5-flash",
    description="A fast and efficient agent for simple queries.",
    instruction="You are a quick assistant for straightforward questions.")
```

> ADK 的多代理架构支持模块化、可扩展；模型灵活性允许直接用不同 Gemini 模型，或经 LiteLLM 接其他模型；其编排能力支持 LLM 驱动的动态路由。

### 5.2 OpenRouter 的两种模型路由

- **Automated Model Selection**：`"model": "openrouter/auto"`，按 prompt 内容自动选优化模型（返回的 metadata 里有实际用的模型 ID）；
- **Sequential Model Fallback**：`"models": ["anthropic/claude-3.5-sonnet", "gryphe/mythomax-l2-13b"]`，主模型失败（服务不可用/限流/内容过滤）自动切下一个，直到成功或列表耗尽。

---

## 六、9 种进阶资源优化技术（广度）

| # | 技术 | 含义 |
|---|---|---|
| 1 | **Dynamic Model Switching** | 按任务复杂度和资源动态选模型 |
| 2 | **Adaptive Tool Use & Selection** | 按 API 成本/延迟/执行时间智能选工具 |
| 3 | **Contextual Pruning & Summarization** | 总结 + 只保留相关历史，降 prompt token 和推理成本 |
| 4 | **Proactive Resource Prediction** | 预测未来负载提前分配资源 |
| 5 | **Cost-Sensitive Exploration** | 多 agent 里把**通信成本**也纳入优化 |
| 6 | **Energy-Efficient Deployment** | 边缘设备省电 |
| 7 | **Parallelization & Distributed Computing** | 分布式算力提吞吐 |
| 8 | **Learned Resource Allocation Policies** | 学习机制，随时间优化分配策略 |
| 9 | **Graceful Degradation & Fallback** | 资源严重受限时降级保功能 |

---

## 七、前沿延伸（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状。

1. **模型路由成为独立研究/产品方向**：RouteLLM（LMSYS，2024）训练轻量路由器在强/弱模型间路由，目标"不损质量前提下降成本/延迟"；OpenRouter 的 `auto` 和顺序 fallback 是其产品化形态。第 2 章 Routing 讲"选业务分支"，本章是"选模型/资源"——同一思想的成本维应用。
2. **LLM-as-a-Judge + 成本意识**：Critique Agent 演进为"质量 + 成本"双目标评判，不再只看准确率，也看"这个任务值不值得用 Pro"。
3. **cascade（级联）模式**：先用小模型尝试，置信度不够再升级到大模型（"先便宜后贵"），和 fallback（"贵的挂了切便宜的"）方向相反，两者常组合。
4. **推理时计算（test-time compute）的成本控制**：o1/R1 类推理模型能"想得更久给更好答案"，资源感知延伸到"**给多少推理预算**"——简单题限制推理步数省成本，难题放开。

---

## 八、面试怎么答

**Q0（Rule of thumb）：什么时候用资源感知优化？**

> ① API 调用/算力有严格预算；② 延迟敏感的实时应用；③ 资源受限硬件（边缘设备电池）；④ 需要程序化平衡"响应质量 vs 运营成本"；⑤ 多步工作流里不同任务资源需求不同。

**Q1：Resource-Aware Optimization 和 Planning 的区别？**

> Planning 管"动作排序"；Resource-Aware 管"用多少资源做动作"——选贵模型还是便宜模型、加不加算力。本质是"输出质量 vs 资源成本"的权衡。

**Q2：怎么实现动态模型路由？**

> Router Agent 按复杂度分类（简单指标如 query 长度，或 LLM/ML 分析），简单 query 给 Flash/mini、复杂给 Pro。可 prompt tuning + fine-tuning 路由器提精度。OpenRouter 还提供 `auto` 自动选模型和 `models` 列表顺序 fallback。

**Q3：Critique Agent 的作用？**

> 三件事：self-correction（找错精炼）、performance monitoring（追踪准确率/相关性）、间接预算管理（发现次优路由并反馈调整）。

**Q4：9 种进阶优化技术？**

> 动态模型切换、自适应工具选择、上下文裁剪与摘要、主动资源预测、成本敏感探索、节能部署、并行与分布式、学习型资源分配、优雅降级与兜底。

**Q5：cascade 和 fallback 的区别？**

> cascade 是"先便宜后贵"（小模型先试，置信度不够再升级大模型）；fallback 是"贵的挂了切便宜的"（主模型不可用时降级到备用模型保服务）。方向相反，常组合。

---

## 本章小结

1. Resource-Aware Optimization = 动态管理计算/时间/财务资源，平衡质量与成本。
2. 与 Planning 区别：Planning 管排序，本章管"用多少资源"。
3. 核心机制：Router Agent（按复杂度选模型）+ Critique Agent（评估反馈、间接管预算）。
4. 落地：三分类路由（simple/reasoning/internet_search）、OpenRouter auto + 顺序 fallback。
5. 9 种进阶技术 + 前沿：RouteLLM、LLM-as-Judge 成本意识、cascade、test-time compute 成本控制。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
