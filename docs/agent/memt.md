---
title: MemT-1.0：Memory-Native Evolution
description: 记忆不该是外挂的数据库，而应该是长在模型参数里、每完成一步交互就自己演化一次的「动态参数」。
date: 2026-12-01
category: Agent
tags:
  - 精读
  - 记忆
  - 原生记忆
  - MemT
readingTime: 约 22 分钟
---

# MemT-1.0：Memory-Native Evolution

> 论文：*MemT-1.0: Towards Memory-Native Evolution*（arXiv:2610.26825v2）
> 作者机构：MemTensor Team
> 本文档是 Metis 精读笔记的**续篇**：Metis 提出「记忆是一个矩阵 M」，MemT-1.0 把这套东西真正工程化，并解决了 Metis 遗留的一个致命问题——**记忆更新的数值稳定性**。重点把架构里的每一个数学公式逐项拆开，讲清楚「每个符号是干什么的、为什么这么设计」。
> 代码：https://github.com/MemTensor/MemT-1.0 ；模型：https://huggingface.co/collections/MemTensor/memt-1

---

## 0. 一句话结论

> 记忆不该是外挂的数据库，而应该是**长在模型参数里、每完成一步交互就自己演化一次的「动态参数」**。MemT-1.0 用一个「三门控 + 线性注意力式矩阵更新」的原生记忆块实现这件事，再用「对称化修正」让这个更新在长序列上不发散，最后用「多专家存储 + 全上下文蒸馏」把它做到能上生产的规模。

---

## 1. 论文在解决什么问题（相比 Metis 的进化）

### 1.1 目标：让记忆成为模型的「原生能力」

论文开篇的愿景叫 **Memory-Native Evolution（记忆原生进化）**：让记忆成为基础模型的一种**内在能力**，模型能持续地积累、利用信息，而不是靠外部的检索/拼接/重读。

Metis 已经证明了这条路可行（把记忆做成矩阵 M，用线性注意力读写）。MemT-1.0 要解决的是把这条路**走扎实**的三个工程问题：

1. **数值稳定**：Metis 的更新规则在长序列上可能发散（附录 C 严格证明了这一点）；
2. **容量扩展**：单个记忆矩阵 $d_k\times d_v$ 容量有限，怎么放大；
3. **规模化训练**：怎么用大规模数据把「原生记忆」训练出来。

### 1.2 形式化：记忆 = 会随时间变化的参数

多步场景 $t \in \{1,2,\dots,T\}$ 里，参数 $\theta_t$ 不再是固定的：

$$\theta_{t+1} \sim P(\cdot \mid X_t, Y_t; \theta_t)$$

> **这是全篇的题眼**：每完成一步交互（拿到输入 $X_t$、生成回复 $Y_t$），模型参数本身就被更新一次。记忆不是「存进数据库」，而是「写进参数」。

而生成仍然和普通模型一样，是标准的自回归：

$$y_{t,k} \sim P(\cdot \mid X_t, Y_{t,<k}; \theta_t)$$

把参数 $\theta_t$ 拆开看，它由三部分组成：

| 组成部分 | 符号 | 是否随 $t$ 变化 | 含义 |
|---|---|---|---|
| 骨干参数 | $\theta_b$ | 否（冻结） | 模型的基础能力 |
| 超记忆参数 | $\phi$ | 否（离线训练好，在线固定） | 「怎么记」的方法 |
| 动态记忆状态 | $\{M^{(l)}_t\}$ | **是（在线演化）** | 「记住了什么」 |

> 一句话：**$\theta_b$ 和 $\phi$ 是「能力」，$M_t$ 是「记忆」**。在线时只有 $M_t$ 在变——这和 Metis 笔记第 10 节「误解 1」讲的完全一致：更新记忆 ≠ 自我进化。

---

## 2. 记忆状态与三个门控

### 2.1 记忆矩阵：多通道

本地记忆状态是一个**多通道矩阵**：

$$M^{(l)}_t \in \mathbb{R}^{H_{kv} \times d_k \times d_v}$$

- $d_k$：记忆键（key）的维度；
- $d_v$：记忆值（value）的维度；
- $H_{kv}$：**通道数**（这是相比 Metis 的新增维度）。

