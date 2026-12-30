---
title: FineWeb 12：时间批次与合成数据
description: 不同时间批次的语料有什么差别，合成数据又怎样影响代理指标。
date: 2026-12-29
category: 算法
tags:
  - 精读
  - FineWeb
  - 时间分布
  - 合成数据
  - 代理指标
  - 统计
readingTime: 约 24 分钟
---

# FineWeb 12：时间批次与合成数据

> **原文位置**：Bonus: CommonCrawl over time → Benchmark performance by crawl及Synthetic data。两段相邻补充主题按原顺序合为一篇，保留实验与图表，不因“Bonus”省略关键机制。
> **范围**：抓取批次与内容时间、两run末checkpoint平均、批次图、双轴合成代理图、来源／污染／因果边界、教学统计实现和相关后续研究。13总结留到下一次。
> **核验日期**：2026-12-29（Asia/Shanghai）。实时读取固定源HTML、两张原PNG／对应全部任务JSON及公开notebook，目视检查原图；本地执行标准库教学测试与公开图数据复算。未重训192模型、未统计全量网页或校准真实合成比例；原CSV与完整代理统计器未恢复。
> **上一篇**：[11 · 教育筛选与实验结果](/algorithms/fineweb-11-edu-results)。
> **目录**：[FineWeb阅读目录](/algorithms/fineweb-index) · [大模型学习笔记总览](/algorithms/llm-notes-overview)。

## 阅读导航

