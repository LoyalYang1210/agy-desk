import fs from 'fs'
import path from 'path'
import { Menu, Tray, app, nativeImage } from 'electron'
import type { AppSettings, QuotaState } from '../../shared/types'
import { buildTrayTooltip } from '../../shared/usageParser'

interface TrayHandlers {
  onOpenMain: () => void
  onRefreshNow: () => void
  onToggleFloatingWidget: (enabled: boolean) => void
  onToggleFloatingAlwaysOnTop: (enabled: boolean) => void
  onToggleFloatingCollapsed: (collapsed: boolean) => void
  onOpenSettings: () => void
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

  private hasAnyEnabledProvider(): boolean {
    const map = this.settings.enabledProviders || {}
    return Boolean(map.antigravity || map.codex)
  }

  private getTooltipText(): string {
    if (!this.hasAnyEnabledProvider()) {
      return 'agy-desk · 所有额度查询渠道已停用'
    }
    return buildTrayTooltip(this.quotaState.snapshot, this.quotaState.error)
  }

  public init(): void {
    const icon = nativeImage.createFromPath(this.resolveIconPath())
    this.tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon)
    this.tray.setToolTip(this.getTooltipText())

    this.tray.on('click', () => {
      this.handlers.onOpenMain()
    })

    this.rebuildMenu()
  }

  public updateSettings(settings: AppSettings): void {
    this.settings = settings
    if (this.tray) {
      this.tray.setToolTip(this.getTooltipText())
    }
    this.rebuildMenu()
  }

  public updateQuotaState(state: QuotaState): void {
    this.quotaState = state
    if (this.tray) {
      this.tray.setToolTip(this.getTooltipText())
    }
  }

  private rebuildMenu(): void {
    if (!this.tray) return
    const anyProviderEnabled = this.hasAnyEnabledProvider()
    const menu = Menu.buildFromTemplate([
      {
        label: '打开 agy-desk 主程序',
        click: () => this.handlers.onOpenMain()
      },
      {
        label: '立即刷新额度',
        enabled: anyProviderEnabled,
        click: () => this.handlers.onRefreshNow()
      },
      { type: 'separator' },
      {
        label: '显示桌面悬浮窗',
        type: 'checkbox',
        checked: this.settings.floatingWidgetEnabled,
        click: (item) => this.handlers.onToggleFloatingWidget(item.checked)
      },
      {
        label: '悬浮窗置顶',
        type: 'checkbox',
        enabled: this.settings.floatingWidgetEnabled,
        checked: this.settings.floatingAlwaysOnTop,
        click: (item) => this.handlers.onToggleFloatingAlwaysOnTop(item.checked)
      },
      {
        label: '悬浮窗折叠为极简条',
        type: 'checkbox',
        enabled: this.settings.floatingWidgetEnabled,
        checked: this.settings.floatingCollapsed,
        click: (item) => this.handlers.onToggleFloatingCollapsed(item.checked)
      },
      { type: 'separator' },
      {
        label: '系统设置...',
        click: () => this.handlers.onOpenSettings()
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
