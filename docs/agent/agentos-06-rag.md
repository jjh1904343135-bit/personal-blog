---
title: 第 6 章：LlamaIndex 与 RAG —— 让资料变成可检查依据
description: 第 5 章解决了"工具怎样被调用"。但工具或知识库把资料取回来以后，系统还不能马上把资料送进模型。
date: 2026-12-30
category: Agent
tags:
  - agentos
  - rag
  - llamaindex
  - 证据
  - evidencered
  - 面试
readingTime: 约 7 分钟
---

# 第 6 章：LlamaIndex 与 RAG —— 让资料变成可检查依据

> 出处：*企业级 AgentOS 架构设计与工程实践* 第 6 章，书 p112–131
> RAG 基础（朴素 RAG、向量相似度、混合检索、Rerank、Self-RAG、GraphRAG）见 `../4.3-RAG.md`，本章只精讲**企业级证据管理的新内容**。

---

## 一、这一章要解决什么问题（上下文）

第 5 章解决了"工具怎样被调用"。但**工具或知识库把资料取回来以后，系统还不能马上把资料送进模型**。

这一章回答：

> 企业场景里，资料本身也需要被检查——**它来自哪里、是哪一版、谁有权限看、能否跳转回原文、能否支撑后面的业务建议**。

**本章核心（一句话）**：不是"检索更快"，而是"**让每个回答都能说清依据是什么**"。

---

## 二、朴素做法的问题：整份文档塞进 prompt（原理本质）

```python
manual_text = load_text("manual-HY-CNC-900.txt")
answer = litellm.completion(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": f"根据维修手册回答问题。\n手册：{manual_text}\n问题：{question}"}],
)
```

问题很明显：文档太长、版本不清、权限不清、回答看不出依据了哪一段。

**RAG 的 4 步 + 企业注意点**：

| 步骤 | 朴素理解 | 企业注意 |
|---|---|---|
| 加载资料 | 把手册/合同变成框架可处理对象 | 记录来源、版本、权限 |
| 建立索引 | 让资料可检索 | 按租户、版本、业务范围管理 |
| 检索片段 | 根据问题找相关内容 | **先过滤权限，再召回** |
| 生成回答 | 模型基于片段回答 | 保留引用，必要时转 EvidenceRef |

> 一个"资料管理员"类比：资料管理员先找出最相关的几页，再交给助手写答案。RAG 就是自动化这个过程，但**企业版还要求资料管理员同时检查这几页的版本和权限**。

---

## 三、metadata：证据身份不能丢（本章命门）

企业资料最怕"看起来相关，但身份不清"——手册是新版还是旧版？合同是否有效？角色能否看？

基础 metadata 字段：

| 字段 | 为什么重要 |
|---|---|
| doc_id | 去重、引用、查历史 |
| version | 防止用旧手册、旧合同 |
| source_system | 区分知识库/ERP/合同系统 |
| source_uri | 让人能点击跳转原文核对 |
| permission_tags | 决定谁能用这段资料 |
| effective_from | 排除未生效或已废止内容 |

> **为什么 metadata 在企业 RAG 里是命门？** 因为企业最怕的不是"检索不准"，而是"**检索到了错误的资料还当成依据**"。一份旧版手册、一份过期合同、一条没权限的记录，一旦被模型引用，就会产生错误决策。metadata 就是给每份资料打上"身份牌"，让系统能判断"这份能不能用"。

---

## 四、Node 切片：内容可以切开，身份不能切丢

文档进索引前会切成小片段（Node）。**切片原则**：内容可以切开，身份不能切丢——Node 里不仅要有文本，还要继承 doc_id、version、source_uri、权限标签。

**为什么身份不能切丢？** 如果 Node 只有文本、没有来源，检索命中了片段却没法说明它来自哪里——审批人没法核对，审计也没法追溯。

不同资料的切片建议：

| 资料 | 建议做法 | 容易出错处 |
|---|---|---|
| 维修手册 | 按标题和操作步骤 | 不要把安全提示和操作步骤分开 |
| 故障码表 | 按故障码或整张表 | 必须保留列名、单位、型号 |
| 合同文件 | 按条款编号 | 合同主体、版本、有效期不能丢 |
| 制度文件 | 按章节和条款 | 废止条款不能继续召回 |
| 报价单 | 按物料、供应商、时间 | 金额、币种、税率、单位要绑定 |

---

## 五、source_nodes → EvidenceRef（检索结果证据化）

只要回答会影响维修、采购、合同或客户承诺，就应该把用到的 Node 转成 EvidenceRef。

转换时**缺关键字段就报错，而不是偷偷补假来源**：

```python
def node_to_evidence(node):
    meta = node.metadata
    required = ["doc_id", "source_system", "source_uri", "version"]
    missing = [name for name in required if not meta.get(name)]
    if missing:
        raise ValueError(f"node metadata missing: {missing}")
    return EvidenceRef(
        evidence_id=meta.get("chunk_id", meta["doc_id"]),
        source_system=meta["source_system"],
        source_type=meta.get("source_type", "document"),  # 对齐第2章必填字段
        source_uri=meta["source_uri"],
        version=meta["version"],
        summary=node.get_content()[:120],
        permission_tags=meta.get("permission_tags", []),
    )
```

> **为什么缺来源就停下来，而不是补一个假来源？** 因为一个看似完整的假引用，比一个明确的"缺来源"错误更危险——审批人会以为有依据，实际上没有。

三种常见处理结果：