相比 Metis 的两个关键变化：

1. **去掉归一化向量 S**：Metis 读记忆时用 $Q M \div (Q S)$ 做归一化，MemT 改用它更简洁的 RMSNorm；
2. **引入多通道**：$H_{kv}$ 个并行的记忆子空间，每条信息可以被拆到不同通道里，互不干扰。

新轨迹开始时 $M^{(l)}_t = 0$（一张白纸）。

### 2.2 三个门：这套机制的灵魂

记忆的写和读都由门控决定，三个门分别是：

**① erase gate（擦除门）** —— 决定「擦掉多少旧记忆」：

$$\beta^{(l)}_t = \sigma\big(\tilde H^{(l)}_t W^{(l)}_\beta\big)$$

**② write gate（写入门）** —— 决定「写进多少新信息」：

$$\omega^{(l)}_t = \sigma\big(\tilde H^{(l)}_t W^{(l)}_\omega\big)$$

（$\sigma$ 是 sigmoid，输出落在 $(0,1)$，天然就是个「比例」。）

**③ forget gate（遗忘门，也叫 log-decay）** —— 决定「旧记忆按多快的速度衰减」：

$$\lambda^{(l)}_{t,h} = -\exp\big(s^{(l)}_h\big) \odot \text{Softplus}\big(F^{(l)}_t W^{(l)}_{\lambda,h} + b^{(l)}_{\lambda,h}\big), \qquad F^{(l)}_t = \tilde H^{(l)}_t W^{(l)}_f$$

这个公式要重点拆，因为它藏着「log-decay」这个名字的由来：

- **Softplus$(x)=\ln(1+e^x)$**：输出**恒为正**（这是 softmax 的「平滑版」，永远 $>0$）；
- **$-\exp(s_h)$**：前面这个系数**恒为负**（因为 $\exp$ 恒正，加了负号）；
- 两者相乘 ⇒ **$\lambda$ 恒为负**。

**为什么故意要负数？** 因为后面遗忘用 $\exp(\lambda)$ 当衰减因子：

$$\lambda < 0 \implies \exp(\lambda) \in (0,1) \implies \text{天然的「遗忘系数」}$$

> 「log-decay」的意思：**在 log 空间里学衰减率**。如果直接让模型学一个 $(0,1)$ 的衰减系数，数值范围太小、梯度不好；改成学 log 值（可以取任意实数），再套 $\exp$ 压回 $(0,1)$，数值上稳定得多。

---

## 3. 写过程：Stable GDN-2 更新（全篇最关键公式）

写记忆分三步走：**先遗忘 → 再擦除 → 再写入**。

### 3.1 稳定化键 U

先算一个「稳定化」的键：

$$U^{(l)}_{t,i} = \sqrt{\;\beta^{(l)}_{t,i} \odot K^{(l)}_{t,i}\;}$$

> 注意这里对 $\beta$ **开根号**。这不是随手写的，正是附录 C 里「对称化修正」的结果——第 7 节会证明为什么必须开根号。

### 3.2 核心更新方程

$$\boxed{\;\tilde M^{(l)}_{t,i,h} = \big[I - U^\top_{t,i,h} U_{t,i,h}\big] \cdot D^{(l)}_{t,i,h}\, \tilde M^{(l)}_{t,i-1,h} \;+\; U^\top_{t,i,h}\big(\omega^{(l)}_{t,i,h} \odot V^{(l)}_{t,i,h}\big)\;}$$

其中遗忘对角矩阵 $D^{(l)}_{t,i,h} = \text{Diag}\big[\exp(\lambda^{(l)}_{t,i,h})\big]$，初始化 $\tilde M^{(l)}_{t,0,h} = M^{(l)}_{t,h}$，一个 turn 更新完得到 $M^{(l)}_{t+1,h} = \tilde M^{(l)}_{t,L_t,h}$。

**逐项拆解**：

