---
title: 第 14 章：Knowledge Retrieval (RAG)
description: LLM 的知识被限制在训练数据里——访问不了实时信息、公司专属数据、高度专业的细节。RAG 解决这个局限。
date: 2026-12-30
category: Agent
tags:
  - agentic
  - 设计模式
  - RAG
  - GraphRAG
  - agentic-rag
  - 面试
readingTime: 约 11 分钟
---

# 第 14 章：Knowledge Retrieval (RAG)

> 出处：*Agentic Design Patterns*（Antonio Gullí）第 14 章，书 p210–226
> 去重说明：本章与 [4.3 RAG：让模型「外接知识库」](/agent/rag) 重叠。4.3 已讲透 RAG 三步（索引/检索/生成）、余弦相似度公式、向量数据库（IVF/HNSW/ANN）、Query 改写/文档切割（父子切分）/向量库三大件、Hybrid Search/Rerank/Self-RAG/GraphRAG/Agentic RAG 前沿。本章的**增量**是：4 个核心概念的系统地基讲解（Embeddings/Text Similarity/Semantic Similarity/Chunking）、RAG 的 5 个挑战、Agentic RAG 的 4 个具体落地场景、LangChain+LangGraph 完整 RAG 代码。故**引用 4.3 + 补增量**，不重复 4.3 已讲透的公式、三大件和前沿全景。

---

## 一、这是什么（上下文）

LLM 的知识被限制在训练数据里——访问不了实时信息、公司专属数据、高度专业的细节。RAG 解决这个局限。

**一句话定义**：RAG 让 LLM 在生成前**访问外部知识库**，把检索到的相关片段"增强（augment）"进 prompt，从而生成更准确、更新、可验证的回答。

**关键本质**：把 LLM 从"**闭卷（closed-book）推理者**"变成"**开卷（open-book）推理者**"。对 agent 尤其重要——让它的行动和回答**扎根在实时、可验证的数据上**（如查最新公司政策、下单前查库存）。

> 三大收益：① 访问最新信息（突破静态训练）；② 减少幻觉（回答扎根可验证数据）；③ 提供**引用（citations）**——精确定位信息来源，提升可信度和可验证性；④ 使用**专有/内部知识**（公司文档、wiki 里的专业知识）。

---

## 二、4 个核心概念（地基，补 4.3 的增量在"语义距离"和"具体例子"）

| 概念 | 含义 | 例子 |
|---|---|---|
| **Embeddings** | 文本的数值向量表示，捕捉语义（解决"文字无法直接比较"） | "cat"(2,3)、"kitten"(2.1,3.1) 很近，"car"(8,1) 很远（真实是几百上千维） |
| **Text Similarity** | 两段文本的相似度（词面/语义两层） | "What is the capital of France?" vs "Which city is the capital of France?" |
| **Semantic Similarity** | 纯意义层面的相似度，语义距离 = 相似度的倒数 | "a furry feline companion" = "a domestic cat"（无共同词但同义） |
| **Chunking** | 把大文档切成小块（解决"整篇喂不进去 + 检索不聚焦"） | 50 页手册按章节切，"Troubleshooting" 独立成块 |

> 与 4.3 的关系：4.3 已详讲 Embeddings 和 Chunking（父子切分等），本章的**增量**是「Text Similarity vs Semantic Similarity 的区分 + 语义距离 = 相似度倒数 + 书中的具体坐标例子」。

**检索技术（两种 + 融合）**：
- **Vector search**：用 embedding + 语义距离找概念相近的块（主方法）；
- **BM25**：关键词算法，按词频排序，不懂语义但精确匹配字面；
- **Hybrid search**：BM25 的关键词精确 + 语义搜索的上下文理解，融合两者（4.3 已讲加权公式）。

**向量数据库**：专门存/查 embedding，用 **HNSW**（Hierarchical Navigable Small World）算法快速搜百万向量（4.3 已详讲 HNSW 图导航原理）。托管（Pinecone、Weaviate）、开源（Chroma、Milvus、Qdrant）、增强现有库（Redis、Elasticsearch、Postgres+pgvector）、底层库（FAISS、ScaNN）。

---

## 三、RAG 的 5 个挑战（4.3 没系统列，面试加分）

