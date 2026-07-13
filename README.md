# 小听写

一个给小学生用的**听写 / 默写**自学小工具，覆盖英语（学校英语、KET 英语）和语文（一类字书写、二类字认读）四类内容，按艾宾浩斯间隔复习安排每日「新学 + 巩固」。

纯前端、零依赖，数据全部存在**浏览器本地**，不上传任何服务器。

> A zero-dependency, offline-first dictation practice web app for primary-school kids (English + Chinese, spaced-repetition review).

## ✨ 功能特性

- **四类词库**：学校英语、KET 英语、语文一类字（书写）、识字表 / 二类字（认读）
- **每日计划**：按每类设定的每日数量，自动安排「今天新学 + 今天巩固」
- **间隔复习**：答错或暂不熟的内容自动进入复习本，按艾宾浩斯节奏复现
- **词库导入 / 导出**：一键备份为 CSV（含分类列，换电脑可自动按 4 类归位）；也支持纯文本粘贴导入
- **进度可视化**：星星、掌握状态、下次复习时间一目了然
- **零依赖**：纯静态前端 + 一个 Node 静态服务器，无需 `npm install` 任何包

## 📁 目录结构

```
.
├── index.html            # 入口页面
├── server.mjs            # 本地静态服务器（零依赖，仅用 Node 内置模块）
├── start-local.sh        # 启动脚本（macOS / Linux）
├── start.command         # macOS 双击启动
├── src/
│   ├── app.mjs           # 主应用逻辑与 UI 渲染
│   ├── core.mjs          # 核心逻辑（解析、复习安排、CSV 处理）
│   ├── core.test.mjs     # 核心逻辑单元测试（node --test）
│   ├── server.test.mjs   # 服务器单元测试
│   └── styles.css        # 样式
└── docs/                 # 设计文档与规划
```

## 🚀 本地运行

需要 Node.js 18+（仅用于本地服务器；也可直接用任意静态服务器托管当前目录）。

```bash
npm start            # 等价于 node server.mjs
# 默认访问 http://127.0.0.1:4174
```

或在 macOS 上双击 `start.command` / 运行 `./start-local.sh`。

也可用其他静态服务器，例如：

```bash
python3 -m http.server 8080
```

## 🧪 测试

```bash
npm test             # 等价于 node --test src
```

## 💾 词库备份与恢复

- **备份**：首页「📊 导出 Excel」生成 `小听写词库_日期.csv`（含 `分类 / 内容 / 拼音 / 释义` 列）。
- **恢复**：首页「📂 导入备份」选择该 CSV，自动按 4 类归位。分类列写成 `语文二类字`、`二类字`、`KET` 等别名也能识别。

## 🔒 数据存储

所有词库与学习进度保存在**浏览器 localStorage**，不依赖服务器、不上传任何数据。换设备请使用导出 / 导入功能迁移。

## 🛠 技术栈

原生 HTML / CSS / JavaScript（ES Modules），无框架、无构建步骤、无第三方依赖。

## 📄 License

[MIT](LICENSE)
