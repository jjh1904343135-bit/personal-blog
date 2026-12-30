---
title: 第 5 章：MCP/FastMCP —— 让 Agent 安全地使用工具
description: 用 MCP / FastMCP 接工具，并管住 Agent 能用它们做什么。
date: 2026-12-30
category: Agent
tags:
  - agentos
  - mcp
  - fastmcp
  - 工具治理
  - evidencered
  - 面试
readingTime: 约 8 分钟
---

# 第 5 章：MCP/FastMCP —— 让 Agent 安全地使用工具

> 出处：*企业级 AgentOS 架构设计与工程实践* 第 5 章，书 p94–111
> MCP 基础（三个角色 Host/Client/Server、三类能力 Tool/Resource/Prompt、协议）见 `../4.2-工具调用与Agent前沿.md`，本章只精讲**企业级工具治理的新内容**。

---

## 一、这一章要解决什么问题（上下文）

前面解决了三件事：第 2 章把自然语言变成对象、第 3 章组织流程、第 4 章统一模型入口。现在缺一个关键问题：

> **Agent 到底怎样使用外部系统中的能力？**

企业里的资料和动作**不在模型内部**——合同在合同系统、库存和采购单在 ERP、设备状态在台账、维修手册在知识库。Agent 如果只靠 prompt 或模型记忆回答，很快会遇到两个问题：**资料可能过期，动作没有边界**。

---

## 二、普通函数为什么不能直接接业务（原理本质）

采购场景里，工程师先写一个合同查询函数：

```python
def search_contract(supplier_id, material_id) -> str:
    ...
    return "合同有效，供应商可供应。"  # 自然语言字符串
```

这段代码"能跑"但"**说不清**"——没有合同编号、版本、来源、权限、任务关联。模型可以把"合同有效"写进建议，但审批人看不到原始依据，事后也难确认查到的是哪份合同。

**核心问题**：函数返回的是自然语言字符串。**模型可以复述结果，但不能替代原始依据。**

普通函数接入业务前要补的信息：

| 缺失 | 后果 |
|---|---|
| 工具身份 | 改名/迁移后历史任务难解释 |
| 输入输出结构 | 不同团队格式不同，模型只能猜 |
| 权限范围 | 低权限任务读到敏感条款 |
| 来源身份 | 审批人无法回到原始合同 |
| 调用记录 | 不知道谁调用过工具 |
| 失败语义 | 网络错/权限拒/无记录混成一种 |

**第一步改进：让工具返回结构化结果**（摘要可以有，但不能只有摘要）：

```python
return {
    "contract_id": "CON-2026-ACME-MOTOR42",
    "status": "active",           # 固定值，不靠猜自然语言
    "version": "v3",
    "source_uri": "contract://SUP-ACME/MOTOR-42/v3",
    "permission_tags": ["tenant:hy-equipment", "role:buyer"],
    "summary": "合同有效，单价2850元。",  # 给人看，但不是唯一依据
}
```

---

## 三、用 Schema 固定工具输入输出（具体怎么做）

工具能被调用 ≠ 字段可靠。今天返回 `price`，明天 `unit_price`；今天 `active`，明天"有效"。模型也许能猜，业务系统不能猜。

```python
class ContractQuery(BaseModel):
    supplier_id: str = Field(min_length=1)
    material_id: str = Field(min_length=1)
    tenant_id: str = Field(min_length=1)   # 租户单独放，避免跨租户读材料

class ContractToolResult(BaseModel):
    contract_id: str
    status: Literal["active", "expired", "not_found"]
    unit_price: float | None = None
    version: str
    source_uri: str
    permission_tags: list[str]
    summary: str
```

工具入口先校验输入、再固定输出。**关键习惯**：底层系统可以变，但 MCP 工具对外暴露的对象应该尽量固定。字段固定后，模型、运行时、审批页、测试样例才能共用同一套含义。

> **Schema 不只是给模型看的**：它同时服务客户端、模型、运行时、测试、审计。不要只把 Schema 写在文档里，最好从代码对象导出并绑定工具版本。

---

## 四、工具结果证据化：ToolResult → EvidenceRef（本章最漂亮的思想）

工具返回结果后不能直接进审批，要先转成第 2 章的 EvidenceRef。两个对象的职责差异是关键：

| 对象 | 内容 | 进入哪里 |
|---|---|---|
| ToolResult | 工具原始返回、错误码、结构化字段 | 运行时临时状态、调试记录 |
| EvidenceRef | 来源系统、版本、摘要、回跳 URI、权限标签 | BusinessPatch、审批页、任务记录 |

转换后，审批页看到的就不是"模型的一句话"，而是一条能回到原始材料的依据：

> 不是"模型认为合同有效"，而是"ContractHub 中 CON-2026-ACME-MOTOR42 v3 显示合同有效，可通过 source_uri 回跳原文"。

**分工要清楚**：工具把外部事实带回来，模型解释事实、生成建议，AgentOS 保存来源、检查权限、生成变更单、进入审批、留下记录。三者各做各的，争议时才能说得清。

> **模型可以负责解释这条依据，但不能替代这条依据。**

---

## 五、工具调试：先看工具，再接模型

工具写好不要马上让模型自己选工具，先单独调试：

1. 发现工具（工具名、描述、参数能否被 Client 看到）；
2. 固定调用（固定参数后返回字段是否固定）；
3. 转成证据（来源、版本、权限标签能否进 EvidenceRef）。

> **很多工具问题会被模型回答掩盖**：工具返回字段缺失，模型可能仍写出一段通顺摘要；工具返回权限错误，模型可能解释成"没找到合同"。所以调试阶段要直接看工具结果，不要只看最终回复。

---

## 六、授权、记录与工具目录

