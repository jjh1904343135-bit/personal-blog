// 笔记文件 → 栏目与网址。新增笔记时在这里加一行，再到 docs/series.js 决定它属于哪个系列。
// images：该笔记配图在 docs/public/images/notes/ 下的目录名。
const base = '大模型算法岗学习/'
const group = (key, folder, images, files) => files.map(([name, slug, extra]) => ({ file: `${folder}${name}.md`, key, slug, images, ...extra }))

// 全站只有这一张 Mermaid 图，换成等价的文字流程，省掉整个 Mermaid 运行库。
const weightSharing = [/```mermaid\n[\s\S]*?\n```/, `\`\`\`text
独立权重的两段处理：初始状态 → 层组 A（参数 θA）→ 层组 B（参数 θB）→ 最终状态
共享权重的两轮处理：初始状态 → 第 1 轮（参数 θ）→ 第 2 轮（仍是参数 θ）→ 最终状态
\`\`\``]

export const notes = [
  ...group('algorithms', base, null, [
    ['大模型算法岗学习地图', 'llm-learning-map', { description: '按阶段列出读什么、做什么、练到能回答什么，附论文清单和自测题。', title: '大模型 / Agent 算法岗学习地图' }],
    ['学习笔记总览', 'llm-notes-overview', { title: '大模型学习笔记总览' }]
  ]),
  ...group('algorithms', `${base}阶段1-Transformer地基/`, null, [
    ['1.1-自注意力', 'self-attention'],
    ['1.2-Transformer Block', 'transformer-block'],
    ['1.3-位置编码与RoPE', 'rope'],
    ['1.4-完整模型GPT', 'gpt-model'],
    ['1.5-面试八股补充', 'transformer-interview'],
    ['1.6-前沿补充-MoE与MLA', 'moe-mla'],
    ['专题精读/GLM-5.4/GLM-5.4精读', 'glm-5-4', { description: '28 层循环运行两轮：权重不变，为什么第二轮仍然能得到不同结果。', replace: [weightSharing] }]
  ]),
  ...group('algorithms', `${base}阶段2-训练全流程/`, null, [
    ['2.1-预训练', 'pretraining'],
    ['2.2-SFT指令微调', 'sft'],
    ['2.3-对齐方法全景', 'alignment'],
    ['2.4-LoRA与QLoRA', 'lora-qlora'],
    ['2.5-优化器与训练细节', 'optimizer'],
    ['2.6-分布式训练', 'distributed-training'],
    ['2.7-前沿补充-测试时计算与RLVR', 'test-time-compute'],
    ['2.8-EvalHarness评测框架', 'eval-harness']
  ]),
  ...group('algorithms', `${base}阶段5-数学基础/`, null, [
    ['5.1-线性代数上-向量点积矩阵', 'linear-algebra'],
    ['5.2-矩阵分解SVD', 'svd'],
    ['5.3-概率与softmax', 'probability-softmax'],
    ['5.4-梯度与反向传播', 'backpropagation']
  ]),
  ...group('algorithms', `${base}阶段6-工程能力/`, null, [
    ['6.1-PyTorch与nanoGPT', 'pytorch-nanogpt']
  ]),
  ...group('algorithms', `${base}阶段2-训练全流程/专题精读/FineWeb精读/`, 'fineweb', [
    ['README', 'fineweb-index'],
    ['01-数据来源与规模处理', 'fineweb-01-source', { description: '合并精读原文的两个铺垫小节：原始网页从哪来，以及怎样大规模处理。' }],
    ['02-什么是好数据', 'fineweb-02-good-data'],
    ['03-消融与评测设计', 'fineweb-03-ablation'],
    ['04-正文提取', 'fineweb-04-extraction'],
    ['05-基础过滤', 'fineweb-05-filtering'],
    ['06-1-去重目的与MinHash-LSH', 'fineweb-06-1-minhash'],
    ['06-2-去重范围与单批次实验', 'fineweb-06-2-dedup-scope'],
    ['06-3-去重效果测量与其他全局方案', 'fineweb-06-3-dedup-results'],
    ['07-额外质量过滤', 'fineweb-07-quality-filters'],
    ['08-最终数据集与对照', 'fineweb-08-final-dataset'],
    ['09-教育价值标注', 'fineweb-09-edu-annotation'],
    ['10-教育质量分类器', 'fineweb-10-edu-classifier', { description: '用合成标签训练一个便宜的分类器，给预训练网页的教育质量打分。' }],
    ['11-教育筛选与实验结果', 'fineweb-11-edu-results'],
    ['12-时间批次与合成数据', 'fineweb-12-crawls-synthetic', { description: '不同时间批次的语料有什么差别，合成数据又怎样影响代理指标。' }],
    ['13-总结与后续方向', 'fineweb-13-summary', { description: '回顾整条预训练数据流水线，梳理证据边界和后续方向。' }]
  ]),
  ...group('agent', `${base}阶段4-Agent专项/`, null, [
    ['4.1-Agent与ReAct', 'react'],
    ['4.2-工具调用与Agent前沿', 'tools-frontier'],
    ['4.3-RAG', 'rag'],
    ['4.4-Agent记忆', 'agent-memory'],
    ['4.5-多智能体与规划', 'multi-agent-planning'],
    ['4.6-Dream离线记忆复盘', 'dream-memory'],
    ['4.7-调度Harness任务编排层', 'scheduling-harness'],
    ['4.8-Agent自我改进RSI', 'agent-rsi']
  ]),
  ...group('agent', `${base}阶段4-Agent专项/专题精读/`, null, [
    ['README', 'deep-reads-index', { title: 'Agent 专题精读：目录' }],
    ['常驻Agent-事件驱动架构精读', 'event-driven-agent'],
    ['自我改进-RSI与Harness精读', 'rsi-harness'],
    ['记忆原生进化-MemT-1.0精读', 'memt'],
    ['记忆机制-Personal Agent哲学视角', 'personal-agent-memory'],
    ['记忆架构-Claude Dreaming精读', 'claude-dreaming']
  ]),
  ...group('agent', '', 'metis', [['Metis论文精读笔记', 'metis']]),
  ...group('agent', `${base}阶段4-Agent专项/Agentic Design Patterns 全书精读/`, null, [
    ['README', 'adp-index'],
    ['01-Prompt-Chaining提示链', 'adp-01-prompt-chaining', { description: '一个复杂任务为什么不能塞进一个 prompt，以及怎么拆成一串小步骤。' }],
    ['02-Routing路由', 'adp-02-routing', { description: '顺序流程只能一步步固定走，路由让 Agent 根据输入选择下一步。' }],
    ['03-Parallelization并行化', 'adp-03-parallelization'],
    ['04-Reflection反思', 'adp-04-reflection', { description: '前三章解决怎么执行，这一章让 Agent 检查并改进自己的输出。' }],
    ['05-ToolUse工具调用', 'adp-05-tool-use', { description: '让模型不只在脑子里想，而是能调用外部工具拿数据、做动作。' }],
    ['06-Planning规划', 'adp-06-planning'],
    ['07-MultiAgent协作', 'adp-07-multi-agent'],
    ['08-MemoryManagement记忆管理', 'adp-08-memory'],
    ['09-LearningAdaptation学习与适应', 'adp-09-learning'],
    ['10-MCP模型上下文协议', 'adp-10-mcp'],
    ['11-GoalSetting目标设定与监控', 'adp-11-goal-setting'],
    ['12-ExceptionHandling异常处理与恢复', 'adp-12-exception-handling'],
    ['13-HumanInTheLoop人在环', 'adp-13-human-in-the-loop'],
    ['14-RAG知识检索', 'adp-14-rag'],
    ['15-A2A智能体间通信', 'adp-15-a2a'],
    ['16-ResourceAwareOptimization资源感知优化', 'adp-16-resource-aware'],
    ['17-ReasoningTechniques推理技术', 'adp-17-reasoning'],
    ['18-Guardrails护栏与安全', 'adp-18-guardrails'],
    ['19-EvaluationMonitoring评估与监控', 'adp-19-evaluation'],
    ['20-Prioritization优先级排序', 'adp-20-prioritization'],
    ['21-ExplorationDiscovery探索与发现', 'adp-21-exploration']
  ]),
  ...group('agent', `${base}阶段4-Agent专项/AgentOS架构设计与工程实践/`, null, [
    ['README', 'agentos-index'],
    ['01-从聊天助手到第一个Agent', 'agentos-01-first-agent', { description: '能演示的 Agent 和能放心接业务系统的 Agent，差距在哪里。' }],
    ['02-Pydantic对象契约', 'agentos-02-pydantic', { description: '用 Pydantic 把自然语言建议变成可以校验的业务对象。' }],
    ['03-LangGraph状态图', 'agentos-03-langgraph'],
    ['04-LiteLLM模型网关', 'agentos-04-litellm', { description: '流程里每个节点该调哪个模型：网关、路由、降级和成本。' }],
    ['05-MCP工具工程治理', 'agentos-05-mcp', { description: '用 MCP / FastMCP 接工具，并管住 Agent 能用它们做什么。' }],
    ['06-RAG证据管理', 'agentos-06-rag'],
    ['07-OPA策略审批与幂等写回', 'agentos-07-opa'],
    ['08-OpenTelemetry观测测试评测', 'agentos-08-opentelemetry', { description: '给 Agent 任务加上观测、测试和评测，出了问题查得清。' }],
    ['09-Temporal长任务运行时', 'agentos-09-temporal', { description: '任务不再是一问一答时，怎么用队列、Worker 和 Temporal 撑住长流程。' }],
    ['10-组合工程与平台化', 'agentos-10-platform', { description: '把前面各章的框架组合起来，走完实战并整理成平台。' }]
  ]),
  ...group('deployment', `${base}阶段3-推理与部署/`, null, [
    ['3.1-KV Cache', 'kv-cache'],
    ['3.2-量化', 'quantization'],
    ['3.3-vLLM与PagedAttention', 'vllm-paged-attention'],
    ['3.4-投机解码', 'speculative-decoding'],
    ['3.5-推理部署前沿', 'inference-frontier']
  ]),
  ...group('deployment', `${base}阶段6-工程能力/`, null, [
    ['6.2-HuggingFace与vLLM实战', 'huggingface-vllm']
  ]),
  ...group('deployment', `${base}阶段3-推理与部署/Inference Engineering 全书精读/`, 'inference-engineering', [
    ['README', 'ie-index'],
    ['00-序言', 'ie-00-preface'],
    ['01-Chapter0-推理', 'ie-01-inference', { description: '全书总纲：推理的三层栈 Runtime、Infrastructure 和 Tooling。' }],
    ['02-Chapter1-前提', 'ie-02-prerequisites'],
    ['03-Chapter2-模型', 'ie-03-models', { description: '拆开注意力方程，手算算术强度，用 Roofline 判断瓶颈。' }],
    ['04-Chapter3-硬件', 'ie-04-hardware', { description: 'GPU 架构、带宽阶梯、互联和代际，以及怎么按瓶颈选卡。' }],
    ['05-Chapter4-软件', 'ie-05-software', { description: '从 CUDA、PyTorch 到三大推理引擎，软件怎么贴合硬件。' }],
    ['06-Chapter5-技术', 'ie-06-techniques', { description: '量化、投机解码、缓存、并行、拆解，各自在治哪个瓶颈。' }],
    ['07-Chapter6-多模态', 'ie-07-modalities'],
    ['08-Chapter7-生产', 'ie-08-production'],
    ['09-附录A-术语表', 'ie-09-glossary', { description: '推理工程常见术语速查。' }],
    ['10-附录B-推荐阅读', 'ie-10-reading', { description: '分主题的进一步阅读清单。' }]
  ])
]
