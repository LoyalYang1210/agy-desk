import { contextBridge, ipcRenderer } from 'electron'
import type { AgyDeskApi, AppSettings, AppView, QuotaState, ResolvedTheme } from '../shared/types'

const api: AgyDeskApi = {
  getQuotaState: () => ipcRenderer.invoke('agy-desk:get-quota-state'),
  refreshQuota: () => ipcRenderer.invoke('agy-desk:refresh-quota'),
  getSettings: () => ipcRenderer.invoke('agy-desk:get-settings'),
  updateSettings: (patch: Partial<AppSettings>) =>
    ipcRenderer.invoke('agy-desk:update-settings', patch),
  setContentHeight: (height: number, view?: AppView) =>
    ipcRenderer.invoke('agy-desk:set-content-height', height, view),
  hideWindow: () => ipcRenderer.invoke('agy-desk:hide-window'),
  quitApp: () => ipcRenderer.invoke('agy-desk:quit-app'),
  detectAgyPath: () => ipcRenderer.invoke('agy-desk:detect-agy-path'),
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
  onNavigate: (callback: (view: AppView) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, view: AppView): void => callback(view)
    ipcRenderer.on('agy-desk:navigate', handler)
    return () => ipcRenderer.removeListener('agy-desk:navigate', handler)
  }
}

contextBridge.exposeInMainWorld('agyDesk', api)
