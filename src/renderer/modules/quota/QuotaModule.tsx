import React from 'react'
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Cpu,
  Minus,
  Pin,
  PinOff,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles
} from 'lucide-react'
import type { AppSettings, QuotaBucket, QuotaGroup, QuotaSeverity, QuotaState } from '@shared/types'
import { formatPercent, formatResetCountdown } from '@shared/usageParser'

interface QuotaModuleProps {
  quotaState: QuotaState
  settings: AppSettings
  nowMs: number
  onRefresh: () => void
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  onOpenSettings: () => void
  onHideWindow: () => void
}

function severityStyles(severity: QuotaSeverity): {
  bar: string
  dot: string
  text: string
} {
  switch (severity) {
    case 'healthy':
      return {
        bar: 'bg-gradient-to-r from-emerald-500 to-teal-500 dark:from-emerald-500 dark:to-teal-400',
        dot: 'bg-emerald-500 dark:bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.5)]',
        text: 'text-emerald-600 dark:text-emerald-300'
      }
    case 'warning':
      return {
        bar: 'bg-gradient-to-r from-amber-500 to-yellow-500 dark:from-amber-500 dark:to-yellow-400',
        dot: 'bg-amber-500 dark:bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.5)]',
        text: 'text-amber-600 dark:text-amber-300'
      }
    case 'critical':
      return {
        bar: 'bg-gradient-to-r from-rose-500 to-red-500 dark:from-rose-500 dark:to-red-400',
        dot: 'bg-rose-500 dark:bg-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.55)]',
        text: 'text-rose-600 dark:text-rose-300'
      }
  }
}

function formatClockTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '--:--:--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function BucketRow({
  label,
  bucket,
  nowMs
}: {
  label: string
  bucket: QuotaBucket
  nowMs: number
}): React.ReactElement {
  const styles = severityStyles(bucket.severity)
  const countdown = formatResetCountdown(bucket.resetTime, nowMs)
  const widthPct = Math.max(0, Math.min(100, bucket.remainingFraction * 100))

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-600 dark:text-slate-400">{label}</span>
        <div className="flex items-center gap-2">
          <span
            className={`font-mono text-[12px] font-semibold tabular-nums ${styles.text}`}
            title={`精确剩余: ${(bucket.remainingFraction * 100).toFixed(2)}%`}
          >
            {formatPercent(bucket.remainingFraction, 1)}
          </span>
          <span className={`inline-block h-2 w-2 rounded-full ${styles.dot}`} />
        </div>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e2e8f0] dark:bg-[#262f42]">
        <div
          className={`h-full rounded-full transition-all duration-500 ${styles.bar}`}
          style={{ width: `${widthPct}%` }}
        />
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span className={countdown.isResetting ? 'text-sky-600 dark:text-sky-300' : ''}>
          {countdown.countdownText}
        </span>
        {countdown.localTimeText && (
          <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
            {countdown.localTimeText}
          </span>
        )}
      </div>
    </div>
  )
}

function GroupCard({ group, nowMs }: { group: QuotaGroup; nowMs: number }): React.ReactElement {
  const isGemini = group.name.toLowerCase().includes('gemini')

  return (
    <div className="rounded-xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-3 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {isGemini ? (
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-500 dark:text-sky-400" />
          ) : (
            <Cpu className="h-3.5 w-3.5 shrink-0 text-orange-500 dark:text-orange-400" />
          )}
          <span className="truncate text-[13px] font-semibold text-slate-900 dark:text-slate-100">
            {group.name}
          </span>
        </div>
      </div>

      {group.models.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {group.models.map((model) => (
            <span
              key={model}
              className="rounded-md border border-[#d5deeb] dark:border-[#313b52] bg-[#eef2f7] dark:bg-[#222a3b] px-1.5 py-0.5 text-[10px] leading-tight text-slate-700 dark:text-slate-200"
            >
              {model}
            </span>
          ))}
        </div>
      )}

      <div className="space-y-2.5 pt-0.5">
        {group.fiveHourBucket && (
          <BucketRow label="5h 滚动限额" bucket={group.fiveHourBucket} nowMs={nowMs} />
        )}
        {group.weeklyBucket && (
          <BucketRow label="Weekly 周限额" bucket={group.weeklyBucket} nowMs={nowMs} />
        )}
        {!group.fiveHourBucket &&
          !group.weeklyBucket &&
          group.buckets.map((bucket) => (
            <BucketRow key={bucket.id} label={bucket.name} bucket={bucket} nowMs={nowMs} />
          ))}
      </div>
    </div>
  )
}

