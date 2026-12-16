import fs from 'fs'
import path from 'path'
import { app } from 'electron'
import { ALLOWED_REFRESH_INTERVALS, DEFAULT_SETTINGS, type AppSettings } from '../../shared/types'

type SettingsListener = (settings: AppSettings) => void

interface LegacySettingsShape {
  alwaysOnTop?: boolean
  collapsed?: boolean
  windowPosition?: { x: number; y: number } | null
  toggleHotkey?: string
}

export class SettingsService {
  private settings: AppSettings
  private readonly filePath: string
  private readonly listeners = new Set<SettingsListener>()

  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'settings.json')
    this.settings = this.load()
  }

  private sanitize(raw: Partial<AppSettings> & LegacySettingsShape): AppSettings {
    const merged: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...raw
    }

    // Migrate legacy v0.1.0 fields if new dual-window fields are absent
    if (raw.floatingAlwaysOnTop === undefined && typeof raw.alwaysOnTop === 'boolean') {
      merged.floatingAlwaysOnTop = raw.alwaysOnTop
    }
    if (raw.floatingCollapsed === undefined && typeof raw.collapsed === 'boolean') {
      merged.floatingCollapsed = raw.collapsed
    }
    if (raw.floatingPosition === undefined && raw.windowPosition) {
      merged.floatingPosition = raw.windowPosition
    }
    if (raw.toggleMainHotkey === undefined && typeof raw.toggleHotkey === 'string') {
      merged.toggleMainHotkey = raw.toggleHotkey
    }

    const interval = Number(merged.refreshIntervalMinutes)
    const allowedSet = new Set<number>(ALLOWED_REFRESH_INTERVALS)
    merged.refreshIntervalMinutes = allowedSet.has(interval)
      ? interval
      : Math.max(
          2,
          Number.isFinite(interval) ? Math.round(interval) : DEFAULT_SETTINGS.refreshIntervalMinutes
        )

    merged.theme =
      merged.theme === 'light' || merged.theme === 'dark' || merged.theme === 'system'
        ? merged.theme
        : DEFAULT_SETTINGS.theme
    merged.closeMainBehavior = merged.closeMainBehavior === 'quit' ? 'quit' : 'tray'
    merged.refreshMode = merged.refreshMode === 'manual' ? 'manual' : 'auto'
    merged.floatingWidgetEnabled = Boolean(merged.floatingWidgetEnabled)
    merged.floatingAlwaysOnTop = Boolean(merged.floatingAlwaysOnTop)
    merged.floatingCollapsed = Boolean(merged.floatingCollapsed)
    merged.pauseWhenLocked = Boolean(merged.pauseWhenLocked)
    merged.hotkeysEnabled = Boolean(merged.hotkeysEnabled)
    merged.launchAtStartup = Boolean(merged.launchAtStartup)
    merged.agyPath = typeof merged.agyPath === 'string' ? merged.agyPath.trim() : ''
    merged.codexPath = typeof merged.codexPath === 'string' ? merged.codexPath.trim() : ''

    merged.toggleMainHotkey =
      typeof merged.toggleMainHotkey === 'string' && merged.toggleMainHotkey.trim()
        ? merged.toggleMainHotkey.trim()
        : DEFAULT_SETTINGS.toggleMainHotkey
    merged.toggleWidgetHotkey =
      typeof merged.toggleWidgetHotkey === 'string' && merged.toggleWidgetHotkey.trim()
        ? merged.toggleWidgetHotkey.trim()
        : DEFAULT_SETTINGS.toggleWidgetHotkey
    merged.refreshHotkey =
      typeof merged.refreshHotkey === 'string' && merged.refreshHotkey.trim()
        ? merged.refreshHotkey.trim()
        : DEFAULT_SETTINGS.refreshHotkey

    if (
      merged.floatingPosition &&
      (typeof merged.floatingPosition.x !== 'number' ||
        typeof merged.floatingPosition.y !== 'number')
    ) {
      merged.floatingPosition = null
    }

    if (merged.mainWindowBounds) {
      const b = merged.mainWindowBounds
      if (typeof b.width !== 'number' || typeof b.height !== 'number' || b.width < 600 || b.height < 400) {
        merged.mainWindowBounds = null
      }
    }

    if (merged.floatingPinnedGroupIds !== null) {
      if (Array.isArray(merged.floatingPinnedGroupIds)) {
        merged.floatingPinnedGroupIds = merged.floatingPinnedGroupIds.filter(
          (id): id is string => typeof id === 'string' && id.trim().length > 0
        )
      } else {
        merged.floatingPinnedGroupIds = null
      }
    }

    const enabledProviders: Record<string, boolean> = {
      ...DEFAULT_SETTINGS.enabledProviders
    }
    if (raw.enabledProviders && typeof raw.enabledProviders === 'object') {
      for (const [key, val] of Object.entries(raw.enabledProviders)) {
        if (typeof val === 'boolean') {
          enabledProviders[key] = val
        }
      }
    }

    return {
      theme: merged.theme,
      closeMainBehavior: merged.closeMainBehavior,
      enabledProviders,
      floatingWidgetEnabled: merged.floatingWidgetEnabled,
      floatingAlwaysOnTop: merged.floatingAlwaysOnTop,
      floatingCollapsed: merged.floatingCollapsed,
      floatingPinnedGroupIds: merged.floatingPinnedGroupIds,
      floatingPosition: merged.floatingPosition,
      mainWindowBounds: merged.mainWindowBounds,
      refreshMode: merged.refreshMode,
      refreshIntervalMinutes: merged.refreshIntervalMinutes,
      pauseWhenLocked: merged.pauseWhenLocked,
      hotkeysEnabled: merged.hotkeysEnabled,
      toggleMainHotkey: merged.toggleMainHotkey,
      toggleWidgetHotkey: merged.toggleWidgetHotkey,
      refreshHotkey: merged.refreshHotkey,
      agyPath: merged.agyPath,
      codexPath: merged.codexPath,
      launchAtStartup: merged.launchAtStartup
    }
  }

  private load(): AppSettings {
    try {
      if (fs.existsSync(this.filePath)) {
        const content = fs.readFileSync(this.filePath, 'utf-8')
        const parsed = JSON.parse(content) as Partial<AppSettings> & LegacySettingsShape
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
