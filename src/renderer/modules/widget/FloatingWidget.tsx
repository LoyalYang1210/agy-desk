import React, { useLayoutEffect, useMemo, useRef } from 'react'
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Cpu,
  Pin,
  PinOff,
  RefreshCw,
  Sparkles,
  Terminal
} from 'lucide-react'
import type { AppSettings, QuotaBucket, QuotaGroup, QuotaState } from '@shared/types'
import { filterPinnedGroups, formatPercent, formatResetCountdown } from '@shared/usageParser'
import {
  formatClockTime,
  formatNextRefreshCountdown,
  severityStyles
} from '../../components/QuotaCardShared'

interface FloatingWidgetProps {
  quotaState: QuotaState
  settings: AppSettings
  nowMs: number
  onRefresh: () => void
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  onOpenMain: () => void
}

function widgetBucketLabel(bucket: QuotaBucket): string {
  if (bucket.window === '5h') return '5h 滚动限额'
  if (bucket.window === 'weekly') return 'Weekly 周限额'
  if (bucket.window === 'monthly') return '30天 月度限额'
  return bucket.name
}

function widgetCompactBucketTag(bucket: QuotaBucket): string {
  if (bucket.window === '5h') return '5h'
  if (bucket.window === 'weekly') return '周'
  if (bucket.window === 'monthly') return '月'
  return bucket.window
}

function orderedWidgetBuckets(group: QuotaGroup): QuotaBucket[] {
  const rank = (w: string): number => (w === '5h' ? 0 : w === 'weekly' ? 1 : w === 'monthly' ? 2 : 3)
  return [...group.buckets].sort((a, b) => rank(a.window) - rank(b.window))
}