| 项 | 符号 | 物理含义 |
|---|---|---|
| 遗忘 | $D_{t,i,h}\,\tilde M$ | 旧记忆按对角衰减因子 $\exp(\lambda)$ 逐通道衰减 |
| 擦除 | $\big[I - U^\top U\big]$ | 把记忆中「沿 $U$ 方向」的分量抹掉 |
| 写入 | $+\;U^\top(\omega \odot V)$ | 把加权的新 value 用外积写进去 |

**关键结构**：$I - U^\top U$ 是一个「**投影减法**」——$U^\top U$ 是往 $U$ 方向投影的秩一矩阵，$I$ 减掉它，就得到「沿 $U$ 方向的抹除算子」。

> 这套「外积擦除 + 外积写入」来自 DeltaNet 家族（GDN-2 = **Gated DeltaNet-2**）。它是**线性注意力式状态更新**：全程无 softmax、无归一化，复杂度是常数 $O(d)$。

**更新是 token-level 的**：一个 turn 内每个 token 依序更新一次。这相比 Metis 的「先挑重要 token 再写」（top-ρ 稀疏选择）更平滑——Metis 是「要么写、要么不写」的硬选择，MemT 改成每个 token 用门控**连续地**决定「写多少、擦多少」。

---

## 4. 读过程：线性注意力 + 输出门

读记忆就是「query 查矩阵」：

$$R^{(l)}_{t,h} = \frac{Q^{(l)}_{t,h} M^{(l)}_{t,h}}{\sqrt{d_k}}, \qquad Q^{(l)}_{t,h} = \text{L2Norm}\big(\tilde H^{(l)}_t \tilde W^{(l)}_{Q,h}\big)$$

- **$Q M$（线性注意力）**：展开就是 $\sum_i (Q\cdot K_i) V_i$，即「按 query 与各 key 的相关度，对 value 加权求和」——和 Metis 笔记里讲的是同一件事；
- **$\div\sqrt{d_k}$**：数值缩放，防止数字过大；
- **L2Norm**：对 query 和 key 做**长度归一化**，这是去掉 Metis 归一化向量 S 之后的新归一化方式。

然后用一个 **output gate（输出门）** 加权：

$$G^{(l)}_{t,h} = \tilde H^{(l)}_t W^{(l)}_{g/d} W^{(l)}_{g/u,h}$$

最终 memory attention：

$$A^{(l)}_{mem,t} = \text{Concat}^{H_q}_{h=1}\Big[\text{RMSNorm}(R^{(l)}_{t,h}) \odot \text{SoftCapSiLU}(G^{(l)}_{t,h})\Big]$$

其中 SoftCapSiLU 是加了「软上限」的 SiLU：

$$\text{SoftCapSiLU}(x) = \tau \tanh\!\Big(\tfrac{\text{SiLU}(x)}{\tau}\Big), \qquad \text{SiLU}(x) = x\,\sigma(x), \quad \tau = 2$$

> **$\tanh$ 的作用**：把门控值压进 $(-\tau, \tau)$，防止门控数值爆炸——这是训练稳定性的一个工程手段（论文说 soft cap 上限 2.0，就是这里的 $\tau=2$）。

最后，memory attention 和 backbone 原注意力输出**相加**（parallel attention，并行而非串行）：

$$A^{(l)}_{t,k} = A^{(l)}_{ori,t,k} + A^{(l)}_{mem,t,k}$$

> 和 Metis 一样，都是「原注意力 + 记忆注意力」的并行融合，但 Metis 用的是标量 $\gamma$ 加权，MemT 直接相加（门控已含在 SoftCapSiLU 里）。

---

## 5. Mixture-of-Storage (MoS)：记忆容量扩展

记忆矩阵 $M \in \mathbb{R}^{d_k\times d_v}$ 容量有限，怎么放大？MemT 的答案是**把记忆做成「专家」**：

$$M^{(l)}_{t,\text{MoS}} = \big\{M^{(l)}_{t,e}\big\}_{e=1}^E \in \mathbb{R}^{E \times H_{kv} \times d_k \times d_v}$$

### 5.1 稠密路由（和普通 MoE 的关键区别）

普通 MoE 是**稀疏路由**（每个 token 只激活 top-k 个专家）。MoS 用**稠密路由**——**每个专家都参与计算**，路由概率 $\alpha$ 决定「从各专家读多少、写多少」。

