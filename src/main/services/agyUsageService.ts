import { execFile } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import type {
  AppSettings,
  DetectAgyResult,
  QuotaProviderSnapshot,
  QuotaSnapshot,
  QuotaState
} from '../../shared/types'
import { parseAgyUsageOutput } from '../../shared/usageParser'
import { detectCodexExecutable, probeCodexRateLimitsViaRpc } from './codexUsageProbe'

type QuotaListener = (state: QuotaState) => void

export type AgyUsageExecutor = (executablePath: string) => Promise<string>
export type CodexUsageExecutor = (executablePath: string) => Promise<QuotaProviderSnapshot>

const MANUAL_COOLDOWN_MS = 5000
const COMMAND_TIMEOUT_MS = 25000
const PROVIDER_ORDER = ['antigravity', 'codex'] as const

// Use print-mode /usage (compatible with agy >= 1.1.11, zero tokens/turns)
export const AGY_USAGE_ARGS: readonly string[] = [
  '-p',
  '/usage',
  '--output-format',
  'json',
  '--print-timeout',
  '20s'
]

// Disable agy's internal background auto-updater during quota probes to prevent
// Windows console popup / PowerShell focus theft (must be string 'true', not '1')
export const AGY_PROBE_ENV: Readonly<Record<string, string>> = {
  AGY_CLI_DISABLE_AUTO_UPDATE: 'true'
}

function isExistingFile(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile()
  } catch {
    return false
  }
}

export function detectAgyExecutable(customPath?: string): DetectAgyResult {
  if (customPath && customPath.trim()) {
    const candidate = customPath.trim()
    try {
      const stat = fs.statSync(candidate)
      if (stat.isDirectory()) {
        return {
          found: false,
          path: candidate,
          error: '指定的路径是一个文件夹而非可执行文件，请指向具体的 agy.exe（或留空自动检测）'
        }
      }
      if (stat.isFile()) {
        return { found: true, path: candidate, error: null }
      }
    } catch {
      return {
        found: false,
        path: candidate,
        error: `指定的 agy 路径不存在：${candidate}，请检查路径或留空自动检测`
      }
    }
    return {
      found: false,
      path: candidate,
      error: '指定的 agy 路径无效，请确认指向有效的可执行文件'
    }
  }

  const candidates: string[] = []
  const home = os.homedir()

  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local')
    candidates.push(
      path.join(localAppData, 'agy', 'bin', 'agy.exe'),
      path.join(home, '.agy', 'bin', 'agy.exe')
    )
  } else {
    candidates.push(
      '/usr/local/bin/agy',
      '/opt/homebrew/bin/agy',
      path.join(home, '.local', 'bin', 'agy'),
      path.join(home, '.agy', 'bin', 'agy')
    )
  }

  for (const candidate of candidates) {
    if (isExistingFile(candidate)) {
      return { found: true, path: candidate, error: null }
    }
  }

  // Fallback to searching PATH
  const pathEnv = process.env.PATH || ''
  const pathSep = process.platform === 'win32' ? ';' : ':'
  const exeNames = process.platform === 'win32' ? ['agy.exe', 'agy.cmd'] : ['agy']

  for (const dir of pathEnv.split(pathSep)) {
    if (!dir) continue
    for (const exeName of exeNames) {
      const fullPath = path.join(dir, exeName)
      if (isExistingFile(fullPath)) {
        return { found: true, path: fullPath, error: null }
      }
    }
  }

  return {
    found: false,
    path: null,
    error: '未检测到本机安装的 Antigravity CLI (agy)，请先安装或在系统设置中手动指定路径'
  }
}

