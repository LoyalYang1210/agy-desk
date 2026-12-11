import { app, ipcMain } from 'electron'
import type { AppSettings } from '../shared/types'
import { detectAgyExecutable, type AgyUsageService } from './services/agyUsageService'
import type { SettingsService } from './services/settingsService'
import type { WindowManager } from './services/windowManager'

interface IpcDeps {
  settingsService: SettingsService
  usageService: AgyUsageService
  windowManager: WindowManager
  onQuit: () => void
}

export function registerIpcHandlers({
  settingsService,
  usageService,
  windowManager,
  onQuit
}: IpcDeps): void {
  ipcMain.handle('agy-desk:get-quota-state', () => usageService.getState())
  ipcMain.handle('agy-desk:refresh-quota', () => usageService.refresh())
  ipcMain.handle('agy-desk:get-settings', () => settingsService.get())
  ipcMain.handle('agy-desk:update-settings', (_event, patch: Partial<AppSettings>) =>
    settingsService.update(patch)
  )
  ipcMain.handle('agy-desk:set-content-height', (_event, height: number, view?: 'quota' | 'settings') => {
    windowManager.setContentHeight(height, view)
  })
  ipcMain.handle('agy-desk:hide-window', () => {
    windowManager.hideWindow()
  })
  ipcMain.handle('agy-desk:quit-app', () => {
    onQuit()
  })
  ipcMain.handle('agy-desk:detect-agy-path', () => {
    const customPath = settingsService.get().agyPath
    return detectAgyExecutable(customPath)
  })
  ipcMain.handle('agy-desk:get-app-info', () => ({
    version: app.getVersion(),
    platform: process.platform
  }))
  ipcMain.handle('agy-desk:get-resolved-theme', () => windowManager.getResolvedTheme())
}
