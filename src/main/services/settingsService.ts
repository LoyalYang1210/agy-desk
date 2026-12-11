import fs from 'fs'
import path from 'path'
import { app } from 'electron'
import { ALLOWED_REFRESH_INTERVALS, DEFAULT_SETTINGS, type AppSettings } from '../../shared/types'

type SettingsListener = (settings: AppSettings) => void

export class SettingsService {
  private settings: AppSettings
  private readonly filePath: string
  private readonly listeners = new Set<SettingsListener>()

  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'settings.json')
    this.settings = this.load()
  }

  private sanitize(raw: Partial<AppSettings>): AppSettings {
    const merged: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...raw
    }

    const interval = Number(merged.refreshIntervalMinutes)
    const allowedSet = new Set<number>(ALLOWED_REFRESH_INTERVALS)
    merged.refreshIntervalMinutes = allowedSet.has(interval)
      ? interval
      : Math.max(2, Number.isFinite(interval) ? Math.round(interval) : DEFAULT_SETTINGS.refreshIntervalMinutes)

    merged.theme =
      merged.theme === 'light' || merged.theme === 'dark' || merged.theme === 'system'
        ? merged.theme
        : DEFAULT_SETTINGS.theme
    merged.refreshMode = merged.refreshMode === 'manual' ? 'manual' : 'auto'
    merged.floatingMode = Boolean(merged.floatingMode)
    merged.alwaysOnTop = Boolean(merged.alwaysOnTop)
    merged.collapsed = Boolean(merged.collapsed)
    merged.pauseWhenLocked = Boolean(merged.pauseWhenLocked)
    merged.hotkeysEnabled = Boolean(merged.hotkeysEnabled)
    merged.launchAtStartup = Boolean(merged.launchAtStartup)
    merged.agyPath = typeof merged.agyPath === 'string' ? merged.agyPath.trim() : ''
    merged.toggleHotkey =
      typeof merged.toggleHotkey === 'string' && merged.toggleHotkey.trim()
        ? merged.toggleHotkey.trim()
        : DEFAULT_SETTINGS.toggleHotkey
    merged.refreshHotkey =
      typeof merged.refreshHotkey === 'string' && merged.refreshHotkey.trim()
        ? merged.refreshHotkey.trim()
        : DEFAULT_SETTINGS.refreshHotkey

    if (
      merged.windowPosition &&
      (typeof merged.windowPosition.x !== 'number' || typeof merged.windowPosition.y !== 'number')
    ) {
      merged.windowPosition = null
    }

    return merged
  }

  private load(): AppSettings {
    try {
      if (fs.existsSync(this.filePath)) {
        const content = fs.readFileSync(this.filePath, 'utf-8')
        const parsed = JSON.parse(content) as Partial<AppSettings>
        return this.sanitize(parsed)
      }
    } catch {
      // Fallback to defaults if config file is corrupted
    }
    return { ...DEFAULT_SETTINGS }
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true })
      fs.writeFileSync(this.filePath, JSON.stringify(this.settings, null, 2), 'utf-8')
    } catch {
      // Non-fatal persistence failure
    }
  }

  private applyLoginItem(): void {
    try {
      if (app.isPackaged) {
        app.setLoginItemSettings({
          openAtLogin: this.settings.launchAtStartup
        })
      }
    } catch {
      // Ignore on unsupported environments
    }
  }

  public get(): AppSettings {
    return { ...this.settings }
  }

  public update(patch: Partial<AppSettings>): AppSettings {
    const prevLaunch = this.settings.launchAtStartup
    this.settings = this.sanitize({ ...this.settings, ...patch })
    this.save()
    if (this.settings.launchAtStartup !== prevLaunch) {
      this.applyLoginItem()
    }
    const snapshot = this.get()
    for (const listener of this.listeners) {
      listener(snapshot)
    }
    return snapshot
  }

  public subscribe(listener: SettingsListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
}
