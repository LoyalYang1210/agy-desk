import type { QuotaBucket, QuotaGroup, QuotaProviderSnapshot } from './types'
import { clampFraction, getQuotaSeverity } from './usageParser'

export interface RawCodexRateWindow {
  usedPercent?: unknown
  windowDurationMins?: unknown
  resetsAt?: unknown
}

export interface RawCodexRateLimits {
  limitId?: string | null
  limitName?: string | null
  primary?: RawCodexRateWindow | null
  secondary?: RawCodexRateWindow | null
  individualLimit?: {
    remainingPercent?: unknown
    resetsAt?: unknown
  } | null
  planType?: string | null
}

export interface RawCodexRateLimitsResult {
  rateLimits?: RawCodexRateLimits | null
}

const SESSION_WINDOW_MINS = 300
const WEEKLY_WINDOW_MINS = 10080
const MONTHLY_WINDOW_MINS = 43200
const DURATION_TOLERANCE_MINS = 5

function formatPlanLabel(planType?: string | null): string {
  if (!planType || typeof planType !== 'string') return ''
  const trimmed = planType.trim()
  if (!trimmed) return ''
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase()
}

function epochToIso(resetsAt: unknown): string | null {
  const num = typeof resetsAt === 'number' ? resetsAt : Number(resetsAt)
  if (!Number.isFinite(num) || num <= 0) return null
  // Codex RPC returns Unix epoch seconds; handle ms defensively
  const ms = num > 1e12 ? num : num * 1000
  const date = new Date(ms)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function classifyCodexWindow(durationMins: unknown, fallbackWindow: '5h' | 'weekly'): {
  window: string
  label: string
} {
  const mins = typeof durationMins === 'number' ? durationMins : Number(durationMins)
  if (Number.isFinite(mins) && mins > 0) {
    if (Math.abs(mins - SESSION_WINDOW_MINS) <= DURATION_TOLERANCE_MINS) {
      return { window: '5h', label: '5h 滚动限额' }
    }
    if (Math.abs(mins - WEEKLY_WINDOW_MINS) <= DURATION_TOLERANCE_MINS) {
      return { window: 'weekly', label: 'Weekly 周限额' }
    }
    if (Math.abs(mins - MONTHLY_WINDOW_MINS) <= 1440) {
      return { window: 'monthly', label: '30天 月度限额' }
    }
    if (mins >= 1440) {
      const days = Math.round(mins / 1440)
      return { window: `${days}d`, label: `${days}天 周期限额` }
    }
    const hours = Math.max(1, Math.round(mins / 60))
    return { window: `${hours}h`, label: `${hours}小时 周期限额` }
  }
  return fallbackWindow === '5h'
    ? { window: '5h', label: '5h 滚动限额' }
    : { window: 'weekly', label: 'Weekly 周限额' }
}

function buildWindowBucket(
  raw: RawCodexRateWindow | null | undefined,
  idPrefix: string,
  fallbackWindow: '5h' | 'weekly'
): QuotaBucket | null {
  if (!raw || typeof raw.usedPercent !== 'number' || !Number.isFinite(raw.usedPercent)) {
    return null
  }
  const remainingFraction = clampFraction((100 - raw.usedPercent) / 100)
  const remainingPercent = Number((remainingFraction * 100).toFixed(2))
  const { window, label } = classifyCodexWindow(raw.windowDurationMins, fallbackWindow)
  // If 0% used and no reset time, treat as full unused
  const resetTime = epochToIso(raw.resetsAt)

  return {
    id: `${idPrefix}-${window}`,
    name: label,
    window,
    remainingFraction,
    remainingPercent,
    resetTime,
    severity: getQuotaSeverity(remainingFraction)
  }
}

export function parseCodexRateLimitsResult(raw: unknown): QuotaProviderSnapshot {
  const wrapper = (raw && typeof raw === 'object' ? raw : {}) as RawCodexRateLimitsResult
  const limits = wrapper.rateLimits
  if (!limits || typeof limits !== 'object') {
    throw new Error('Codex CLI 未返回有效的配额数据（请确认已使用 ChatGPT 账号登录 codex）')
  }

  const buckets: QuotaBucket[] = []
  const primaryBucket = buildWindowBucket(limits.primary, 'codex-primary', '5h')
  const secondaryBucket = buildWindowBucket(limits.secondary, 'codex-secondary', 'weekly')

  if (primaryBucket) buckets.push(primaryBucket)
  if (secondaryBucket) buckets.push(secondaryBucket)

  // Workspace spend cap fallback when no primary/secondary window is reported
  if (
    buckets.length === 0 &&
    limits.individualLimit &&
    typeof limits.individualLimit.remainingPercent === 'number' &&
    Number.isFinite(limits.individualLimit.remainingPercent)
  ) {
    const remainingFraction = clampFraction(limits.individualLimit.remainingPercent / 100)
    buckets.push({
      id: 'codex-monthly-limit',
      name: '月度额度上限',
      window: 'monthly',
      remainingFraction,
      remainingPercent: Number((remainingFraction * 100).toFixed(2)),
      resetTime: epochToIso(limits.individualLimit.resetsAt),
      severity: getQuotaSeverity(remainingFraction)
    })
  }

  if (buckets.length === 0) {
    throw new Error('当前 Codex 账号未返回可用的额度窗口（API Key 模式不提供 ChatGPT 配额窗口）')
  }

  const fiveHourBucket = buckets.find((b) => b.window === '5h') ?? null
  const weeklyBucket = buckets.find((b) => b.window === 'weekly') ?? null
  const planLabel = formatPlanLabel(limits.planType)

  const group: QuotaGroup = {
    id: 'codex:codex-models',
    providerId: 'codex',
    name: planLabel ? `Codex (${planLabel})` : 'Codex Models',
    shortName: 'Codex',
    vendors: ['OpenAI'],
    description: planLabel ? `OpenAI Codex · ${planLabel} 套餐` : 'OpenAI Codex CLI',
    models: planLabel ? [`Codex · ${planLabel}`] : ['Codex CLI'],
    fiveHourBucket,
    weeklyBucket,
    buckets
  }

  return {
    id: 'codex',
    name: 'Codex',
    sourceBadge: planLabel ? `官方 CLI · ${planLabel}` : '官方 CLI · RPC',
    description: '通过官方 codex app-server 本地 JSON-RPC 读取账号配额，不读取 OAuth 凭证',
    groups: [group]
  }
}
