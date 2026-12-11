export type QuotaSeverity = 'healthy' | 'warning' | 'critical'
export type RefreshMode = 'auto' | 'manual'
export type AppView = 'quota' | 'settings'
export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export interface RawUsageBucket {
  id: string
  name: string
  description?: string
  window?: string
  remaining_fraction: number
  reset_time?: string
  disabled?: boolean
}

export interface RawUsageGroup {
  name: string
  description?: string
  buckets?: RawUsageBucket[]
}

export interface RawAgyUsageResponse {
  conversation_id?: string
  status?: string
  response?: string
  duration_seconds?: number
  num_turns?: number
  usage?: {
    input_tokens?: number
    output_tokens?: number
    thinking_tokens?: number
    cache_read_tokens?: number
    total_tokens?: number
  }
  command?: {
    name?: string
    data?: {
      description?: string
      groups?: RawUsageGroup[]
    }
  }
}

export interface QuotaBucket {
  id: string
  name: string
  window: '5h' | 'weekly' | string
  remainingFraction: number
  remainingPercent: number
  resetTime: string | null
  description?: string
  disabled?: boolean
  severity: QuotaSeverity
}

export interface QuotaGroup {
  id: string
  name: string
  shortName: string
  description: string
  models: string[]
  fiveHourBucket: QuotaBucket | null
  weeklyBucket: QuotaBucket | null
  buckets: QuotaBucket[]
}

export interface QuotaSnapshot {
  fetchedAt: string
  description: string
  groups: QuotaGroup[]
}

export interface QuotaState {
  snapshot: QuotaSnapshot | null
  loading: boolean
  error: string | null
  cooldownUntil: number | null
  isSystemLocked: boolean
  nextAutoRefreshAt: number | null
  agyExecutablePath: string | null
}

export interface WindowPosition {
  x: number
  y: number
}

export interface AppSettings {
  theme: ThemePreference
  floatingMode: boolean
  alwaysOnTop: boolean
  collapsed: boolean
  refreshMode: RefreshMode
  refreshIntervalMinutes: number
  pauseWhenLocked: boolean
  hotkeysEnabled: boolean
  toggleHotkey: string
  refreshHotkey: string
  agyPath: string
  launchAtStartup: boolean
  windowPosition: WindowPosition | null
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  floatingMode: true,
  alwaysOnTop: true,
  collapsed: false,
  refreshMode: 'auto',
  refreshIntervalMinutes: 5,
  pauseWhenLocked: true,
  hotkeysEnabled: true,
  toggleHotkey: 'CommandOrControl+Alt+U',
  refreshHotkey: 'CommandOrControl+Alt+R',
  agyPath: '',
  launchAtStartup: false,
  windowPosition: null
}

export const ALLOWED_REFRESH_INTERVALS = [2, 3, 5, 10, 15, 30] as const

export interface AgyDeskApi {
  getQuotaState: () => Promise<QuotaState>
  refreshQuota: () => Promise<QuotaState>
  getSettings: () => Promise<AppSettings>
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
  setContentHeight: (height: number, view?: AppView) => Promise<void>
  hideWindow: () => Promise<void>
  quitApp: () => Promise<void>
  detectAgyPath: () => Promise<{ found: boolean; path: string | null }>
  getAppInfo: () => Promise<{ version: string; platform: string }>
  getResolvedTheme: () => Promise<ResolvedTheme>
  onQuotaStateChanged: (callback: (state: QuotaState) => void) => () => void
  onSettingsChanged: (callback: (settings: AppSettings) => void) => () => void
  onThemeChanged: (callback: (theme: ResolvedTheme) => void) => () => void
  onNavigate: (callback: (view: AppView) => void) => () => void
}
