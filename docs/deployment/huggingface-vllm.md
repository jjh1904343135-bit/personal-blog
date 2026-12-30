---
title: 6.2 HuggingFace Transformers + vLLM 实战
description: 用 HuggingFace 和 vLLM 落地——读模型、跑推理、LoRA 微调、加速部署。
date: 2026-12-01
category: 部署
tags:
  - 工程
  - HuggingFace
  - vLLM
readingTime: 约 6 分钟
---

# 6.2 HuggingFace Transformers + vLLM 实战

> 所属：阶段6 · 工程能力（最后一篇）
> 本篇定位：用 HuggingFace 和 vLLM 落地——读模型、跑推理、LoRA 微调、加速部署。
> 写法约定：上下文 → 代码 → 关键点 → 面试怎么答。

---

## 一、上下文：从「理解」到「会用」

前面所有阶段学的是「原理」。这一篇讲「怎么用」——算法岗日常最常用的两个工具：

- **HuggingFace Transformers**：读模型、跑推理、做微调（几乎所有开源大模型都挂在上面）；
- **vLLM**：高性能推理部署（3.3 讲过的 PagedAttention 就是它发明的）。

这两个工具加 PyTorch，构成了算法岗「读、改、训、跑」大模型的基本盘。

---

## 二、HuggingFace Transformers

### 2.1 加载模型 + 分词器

```python
from transformers import AutoTokenizer, AutoModelForCausalLM

model_name = "Qwen/Qwen2.5-0.5B-Instruct"

# 分词器：文字 ↔ token id（1.4 讲的 token 化）
tokenizer = AutoTokenizer.from_pretrained(model_name)

# 模型：自动按配置加载
model = AutoModelForCausalLM.from_pretrained(
    model_name,
    device_map="auto",        # 自动分配设备（单卡/多卡）
    torch_dtype="auto",       # 自动选精度（bf16 等）
)
```

**关键点**：
- `AutoTokenizer` / `AutoModelForCausalLM` 是「自动识别」——同一个 API，能加载 Qwen、Llama、Gemma 等不同家族的模型，不用为每家写不同代码；
- `device_map="auto"`：自动把模型放到 GPU（多卡会自动切分）。

### 2.2 跑推理（生成）

```python
messages = [{"role": "user", "content": "中国的首都是哪里？"}]

# 用分词器把对话转成模型输入（chat template 会拼成模型认识的格式）
text = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
inputs = tokenizer(text, return_tensors="pt").to(model.device)

# 生成（3.x 讲的采样在这里体现）
outputs = model.generate(
    **inputs,
    max_new_tokens=100,     # 最多生成多少个新 token
    temperature=0.7,        # 5.3 讲的温度
    top_p=0.9,              # 5.3 讲的 top-p
    do_sample=True,         # 开启随机采样
)

reply = tokenizer.decode(outputs[0], skip_special_tokens=True)
print(reply)
```

**关键点**：
- `apply_chat_template`：把对话转成模型训练时的格式（带 `<|user|>` `<|assistant|>` 等标记），这是「正确对话」的关键；
- `temperature`、`top_p`：就是 5.3 讲的那两个采样参数；
- `do_sample=True`：开启随机采样，否则是贪心（每次选概率最大）。

### 2.3 看模型内部结构（读权重、看 shape）

```python
# 打印模型结构
print(model)

# 看某个权重矩阵的形状（对应 6.1 的 shape 概念）
print(model.model.layers[0].self_attn.q_proj.weight.shape)
# 比如 torch.Size([896, 896]) —— 这就是 Q 的投影矩阵 W_Q（1.1 讲的）
```

**关键点**：这是「读模型」的基本操作——你能看到 1.1 讲的 `W_Q`、`W_K`、`W_V` 就是一个个权重矩阵，能验证前面学的所有理论。

---

## 三、LoRA 微调（用 PEFT）

### 3.1 核心：只训练 LoRA 补丁（对应 2.4）

```python
from peft import LoraConfig, get_peft_model

# 配置 LoRA（2.4 讲的：冻结原权重，只训低秩补丁 BA）
lora_config = LoraConfig(
    r=8,                    # 秩（2.4 的 r）
    lora_alpha=16,          # 缩放系数 α
    target_modules=["q_proj", "v_proj"],  # 加在哪些矩阵上（2.4 讲的注意力投影）
    lora_dropout=0.1,
    task_type="CAUSAL_LM",
)

model = get_peft_model(model, lora_config)
model.print_trainable_parameters()   # 打印可训练参数占比
# 会显示类似 "trainable params: 838,861 || 0.17%"
```

**关键点**：`r=8`、`target_modules`、`print_trainable_parameters` 显示的"不到 1%"——正是 2.4 讲的 LoRA 省参数。

### 3.2 训练（对应 6.1 的训练循环）

```python
from transformers import Trainer, TrainingArguments

training_args = TrainingArguments(
    output_dir="./lora-output",
    per_device_train_batch_size=4,
    learning_rate=2e-4,          # 2.5 讲的 AdamW 学习率
    num_train_epochs=3,
    bf16=True,                   # 2.5 讲的混合精度
    logging_steps=10,
)

trainer = Trainer(
    model=model,
    args=training_args,
    train_dataset=dataset,       # SFT 数据集（2.2 讲的指令-回答对）
)
trainer.train()
```