1. **信息分散**：答案不在单块，而是跨文档多处，retriever 可能集不齐上下文 → 答案不完整；
2. **chunk/检索质量依赖**：检到无关块会引入噪声、混淆 LLM；
3. **矛盾源综合**：从矛盾信息源综合有效答案仍是难题；
4. **预处理成本**：整个知识库要预先处理存进向量/图数据库，工程量大，且知识需**周期性 reconcile（对账）**才能保持最新（对 wiki 这类演化源尤其关键）；
5. **性能开销**：增加延迟、运营成本、最终 prompt 的 token 数。

---

## 四、三种形态：Standard RAG → GraphRAG → Agentic RAG

### 4.1 GraphRAG（4.3 已讲原理，此处补定位）

用**知识图谱**代替向量库，通过导航实体间的显式关系（edges）回答复杂查询。**优势**是能综合**跨多文档**的碎片信息（传统 RAG 的常见失败点）；**缺点**是构建维护知识图谱复杂、贵、延迟高、不够灵活。

### 4.2 Agentic RAG（本章重点，4.3 只提概念，此处给 4 个落地场景）

引入**推理/决策层**，agent 当"**知识守门人 + 精炼者**"——不只被动检索，还主动质疑检索结果的质量、相关性、完整性。**4 个具体能力**：

1. **Source Validation（来源验证）**：用户问"远程办公政策"，标准 RAG 可能同时抓 2020 博客 + 2025 官方政策；agent 分析 metadata，识别 2025 是最新权威来源，丢弃过时博客，再送 LLM；
2. **Reconcile Conflicts（调和冲突）**：两份文档一个说预算 €50,000、一个说 €65,000，agent 识别矛盾、优先财务报告、给 LLM 已验证的数字；
3. **Multi-step Reasoning（多步推理）**：问"我们产品和竞品 X 的对比"，agent 拆成 4 个子查询分别搜（自己特性/自己定价/竞品特性/竞品定价），再综合成结构化对比；
4. **Knowledge Gaps + External Tools（补缺口）**：问"昨天发布的新品市场反应"，内部库每周更新查不到，agent 识别缺口、激活实时 web 搜索工具，用外部新鲜信息回答。

**Agentic RAG 的代价**：复杂度↑、成本↑、延迟↑，且 **agent 本身可能成为新错误源**（陷入无意义循环、误判任务、误丢相关信息）。

**三种形态一句话总结**：

| 形态 | 本质 | 代价 |
|---|---|---|
| Standard RAG | 被动数据管道（检索→增强→生成） | 低 |
| GraphRAG | 知识图谱导航关系，综合跨文档碎片 | 图谱构建贵、延迟高 |
| Agentic RAG | 推理层主动验证/调和/分解/补缺 | 复杂度/成本/延迟↑，agent 可能出错 |

---

## 五、具体怎么做（代码，两套框架）

### 5.1 ADK 版 —— google_search + VertexAiRagMemoryService

```python
from google.adk.tools import google_search
from google.adk.agents import Agent
from google.adk.memory import VertexAiRagMemoryService

# 直接用 Google Search 做 RAG（内置检索机制）
search_agent = Agent(name="research_assistant", model="gemini-2.0-flash-exp",
    instruction="You help users research topics. When asked, use the Google Search tool",
    tools=[google_search])

# 或连 Vertex AI RAG Corpus（配置 top-k + 语义距离阈值）
memory_service = VertexAiRagMemoryService(
    rag_corpus=RAG_CORPUS_RESOURCE_NAME,
    similarity_top_k=5,
    vector_distance_threshold=0.7)
```

### 5.2 LangChain + LangGraph 版 —— RAG 骨架代码（数据准备省略）

两个节点（retrieve → generate），用 `StateGraph` 串起来（**骨架示意**，`llm`/`retriever` 的初始化及数据准备「加载→切块→embedding→存 Weaviate」见原书 p220，此处省略）：

```python
from langgraph.graph import StateGraph, END
from typing import List, TypedDict
from langchain_core.documents import Document
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

class RAGGraphState(TypedDict):
    question: str
    documents: List[Document]
    generation: str

def retrieve_documents_node(state):      # 节点1：检索
    documents = retriever.invoke(state["question"])
    return {"documents": documents, "question": state["question"], "generation": ""}

def generate_response_node(state):        # 节点2：生成
    context = "\n\n".join([doc.page_content for doc in state["documents"]])
    template = """Use the following context to answer the question.
    If you don't know the answer, just say that you don't know.
    Question: {question}
    Context: {context}
    Answer:"""
    rag_chain = ChatPromptTemplate.from_template(template) | llm | StrOutputParser()
    generation = rag_chain.invoke({"context": context, "question": state["question"]})
    return {"question": state["question"], "documents": state["documents"], "generation": generation}

workflow = StateGraph(RAGGraphState)
workflow.add_node("retrieve", retrieve_documents_node)
workflow.add_node("generate", generate_response_node)
workflow.set_entry_point("retrieve")
workflow.add_edge("retrieve", "generate")
workflow.add_edge("generate", END)
app = workflow.compile()
```

