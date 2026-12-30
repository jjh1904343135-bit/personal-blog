---
title: 第 2 章：业务变更单与 Pydantic 对象契约
description: 用 Pydantic 把自然语言建议变成可以校验的业务对象。
date: 2026-12-30
category: Agent
tags:
  - agentos
  - pydantic
  - 对象契约
  - businesspatch
readingTime: 约 15 分钟
---

# 第 2 章：业务变更单与 Pydantic 对象契约

> 出处：*企业级 AgentOS 架构设计与工程实践* 第 2 章，书 p32–50

---

## 这一章要回答什么问题

第 1 章留下了一个关键结论：**"能跑通" ≠ "能接业务系统"**，并指出了第一个缺口——"没有结构化输出，只能靠字符串判断是否创建采购单"。

这一章就来补这个缺口。它要回答的问题是：

> 模型给出一段自然语言建议（"建议创建采购申请：MOTOR-42 补货 10 台"），怎么把它变成**一张可以检查、可以审批、可以写回、可以复盘的业务变更单**？

这个问题的本质，是把"模型说了什么"变成"**字段里到底写了什么**"。

**为什么这一章必须先讲**（这是全书技术顺序的关键）：因为后面所有的框架——LangGraph 状态图、LiteLLM 网关、MCP 工具、OPA 策略、审计——**全都要引用同一个业务对象**。如果对象没定义清楚，后面每个环节都得自己猜字段，系统就散了。所以先立对象，再谈流程。

---

## 1. 自然语言建议为什么不能直接写回

第 1 章 Agent 输出的是一句话：

> 建议创建采购申请：MOTOR-42 补货 10 台，风险等级 high。

这句话人能读懂，但程序很难安全执行。问题有三层：

**第一，没说要改什么。** 这句话没说要写哪个系统（ERP？OA？采购中台？），没说要改哪个对象（创建申请？修改已有申请？只生成草稿？）。物料、供应商、数量、预算负责人、合同版本、风险来源全混在一句话里，审批人复核起来很费劲。

**第二，文本不固定。** 同样的业务含义，模型可能写成：

- "建议创建采购申请"
- "可以发起补货流程"
- "请采购经理尽快处理"

如果代码靠 `if "创建采购申请" in answer` 判断动作，就等于把写回开关放在一段会变化的文本上——模型换个说法系统就漏执行，误写关键词系统就多执行。

**第三，缺关键字段。** 一张真正能写回的单据，至少要能回答这些问题：

| 缺失项 | 造成的问题 |
|---|---|
| 目标系统 | 不知道写 ERP、CRM、OA 还是工单系统 |
| 目标对象 | 不知道创建/修改/关闭哪个对象 |
| 变更内容 | 审批人无法确认具体改什么 |
| 证据引用 | 复核时找不到依据来源 |
| 风险等级 | 策略系统无法判断是否审批 |
| 幂等键 | 写回超时后可能重复执行 |
| 状态 | 无法区分草稿/待审批/已写回/失败 |

> **核心结论**：企业系统真正需要的，不是一句"建议怎么做"，而是一张**可以检查、可以审批、可以写回、可以复盘的业务变更单**。模型可以起草，人和策略系统审查，写回适配器按它执行。

---

## 2. Pydantic 在本书中的位置

Pydantic 的作用一句话：**用 Python 类型定义清晰的对象，并在对象创建时完成校验。**

它解决的是"模型输出、工具返回、业务字段如何变成可检查对象"的问题。但要注意它的边界——**它不替代数据库、审批系统、工作流引擎**，只是先把数据规则立起来，让后面的 LangGraph、OPA、工具写回都能引用同一份单据。

如果之前只写过 dict，可以把 Pydantic 理解成"**带规则的对象模板**"。dict 也能存数据，但默认不检查：

- 字段是否缺失？
- 值类型是否正确？
- 是否混入了无效字段？

Pydantic 会在数据进入系统前把这些规则执行到位。对个人脚本来说这似乎"烦琐"，但**对企业级 Agent 来说，这正是可靠性的起点**——因为一旦字段错了、漏了、多了，写回 ERP 时就是真实业务事故。

