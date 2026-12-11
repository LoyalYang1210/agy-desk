import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DEFAULT_SETTINGS, type AppSettings, type AppView, type QuotaState } from '@shared/types'
import { QuotaModule } from './modules/quota/QuotaModule'
import { SettingsModule } from './modules/settings/SettingsModule'

const INITIAL_QUOTA_STATE: QuotaState = {
  snapshot: null,
  loading: true,
  error: null,
  cooldownUntil: null,
  isSystemLocked: false,
  nextAutoRefreshAt: null,
  agyExecutablePath: null
}

export default function App(): React.ReactElement {
  const [view, setView] = useState<AppView>('quota')
  const [quotaState, setQuotaState] = useState<QuotaState>(INITIAL_QUOTA_STATE)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [appInfo, setAppInfo] = useState({ version: '0.1.0', platform: 'win32' })
  const [nowMs, setNowMs] = useState(() => Date.now())
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([
      window.agyDesk.getQuotaState(),
      window.agyDesk.getSettings(),
      window.agyDesk.getAppInfo()
    ]).then(([initialQuota, initialSettings, info]) => {
      if (!active) return
      setQuotaState(initialQuota)
      setSettings(initialSettings)
      setAppInfo(info)
    })

    const unsubQuota = window.agyDesk.onQuotaStateChanged((next) => setQuotaState(next))
    const unsubSettings = window.agyDesk.onSettingsChanged((next) => setSettings(next))
    const unsubNav = window.agyDesk.onNavigate((targetView) => setView(targetView))

    return () => {
      active = false
      unsubQuota()
      unsubSettings()
      unsubNav()
    }
  }, [])

  // Local 1-second ticker for live reset countdown & cooldown indicator (zero CLI calls)
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  // Sync frameless window height snugly to rendered content
  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return

    const syncHeight = (): void => {
      const rect = el.getBoundingClientRect()
      if (rect.height > 0) {
        void window.agyDesk.setContentHeight(Math.ceil(rect.height), view)
      }
    }

    syncHeight()
    const observer = new ResizeObserver(() => syncHeight())
    observer.observe(el)
    return () => observer.disconnect()
  }, [view, settings.collapsed, settings.floatingMode, quotaState.snapshot, quotaState.error])

  const handleRefresh = (): void => {
    void window.agyDesk.refreshQuota()
  }

  const handleUpdateSettings = (patch: Partial<AppSettings>): void => {
    setSettings((prev) => ({ ...prev, ...patch }))
    void window.agyDesk.updateSettings(patch)
  }

  return (
    <div ref={containerRef} className="p-1.5">
      {view === 'quota' ? (
        <QuotaModule
          quotaState={quotaState}
          settings={settings}
          nowMs={nowMs}
          onRefresh={handleRefresh}
          onUpdateSettings={handleUpdateSettings}
          onOpenSettings={() => setView('settings')}
          onHideWindow={() => void window.agyDesk.hideWindow()}
        />
      ) : (
        <SettingsModule
          settings={settings}
          appVersion={appInfo.version}
          platform={appInfo.platform}
          onUpdateSettings={handleUpdateSettings}
          onBack={() => setView('quota')}
          onQuit={() => void window.agyDesk.quitApp()}
        />
      )}
    </div>
  )
}
