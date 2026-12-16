import React, { useMemo, useState } from 'react'
import {
  CheckCircle2,
  LogOut,
  Monitor,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  XCircle
} from 'lucide-react'
import {
  ALLOWED_REFRESH_INTERVALS,
  type AppSettings,
  type DetectAgyResult,
  type QuotaGroup,
  type ResolvedTheme,
  type ThemePreference
} from '@shared/types'
import { filterPinnedGroups } from '@shared/usageParser'

interface SettingsPageProps {
  settings: AppSettings
  resolvedTheme: ResolvedTheme
  groups: QuotaGroup[]
  appVersion: string
  platform: string
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  onQuit: () => void
}

function ToggleRow({
  label,
  hint,
  checked,
  disabled,
  onChange
}: {
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
}): React.ReactElement {
  return (
    <div
      className={`flex items-center justify-between gap-4 py-2 ${disabled ? 'opacity-45' : ''}`}
    >
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-800 dark:text-slate-200">{label}</div>
        {hint && (
          <div className="text-[11px] leading-snug text-slate-500 dark:text-slate-400 mt-0.5">
            {hint}
          </div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
          checked ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
        } disabled:cursor-not-allowed`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
          }`}
        />
      </button>
    </div>
  )
}

const THEME_OPTIONS: Array<{
  value: ThemePreference
  label: string
  Icon: React.ComponentType<{ className?: string }>
}> = [
  { value: 'system', label: '跟随系统', Icon: Monitor },
  { value: 'light', label: '浅色', Icon: Sun },
  { value: 'dark', label: '深色', Icon: Moon }
]

