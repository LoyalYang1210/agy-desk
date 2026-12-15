import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, type AppSettings } from '../../../shared/types'
import { AgyUsageService } from '../agyUsageService'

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
    const initial: AppSettings = { ...DEFAULT_SETTINGS, refreshMode: 'auto', refreshIntervalMinutes: 5 }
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
    const autoSettings: AppSettings = { ...DEFAULT_SETTINGS, refreshMode: 'auto', refreshIntervalMinutes: 5 }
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
})
