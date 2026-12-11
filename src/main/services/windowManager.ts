import fs from 'fs'
import path from 'path'
import { BrowserWindow, app, nativeTheme, screen, type Rectangle } from 'electron'
import type { AppSettings, AppView, QuotaState, ResolvedTheme } from '../../shared/types'

const COLLAPSED_WIDTH = 344
const EXPANDED_WIDTH = 376
const MIN_HEIGHT = 56
const MAX_HEIGHT = 680
const DARK_BG = '#0e1117'
const LIGHT_BG = '#f3f5f9'

export class WindowManager {
  private window: BrowserWindow | null = null
  private settings: AppSettings
  private currentView: AppView = 'quota'
  private isQuitting = false
  private lastToggleAt = 0
  private moveSaveTimer: NodeJS.Timeout | null = null
  private readonly onPositionSaved: (pos: { x: number; y: number }) => void

  constructor(
    initialSettings: AppSettings,
    onPositionSaved: (pos: { x: number; y: number }) => void
  ) {
    this.settings = initialSettings
    this.onPositionSaved = onPositionSaved
  }

  public setQuitting(quitting: boolean): void {
    this.isQuitting = quitting
  }

  public getWindow(): BrowserWindow | null {
    return this.window
  }

  private getTargetWidth(): number {
    if (this.currentView === 'settings') return EXPANDED_WIDTH
    return this.settings.floatingMode && this.settings.collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH
  }

  private getDefaultFloatingPosition(width: number): { x: number; y: number } {
    const primary = screen.getPrimaryDisplay().workArea
    return {
      x: Math.round(primary.x + primary.width - width - 20),
      y: Math.round(primary.y + 20)
    }
  }

  private clampToVisibleDisplay(x: number, y: number, width: number, height: number): { x: number; y: number } {
    const displays = screen.getAllDisplays()
    const targetDisplay =
      displays.find((d) => {
        const wa = d.workArea
        return x + width / 2 >= wa.x && x + width / 2 <= wa.x + wa.width && y >= wa.y - 40 && y <= wa.y + wa.height
      }) ?? screen.getPrimaryDisplay()

    const wa = targetDisplay.workArea
    const clampedX = Math.max(wa.x + 8, Math.min(x, wa.x + wa.width - width - 8))
    const clampedY = Math.max(wa.y + 8, Math.min(y, wa.y + wa.height - Math.min(height, wa.height - 16) - 8))
    return { x: Math.round(clampedX), y: Math.round(clampedY) }
  }

  private getTrayPopupPosition(width: number, height: number, trayBounds?: Rectangle): { x: number; y: number } {
    const display = trayBounds
      ? screen.getDisplayMatching(trayBounds)
      : screen.getPrimaryDisplay()
    const wa = display.workArea

    if (trayBounds && trayBounds.width > 0 && trayBounds.height > 0) {
      const centerX = Math.round(trayBounds.x + trayBounds.width / 2 - width / 2)
      const clampedX = Math.max(wa.x + 12, Math.min(centerX, wa.x + wa.width - width - 12))
      // Windows taskbar usually at bottom; macOS menu bar at top
      const isTopBar = trayBounds.y < wa.y + wa.height / 2
      const targetY = isTopBar ? wa.y + 10 : wa.y + wa.height - height - 12
      return { x: clampedX, y: Math.max(wa.y + 8, Math.round(targetY)) }
    }

    return {
      x: Math.round(wa.x + wa.width - width - 14),
      y: Math.round(wa.y + wa.height - height - 14)
    }
  }

  private resolveWindowIcon(): string | undefined {
    const candidates = app.isPackaged
      ? [
          path.join(process.resourcesPath, 'icon.ico'),
          path.join(app.getAppPath(), 'resources', 'icon.ico')
        ]
      : [path.join(app.getAppPath(), 'resources', 'icon.ico')]
    return candidates.find((p) => fs.existsSync(p))
  }

  public getResolvedTheme(): ResolvedTheme {
    return nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
  }

  public syncNativeTheme(theme: AppSettings['theme']): void {
    nativeTheme.themeSource = theme
    this.applyResolvedTheme()
  }

  public applyResolvedTheme(): void {
    const resolved = this.getResolvedTheme()
    if (this.window && !this.window.isDestroyed()) {
      this.window.setBackgroundColor(resolved === 'dark' ? DARK_BG : LIGHT_BG)
      this.window.webContents.send('agy-desk:theme', resolved)
    }
  }

  public createWindow(): BrowserWindow {
    nativeTheme.themeSource = this.settings.theme
    const resolvedTheme = this.getResolvedTheme()
    const width = this.getTargetWidth()
    const initialHeight = this.settings.floatingMode && this.settings.collapsed ? 84 : 380
    const initialPos = this.settings.floatingMode
      ? this.settings.windowPosition
        ? this.clampToVisibleDisplay(
            this.settings.windowPosition.x,
            this.settings.windowPosition.y,
            width,
            initialHeight
          )
        : this.getDefaultFloatingPosition(width)
      : this.getTrayPopupPosition(width, initialHeight)

    const win = new BrowserWindow({
      width,
      height: initialHeight,
      x: initialPos.x,
      y: initialPos.y,
      title: '',
      icon: this.resolveWindowIcon(),
      show: false,
      frame: false,
      transparent: false,
      thickFrame: false,
      autoHideMenuBar: true,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      hasShadow: true,
      roundedCorners: true,
      alwaysOnTop: this.settings.floatingMode ? this.settings.alwaysOnTop : true,
      backgroundColor: resolvedTheme === 'dark' ? DARK_BG : LIGHT_BG,
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })

    win.setMenuBarVisibility(false)
    if (this.settings.floatingMode && this.settings.alwaysOnTop) {
      win.setAlwaysOnTop(true, 'floating')
    }

    win.on('close', (event) => {
      if (!this.isQuitting) {
        event.preventDefault()
        win.hide()
      }
    })

    win.on('blur', () => {
      // Only auto-hide on blur when floating mode is OFF (tray popup mode)
      if (!this.settings.floatingMode && Date.now() - this.lastToggleAt > 250) {
        win.hide()
      }
    })

    win.on('moved', () => {
      if (!this.settings.floatingMode || !this.window) return
      if (this.moveSaveTimer) clearTimeout(this.moveSaveTimer)
      this.moveSaveTimer = setTimeout(() => {
        if (!this.window || this.window.isDestroyed()) return
        const [x, y] = this.window.getPosition()
        this.onPositionSaved({ x, y })
      }, 250)
    })

    win.once('ready-to-show', () => {
      if (this.settings.floatingMode) {
        win.show()
      }
    })

    if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
      void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
    } else {
      void win.loadFile(path.join(__dirname, '../renderer/index.html'))
    }

