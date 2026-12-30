// 系列 = 有阅读顺序的一组文章。slugs 的顺序就是阅读顺序。
// 静态页（VitePress）和线上页（Netlify Function）共用这一份配置。
// 不在任何系列里的文章会显示在栏目页的「单篇」里。
export const series = [
  {
    id: 'start', key: 'algorithms', name: '从这里开始',
    description: '整套大模型笔记的路线图和总索引。',
    slugs: ['llm-learning-map', 'llm-notes-overview']
  },
  {
    id: 'transformer', key: 'algorithms', name: 'Transformer 地基',
    description: '从自注意力到完整的 GPT，再到 MoE 与 MLA。',
    slugs: ['self-attention', 'transformer-block', 'rope', 'gpt-model', 'transformer-interview', 'moe-mla', 'glm-5-4']
  },
  {
    id: 'training', key: 'algorithms', name: '训练全流程',
    description: '预训练、微调、对齐、分布式，以及怎么评测。',
    slugs: ['pretraining', 'sft', 'alignment', 'lora-qlora', 'optimizer', 'distributed-training', 'test-time-compute', 'eval-harness']
  },
  {
    id: 'math', key: 'algorithms', name: '数学与 PyTorch',
    description: '读懂前面这些公式所需要的最小数学和代码基础。',
    slugs: ['linear-algebra', 'svd', 'probability-softmax', 'backpropagation', 'pytorch-nanogpt']
  },
  {
    id: 'fineweb', key: 'algorithms', name: 'FineWeb 精读',
    description: '一份预训练数据集是怎么从网页里一步步筛出来的。',
    slugs: [
      'fineweb-index', 'fineweb-01-source', 'fineweb-02-good-data', 'fineweb-03-ablation', 'fineweb-04-extraction',
      'fineweb-05-filtering', 'fineweb-06-1-minhash', 'fineweb-06-2-dedup-scope', 'fineweb-06-3-dedup-results',
      'fineweb-07-quality-filters', 'fineweb-08-final-dataset', 'fineweb-09-edu-annotation', 'fineweb-10-edu-classifier',
      'fineweb-11-edu-results', 'fineweb-12-crawls-synthetic', 'fineweb-13-summary'
    ]
  },
  {
    id: 'agent-core', key: 'agent', name: 'Agent 专项',
    description: 'ReAct、工具、RAG、记忆、多智能体和任务编排。',
    slugs: ['react', 'tools-frontier', 'rag', 'agent-memory', 'multi-agent-planning', 'dream-memory', 'scheduling-harness', 'agent-rsi']
  },
  {
    id: 'agent-memory', key: 'agent', name: '记忆与自我改进',
    description: '围绕长期记忆、常驻运行和自我改进的论文与文章精读。',
    slugs: ['deep-reads-index', 'event-driven-agent', 'rsi-harness', 'memt', 'personal-agent-memory', 'claude-dreaming', 'metis']
  },
  {
    id: 'agentic-patterns', key: 'agent', name: 'Agentic Design Patterns 精读',
    description: 'Antonio Gullí 一书的 21 个设计模式，逐章拆解。',
    slugs: [
      'adp-index', 'adp-01-prompt-chaining', 'adp-02-routing', 'adp-03-parallelization', 'adp-04-reflection', 'adp-05-tool-use',
      'adp-06-planning', 'adp-07-multi-agent', 'adp-08-memory', 'adp-09-learning', 'adp-10-mcp', 'adp-11-goal-setting',
      'adp-12-exception-handling', 'adp-13-human-in-the-loop', 'adp-14-rag', 'adp-15-a2a', 'adp-16-resource-aware',
      'adp-17-reasoning', 'adp-18-guardrails', 'adp-19-evaluation', 'adp-20-prioritization', 'adp-21-exploration'
    ]
  },
  {
    id: 'agentos', key: 'agent', name: '企业级 AgentOS 精读',
    description: '用一个采购审批的例子，把 Agent 做成可审计的系统。',
    slugs: [
      'agentos-index', 'agentos-01-first-agent', 'agentos-02-pydantic', 'agentos-03-langgraph', 'agentos-04-litellm', 'agentos-05-mcp',
      'agentos-06-rag', 'agentos-07-opa', 'agentos-08-opentelemetry', 'agentos-09-temporal', 'agentos-10-platform'
    ]
  },
  {
    id: 'inference', key: 'deployment', name: '推理与部署',
    description: 'KV Cache、量化、vLLM 和投机解码，再到动手部署。',
    slugs: ['kv-cache', 'quantization', 'vllm-paged-attention', 'speculative-decoding', 'inference-frontier', 'huggingface-vllm']
  },
  {
    id: 'inference-engineering', key: 'deployment', name: 'Inference Engineering 精读',
    description: 'Philip Kiely 一书，从硬件、软件讲到生产环境。',
    slugs: [
      'ie-index', 'ie-00-preface', 'ie-01-inference', 'ie-02-prerequisites', 'ie-03-models', 'ie-04-hardware', 'ie-05-software',
      'ie-06-techniques', 'ie-07-modalities', 'ie-08-production', 'ie-09-glossary', 'ie-10-reading'
    ]
  }
]

const byUrl = new Map(series.flatMap((item) => item.slugs.map((slug, index) => [`/${item.key}/${slug}`, { item, index }])))

export const seriesOf = (url) => byUrl.get(url)?.item

// 把一个栏目的文章拆成「系列 + 单篇」。只计入真正已发布的文章。
export function groupPosts(key, posts) {
  const own = new Map(posts.filter((post) => post.url.startsWith(`/${key}/`)).map((post) => [post.url, post]))
  const groups = series.filter((item) => item.key === key).map((item) => ({
    ...item,
    posts: item.slugs.map((slug) => own.get(`/${key}/${slug}`)).filter(Boolean)
  })).filter((item) => item.posts.length)
  return { groups, singles: [...own.values()].filter((post) => !byUrl.has(post.url)) }
}

// 当前文章在系列里的位置，以及前后篇。
export function seriesPosition(url, posts) {
  const item = seriesOf(url)
  if (!item) return null
  const group = groupPosts(item.key, posts).groups.find((entry) => entry.id === item.id)
  const index = group?.posts.findIndex((post) => post.url === url) ?? -1
  return index < 0 ? null : { ...group, index, prev: group.posts[index - 1], next: group.posts[index + 1] }
}

// 首页「最近更新」：同一系列只出现一次，避免一次导入刷屏。
export function recentPosts(posts, limit) {
  const seen = new Set()
  return [...posts]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || (byUrl.get(a.url)?.index ?? 0) - (byUrl.get(b.url)?.index ?? 0))
    .filter((post) => {
      const id = seriesOf(post.url)?.id ?? post.url
      return !seen.has(id) && seen.add(id)
    })
    .slice(0, limit)
}
