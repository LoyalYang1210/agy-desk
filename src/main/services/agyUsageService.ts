import { execFile } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import type { AppSettings, QuotaState } from '../../shared/types'
import { parseAgyUsageOutput } from '../../shared/usageParser'

type QuotaListener = (state: QuotaState) => void

const MANUAL_COOLDOWN_MS = 5000
const COMMAND_TIMEOUT_MS = 15000

export function detectAgyExecutable(customPath?: string): { found: boolean; path: string | null } {
  if (customPath && customPath.trim()) {
    const candidate = customPath.trim()
    if (fs.existsSync(candidate)) {
      return { found: true, path: candidate }
    }
    return { found: false, path: candidate }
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
    if (fs.existsSync(candidate)) {
      return { found: true, path: candidate }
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
      if (fs.existsSync(fullPath)) {
        return { found: true, path: fullPath }
      }
    }
  }

  return { found: false, path: null }
}

function execAgyUsage(executablePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      executablePath,
      ['usage', '--json'],
      {
        timeout: COMMAND_TIMEOUT_MS,
        windowsHide: true,
        maxBuffer: 1024 * 1024
      },
      (error, stdout, stderr) => {
        if (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            reject(new Error('未找到 agy 命令，请确认已安装 Antigravity CLI 或在设置中指定 agy 路径'))
            return
          }
          if (error.killed) {
            reject(new Error('调用 agy usage --json 超时（15秒），请检查网络或稍后重试'))
            return
          }
          const detail = (stderr || stdout || error.message || '').trim()
          reject(new Error(detail ? `agy 执行失败: ${detail.slice(0, 180)}` : 'agy usage --json 执行失败'))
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
    cooldownUntil: null,
    isSystemLocked: false,
    nextAutoRefreshAt: null,
    agyExecutablePath: null
  }

  private settings: AppSettings
  private timer: NodeJS.Timeout | null = null
  private inFlight: Promise<QuotaState> | null = null
  private lastFetchCompletedAt = 0
  private readonly listeners = new Set<QuotaListener>()

  constructor(initialSettings: AppSettings) {
    this.settings = initialSettings
    const detected = detectAgyExecutable(initialSettings.agyPath)
    this.state.agyExecutablePath = detected.path
  }

  public getState(): QuotaState {
    return { ...this.state }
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

  public applySettings(nextSettings: AppSettings): void {
    const pathChanged = nextSettings.agyPath !== this.settings.agyPath
    this.settings = nextSettings
    if (pathChanged) {
      this.state.agyExecutablePath = detectAgyExecutable(nextSettings.agyPath).path
    }
    this.rescheduleTimer()
    this.emit()
  }

  public start(): void {
    void this.refresh({ bypassCooldown: true })
    this.rescheduleTimer()
  }

  public stop(): void {
    this.clearTimer()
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
      this.rescheduleTimer()
      // If unlocked after an interval elapsed, do a gentle refresh
      const intervalMs = Math.max(2, this.settings.refreshIntervalMinutes) * 60 * 1000
      if (
        this.settings.refreshMode === 'auto' &&
        Date.now() - this.lastFetchCompletedAt >= intervalMs
      ) {
        void this.refresh({ bypassCooldown: true })
      } else {
        this.emit()
      }
    }
  }

  private clearTimer(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  private rescheduleTimer(): void {
    this.clearTimer()
    if (this.settings.refreshMode !== 'auto') {
      this.state.nextAutoRefreshAt = null
      return
    }
    if (this.state.isSystemLocked && this.settings.pauseWhenLocked) {
      this.state.nextAutoRefreshAt = null
      return
    }

    const intervalMs = Math.max(2, this.settings.refreshIntervalMinutes) * 60 * 1000
    this.state.nextAutoRefreshAt = Date.now() + intervalMs
    this.timer = setInterval(() => {
      if (this.state.isSystemLocked && this.settings.pauseWhenLocked) {
        return
      }
      void this.refresh({ bypassCooldown: true })
    }, intervalMs)
  }

  public async refresh(options?: { bypassCooldown?: boolean }): Promise<QuotaState> {
    if (this.inFlight) {
      return this.inFlight
    }

    const now = Date.now()
    if (!options?.bypassCooldown && this.state.cooldownUntil && now < this.state.cooldownUntil) {
      return this.getState()
    }

    const detected = detectAgyExecutable(this.settings.agyPath)
    this.state.agyExecutablePath = detected.path
    const exeToRun = detected.path || (process.platform === 'win32' ? 'agy.exe' : 'agy')

    this.state.loading = true
    this.state.error = null
    this.emit()

    this.inFlight = (async () => {
      try {
        const stdout = await execAgyUsage(exeToRun)
        const snapshot = parseAgyUsageOutput(stdout, new Date())
        const completedAt = Date.now()
        this.lastFetchCompletedAt = completedAt
        this.state.snapshot = snapshot
        this.state.error = null
        this.state.cooldownUntil = completedAt + MANUAL_COOLDOWN_MS
      } catch (err) {
        const completedAt = Date.now()
        this.state.error = (err as Error).message || '刷新配额失败'
        this.state.cooldownUntil = completedAt + MANUAL_COOLDOWN_MS
      } finally {
        this.state.loading = false
        if (
          this.settings.refreshMode === 'auto' &&
          !(this.state.isSystemLocked && this.settings.pauseWhenLocked)
        ) {
          const intervalMs = Math.max(2, this.settings.refreshIntervalMinutes) * 60 * 1000
          this.state.nextAutoRefreshAt = Date.now() + intervalMs
        }
        this.inFlight = null
        this.emit()
      }
      return this.getState()
    })()

    return this.inFlight
  }
}
