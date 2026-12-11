import React, { useState } from 'react'
import { ArrowLeft, CheckCircle2, LogOut, Search, ShieldCheck, XCircle } from 'lucide-react'
import { ALLOWED_REFRESH_INTERVALS, type AppSettings } from '@shared/types'

interface SettingsModuleProps {
  settings: AppSettings
  appVersion: string
  platform: string
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  onBack: () => void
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
      className={`flex items-center justify-between gap-3 py-1.5 ${disabled ? 'opacity-45' : ''}`}
    >
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-200">{label}</div>
        {hint && <div className="text-[10.5px] leading-snug text-slate-400 mt-0.5">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
          checked ? 'bg-emerald-500' : 'bg-slate-700'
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

export function SettingsModule({
  settings,
  appVersion,
  platform,
  onUpdateSettings,
  onBack,
  onQuit
}: SettingsModuleProps): React.ReactElement {
  const [agyPathInput, setAgyPathInput] = useState(settings.agyPath)
  const [detectResult, setDetectResult] = useState<{ found: boolean; path: string | null } | null>(
    null
  )

  const handleSaveAgyPath = (): void => {
    onUpdateSettings({ agyPath: agyPathInput.trim() })
  }

  const handleDetectAgy = async (): Promise<void> => {
    onUpdateSettings({ agyPath: agyPathInput.trim() })
    const res = await window.agyDesk.detectAgyPath()
    setDetectResult(res)
  }

  const hotkeyLabel = (acc: string): string =>
    platform === 'darwin'
      ? acc.replace('CommandOrControl', 'Cmd')
      : acc.replace('CommandOrControl', 'Ctrl')

  return (
    <div className="flex flex-col rounded-2xl border border-slate-700/80 bg-[#0f121a]/98 shadow-2xl backdrop-blur-md overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800/90 px-3.5 py-2.5 drag-region">
        <div className="flex items-center gap-2 no-drag">
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg p-1 text-slate-300 transition hover:bg-slate-800 hover:text-white"
            title="返回配额看板"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="text-[13px] font-semibold text-slate-100">偏好设置</span>
        </div>
        <span className="font-mono text-[10px] text-slate-500">v{appVersion}</span>
      </div>

      {/* Body */}
      <div className="desk-scroll max-h-[520px] overflow-y-auto p-3.5 space-y-4">
        {/* Window Mode Section */}
        <section className="space-y-2 rounded-xl border border-slate-800/90 bg-[#151923]/90 p-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            窗口与悬浮形态
          </h3>
          <ToggleRow
            label="开启悬浮窗模式"
            hint="开启后可自由拖动、置顶和折叠；关闭后仅点击托盘或快捷键呼出并失焦自动隐藏"
            checked={settings.floatingMode}
            onChange={(floatingMode) => onUpdateSettings({ floatingMode })}
          />
          <ToggleRow
            label="窗口始终置顶"
            hint="保持悬浮窗位于其他应用上方"
            checked={settings.alwaysOnTop}
            disabled={!settings.floatingMode}
            onChange={(alwaysOnTop) => onUpdateSettings({ alwaysOnTop })}
          />
          <ToggleRow
            label="折叠为极简悬浮条"
            hint="只显示各模型组核心百分比，节省屏幕空间"
            checked={settings.collapsed}
            disabled={!settings.floatingMode}
            onChange={(collapsed) => onUpdateSettings({ collapsed })}
          />

          <div className="pt-1.5 space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">窗口不透明度</span>
              <span className="font-mono text-[11px] text-slate-400">
                {Math.round(settings.opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={75}
              max={100}
              step={1}
              value={Math.round(settings.opacity * 100)}
              onChange={(e) => onUpdateSettings({ opacity: Number(e.target.value) / 100 })}
              className="w-full accent-emerald-500 cursor-pointer"
            />
          </div>
        </section>

        {/* Refresh & Compliance Section */}
        <section className="space-y-2.5 rounded-xl border border-slate-800/90 bg-[#151923]/90 p-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            刷新策略与安全保护
          </h3>

          <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-900/90 p-1">
            <button
              type="button"
              onClick={() => onUpdateSettings({ refreshMode: 'auto' })}
              className={`rounded-md py-1.5 text-xs font-medium transition ${
                settings.refreshMode === 'auto'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              自动 + 手动
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ refreshMode: 'manual' })}
              className={`rounded-md py-1.5 text-xs font-medium transition ${
                settings.refreshMode === 'manual'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              纯手动刷新
            </button>
          </div>

          {settings.refreshMode === 'auto' && (
            <div className="space-y-1.5">
              <div className="text-xs text-slate-300">自动刷新间隔（最低 2 分钟）</div>
              <div className="grid grid-cols-6 gap-1">
                {ALLOWED_REFRESH_INTERVALS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => onUpdateSettings({ refreshIntervalMinutes: mins })}
                    className={`rounded-md py-1 text-[11px] font-mono transition ${
                      settings.refreshIntervalMinutes === mins
                        ? 'bg-sky-500/25 text-sky-300 border border-sky-500/40'
                        : 'bg-slate-800/70 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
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
            hint="离开电脑时不发起后台命令调用，解锁后自动恢复"
            checked={settings.pauseWhenLocked}
            onChange={(pauseWhenLocked) => onUpdateSettings({ pauseWhenLocked })}
          />

          <div className="flex items-start gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-2 text-[10.5px] leading-relaxed text-emerald-200/85">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>
              合规承诺：本工具仅调用官方 <code className="font-mono text-emerald-300">agy usage --json</code>，不读取任何 OAuth 凭证、不直连 Google 后端、零 Token 消耗。
            </span>
          </div>
        </section>

        {/* System & Shortcuts Section */}
        <section className="space-y-2 rounded-xl border border-slate-800/90 bg-[#151923]/90 p-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            快捷键与系统
          </h3>

          <ToggleRow
            label="启用全局快捷键"
            hint={`${hotkeyLabel(settings.toggleHotkey)} 显隐看板 · ${hotkeyLabel(settings.refreshHotkey)} 立即刷新`}
            checked={settings.hotkeysEnabled}
            onChange={(hotkeysEnabled) => onUpdateSettings({ hotkeysEnabled })}
          />

          <ToggleRow
            label="开机自动启动"
            hint="打包安装后随系统登录自动启动到托盘/悬浮窗"
            checked={settings.launchAtStartup}
            onChange={(launchAtStartup) => onUpdateSettings({ launchAtStartup })}
          />

          <div className="pt-1 space-y-1.5">
            <label className="block text-xs text-slate-300">agy 可执行文件路径（留空自动检测）</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={agyPathInput}
                onChange={(e) => setAgyPathInput(e.target.value)}
                onBlur={handleSaveAgyPath}
                placeholder="自动检测 PATH / LocalAppData"
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 font-mono text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleDetectAgy}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] text-slate-200 transition hover:bg-slate-700"
              >
                <Search className="h-3 w-3" />
                检测
              </button>
            </div>
            {detectResult && (
              <div
                className={`flex items-center gap-1.5 text-[10.5px] ${
                  detectResult.found ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {detectResult.found ? (
                  <>
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    <span className="truncate font-mono">{detectResult.path}</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-3 w-3 shrink-0" />
                    <span>未找到 agy，请确认已安装 Antigravity CLI</span>
                  </>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-slate-800/80 bg-[#0c0f16]/90 px-3.5 py-2">
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-medium text-sky-400 hover:text-sky-300"
        >
          完成并返回
        </button>
        <button
          type="button"
          onClick={onQuit}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-rose-300 transition hover:bg-rose-500/15"
        >
          <LogOut className="h-3 w-3" />
          退出程序
        </button>
      </div>
    </div>
  )
}
