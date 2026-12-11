import fs from 'fs'
import path from 'path'
import { Menu, Tray, app, nativeImage, type Rectangle } from 'electron'
import type { AppSettings, QuotaState } from '../../shared/types'
import { buildTrayTooltip } from '../../shared/usageParser'

interface TrayHandlers {
  onToggleWindow: (bounds?: Rectangle) => void
  onRefreshNow: () => void
  onToggleFloatingMode: (enabled: boolean) => void
  onToggleAlwaysOnTop: (enabled: boolean) => void
  onToggleCollapsed: (collapsed: boolean) => void
  onOpenSettings: (bounds?: Rectangle) => void
  onQuit: () => void
}

export class TrayService {
  private tray: Tray | null = null
  private settings: AppSettings
  private quotaState: QuotaState
  private readonly handlers: TrayHandlers

  constructor(
    initialSettings: AppSettings,
    initialQuotaState: QuotaState,
    handlers: TrayHandlers
  ) {
    this.settings = initialSettings
    this.quotaState = initialQuotaState
    this.handlers = handlers
  }

  private resolveIconPath(): string {
    const candidates = app.isPackaged
      ? [
          path.join(process.resourcesPath, 'tray-icon.png'),
          path.join(app.getAppPath(), 'resources', 'tray-icon.png')
        ]
      : [path.join(app.getAppPath(), 'resources', 'tray-icon.png')]

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) return candidate
    }
    return candidates[0]
  }

  public init(): void {
    const icon = nativeImage.createFromPath(this.resolveIconPath())
    this.tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon)
    this.tray.setToolTip(buildTrayTooltip(this.quotaState.snapshot, this.quotaState.error))

    this.tray.on('click', () => {
      this.handlers.onToggleWindow(this.tray?.getBounds())
    })

    this.rebuildMenu()
  }

  public updateSettings(settings: AppSettings): void {
    this.settings = settings
    this.rebuildMenu()
  }

  public updateQuotaState(state: QuotaState): void {
    this.quotaState = state
    if (this.tray) {
      this.tray.setToolTip(buildTrayTooltip(state.snapshot, state.error))
    }
  }

  private rebuildMenu(): void {
    if (!this.tray) return
    const bounds = this.tray.getBounds()
    const menu = Menu.buildFromTemplate([
      {
        label: '显示 / 隐藏看板',
        click: () => this.handlers.onToggleWindow(bounds)
      },
      {
        label: '立即刷新额度',
        click: () => this.handlers.onRefreshNow()
      },
      { type: 'separator' },
      {
        label: '开启悬浮窗模式',
        type: 'checkbox',
        checked: this.settings.floatingMode,
        click: (item) => this.handlers.onToggleFloatingMode(item.checked)
      },
      {
        label: '窗口置顶',
        type: 'checkbox',
        enabled: this.settings.floatingMode,
        checked: this.settings.alwaysOnTop,
        click: (item) => this.handlers.onToggleAlwaysOnTop(item.checked)
      },
      {
        label: '折叠为极简悬浮条',
        type: 'checkbox',
        enabled: this.settings.floatingMode,
        checked: this.settings.collapsed,
        click: (item) => this.handlers.onToggleCollapsed(item.checked)
      },
      { type: 'separator' },
      {
        label: '设置...',
        click: () => this.handlers.onOpenSettings(bounds)
      },
      {
        label: '退出 agy-desk',
        click: () => this.handlers.onQuit()
      }
    ])

    this.tray.setContextMenu(menu)
  }

  public destroy(): void {
    if (this.tray) {
      this.tray.destroy()
      this.tray = null
    }
  }
}