**调用前检查 5 件事**：当前用户是否有角色、Agent 是否绑定工具、任务是否允许访问资源、租户是否在工具允许范围、工具风险是否需要人工确认。

> MCP 让工具可被发现，但"被发现"≠"当前任务能调用"。采购 Agent 能看到 `erp.purchase.write`，不代表当前用户/租户/审批状态都允许调用它。

**工具目录**：企业里多个团队维护工具，没有统一目录很快会重复、无人负责、版本混乱。目录至少要登记：工具身份与版本、责任团队、风险等级、输入输出契约、授权与记录策略。

> **工具升级不能只覆盖旧函数**：`contract.retrieve:v1` 只返回状态和单价，`v2` 增加付款条款。旧任务可能仍依赖 v1 字段，所以目录要保留版本，历史任务也要知道当时调用的是哪一版。

**完整伪代码（工具安全调用流程）**：

```
# ❌ 反面：普通函数直接给 Agent 用
function 反面():
    return "合同有效，供应商可供应。"     # 自然语言，说不清来源/版本/权限

# ✅ 正确：MCP 工具 + 治理（授权 → 调用 → 证据化 → 记录）
function 正确(user, tenant, task):
    # ① 查目录：工具身份和版本
    tool = 工具目录.查("contract.retrieve", version="v1")
    if tool 不存在: return 失败("工具未登记")

    # ② 查权限：5 件事
    if 用户无角色 or Agent未绑定工具 or 任务无权访问 or 租户超范围 or 需人工确认:
        return 阻断("权限不足")

    # ③ 调用工具 + Schema 校验输入输出
    input = ContractQuery.model_validate({supplier_id, material_id, tenant_id})
    raw = tool.执行(input)                      # 底层系统可换
    result = ContractToolResult.model_validate(raw)  # 固定输出结构

    # ④ 工具结果证据化：ToolResult → EvidenceRef（字段对齐第2章权威定义）
    evidence = EvidenceRef(
        evidence_id=f"ev_contract_{result.contract_id}",
        source_system="ContractHub",
        source_type="contract",
        summary=result.summary,
        source_uri=result.source_uri,
        version=result.version,
        permission_tags=result.permission_tags,
    )

    # ⑤ 记录调用（谁、什么任务、哪个工具、哪一版、输入输出摘要）
    记录调用(task, tool.id, tool.version, 输入摘要, 输出摘要)

    return evidence    # 返回证据引用，不是自然语言复述
```

> 看这个伪代码能抓住工具治理的本质：**"被发现"≠"能调用"**——要先查目录、查权限，调用后固定输出结构、证据化、留记录。审批人最终拿到的是能回跳原文的 EvidenceRef，不是模型复述。

---

## 七、前沿对照（2026 现状）

MCP 是 2026 年变化最快、也最重要的 Agent 基础设施：

| 本书 MCP | 2026 对应 |
|---|---|
| MCP 三个角色 + 三类能力 | **MCP 已成事实标准**——OpenAI Agents SDK、Microsoft Agent Framework、Claude、各家 Agent 框架都内置 MCP 集成 |
| FastMCP 写 Server | FastMCP 是主流 Python 写法；远程场景官方推荐 **Streamable HTTP** transport（SSE 已标记 deprecated），stdio 仍是本地主流 |
| 工具目录/治理 | 企业级的 **MCP 网关/目录**（工具白名单、权限、审计）正在成为标配 |
| 工具授权 | **Human-in-the-loop**（工具执行前确认）是各框架（OpenAI Guardrail、CrewAI HITL trigger）的通用能力 |

**关键趋势**：MCP 从"协议"演变成"**工具治理层**"——不只是让工具能被调用，更要管"谁能调、调了什么、结果能不能追溯"。这正是本书第 5 章讲的企业级治理，2026 年已经从自研变成框架内置。

---

## 八、面试怎么答

**Q1：MCP 的 Tool、Resource、Prompt 有什么区别？**

> Tool 是可调用能力（查询/动作），Resource 是可读取材料（合同正文、手册），Prompt 是可复用提示模板。一句话：要"做一次查询或动作"用 Tool，要"读一份材料"用 Resource，要"复用一段写法"用 Prompt。不要把所有东西都包成 Tool——读合同和创建采购单不是一类事。

**Q2：工具结果为什么不能直接进审批，要先转成 EvidenceRef？**

> 因为 ToolResult 是工具的原始返回（含错误码、执行状态），而 EvidenceRef 是"任务当时引用了哪份依据"（来源、版本、回跳 URI、权限标签）。审批人看的应该是能回到原始材料的证据，而不是模型复述或工具原始输出。这是"工具结果证据化"的核心。

**Q3：MCP 工具"能被发现"和"能被调用"是一回事吗？**

> 不是。MCP 让工具能被发现（列在目录里），但**被发现 ≠ 能调用**——调用前还要检查：用户是否有角色、Agent 是否绑定工具、任务是否允许访问资源、租户是否在允许范围、工具风险是否需要人工确认。只读工具查权限，写工具还要查审批和幂等。

**Q4：MCP 的 Host / Client / Server 三个角色是什么？**

> Host 是用户使用的应用（工作台、Agent 运行时），Client 是 Host 里连接某个 MCP Server 的连接器，Server 是真正提供工具/资源/提示模板的服务。类比：Host 是办事大厅，Client 是取号转接窗口，Server 是后面真正办业务的具体窗口。

---

## 本章小结

1. Tool（查询/动作）、Resource（材料）、Prompt（模板）要分清。
2. 工具结果不能只是一段自然语言，要有结构化字段、来源、版本、权限标签。
3. 工具接入业务前要过授权、记录、结果转换，可作为依据的结果纳入 EvidenceRef。


---

## 阅读导航与关联

- [AgentOS 阅读目录](/agent/agentos-index)