**关键点**：`bf16=True`（2.5 的混合精度）、`learning_rate`（2.5 的 AdamW）、`train_dataset`（2.2 的 SFT 数据）——前面讲的所有训练知识在这里全用上了。

---

## 四、vLLM 推理加速

### 4.1 为什么用 vLLM（对应 3.3）

HF Transformers 适合「研究、微调」，但**不适合高并发生产推理**——它没有 PagedAttention（3.3 讲的碎片化管理）和 Continuous Batching（3.3 讲的动态批处理）。

vLLM 就是专为高吞吐推理设计的。用起来极简：

```python
from vllm import LLM, SamplingParams

# 加载模型（vLLM 自动用 PagedAttention 管理 KV cache）
llm = LLM(model="Qwen/Qwen2.5-0.5B-Instruct")

# 采样参数（和 HF 的一样）
sampling_params = SamplingParams(temperature=0.7, top_p=0.9, max_tokens=100)

# 批量推理（多个请求一起处理，Continuous Batching 自动调度）
prompts = ["中国的首都是哪里？", "1+1等于几？"]
outputs = llm.generate(prompts, sampling_params)

for out in outputs:
    print(out.outputs[0].text)
```

### 4.2 vLLM 和 HF 的区别（面试必考）

| | HuggingFace Transformers | vLLM |
|---|---|---|
| 定位 | 研究、微调、灵活 | 生产推理、高吞吐 |
| KV cache | 朴素管理 | **PagedAttention**（3.3） |
| 批处理 | 静态 | **Continuous Batching**（3.3） |
| 吞吐 | 低 | **高数倍** |

**一句话**：**研究/微调用 HF，生产推理用 vLLM。** 两者分工，算法岗两个都要会。

---

## 五、CUDA（加分项，简要）

- **CUDA 是什么**：英伟达 GPU 的编程接口，让代码在 GPU 上并行跑。
- **算法岗要不要精通**：**不是必需**。只有走「底层推理优化」（自己写 kernel、优化 attention）的岗位才需要。
- **加分项程度**：了解「GPU 为什么适合并行」「显存层级（寄存器/共享内存/全局内存）」即可，能看懂 FlashAttention 为什么快（3.x 提过：减少显存读写）就够用。

---

## 六、面试怎么答

**Q：AutoTokenizer 和 AutoModelForCausalLM 为什么叫 Auto？**

> 「它们会读模型仓库里的配置文件，自动识别模型家族和架构，用同一套 API 加载 Qwen/Llama/Gemma 等不同模型，不用为每家写不同代码。」

**Q：HF 和 vLLM 怎么选？**

> 「研究、微调、需要灵活改模型时用 HF Transformers；生产环境高并发推理用 vLLM，它有 PagedAttention 管 KV cache、Continuous Batching 动态批处理，吞吐高数倍。」

**Q：LoRA 微调时 r、alpha 是什么？**

> 「r 是秩，控制低秩补丁 BA 的维度（越小越省参数）；alpha 是缩放系数，控制补丁强度。target_modules 指定加在哪些矩阵上，一般加注意力投影 q_proj/v_proj。整体只训不到 1% 的参数。」

---

## 七、阶段 6 总结 + 全阶段收尾

**阶段 6（工程能力）完成：**

- 6.1 PyTorch：张量、autograd、手写 nanoGPT
- 6.2 HuggingFace + vLLM：读模型、跑推理、LoRA 微调、加速部署

---

# 全阶段学习地图 · 完成总结

至此，六大阶段全部完成：

| 阶段 | 内容 | 文档数 |
|---|---|---|
| 阶段1 Transformer 地基 | 自注意力、Block、位置编码、完整模型、八股、MoE/MLA 前沿 | 6 |
| 阶段2 训练全流程 | 预训练、SFT、对齐、LoRA、优化器、分布式、前沿 | 7 |
| 阶段3 推理与部署 | KV Cache、量化、vLLM、投机解码、前沿 | 5 |
| 阶段4 Agent 专项 | ReAct、工具调用、RAG、记忆、多智能体、Dream 复盘 | 6 |
| 阶段5 数学基础 | 线性代数、SVD、概率 softmax、反向传播 | 4 |
| 阶段6 工程能力 | PyTorch/nanoGPT、HuggingFace/vLLM | 2 |

**总共 30 篇文档**，覆盖大模型算法岗 / Agent 算法岗的核心知识面。

**后续可做的几件事（供你选择）：**

1. **全阶段面试题清单**：把 30 篇文档提炼成一份「面试问答手册」，按"能答出口"的标准整理；
2. **动手项目**：真的跑一遍 nanoGPT 训练、做一次 LoRA 微调、搭一个最小 Agent；
3. **补漏**：对照小林coding 的目录，补我们还没覆盖的点（如 Query 改写、向量数据库、多路召回细节等）；
4. **前沿追踪**：把最新的论文（如最新的 agent 框架、推理优化）持续补进来。

你想做哪个？