两个独立路由器分别控制读和写，**共享同一套专家地址矩阵** $C^{(l)} \in \mathbb{R}^{E\times d_{addr}}$：

$$\alpha^{(l)}_{u,t} = \text{Softmax}\big(\tilde H^{(l)}_t W^{(l)}_{route/u} C^{(l)\top}\big) \in \mathbb{R}^{L_t \times E}$$

$$\alpha^{(l)}_{s,t} = \text{Softmax}\big(\tilde H^{(l)}_t W^{(l)}_{route/s} C^{(l)\top}\big) \in \mathbb{R}^{L_t \times E}$$

> **设计巧思**：读和写用两套投影 $W_{route/u}$、$W_{route/s}$，但共享同一套地址 $C$。这样「同一份信息」在读和写时能对到同一个专家；而两套投影又让读、写能各自学会不同的路由策略。

### 5.2 读融合（加权读）

每个专家独立读，最后加权求和：

$$A^{(l)}_{mem,t,i} = \sum_{e=1}^E \alpha^{(l)}_{u,t,i,e}\; A^{(l)}_{mem,t,i,e}$$

### 5.3 写缩放（路由缩放控制）

写的时候，路由概率 $\alpha_s$ 作为**系数**调制擦除门和写入门（遗忘门不缩放）：

$$\tilde\beta^{(l)}_{t,e} = \alpha^{(l)}_{s,t,e} \odot \beta^{(l)}_{t,e}, \qquad \tilde\omega^{(l)}_{t,e} = \alpha^{(l)}_{s,t,e} \odot \omega^{(l)}_{t,e}, \qquad \tilde\lambda^{(l)}_{t,e} = \lambda^{(l)}_{t,e}$$

然后套用和单个专家一样的更新：

$$U^{(l)}_{t,e} = \sqrt{\tilde\beta^{(l)}_{t,e} \odot K^{(l)}_{t,e}}$$

$$\tilde M^{(l)}_{t,i,e,h} = \big[I - U^\top U\big]\tilde D^{(l)}_{t,i,e,h}\tilde M^{(l)}_{t,i-1,e,h} + U^\top\big(\tilde\omega^{(l)}_{t,i,e,h}\odot V^{(l)}_{t,i,e,h}\big)$$

> 一句话总结 MoS：**记忆容量随专家数 $E$ 线性扩展**，而路由概率 $\alpha$ 就像「读写指针」，决定每份信息该进哪个专家、从哪个专家取。

---

## 6. 训练目标：面向「全上下文教师」的蒸馏

训练思路很清晰：**让「只带记忆、看不到历史文本」的学生，模仿「带全上下文的教师」**。

### 6.1 教师 vs 学生

- **教师**（带完整上下文的 backbone）：
$$q_{t,k}(v) = P\big(v \mid C_{<t}, X_t, Y_{t,<k}; \theta_b\big)$$

- **学生**（MemT，历史由记忆状态 $M_t$ 代替）：
$$p_{t,k}(v) = P\big(v \mid X_t, Y_{t,<k}; \theta_b, \phi, M_t\big)$$

其中 $C_{<t} = S_1\|\cdots\|S_{t-1}$ 是此前所有 turn 的文本历史，$M_t$ 是它被「压缩」进记忆后的等价物。

### 6.2 Top-K 截断 + 前向 KL

教师输出只保留 **Top-K**（$K=64$）个 token，重新归一化：

$$\hat q_{t,k}(v) = \frac{q^{T_d}_{t,k}(v)}{\sum_{u\in K_{t,k}} q^{T_d}_{t,k}(u)},\quad v\in K_{t,k},\quad \text{其余置 0}$$

然后用**前向 KL 散度**蒸馏：

$$\ell^{KL}_{t,k} = T_d^2 \sum_{v\in K_{t,k}} \hat q_{t,k}(v) \log\frac{\hat q_{t,k}(v)}{p^{T_d}_{t,k}(v)}$$

再叠加标准 next-token 交叉熵：

$$\ell^{CE}_{t,k} = -\log p_{t,k}(y_{t,k})$$

