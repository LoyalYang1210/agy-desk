# 更新日志（CHANGELOG）

本文件按时间倒序记录 `agy-desk` 的所有重要功能变更、架构调整与修复记录。新开 AI 对话时，建议优先阅读顶部最新条目以快速了解当前项目进度。

---

## [0.1.0] - 2026-12-11

### Added（新增）
* **工程初始化**：在 `D:\LoyalYang\VibeCoddingProject\agy-desk` 建立基于 `Electron 35 + electron-vite + React 19 + TypeScript + Tailwind CSS 3` 的跨平台桌面工作台骨架，并规划按模块扩展的目录结构（`src/shared`、`src/main/services`、`src/preload`、`src/renderer/modules`）。
* **合规配额采集服务**（`src/main/services/agyUsageService.ts`）：
  * 通过 `execFile` 静默调用官方 `agy usage --json`，零 Token 消耗、零 OAuth 凭证读取、零网络直连；
  * 实现自动检测本机 `agy` 路径、5 秒手动冷却防抖、默认 5 分钟低频自动刷新（最低 2 分钟）、Windows/macOS 锁屏与休眠自动暂停轮询。
* **数据解析与格式化层**（`src/shared/usageParser.ts`）：
  * 解析 `command.data.groups` 下的 Gemini 与 Claude/GPT 模型组、`models` 列表、5h / Weekly 限额桶、颜色分级、本地重置倒计时与托盘 Tooltip 摘要；
  * 兼容未使用模型组（`remaining_fraction = 1` 且无 `reset_time`）场景。
* **托盘常驻 + 悬浮窗双形态**（`windowManager.ts`、`trayService.ts`、`hotkeyService.ts`、`settingsService.ts`）：
  * 首次启动默认开启悬浮窗并停靠右上角，支持拖动记忆位置、多屏防越界、一键置顶、一键折叠/展开、透明度调节；
  * 支持设置/托盘菜单一键关闭悬浮窗切换为纯托盘弹窗（失焦自动隐藏）；
  * 支持全局快捷键 `Ctrl+Alt+U`（显隐）与 `Ctrl+Alt+R`（刷新）、单实例防多开与开机自启配置。
* **UI 界面与图标**：
  * 完成配额看板（折叠态 + 展开态）与设置面板（`QuotaModule.tsx`、`SettingsModule.tsx`）；
  * 新增零依赖图标生成脚本 `scripts/generate-icons.mjs`，生成 `resources/icon.png`、`tray-icon.png`、`icon.ico`。
* **项目记忆文档体系**：新增根目录 `AGENTS.md` 及 `docs/` 下的功能与安全说明、架构决策、更新日志与路线图。

### Fixed / Packaging Notes（打包与工程适配）
* **pnpm v12 构建脚本授权**：在 `pnpm-workspace.yaml` 配置 `allowBuilds` 允许 `electron` 与 `esbuild` 执行 `postinstall`。
* **Windows 非开发者模式打包**：在 `electron-builder.yml` 中配置 `win.signAndEditExecutable: false` 避开 `winCodeSign` 归档内 macOS 符号链接解压权限报错，同时将 `tray-icon.png` 与 `icon.ico` 通过 `extraResources` 解包并在运行时直接加载，保证窗口与托盘图标正常显示。

### Verified（验证结果）
* `pnpm test`：4/4 单元测试通过（覆盖真实 `agy usage --json` 样本、警告/危险分级、倒计时与托盘摘要）。
* `pnpm run typecheck`：主进程与渲染进程 TypeScript 零报错。
* `pnpm run build` & `pnpm pack:win`：成功生成 `release/agy-desk-0.1.0-win-portable.exe`（75.3 MB）及 `release/win-unpacked/agy-desk.exe`。