export function SettingsPage({
  settings,
  resolvedTheme,
  groups,
  appVersion,
  platform,
  onUpdateSettings,
  onQuit
}: SettingsPageProps): React.ReactElement {
  const [agyPathInput, setAgyPathInput] = useState(settings.agyPath)
  const [codexPathInput, setCodexPathInput] = useState(settings.codexPath)
  const [agyDetectResult, setAgyDetectResult] = useState<DetectAgyResult | null>(null)
  const [codexDetectResult, setCodexDetectResult] = useState<DetectAgyResult | null>(null)
  const [agyToggleError, setAgyToggleError] = useState<string | null>(null)
  const [codexToggleError, setCodexToggleError] = useState<string | null>(null)

  const pinnedSet = useMemo(() => {
    const pinned = filterPinnedGroups(groups, settings.floatingPinnedGroupIds)
    return new Set(pinned.map((g) => g.id))
  }, [groups, settings.floatingPinnedGroupIds])

  const handleTogglePinnedGroup = (groupId: string): void => {
    const allIds = groups.map((g) => g.id)
    const current = settings.floatingPinnedGroupIds ?? allIds
    const next = current.includes(groupId)
      ? current.filter((id) => id !== groupId)
      : [...current, groupId]
    onUpdateSettings({
      floatingPinnedGroupIds: next.length === allIds.length ? null : next
    })
  }

  const handleSaveAgyPath = (): void => {
    const trimmed = agyPathInput.trim()
    if (trimmed !== settings.agyPath) {
      onUpdateSettings({ agyPath: trimmed })
    }
  }

  const handleDetectAgy = async (): Promise<void> => {
    const trimmed = agyPathInput.trim()
    if (trimmed !== settings.agyPath) {
      await window.agyDesk.updateSettings({ agyPath: trimmed })
    }
    const res = await window.agyDesk.detectAgyPath(trimmed)
    setAgyDetectResult(res)
    if (res.found) setAgyToggleError(null)
  }

  const handleToggleAntigravity = async (enabled: boolean): Promise<void> => {
    setAgyToggleError(null)
    const trimmed = agyPathInput.trim()
    if (trimmed !== settings.agyPath) {
      await window.agyDesk.updateSettings({ agyPath: trimmed })
    }
    const res = await window.agyDesk.setProviderEnabled('antigravity', enabled)
    if (!res.ok && res.error) setAgyToggleError(res.error)
  }

  const handleSaveCodexPath = (): void => {
    const trimmed = codexPathInput.trim()
    if (trimmed !== settings.codexPath) {
      onUpdateSettings({ codexPath: trimmed })
    }
  }

  const handleDetectCodex = async (): Promise<void> => {
    const trimmed = codexPathInput.trim()
    if (trimmed !== settings.codexPath) {
      await window.agyDesk.updateSettings({ codexPath: trimmed })
    }
    const res = await window.agyDesk.detectCodexPath(trimmed)
    setCodexDetectResult(res)
    if (res.found) setCodexToggleError(null)
  }

  const handleToggleCodex = async (enabled: boolean): Promise<void> => {
    setCodexToggleError(null)
    const trimmed = codexPathInput.trim()
    if (trimmed !== settings.codexPath) {
      await window.agyDesk.updateSettings({ codexPath: trimmed })
    }
    const res = await window.agyDesk.setProviderEnabled('codex', enabled)
    if (!res.ok && res.error) setCodexToggleError(res.error)
  }

  const hotkeyLabel = (acc: string): string =>
    platform === 'darwin'
      ? acc.replace('CommandOrControl', 'Cmd')
      : acc.replace('CommandOrControl', 'Ctrl')

  return (
    <div className="p-6 space-y-5 max-w-3xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            系统设置
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            管理主题外观、桌面悬浮窗开关与精选内容、多渠道 CLI 配置与安全刷新策略
          </p>
        </div>
        <span className="font-mono text-xs text-slate-400 dark:text-slate-500">v{appVersion}</span>
      </div>

      {/* Theme */}
      <section className="rounded-2xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            外观主题
          </h2>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            当前生效：{resolvedTheme === 'dark' ? '深色模式' : '浅色模式'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#eef2f7] dark:bg-[#11151f] p-1">
          {THEME_OPTIONS.map(({ value, label, Icon }) => {
            const active = settings.theme === value
            return (
              <button
                key={value}
                type="button"
                onClick={() => onUpdateSettings({ theme: value })}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-[#ffffff] dark:bg-[#1d2b27] text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Floating Widget */}
      <section className="rounded-2xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-4 space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          桌面悬浮窗
        </h2>

        <ToggleRow
          label="开启桌面悬浮窗"
          hint="默认关闭；开启后将记住状态，下次启动程序时会随主程序一同打开（不在任务栏单独占图标，双击悬浮窗左上角可唤起主程序）"
          checked={settings.floatingWidgetEnabled}
          onChange={(floatingWidgetEnabled) => onUpdateSettings({ floatingWidgetEnabled })}
        />
        <ToggleRow
          label="悬浮窗始终置顶"
          hint="保持桌面悬浮窗显示在其他应用窗口上方"
          checked={settings.floatingAlwaysOnTop}
          disabled={!settings.floatingWidgetEnabled}
          onChange={(floatingAlwaysOnTop) => onUpdateSettings({ floatingAlwaysOnTop })}
        />
        <ToggleRow
          label="悬浮窗折叠为极简悬浮条"
          hint="仅紧凑展示各精选模型组的核心剩余百分比"
          checked={settings.floatingCollapsed}
          disabled={!settings.floatingWidgetEnabled}
          onChange={(floatingCollapsed) => onUpdateSettings({ floatingCollapsed })}
        />

        {groups.length > 0 && (
          <div className="pt-2 border-t border-[#e2e8f0] dark:border-[#252d3f] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                悬浮窗精选展示项
              </span>
              <button
                type="button"
                onClick={() => onUpdateSettings({ floatingPinnedGroupIds: null })}
                className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
              >
                恢复全选
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {groups.map((group) => {
                const checked = pinnedSet.has(group.id)
                return (
                  <label
                    key={group.id}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 cursor-pointer transition ${
                      checked
                        ? 'border-emerald-500/40 bg-[#ecfdf5] dark:bg-[#132922]'
                        : 'border-[#dce3ee] dark:border-[#283144] bg-[#f8fafc] dark:bg-[#141923]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleTogglePinnedGroup(group.id)}
                      className="accent-emerald-600 h-3.5 w-3.5 shrink-0"
                    />
                    <span className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                      {group.name}
                    </span>
                  </label>
                )
              })}
            </div>
          </div>
        )}
      </section>

      {/* Main Window & Lifecycle */}
      <section className="rounded-2xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-4 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          主程序与退出行为
        </h2>

        <div className="space-y-1.5">
          <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
            点击主窗口关闭按钮（×）时
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onUpdateSettings({ closeMainBehavior: 'tray' })}
              className={`text-left rounded-xl border p-3 transition ${
                settings.closeMainBehavior === 'tray'
                  ? 'border-emerald-500/45 bg-[#ecfdf5] dark:bg-[#132922]'
                  : 'border-[#dce3ee] dark:border-[#283144] bg-[#f8fafc] dark:bg-[#141923]'
              }`}
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                最小化到系统托盘（默认）
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                隐藏主窗口与任务栏图标，桌面悬浮窗继续保留；从托盘右键「退出」时全部关闭
              </div>
            </button>

            <button
              type="button"
              onClick={() => onUpdateSettings({ closeMainBehavior: 'quit' })}
              className={`text-left rounded-xl border p-3 transition ${
                settings.closeMainBehavior === 'quit'
                  ? 'border-emerald-500/45 bg-[#ecfdf5] dark:bg-[#132922]'
                  : 'border-[#dce3ee] dark:border-[#283144] bg-[#f8fafc] dark:bg-[#141923]'
              }`}
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                直接退出整个程序
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                关闭主窗口时同步退出悬浮窗与系统托盘进程
              </div>
            </button>
          </div>
        </div>

        <ToggleRow
          label="开机自动启动"
          hint="打包运行后随系统登录自动启动 agy-desk"
          checked={settings.launchAtStartup}
          onChange={(launchAtStartup) => onUpdateSettings({ launchAtStartup })}
        />
      </section>

      {/* Refresh Strategy */}
      <section className="rounded-2xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-4 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          刷新策略与安全保护
        </h2>

        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#eef2f7] dark:bg-[#11151f] p-1">
          <button
            type="button"
            onClick={() => onUpdateSettings({ refreshMode: 'auto' })}
            className={`rounded-lg py-1.5 text-xs font-medium transition ${
              settings.refreshMode === 'auto'
                ? 'bg-[#ffffff] dark:bg-[#1d2b27] text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
            }`}
          >
            自动 + 手动
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ refreshMode: 'manual' })}
            className={`rounded-lg py-1.5 text-xs font-medium transition ${
              settings.refreshMode === 'manual'
                ? 'bg-[#ffffff] dark:bg-[#1d2b27] text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
            }`}
          >
            纯手动刷新
          </button>
        </div>

        {settings.refreshMode === 'auto' && (
          <div className="space-y-1.5">
            <div className="text-xs text-slate-700 dark:text-slate-300">
              自动刷新间隔（最低 2 分钟）
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {ALLOWED_REFRESH_INTERVALS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onUpdateSettings({ refreshIntervalMinutes: mins })}
                  className={`rounded-lg py-1.5 text-xs font-mono transition ${
                    settings.refreshIntervalMinutes === mins
                      ? 'bg-[#e0f2fe] dark:bg-[#142c3f] text-sky-700 dark:text-sky-300 border border-sky-500/45'
                      : 'bg-[#eef2f7] dark:bg-[#222a3b] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>
        )}

        <ToggleRow
          label="锁屏 / 休眠自动暂停刷新"
          hint="离开电脑时不发起后台 CLI 调用，解锁后自动恢复"
          checked={settings.pauseWhenLocked}
          onChange={(pauseWhenLocked) => onUpdateSettings({ pauseWhenLocked })}
        />

        <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-[#ecfdf5] dark:bg-[#122420] p-2.5 text-[11px] leading-relaxed text-emerald-800 dark:text-emerald-200">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            合规承诺：所有渠道均仅调用官方未修改的本地 CLI（
            <code className="font-mono text-emerald-700 dark:text-emerald-300">agy -p /usage</code>{' '}
            与{' '}
            <code className="font-mono text-emerald-700 dark:text-emerald-300">
              codex app-server
            </code>
            ），绝不读取任何 OAuth 凭证、不直连厂商后端、零 Token 消耗。
          </span>
        </div>
      </section>

      {/* Providers & CLI Paths */}
      <section className="rounded-2xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-4 space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          渠道管理与 CLI 路径
        </h2>

        {/* Antigravity */}
        <div className="space-y-2.5">
          <ToggleRow
            label="启用 Antigravity 额度查询"
            hint="默认关闭；开启前校验本机 agy 可执行文件，关闭后彻底停止一切调用"
            checked={Boolean(settings.enabledProviders?.antigravity)}
            onChange={(enabled) => void handleToggleAntigravity(enabled)}
          />
          {agyToggleError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-[#fff1f2] dark:bg-[#2a151c] p-2.5 text-[11px] leading-relaxed text-rose-700 dark:text-rose-200">
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500 dark:text-rose-400" />
              <span className="break-words">{agyToggleError}</span>
            </div>
          )}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              agy 可执行文件路径（留空自动检测）
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={agyPathInput}
                onChange={(e) => setAgyPathInput(e.target.value)}
                onBlur={handleSaveAgyPath}
                placeholder="自动检测 PATH / LocalAppData"
                className="min-w-0 flex-1 rounded-lg border border-[#cbd5e1] dark:border-slate-700 bg-[#f8fafc] dark:bg-[#11151f] px-3 py-1.5 font-mono text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleDetectAgy()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#cbd5e1] dark:border-slate-700 bg-[#eef2f7] dark:bg-[#222a3b] px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 transition hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <Search className="h-3.5 w-3.5" />
                检测路径
              </button>
            </div>
            {agyDetectResult && (
              <div
                className={`flex items-center gap-1.5 text-[11px] ${
                  agyDetectResult.found
                    ? 'text-emerald-600 dark:text-emerald-300'
                    : 'text-rose-600 dark:text-rose-300'
                }`}
              >
                {agyDetectResult.found ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate font-mono">{agyDetectResult.path}</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-3.5 w-3.5 shrink-0" />
                    <span className="break-words">
                      {agyDetectResult.error || '未找到 agy，请确认已安装 Antigravity CLI'}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Codex */}
        <div className="space-y-2.5 border-t border-[#e2e8f0] dark:border-[#252d3f] pt-3">
          <ToggleRow
            label="启用 Codex 额度查询"
            hint="默认关闭；通过官方 codex app-server 本地 JSON-RPC 读取 ChatGPT / Codex 套餐配额（Free / Plus / Pro 均支持）"
            checked={Boolean(settings.enabledProviders?.codex)}
            onChange={(enabled) => void handleToggleCodex(enabled)}
          />
          {codexToggleError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-[#fff1f2] dark:bg-[#2a151c] p-2.5 text-[11px] leading-relaxed text-rose-700 dark:text-rose-200">
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500 dark:text-rose-400" />
              <span className="break-words">{codexToggleError}</span>
            </div>
          )}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              codex 可执行文件路径（留空自动检测）
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={codexPathInput}
                onChange={(e) => setCodexPathInput(e.target.value)}
                onBlur={handleSaveCodexPath}
                placeholder="自动检测 PATH / npm 全局路径"
                className="min-w-0 flex-1 rounded-lg border border-[#cbd5e1] dark:border-slate-700 bg-[#f8fafc] dark:bg-[#11151f] px-3 py-1.5 font-mono text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleDetectCodex()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#cbd5e1] dark:border-slate-700 bg-[#eef2f7] dark:bg-[#222a3b] px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 transition hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <Search className="h-3.5 w-3.5" />
                检测路径
              </button>
            </div>
            {codexDetectResult && (
              <div
                className={`flex items-center gap-1.5 text-[11px] ${
                  codexDetectResult.found
                    ? 'text-emerald-600 dark:text-emerald-300'
                    : 'text-rose-600 dark:text-rose-300'
                }`}
              >
                {codexDetectResult.found ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate font-mono">{codexDetectResult.path}</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-3.5 w-3.5 shrink-0" />
                    <span className="break-words">
                      {codexDetectResult.error || '未找到 codex，请确认已安装 Codex CLI'}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Global Hotkeys */}
        <div className="border-t border-[#e2e8f0] dark:border-[#252d3f] pt-2">
          <ToggleRow
            label="启用全局快捷键"
            hint={`${hotkeyLabel(settings.toggleMainHotkey)} 显隐主程序 · ${hotkeyLabel(settings.toggleWidgetHotkey)} 开关悬浮窗 · ${hotkeyLabel(settings.refreshHotkey)} 立即刷新`}
            checked={settings.hotkeysEnabled}
            onChange={(hotkeysEnabled) => onUpdateSettings({ hotkeysEnabled })}
          />
        </div>
      </section>

      {/* Quit Action */}
      <div className="flex items-center justify-end pb-4">
        <button
          type="button"
          onClick={onQuit}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-500/35 bg-[#fff1f2] dark:bg-[#2a151c] px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 transition hover:bg-rose-100 dark:hover:bg-rose-500/20"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>彻底退出 agy-desk（同步关闭悬浮窗与托盘）</span>
        </button>
      </div>
    </div>
  )
}
