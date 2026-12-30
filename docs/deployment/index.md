---
title: 部署
description: Docker、CI/CD 与云端部署实践。
isIndex: true
aside: false
lastUpdated: false
prev: false
next: false
---

# 部署

部署的目标不是把代码“放上去”，而是让交付过程可重复，让运行状态可观测，让错误可以恢复。

## 最小生产清单

- 构建结果可复现，依赖版本被锁定。
- 镜像以非特权方式运行，体积与攻击面尽可能小。
- 静态资源使用内容哈希和长期缓存。
- 服务拥有健康检查、日志、资源限制和重启策略。

<ArticleList category="部署" />
