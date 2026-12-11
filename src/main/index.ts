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
  windowManager?.showWindow()
})

app.whenReady().then(() => {
  const settingsService = new SettingsService()
  const initialSettings = settingsService.get()

  usageService = new AgyUsageService(initialSettings)

  windowManager = new WindowManager(initialSettings, (pos) => {
    settingsService.update({ windowPosition: pos })
  })

  const quitApp = (): void => {
    windowManager?.setQuitting(true)
    usageService?.stop()
    hotkeyService?.dispose()
    trayService?.destroy()
    app.quit()
  }

  trayService = new TrayService(initialSettings, usageService.getState(), {
    onToggleWindow: (bounds) => windowManager?.toggleVisibility(bounds),
    onRefreshNow: () => void usageService?.refresh(),
    onToggleFloatingMode: (floatingMode) => settingsService.update({ floatingMode }),
    onToggleAlwaysOnTop: (alwaysOnTop) => settingsService.update({ alwaysOnTop }),
    onToggleCollapsed: (collapsed) => settingsService.update({ collapsed }),
    onOpenSettings: (bounds) => windowManager?.navigate('settings', bounds),
    onQuit: quitApp
  })

  hotkeyService = new HotkeyService({
    onToggleWindow: () => windowManager?.toggleVisibility(),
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

  windowManager.createWindow()
  trayService.init()
  hotkeyService.applySettings(initialSettings)
  usageService.start()
})

app.on('window-all-closed', () => {
  // Keep running in system tray across platforms
})

app.on('before-quit', () => {
  windowManager?.setQuitting(true)
  usageService?.stop()
  hotkeyService?.dispose()
})