初学先记三个关键词：**定义、校验、复用**。

- **定义**：用 `BaseModel` 和 `Field` 把对象写清楚；
- **校验**：用 `model_validate()` 在数据进入系统时先做检查；
- **复用**：把同一个对象给模型输出、工具输入、审批页面、审计日志共用。

---

## 3. 三个关键约束：可靠性从这里开始

以一个最小库存对象为例：

```python
class InventorySnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")
    material_id: str = Field(min_length=1, description="物料编码")
    available: int = Field(ge=0, description="当前可用库存")
    safety_stock: int = Field(ge=0, description="安全库存")
    source_system: str = Field(min_length=1, description="来源系统")
```

这里有三类约束，分别防三种错误：

1. **`extra="forbid"`**：不允许额外字段。模型或工具多传了不认识的字段，直接拒绝。**为什么重要**：如果模型或工具偷偷塞进一个 `approval_token` 之类的敏感字段，不禁止的话它就会混进对象里，后面可能被误用。

2. **`min_length=1`**：字符串不能为空。**为什么重要**：物料编码为空，写回 ERP 时就是一张没有物料号的废单。

3. **`ge=0`（大于等于 0）**：库存不能是负数。**为什么重要**：负库存是数据错误，但它能通过"看起来有值"的检查，只有约束能拦住。

> 一个容易被忽略的点：`description` 不只给人看，也会进入 JSON Schema，后面用于工具说明、前端页面、模型结构化输出。**写清楚 description 是一次投资，后面多方受益。**

**校验失败要看三件事**：哪个字段出错、为什么出错、下一步该让谁修正。不要把整段异常堆栈直接展示给业务人员。

```python
try:
    InventorySnapshot.model_validate(bad_input)
except ValidationError as exc:
    for error in exc.errors():
        print(error["loc"], error["msg"])  # 字段位置 + 原因
```

---

## 4. AgentOS 的三个基础对象

### 4.1 EvidenceRef（证据引用）：回答"依据是什么"

MOTOR-42 的采购建议不能只靠一句"库存不足"。审批人需要知道：依据来自哪里、什么类型、能不能被当前用户查看。

```python
class EvidenceRef(BaseModel):
    model_config = ConfigDict(extra="forbid")
    evidence_id: str = Field(min_length=1, description="证据ID")
    source_system: str = Field(min_length=1, description="来源系统")
    source_type: Literal["inventory","contract","budget","document","metric"] = Field(description="证据类型")
    summary: str = Field(min_length=1, description="证据摘要")
    source_uri: str = Field(min_length=1, description="原文回跳地址")
    version: str = Field(min_length=1, description="资料版本")
    permission_tags: list[str] = Field(default_factory=list, description="权限标签")
```

> 注意：`source_uri`（回跳地址）和 `version`（版本）是本章**权威定义**里新增的关键字段。为什么必须有它们？因为审批人复核依据时，要能**跳回原文**、知道**是哪一版**——只有 `summary`（摘要）是远远不够的，摘要不能替代原始材料。这两个字段在第 5、6 章的证据化代码里会反复用到，是 EvidenceRef 的"可追溯"基础。

三个关键设计：

- `source_type` 用 `Literal` 限制固定类型——证据只能是"库存、合同、预算、文档、指标"之一，不能是任意字符串。**为什么**：策略系统后面要根据证据类型做判断（比如"缺合同证据就拒绝"），类型不固定就没法判断。
- `permission_tags` 表达权限边界——合同、预算这类资料不一定人人能看。**为什么**：企业系统里，低权限用户不能通过 Agent 间接看到敏感材料。
- `default_factory=list`：为每个对象创建**自己的**列表，避免多个对象共用同一个默认列表的坑（Python 的经典陷阱）。

### 4.2 PurchaseRequestChange（采购变更负载）：回答"改什么"

```python
class PurchaseRequestChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    material_id: str = Field(min_length=1, description="物料编码")
    supplier_id: str = Field(min_length=1, description="供应商编码")
    quantity: int = Field(gt=0, le=1000, description="采购数量")  # 0 < qty <= 1000
    unit_price: float = Field(gt=0, description="合同单价")       # 单价为正
    budget_owner: str = Field(min_length=1, description="预算负责人")
```

