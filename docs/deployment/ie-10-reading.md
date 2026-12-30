---
title: 附录 B：Recommended Reading（推荐阅读）
description: 分主题的进一步阅读清单。
date: 2026-12-30
category: 部署
tags:
  - 精读
  - Inference-Engineering
  - 推理
  - 部署
  - 面试
  - 推荐阅读
readingTime: 约 7 分钟
---

# 附录 B：Recommended Reading（推荐阅读）

> 出处：*Inference Engineering* 附录 B，书 p233–257
> 本附录是书里的推荐阅读清单，按主题分类。每类我加了一句"何时读"的引导。

---

## 书（继续学习）

书里推荐了三本继续学习的书：

1. **《AI Engineering: Building Applications with Foundation Models》** — Chip Huyen（O'Reilly, 2025）：AI 工程全貌，极受欢迎。
2. **《Build a Large Language Model (From Scratch)》** — Sebastian Raschka（Manning, 2024）：LLM 架构的动手详解。
3. **《AI Systems Performance Engineering》** — Chris Fregly（O'Reilly, 2025）：聚焦 GPU/CUDA/PyTorch 的性能工程。

作者团队的博客：https://www.baseten.com/blog

---

## 六大主题清单

### Architecture（架构）
深入理解模型本身的论文/书：
- "Attention is All You Need"（Vaswani, 2017）——transformer 起源
- "BERT"（Devlin, 2019）——encoder-only
- "BLIP-2"（Li, 2023）——多模态
- **《Deep Learning》**（Goodfellow/Bengio/Courville, 2016）——经典教材
- **《Deep Learning with Python》**（Chollet, 2021）
- "Denoising Diffusion Probabilistic Models"（Ho, 2020）——扩散模型起源
- "DiT: Scalable Diffusion Models with Transformers"（Peebles & Xie, 2022）
- **FlashAttention 系列**（Dao 等, 2022/2023/2024/2025）——注意力优化必读
- "Imagen Video"（Ho, 2022）
- "Language Models Are Few-Shot Learners"（GPT-3, Brown, 2020）
- "Learning Transferable Visual Models"（CLIP, Radford, 2021）
- "Longformer"（Beltagy, 2020）——长文档
- "Mamba"（Gu & Dao, 2023）——状态空间模型
- "Matryoshka Representation Learning"（Kusupati, 2022）
- "Outrageously Large Neural Networks"（Shazeer, 2017）——稀疏 MoE
- "Reformer"（Kitaev, 2020）——高效 transformer
- "Robust Speech Recognition via Weak Supervision"（Whisper, Radford, 2022）
- "RoFormer"（Su, 2021）——RoPE 位置编码
- "SDXL"（Podell, 2023）
- "Segment Anything"（Kirillov, 2023）
- "Sentence-BERT"（Reimers, 2019）
- "The Llama 3 Herd of Models"（Grattafiori, 2024）——含 GPU 故障数据
- "Video Diffusion Models"（Ho, 2022）
- "Visual Instruction Tuning"（LLaVA, Liu, 2023）

### Developer Tools（开发工具）
- BitsAndBytes、ComfyUI、CUTLASS、DeepGEMM、Diffusers、LMCache、Dynamo 文档、Nsight Systems、Triton Inference Server、ONNX Runtime、PyTorch 性能调优指南、PyTorch Profiler、SGLang、TensorRT 文档、TensorRT-LLM、Transformers、vLLM

### Frontier Open Models（前沿开源模型）
- DeepSeek、FLUX、Gemma、GLM、GPT OSS、Kimi、Llama、MiniMax、Mistral、Nemotron、Orpheus、Qwen、Wan、Whisper

### GPU Infrastructure（GPU 基础设施）
- **《Designing Data-Intensive Applications》**（Kleppmann, 2017）——分布式系统必读
- Grace Hopper / Grace Blackwell 系统
- GPU Glossary（Modal）
- InfiniBand、Kubernetes 文档
- Blackwell 架构技术简报、H100 架构白皮书
- "NVIDIA Tesla: A Unified Graphics and Computing Architecture"（Lindholm, 2008）
- **《Programming Massively Parallel Processors》**（Hwu/Kirk, 2022）——CUDA 教材
- SemiAnalysis（行业分析）
- **《Site Reliability Engineering》**（Google SRE 书, 2017）——可靠性

### Inference Optimization Research（推理优化研究）
- "Adversarial Diffusion Distillation"（Sauer, 2023）——少步蒸馏
- "Train Short, Test Long"（ALiBi, Press, 2021）
- "AWQ"（Han, 2024）——激活感知量化
- Cache-DiT、CacheBlend（RAG KV 融合）
- "Adding Conditional Control"（ControlNet, Zhang, 2023）
- "Beyond the Buzz: Inference Disaggregation"（Mitra, 2025）
- "Lookahead Decoding"（Fu, 2024）
- **EAGLE / EAGLE-2 / EAGLE-3**（Li, 2024/2024/2025）——投机解码
- FlashInfer（Ye, 2025）
- GPTQ、LLM.int8()（Frantar/Dettmers）——量化
- "Latent Diffusion Models"（Rombach, 2021）
- "Latent Consistency Models"（Luo, 2023）——少步
- Medusa（Cai, 2024）
- Megatron-LM（Shoeybi, 2019）——模型并行
- PagedAttention（Kwon, 2023）——vLLM 核心
- "Fast Inference via Speculative Decoding"（Leviathan, 2022）——投机起源
- Ring Attention（Lin, 2023）
- SageAttention（Zhang, 2024）——8-bit 注意力
- Sequence/Context Parallelism（Megatron-LM）
- SmoothQuant、SparseGPT
- SpecVLM（Huang, 2025）——VLM 投机
- TeaCache（Lu, 2025）——KV 压缩

### Intelligence Evaluation（智能评估）
- ARC AGI Prize、Evals for AI Engineers（Shankar & Husain, 2026）、Grade School Math、Qwen3 微调指南、Humanity's Last Exam、HumanEval、MMLU、MTEB、SWE-Bench


---

## 阅读导航与关联

- [Inference Engineering 阅读目录](/deployment/ie-index)