| 场景 | 表现 | 建议动作 |
|---|---|---|
| 字段完整 | 有 doc_id、版本、回跳、权限 | 转 EvidenceRef |
| 来源缺失 | 没有 source_uri 或版本 | **暂停，提示补来源** |
| 权限不匹配 | 当前角色不能读 | **不进入模型上下文** |

---

## 六、完整伪代码：企业 RAG 证据化流程

把上面几节串成一个能看懂的流程（伪代码，重在理解流程，不是生产实现）：

```
# 企业 RAG 的完整链路
function 企业RAG(question, user):
    # 1. 加载 + 建索引（离线做一次，带上身份 metadata）
    docs = 加载文档()
    for doc in docs:
        doc.metadata = {doc_id, version, source_system, source_uri, permission_tags}
    index = 建索引(docs)

    # 2. 检索（在线做，检索时就带上权限过滤，而不是召回后再过滤）
    candidates = 检索(index, question, 权限过滤=user.role)   # 索引层预过滤，只召回有权限的片段
    if candidates 为空:
        return 暂停("无权限访问相关资料")

    # 3. 低置信度检查
    if 置信度(candidates) < 阈值:
        return 暂停("检索依据不足，需补充资料")   # 不硬编

    # 4. 证据化：片段 → EvidenceRef
    evidence_list = []
    for node in candidates:
        if node 缺 doc_id / version / source_uri:
            return 暂停("来源缺失，无法形成可靠依据")  # 缺来源就停，不补假来源
        evidence_list.append(转EvidenceRef(node))

    # 5. 让模型基于证据回答，并保留引用
    answer = 模型回答(question, candidates)          # 模型只解释证据
    return {answer, evidence_list}               # 回答 + 可回跳的证据
```

这个伪代码串起了本章所有的关键点：**身份 metadata → 先过滤权限 → 低置信度暂停 → 证据化 → 回答带引用**。对比朴素 RAG（`塞全文 → 模型回答`），区别一目了然。

---

## 七、检索链路：权限过滤、混合检索、低置信度暂停

1. **先过滤权限，再检索**——不能先检索出结果再判断权限，那样低权限用户可能通过检索命中看到敏感片段。
2. **混合检索**（向量 + 关键词）——企业资料常含精确术语、物料编码、合同编号，纯向量会漏。
3. **低置信度时暂停**——检索结果置信度低时，**不让模型编一个结论**，而是暂停、提示补充资料。

> 第三点是企业 RAG 和普通 RAG 的关键区别：普通 RAG 的模型"尽力回答"，企业 RAG 的模型在依据不足时必须"停下来要材料"，而不是硬编。

---

## 八、前沿对照（2026 现状）

RAG 是 2026 年演进最快的领域之一，本书的"证据管理"思想已融入主流方案：

| 本书 RAG 证据管理 | 2026 对应 |
|---|---|
| 混合检索 | **Hybrid Search** 已是 RAG 标配（向量 + BM25/关键词） |
| 低置信度暂停 | **RAG 的"检索质量阈值 + 拒答"** 是生产级必做 |
| metadata 版本/权限 | **权限过滤（access control）+ 版本管理** 在企业 RAG 里是硬需求 |
| EvidenceRef 证据引用 | 各框架的 **citation/attribution**（引用溯源）能力 |
| 结构化数据查询 | **Text-to-SQL / 指标目录 / 语义层**（semantic layer） |

**关键趋势**：RAG 从"能检索"进化到"**可追溯、可审计**"——每个回答必须能回到来源、版本、权限。这正是本书第 6 章的核心，2026 年已是企业 RAG 的底线要求。

---

## 九、面试怎么答

**Q1：企业 RAG 和普通 RAG 有什么区别？**

> 普通 RAG 关注"检索准不准"；企业 RAG 关注"**每个回答能不能说清依据**"。企业场景要求：metadata 身份不能丢（doc_id、version、source_uri、权限标签）、切片时身份跟着走、检索前先过滤权限、低置信度时暂停而非硬编、结果要能转成可审计的 EvidenceRef。

**Q2：检索结果低置信度时怎么办？**

> 不让模型编一个结论，而是暂停、提示补充资料。因为企业场景里"编一个看似合理的答案"比"明确说缺依据"危害大得多——审批人会被误导。

**Q3：为什么 metadata 是企业 RAG 的"命门"？（高频）**

> 因为企业最怕的不是"检索不准"，而是"检索到错误资料还当成依据"。一份旧版手册、过期合同、无权限的记录，一旦被模型引用就会产生错误决策。metadata（doc_id、version、source_uri、权限标签）就是给资料打"身份牌"，让系统判断"这份能不能用"。

**Q4：切片（chunk）时要注意什么？**

> **内容可以切开，身份不能切丢**——每个片段（Node）要继承文档的 doc_id、version、source_uri、权限标签。否则检索命中了片段，却说不清它来自哪、是不是旧版、有没有权限。不同类型的资料切片方式不同（合同按条款、手册按操作步骤），但身份字段都要保留。

---

## 本章小结

1. 企业 RAG 的核心不是"检索更快"，而是"每个回答都能说清依据是什么"。
2. metadata 身份不能丢：doc_id、version、source_uri、permission_tags 一路跟着走。
3. 切片原则：内容可切开，身份不能切丢。
4. 检索结果要证据化：source_nodes → EvidenceRef，缺来源就暂停，不偷偷补假来源。
5. 检索链路：先过滤权限、混合检索、低置信度暂停。


---

## 阅读导航与关联

- [AgentOS 阅读目录](/agent/agentos-index)