> 注意：这里补上了 `material_id` 和 `supplier_id`，和第 1 章的 `PurchaseRequest` 对齐——变更单要能说清"买什么物料、向哪个供应商买"。第 1 章事故里"两张重复采购单"的物料、供应商、数量都一致，正是因为变更单必须携带这几个业务字段，幂等键才能从它们派生。

**这里有一个重要的边界认知**：字段校验只能检查"形状"，**不能判断供应商是否真实存在、合同是否仍然有效**。后者需要业务规则（第 7 章 OPA 的策略、业务目录查询）参与。Pydantic 只保证"数量是正数、单价是正数"，不保证"这个供应商靠谱"。

### 4.3 BusinessPatch（业务变更单）：核心对象

这是本章最重要的对象。它承载模型提出的业务变更建议，**而不是模型的自然语言回答**。

先定义枚举（把"固定取值"显式化）：

```python
class Operation(str, Enum):
    create = "create"; update = "update"; close = "close"

class RiskLevel(str, Enum):
    low = "low"; medium = "medium"; high = "high"

class PatchStatus(str, Enum):
    drafted = "drafted"; pending_approval = "pending_approval"
    approved = "approved"; rejected = "rejected"
    written = "written"; failed = "failed"
```

**为什么用枚举而不是字符串？** 因为枚举把"操作类型""风险等级""状态"这些字段的合法取值**固定**了下来。如果直接用字符串，有人写 "create"、有人写 "新建"、有人写 "Create"，策略系统就没法可靠判断。枚举让后面所有环节（路由、审批、测试样本）都用同一套固定值。

再组装 BusinessPatch：

```python
class BusinessPatch(BaseModel):
    patch_id: str
    task_id: str | None = None
    target_system: str          # ERP / CRM / OA
    target_object: str          # purchase_request
    operation: Operation        # create / update / close
    proposed_change: PurchaseRequestChange
    evidence_refs: list[EvidenceRef] = Field(min_length=1)  # 至少一条证据
    risk_level: RiskLevel
    approval_required: bool
    idempotency_key: str = Field(min_length=8)  # 业务幂等键
    status: PatchStatus = PatchStatus.drafted
    schema_version: str = "business_patch.v1"
```

**几个关键字段的工程含义**（这是容易被忽略、但决定成败的细节）：

| 字段 | 接入业务系统时要注意 |
|---|---|
| `patch_id` | 不能每次恢复都重新生成（要能串起审批和写回） |
| `target_system` | 与工具权限和系统目录一致 |
| `proposed_change` | 不要只放自然语言摘要 |
| `evidence_refs` | 至少一条证据，保留来源、类型、权限标签 |
| `approval_required` | **应由策略计算，不应完全相信模型自报** |
| `idempotency_key` | 绑定业务意图，不应是随机请求 ID |
| `schema_version` | 用于解释历史记录、兼容旧样本 |

> 特别看 `approval_required` 这一条：**不能让模型自己说"这不需要审批"**。因为模型可能为了"完成任务"而故意把审批标成 False。这个字段应该由第 7 章的 OPA 策略根据风险等级、金额、供应商资质等**计算**出来。这是"模型给建议、规则做决定"这一原则的体现。

一个典型幂等键：`purchase:MOTOR-42:SUP-ACME:20260601`——绑定物料、供应商、业务日期，防止重复创建采购单。

---

## 5. 格式正确 ≠ 业务正确（本章最重要的区分）

这是本章最有价值的一个思想。Pydantic 能保证对象**形状**正确，但**不能保证业务含义**正确。

一个 BusinessPatch 可能通过所有格式校验，却仍然：

- 把 `supplier_id` 填成了物料编码；
- 把采购数量填到历史异常值以上；
- 使用了没有有效合同的供应商。

这类错误**不是 JSON Schema 能解决的**，需要业务目录和语义校验规则参与。

所以本书把校验分成两层：

