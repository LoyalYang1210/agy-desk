import { contextBridge, ipcRenderer } from 'electron'
import type {
  AgyDeskApi,
  AppSettings,
  MainSection,
  QuotaState,
  ResolvedTheme
} from '../shared/types'

const api: AgyDeskApi = {
  getQuotaState: () => ipcRenderer.invoke('agy-desk:get-quota-state'),
  refreshQuota: () => ipcRenderer.invoke('agy-desk:refresh-quota'),
  getSettings: () => ipcRenderer.invoke('agy-desk:get-settings'),
  updateSettings: (patch: Partial<AppSettings>) =>
    ipcRenderer.invoke('agy-desk:update-settings', patch),
  setProviderEnabled: (providerId: string, enabled: boolean) =>
    ipcRenderer.invoke('agy-desk:set-provider-enabled', providerId, enabled),
  setWidgetContentHeight: (height: number) =>
    ipcRenderer.invoke('agy-desk:set-widget-content-height', height),
  showMainWindow: (section?: MainSection) =>
    ipcRenderer.invoke('agy-desk:show-main-window', section),
  minimizeMainWindow: () => ipcRenderer.invoke('agy-desk:minimize-main-window'),
  toggleMaximizeMainWindow: () => ipcRenderer.invoke('agy-desk:toggle-maximize-main-window'),
  closeMainWindow: () => ipcRenderer.invoke('agy-desk:close-main-window'),
  isMainWindowMaximized: () => ipcRenderer.invoke('agy-desk:is-main-window-maximized'),
  quitApp: () => ipcRenderer.invoke('agy-desk:quit-app'),
  detectAgyPath: (customPath?: string) =>
    ipcRenderer.invoke('agy-desk:detect-agy-path', customPath),
  detectCodexPath: (customPath?: string) =>
    ipcRenderer.invoke('agy-desk:detect-codex-path', customPath),
  getAppInfo: () => ipcRenderer.invoke('agy-desk:get-app-info'),
  getResolvedTheme: () => ipcRenderer.invoke('agy-desk:get-resolved-theme'),

  onQuotaStateChanged: (callback: (state: QuotaState) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: QuotaState): void => callback(state)
    ipcRenderer.on('agy-desk:quota-state', handler)
    return () => ipcRenderer.removeListener('agy-desk:quota-state', handler)
  },
  onSettingsChanged: (callback: (settings: AppSettings) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, settings: AppSettings): void =>
      callback(settings)
    ipcRenderer.on('agy-desk:settings', handler)
    return () => ipcRenderer.removeListener('agy-desk:settings', handler)
  },
  onThemeChanged: (callback: (theme: ResolvedTheme) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, theme: ResolvedTheme): void =>
      callback(theme)
    ipcRenderer.on('agy-desk:theme', handler)
    return () => ipcRenderer.removeListener('agy-desk:theme', handler)
  },
  onNavigateMain: (callback: (section: MainSection) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, section: MainSection): void =>
      callback(section)
    ipcRenderer.on('agy-desk:navigate-main', handler)
    return () => ipcRenderer.removeListener('agy-desk:navigate-main', handler)
  },
  onMainWindowMaximizedChanged: (callback: (maximized: boolean) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, maximized: boolean): void =>
      callback(maximized)
    ipcRenderer.on('agy-desk:main-maximized', handler)
    return () => ipcRenderer.removeListener('agy-desk:main-maximized', handler)
  }
}

contextBridge.exposeInMainWorld('agyDesk', api)