- [全景与问题](#一这一节大概是干什么的)
- [时间不是质量标签](#二三个时间与批次分布)
- [实验与读图](#三原图一逐抓取批次的模型成绩)
- [两run不等于六独立训练](#四末checkpoint平均与不确定性)
- [未解释的原因](#五批次差异怎样归因)
- [指标、单位与关联](#六原图二合成用语代理的双轴图)
- [假阳性、假阴性与贝叶斯](#七代理为什么不能直接识别比例)
- [收益与坍塌边界](#八合成混入与递归训练不是一回事)
- [代码和验证范围](#九标准库教学实现与cli)
- [外部信息和长期边界](#十相关后续研究与验证机制)
- [面试与收束](#十一面试答案与下一篇)
- [一手材料](#参考资料)

---

## 一、这一节大概是干什么的？

**类别：预训练语料时间分布分析、代理指标与实验归因。**

前面分析过滤方法，本节增加“不同抓取时间的数据是否具有相同训练价值”这一维度。作者先发现批次成绩差异，再检查近期较高成绩是否可能与网上增加的LLM生成内容有关。[^original]

```text
不同批次 → 相同前处理／分别抽样训练 → 批次成绩差异
        → 检查来源、benchmark污染等因素（未得确定解释）
        → 以特征用语频率检查合成内容假设（代理而非真值）
```

贡献是揭示差异、提供可核查趋势线索；局限是**观察相关不等于解释原因**。这不是合成数据生成配方，不能说新网页一定更好或合成数据一定有益。

贯穿例子：一个新批次可能同时增加教程、生成文本及评测相关内容。成绩提高并不自动告诉我们哪项改变起作用。11已表明多任务成绩会有取舍，本节也不把aggregate当全部能力。

两张重要原图分别讲解；原文事实、图表复算、教学公式和改进建议均分开标注。

## 二、三个时间与批次分布

### 2.1 抓取时间、内容时间与训练时间

以CC-MAIN-2023-14为例，抓取批次不等于文章发布时间，也不等于模型训练时间。后缀14是抓取命名中的周标识，不是第14个实验。CommonCrawl命名背景见[01 · 来源与规模](/algorithms/fineweb-01-source)。[^original]

例子：2024批次可能再次抓到2015教程。网页有更新或被重抓，不能据批次日期断言每篇是全新的内容；旧内容也未必没有训练价值。

### 2.2 批次是数据组成，不只是日期

批次可能改变来源域名、题材、长度、格式、重复、知识时效、生成内容及评测相关知识。此处是应检查的机制因素，不是作者已经找出的全部原因。

例子：两个批次总token一样，一个教程较多、另一个促销较多；模型受到不同分布影响。比较“年份”实际上还比较这些组成变化，不能把日期本身当作质量原因。

## 三、原图一：逐抓取批次的模型成绩

![FineWeb原图：各抓取批次的代理训练成绩](/images/notes/fineweb/12-score-by-crawl.png)

*原图：Benchmark performance by crawl小节，`assets/images/score_by_dump.png`，网页无独立图号。固定Space revision `1b55b511817f80d5ceaa822a58070ed3685831c5`，2026-12-29保存并目视核对。静态PNG不展示误差条；交互JSON另有error字段，不等同同一显示。[^crawl-plot]*

### 3.1 原文实际训练设计

对每批：基础过滤与MinHash去重→随机27B token→训练1.8B代理模型；另抽27B训练第二个模型。两次各取最后3个checkpoint，共6点取平均。作者报告192模型、超过60,000 H100 GPU-hours。[^original]

公开JSON有96个单批次点和一条96点连接线，共97 traces；连接线不是第97批。192与96×2相符，不因此声称恢复每个模型日志。[^crawl-plot]

这里不加入FineWeb-Edu筛选，也不把03多数短实验28B、11的8B或1.82B自动代入本节1.8B／27B配置。训练量是每次抽样曝光，不是该批全部候选池大小。

### 3.2 怎样读图？

1. 横轴按批次顺序展示、标年份，颜色区分年；每年抓取次数不同。
2. 绘图notebook用位置序号画点，**不是连续等距时间轴**；灰线只连接趋势，点间距离不能当真实天数。
3. 纵轴aggregate，不是每批教育分、原始数据量或更新时间。
4. 看同年及跨年的起伏：不是严格单调上升，末期几个批次较高。
5. 纵轴不从0开始，视觉差距不能当成绩倍数；精确值用JSON。

例子：2018附近低谷与随后上升表明不能只用“更晚”单调预测质量。此图也不是单个模型随训练时间上升的曲线：每个点对应不同批次训练的模型汇总。

### 3.3 公开值与差值

| 批次 | aggregate均值 | JSON error_y.value |
|---|---:|---:|
| 2013-48 | 0.41771392 | 0.00216671 |
| 2023-14 | 0.43279184 | 0.00405914 |
| 2024-10 | 0.43582472 | 0.00177358 |
| 2024-18 | 0.43749719 | 0.00415285 |

数值来自发布JSON，非本次训练。96均值均与对应八个任务家族`acc_norm`平均一致；内部任务细节仍见03。[^crawl-plot]

\[
100(0.4374971886-0.4177139234)\approx1.978327\text{个百分点}
\]

乘100将小数成绩差转换为百分点，不是相对百分比。本表末期与某个旧批对照只说明其公开差值，不能代替对全批次的统计模型或因果分析。

## 四、末checkpoint平均与不确定性

### 4.1 两run各三点的均值

对原文叙述做教学形式化：

\[
\bar S_c=\frac16\sum_{r=1}^{2}\sum_{k=1}^{3}S_{c,r,k}
\]

- \(c\)：抓取批次；\(r\)：两次训练；\(k\)：各run最后三个checkpoint。
- \(S_{c,r,k}\)：该点的评测成绩。
- \(\bar S_c\)：展示均值；分母6对应两run×三点，不是六run。

教学例子：A的0.420／0.421／0.422，B的0.424／0.425／0.426，六点总2.538，均值0.423。取多个后期点减少单点依赖，但同run的连续checkpoint相关，不是独立训练样本。

### 4.2 标准差不自动成为置信区间

若把教学例的6个值记作\(z_j\)，描述其离散程度：

\[
s=\sqrt{\frac{\sum_{j=1}^{6}(z_j-\bar z)^2}{6-1}}
=\sqrt{\frac{0.000028}{5}}\approx0.00236643
\]

\(j\)为点序号，\(\bar z\)是均值，\(s\)是六值的样本标准差。分母5属于样本标准差定义；**不能因此认定独立样本条件成立，也不能直接以\(s/\sqrt6\)宣称独立训练标准误**。

可先看两个run的各自尾部均值，区分run间变化与run内checkpoint变化；但仅两个run仍不足以保证可靠置信区间。六点平均不把独立训练数量变为六。

### 4.3 PNG、JSON与notebook的证据边界

静态PNG没有误差条；JSON中有error_y字段。公开notebook按runname分组、step倒序取末6行计算mean及pandas标准差，静态errorbar调用被注释。[^crawl-notebook]

原文说两run各3点，而notebook取末6行不能在缺原CSV时保证恰好每run3点。原CSV未取得，不能恢复runname与seed、每行、误差字段的完整来源，也不从字段名推导95%区间。

第九节代码按明确run分组各取3点，是教学实现，不冒充原notebook的历史执行。原文段落不足以证明所有批次差异显著；作者的观察与我们已核验的统计证据分开。

## 五、批次差异怎样归因？

### 5.1 原文未找到确定解释

作者检查常见URL变化和可能benchmark contamination，但没有得到conclusive explanation。[^original]这不等于完全排除了污染，也不等于证明是合成内容或日期本身造成。

公开check_decontamination notebook只有读取未取得CSV、按ngram/task聚合及导出，不能据此宣布完整检测过程已经复现或无污染。[^crawl-notebook]

### 5.2 为什么同时变化不足以归因？

教学例子：某批次教程更多、生成文本更多、评测相关知识也更多；成绩变高，无法由同一时期相关性分离贡献。来源、处理和样本规模也可能造成共同趋势。

建议验证：同批对照明确处理、按域名／题材／长度分层或匹配、固定模型预算与评测，检查去污染敏感性、多次抽样和长训练。这些是建议，不是原文已完成结果；也不能以代理短语标识出“真合成组”后直接当无偏实验。

## 六、原图二：合成用语代理的双轴图

![FineWeb原图：合成用语代理与批次模型成绩](/images/notes/fineweb/12-synthetic-proxy.png)

*原图：Synthetic data小节，`assets/images/synth_data_contamination.png`，网页无独立图号。蓝柱读右轴Synthetic proxy Words Ratio，深色折线读左轴Aggregate Score；红虚线标记ChatGPT发布的时间背景。固定源／核验日期同上，图片未改绘。[^proxy-plot]*

### 6.1 原文的七个代理用语

`delve`、`as a large language model`、`it's important to note`、`rich tapestry`、`intertwined`、`certainly!`、`dive into`。作者将其频率当作可能生成内容的proxy，不是真实来源标签。[^original]

“合成内容进入语料”与“评测数据进入训练”不是同一污染概念，不能因图标题含Contamination就混同第五节的benchmark检查。

### 6.2 双轴不能比较高度或推出因果

- 蓝柱与折线使用不同尺度，各读各的轴；不能把柱顶与折线高度直接比较。
- 右轴微量级比率不是0～1的合成比例；左轴成绩也不是来源概率。
- 横轴是批次类别位置，不是连续均匀时间。
- 红线标记发布时间背景，不是随机实验分组、因果断点证明或统计显著性。

公开JSON包含22批代理值及22成绩点；成绩逐项等于第一图相应批次均值，是复用结果展示关联，不是新的独立训练验证。[^proxy-plot][^crawl-plot]

### 6.3 代理数值与单位边界

| 批次 | 发布proxy比率\(q\) | \(10^6q\) |
|---|---:|---:|
| 2023-14 | \(4.09270848\times10^{-6}\) | 4.09 |
| 2024-10 | \(1.64525845\times10^{-5}\) | 16.45 |
| 2024-18 | \(2.18018964\times10^{-5}\) | 21.80 |

\[
q_{2024-18}/q_{2023-14}\approx5.327009
\]

这是发布比率约5.33倍，不是合成网页比例5.33倍。\(10^6q\)仅帮助读微量级数字；本次未恢复短语统计器的匹配、分母及文本归一化，不改写成“每百万文档”或“生成token占比”。[^proxy-plot]

原文说到2023-14附近之前频率大致稳定、近期快速增加，并以2022年末ChatGPT发布作为背景。[^original]不把某个后期批次强说成ChatGPT立即导致的因果分界。

## 七、代理为什么不能直接识别比例？

### 7.1 假阳性、假阴性与来源识别

人类文章引用“as a large language model”会命中；模型生成的数学解释可能完全不含七个词。命中不等于生成，不命中也不等于人类。

内容可能混合、改写、引用，来源标签也需要定义到文档、片段或token层级。原文不是逐页合成检测器，不给关键词贴上客观真值属性。

### 7.2 混合模型的本质

下面以**文档命中事件**建教学模型，不冒充原图未知的历史分母：

\[
q_t=a_tp_t+b_t(1-p_t)
\]

- \(t\)：时期；\(p_t\)：真实合成文档比例。
- \(a_t=P(\mathrm{命中}\mid\mathrm{合成},t)\)：合成命中概率。
- \(b_t=P(\mathrm{命中}\mid\mathrm{人类},t)\)：误命中概率。
- \(q_t=P(\mathrm{命中}\mid t)\)：观察文档命中率。

这是全概率公式。\(q_t\)上升可能由\(p_t\)、\(a_t\)、\(b_t\)变化引起；例如人类更常讨论AI，使误命中增大。即使真实合成比例固定，代理也未必固定。

若\(a,b\)已可靠标定、跨期稳定且\(a\ne b\)，教学上可解\(p=(q-b)/(a-b)\)；未标定或分布漂移时不能识别真实比例。该反解不是作者实际采用的估计器。

原文“合成数量不变则频率大致稳定”还依赖用词、来源与处理等其他因素相对稳定。不能由一句假设省略这些条件。

### 7.3 贝叶斯手算与基率

教学假设\(p=0.01,a=0.8,b=0.05\)：

\[
P(\mathrm{合成}\mid\mathrm{命中})=
\frac{ap}{ap+b(1-p)}=
\frac{0.8\times0.01}{0.8\times0.01+0.05\times0.99}
\approx0.1391304
\]

分子0.008为真合成且命中，分母0.0575还含人类误命中0.0495。即约13.91%，不是80%。低基率使误命中大量涌入；本例并非实际检测器的校准结果。

## 八、合成混入与递归训练不是一回事

### 8.1 原文结论到哪一步？

作者认为近期代理变化没有明显伴随小规模成绩恶化，可能有益，但明确不能据该简单测试断言生成内容改善新批次，较大训练是否同样成立也不清楚。[^original]

可靠分层：观察到代理变化→提出生成内容增加假设→尚未分离因果效应。不能说合成数据普遍无害或作者已证明收益。

### 8.2 三种训练场景要分开

| 场景 | 本质 | 与本节关系 |
|---|---|---|
| 抓取混合生成内容 | 网页中人类／模型／引用混合，来源常未知 | 本节观察的可能情形 |
| 有目的生成与验证 | 按任务设计数据，过滤或验证输出 | 不是该词频测试直接验证的配方 |
| 多轮递归替换 | 每代使用前代生成数据继续训练或替代原数据 | 不是一次批次观察，需专门长期分析 |

例子：一批有效代码示例通过运行测试，不等于全部网页生成文本都正确；多轮丢掉真实数据训练，也不能由本节短实验保证稳定。模型坍塌研究与此图并非同一设置。

## 九、标准库教学实现与CLI

### 9.1 实现目标与关键边界

checkpoint按run分组、检查distinct step，再各取末3点；不是全局拿末6行。短语统计分别记录出现次数、命中文档和本示例英文词单位分母；不给网页来源标签。

例如同文档两次delve：出现2次、命中文档1篇。大小写转小写、合并空白、词边界避免delved命中delve，是示例选择；不是声称原作者也这样做。

### 9.2 完整代码

保存为`bonus_demo.py`，只需Python标准库：

```python
"""标准库教学：按run取最后checkpoint，及英文短语代理；非原历史统计器。"""
import argparse
import json
import math
import re
from collections import defaultdict
from statistics import mean, stdev

PHRASES = ['delve', 'as a large language model', "it's important to note",
           'rich tapestry', 'intertwined', 'certainly!', 'dive into']
PATTERNS = [re.compile(r'(?<!\w)' + re.escape(p) + r'(?!\w)') for p in PHRASES]


def tail_summary(rows):
    grouped = defaultdict(list)
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError('record must be an object')
        run, step, score = row['run'], row['step'], row['score']
        if not isinstance(run, str) or not run:
            raise ValueError('invalid run')
        if type(step) is not int or step < 0:
            raise ValueError('invalid step')
        if type(score) not in (int, float) or not math.isfinite(score):
            raise ValueError('invalid score')
        grouped[run].append((step, score))
    if len(grouped) != 2:
        raise ValueError('expected exactly two runs')
    values = []
    for run in sorted(grouped):
        data = grouped[run]
        if len(data) < 3 or len({step for step, _ in data}) != len(data):
            raise ValueError('need >=3 distinct checkpoints per run')
        values.extend(score for _, score in sorted(data)[-3:])
    return {'six_point_mean': mean(values), 'six_point_sample_sd': stdev(values),
            'independent_runs': 2, 'checkpoint_values': values}


def proxy_stats(texts):
    counts = [0] * len(PHRASES)
    hit_docs = total_words = docs = 0
    for text in texts:
        if not isinstance(text, str):
            raise ValueError('text must be a string')
        docs += 1
        normalized = re.sub(r'\s+', ' ', text.lower())
        total_words += len(re.findall(r"[a-z]+(?:'[a-z]+)?", normalized))
        found = [len(pattern.findall(normalized)) for pattern in PATTERNS]
        counts = [a+b for a, b in zip(counts, found)]
        hit_docs += int(any(found))
    total_occurrences = sum(counts)
    return {'documents': docs, 'english_word_units': total_words,
            'phrase_occurrences': dict(zip(PHRASES, counts)),
            'hit_documents': hit_docs,
            'document_hit_rate': hit_docs/docs if docs else None,
            # 本示例明确选用英文词单位作分母；不等同原图未恢复的统计定义。
            'phrase_occurrences_per_million_words':
                1e6*total_occurrences/total_words if total_words else None}


def self_test():
    rows = [{'run': run, 'step': i+1, 'score': score}
            for run, scores in [('a', [0.10, .420, .421, .422]),
                                ('b', [0.20, .424, .425, .426])]
            for i, score in enumerate(scores)]
    s = tail_summary(rows)
    assert math.isclose(s['six_point_mean'], .423)
    assert math.isclose(s['six_point_sample_sd'], math.sqrt(28e-6/5))
    assert s['independent_runs'] == 2
    assert s == tail_summary(list(reversed(rows)))
    for bad in [[], rows[:4], rows[:6], rows + [rows[0]],
                rows + [{'run':'c','step':1,'score':.4}],
                [dict(r, score=math.nan) if i==0 else r for i,r in enumerate(rows)]]:
        try:
            tail_summary(bad)
        except ValueError:
            pass
        else:
            raise AssertionError('invalid checkpoint input accepted')
    examples = ['DELVE delve', 'delved', 'As a LARGE\n language model, hello.',
                "It's important to note: certainly!", '',
                'A human article discusses the phrase rich tapestry.']
    p = proxy_stats(examples)
    assert p['phrase_occurrences']['delve'] == 2
    assert p['phrase_occurrences']['as a large language model'] == 1
    assert p['phrase_occurrences']["it's important to note"] == 1
    assert p['phrase_occurrences']['certainly!'] == 1
    assert p['hit_documents'] == 4 and p['document_hit_rate'] == 4/6
    assert proxy_stats([])['document_hit_rate'] is None
    assert proxy_stats([''])['phrase_occurrences_per_million_words'] is None
    assert proxy_stats(['intertwined; dive into'])["hit_documents"] == 1
    try:
        proxy_stats([None])
    except ValueError:
        pass
    else:
        raise AssertionError('non-string accepted')
    # 贝叶斯教学例子，不是真实检测器标定：1%基率，80%召回，5%假阳性。
    posterior = .8*.01/(.8*.01 + .05*.99)
    assert math.isclose(posterior, .1391304347826087)
    print('checkpoint ordering/6 rejection cases and proxy boundaries passed')
    print(json.dumps({'checkpoint_demo':s,'proxy_demo':p,
                      'teaching_posterior':posterior}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--self-test', action='store_true')
    parser.add_argument('--input', help='local JSONL objects, each with text')
    args = parser.parse_args()
    if args.self_test:
        self_test()
    else:
        if not args.input:
            parser.error('provide --input or --self-test')
        def texts():
            with open(args.input, encoding='utf-8') as f:
                for line in f:
                    if not line.strip():
                        continue
                    row = json.loads(line)
                    if not isinstance(row, dict):
                        raise ValueError('JSONL row must be an object')
                    yield row['text']
        print(json.dumps(proxy_stats(texts()), ensure_ascii=False, indent=2))
```

### 9.3 CLI、实际结果与单位

```bash
python3 bonus_demo.py --self-test
# 本地JSONL，每行如 {"text": "A paragraph to inspect."}；只打印统计
python3 bonus_demo.py --input local-texts.jsonl
```

实际自测：`checkpoint ordering/6 rejection cases and proxy boundaries passed`；尾6值均值0.423、样本SD0.00236643、independent_runs=2。重复step、run数量错误、不足3checkpoint、非有限值等检查通过；大小写、换行、词边界、空输入、重复词及非字符串也检查。

自测6篇共22个示例英文词单位，短语出现6次、命中4篇；文档率4/6与每百万词出现频次\(10^6\times6/22\)不同。`english_word_units`由明确ASCII英文正则计数，不是GPT-2 token或跨语言通用词数。该极小造数例的频率不代表真实网页分布。

本地CLI在隔离临时目录读取造数JSONL并打印，输入不改、无网络或上传；checkpoint缺字段／非法JSON报错而非填0。此脚本不是数据合成、真实性验证或全量生产统计器。

### 9.4 本次公开图表复算

- 96个单点＋1连接trace，不能算97批。
- 全96批aggregate等于八任务家族`acc_norm`平均；不反推每个内部子任务。
- 合成双轴22成绩点等于前图相应均值，不计作独立实验。
- 精确批次值、error字段与代理倍数已读取及复算；没有恢复原始每run每checkpoint。

未重训192模型、未检测全量文本、未测真实合成比例。标准库代码只验证教学算法和公开数字自洽，不证明代理有效性或因果关系。

## 十、相关后续研究与验证机制

### 10.1 当前已核对研究：外部验证器与长期行为

*Escaping Model Collapse via Synthetic Data Verification: Near-term Improvements and Long-term Convergence*，本次确认最新可读**v3，2026-07-16**（初稿2025-10-18）。[^verifier]

它分析引入外部合成数据verifier的递归训练：在线性回归理论设定下讨论短期改善及长期向验证器“知识中心”收敛；验证器不完美时收益可能平台化或反转，另在VAE／小语言模型任务上做实验。

不能泛化成任何verifier保证任何大模型永不坍塌，也不是FineWeb批次的同条件复现。本节只补与验证机制相关的增量，不批量另开论文笔记或完整展开该论文图表／推导。

### 10.2 从猜来源到验证效用

教学／工程启示：来源、内容质量、验证器可靠性与训练流程分别研究。比起关键词一刀切，应按目标任务检查真实内容及训练结果。

例子：Agent合成轨迹可核对工具执行结果、测试通过和任务完成，但验证器也可能漏掉错误、奖励短视行为或覆盖不足；增加验证模块不自动成为保证。

可操作建议是保留来源／生成器／处理版本，分层抽查，人类或独立外部信号复核，等预算训练对照，并检查长期循环、覆盖和偏差。这是建议，不是原文已经执行。

本次检索接口未返回可用结果，随后直接读取已核对的一手材料及版本记录；不宣称穷尽截至2026-12-29的全部最新研究。其他检索命中的不相关材料没有作为本节来源。

## 十一、面试答案与下一篇

### 问：新抓取批次一定更好吗？

> 不一定。抓取时间不等于内容发布时间，批次还改变来源、题材和重复等分布。FineWeb用相同前处理与每批两次不同抽样训练，发现批次差异和近期较高成绩，但没找到确定原因。不能把“新”本身当作质量保证，也不能直接排除评测污染。

### 问：两个run各三个checkpoint为何不是六独立样本？

> 同run的checkpoint来自连续训练、误差相关。六点均值降低单点依赖，但不能直接作为六次独立训练估计置信区间。应保留run层级，区分run内checkpoint波动和独立训练变异；发布误差字段也不自动等于95%区间。

### 问：关键词能检测合成数据吗？

> 只能做代理。人类引用会假阳性，模型不用这些词会假阴性；频率还随来源和用词变化。未校准或跨期不稳定时，不能直接转成合成比例，更不能由命中判定来源。要明确文档命中、出现次数及统计分母。

### 问：FineWeb证明合成数据有益了吗？

> 没有。它看到近期代理频率增加且小规模成绩未明显恶化，但来源变化等因素没有分离，一次混合网页训练也不同于多轮递归合成。不能推出普遍收益或没有坍塌风险；较大训练仍需验证。

### 问：怎样治理合成训练数据？

> 区分来源识别、内容质量与下游效用，保留版本；按目标任务用事实、代码测试或工具执行等外部信号验证，再做等预算、跨抽样与长训练对照。验证器不完美，仍需检查覆盖、偏差及长期循环行为，而非仅按关键词全删。

### 收束与下一篇

**批次成绩与关键词变化是研究线索，不是完整质量标签或因果解释；把观察到什么与证明了什么分开。**

下一单元：**13 · 总结与后续方向**（Conclusion and looking forward）。下一次“继续”才开始，不创建待讲空文件。

## 参考资料

[^original]: [FineWeb固定原文](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/1b55b511817f80d5ceaa822a58070ed3685831c5/src/index.html)，Bonus: CommonCrawl over time及两相邻小节。2026-12-29实时读取，支持实验、七短语、作者未解释原因及合成假设边界。
[^crawl-plot]: [固定批次图PNG](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/1b55b511817f80d5ceaa822a58070ed3685831c5/assets/images/score_by_dump.png)及[全部任务JSON目录](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/tree/1b55b511817f80d5ceaa822a58070ed3685831c5/assets/data/plots/score_by_dump)。逐点核验96批、连接线、error字段与八任务平均；未重训或恢复CSV。
[^crawl-notebook]: [固定plot_commoncrawl_dumps.ipynb](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/1b55b511817f80d5ceaa822a58070ed3685831c5/notebooks/plot_commoncrawl_dumps.ipynb)、[fixed版本notebook](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/1b55b511817f80d5ceaa822a58070ed3685831c5/notebooks/plot_commoncrawl_dumps_fixed.ipynb)及[check_decontamination.ipynb](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/1b55b511817f80d5ceaa822a58070ed3685831c5/notebooks/check_decontamination.ipynb)。读取代码与布局，不运行下载／绘图／导出；所用CSV未取得，末6行不强认作每run末3。
[^proxy-plot]: [固定双轴原PNG](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/resolve/1b55b511817f80d5ceaa822a58070ed3685831c5/assets/images/synth_data_contamination.png)及[words_contamination.json](https://huggingface.co/spaces/HuggingFaceFW/blogpost-fineweb-v1/blob/1b55b511817f80d5ceaa822a58070ed3685831c5/assets/data/plots/synth_data_contamination/words_contamination.json)。22批、左右轴及代理值核验；历史统计分母与匹配器未恢复。
[^verifier]: [Escaping Model Collapse via Synthetic Data Verification，v3](https://arxiv.org/html/2510.16657v3)及[版本记录](https://arxiv.org/abs/2510.16657)。2026-07-16版本，一手全文及版本页本次读取；理论设定、外部验证和长期边界与FineWeb观察分开，不泛化保证。