function defaultExecAgyUsage(executablePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      executablePath,
      [...AGY_USAGE_ARGS],
      {
        timeout: COMMAND_TIMEOUT_MS,
        windowsHide: true,
        maxBuffer: 1024 * 1024,
        env: {
          ...process.env,
          ...AGY_PROBE_ENV
        }
      },
      (error, stdout, stderr) => {
        if (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            reject(
              new Error('未找到 agy 可执行文件，请确认已安装 Antigravity CLI 或在系统设置中指定正确路径')
            )
            return
          }
          if (error.killed) {
            reject(new Error('调用 agy 额度查询超时（25秒），请检查网络或确认路径指向官方 agy.exe'))
            return
          }
          const detail = (stderr || stdout || error.message || '').trim()
          reject(
            new Error(
              detail
                ? `agy 执行失败（请确认路径指向官方 agy.exe 且已登录）: ${detail.slice(0, 180)}`
                : 'agy 额度查询执行失败，请确认路径指向官方 agy.exe'
            )
          )
          return
        }
        resolve(stdout)
      }
    )
  })
}

export class AgyUsageService {
  private state: QuotaState = {
    snapshot: null,
    loading: false,
    error: null,
    providerErrors: {},
    cooldownUntil: null,
    isSystemLocked: false,
    nextAutoRefreshAt: null,
    agyExecutablePath: null,
    codexExecutablePath: null
  }

  private settings: AppSettings
  private readonly agyExecutor: AgyUsageExecutor
  private readonly codexExecutor: CodexUsageExecutor
  private readonly providerSnapshots = new Map<string, QuotaProviderSnapshot>()
  private timer: NodeJS.Timeout | null = null
  private inFlight: Promise<QuotaState> | null = null
  private lastFetchCompletedAt = 0
  private started = false
  private readonly listeners = new Set<QuotaListener>()

  constructor(
    initialSettings: AppSettings,
    agyExecutor: AgyUsageExecutor = defaultExecAgyUsage,
    codexExecutor: CodexUsageExecutor = probeCodexRateLimitsViaRpc
  ) {
    this.settings = initialSettings
    this.agyExecutor = agyExecutor
    this.codexExecutor = codexExecutor
    this.state.agyExecutablePath = detectAgyExecutable(initialSettings.agyPath).path
    this.state.codexExecutablePath = detectCodexExecutable(initialSettings.codexPath).path
  }

  public getState(): QuotaState {
    return {
      ...this.state,
      providerErrors: { ...this.state.providerErrors }
    }
  }