| 校验层 | 回答的问题 | 能发现 | 发现不了 |
|---|---|---|---|
| **对象契约校验** | 字段是否存在、类型是否正确、枚举是否合法 | 字段缺失、枚举错、数量为 0、证据为空 | 供应商是否真实存在 |
| **业务语义校验** | 字段指向的实体是否存在、关系是否成立 | 物料目录、合同上限、预算余额 | 审批人是否同意 |

> **关键原则：不要把语义校验塞进提示词。** 提示词可以提醒模型"供应商编码必须来自供应商目录"，但**不能替代目录查询**。只要模型可能编造或混淆字段，就必须在写回前用确定性规则重新检查。

这句话背后的逻辑是：**模型输出有不确定性，而业务规则必须确定**。模型可以起草字段，但字段是否指向真实业务实体，要由业务系统和规则判断。把不确定性压到可检查范围内——这正是 AgentOS 的核心思想。

语义校验应写在**对象校验之后、策略审批之前**，可访问主数据、合同目录、预算服务、历史统计、租户权限。

---

## 6. JSON Schema：让多方读同一张单

`model_json_schema()` 把对象导出成 JSON Schema。这一张 Schema，供五方共用：

1. **模型**生成结构化输出（按 Schema 填字段，而非自由生成文本）；
2. **工具/写回适配器**检查输入；
3. **策略系统**读取同一组字段；
4. **审批页面**展示"目标系统、目标对象、拟变更字段、证据、风险等级"；
5. **审计系统**按同一套字段解释历史事件。

> **Schema 不是审批规则本身**——它说明字段结构，不能判断采购是否合理。是否审批、谁来批、预算够不够，仍由策略系统和人工流程决定。

---

## 7. MOTOR-42 写回前的完整对象关系

把对象放回场景，链路就清晰了：

| MOTOR-42 流程内容 | AgentOS 对象 | 意义 |
|---|---|---|
| 库存低于安全线 | EvidenceRef | 补货建议的库存依据 |
| 合同仍在有效期 | EvidenceRef | 供应商和价格依据 |
| 预算可用 | EvidenceRef | 资金占用依据 |
| 创建采购申请草案 | BusinessPatch | 让审批人看到具体变更字段 |
| 高风险采购审批 | ApprovalRequest | 把业务责任落到审批对象 |
| 审批通过授权 | ApprovalGrant | 给写回工具一个短期授权 |
| ERP 写回结果 | WriteBackResult | 区分成功、超时、冲突、拒绝 |
| 事故复盘记录 | AuditEvent | 记录主体、动作、资源、证据 |

> **一句关键的话**：审批人不应审批一段模型摘要，而应审批一张具体业务变更单。审批页至少展示：目标系统、目标对象、拟变更字段、证据摘要、风险等级、幂等键。这样事后才能追溯"当时批准的是哪一项业务动作"。

**完整伪代码（从自然语言到业务对象的转换流程）**：

```
# ❌ 反面：自然语言直接写回
function 反面(raw_text):
    answer = 模型("建议创建采购申请：MOTOR-42 补货 10 台")
    if "创建采购申请" in answer:        # 字符串判断 → 不可靠
        写ERP(answer)                  # 拿一段话去写库 → 说不清
    return

# ✅ 正确：自然语言 → Pydantic 对象 → 校验 → 复用
function 正确(raw_text):
    # ① 模型生成结构化字段（按 Schema，不是自由文本）
    raw = 模型生成字段(raw_text)          # {material_id, supplier_id, quantity, ...}

    # ② 对象契约校验（Pydantic）：字段在不在、类型对不对、枚举合法吗
    try:
        patch = BusinessPatch.model_validate(raw)   # extra="forbid"、ge/gt、min_length
    except ValidationError as e:
        return 记录失败(e)               # 哪个字段错、为什么错、谁修正

    # ③ 业务语义校验（写回前，用确定性规则，不塞提示词）
    #    注意：supplier_id 在 proposed_change 里；合同证据在 evidence_refs 里
    if 供应商不在目录(patch.proposed_change.supplier_id):
        return 阻断("供应商不存在")
    if 合同证据已过期(patch.evidence_refs 中的合同类证据):
        return 阻断("合同无效")

    # ④ 复用：同一份对象给策略、审批、写回、审计
    策略判断(patch)                      # OPA 用同一组字段
    审批(patch)                          # 审批页展示同一组字段
    写回ERP(patch)                       # 写回适配器按字段执行
    审计(patch)                          # 按同一套字段解释历史
    return
```

