import { globalShortcut } from 'electron'
import type { AppSettings } from '../../shared/types'

interface HotkeyHandlers {
  onToggleMain: () => void
  onToggleWidget: () => void
  onRefreshQuota: () => void
}

export class HotkeyService {
  private readonly handlers: HotkeyHandlers

  constructor(handlers: HotkeyHandlers) {
    this.handlers = handlers
  }

  public applySettings(settings: AppSettings): void {
    globalShortcut.unregisterAll()
    if (!settings.hotkeysEnabled) return

    this.tryRegister(settings.toggleMainHotkey, () => this.handlers.onToggleMain())
    this.tryRegister(settings.toggleWidgetHotkey, () => this.handlers.onToggleWidget())
    this.tryRegister(settings.refreshHotkey, () => this.handlers.onRefreshQuota())
  }

  private tryRegister(accelerator: string, callback: () => void): void {
    if (!accelerator) return
    try {
      globalShortcut.register(accelerator, callback)
    } catch {
      // Ignore shortcut conflicts with other desktop apps
    }
  }

  public dispose(): void {
    globalShortcut.unregisterAll()
  }
}
