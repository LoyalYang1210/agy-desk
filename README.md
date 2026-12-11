# agy-desk

跨平台 Antigravity 桌面工作台（Electron + Vite + React + TypeScript），支持 Windows / macOS / Linux。

一期核心模块为 **Antigravity 模型配额看板（Quota Monitor）**：
* **系统托盘常驻 + 首次默认开启悬浮窗**：可在设置或托盘菜单一键开关悬浮窗模式（开启时支持自由拖动、置顶、折叠为极简条；关闭时收起至托盘，点击/快捷键呼出、失焦自动隐藏）。
* **零风控合规设计**：仅通过子进程调用官方未修改的 `agy usage --json`（零 Token 消耗），**不读取任何 OAuth 凭证、不自行发网络请求**，内置手动 5 秒冷却、自动刷新最低 2 分钟（默认 5 分钟）、锁屏自动暂停轮询、本地每秒倒计时。

## 开发与打包命令

```bash
# 安装依赖
pnpm install

# 启动开发模式（带热更新）
pnpm dev

# 运行解析器单元测试
pnpm test

# TypeScript 类型检查
pnpm typecheck

# 构建产物
pnpm build

# 打包 Windows 便携绿色单文件 .exe（输出到 release/）
pnpm pack:win
```

## 目录架构（便于后续扩展新模块）

* `src/shared/`：主进程与前端共享类型与纯函数解析器（`usageParser.ts`）
* `src/main/services/`：原生桌面服务（`agyUsageService`、`settingsService`、`windowManager`、`trayService`、`hotkeyService`）
* `src/preload/`：最小安全 `contextBridge` API
* `src/renderer/modules/`：按功能拆分的界面模块（一期包含 `quota/`、`settings/`，后续扩展新工具可直接新增目录）

## 项目记忆与文档导航

* `AGENTS.md`：AI 助手自动加载的工作区记忆入口（安全红线、常用命令、文档索引）
* `docs/FEATURES_AND_SECURITY.md`：已实现核心功能与零风控安全保障说明
* `docs/CHANGELOG.md`：版本更新日志（倒序记录变更与验证结果）
* `docs/ARCHITECTURE.md`：分层架构、新模块扩展规范与关键决策记录（ADR）
* `docs/ROADMAP.md`：功能路线图与需求池
