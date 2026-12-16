import React, { useMemo, useState } from 'react'
import {
  AlertCircle,
  Cpu,
  Layers,
  Pin,
  PinOff,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Terminal,
  Timer
} from 'lucide-react'
import type { AppSettings, QuotaBucket, QuotaGroup, QuotaState } from '@shared/types'
import { filterPinnedGroups, formatPercent, formatResetCountdown } from '@shared/usageParser'
import {
  formatClockTime,
  formatNextRefreshCountdown,
  severityStyles
} from '../../components/QuotaCardShared'

interface QuotaDashboardPageProps {
  quotaState: QuotaState
  settings: AppSettings
  nowMs: number
  onRefresh: () => void
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  onOpenSettings: () => void
}

interface ProviderCatalogItem {
  id: 'antigravity' | 'codex'
  name: string
  defaultBadge: string
  disabledHint: string
}

const PROVIDER_CATALOG: readonly ProviderCatalogItem[] = [
  {
    id: 'antigravity',
    name: 'Antigravity',
    defaultBadge: '官方 CLI · 零 Token',
    disabledHint: '已停止调用 agy -p /usage，开启后立即恢复查询'
  },
  {
    id: 'codex',
    name: 'Codex',
    defaultBadge: '官方 CLI · RPC',
    disabledHint: '已停止调用 codex app-server，开启后立即恢复查询'
  }
]

function bucketDisplayLabel(bucket: QuotaBucket): string {
  if (bucket.window === '5h') return '5h 滚动限额'
  if (bucket.window === 'weekly') return 'Weekly 周限额'
  if (bucket.window === 'monthly') return '30天 月度限额'
  return bucket.name
}

function orderedBuckets(group: QuotaGroup): QuotaBucket[] {
  const rank = (w: string): number => (w === '5h' ? 0 : w === 'weekly' ? 1 : w === 'monthly' ? 2 : 3)
  return [...group.buckets].sort((a, b) => rank(a.window) - rank(b.window))
}

function DashboardBucketRow({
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
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-600 dark:text-slate-300">{label}</span>
        <div className="flex items-center gap-2">
          <span
            className={`font-mono text-sm font-semibold tabular-nums ${styles.text}`}
            title={`精确剩余: ${(bucket.remainingFraction * 100).toFixed(2)}%`}
          >
            {formatPercent(bucket.remainingFraction, 1)}
          </span>
          <span className={`inline-block h-2 w-2 rounded-full ${styles.dot}`} />
        </div>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-[#e2e8f0] dark:bg-[#262f42]">
        <div
          className={`h-full rounded-full transition-all duration-500 ${styles.bar}`}
          style={{ width: `${widthPct}%` }}
        />
      </div>

      <div className="flex items-center justify-between text-[11.5px] text-slate-500 dark:text-slate-400">
        <span className={countdown.isResetting ? 'text-sky-600 dark:text-sky-300 font-medium' : ''}>
          {countdown.countdownText}
        </span>
        {countdown.localTimeText && (
          <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
            {countdown.localTimeText}
          </span>
        )}
      </div>
    </div>
  )
}

function DashboardGroupCard({
  group,
  nowMs,
  isPinnedToWidget,
  onTogglePin
}: {
  group: QuotaGroup
  nowMs: number
  isPinnedToWidget: boolean
  onTogglePin: (groupId: string) => void
}): React.ReactElement {
  const isGoogle = group.vendors.includes('Google')
  const isCodex = group.providerId === 'codex'
  const buckets = orderedBuckets(group)

  return (
    <div className="rounded-2xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-4 flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isCodex ? (
            <Terminal className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : isGoogle ? (
            <Sparkles className="h-4 w-4 shrink-0 text-sky-500 dark:text-sky-400" />
          ) : (
            <Cpu className="h-4 w-4 shrink-0 text-orange-500 dark:text-orange-400" />
          )}
          <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
            {group.name}
          </h3>
        </div>

        <button
          type="button"
          onClick={() => onTogglePin(group.id)}
          title={
            isPinnedToWidget
              ? '已在悬浮窗中展示（点击取消勾选）'
              : '未在悬浮窗中展示（点击加入悬浮窗精选）'
          }
          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
            isPinnedToWidget
              ? 'border-emerald-500/35 bg-[#ecfdf5] dark:bg-[#132922] text-emerald-700 dark:text-emerald-300'
              : 'border-[#dce3ee] dark:border-[#2e384d] bg-[#f8fafc] dark:bg-[#141923] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          {isPinnedToWidget ? <Pin className="h-3 w-3" /> : <PinOff className="h-3 w-3" />}
          <span>{isPinnedToWidget ? '悬浮窗已选' : '加入悬浮窗'}</span>
        </button>
      </div>

      {group.models.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {group.models.map((model) => (
            <span
              key={model}
              className="rounded-md border border-[#d5deeb] dark:border-[#313b52] bg-[#eef2f7] dark:bg-[#222a3b] px-2 py-0.5 text-[11px] text-slate-700 dark:text-slate-200"
            >
              {model}
            </span>
          ))}
        </div>
      )}

      <div className="space-y-3 pt-1">
        {buckets.map((bucket) => (
          <DashboardBucketRow
            key={bucket.id}
            label={bucketDisplayLabel(bucket)}
            bucket={bucket}
            nowMs={nowMs}
          />
        ))}
      </div>
    </div>
  )
}

