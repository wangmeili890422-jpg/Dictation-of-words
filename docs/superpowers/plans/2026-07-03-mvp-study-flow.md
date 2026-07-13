# 小听写 MVP 学习闭环 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把现有小听写工具升级成“先英语、后语文”的 MVP 学习闭环，并保留上传、内容库、复习本和记录能力。

**Architecture:** 在现有本地存储结构上，新增“今日学习分桶”和“学习会话”两层。`core.mjs` 负责当天题池和复习分组，`app.mjs` 负责闯关流程、页面跳转和总结页，`styles.css` 负责补齐新增页面块样式。

**Tech Stack:** 原生 HTML / CSS / JavaScript modules，LocalStorage，Web Speech API，Node test runner

## Global Constraints

- 保留学校英语、KET 英语、语文一类字、语文二类字四类内容
- 保持本地永久保存
- 继续使用 1 / 2 / 4 / 7 / 15 / 30 天复习节奏
- 页面文案保持非技术、面向家长和孩子
- 不引入新依赖

---

### Task 1: 核心题池分桶

**Files:**
- Modify: `/Users/wangdan/Desktop/诚诚学习/src/core.mjs`
- Test: `/Users/wangdan/Desktop/诚诚学习/src/core.test.mjs`

**Interfaces:**
- Produces: `buildStudyBuckets(...)`
- Produces: `buildTodoSummaryFromBuckets(buckets)`

- [x] 新增当天分桶能力
- [x] 为分桶能力补测试
- [x] 运行核心测试验证

### Task 2: 学习会话与闯关流程

**Files:**
- Modify: `/Users/wangdan/Desktop/诚诚学习/src/app.mjs`

**Interfaces:**
- Consumes: `buildStudyBuckets(...)`
- Produces: `startTodayStudy()`
- Produces: `startQuickPractice(items, title)`

- [x] 重建练习页状态机
- [x] 加入英语、语文、语文总闯关和 Boss 回放流程
- [x] 加入今日总结页

### Task 3: 页面补齐与样式

**Files:**
- Modify: `/Users/wangdan/Desktop/诚诚学习/src/styles.css`

**Interfaces:**
- Supports: 首页任务概览、Todo 弹窗、学习页、总结页

- [x] 补齐新增区块样式
- [x] 保持移动端可折行

### Task 4: 最终验证

**Files:**
- Test: `/Users/wangdan/Desktop/诚诚学习/src/core.test.mjs`
- Test: `/Users/wangdan/Desktop/诚诚学习/src/server.test.mjs`

- [ ] 跑自动化测试
- [ ] 启动本地页面做手工检查
- [ ] 记录剩余问题
