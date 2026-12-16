import { app, ipcMain } from 'electron'
import type { AppSettings, MainSection, ToggleProviderResult } from '../shared/types'
import { detectAgyExecutable, type AgyUsageService } from './services/agyUsageService'
import { detectCodexExecutable } from './services/codexUsageProbe'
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
  ipcMain.handle(
    'agy-desk:set-provider-enabled',
    (_event, providerId: string, enabled: boolean): ToggleProviderResult => {
      const current = settingsService.get()
      if (enabled && providerId === 'antigravity') {
        const detected = detectAgyExecutable(current.agyPath)
        if (!detected.found) {
          return {
            ok: false,
            enabled: false,
            error:
              detected.error ||
              '未检测到有效的 Antigravity CLI (agy)，请先安装或在系统设置中指定路径',
            resolvedPath: detected.path,
            settings: current
          }
        }
        const updated = settingsService.update({
          enabledProviders: {
            ...current.enabledProviders,
            [providerId]: true
          }
        })
        return {
          ok: true,
          enabled: true,
          error: null,
          resolvedPath: detected.path,
          settings: updated
        }
      }

      if (enabled && providerId === 'codex') {
        const detected = detectCodexExecutable(current.codexPath)
        if (!detected.found) {
          return {
            ok: false,
            enabled: false,
            error:
              detected.error || '未检测到有效的 Codex CLI (codex)，请先安装或在系统设置中指定路径',
            resolvedPath: detected.path,
            settings: current
          }
        }
        const updated = settingsService.update({
          enabledProviders: {
            ...current.enabledProviders,
            [providerId]: true
          }
        })
        return {
          ok: true,
          enabled: true,
          error: null,
          resolvedPath: detected.path,
          settings: updated
        }
      }

      const updated = settingsService.update({
        enabledProviders: {
          ...current.enabledProviders,
          [providerId]: Boolean(enabled)
        }
      })
      return {
        ok: true,
        enabled: Boolean(enabled),
        error: null,
        resolvedPath: null,
        settings: updated
      }
    }
  )
  ipcMain.handle('agy-desk:set-widget-content-height', (_event, height: number) => {
    windowManager.setWidgetContentHeight(height)
  })
  ipcMain.handle('agy-desk:show-main-window', (_event, section?: MainSection) => {
    windowManager.showMainWindow(section)
  })
  ipcMain.handle('agy-desk:minimize-main-window', () => {
    windowManager.minimizeMainWindow()
  })
  ipcMain.handle('agy-desk:toggle-maximize-main-window', () =>
    windowManager.toggleMaximizeMainWindow()
  )
  ipcMain.handle('agy-desk:close-main-window', () => {
    windowManager.closeMainWindow()
  })
  ipcMain.handle('agy-desk:is-main-window-maximized', () =>
    windowManager.isMainWindowMaximized()
  )
  ipcMain.handle('agy-desk:quit-app', () => {
    onQuit()
  })
  ipcMain.handle('agy-desk:detect-agy-path', (_event, customPath?: string) => {
    const targetPath = customPath !== undefined ? customPath : settingsService.get().agyPath
    return detectAgyExecutable(targetPath)
  })
  ipcMain.handle('agy-desk:detect-codex-path', (_event, customPath?: string) => {
    const targetPath = customPath !== undefined ? customPath : settingsService.get().codexPath
    return detectCodexExecutable(targetPath)
  })
  ipcMain.handle('agy-desk:get-app-info', () => ({
    version: app.getVersion(),
    platform: process.platform
  }))
  ipcMain.handle('agy-desk:get-resolved-theme', () => windowManager.getResolvedTheme())
}
