import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, type AppSettings } from '../../../shared/types'
import {
  AGY_PROBE_ENV,
  AGY_USAGE_ARGS,
  AgyUsageService,
  detectAgyExecutable
} from '../agyUsageService'
import { detectCodexExecutable } from '../codexUsageProbe'
import { parseCodexRateLimitsResult } from '../../../shared/codexParser'

const SAMPLE_OUTPUT = JSON.stringify({
  status: 'SUCCESS',
  command: {
    name: 'usage',
    data: {
      groups: [
        {
          name: 'Gemini Models',
          buckets: [
            { id: 'gemini-5h', name: '5h', window: '5h', remaining_fraction: 0.9 },
            { id: 'gemini-weekly', name: 'weekly', window: 'weekly', remaining_fraction: 0.95 }
          ]
        }
      ]
    }
  }
})

describe('AgyUsageService scheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-11T08:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('does not reset auto-refresh timer when unrelated settings change (e.g. windowPosition / theme)', async () => {
    const exec = vi.fn(async () => SAMPLE_OUTPUT)
    const initial: AppSettings = {
      ...DEFAULT_SETTINGS,
      enabledProviders: { antigravity: true },
      refreshMode: 'auto',
      refreshIntervalMinutes: 5
    }
    const service = new AgyUsageService(initial, exec)

    service.start()
    await Promise.resolve()
    await Promise.resolve()
    expect(exec).toHaveBeenCalledTimes(1)

    // Advance 3 minutes, then simulate dragging window & toggling pin/theme
    await vi.advanceTimersByTimeAsync(3 * 60 * 1000)
    service.applySettings({ ...initial, floatingPosition: { x: 120, y: 80 } })
    service.applySettings({ ...initial, floatingPosition: { x: 120, y: 80 }, theme: 'light' })
    service.applySettings({
      ...initial,
      floatingPosition: { x: 120, y: 80 },
      theme: 'light',
      floatingAlwaysOnTop: false
    })
    expect(exec).toHaveBeenCalledTimes(1)

    // Remaining 2 minutes should trigger refresh right at the 5-minute mark!
    await vi.advanceTimersByTimeAsync(2 * 60 * 1000)
    expect(exec).toHaveBeenCalledTimes(2)

    service.stop()
  })

  it('resumes auto-refresh properly after switching auto -> manual -> auto', async () => {
    const exec = vi.fn(async () => SAMPLE_OUTPUT)
    const autoSettings: AppSettings = {
      ...DEFAULT_SETTINGS,
      enabledProviders: { antigravity: true },
      refreshMode: 'auto',
      refreshIntervalMinutes: 5
    }
    const manualSettings: AppSettings = { ...autoSettings, refreshMode: 'manual' }
    const service = new AgyUsageService(autoSettings, exec)

    service.start()
    await Promise.resolve()
    await Promise.resolve()
    expect(exec).toHaveBeenCalledTimes(1)

    // Switch to manual, wait 2 minutes (no refresh)
    service.applySettings(manualSettings)
    await vi.advanceTimersByTimeAsync(2 * 60 * 1000)
    expect(exec).toHaveBeenCalledTimes(1)

    // Switch back to auto -> should fire after remaining 3 minutes
    service.applySettings(autoSettings)
    await vi.advanceTimersByTimeAsync(2 * 60 * 1000)
    expect(exec).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1 * 60 * 1000)
    expect(exec).toHaveBeenCalledTimes(2)

    // Switch to manual, wait 6 minutes (> 5m interval), then switch back to auto -> refreshes immediately
    service.applySettings(manualSettings)
    await vi.advanceTimersByTimeAsync(6 * 60 * 1000)
    expect(exec).toHaveBeenCalledTimes(2)

    service.applySettings(autoSettings)
    await Promise.resolve()
    await Promise.resolve()
    expect(exec).toHaveBeenCalledTimes(3)

    // And subsequent 5-minute cycle continues firing automatically
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
    expect(exec).toHaveBeenCalledTimes(4)

    service.stop()
  })

  it('makes zero CLI calls when Antigravity provider is disabled, and fetches immediately when re-enabled', async () => {
    const exec = vi.fn(async () => SAMPLE_OUTPUT)
    const disabledSettings: AppSettings = {
      ...DEFAULT_SETTINGS,
      enabledProviders: { antigravity: false },
      refreshMode: 'auto',
      refreshIntervalMinutes: 5
    }
    const service = new AgyUsageService(disabledSettings, exec)

    service.start()
    await Promise.resolve()
    await service.refresh({ bypassCooldown: true })
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000)
    expect(exec).toHaveBeenCalledTimes(0)
    expect(service.getState().snapshot).toBeNull()

    // Re-enable -> immediate fetch
    service.applySettings({
      ...disabledSettings,
      enabledProviders: { antigravity: true }
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(exec).toHaveBeenCalledTimes(1)
    expect(service.getState().snapshot).not.toBeNull()

    // Disable again -> clears snapshot and stops future timers
    service.applySettings(disabledSettings)
    expect(service.getState().snapshot).toBeNull()
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000)
    expect(exec).toHaveBeenCalledTimes(1)

    service.stop()
  })

  it('fetches once on startup when provider is enabled even in manual refresh mode', async () => {
    const exec = vi.fn(async () => SAMPLE_OUTPUT)
    const manualEnabled: AppSettings = {
      ...DEFAULT_SETTINGS,
      enabledProviders: { antigravity: true },
      refreshMode: 'manual'
    }
    const service = new AgyUsageService(manualEnabled, exec)

    service.start()
    await Promise.resolve()
    await Promise.resolve()
    expect(exec).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(20 * 60 * 1000)
    expect(exec).toHaveBeenCalledTimes(1)

    service.stop()
  })

  it('defaults Antigravity provider to disabled and validates custom executable paths', () => {
    expect(DEFAULT_SETTINGS.enabledProviders.antigravity).toBe(false)

    const missing = detectAgyExecutable(path.join(os.tmpdir(), 'definitely-not-a-real-agy.exe'))
    expect(missing.found).toBe(false)
    expect(missing.error).toContain('不存在')

    const dirResult = detectAgyExecutable(os.tmpdir())
    expect(dirResult.found).toBe(false)
    expect(dirResult.error).toContain('文件夹')

    expect(AGY_PROBE_ENV.AGY_CLI_DISABLE_AUTO_UPDATE).toBe('true')
    expect(AGY_USAGE_ARGS).toEqual([
      '-p',
      '/usage',
      '--output-format',
      'json',
      '--print-timeout',
      '20s'
    ])

    expect(DEFAULT_SETTINGS.enabledProviders.codex).toBe(false)
    const missingCodex = detectCodexExecutable(path.join(os.tmpdir(), 'not-a-real-codex.exe'))
    expect(missingCodex.found).toBe(false)
    expect(missingCodex.error).toContain('不存在')
  })

  it('aggregates Antigravity and Codex independently without cross-provider interference', async () => {
    const agyExec = vi.fn(async () => SAMPLE_OUTPUT)
    const codexExec = vi.fn(async () =>
      parseCodexRateLimitsResult({
        rateLimits: {
          primary: { usedPercent: 3, windowDurationMins: 43200, resetsAt: 1798873213 },
          planType: 'free'
        }
      })
    )

    const bothEnabled: AppSettings = {
      ...DEFAULT_SETTINGS,
      enabledProviders: { antigravity: true, codex: true },
      refreshMode: 'manual'
    }
    const service = new AgyUsageService(bothEnabled, agyExec, codexExec)
    service.start()
    await vi.advanceTimersByTimeAsync(0)

    expect(agyExec).toHaveBeenCalledTimes(1)
    expect(codexExec).toHaveBeenCalledTimes(1)
    expect(service.getState().snapshot?.providers.map((p) => p.id)).toEqual(['antigravity', 'codex'])

    // Disabling Codex keeps Antigravity snapshot intact
    service.applySettings({
      ...bothEnabled,
      enabledProviders: { antigravity: true, codex: false }
    })
    expect(service.getState().snapshot?.providers.map((p) => p.id)).toEqual(['antigravity'])

    service.stop()
  })
})