    this.window = win
    return win
  }

  private resizeWindow(width: number, height: number): void {
    if (!this.window || this.window.isDestroyed()) return
    const [curW, curH] = this.window.getSize()
    if (curW === width && curH === height) return
    this.window.setResizable(true)
    this.window.setSize(width, height, false)
    this.window.setResizable(false)
  }

  public applySettings(nextSettings: AppSettings): void {
    const prev = this.settings
    this.settings = nextSettings
    if (!this.window || this.window.isDestroyed()) return

    const targetWidth = this.getTargetWidth()
    const [curW, currentHeight] = this.window.getSize()
    if (curW !== targetWidth) {
      this.resizeWindow(targetWidth, currentHeight)
    }

    const modeChanged = nextSettings.floatingMode !== prev.floatingMode
    const pinChanged = nextSettings.alwaysOnTop !== prev.alwaysOnTop
    const themeChanged = nextSettings.theme !== prev.theme

    if (themeChanged) {
      this.syncNativeTheme(nextSettings.theme)
    }

    if (nextSettings.floatingMode) {
      if (modeChanged || pinChanged) {
        this.window.setAlwaysOnTop(nextSettings.alwaysOnTop, 'floating')
      }
      if (!prev.floatingMode) {
        const pos = nextSettings.windowPosition
          ? this.clampToVisibleDisplay(
              nextSettings.windowPosition.x,
              nextSettings.windowPosition.y,
              targetWidth,
              currentHeight
            )
          : this.getDefaultFloatingPosition(targetWidth)
        this.window.setPosition(pos.x, pos.y, false)
        this.window.show()
      }
    } else if (modeChanged) {
      // Switched to tray popup mode
      this.window.setAlwaysOnTop(true, 'pop-up-menu')
      const pos = this.getTrayPopupPosition(targetWidth, currentHeight)
      this.window.setPosition(pos.x, pos.y, false)
    }

    this.sendSettings(nextSettings)
  }

  public setContentHeight(rawHeight: number, view?: AppView): void {
    if (view) {
      this.currentView = view
    }
    if (!this.window || this.window.isDestroyed()) return
    const targetWidth = this.getTargetWidth()
    const targetHeight = Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, Math.ceil(rawHeight)))
    const [curW, curH] = this.window.getSize()

    if (curW === targetWidth && Math.abs(curH - targetHeight) <= 1) {
      return
    }

    this.resizeWindow(targetWidth, targetHeight)

    if (!this.settings.floatingMode && this.window.isVisible()) {
      const pos = this.getTrayPopupPosition(targetWidth, targetHeight)
      this.window.setPosition(pos.x, pos.y, false)
    } else if (this.settings.floatingMode) {
      const [x, y] = this.window.getPosition()
      const clamped = this.clampToVisibleDisplay(x, y, targetWidth, targetHeight)
      if (clamped.x !== x || clamped.y !== y) {
        this.window.setPosition(clamped.x, clamped.y, false)
      }
    }
  }

  public toggleVisibility(trayBounds?: Rectangle): void {
    if (!this.window || this.window.isDestroyed()) return
    this.lastToggleAt = Date.now()
    if (this.window.isVisible()) {
      this.window.hide()
      return
    }
    this.showWindow(trayBounds)
  }

  public showWindow(trayBounds?: Rectangle): void {
    if (!this.window || this.window.isDestroyed()) return
    this.lastToggleAt = Date.now()
    const [width, height] = this.window.getSize()

    if (this.settings.floatingMode) {
      const [x, y] = this.window.getPosition()
      const pos = this.clampToVisibleDisplay(x, y, width, height)
      this.window.setPosition(pos.x, pos.y, false)
    } else {
      const pos = this.getTrayPopupPosition(width, height, trayBounds)
      this.window.setPosition(pos.x, pos.y, false)
    }

    this.window.show()
    this.window.focus()
  }

  public hideWindow(): void {
    if (!this.window || this.window.isDestroyed()) return
    this.window.hide()
  }

  public navigate(view: AppView, trayBounds?: Rectangle): void {
    this.currentView = view
    if (!this.window || this.window.isDestroyed()) return
    const targetWidth = this.getTargetWidth()
    const [, curH] = this.window.getSize()
    this.resizeWindow(targetWidth, curH)
    this.showWindow(trayBounds)
    this.window.webContents.send('agy-desk:navigate', view)
  }

  public sendQuotaState(state: QuotaState): void {
    if (!this.window || this.window.isDestroyed()) return
    this.window.webContents.send('agy-desk:quota-state', state)
  }

  public sendSettings(settings: AppSettings): void {
    if (!this.window || this.window.isDestroyed()) return
    this.window.webContents.send('agy-desk:settings', settings)
  }
}