export function QuotaDashboardPage({
  quotaState,
  settings,
  nowMs,
  onRefresh,
  onUpdateSettings,
  onOpenSettings
}: QuotaDashboardPageProps): React.ReactElement {
  const [selectedProvider, setSelectedProvider] = useState<string>('all')
  const [toggleErrors, setToggleErrors] = useState<Record<string, string | null>>({})

  const enabledCount = PROVIDER_CATALOG.filter((item) =>
    Boolean(settings.enabledProviders?.[item.id])
  ).length
  const anyEnabled = enabledCount > 0

  const cooldownSeconds =
    quotaState.cooldownUntil && quotaState.cooldownUntil > nowMs
      ? Math.ceil((quotaState.cooldownUntil - nowMs) / 1000)
      : 0
  const refreshDisabled = !anyEnabled || quotaState.loading || cooldownSeconds > 0

  const snapshotProviderMap = useMemo(() => {
    const map = new Map<string, NonNullable<QuotaState['snapshot']>['providers'][number]>()
    for (const p of quotaState.snapshot?.providers ?? []) {
      map.set(p.id, p)
    }
    return map
  }, [quotaState.snapshot])

  const allGroups = anyEnabled ? (quotaState.snapshot?.groups ?? []) : []
  const pinnedGroups = useMemo(
    () => filterPinnedGroups(allGroups, settings.floatingPinnedGroupIds),
    [allGroups, settings.floatingPinnedGroupIds]
  )
  const pinnedSet = useMemo(() => new Set(pinnedGroups.map((g) => g.id)), [pinnedGroups])

  const lowestBucket = useMemo(() => {
    let min: { groupName: string; bucket: QuotaBucket } | null = null
    for (const group of allGroups) {
      for (const bucket of group.buckets) {
        if (!min || bucket.remainingFraction < min.bucket.remainingFraction) {
          min = { groupName: group.shortName, bucket }
        }
      }
    }
    return min
  }, [allGroups])

  const visibleCatalog =
    selectedProvider === 'all'
      ? PROVIDER_CATALOG
      : PROVIDER_CATALOG.filter((provider) => provider.id === selectedProvider)

  const handleToggleProvider = async (providerId: string, enabled: boolean): Promise<void> => {
    setToggleErrors((prev) => ({ ...prev, [providerId]: null }))
    const res = await window.agyDesk.setProviderEnabled(providerId, enabled)
    if (!res.ok && res.error) {
      setToggleErrors((prev) => ({ ...prev, [providerId]: res.error }))
    }
  }

  const handleTogglePinGroup = (groupId: string): void => {
    const allIds = allGroups.map((g) => g.id)
    const currentIds = settings.floatingPinnedGroupIds ?? allIds
    const nextIds = currentIds.includes(groupId)
      ? currentIds.filter((id) => id !== groupId)
      : [...currentIds, groupId]
    onUpdateSettings({
      floatingPinnedGroupIds: nextIds.length === allIds.length ? null : nextIds
    })
  }

  const nextRefreshText =
    anyEnabled &&
    settings.refreshMode === 'auto' &&
    !(quotaState.isSystemLocked && settings.pauseWhenLocked)
      ? formatNextRefreshCountdown(quotaState.nextAutoRefreshAt, nowMs)
      : ''

  return (
    <div className="p-6 space-y-5 max-w-5xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            模型用量
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            按来源渠道聚合展示各模型组剩余额度与重置倒计时
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {nextRefreshText && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300">
              <Timer className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
              <span className="font-mono tabular-nums">下次刷新 {nextRefreshText}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshDisabled}
            title={!anyEnabled ? '请先启用至少一个渠道' : '立即刷新所有已启用渠道'}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white transition disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${quotaState.loading ? 'animate-spin' : ''}`} />
            <span>
              {quotaState.loading
                ? '同步中...'
                : cooldownSeconds > 0
                  ? `冷却中 (${cooldownSeconds}s)`
                  : '立即刷新'}
            </span>
          </button>
        </div>
      </div>

      {/* KPI Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">已接入渠道</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold text-slate-900 dark:text-slate-100">
              {enabledCount}/{PROVIDER_CATALOG.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">已启用</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">当前最低剩余</div>
          <div className="mt-1 flex items-center gap-2">
            {lowestBucket ? (
              <>
                <span
                  className={`font-mono text-xl font-bold tabular-nums ${severityStyles(lowestBucket.bucket.severity).text}`}
                >
                  {formatPercent(lowestBucket.bucket.remainingFraction, 1)}
                </span>
                <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {lowestBucket.groupName} · {lowestBucket.bucket.window}
                </span>
              </>
            ) : (
              <span className="text-sm text-slate-400">--</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">最近同步</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-base font-semibold text-slate-900 dark:text-slate-100">
              {!anyEnabled
                ? '已停用'
                : quotaState.snapshot
                  ? formatClockTime(quotaState.snapshot.fetchedAt)
                  : '--:--:--'}
            </span>
            {anyEnabled && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {settings.refreshMode === 'auto'
                  ? `每 ${settings.refreshIntervalMinutes}m`
                  : '纯手动'}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onUpdateSettings({ floatingWidgetEnabled: !settings.floatingWidgetEnabled })
          }
          className="text-left rounded-xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] hover:border-emerald-500/45 p-3.5 transition"
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>桌面悬浮窗</span>
            <span
              className={`h-2 w-2 rounded-full ${
                settings.floatingWidgetEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
              }`}
            />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {settings.floatingWidgetEnabled ? '已开启' : '未开启'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              精选 {pinnedGroups.length}/{allGroups.length} 项
            </span>
          </div>
        </button>
      </div>

      {/* Provider Channel Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#e2e8f0] dark:border-[#232938] pb-3">
        <button
          type="button"
          onClick={() => setSelectedProvider('all')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
            selectedProvider === 'all'
              ? 'bg-[#0f172a] dark:bg-slate-100 text-white dark:text-slate-900'
              : 'bg-[#ffffff] dark:bg-[#191f2c] text-slate-600 dark:text-slate-300 border border-[#dce3ee] dark:border-[#283144] hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>全部渠道 ({PROVIDER_CATALOG.length})</span>
        </button>

        {PROVIDER_CATALOG.map((provider) => {
          const isOn = Boolean(settings.enabledProviders?.[provider.id])
          return (
            <button
              key={provider.id}
              type="button"
              onClick={() => setSelectedProvider(provider.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                selectedProvider === provider.id
                  ? 'bg-[#0f172a] dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'bg-[#ffffff] dark:bg-[#191f2c] text-slate-600 dark:text-slate-300 border border-[#dce3ee] dark:border-[#283144] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${isOn ? 'bg-emerald-500' : 'bg-slate-400'}`}
              />
              <span>{provider.name}</span>
            </button>
          )
        })}

        <span className="ml-auto text-[11px] text-slate-400 dark:text-slate-500">
          均仅通过官方 CLI 零凭证安全读取
        </span>
      </div>

      {/* Provider Sections */}
      {visibleCatalog.map((catalog) => {
        const isEnabled = Boolean(settings.enabledProviders?.[catalog.id])
        const liveProvider = snapshotProviderMap.get(catalog.id)
        const providerError = quotaState.providerErrors?.[catalog.id] ?? null
        const toggleError = toggleErrors[catalog.id] ?? null

        if (!isEnabled) {
          return (
            <section key={catalog.id} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] px-4 py-3">
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                  <h2 className="text-sm font-bold text-slate-500 dark:text-slate-400">
                    {catalog.name}
                  </h2>
                  <span className="inline-flex items-center rounded-full border border-slate-300 dark:border-slate-700 bg-[#f1f5f9] dark:bg-[#141923] px-2 py-0.5 text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                    已停用查询
                  </span>
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    {catalog.disabledHint}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-slate-500 dark:text-slate-400">启用查询</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={false}
                    onClick={() => void handleToggleProvider(catalog.id, true)}
                    className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full bg-slate-300 dark:bg-slate-700 transition-colors"
                  >
                    <span className="inline-block h-3.5 w-3.5 translate-x-[3px] transform rounded-full bg-white shadow transition-transform" />
                  </button>
                </div>
              </div>

              {toggleError && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-[#fff1f2] dark:bg-[#2a151c] p-3 text-xs text-rose-700 dark:text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="leading-relaxed break-words">{toggleError}</p>
                    <div className="flex items-center gap-4 pt-0.5">
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        className="font-medium text-sky-600 dark:text-sky-300 hover:underline"
                      >
                        前往系统设置配置 CLI 路径
                      </button>
                      <button
                        type="button"
                        onClick={() => setToggleErrors((prev) => ({ ...prev, [catalog.id]: null }))}
                        className="text-slate-500 dark:text-slate-400 hover:underline"
                      >
                        关闭提示
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )
        }

        const groups = liveProvider?.groups ?? []
        const badgeText = liveProvider?.sourceBadge ?? catalog.defaultBadge

        return (
          <section key={catalog.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {catalog.name}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 dark:border-emerald-500/35 bg-[#e8f8f0] dark:bg-[#122621] px-2 py-0.5 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  {badgeText}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
                  卡片右上角可控制是否展示在悬浮窗
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-300">启用查询</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={true}
                    onClick={() => void handleToggleProvider(catalog.id, false)}
                    title={`关闭后将停止查询 ${catalog.name} 额度并隐藏下方卡片`}
                    className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full bg-emerald-500 transition-colors"
                  >
                    <span className="inline-block h-3.5 w-3.5 translate-x-[18px] transform rounded-full bg-white shadow transition-transform" />
                  </button>
                </div>
              </div>
            </div>

            {providerError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-[#fff1f2] dark:bg-[#2a151c] p-3.5 text-xs text-rose-700 dark:text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="leading-relaxed break-words">{providerError}</p>
                  <div className="flex items-center gap-4 pt-0.5">
                    <button
                      type="button"
                      onClick={onRefresh}
                      disabled={refreshDisabled}
                      className="font-medium text-sky-600 dark:text-sky-300 hover:underline disabled:opacity-50"
                    >
                      立即重试
                    </button>
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="font-medium text-slate-600 dark:text-slate-300 hover:underline"
                    >
                      前往系统设置检查 CLI 路径
                    </button>
                  </div>
                </div>
              </div>
            )}

            {groups.length === 0 && quotaState.loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="animate-pulse rounded-2xl border border-[#dce3ee] dark:border-[#283144] bg-[#ffffff] dark:bg-[#191f2c] p-4 space-y-3">
                  <div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800" />
                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800" />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {groups.map((group) => (
                  <DashboardGroupCard
                    key={group.id}
                    group={group}
                    nowMs={nowMs}
                    isPinnedToWidget={pinnedSet.has(group.id)}
                    onTogglePin={handleTogglePinGroup}
                  />
                ))}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
