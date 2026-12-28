<div align="center">

<img src="https://workrally.qq.com/favicon.ico" alt="WorkRally" width="72" />

# workrally-for-dsh

WorkRally × DeepSeek Harness — 面向 AI Agent 的一站式 AIGC 漫剧 / 短片创作插件

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![npm version](https://img.shields.io/npm/v/dsh-workrally.svg?color=cb3837&logo=npm)](https://www.npmjs.com/package/dsh-workrally)
[![npm downloads](https://img.shields.io/npm/dm/dsh-workrally.svg?color=cb3837)](https://www.npmjs.com/package/dsh-workrally)
[![Node >= 24.9](https://img.shields.io/badge/node-%3E%3D24.9-5FA04E?logo=node.js&logoColor=white)](https://nodejs.org/)
[![DSH](https://img.shields.io/badge/DeepSeek%20Harness-%3E%3D0.3.0--rc.1-5468ff)](https://workrally.qq.com)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

**🇨🇳 简体中文** ｜ [🇺🇸 English](./README.en.md)

</div>

---

[WorkRally](https://workrally.qq.com) 是面向 AI Agent 的 AIGC 漫剧视频创作全流程工具集，提供 AI 生图、AI 生视频、资产管理、无限画布等一站式 AIGC 创作能力。

**`workrally-for-dsh`** 是 WorkRally 的 DeepSeek Harness（DSH）插件，npm 包名为 `dsh-workrally`。装好后，DSH 里的 Agent 可以直接调用 WorkRally 生图、生视频、整理画布；插件同时带来一组创作技能，以及一个能看任务进度、成果和灵感模板的创作台。

## 目录

- [快速开始](#快速开始)
- [功能一览](#功能一览)
- [使用说明](#使用说明)
- [创作技能](#创作技能)
- [架构概览](#架构概览)
- [配置](#配置)
- [数据与隐私](#数据与隐私)
- [已知限制](#已知限制)
- [开发](#开发)
- [贡献](#贡献)
- [License](#license)

## 快速开始

### 安装

```bash
dsh plugin --profile desktop add dsh-workrally
```

支持 DeepSeek Harness `>=0.3.0-rc.1`。
DSH 加载器接受范围内的预发布版（如 `0.4.0-rc.1`），但 npm 默认的 peer 依赖检查可能会对这类版本发出警告。
装好后完全退出 DSH 再重新打开。

> macOS 上如果找不到 `dsh` 命令，用应用内置的路径：
> `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`

升级：

```bash
dsh plugin --profile desktop add dsh-workrally@latest
```

卸载：

```bash
dsh plugin --profile desktop remove dsh-workrally
```

### 第一次使用

1. **打开创作台**：左侧面板列表里的「WorkRally」，或右侧栏加号里的「WorkRally」。
2. **登录**：安装后会自动打开 WorkRally 授权页。在浏览器里点一次允许即可，之后自动续期，不用再登。
3. **在对话里提需求**，例如：
   - 「用 WorkRally 生成一张橘猫坐在窗台上的图，16:9」
   - 「把这个剧本做成 30 秒的品牌短片」
   - 「整理一下我的 WorkRally 画布」
4. **快速创作**。在「创作与模板」选择图片、视频或分镜，填写描述。点「写入草稿」或按 Cmd/Ctrl + Enter，可在 DeepSeek 编辑并确认发送。没有当前会话时可复制提示词。
5. **查看成果**。右栏首次打开时显示「片库」。进行中和异常任务优先展示，可收起或查看全部。右栏与主面板分别记住最近访问的页面。

## 功能一览

| 能力 | 说明 |
|------|------|
| 🔐 **安装即登录** | 自带 WorkRally MCP，不用手动配置；安装后自动打开授权页，授权一次，之后自动续期 |
| 🎯 **AI 生图 / 生视频** | Agent 直接调用 WorkRally 的生图、生视频、音频、3D、媒资、画布等工具 |
| 🧠 **创作技能** | 随包 10 个创作技能，Agent 用到时才加载正文，不占用无关上下文 |
| 📋 **任务追踪** | 按对话记录生成任务的进度和失败原因，DSH 重启后不丢 |
| 🖼️ **成果浏览** | 图片、视频成果一览，详情里能看提示词、参数和参考素材 |
| ✏️ **继续创作** | 「放进对话」「基于此继续改」把成果写进输入框，不自动发送 |
| 💡 **灵感模板** | 按合集浏览图像与视频模板，搜索提示词，编辑或收藏配方 |
| 🌗 **明暗主题** | 主面板与右栏均可切换主题，窄栏点击右上角的设置按钮 |

## 使用说明

### 登录与连接

- 插件自带 WorkRally MCP（连接名 `workrally`），不需要在 DSH 的 MCP 设置里再添加。
- 第一次安装、或本机没有登录记录时，插件会自己打开浏览器授权页，不用先点「登录」。
- 登录信息保存在 DSH 的凭据存储里，到期前自动续期。续期被拒绝时会再次打开授权页。
- 退出登录：在 DSH 设置里删除凭据记录 `dsh-workrally/workrally`。
- 卸载插件时，WorkRally 连接和工具会一起移除，不会改动你的其它配置。

### 任务

- 只记录 `workrally` / `workrally1` 这两个连接下的生成、查询、展示类工具结果，按对话分开显示。
- WorkRally logo 旁的「刷新全部」会先清掉宿主端的模板/灵感缓存，再重读任务进度、画布额度和模板合集；只读取，不会重新提交生成。
- 「我的媒资」在画布页签之后，只列出无限画布生成并入库的素材。可以按画布和类型筛选，卡片上显示提示词；双击查看完整画面和提示词，点标题回到画布。
- 「刷新进度」只查询已记录任务的状态，不会重新提交生成。
- 成果详情里可以看到提示词、参数和参考素材。
- 「放进对话」「基于此继续改」只把内容写进输入框，由你确认后再发送。

### 创作与模板

- 模板来自 [WorkRally 开放平台](https://workrally.qq.com/open-api)。打开卡片可以修改提示词、恢复原文、复制或收藏为配方。编辑只对当前预览生效。
- 「写入草稿」在当前对话已有文字后追加内容。生成需要你在 DeepSeek 确认发送，使用 WorkRally 生成会消耗积分。
- 在片库、我的媒资或模板中选择最多 4 张图加入创作篮。模板封面以链接引用，片库图片和媒资以附件添加。首尾帧视频需要 2 张图，可以交换顺序。切换会话、清空创作篮或移除最后一张图会重置模式和备注。
- 附件全部读取成功后一起添加。如果图片已添加但文字写入失败，选择「重试写入文字」即可，无需重复添加图片。

## 创作技能

对话里只带技能的名称和简介，Agent 判断需要时才读取完整内容，不会占用多余的上下文。

| 技能 | 用途 |
|------|------|
| `workrally-brand-film-pipeline` | 广告、品牌片、产品片、漫剧、短剧端到端制作：分镜、风格、资产、视频、剪辑、成片 |
| `agency-ad-preproduction` | 广告前期：需求、策略、创意、文案、设计方案和逐镜文字分镜 |
| `short-drama-script-authoring` | 短剧 / 剧集剧本创作 |
| `asset-style-selector` | 87 种视觉风格的推荐、浏览和选择 |
| `workrally-batch-image-gen` | 一次提交几十到上百张图的批量生图、轮询和下载 |
| `workrally-asset-qc` | 批量资产图的下载、完整性校验和水印 / 伪文字质检 |
| `workrally-canvas-organizer` | 按素材类型把无限画布分组到画板并网格排列 |
| `workrally-ref-image-cos-upload` | 把本机图片 / 视频变成生成工具可用的参考图链接 |
| `ffmpeg-burn-subtitles-pil` | 在没有字幕滤镜的 ffmpeg 上烧硬字幕，合成标题板和片尾板 |
| `workrally-game-art-flowchart-example` | 把游戏美术生成流程整理成流程图并生成示例图 |

部分技能需要本地工具，缺失时技能会如实说明，不会假装成功：

```bash
# 视频剪辑、字幕、拼接
brew install ffmpeg

# 字幕图层（ffmpeg-burn-subtitles-pil）
pip install pillow
```

## 架构概览

```
dsh-workrally/
├── src/                       # 源码（npm 发布的产物由 scripts/build.mjs 从这里生成到 lib/）
│   ├── index.js               # 插件入口：注册 MCP、HTTP 路由、工具观察器
│   ├── account.js             # OAuth：授权、刷新、凭据持久化
│   ├── mcp.js                 # 原生工具调用 / 画布 / 媒资适配
│   ├── desk.js                # 创作台任务流、工具结果观察
│   ├── gallery.js             # 成果与谱系
│   ├── inspiration.js         # 灵感模板
│   ├── plaza.js               # 集合广场
│   ├── skills.js              # 技能注册与路由
│   └── client/                # Web 客户端（React），构建成单文件 lib/client.js
│       ├── Workbench.js       # 创作台主面板
│       ├── EasyWritingWorkbench.js
│       ├── ManjuWorkbench.js
│       ├── OpenMotionWorkbench.js
│       └── …
├── skills/                    # 10 份创作技能的源仓位（SKILL.md + 参考资源）
├── assets/                    # 随包的第三方资源（漫剧 / 女装 / OpenMotion）
├── scripts/                   # 构建、预检、预览脚本
├── test/                      # node --test 单元测试
└── .github/                   # Actions、issue/PR 模板
```

关键约束：

- 客户端通过 DSH 的 `__ModuleLoader__` 以 CJS 契约加载，`esbuild` 打包；Less 通过插件编进同一文件。
- `scripts/preflight.mjs` 在发布前扫描发布清单，拦截内网域名、本机路径、密钥、登录令牌等敏感内容。
- `scripts/build.mjs --check` 在沙箱里加载 `lib/client.js`，校验 `name` / `inject` / `apply` 契约和依赖白名单。
- 发布前由 `prepublishOnly` 依次执行 `check`、单测和 `preflight`，任何一步失败都会中断打包。

## 配置

如果你另外通过其它方式接入了 WorkRally，连接名不是 `workrally` 或 `workrally1`，可以在 profile 的 `cordis.patch.yml`（桌面端是 `~/.dsh/profiles/desktop/cordis.patch.yml`）末尾加上下面这段，让任务追踪也识别它，然后重启 DSH：

```yaml
- id: dsh-workrally
  name: dsh-workrally
  config:
    serverNames: [workrally, workrally1, my-workrally]
```

### 服务版 / 远程浏览器登录配置

在无桌面环境的 Linux 服务器部署 DeepSeek Harness 并通过远程浏览器（如 `https://dsh.example.com`）访问时：

- **默认免配置**：点击「登录」时，插件会自动从浏览器的 `Origin` 推导回调地址为 `https://<当前访问域名>/workrally/callback`，改由前端打开授权页，无需随机端口或 SSH 隧道。
- **显式覆盖**（适用于反向代理子路径或自定义回调域名）：可在 `cordis.patch.yml` 中指定 `oauthCallbackBaseUrl`（或环境变量 `WORKRALLY_OAUTH_CALLBACK_BASE_URL`）：

```yaml
- id: dsh-workrally
  name: dsh-workrally
  config:
    oauthCallbackBaseUrl: https://dsh.example.com
    # 可选：auto（默认）| client（仅前端打开）| server（宿主打开）
    oauthOpenMode: auto
```

也支持环境变量：
- `WORKRALLY_OAUTH_CALLBACK_BASE_URL`：自定义回调基址（如 `https://dsh.example.com`，自动拼接 `/workrally/callback`）。
- `WORKRALLY_OAUTH_CALLBACK_PORT`：本机回环模式下的可选固定端口。
- `WORKRALLY_OAUTH_OPEN_MODE`：`auto` | `client` | `server`。

## 数据与隐私

| 数据 | 位置 |
|------|------|
| 登录令牌 | DSH 凭据存储（`dsh-workrally/workrally`） |
| 任务记录 | `~/.dsh/workrally-tasks-v1.json` |
| 成果清单 | `~/.dsh/workrally-gallery-v2.json` |

任务和成果只记录在本机。插件本身不收集对话内容。

## 已知限制

- 不提供询价和取消任务：WorkRally 公开的 MCP 里没有这两个工具。
- 退出登录没有服务端吊销接口，只能删除本机凭据记录。
- 目前只有画布（canvas）任务能刷新进度；分镜表（shotlist）任务只记录，不刷新。

## 开发

```bash
# 克隆
git clone https://github.com/Tencent/workrally-for-dsh.git
cd workrally-for-dsh

# 安装依赖（Node >= 24.9）
npm ci

# 构建 + 客户端契约校验
npm run check

# 单元测试
npm test

# 本地离线预检（跳过 npm registry 查询）
npm run preflight:offline

# 预览创作台（启动本地沙箱，用浏览器查看）
npm run preview
```

详细流程、分支规范与发布流见 [CONTRIBUTING.md](./CONTRIBUTING.md)。

## 贡献

欢迎 Issue 与 PR！请在动手前先读一下：

- [行为准则 CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)
- [贡献指南 CONTRIBUTING.md](./CONTRIBUTING.md)
- [安全策略 SECURITY.md](./SECURITY.md)

## License

本项目的自研代码及有权授权的内容采用 [MIT 许可证](./LICENSE)。你可以修改、二次开发并独立发布，保留原版权声明和 MIT 许可证正文即可。随包第三方内容遵循各自的许可证，详见 [第三方声明](./THIRD_PARTY_NOTICES.md)。MIT 许可不授予 WorkRally 商标使用权或云服务访问权限。

Copyright © 2026 Tencent. All rights reserved.
