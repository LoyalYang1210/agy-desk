# agy-desk — Agent 工作区记忆入口

> 本文件会被 Antigravity（以及常见 AI 编程助手）在打开新对话时**自动加载**。请保持精简，详细资料按需查阅 `docs/` 目录。

## 1. 项目定位
* **名称**：`agy-desk`（Antigravity 跨平台个人桌面工作台，支持 Windows / macOS / Linux）
* **技术栈**：Electron 35 + `electron-vite` + React 19 + TypeScript + Tailwind CSS 3 + Vitest + `pnpm`
* **当前阶段**：`v0.1.0` —— 一期核心模块 **Antigravity 模型配额看板（Quota Monitor）** 已完成开发、测试与 Windows 便携 `.exe` 打包。

## 2. 不可违背的红线（安全与合规不变量）
1. **绝不触碰账号凭证**：严禁读取、解析、存储或传输任何 Antigravity OAuth Token、Cookie 或本地认证文件。
2. **绝不直连 Google 私有接口**：严禁绕过官方客户端自发 HTTP 请求或接入任何反代/代理工具；数据来源**仅限**通过 `child_process.execFile` 调用本机未修改的官方 `agy usage --json`（`windowsHide: true`，不拼 Shell）。
3. **防高频调用保护**：手动刷新冷却 ≥ 5 秒；自动刷新间隔 ≥ 2 分钟（默认 5 分钟）；锁屏/休眠时自动暂停轮询；重置倒计时必须在前端本地计算。
4. **Electron 进程隔离**：渲染进程必须保持 `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`，仅通过 `src/preload/index.ts` 暴露最小白名单 IPC。
5. **跨平台兼容**：新增原生能力时优先使用 Electron / Node 跨平台 API，避免写死仅限单一系统的逻辑。

## 3. 常用开发命令
```bash
pnpm dev          # 启动开发态热更新
pnpm test         # 运行 Vitest 单元测试
pnpm typecheck    # 主进程 + 渲染进程双 tsconfig 类型检查
pnpm build        # electron-vite 生产构建（输出到 out/）
pnpm pack:win     # 构建并打包 Windows 便携 .exe（输出到 release/）
```

## 4. 项目记忆路由（按需阅读，节省上下文额度）
* **已实现功能与安全保障详情**：`docs/FEATURES_AND_SECURITY.md`
* **更新日志（了解最新进度必看）**：`docs/CHANGELOG.md`
* **架构设计、踩坑决策与新模块扩展规范**：`docs/ARCHITECTURE.md`
* **后续功能需求池与迭代路线**：`docs/ROADMAP.md`

## 5. AI 协作更新约定
* **开发与发版分离规范**：
  * 日常修改代码或微调 UI 时，**不要擅自修改 `package.json` 版本号，也不要主动运行 `electron-builder` 打包 `.exe`**；
  * 改完后仅运行 `pnpm run typecheck` 和 `pnpm test` 验证，由用户在 VS Code 中直接执行 `pnpm dev` 热更新预览效果；
  * **仅在用户明确指令「打包 / 发版」时**，才按用户确认的版本号更新 `package.json`、`docs/CHANGELOG.md` 并执行 `pnpm pack:win`。
* **Git 提交与分支规范**：
  * **分支策略**：`main` 作为稳定主分支，**日常开发与提交统一在 `dev` 分支进行**，仅在发版或用户明确要求时合并到 `main`；
  * `docs/` 目录仅保留在本地作为项目记忆，已加入 `.gitignore`，**严禁强制提交到远端 Git 仓库**。
* 每次完成实质性功能新增、架构调整或 Bug 修复后，请同步更新本地文档：
1. `docs/CHANGELOG.md`（记录本次变更与验证结果）；
2. 若涉及新增功能或安全规则变化，更新 `docs/FEATURES_AND_SECURITY.md`；
3. 若涉及重要技术决策或踩坑方案，追加到 `docs/ARCHITECTURE.md` 的决策记录（ADR）；
4. 若完成了路线图任务，更新 `docs/ROADMAP.md` 状态。
