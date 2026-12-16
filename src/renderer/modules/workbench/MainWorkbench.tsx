import React, { useEffect, useState } from 'react'
import {
  Activity,
  Copy,
  Minus,
  PictureInPicture2,
  Settings,
  Sparkles,
  Square,
  X
} from 'lucide-react'
import type {
  AppSettings,
  MainSection,
  QuotaState,
  ResolvedTheme
} from '@shared/types'
import { formatClockTime } from '../../components/QuotaCardShared'
import { QuotaDashboardPage } from './QuotaDashboardPage'
import { SettingsPage } from './SettingsPage'

interface MainWorkbenchProps {
  section: MainSection
  quotaState: QuotaState
  settings: AppSettings
  resolvedTheme: ResolvedTheme
  appVersion: string
  platform: string
  nowMs: number
  onSelectSection: (section: MainSection) => void
  onRefresh: () => void
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  onQuit: () => void
}

const NAV_ITEMS: Array<{
  id: MainSection
  label: string
  Icon: React.ComponentType<{ className?: string }>
}> = [
  { id: 'quota', label: '模型用量', Icon: Activity },
  { id: 'settings', label: '系统设置', Icon: Settings }
]

export function MainWorkbench({
  section,
  quotaState,
  settings,
  resolvedTheme,
  appVersion,
  platform,
  nowMs,
  onSelectSection,
  onRefresh,
  onUpdateSettings,
  onQuit
}: MainWorkbenchProps): React.ReactElement {
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    void window.agyDesk.isMainWindowMaximized().then(setMaximized)
    return window.agyDesk.onMainWindowMaximizedChanged(setMaximized)
  }, [])

  const handleToggleMaximize = async (): Promise<void> => {
    const next = await window.agyDesk.toggleMaximizeMainWindow()
    setMaximized(next)
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden border border-[#cbd5e1] dark:border-[#2a3142] bg-[#f3f5f9] dark:bg-[#0e1117]">
      {/* Integrated Custom Title Bar */}
      <header className="flex h-10 shrink-0 items-center justify-between border-b border-[#e2e8f0] dark:border-[#232938] bg-[#ffffff] dark:bg-[#141923] pl-3.5 pr-1 drag-region">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-emerald-500/35 bg-[#e8f8f0] dark:bg-[#162724]">
            <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <span className="text-[13px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
            agy-desk
          </span>
        </div>

        <div className="flex h-full items-center no-drag">
          <button
            type="button"
            onClick={() => void window.agyDesk.minimizeMainWindow()}
            title="最小化"
            className="flex h-full w-11 items-center justify-center text-slate-500 dark:text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleToggleMaximize()}
            title={maximized ? '向下还原' : '最大化'}
            className="flex h-full w-11 items-center justify-center text-slate-500 dark:text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
          >
            {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={() => void window.agyDesk.closeMainWindow()}
            title={
              settings.closeMainBehavior === 'tray'
                ? '最小化到系统托盘（悬浮窗保持运行）'
                : '关闭并退出程序'
            }
            className="flex h-full w-11 items-center justify-center text-slate-500 dark:text-slate-400 transition hover:bg-rose-500 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Body: Left Sidebar + Right Content */}
      <div className="flex flex-1 min-h-0">
        {/* Left Navigation Sidebar */}
        <aside className="flex w-[208px] shrink-0 flex-col justify-between border-r border-[#e2e8f0] dark:border-[#232938] bg-[#ffffff] dark:bg-[#141923] p-3">
          <nav className="space-y-1">
            <div className="px-2.5 pb-1.5 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              工作台模块
            </div>
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = section === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectSection(id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                    active
                      ? 'bg-[#ecfdf5] dark:bg-[#132922] text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-[#f3f5f9] dark:hover:bg-[#1b2230] hover:text-slate-900 dark:hover:text-slate-100 border border-transparent'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </button>
              )
            })}
          </nav>

          {/* Bottom Quick Controls & Status */}
          <div className="space-y-2.5">
            <div className="rounded-xl border border-[#e2e8f0] dark:border-[#252d3f] bg-[#f8fafc] dark:bg-[#191f2c] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <PictureInPicture2 className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
                  <span>桌面悬浮窗</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.floatingWidgetEnabled}
                  onClick={() =>
                    onUpdateSettings({ floatingWidgetEnabled: !settings.floatingWidgetEnabled })
                  }
                  className={`relative inline-flex h-4 w-8 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    settings.floatingWidgetEnabled
                      ? 'bg-emerald-500'
                      : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                      settings.floatingWidgetEnabled ? 'translate-x-[17px]' : 'translate-x-[2px]'
                    }`}
                  />
                </button>
              </div>
              <div className="text-[10.5px] leading-snug text-slate-400 dark:text-slate-500">
                {settings.floatingWidgetEnabled
                  ? '已开启，下次启动自动恢复'
                  : '已关闭，可随时开启速览'}
              </div>
            </div>

            <div className="flex items-center justify-between px-1 text-[10.5px] text-slate-400 dark:text-slate-500">
              <div className="flex items-center gap-1.5 min-w-0">
                {(() => {
                  const anyEnabled = Boolean(
                    settings.enabledProviders?.antigravity || settings.enabledProviders?.codex
                  )
                  return (
                    <>
                      <span
                        className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                          !anyEnabled
                            ? 'bg-slate-400'
                            : quotaState.loading
                              ? 'bg-sky-500 animate-pulse'
                              : quotaState.error
                                ? 'bg-rose-500'
                                : 'bg-emerald-500'
                        }`}
                      />
                      <span className="truncate">
                        {!anyEnabled
                          ? '查询已停用'
                          : quotaState.loading
                            ? '同步中...'
                            : quotaState.snapshot
                              ? formatClockTime(quotaState.snapshot.fetchedAt)
                              : '未同步'}
                      </span>
                    </>
                  )
                })()}
              </div>
              <span className="font-mono">v{appVersion}</span>
            </div>
          </div>
        </aside>

        {/* Right Main Content Area */}
        <main className="desk-scroll flex-1 min-w-0 overflow-y-auto bg-[#f3f5f9] dark:bg-[#0e1117]">
          {section === 'quota' ? (
            <QuotaDashboardPage
              quotaState={quotaState}
              settings={settings}
              nowMs={nowMs}
              onRefresh={onRefresh}
              onUpdateSettings={onUpdateSettings}
              onOpenSettings={() => onSelectSection('settings')}
            />
          ) : (
            <SettingsPage
              settings={settings}
              resolvedTheme={resolvedTheme}
              groups={quotaState.snapshot?.groups ?? []}
              appVersion={appVersion}
              platform={platform}
              onUpdateSettings={onUpdateSettings}
              onQuit={onQuit}
            />
          )}
        </main>
      </div>
    </div>
  )
}