  public subscribe(listener: QuotaListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(): void {
    const copy = this.getState()
    for (const listener of this.listeners) {
      listener(copy)
    }
  }

  private isProviderEnabled(providerId: string): boolean {
    return Boolean(this.settings.enabledProviders?.[providerId])
  }

  private getEnabledProviderIds(): string[] {
    return PROVIDER_ORDER.filter((id) => this.isProviderEnabled(id))
  }

  private hasAnyEnabledProvider(): boolean {
    return this.getEnabledProviderIds().length > 0
  }

  private getIntervalMs(): number {
    return Math.max(2, this.settings.refreshIntervalMinutes) * 60 * 1000
  }

  private isAutoRefreshActive(): boolean {
    if (!this.started) return false
    if (!this.hasAnyEnabledProvider()) return false
    if (this.settings.refreshMode !== 'auto') return false
    if (this.state.isSystemLocked && this.settings.pauseWhenLocked) return false
    return true
  }

  private rebuildSnapshot(fetchedAt?: Date): void {
    const enabledProviders: QuotaProviderSnapshot[] = []
    for (const id of PROVIDER_ORDER) {
      if (!this.isProviderEnabled(id)) continue
      const snap = this.providerSnapshots.get(id)
      if (snap) enabledProviders.push(snap)
    }

    if (enabledProviders.length === 0) {
      this.state.snapshot = null
    } else {
      const mergedGroups = enabledProviders.flatMap((p) => p.groups)
      const prevFetchedAt = this.state.snapshot?.fetchedAt
      const snapshot: QuotaSnapshot = {
        fetchedAt: fetchedAt ? fetchedAt.toISOString() : prevFetchedAt ?? new Date().toISOString(),
        description: enabledProviders[0]?.description ?? '',
        providers: enabledProviders,
        groups: mergedGroups
      }
      this.state.snapshot = snapshot
    }

    const firstError =
      PROVIDER_ORDER.map((id) => (this.isProviderEnabled(id) ? this.state.providerErrors[id] : null))
        .find((msg): msg is string => Boolean(msg)) ?? null
    this.state.error = firstError
  }

  public applySettings(nextSettings: AppSettings): void {
    const prev = this.settings
    this.settings = nextSettings

    const agyPathChanged = nextSettings.agyPath !== prev.agyPath
    const codexPathChanged = nextSettings.codexPath !== prev.codexPath
    if (agyPathChanged) {
      this.state.agyExecutablePath = detectAgyExecutable(nextSettings.agyPath).path
    }
    if (codexPathChanged) {
      this.state.codexExecutablePath = detectCodexExecutable(nextSettings.codexPath).path
    }

    const newlyEnabled: string[] = []
    const newlyDisabled: string[] = []
    for (const id of PROVIDER_ORDER) {
      const wasEnabled = Boolean(prev.enabledProviders?.[id])
      const isNowEnabled = Boolean(nextSettings.enabledProviders?.[id])
      if (isNowEnabled && !wasEnabled) newlyEnabled.push(id)
      if (!isNowEnabled && wasEnabled) newlyDisabled.push(id)
    }

    if (newlyDisabled.length > 0) {
      for (const id of newlyDisabled) {
        this.providerSnapshots.delete(id)
        delete this.state.providerErrors[id]
      }
      this.rebuildSnapshot()
      if (!this.hasAnyEnabledProvider()) {
        this.clearTimer()
        this.state.nextAutoRefreshAt = null
        this.state.loading = false
      }
      this.emit()
    }

    if (newlyEnabled.length > 0) {
      if (this.started) {
        void this.refresh({ bypassCooldown: true, targetProviders: newlyEnabled })
      } else {
        this.emit()
      }
      return
    }

    if (!this.hasAnyEnabledProvider()) {
      this.clearTimer()
      this.state.nextAutoRefreshAt = null
      if (agyPathChanged || codexPathChanged) {
        this.emit()
      }
      return
    }

    const refreshConfigChanged =
      nextSettings.refreshMode !== prev.refreshMode ||
      nextSettings.refreshIntervalMinutes !== prev.refreshIntervalMinutes ||
      nextSettings.pauseWhenLocked !== prev.pauseWhenLocked

    if (!refreshConfigChanged) {
      if (agyPathChanged || codexPathChanged) {
        this.emit()
      }
      return
    }

    // Refresh configuration actually changed: adjust timer cleanly without losing elapsed time
    if (!this.isAutoRefreshActive()) {
      this.clearTimer()
      this.state.nextAutoRefreshAt = null
      this.emit()
      return
    }

    const intervalMs = this.getIntervalMs()
    const elapsed = this.lastFetchCompletedAt > 0 ? Date.now() - this.lastFetchCompletedAt : 0

    if (this.lastFetchCompletedAt > 0 && elapsed >= intervalMs) {
      this.clearTimer()
      this.state.nextAutoRefreshAt = null
      void this.refresh({ bypassCooldown: true })
    } else {
      const remainingMs =
        this.lastFetchCompletedAt > 0 ? Math.max(1000, intervalMs - elapsed) : intervalMs
      this.scheduleNextTick(remainingMs)
      this.emit()
    }
  }

  public start(): void {
    this.started = true
    if (!this.hasAnyEnabledProvider()) {
      this.clearTimer()
      this.state.nextAutoRefreshAt = null
      this.state.loading = false
      this.emit()
      return
    }
    // Enabled channels fetch once on startup even if refreshMode is manual
    void this.refresh({ bypassCooldown: true })
  }

  public stop(): void {
    this.started = false
    this.clearTimer()
    this.state.nextAutoRefreshAt = null
  }

  public setSystemLocked(locked: boolean): void {
    if (this.state.isSystemLocked === locked) return
    this.state.isSystemLocked = locked
    if (locked && this.settings.pauseWhenLocked) {
      this.clearTimer()
      this.state.nextAutoRefreshAt = null
      this.emit()
      return
    }
    if (!locked) {
      if (!this.isAutoRefreshActive()) {
        this.emit()
        return
      }
      const intervalMs = this.getIntervalMs()
      const elapsed = this.lastFetchCompletedAt > 0 ? Date.now() - this.lastFetchCompletedAt : 0
      if (this.lastFetchCompletedAt > 0 && elapsed >= intervalMs) {
        void this.refresh({ bypassCooldown: true })
      } else {
        const remainingMs =
          this.lastFetchCompletedAt > 0 ? Math.max(1000, intervalMs - elapsed) : intervalMs
        this.scheduleNextTick(remainingMs)
        this.emit()
      }
    }
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  private scheduleNextTick(delayMs?: number): void {
    this.clearTimer()
    if (!this.isAutoRefreshActive()) {
      this.state.nextAutoRefreshAt = null
      return
    }

    const waitMs = Math.max(1000, delayMs ?? this.getIntervalMs())
    this.state.nextAutoRefreshAt = Date.now() + waitMs
    this.timer = setTimeout(() => {
      this.timer = null
      if (!this.isAutoRefreshActive()) {
        this.state.nextAutoRefreshAt = null
        this.emit()
        return
      }
      void this.refresh({ bypassCooldown: true })
    }, waitMs)
  }

  private async fetchSingleProvider(providerId: string): Promise<void> {
    if (providerId === 'antigravity') {
      const detected = detectAgyExecutable(this.settings.agyPath)
      this.state.agyExecutablePath = detected.path
      const exeToRun = detected.path || (process.platform === 'win32' ? 'agy.exe' : 'agy')
      const stdout = await this.agyExecutor(exeToRun)
      if (!this.isProviderEnabled('antigravity')) return
      const parsed = parseAgyUsageOutput(stdout, new Date())
      const agyProvider = parsed.providers[0]
      if (agyProvider) {
        this.providerSnapshots.set('antigravity', agyProvider)
        this.state.providerErrors.antigravity = null
      }
      return
    }

    if (providerId === 'codex') {
      const detected = detectCodexExecutable(this.settings.codexPath)
      this.state.codexExecutablePath = detected.path
      const exeToRun = detected.path || (process.platform === 'win32' ? 'codex.cmd' : 'codex')
      const codexProvider = await this.codexExecutor(exeToRun)
      if (!this.isProviderEnabled('codex')) return
      this.providerSnapshots.set('codex', codexProvider)
      this.state.providerErrors.codex = null
    }
  }

  public async refresh(options?: {
    bypassCooldown?: boolean
    targetProviders?: string[]
  }): Promise<QuotaState> {
    const targets = (options?.targetProviders ?? this.getEnabledProviderIds()).filter((id) =>
      this.isProviderEnabled(id)
    )
    if (targets.length === 0) {
      return this.getState()
    }

    if (this.inFlight && !options?.targetProviders) {
      return this.inFlight
    }

    const now = Date.now()
    if (!options?.bypassCooldown && this.state.cooldownUntil && now < this.state.cooldownUntil) {
      return this.getState()
    }

    this.clearTimer()
    this.state.loading = true
    for (const id of targets) {
      this.state.providerErrors[id] = null
    }
    this.emit()

    let runPromise: Promise<QuotaState> | null = null
    runPromise = (async () => {
      try {
        await Promise.all(
          targets.map(async (providerId) => {
            try {
              await this.fetchSingleProvider(providerId)
            } catch (err) {
              if (!this.isProviderEnabled(providerId)) return
              this.state.providerErrors[providerId] =
                (err as Error).message || `${providerId} 配额刷新失败`
            }
          })
        )
        const completedAt = Date.now()
        this.lastFetchCompletedAt = completedAt
        this.rebuildSnapshot(new Date(completedAt))
        this.state.cooldownUntil = completedAt + MANUAL_COOLDOWN_MS
      } finally {
        this.state.loading = false
        if (this.inFlight === runPromise) {
          this.inFlight = null
        }
        if (this.isAutoRefreshActive()) {
          this.scheduleNextTick(this.getIntervalMs())
        } else {
          this.clearTimer()
          this.state.nextAutoRefreshAt = null
        }
        this.emit()
      }
      return this.getState()
    })()

    this.inFlight = runPromise
    return runPromise
  }
}