**关键点**：数据准备（加载→切块→embedding→存 Weaviate）在 pipeline 之前完成；`retriever.invoke` 做语义检索；`generate_response_node` 把检索块拼进 prompt 生成。

---

## 六、前沿对照（2026，作者补充）

> 本节为**作者补充**，用于对齐 2026 现状（4.3 已覆盖 Hybrid/Rerank/Self-RAG/GraphRAG/Agentic RAG 的机制，此处补 4.3 也没有的增量）。

1. **Contextual Retrieval（Anthropic，2024）**：检索前给每个 chunk 加上"上下文前缀"（用 LLM 为每块生成一段解释，说明它属于哪个文档、上下文是什么），显著提升检索准确率，是 2024–2026 检索质量提升的代表技术。
2. **reasoning-model 驱动的 RAG**：o1/R1 这类推理模型接入 RAG，让检索和推理在 test-time 深度耦合，Agentic RAG 的"多步推理 + 验证"进一步下沉到模型层。
3. **DeepRAG / HippoRAG**：DeepRAG（把 RAG 建模成马尔可夫决策过程，检索时做"何时检索/检索什么"的决策）；HippoRAG（用神经+符号记忆做多跳检索，类比海马体记忆）——代表"结构化/多跳 RAG"的新方向。
4. **RAG 评测体系 RAGAS**：用忠实度（faithfulness）、答案相关性（answer relevancy）、上下文相关性（context relevancy）等指标自动化评估 RAG 质量，成为 2026 的评测事实标准。

---

## 七、和已有笔记的去重衔接

- **4.3 已讲透**：RAG 三步、余弦相似度公式、向量库（IVF/HNSW/ANN）、Query 改写/文档切割/向量库三大件、Hybrid Search/Rerank/Self-RAG/GraphRAG/Agentic RAG 前沿全景。
- **本章增量**：4 个核心概念地基、5 个挑战、Agentic RAG 的 4 个落地场景、LangChain+LangGraph 完整 RAG 代码、citations 价值。

---

## 八、面试怎么答

**Q0（Rule of thumb）：什么时候用 RAG？**

> 当 LLM 需要基于**特定的、最新的、或专有的**信息（不在训练数据里）回答或生成时用。理想场景：内部文档 Q&A、客服 bot、需要可验证、带引用的事实回答。

**Q1：RAG 的本质？**

> 把 LLM 从"闭卷"变"开卷"——先检索相关片段，增强进 prompt，再生成。三步：检索（语义搜索）→ 增强（拼进 prompt）→ 生成（扎根在检索数据）。

**Q2：向量搜索 vs BM25？**

> 向量搜索懂语义（"毛茸茸的猫科伴侣"能找到"家猫"）；BM25 精确匹配关键词但不懂语义。Hybrid 融合两者——字面精确 + 语义理解，更鲁棒。

**Q3：Agentic RAG 比标准 RAG 强在哪？**

> 标准 RAG 是被动数据管道；Agentic RAG 引入推理层，能**验证来源、调和冲突、多步推理、补知识缺口（调外部工具）**，大幅提升可靠性。代价是复杂度/成本/延迟↑，且 agent 本身可能成为新错误源。

**Q4：RAG 的挑战？**

> 信息分散多块、chunk 质量、矛盾源综合、预处理成本、性能开销（延迟/成本/token）。

---

## 本章小结

1. RAG = 检索 + 增强 + 生成，把 LLM 从闭卷变开卷。
2. 4 地基概念：Embeddings / Text Similarity / Semantic Similarity / Chunking。
3. 5 挑战：信息分散 / chunk 质量 / 矛盾源 / 预处理成本 / 性能开销。
4. 三形态：Standard（被动管道）→ GraphRAG（知识图谱）→ Agentic RAG（推理层，4 能力）。
5. 落地：ADK（google_search/VertexAiRag）+ LangChain/LangGraph（retrieve→generate 图）。


---

## 阅读导航与关联

- [Agentic Design Patterns 阅读目录](/agent/adp-index)
