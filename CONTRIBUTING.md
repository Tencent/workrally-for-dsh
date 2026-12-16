# Contributing to dsh-workrally

[简体中文](#简体中文) | [English](#english)

---

## 简体中文

感谢你愿意为 `dsh-workrally` 贡献代码或文档。

### 开发环境

- Node.js `>= 24.9.0`
- DeepSeek Harness `>=0.3.0-rc.1 <0.4.0-0`

```bash
git clone https://github.com/Tencent/workrally-for-dsh.git
cd workrally-for-dsh
npm ci
npm run check   # 构建 + 客户端契约校验
npm test        # 构建 + 运行单元测试
```

### 提交规范

- 分支：`feat/*`、`fix/*`、`docs/*`、`chore/*`。
- Commit 消息建议采用 [Conventional Commits](https://www.conventionalcommits.org/)。
- PR 前请运行：`npm run check`、`npm test`、`npm run preflight:offline`。
- 修改源码时，请**同时更新相关测试**；新增工具/路由时，补充使用说明。

### 发布流程

发布通过 GitHub Release 打 `v*.*.*` 标签或运行 `Publish to npm` workflow 触发。
请先在 PR 内更新 `package.json` 版本号并通过 `preflight` 校验。

### 行为准则

请遵循 [Code of Conduct](./CODE_OF_CONDUCT.md)。

### 许可

提交即代表你同意以本仓库的 [MIT 许可证](./LICENSE) 授权你的贡献。

---

## English

Thank you for considering contributing to `dsh-workrally`.

### Development Environment

- Node.js `>= 24.9.0`
- DeepSeek Harness `>=0.3.0-rc.1 <0.4.0-0`

```bash
git clone https://github.com/Tencent/workrally-for-dsh.git
cd workrally-for-dsh
npm ci
npm run check   # build + client contract check
npm test        # build + run unit tests
```

### Pull Request Checklist

- Branch names: `feat/*`, `fix/*`, `docs/*`, `chore/*`.
- Follow [Conventional Commits](https://www.conventionalcommits.org/) for commit messages.
- Run `npm run check`, `npm test`, `npm run preflight:offline` before opening a PR.
- Update tests together with source changes; document any new tool or route.

### Release

Publishing happens via a GitHub Release tagged `v*.*.*` or by dispatching the
`Publish to npm` workflow. Bump `package.json` first and pass preflight checks.

### Code of Conduct

See [Code of Conduct](./CODE_OF_CONDUCT.md).

### License

By contributing you agree that your contribution will be licensed under this
repository's [MIT License](./LICENSE).