function WidgetBucketRow({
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

function WidgetGroupCard({
  group,
  nowMs
}: {
  group: QuotaGroup
  nowMs: number
}): React.ReactElement {
  const isGoogle = group.vendors.includes('Google')
  const isCodex = group.providerId === 'codex'
  const buckets = orderedWidgetBuckets(group)

  return (
    <div className="rounded-xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-3 space-y-2.5">
      <div className="flex items-center gap-1.5 min-w-0">
        {isCodex ? (
          <Terminal className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : isGoogle ? (
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-500 dark:text-sky-400" />
        ) : (
          <Cpu className="h-3.5 w-3.5 shrink-0 text-orange-500 dark:text-orange-400" />
        )}
        <span className="truncate text-[13px] font-semibold text-slate-900 dark:text-slate-100">
          {group.name}
        </span>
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
        {buckets.map((bucket) => (
          <WidgetBucketRow
            key={bucket.id}
            label={widgetBucketLabel(bucket)}
            bucket={bucket}
            nowMs={nowMs}
          />
        ))}
      </div>
    </div>
  )
}

export function FloatingWidget({
  quotaState,
  settings,
  nowMs,
  onRefresh,
  onUpdateSettings,
  onOpenMain
}: FloatingWidgetProps): React.ReactElement {
  const containerRef = useRef<HTMLDivElement | null>(null)

  const anyEnabled = Boolean(
    settings.enabledProviders?.antigravity || settings.enabledProviders?.codex
  )
  const cooldownSeconds =
    quotaState.cooldownUntil && quotaState.cooldownUntil > nowMs
      ? Math.ceil((quotaState.cooldownUntil - nowMs) / 1000)
      : 0
  const refreshDisabled = !anyEnabled || quotaState.loading || cooldownSeconds > 0
  const isCollapsed = settings.floatingCollapsed

  const allGroups = anyEnabled ? (quotaState.snapshot?.groups ?? []) : []
  const pinnedGroups = useMemo(
    () => filterPinnedGroups(allGroups, settings.floatingPinnedGroupIds),
    [allGroups, settings.floatingPinnedGroupIds]
  )

  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return

    const syncHeight = (): void => {
      const rect = el.getBoundingClientRect()
      if (rect.height > 0) {
        void window.agyDesk.setWidgetContentHeight(Math.ceil(rect.height))
      }
    }

    syncHeight()
    const observer = new ResizeObserver(() => syncHeight())
    observer.observe(el)
    return () => observer.disconnect()
  }, [isCollapsed, anyEnabled, pinnedGroups.length, quotaState.snapshot, quotaState.error])

  if (isCollapsed) {
    return (
      <div
        ref={containerRef}
        className="w-full border border-[#cbd5e1] dark:border-[#2a3142] bg-[#ffffff] dark:bg-[#121620] px-3 py-2"
      >
        <div className="flex items-center justify-between gap-2 drag-region">
          <div
            onDoubleClick={onOpenMain}
            title="双击打开主程序"
            className="flex items-center gap-1.5 min-w-0 no-drag cursor-pointer"
          >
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
              onClick={() =>
                onUpdateSettings({ floatingAlwaysOnTop: !settings.floatingAlwaysOnTop })
              }
              title={settings.floatingAlwaysOnTop ? '取消置顶' : '置顶悬浮窗'}
              className={`rounded-md p-1 transition hover:bg-slate-100 dark:hover:bg-slate-800 ${
                settings.floatingAlwaysOnTop
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {settings.floatingAlwaysOnTop ? (
                <Pin className="h-3 w-3" />
              ) : (
                <PinOff className="h-3 w-3" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ floatingCollapsed: false })}
              title="展开悬浮窗"
              className="rounded-md p-1 text-slate-500 dark:text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-1.5 flex flex-col gap-1">
          {!anyEnabled ? (
            <div className="py-1 text-center text-[11px] text-slate-500 dark:text-slate-400">
              查询已停用，双击标题打开主程序开启
            </div>
          ) : quotaState.error && !quotaState.snapshot ? (
            <div className="truncate text-[11px] text-rose-600 dark:text-rose-300">
              {quotaState.error}
            </div>
          ) : quotaState.snapshot ? (
            pinnedGroups.length > 0 ? (
              pinnedGroups.map((group) => {
                const buckets = orderedWidgetBuckets(group).slice(0, 2)
                const primarySeverity = buckets[0]?.severity ?? 'healthy'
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
                      {buckets.map((bucket) => (
                        <span key={bucket.id} className={severityStyles(bucket.severity).text}>
                          {widgetCompactBucketTag(bucket)} {formatPercent(bucket.remainingFraction)}
                        </span>
                      ))}
                    </div>
                  </div>
                )
              })
            ) : (
              <div className="py-1 text-center text-[11px] text-slate-500 dark:text-slate-400">
                未勾选展示项，双击标题打开主程序设置
              </div>
            )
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
    <div
      ref={containerRef}
      className="flex w-full flex-col border border-[#cbd5e1] dark:border-[#2a3142] bg-[#f3f5f9] dark:bg-[#0e1117] overflow-hidden"
    >
      {/* Clean 3-button draggable header */}
      <div className="flex items-center justify-between border-b border-[#e2e8f0] dark:border-[#232938] bg-[#ffffff] dark:bg-[#141923] px-3.5 py-2.5 drag-region">
        <div
          onDoubleClick={onOpenMain}
          title="双击打开主程序"
          className="flex items-center gap-2 min-w-0 no-drag cursor-pointer"
        >
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-emerald-500/35 bg-[#e8f8f0] dark:bg-[#162724]">
            <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <span className="truncate text-[13px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            agy-desk
          </span>
        </div>

        {/* Strictly 3 buttons: Refresh / Pin / Collapse */}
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

          <button
            type="button"
            onClick={() => onUpdateSettings({ floatingAlwaysOnTop: !settings.floatingAlwaysOnTop })}
            title={settings.floatingAlwaysOnTop ? '已置顶（点击取消置顶）' : '点击置顶悬浮窗'}
            className={`rounded-lg p-1.5 transition hover:bg-slate-100 dark:hover:bg-slate-800 ${
              settings.floatingAlwaysOnTop
                ? 'text-sky-600 dark:text-sky-400'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {settings.floatingAlwaysOnTop ? (
              <Pin className="h-3.5 w-3.5" />
            ) : (
              <PinOff className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onUpdateSettings({ floatingCollapsed: true })}
            title="折叠为极简悬浮条"
            className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="desk-scroll max-h-[520px] overflow-y-auto bg-[#f3f5f9] dark:bg-[#0e1117] p-3 space-y-2.5">
        {anyEnabled && quotaState.error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-[#fff1f2] dark:bg-[#2a151c] p-2.5 text-xs text-rose-700 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="leading-relaxed break-words">{quotaState.error}</p>
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshDisabled}
                className="text-[11px] font-medium text-sky-600 dark:text-sky-300 hover:underline disabled:opacity-50"
              >
                重试
              </button>
            </div>
          </div>
        )}

        {anyEnabled && !quotaState.snapshot && quotaState.loading && (
          <div className="space-y-2.5">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="animate-pulse rounded-xl border border-[#dce3ee] dark:border-slate-800 bg-[#ffffff] dark:bg-[#191f2c] p-3 space-y-2.5"
              >
                <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800" />
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        )}

        {!anyEnabled && (
          <div className="rounded-xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-4 text-center space-y-1">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
              额度查询已停用
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              双击左上角 agy-desk 打开主程序开启需要监控的渠道
            </p>
          </div>
        )}

        {anyEnabled && quotaState.snapshot && pinnedGroups.length === 0 && (
          <div className="rounded-xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-4 text-center space-y-1">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
              未选择悬浮窗展示项
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              双击左上角 agy-desk 打开主程序勾选要展示的模型组
            </p>
          </div>
        )}

        {pinnedGroups.map((group) => (
          <WidgetGroupCard key={group.id} group={group} nowMs={nowMs} />
        ))}
      </div>

      {/* Footer status bar with live themed countdown tooltip */}
      <div className="relative flex items-center justify-between border-t border-[#e2e8f0] dark:border-[#232938] bg-[#ffffff] dark:bg-[#141923] px-3.5 py-2 text-[10.5px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-block h-1.5 w-1.5 rounded-full ${
              !anyEnabled
                ? 'bg-slate-400'
                : quotaState.loading
                  ? 'bg-sky-500 dark:bg-sky-400 animate-pulse'
                  : quotaState.error
                    ? 'bg-rose-500 dark:bg-rose-400'
                    : 'bg-emerald-500 dark:bg-emerald-400'
            }`}
          />
          <span>
            {!anyEnabled
              ? '渠道已停用'
              : quotaState.loading
                ? '正在同步...'
                : quotaState.snapshot
                  ? `更新于 ${formatClockTime(quotaState.snapshot.fetchedAt)}`
                  : '尚未获取'}
          </span>
        </div>

        <div className="flex items-center gap-2 text-slate-400 dark:text-slate-500">
          <div className="group relative inline-flex items-center">
            <span className="cursor-default">
              {!anyEnabled
                ? '已暂停'
                : quotaState.isSystemLocked && settings.pauseWhenLocked
                  ? '锁屏已暂停'
                  : settings.refreshMode === 'auto'
                    ? `自动 · ${settings.refreshIntervalMinutes}分钟`
                    : '纯手动'}
            </span>
            {anyEnabled &&
              quotaState.nextAutoRefreshAt &&
              settings.refreshMode === 'auto' &&
              !(quotaState.isSystemLocked && settings.pauseWhenLocked) && (
                <div className="pointer-events-none absolute bottom-full right-0 z-20 mb-2 whitespace-nowrap rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#ffffff] dark:bg-[#1e2536] px-2.5 py-1 font-mono text-[10.5px] tabular-nums text-slate-700 dark:text-slate-100 shadow-md opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                  {(() => {
                    const text = formatNextRefreshCountdown(quotaState.nextAutoRefreshAt, nowMs)
                    return text === '即将自动刷新...' ? text : `距下次自动刷新 ${text}`
                  })()}
                </div>
              )}
          </div>
          <span>·</span>
          <span>悬浮窗</span>
        </div>
      </div>
    </div>
  )
}
