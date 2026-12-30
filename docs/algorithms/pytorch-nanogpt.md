---
title: 6.1 PyTorch：张量、autograd、手写 nanoGPT
description: PyTorch 三大核心——张量、自动求导、nanoGPT，是算法岗写代码的基础。
date: 2026-12-01
category: 算法
tags:
  - 工程
  - PyTorch
  - nanoGPT
readingTime: 约 6 分钟
---

# 6.1 PyTorch：张量、autograd、手写 nanoGPT

> 所属：阶段6 · 工程能力
> 本篇定位：PyTorch 三大核心——张量、自动求导、nanoGPT，是算法岗写代码的基础。
> 写法约定：上下文 → 本质 → 代码 → 面试怎么答。

---

## 一、上下文：为什么算法岗必须会 PyTorch

前面五个阶段学的是「理论」——Transformer 怎么算、训练怎么优化、推理怎么加速。但算法岗面试和工作的硬门槛是：**能用代码把这些理论落地。**

- 面试会让你**手写 self-attention**；
- 工作里要**读模型权重、改模型、跑微调**；
- 复现论文要**写训练循环**。

这一切的标准工具就是 **PyTorch**。这一篇讲 PyTorch 三个核心：**张量（Tensor）、自动求导（autograd）、最小 GPT 实现**。

---

## 二、张量 Tensor：PyTorch 里的「多维数组」

### 2.1 什么是张量

张量就是**多维数组**——对应 5.1 讲的向量和矩阵，只是维度可以更多：

| 维度 | 名称 | 例子 | 在大模型里的含义 |
|---|---|---|---|
| 0 维 | 标量 | 一个数 | loss |
| 1 维 | 向量 | `[0.8, -0.3]` | 一个词的 embedding |
| 2 维 | 矩阵 | `[[1,2],[3,4]]` | 权重矩阵 W、一批词向量 |
| 3 维 | 三维张量 | `[[[..]]]` | 一批序列（batch × seq × dim） |
| 4 维 | 四维张量 | — | 图片（batch × channel × h × w） |

**关键**：大模型里几乎所有东西都是张量——词向量是 2 维，一批句子是 3 维，权重是 2 维。

### 2.2 张量的 shape（形状）—— 最该练熟的概念

PyTorch 里任何张量都有 `.shape`，理解 shape 是写代码的基础。

```python
import torch

x = torch.tensor([[1, 2, 3], [4, 5, 6]])  # 2 行 3 列
print(x.shape)   # torch.Size([2, 3])
```

**读法**：`[2, 3]` = 2 行、3 列 = 2 个「样本」，每个样本 3 个「特征」。

**为什么 shape 重要？** 因为矩阵乘法要求维度对齐（5.1 讲过），写神经网络代码时 90% 的 bug 都是「shape 对不上」。看 shape 是算法岗基本功。

### 2.3 张量的核心操作

```python
a = torch.tensor([[1, 2], [3, 4]])   # [2,2]
b = torch.tensor([[5, 6], [7, 8]])   # [2,2]

a @ b         # 矩阵乘法（@ 是矩阵乘符号）
a * b         # 逐元素相乘（对应位置相乘，不是矩阵乘法！）
a.T           # 转置
torch.softmax(a, dim=-1)  # 沿最后一维做 softmax
```

**最常犯的错**：`*` 是逐元素相乘，`@` 才是矩阵乘法。注意力里的 $QK^\top$ 必须用 `@`，用错 `*` 就全错了。

---

## 三、autograd：自动求导（PyTorch 的灵魂）

### 3.1 问题：反向传播要算梯度，谁来算？

5.4 讲过反向传播要算 $\frac{\partial L}{\partial w}$。但真实模型有上亿参数，**手工算梯度不可能**。

**PyTorch 的 autograd 自动帮你算**——你只写「前向」，它自动帮你算「反向」。

### 3.2 怎么用（核心 API）

```python
# 1. 创建需要求导的参数
w = torch.tensor([3.0], requires_grad=True)

# 2. 写前向计算
x = torch.tensor([2.0])
y_hat = w * x            # 预测 = 3*2 = 6
y = torch.tensor([8.0])  # 真实值

# 3. 算 loss
loss = (y_hat - y) ** 2   # (6-8)^2 = 4

# 4. 自动求导！
loss.backward()

# 5. 拿到梯度
print(w.grad)   # tensor([-8.])  ← 就是 5.4 里手算的 -8！
```

**看到了吗？** 这就是 5.4 那个手算例子（$x=2, w=3$，梯度 = -8），PyTorch 用 `loss.backward()` 一行自动算出来。**你写前向，它自动算反向**——这是 autograd 的全部意义。

### 3.3 autograd 的原理（简要，追本质）

autograd 本质是**自动应用链式法则**：

- 你写的每一步运算（`w * x`、`(...) ** 2`），PyTorch 都悄悄记下「这一步的局部导数」（动态构建计算图）；
- 调用 `backward()` 时，它从 loss 倒着，按链式法则把各步局部导数**连乘**，算出每个参数的梯度。

**这就是 5.4 链式法则的自动化**。你不用手推任何导数，PyTorch 全包了。

---

## 四、手写 nanoGPT：把理论落成代码

现在把阶段 1 的理论，写成一个能跑的最小 GPT。这是「阶段 1 的毕业考试」，也是算法岗面试最爱考的手写题。

### 4.1 一个 Block（对应 1.2）

