import fs from 'fs'
import path from 'path'
import { BrowserWindow, app, nativeTheme, screen } from 'electron'
import type {
  AppSettings,
  MainSection,
  QuotaState,
  ResolvedTheme,
  WindowBounds,
  WindowPosition
} from '../../shared/types'

const MAIN_DEFAULT_WIDTH = 960
const MAIN_DEFAULT_HEIGHT = 640
const MAIN_MIN_WIDTH = 780
const MAIN_MIN_HEIGHT = 520

const WIDGET_COLLAPSED_WIDTH = 340
const WIDGET_EXPANDED_WIDTH = 372
const WIDGET_MIN_HEIGHT = 56
const WIDGET_MAX_HEIGHT = 680

const DARK_BG = '#0e1117'
const LIGHT_BG = '#f3f5f9'

interface WindowManagerCallbacks {
  onMainBoundsSaved: (bounds: WindowBounds) => void
  onWidgetPositionSaved: (pos: WindowPosition) => void
  onRequestQuit: () => void
}

export class WindowManager {
  private mainWindow: BrowserWindow | null = null
  private widgetWindow: BrowserWindow | null = null
  private settings: AppSettings
  private isQuitting = false
  private mainBoundsTimer: NodeJS.Timeout | null = null
  private widgetMoveTimer: NodeJS.Timeout | null = null
  private readonly callbacks: WindowManagerCallbacks

  constructor(initialSettings: AppSettings, callbacks: WindowManagerCallbacks) {
    this.settings = initialSettings
    this.callbacks = callbacks
  }

  public setQuitting(quitting: boolean): void {
    this.isQuitting = quitting
  }

  public getResolvedTheme(): ResolvedTheme {
    return nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
  }

  private getThemeBackground(): string {
    return this.getResolvedTheme() === 'dark' ? DARK_BG : LIGHT_BG
  }

  public syncNativeTheme(theme: AppSettings['theme']): void {
    nativeTheme.themeSource = theme
    this.applyResolvedTheme()
  }

  public applyResolvedTheme(): void {
    const resolved = this.getResolvedTheme()
    const bg = this.getThemeBackground()
    for (const win of this.getActiveWindows()) {
      win.setBackgroundColor(bg)
      win.webContents.send('agy-desk:theme', resolved)
    }
  }

  private getActiveWindows(): BrowserWindow[] {
    const list: BrowserWindow[] = []
    if (this.mainWindow && !this.mainWindow.isDestroyed()) list.push(this.mainWindow)
    if (this.widgetWindow && !this.widgetWindow.isDestroyed()) list.push(this.widgetWindow)
    return list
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

  private loadRendererWindow(win: BrowserWindow, mode: 'main' | 'widget'): void {
    if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
      const base = process.env['ELECTRON_RENDERER_URL']
      const sep = base.includes('?') ? '&' : '?'
      void win.loadURL(`${base}${sep}window=${mode}`)
    } else {
      void win.loadFile(path.join(__dirname, '../renderer/index.html'), {
        query: { window: mode }
      })
    }
  }

  private clampToVisibleDisplay(
    x: number,
    y: number,
    width: number,
    height: number
  ): { x: number; y: number } {
    const displays = screen.getAllDisplays()
    const targetDisplay =
      displays.find((d) => {
        const wa = d.workArea
        return (
          x + width / 2 >= wa.x &&
          x + width / 2 <= wa.x + wa.width &&
          y >= wa.y - 40 &&
          y <= wa.y + wa.height
        )
      }) ?? screen.getPrimaryDisplay()

    const wa = targetDisplay.workArea
    const clampedX = Math.max(wa.x + 8, Math.min(x, wa.x + wa.width - width - 8))
    const clampedY = Math.max(
      wa.y + 8,
      Math.min(y, wa.y + wa.height - Math.min(height, wa.height - 16) - 8)
    )
    return { x: Math.round(clampedX), y: Math.round(clampedY) }
  }

  private getDefaultWidgetPosition(width: number): { x: number; y: number } {
    const primary = screen.getPrimaryDisplay().workArea
    return {
      x: Math.round(primary.x + primary.width - width - 20),
      y: Math.round(primary.y + 20)
    }
  }

  public initWindows(): void {
    nativeTheme.themeSource = this.settings.theme
    this.createMainWindow(true)
    if (this.settings.floatingWidgetEnabled) {
      this.ensureWidgetWindow(true)
    }
  }

  public createMainWindow(showOnReady = true): BrowserWindow {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      return this.mainWindow
    }