export function QuotaModule({
  quotaState,
  settings,
  nowMs,
  onRefresh,
  onUpdateSettings,
  onOpenSettings,
  onHideWindow
}: QuotaModuleProps): React.ReactElement {
  const cooldownSeconds =
    quotaState.cooldownUntil && quotaState.cooldownUntil > nowMs
      ? Math.ceil((quotaState.cooldownUntil - nowMs) / 1000)
      : 0
  const refreshDisabled = quotaState.loading || cooldownSeconds > 0
  const isCollapsed = settings.floatingMode && settings.collapsed

  if (isCollapsed) {
    return (
      <div className="border border-[#cbd5e1] dark:border-[#2a3142] bg-[#ffffff] dark:bg-[#121620] px-3 py-2">
        <div className="flex items-center justify-between gap-2 drag-region">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-500 dark:text-emerald-400" />
            <span className="text-[11px] font-semibold tracking-wide text-slate-800 dark:text-slate-100">
              agy-desk
            </span>
          </div>

          <div className="flex items-center gap-0.5 no-drag">
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshDisabled}
              title={
                cooldownSeconds > 0 ? `冷却中 (${cooldownSeconds}s)` : '立即刷新 (Ctrl+Alt+R)'
              }
              className="rounded-md p-1 text-slate-500 dark:text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-45"
            >
              <RefreshCw
                className={`h-3 w-3 ${quotaState.loading ? 'animate-spin text-sky-500 dark:text-sky-400' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ alwaysOnTop: !settings.alwaysOnTop })}
              title={settings.alwaysOnTop ? '取消置顶' : '置顶悬浮窗'}
              className={`rounded-md p-1 transition hover:bg-slate-100 dark:hover:bg-slate-800 ${
                settings.alwaysOnTop
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {settings.alwaysOnTop ? <Pin className="h-3 w-3" /> : <PinOff className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ collapsed: false })}
              title="展开完整看板"
              className="rounded-md p-1 text-slate-500 dark:text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-1.5 flex flex-col gap-1">
          {quotaState.error && !quotaState.snapshot ? (
            <div className="flex items-center justify-between text-[11px] text-rose-600 dark:text-rose-300">
              <span className="truncate">{quotaState.error}</span>
              <button
                type="button"
                onClick={onOpenSettings}
                className="ml-2 shrink-0 text-sky-600 dark:text-sky-400 underline"
              >
                设置
              </button>
            </div>
          ) : quotaState.snapshot ? (
            quotaState.snapshot.groups.map((group) => {
              const fiveH = group.fiveHourBucket
              const weekly = group.weeklyBucket
              const primarySeverity = fiveH?.severity ?? weekly?.severity ?? 'healthy'
              const styles = severityStyles(primarySeverity)
              return (
                <div
                  key={group.id}
                  className="flex items-center justify-between rounded-lg border border-[#e2e8f0] dark:border-[#252d3f] bg-[#f3f6fb] dark:bg-[#1a202e] px-2 py-1 text-[11px]"
                >
                  <div className="flex items-center gap-1.5">
                    <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} />
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {group.shortName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 font-mono tabular-nums">
                    {fiveH && (
                      <span className={severityStyles(fiveH.severity).text}>
                        5h {formatPercent(fiveH.remainingFraction)}
                      </span>
                    )}
                    {weekly && (
                      <span className={severityStyles(weekly.severity).text}>
                        周 {formatPercent(weekly.remainingFraction)}
                      </span>
                    )}
                  </div>
                </div>
              )
            })
          ) : (
            <div className="py-1 text-center text-[11px] text-slate-500 dark:text-slate-400">
              正在读取配额...
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col border border-[#cbd5e1] dark:border-[#2a3142] bg-[#f3f5f9] dark:bg-[#0e1117] overflow-hidden">
      {/* Top draggable header */}
      <div className="flex items-center justify-between border-b border-[#e2e8f0] dark:border-[#232938] bg-[#ffffff] dark:bg-[#141923] px-3.5 py-2.5 drag-region">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-emerald-500/35 bg-[#e8f8f0] dark:bg-[#162724]">
            <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                agy-desk
              </span>
              <span className="inline-flex items-center gap-0.5 rounded-full border border-emerald-600/30 dark:border-emerald-500/35 bg-[#e8f8f0] dark:bg-[#122621] px-1.5 py-0.5 text-[9px] font-medium text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-2.5 w-2.5" />
                官方CLI
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 no-drag">
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshDisabled}
            title={
              cooldownSeconds > 0
                ? `防止高频刷新，${cooldownSeconds}秒后可再次手动刷新`
                : '立即刷新配额 (Ctrl+Alt+R)'
            }
            className="flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 transition hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-45"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${quotaState.loading ? 'animate-spin text-sky-500 dark:text-sky-400' : ''}`}
            />
            {cooldownSeconds > 0 && (
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {cooldownSeconds}s
              </span>
            )}
          </button>

          {settings.floatingMode && (
            <>
              <button
                type="button"
                onClick={() => onUpdateSettings({ alwaysOnTop: !settings.alwaysOnTop })}
                title={settings.alwaysOnTop ? '已置顶（点击取消置顶）' : '点击置顶悬浮窗'}
                className={`rounded-lg p-1.5 transition hover:bg-slate-100 dark:hover:bg-slate-800 ${
                  settings.alwaysOnTop
                    ? 'text-sky-600 dark:text-sky-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {settings.alwaysOnTop ? (
                  <Pin className="h-3.5 w-3.5" />
                ) : (
                  <PinOff className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => onUpdateSettings({ collapsed: true })}
                title="折叠为极简悬浮条"
                className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            title="打开设置"
            className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onHideWindow}
            title="收起至系统托盘"
            className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="desk-scroll max-h-[520px] overflow-y-auto bg-[#f3f5f9] dark:bg-[#0e1117] p-3 space-y-2.5">
        {quotaState.error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-[#fff1f2] dark:bg-[#2a151c] p-2.5 text-xs text-rose-700 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="leading-relaxed break-words">{quotaState.error}</p>
              <div className="flex items-center gap-3 pt-0.5">
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={refreshDisabled}
                  className="text-[11px] font-medium text-sky-600 dark:text-sky-300 hover:underline disabled:opacity-50"
                >
                  重试
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:underline"
                >
                  检查 agy 路径
                </button>
              </div>
            </div>
          </div>
        )}

        {!quotaState.snapshot && quotaState.loading && (
          <div className="space-y-2.5">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="animate-pulse rounded-xl border border-[#dce3ee] dark:border-slate-800 bg-[#ffffff] dark:bg-[#191f2c] p-3 space-y-2.5"
              >
                <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="flex gap-1.5">
                  <div className="h-4 w-20 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800" />
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800" />
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        )}

        {quotaState.snapshot?.groups.map((group) => (
          <GroupCard key={group.id} group={group} nowMs={nowMs} />
        ))}
      </div>

      {/* Footer status bar */}
      <div className="relative flex items-center justify-between border-t border-[#e2e8f0] dark:border-[#232938] bg-[#ffffff] dark:bg-[#141923] px-3.5 py-2 text-[10.5px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-block h-1.5 w-1.5 rounded-full ${
              quotaState.loading
                ? 'bg-sky-500 dark:bg-sky-400 animate-pulse'
                : quotaState.error
                  ? 'bg-rose-500 dark:bg-rose-400'
                  : 'bg-emerald-500 dark:bg-emerald-400'
            }`}
          />
          <span>
            {quotaState.loading
              ? '正在同步...'
              : quotaState.snapshot
                ? `更新于 ${formatClockTime(quotaState.snapshot.fetchedAt)}`
                : '尚未获取'}
          </span>
        </div>

        <div className="flex items-center gap-2 text-slate-400 dark:text-slate-500">
          <div className="group relative inline-flex items-center">
            <span className="cursor-default">
              {quotaState.isSystemLocked && settings.pauseWhenLocked
                ? '锁屏已暂停'
                : settings.refreshMode === 'auto'
                  ? `自动 · ${settings.refreshIntervalMinutes}分钟`
                  : '纯手动'}
            </span>
            {quotaState.nextAutoRefreshAt &&
              settings.refreshMode === 'auto' &&
              !(quotaState.isSystemLocked && settings.pauseWhenLocked) && (
                <div className="pointer-events-none absolute bottom-full right-0 z-20 mb-2 whitespace-nowrap rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#ffffff] dark:bg-[#1e2536] px-2.5 py-1 font-mono text-[10.5px] tabular-nums text-slate-700 dark:text-slate-100 shadow-md opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                  {(() => {
                    const sec = Math.max(0, Math.ceil((quotaState.nextAutoRefreshAt - nowMs) / 1000))
                    const m = Math.floor(sec / 60)
                    const s = String(sec % 60).padStart(2, '0')
                    return sec > 0 ? `距下次自动刷新 ${m}:${s}` : '即将自动刷新...'
                  })()}
                </div>
              )}
          </div>
          <span>·</span>
          <span>{settings.floatingMode ? '悬浮窗' : '托盘弹窗'}</span>
        </div>
      </div>
    </div>
  )
}
