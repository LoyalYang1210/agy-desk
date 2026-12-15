import type { QuotaSeverity, QuotaVendor } from '@shared/types'

export function severityStyles(severity: QuotaSeverity): {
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

export function vendorBadgeClass(vendor: QuotaVendor): string {
  switch (vendor) {
    case 'Google':
      return 'border-sky-500/30 bg-[#e0f2fe] dark:bg-[#132a3e] text-sky-700 dark:text-sky-300'
    case 'Anthropic':
      return 'border-orange-500/30 bg-[#ffedd5] dark:bg-[#332014] text-orange-700 dark:text-orange-300'
    case 'OpenAI':
      return 'border-emerald-500/30 bg-[#dcfce7] dark:bg-[#132d23] text-emerald-700 dark:text-emerald-300'
    default:
      return 'border-slate-400/30 bg-[#eef2f7] dark:bg-[#222a3b] text-slate-700 dark:text-slate-300'
  }
}

export function formatClockTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '--:--:--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export function formatNextRefreshCountdown(nextAutoRefreshAt: number | null, nowMs: number): string {
  if (!nextAutoRefreshAt) return ''
  const sec = Math.max(0, Math.ceil((nextAutoRefreshAt - nowMs) / 1000))
  if (sec <= 0) return '即将自动刷新...'
  const m = Math.floor(sec / 60)
  const s = String(sec % 60).padStart(2, '0')
  return `${m}:${s}`
}