```python
import torch
import torch.nn as nn

class Block(nn.Module):
    def __init__(self, d_model, n_head):
        super().__init__()
        self.attn = nn.MultiheadAttention(d_model, n_head, batch_first=True)
        self.ffn = nn.Sequential(
            nn.Linear(d_model, 4 * d_model),   # 升维 4 倍
            nn.GELU(),                         # 非线性
            nn.Linear(4 * d_model, d_model),   # 降维
        )
        self.norm1 = nn.LayerNorm(d_model)     # 注意力的 Pre-Norm
        self.norm2 = nn.LayerNorm(d_model)     # FFN 的 Pre-Norm

    def forward(self, x):
        # 对应 1.2 的两行公式
        x = x + self.attn(self.norm1(x), self.norm1(x), self.norm1(x))[0]  # 注意力 + 残差
        x = x + self.ffn(self.norm2(x))                                     # FFN + 残差
        return x
```

**对照 1.2 看**：这就是那两行 `x = x + 注意力(Norm(x))`、`x = x + FFN(Norm(x))` 的代码。

### 4.2 完整 GPT（对应 1.4）

```python
class GPT(nn.Module):
    def __init__(self, vocab_size, d_model, n_layer, n_head):
        super().__init__()
        self.embed = nn.Embedding(vocab_size, d_model)   # 词嵌入（1.4 的 E）
        self.blocks = nn.ModuleList([Block(d_model, n_head) for _ in range(n_layer)])  # N 层
        self.norm_final = nn.LayerNorm(d_model)          # 最后归一化
        self.lm_head = nn.Linear(d_model, vocab_size)    # LM head（1.4 的 W_LM）

    def forward(self, idx):
        x = self.embed(idx)              # ① 嵌入
        for block in self.blocks:        # ③ 过 N 层
            x = block(x)
        x = self.norm_final(x)           # ④ 归一化
        logits = self.lm_head(x)         # ⑤ 投影回词表
        return logits                    # ⑥ 后续接 softmax 得概率
```

**对照 1.4 看**：这就是六步流程 `嵌入 → 位置 → N 层 → 归一化 → LM head → softmax` 的代码骨架。

### 4.3 训练循环（对应 2.1 预训练 + 5.4 反向传播）

```python
model = GPT(vocab_size=50257, d_model=768, n_layer=12, n_head=12)
optimizer = torch.optim.AdamW(model.parameters(), lr=1e-4)  # 2.5 的 AdamW

for step, (x, y) in enumerate(dataloader):
    logits = model(x)                    # 前向
    loss = F.cross_entropy(logits.view(-1, vocab_size), y.view(-1))  # 交叉熵（5.3）
    optimizer.zero_grad()                # 清零上一步梯度
    loss.backward()                      # 反向传播（5.4，autograd 自动算）
    optimizer.step()                     # 更新参数（2.5 梯度下降）
```

**这一小段浓缩了全部核心**：前向 → 交叉熵 loss → backward（autograd 算梯度）→ step（更新参数）。这就是「训练一个 GPT」的完整循环。

---

## 五、关键工程细节（面试会问）

**Q：`zero_grad()` 是干嘛的？为什么每次都要调？**

> PyTorch 的梯度是**累加**的（默认不会自动清零）。不 `zero_grad()`，上一步梯度会累加到这次，导致梯度算错。所以每次 backward 前必须清零。

**Q：`model.train()` 和 `model.eval()` 的区别？**

> `train()` 开启 dropout（1.5 讲过）、BN 等训练行为；`eval()` 关闭它们，用于推理。推理时必须 `eval()`，否则 dropout 会让结果随机。

**Q：`nn.Linear` 里到底发生了什么？**

> `nn.Linear(in, out)` 就是 $y = xW^\top + b$，矩阵乘法 + 偏置。内部存了权重 `W`（shape `[out, in]`）和偏置 `b`（shape `[out]`）。这就是 5.1 讲的「线性变换」。

---

## 六、面试怎么答

**Q：autograd 是什么？**

> 「PyTorch 的自动求导机制。你只写前向计算，PyTorch 动态构建计算图，记录每一步的局部导数，调用 backward() 时自动按链式法则反向算出所有参数的梯度。本质是 5.4 链式法则的自动化。」

**Q：`*` 和 `@` 的区别？**

> 「`*` 是逐元素相乘，`@` 是矩阵乘法。注意力里的 QK^T 必须用 `@`，用错 `*` 维度对不上、结果全错。」

**Q：手写一个 self-attention？**

> （面试必考题，把 1.1 公式写成代码）
> ```python
> def attention(Q, K, V, mask=None):
>     d_k = Q.size(-1)
>     scores = Q @ K.transpose(-2, -1) / (d_k ** 0.5)   # QK^T / √d_k
>     if mask is not None:
>         scores = scores.masked_fill(mask == 0, float('-inf'))
>     weights = torch.softmax(scores, dim=-1)           # softmax
>     return weights @ V                                 # 加权 V
> ```

---

**下一篇（6.2）**：讲 **HuggingFace Transformers + vLLM 实战**——读模型权重、跑推理、做 LoRA 微调、用 vLLM 加速。


---

## 🔗 相关笔记

- [1.4 完整模型：从输入到「下一个词」](/algorithms/gpt-model)
- [5.4 梯度与反向传播：误差怎么「传回」每一层](/algorithms/backpropagation)
