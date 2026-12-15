import { app, nativeTheme, powerMonitor } from 'electron'
import { registerIpcHandlers } from './ipc'
import { AgyUsageService } from './services/agyUsageService'
import { HotkeyService } from './services/hotkeyService'
import { SettingsService } from './services/settingsService'
import { TrayService } from './services/trayService'
import { WindowManager } from './services/windowManager'

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
}

let windowManager: WindowManager | null = null
let trayService: TrayService | null = null
let usageService: AgyUsageService | null = null
let hotkeyService: HotkeyService | null = null

app.on('second-instance', () => {
  windowManager?.showMainWindow()
})

app.whenReady().then(() => {
  const settingsService = new SettingsService()
  const initialSettings = settingsService.get()

  usageService = new AgyUsageService(initialSettings)

  const quitApp = (): void => {
    usageService?.stop()
    hotkeyService?.dispose()
    trayService?.destroy()
    windowManager?.destroyAllWindows()
    app.quit()
  }

  windowManager = new WindowManager(initialSettings, {
    onMainBoundsSaved: (bounds) => settingsService.update({ mainWindowBounds: bounds }),
    onWidgetPositionSaved: (pos) => settingsService.update({ floatingPosition: pos }),
    onRequestQuit: quitApp
  })

  trayService = new TrayService(initialSettings, usageService.getState(), {
    onOpenMain: () => windowManager?.showMainWindow(),
    onRefreshNow: () => void usageService?.refresh(),
    onToggleFloatingWidget: (floatingWidgetEnabled) =>
      settingsService.update({ floatingWidgetEnabled }),
    onToggleFloatingAlwaysOnTop: (floatingAlwaysOnTop) =>
      settingsService.update({ floatingAlwaysOnTop }),
    onToggleFloatingCollapsed: (floatingCollapsed) =>
      settingsService.update({ floatingCollapsed }),
    onOpenSettings: () => windowManager?.showMainWindow('settings'),
    onQuit: quitApp
  })

  hotkeyService = new HotkeyService({
    onToggleMain: () => windowManager?.toggleMainWindow(),
    onToggleWidget: () => {
      const current = settingsService.get().floatingWidgetEnabled
      settingsService.update({ floatingWidgetEnabled: !current })
    },
    onRefreshQuota: () => void usageService?.refresh()
  })

  registerIpcHandlers({
    settingsService,
    usageService,
    windowManager,
    onQuit: quitApp
  })

  settingsService.subscribe((nextSettings) => {
    usageService?.applySettings(nextSettings)
    windowManager?.applySettings(nextSettings)
    trayService?.updateSettings(nextSettings)
    hotkeyService?.applySettings(nextSettings)
  })

  usageService.subscribe((nextState) => {
    windowManager?.sendQuotaState(nextState)
    trayService?.updateQuotaState(nextState)
  })

  powerMonitor.on('lock-screen', () => usageService?.setSystemLocked(true))
  powerMonitor.on('unlock-screen', () => usageService?.setSystemLocked(false))
  powerMonitor.on('suspend', () => usageService?.setSystemLocked(true))
  powerMonitor.on('resume', () => usageService?.setSystemLocked(false))
  nativeTheme.on('updated', () => windowManager?.applyResolvedTheme())

  windowManager.initWindows()
  trayService.init()
  hotkeyService.applySettings(initialSettings)
  usageService.start()
})

app.on('window-all-closed', () => {
  // Keep running in system tray unless user explicitly quits
})

app.on('before-quit', () => {
  windowManager?.setQuitting(true)
  usageService?.stop()
  hotkeyService?.dispose()
})
