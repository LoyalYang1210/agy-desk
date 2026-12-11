# 架构设计与关键决策（ARCHITECTURE & ADR）

本文档记录 `agy-desk` 的模块划分、新增功能扩展规范以及历史关键技术决策，避免后续迭代重复踩坑。

---

## 1. 分层架构概览

```text
src/
├── shared/                      # 纯 TypeScript，主进程与渲染进程共享（无 Electron/DOM 依赖）
│   ├── types.ts                 # 全局数据模型、AppSettings、AgyDeskApi 契约
│   ├── usageParser.ts           # agy usage --json 解析、倒计时、Tooltip 纯函数
│   └── __tests__/               # Vitest 单元测试
├── main/                        # Electron 主进程（Node 能力 & 系统原生集成）
│   ├── index.ts                 # 生命周期、单实例锁、powerMonitor 锁屏/休眠监听
│   ├── ipc.ts                   # IPC Handler 统一注册
│   └── services/                # 按职责拆分的原生服务
│       ├── agyUsageService.ts   # 官方 CLI 调用、冷却防抖、定时调度
│       ├── settingsService.ts   # userData/settings.json 持久化与边界校验
│       ├── windowManager.ts     # 悬浮窗 / 托盘弹窗双形态、尺寸同步、多屏矫正
│       ├── trayService.ts       # 系统托盘图标、动态 Tooltip 与上下文菜单
│       └── hotkeyService.ts     # 全局热键注册管理
├── preload/                     # 安全桥接层（contextBridge 白名单）
│   ├── index.ts
│   └── index.d.ts
└── renderer/                    # React + Tailwind 前端界面
    ├── App.tsx                  # 视图调度、1s 本地倒计时时钟、ResizeObserver 高度同步
    └── modules/                 # 业务功能模块（按模块独立目录扩展）
        ├── quota/               # 模块 1：模型配额看板
        └── settings/            # 模块 2：偏好设置
```

---

## 2. 后续扩展新功能模块的标准步骤

`agy-desk` 定位为长期扩展的个人桌面工作台。新增一个模块（例如 `history` 用量趋势图、`skills` 技能管理、`commands` 快捷指令）时，遵循以下 4 步即可保持架构整洁：

1. **定义契约（`src/shared/types.ts`）**：先定义新模块的数据类型、`AppView` 枚举值和 `AgyDeskApi` 接口方法。
2. **添加原生服务（`src/main/services/<module>Service.ts`）**：所有本地文件读写、CLI 调用或系统能力统一封装在 `main/services/`，并在 `src/main/ipc.ts` 与 `src/preload/index.ts` 暴露最小白名单接口。
3. **编写前端模块（`src/renderer/modules/<module>/`）**：在 `App.tsx` 中注册导航切换（若模块较多，可在顶部或左侧引入轻量 Tab 切换条，同时保持悬浮条折叠态极简）。
4. **补齐单测与文档**：纯解析/计算逻辑放入 `src/shared/` 并加 Vitest 测试；完成后更新 `docs/CHANGELOG.md` 和 `docs/FEATURES_AND_SECURITY.md`。

---

## 3. 关键架构决策记录（ADR）

### ADR-001：为何选择 Electron + Vite + React + TypeScript
* **背景**：本机同时具备 .NET 10 与 Node.js/Vite，且工具计划长期扩展更多开发辅助功能并保留 macOS / Linux 跨平台能力。
* **决策**：采用全栈 TypeScript 的 `Electron + electron-vite + React + Tailwind`。
* **收益**：一套代码跨三端；前后端统一 TypeScript，在 AI 辅助开发中迭代速度和生态最成熟。

### ADR-002：为何强制只调用官方 `agy usage --json`
* **背景**：社区第三方凭证管理器/反代工具存在触发 Google Antigravity 服务条款风控导致封号的风险。
* **决策**：仅通过 `execFile` 调用未修改的官方 `agy usage --json`，不碰任何 OAuth Token，不直连 Google API，同时加 5s 冷却、≥ 2m 自动间隔和锁屏暂停。
* **收益**：合规透明、零 Token 消耗、零风控风险。

### ADR-003：为何配置 `win.signAndEditExecutable: false` 与 `extraResources`
* **背景**：Windows 未开启系统开发者模式时，`electron-builder` 解压 `winCodeSign-2.6.0.7z` 中的 macOS `.dylib` 符号链接会触发权限报错。
* **决策**：个人自用工具无需代码签名，关闭 `signAndEditExecutable` 绕过 `winCodeSign`；将 `tray-icon.png` 和 `icon.ico` 放入 `extraResources` 解包到 `resources/`，运行时直接加载给 `BrowserWindow` 和 `Tray`。

### ADR-004：pnpm v12 允许构建脚本的方式
* **背景**：pnpm v12 不再读取 `package.json` 中的 `pnpm.onlyBuiltDependencies`。
* **决策**：在根目录 `pnpm-workspace.yaml` 中使用 `allowBuilds` 显式放行 `electron` 与 `esbuild`。