### 6.3 总损失

$$\mathcal{L}(\phi) = \frac{1}{N_{spt}}\sum_{b\in B}\sum_{t,k} m^{(b)}_{t,k}\Big[\lambda_{KD}\,\ell^{KL,(b)}_{t,k} + \lambda_{CE}\,\ell^{CE,(b)}_{t,k}\Big]$$

- $m^{(b)}_{t,k}\in\{0,1\}$：哪些位置参与监督（历史 token 参与记忆构建但不直接拿 loss）；
- 两个阶段：**CPT（续预训练）用 CE**，**后训练用 KL 蒸馏**；
- **只优化记忆参数 $\phi$，backbone $\theta_b$ 冻结**。

> 核心机制：虽然历史 token 不直接拿 loss，但**响应 token 的梯度会通过「记忆读出 + 更早的存储操作」反向传播回去**——这让模型学会了「哪些历史该保留、该怎么用」。

---

## 7. 附录 C：GDN-2 的稳定性分析（数学最硬核的部分）

这是全篇最有含金量的地方，它解释了**为什么主文里 $U = \sqrt{\beta\odot K}$ 要开根号**。

### 7.1 稳定性判据：算子范数必须收缩

考虑一般递归：

$$S_t = P_t S_{t-1} + B_t$$

假设 $\|P_t\|\le\rho$、$\|B_t\|\le R$，展开可得：

$$\|S_t\| \le R\sum_{j=0}^{t-1}\rho^j = \begin{cases} R\frac{1-\rho^t}{1-\rho} \to \frac{R}{1-\rho}, & \rho<1\ \text{(有界/稳定)}\\[4pt] tR, & \rho=1\\[4pt] R\frac{\rho^t-1}{\rho-1} \to \infty, & \rho>1\ \text{(发散)} \end{cases}$$

> **结论：$\rho < 1$（算子范数收缩）是记忆状态不发散的前提。** 这是后面所有分析的标尺。

### 7.2 原始 GDN-2 为什么不稳定

GDN-2 的向量形式：

$$S_t = \big(I - k^\top(b\odot k)\big)D_t S_{t-1} + k^\top(w\odot v_t)$$

令 $A = I - k^\top(b\odot k)$。**问题出在 $A$ 不对称**：擦除幅度用 $a = b\odot k$ 计算，却沿 $k$ 方向施加。

把 $a$ 分解为平行于 $k$ 的分量和垂直分量（$e\perp k$，$\gamma^2 = m-\rho^2$）：

$$a = \rho k + \gamma e$$

在 $\{k, e\}$ 基下：

$$A = I - k^\top a = \begin{pmatrix} 1-\rho & -\gamma \\ 0 & 1 \end{pmatrix} \oplus I_{K-2}$$

**关键发现在那个非对角元 $-\gamma$**：

$$e A^\top = e - \gamma k \implies \|eA^\top\|^2 = 1 + \gamma^2 \ge 1$$

> 只要 $\gamma \neq 0$（即 $a$ 不和 $k$ 共线），沿 $e$ 方向就会**放大能量**，导致递归不稳定。稳定前提苛刻到 $\gamma = 0 \iff b\odot k \parallel k$。

进一步算 $A$ 的谱范数：$1 \le \|A\|^2 < \frac43$，即 $\|A\| < \frac{2}{\sqrt3}$。要整体收缩，需遗忘门满足：

$$d < \frac{\sqrt3}{2} \approx 0.866$$

这带来的代价是 forget gate 半衰期：

$$t_{1/2} = \frac{\ln 2}{-\ln d} = \frac{\ln 2}{-\ln(\sqrt3/2)} \approx 4.82\ \text{个 token}$$

> **只有约 5 个 token！** 也就是说，原始 GDN-2 为了不爆炸，被迫把遗忘设得极快——这等于「为了稳定而牺牲长程记忆」，对一个记忆模型来说是不可接受的。

### 7.3 解决方案：对称化修正（Symmetrization Fix）

问题根源：$A = I - k^\top k\,\text{Diag}(b)$ 中 $\text{Diag}(b)$ 只挂在一边，导致 $A$ 不对称。