> 对比：反面拿一段自然语言去写库，正确做法把"模型说了什么"先变成"字段里写了什么"（校验通过后），再让策略、审批、写回、审计共用**同一份对象**。这就是 Pydantic 对象契约的意义。

---

## 8. 前沿对照（2026 现状）

Pydantic 的"对象契约"思想，2026 年已经和模型的结构化输出能力深度融合：

| 本书 Pydantic | 2026 对应 |
|---|---|
| 定义 BaseModel + 校验 | **Pydantic v2** 的 `TypeAdapter`、`json_schema_extra`；模型框架直接用 Pydantic 模型做 **structured output**（OpenAI function calling、Claude tool use 都支持 JSON Schema 约束） |
| model_json_schema 导出 Schema | 框架自动从 Pydantic 模型生成 **JSON Schema** 喂给模型，让模型"按字段填"而非"自由生成" |
| 与 dict 的区别 | 横向对比还有 **dataclass**（无校验）、**TypedDict**（仅类型提示）、**手写 JSON Schema**（易出错）——Pydantic 的独特价值是"类型 + 校验 + Schema 导出"三合一 |

**关键趋势**：2026 年"结构化输出"已从"让模型返回 JSON 字符串再手动解析"变成"**用 Pydantic 模型直接约束模型输出**"——模型生成时就按 Schema 填字段，出错由框架校验兜底。这就是本书第 2 章"对象契约"思想的前沿落地：**把"模型说了什么"变成"字段里写了什么"，并且从生成端就开始约束**。

---

## 9. 面试怎么答

**Q1：为什么 Agent 输出要用 Pydantic，而不是让模型返回 JSON 字符串？**

> 因为要**校验 + 复用**。JSON 字符串只是文本，没有类型/范围/枚举约束；Pydantic 在数据进系统前就检查字段缺失、类型、越界、多余字段，并导出一份 JSON Schema 给模型、工具、审批页、审计共用。本质是把"模型说了什么"变成"字段里到底写了什么"。

**Q2：格式校验和业务校验的区别？（高频）**

> 格式校验（Pydantic）回答"字段在不在、类型对不对、枚举合法吗"；业务校验回答"字段指向的实体存在吗、关系成立吗"（如供应商是否在目录、合同是否有效）。两者都要在写回前完成，且**业务校验不能用提示词替代**——因为模型输出有不确定性，业务规则必须确定。

**Q3：为什么 `extra="forbid"` 重要？**

> 因为模型/工具可能返回额外字段（如敏感信息、幻觉字段），不禁止的话会混进对象、被后面误用。`extra="forbid"` 让 Pydantic 直接拒绝多余字段，把数据控制在"契约内"。

---

## 本章小结

1. **Pydantic 三关键词**：定义（BaseModel/Field）、校验（model_validate）、复用（一处定义多方使用）。
2. **三个约束是可靠性起点**：`extra="forbid"`、`ge/gt`（范围）、`min_length`（非空）。
3. **三个对象**：EvidenceRef（依据）、PurchaseRequestChange（改什么）、BusinessPatch（完整变更单）。
4. **格式正确 ≠ 业务正确**：对象契约校验 + 业务语义校验两层，语义校验不能塞进提示词。
5. **JSON Schema 让模型、工具、策略、审批、审计读同一张单**。

> 下一章（第 3 章 LangGraph）回答：对象定义清楚了，但"任务怎么一步一步执行、中途怎么暂停恢复"还没解决。BusinessPatch 会成为状态图中的核心对象，ValidationError 变成路由依据，ApprovalRequest 进入人工审批节点。


---

## 阅读导航与关联

- [AgentOS 阅读目录](/agent/agentos-index)
