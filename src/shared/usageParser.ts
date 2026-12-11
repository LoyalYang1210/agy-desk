import type {
  QuotaBucket,
  QuotaGroup,
  QuotaSeverity,
  QuotaSnapshot,
  RawAgyUsageResponse,
  RawUsageBucket,
  RawUsageGroup
} from './types'

export function getQuotaSeverity(remainingFraction: number): QuotaSeverity {
  if (remainingFraction > 0.5) return 'healthy'
  if (remainingFraction >= 0.2) return 'warning'
  return 'critical'
}

export function clampFraction(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num)) return 0
  return Math.max(0, Math.min(1, num))
}

export function extractModelsFromDescription(description?: string): string[] {
  if (!description) return []
  const cleaned = description.replace(/^Models within this group:\s*/i, '').trim()
  if (!cleaned) return []
  return cleaned
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

export function toShortGroupName(name: string): string {
  const lower = name.toLowerCase()
  if (lower.includes('gemini')) return 'Gemini'
  if (lower.includes('claude') && lower.includes('gpt')) return 'Claude / GPT'
  if (lower.includes('claude')) return 'Claude'
  if (lower.includes('gpt')) return 'GPT'
  return name.replace(/\s+models?$/i, '').trim() || name
}

function normalizeBucket(raw: RawUsageBucket): QuotaBucket {
  const remainingFraction = clampFraction(raw.remaining_fraction)
  const remainingPercent = Number((remainingFraction * 100).toFixed(2))
  const windowType =
    raw.window === '5h' || raw.id.endsWith('-5h')
      ? '5h'
      : raw.window === 'weekly' || raw.id.endsWith('-weekly')
        ? 'weekly'
        : raw.window || 'other'

  return {
    id: raw.id || `${windowType}-bucket`,
    name: raw.name || (windowType === '5h' ? 'Five Hour Limit Remaining' : 'Weekly Limit Remaining'),
    window: windowType,
    remainingFraction,
    remainingPercent,
    resetTime: raw.reset_time && raw.reset_time.trim() ? raw.reset_time.trim() : null,
    description: raw.description,
    disabled: Boolean(raw.disabled),
    severity: getQuotaSeverity(remainingFraction)
  }
}

function normalizeGroup(raw: RawUsageGroup, index: number): QuotaGroup {
  const buckets = (raw.buckets ?? []).map(normalizeBucket)
  const fiveHourBucket = buckets.find((b) => b.window === '5h') ?? null
  const weeklyBucket = buckets.find((b) => b.window === 'weekly') ?? null
  const name = raw.name || `Model Group ${index + 1}`

  return {
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `group-${index}`,
    name,
    shortName: toShortGroupName(name),
    description: raw.description ?? '',
    models: extractModelsFromDescription(raw.description),
    fiveHourBucket,
    weeklyBucket,
    buckets
  }
}

function extractJsonObject(rawOutput: string): string {
  const trimmed = rawOutput.trim()
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return trimmed
  }
  const firstBrace = trimmed.indexOf('{')
  const lastBrace = trimmed.lastIndexOf('}')
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1)
  }
  throw new Error('agy usage --json 未返回有效的 JSON 数据')
}

export function parseAgyUsageOutput(
  rawOutput: string,
  fetchedAt: Date = new Date()
): QuotaSnapshot {
  const jsonText = extractJsonObject(rawOutput)
  let parsed: RawAgyUsageResponse
  try {
    parsed = JSON.parse(jsonText) as RawAgyUsageResponse
  } catch (err) {
    throw new Error(`解析 agy usage 输出失败: ${(err as Error).message}`)
  }

  if (parsed.status && parsed.status.toUpperCase() !== 'SUCCESS') {
    throw new Error(`agy usage 返回异常状态: ${parsed.status}`)
  }

  const rawGroups = parsed.command?.data?.groups
  if (!Array.isArray(rawGroups) || rawGroups.length === 0) {
    throw new Error('未在 agy usage 输出中找到模型配额分组数据（请确认已使用 Google 账号登录 agy）')
  }

  return {
    fetchedAt: fetchedAt.toISOString(),
    description: parsed.command?.data?.description ?? '',
    groups: rawGroups.map(normalizeGroup)
  }
}

export function formatPercent(fraction: number, decimals = 1): string {
  const pct = clampFraction(fraction) * 100
  if (pct >= 99.95) return '100%'
  if (pct <= 0.04) return '0%'
  return `${pct.toFixed(decimals)}%`
}

export interface CountdownDisplay {
  countdownText: string
  localTimeText: string
  isResetting: boolean
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatResetCountdown(
  resetTimeIso: string | null,
  nowMs: number = Date.now()
): CountdownDisplay {
  if (!resetTimeIso) {
    return {
      countdownText: '满额可用',
      localTimeText: '未使用',
      isResetting: false
    }
  }

  const targetMs = Date.parse(resetTimeIso)
  if (Number.isNaN(targetMs)) {
    return {
      countdownText: '重置时间未知',
      localTimeText: '',
      isResetting: false
    }
  }

  const targetDate = new Date(targetMs)
  const nowDate = new Date(nowMs)

  const sameDay =
    targetDate.getFullYear() === nowDate.getFullYear() &&
    targetDate.getMonth() === nowDate.getMonth() &&
    targetDate.getDate() === nowDate.getDate()

  const tomorrow = new Date(nowDate)
  tomorrow.setDate(nowDate.getDate() + 1)
  const isTomorrow =
    targetDate.getFullYear() === tomorrow.getFullYear() &&
    targetDate.getMonth() === tomorrow.getMonth() &&
    targetDate.getDate() === tomorrow.getDate()

  const hhmm = `${pad2(targetDate.getHours())}:${pad2(targetDate.getMinutes())}`
  const localTimeText = sameDay
    ? `今日 ${hhmm}`
    : isTomorrow
      ? `明日 ${hhmm}`
      : `${pad2(targetDate.getMonth() + 1)}-${pad2(targetDate.getDate())} ${hhmm}`

  const diffSec = Math.floor((targetMs - nowMs) / 1000)
  if (diffSec <= 0) {
    return {
      countdownText: '已到重置时间',
      localTimeText,
      isResetting: true
    }
  }

  const days = Math.floor(diffSec / 86400)
  const hours = Math.floor((diffSec % 86400) / 3600)
  const minutes = Math.floor((diffSec % 3600) / 60)
  const seconds = diffSec % 60

  let countdownText: string
  if (days > 0) {
    countdownText = `${days}天 ${hours}小时后重置`
  } else if (hours > 0) {
    countdownText = `${hours}小时 ${minutes}分后重置`
  } else if (minutes > 0) {
    countdownText = `${minutes}分 ${pad2(seconds)}秒后重置`
  } else {
    countdownText = `${seconds}秒后重置`
  }

  return {
    countdownText,
    localTimeText,
    isResetting: false
  }
}

export function buildTrayTooltip(snapshot: QuotaSnapshot | null, error?: string | null): string {
  if (!snapshot) {
    return error ? `agy-desk · 刷新异常` : 'agy-desk · Antigravity 配额看板'
  }
  const lines = snapshot.groups.map((group) => {
    const fiveH = group.fiveHourBucket ? `5h ${formatPercent(group.fiveHourBucket.remainingFraction)}` : ''
    const weekly = group.weeklyBucket ? `周 ${formatPercent(group.weeklyBucket.remainingFraction)}` : ''
    const summary = [fiveH, weekly].filter(Boolean).join(' / ')
    return `${group.shortName}: ${summary}`
  })
  return `agy-desk\n${lines.join('\n')}`.slice(0, 127)
}