**修法：把 $\sqrt{b}$ 对称地分到两个 $k$ 上**：

$$A = I - \text{Diag}(\sqrt{b})\,k^\top k\,\text{Diag}(\sqrt{b}) = I - (\sqrt{b}\odot k)^\top(\sqrt{b}\odot k)$$

这就得到 **Stable GDN-2 (SGDN-2)**：

$$S_t = \Big(I - (\sqrt{b_t}\odot k_t)^\top(\sqrt{b_t}\odot k_t)\Big) D_t S_{t-1} + (\sqrt{b_t}\odot k_t)^\top(w_t\odot v_t)$$

**几何意义**：对称化后，erase 独立地作用在 $u=\sqrt{b}\odot k$ 的平行分量和正交补上，两者**互不耦合**。只考虑 erase（$D=I$、无写入）时，平行分量被缩放到 $1-\|u\|^2$，正交分量完全不变。因为 $0<\|u\|^2<1$，映射沿 $u$ 收缩、不扩张任何正交方向——**整体非扩张（non-expansive），天然稳定**。

对比：原始 GDN-2 的 erase 用 $a=b\odot k$ 算幅度却沿 $k$ 修正，对正交输入 $y=e$ 会得到 $y' = e - \gamma k$，范数从 $1$ 变到 $\sqrt{1+\gamma^2}$——正是那个 $\gamma$ 项在「放大」。

> **所以主文里 $U_{t,i} = \sqrt{\beta_{t,i}\odot K_{t,i}}$ 那个开根号，本质就是 SGDN-2 的对称化**：把 erase 门 $\beta$ 开方后对称地作用于键 $K$，让 $I - U^\top U$ 成为真正的对称投影减算子，从而让记忆状态在长序列上稳定，同时不必牺牲遗忘门的长程表达能力。

---

## 8. 全文主线回顾

1. 记忆被形式化为「每步交互后更新一次的参数」$\theta_{t+1} \sim P(\cdot \mid X_t, Y_t; \theta_t)$；
2. 参数拆成冻结骨干 $\theta_b$ + 可训练超记忆 $\phi$ + 动态记忆状态 $M_t$；
3. **写**：三个门控（erase / write / forget）驱动 Stable GDN-2 更新——先遗忘、再擦除、再写入，全程线性注意力式外积；
4. **读**：query 查矩阵（线性注意力），经输出门 SoftCapSiLU 加权，与骨干注意力并行相加；
5. **扩展**：MoS 多专家 + 稠密路由，容量随专家数线性增长；
6. **训练**：面向全上下文教师的 Top-K KL 蒸馏，只训记忆参数；
7. **稳定**：附录 C 证明原始 GDN-2 不对称导致发散，对称化修正让它变成非扩张映射。

---

## 附：论文其他关键信息速查

- **骨干**：Qwen3.6-35B-A3B（MemT-1.0-Nano）、DeepSeek-V4-Flash（MemT-1.0-Flash）。
- **训练**：34B token；两阶段（CPT 用 CE + 后训练用 KL 蒸馏）；只优化记忆参数，骨干冻结。
- **蒸馏**：Top-K=64，温度 $T_d=1.0$。
- **优化器**：AdamW（$\beta_1=0.9,\ \beta_2=0.999,\ \epsilon=10^{-8}$），weight decay 0.01，梯度裁剪 1.0；骨干 BF16、数值敏感组件 FP32。
- **效率（128K 上下文）**：端到端推理约 **1.86× 加速**，持久存储相比全上下文 KV cache **减少 66×**（256K 下仅 40 MiB vs 5.061 GiB）。
- **记忆基准**：在 MemBench、ImplicitMemBench、PersonaMem、LoCoMo、MemOps 等 11 个基准上，平均优于参数记忆基线，且与检索增强方法相当，同时基本保持通用能力。
- **附录 C 稳定性结论**：原始 GDN-2 需 $d < 0.866$（半衰期仅约 4.82 token）才能稳定；对称化修正后得到非扩张更新，无需牺牲长程记忆。


---

## 阅读导航与关联

- [Agent 专题精读目录](/agent/deep-reads-index)
