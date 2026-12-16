import { describe, expect, it } from 'vitest'
import { parseCodexRateLimitsResult } from '../codexParser'

describe('codexParser', () => {
  it('parses real Codex Free tier 30-day monthly window accurately', () => {
    const provider = parseCodexRateLimitsResult({
      ordinaryUsageAllowed: true,
      rateLimits: {
        limitId: 'codex',
        primary: {
          usedPercent: 3,
          windowDurationMins: 43200,
          resetsAt: 1798873213
        },
        secondary: null,
        planType: 'free'
      }
    })

    expect(provider.id).toBe('codex')
    expect(provider.name).toBe('Codex')
    expect(provider.sourceBadge).toBe('官方 CLI · Free')
    expect(provider.groups).toHaveLength(1)

    const group = provider.groups[0]
    expect(group.id).toBe('codex:codex-models')
    expect(group.name).toBe('Codex (Free)')
    expect(group.buckets).toHaveLength(1)
    expect(group.buckets[0].window).toBe('monthly')
    expect(group.buckets[0].name).toBe('30天 月度限额')
    expect(group.buckets[0].remainingPercent).toBe(97)
    expect(group.buckets[0].severity).toBe('healthy')
    expect(group.buckets[0].resetTime).toBe(new Date(1798873213 * 1000).toISOString())
  })

  it('parses Codex Plus/Pro 5h + weekly windows accurately', () => {
    const provider = parseCodexRateLimitsResult({
      rateLimits: {
        primary: { usedPercent: 62, windowDurationMins: 300, resetsAt: 1797500000 },
        secondary: { usedPercent: 85, windowDurationMins: 10080, resetsAt: 1798000000 },
        planType: 'pro'
      }
    })

    expect(provider.sourceBadge).toBe('官方 CLI · Pro')
    const group = provider.groups[0]
    expect(group.fiveHourBucket?.remainingPercent).toBe(38)
    expect(group.fiveHourBucket?.severity).toBe('warning')
    expect(group.weeklyBucket?.remainingPercent).toBe(15)
    expect(group.weeklyBucket?.severity).toBe('critical')
  })

  it('supports workspace individualLimit fallback and rejects missing data', () => {
    const provider = parseCodexRateLimitsResult({
      rateLimits: {
        primary: null,
        secondary: null,
        individualLimit: { remainingPercent: 45, resetsAt: 1799000000 },
        planType: 'team'
      }
    })
    expect(provider.groups[0].buckets[0].remainingPercent).toBe(45)
    expect(provider.groups[0].buckets[0].window).toBe('monthly')

    expect(() => parseCodexRateLimitsResult({ rateLimits: null })).toThrow()
  })
})
