import React, { useEffect, useLayoutEffect, useState } from 'react'
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type MainSection,
  type QuotaState,
  type ResolvedTheme
} from '@shared/types'
import { FloatingWidget } from './modules/widget/FloatingWidget'
import { MainWorkbench } from './modules/workbench/MainWorkbench'

const INITIAL_QUOTA_STATE: QuotaState = {
  snapshot: null,
  loading: false,
  error: null,
  providerErrors: {},
  cooldownUntil: null,
  isSystemLocked: false,
  nextAutoRefreshAt: null,
  agyExecutablePath: null,
  codexExecutablePath: null
}

function getInitialResolvedTheme(): ResolvedTheme {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function isWidgetWindowMode(): boolean {
  const params = new URLSearchParams(window.location.search)
  return params.get('window') === 'widget'
}

export default function App(): React.ReactElement {
  const [windowMode] = useState<'main' | 'widget'>(() =>
    isWidgetWindowMode() ? 'widget' : 'main'
  )
  const [section, setSection] = useState<MainSection>('quota')
  const [quotaState, setQuotaState] = useState<QuotaState>(INITIAL_QUOTA_STATE)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(getInitialResolvedTheme)
  const [appInfo, setAppInfo] = useState({ version: '0.1.0', platform: 'win32' })
  const [nowMs, setNowMs] = useState(() => Date.now())

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark')
  }, [resolvedTheme])

  useEffect(() => {
    let active = true
    Promise.all([
      window.agyDesk.getQuotaState(),
      window.agyDesk.getSettings(),
      window.agyDesk.getAppInfo(),
      window.agyDesk.getResolvedTheme()
    ]).then(([initialQuota, initialSettings, info, initialTheme]) => {
      if (!active) return
      setQuotaState(initialQuota)
      setSettings(initialSettings)
      setAppInfo(info)
      setResolvedTheme(initialTheme)
    })

    const unsubQuota = window.agyDesk.onQuotaStateChanged((next) => setQuotaState(next))
    const unsubSettings = window.agyDesk.onSettingsChanged((next) => setSettings(next))
    const unsubTheme = window.agyDesk.onThemeChanged((next) => setResolvedTheme(next))
    const unsubNav = window.agyDesk.onNavigateMain((target) => setSection(target))

    return () => {
      active = false
      unsubQuota()
      unsubSettings()
      unsubTheme()
      unsubNav()
    }
  }, [])

  // Local 1-second ticker for live reset countdown & next auto-refresh display (zero CLI calls)
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  const handleRefresh = (): void => {
    void window.agyDesk.refreshQuota()
  }

  const handleUpdateSettings = (patch: Partial<AppSettings>): void => {
    setSettings((prev) => ({ ...prev, ...patch }))
    if (patch.theme === 'light' || patch.theme === 'dark') {
      setResolvedTheme(patch.theme)
    }
    void window.agyDesk.updateSettings(patch)
  }

  if (windowMode === 'widget') {
    return (
      <FloatingWidget
        quotaState={quotaState}
        settings={settings}
        nowMs={nowMs}
        onRefresh={handleRefresh}
        onUpdateSettings={handleUpdateSettings}
        onOpenMain={() => void window.agyDesk.showMainWindow('quota')}
      />
    )
  }

  return (
    <MainWorkbench
      section={section}
      quotaState={quotaState}
      settings={settings}
      resolvedTheme={resolvedTheme}
      appVersion={appInfo.version}
      platform={appInfo.platform}
      nowMs={nowMs}
      onSelectSection={setSection}
      onRefresh={handleRefresh}
      onUpdateSettings={handleUpdateSettings}
      onQuit={() => void window.agyDesk.quitApp()}
    />
  )
}