    const saved = this.settings.mainWindowBounds
    const width = Math.max(MAIN_MIN_WIDTH, saved?.width ?? MAIN_DEFAULT_WIDTH)
    const height = Math.max(MAIN_MIN_HEIGHT, saved?.height ?? MAIN_DEFAULT_HEIGHT)

    let x: number | undefined
    let y: number | undefined
    if (saved && typeof saved.x === 'number' && typeof saved.y === 'number') {
      const clamped = this.clampToVisibleDisplay(saved.x, saved.y, width, height)
      x = clamped.x
      y = clamped.y
    }

    const win = new BrowserWindow({
      width,
      height,
      minWidth: MAIN_MIN_WIDTH,
      minHeight: MAIN_MIN_HEIGHT,
      x,
      y,
      center: x === undefined || y === undefined,
      title: 'agy-desk',
      icon: this.resolveWindowIcon(),
      show: false,
      frame: false,
      transparent: false,
      autoHideMenuBar: true,
      resizable: true,
      maximizable: true,
      minimizable: true,
      skipTaskbar: false,
      hasShadow: true,
      roundedCorners: true,
      backgroundColor: this.getThemeBackground(),
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })

    win.setMenuBarVisibility(false)

    const saveBoundsDebounced = (): void => {
      if (!this.mainWindow || this.mainWindow.isDestroyed() || this.mainWindow.isMaximized()) {
        return
      }
      if (this.mainBoundsTimer) clearTimeout(this.mainBoundsTimer)
      this.mainBoundsTimer = setTimeout(() => {
        if (!this.mainWindow || this.mainWindow.isDestroyed() || this.mainWindow.isMaximized()) {
          return
        }
        const b = this.mainWindow.getBounds()
        this.callbacks.onMainBoundsSaved({ x: b.x, y: b.y, width: b.width, height: b.height })
      }, 300)
    }

    win.on('moved', saveBoundsDebounced)
    win.on('resized', saveBoundsDebounced)

    win.on('maximize', () => {
      win.webContents.send('agy-desk:main-maximized', true)
    })
    win.on('unmaximize', () => {
      win.webContents.send('agy-desk:main-maximized', false)
    })

    win.on('close', (event) => {
      if (this.isQuitting) return
      if (this.settings.closeMainBehavior === 'tray') {
        event.preventDefault()
        win.hide()
      } else {
        event.preventDefault()
        this.callbacks.onRequestQuit()
      }
    })

    win.once('ready-to-show', () => {
      if (showOnReady) {
        win.show()
      }
    })

    this.loadRendererWindow(win, 'main')
    this.mainWindow = win
    return win
  }

  private getWidgetTargetWidth(): number {
    return this.settings.floatingCollapsed ? WIDGET_COLLAPSED_WIDTH : WIDGET_EXPANDED_WIDTH
  }

  private resizeWidget(width: number, height: number): void {
    if (!this.widgetWindow || this.widgetWindow.isDestroyed()) return
    const [curW, curH] = this.widgetWindow.getSize()
    if (curW === width && curH === height) return
    this.widgetWindow.setResizable(true)
    this.widgetWindow.setSize(width, height, false)
    this.widgetWindow.setResizable(false)
  }

  public ensureWidgetWindow(showOnReady = true): BrowserWindow {
    if (this.widgetWindow && !this.widgetWindow.isDestroyed()) {
      if (showOnReady && !this.widgetWindow.isVisible()) {
        this.widgetWindow.show()
      }
      return this.widgetWindow
    }

    const width = this.getWidgetTargetWidth()
    const initialHeight = this.settings.floatingCollapsed ? 86 : 360
    const pos = this.settings.floatingPosition
      ? this.clampToVisibleDisplay(
          this.settings.floatingPosition.x,
          this.settings.floatingPosition.y,
          width,
          initialHeight
        )
      : this.getDefaultWidgetPosition(width)

    const win = new BrowserWindow({
      width,
      height: initialHeight,
      x: pos.x,
      y: pos.y,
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
      alwaysOnTop: this.settings.floatingAlwaysOnTop,
      backgroundColor: this.getThemeBackground(),
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })

    win.setMenuBarVisibility(false)
    if (this.settings.floatingAlwaysOnTop) {
      win.setAlwaysOnTop(true, 'floating')
    }

    win.on('moved', () => {
      if (!this.widgetWindow || this.widgetWindow.isDestroyed()) return
      if (this.widgetMoveTimer) clearTimeout(this.widgetMoveTimer)
      this.widgetMoveTimer = setTimeout(() => {
        if (!this.widgetWindow || this.widgetWindow.isDestroyed()) return
        const [x, y] = this.widgetWindow.getPosition()
        this.callbacks.onWidgetPositionSaved({ x, y })
      }, 250)
    })

    win.on('close', (event) => {
      if (!this.isQuitting && this.settings.floatingWidgetEnabled) {
        event.preventDefault()
        win.hide()
      }
    })

    win.once('ready-to-show', () => {
      if (showOnReady && this.settings.floatingWidgetEnabled) {
        win.show()
      }
    })

    this.loadRendererWindow(win, 'widget')
    this.widgetWindow = win
    return win
  }

  public destroyWidgetWindow(): void {
    if (this.widgetWindow && !this.widgetWindow.isDestroyed()) {
      const target = this.widgetWindow
      this.widgetWindow = null
      target.destroy()
    }
  }

  public destroyAllWindows(): void {
    this.isQuitting = true
    this.destroyWidgetWindow()
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      const target = this.mainWindow
      this.mainWindow = null
      target.destroy()
    }
  }

  public applySettings(nextSettings: AppSettings): void {
    const prev = this.settings
    this.settings = nextSettings

    if (nextSettings.theme !== prev.theme) {
      this.syncNativeTheme(nextSettings.theme)
    }

    // Handle floating widget enable / disable lifecycle
    if (nextSettings.floatingWidgetEnabled !== prev.floatingWidgetEnabled) {
      if (nextSettings.floatingWidgetEnabled) {
        this.ensureWidgetWindow(true)
      } else {
        this.destroyWidgetWindow()
      }
    } else if (nextSettings.floatingWidgetEnabled && this.widgetWindow && !this.widgetWindow.isDestroyed()) {
      if (nextSettings.floatingAlwaysOnTop !== prev.floatingAlwaysOnTop) {
        this.widgetWindow.setAlwaysOnTop(nextSettings.floatingAlwaysOnTop, 'floating')
      }
      if (nextSettings.floatingCollapsed !== prev.floatingCollapsed) {
        const targetWidth = this.getWidgetTargetWidth()
        const [, curH] = this.widgetWindow.getSize()
        this.resizeWidget(targetWidth, curH)
      }
    }

    this.sendSettings(nextSettings)
  }

  public setWidgetContentHeight(rawHeight: number): void {
    if (!this.widgetWindow || this.widgetWindow.isDestroyed()) return
    const targetWidth = this.getWidgetTargetWidth()
    const targetHeight = Math.max(WIDGET_MIN_HEIGHT, Math.min(WIDGET_MAX_HEIGHT, Math.ceil(rawHeight)))
    const [curW, curH] = this.widgetWindow.getSize()

    if (curW === targetWidth && Math.abs(curH - targetHeight) <= 1) {
      return
    }

    this.resizeWidget(targetWidth, targetHeight)

    const [x, y] = this.widgetWindow.getPosition()
    const clamped = this.clampToVisibleDisplay(x, y, targetWidth, targetHeight)
    if (clamped.x !== x || clamped.y !== y) {
      this.widgetWindow.setPosition(clamped.x, clamped.y, false)
    }
  }

  public showMainWindow(section?: MainSection): void {
    const win = this.createMainWindow(true)
    if (win.isMinimized()) {
      win.restore()
    }
    win.show()
    win.focus()
    if (section) {
      if (win.webContents.isLoading()) {
        win.webContents.once('did-finish-load', () => {
          win.webContents.send('agy-desk:navigate-main', section)
        })
      } else {
        win.webContents.send('agy-desk:navigate-main', section)
      }
    }
  }

  public toggleMainWindow(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      this.showMainWindow()
      return
    }
    if (this.mainWindow.isVisible() && !this.mainWindow.isMinimized()) {
      this.mainWindow.hide()
    } else {
      this.showMainWindow()
    }
  }

  public minimizeMainWindow(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return
    this.mainWindow.minimize()
  }

  public toggleMaximizeMainWindow(): boolean {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return false
    if (this.mainWindow.isMaximized()) {
      this.mainWindow.unmaximize()
      return false
    }
    this.mainWindow.maximize()
    return true
  }

  public isMainWindowMaximized(): boolean {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return false
    return this.mainWindow.isMaximized()
  }

  public closeMainWindow(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return
    this.mainWindow.close()
  }

  public sendQuotaState(state: QuotaState): void {
    for (const win of this.getActiveWindows()) {
      win.webContents.send('agy-desk:quota-state', state)
    }
  }

  public sendSettings(settings: AppSettings): void {
    for (const win of this.getActiveWindows()) {
      win.webContents.send('agy-desk:settings', settings)
    }
  }
}
