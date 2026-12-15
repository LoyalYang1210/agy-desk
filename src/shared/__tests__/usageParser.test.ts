import { describe, expect, it } from 'vitest'
import {
  buildTrayTooltip,
  filterPinnedGroups,
  formatPercent,
  formatResetCountdown,
  parseAgyUsageOutput
} from '../usageParser'

const REAL_SAMPLE_JSON = JSON.stringify({
  conversation_id: '',
  status: 'SUCCESS',
  response:
    'Gemini Models\tWeekly Limit Remaining\t99%\t2026-12-17T06:49:14Z\nGemini Models\tFive Hour Limit Remaining\t99%\t2026-12-11T06:43:21Z\nClaude and GPT models\tWeekly Limit Remaining\t100%\t\nClaude and GPT models\tFive Hour Limit Remaining\t100%\t\n',
  duration_seconds: 0,
  num_turns: 0,
  usage: {
    input_tokens: 0,
    output_tokens: 0,
    thinking_tokens: 0,
    cache_read_tokens: 0,
    total_tokens: 0
  },
  command: {
    name: 'usage',
    data: {
      description: 'Within each group, models share a weekly limit and a 5-hour limit.',
      groups: [
        {
          name: 'Gemini Models',
          description:
            'Models within this group: Gemini 4 Neon, Gemini 4 Carbon, Gemini 4 Hydrogen, Orchestrator (Neon), Orchestrator (Carbon), Orchestrator (Argon)',
          buckets: [
            {
              id: 'gemini-weekly',
              name: 'Weekly Limit Remaining',
              description: 'You have used some of your weekly limit, it will fully refresh in 6 days, 5 hours.',
              window: 'weekly',
              remaining_fraction: 0.9867902398109436,
              reset_time: '2026-12-17T06:49:14Z'
            },
            {
              id: 'gemini-5h',
              name: 'Five Hour Limit Remaining',
              description: 'You have used some of your 5-hour limit, it will fully refresh in 4 hours, 56 minutes.',
              window: '5h',
              remaining_fraction: 0.9899333119392395,
              reset_time: '2026-12-11T06:43:21Z'
            }
          ]
        },
        {
          name: 'Claude and GPT models',
          description: 'Models within this group: Claude Opus 5.5, Claude Sonnet 5.5',
          buckets: [
            {
              id: '3p-weekly',
              name: 'Weekly Limit Remaining',
              window: 'weekly',
              remaining_fraction: 1
            },
            {
              id: '3p-5h',
              name: 'Five Hour Limit Remaining',
              window: '5h',
              remaining_fraction: 1
            }
          ]
        }
      ]
    }
  }
})

describe('usageParser', () => {
  it('parses real agy usage --json output with provider & vendor metadata', () => {
    const fixedDate = new Date('2026-12-11T01:47:00Z')
    const snapshot = parseAgyUsageOutput(REAL_SAMPLE_JSON, fixedDate)

    expect(snapshot.fetchedAt).toBe('2026-12-11T01:47:00.000Z')
    expect(snapshot.providers).toHaveLength(1)
    expect(snapshot.providers[0].id).toBe('antigravity')
    expect(snapshot.providers[0].name).toBe('Antigravity')
    expect(snapshot.groups).toHaveLength(2)

    const gemini = snapshot.groups[0]
    expect(gemini.id).toBe('antigravity:gemini-models')
    expect(gemini.shortName).toBe('Gemini')
    expect(gemini.vendors).toEqual(['Google'])
    expect(gemini.models).toEqual([
      'Gemini 4 Neon',
      'Gemini 4 Carbon',
      'Gemini 4 Hydrogen',
      'Orchestrator (Neon)',
      'Orchestrator (Carbon)',
      'Orchestrator (Argon)'
    ])
    expect(gemini.fiveHourBucket?.remainingPercent).toBe(98.99)
    expect(gemini.fiveHourBucket?.resetTime).toBe('2026-12-11T06:43:21Z')
    expect(gemini.fiveHourBucket?.severity).toBe('healthy')
    expect(gemini.weeklyBucket?.remainingPercent).toBe(98.68)

    const claude = snapshot.groups[1]
    expect(claude.id).toBe('antigravity:claude-and-gpt-models')
    expect(claude.shortName).toBe('Claude / GPT')
    expect(claude.vendors).toEqual(['Anthropic'])
    expect(claude.models).toEqual(['Claude Opus 5.5', 'Claude Sonnet 5.5'])
    expect(claude.fiveHourBucket?.remainingFraction).toBe(1)
    expect(claude.fiveHourBucket?.resetTime).toBeNull()
    expect(claude.weeklyBucket?.resetTime).toBeNull()
  })

  it('filters pinned groups cleanly for the floating widget', () => {
    const snapshot = parseAgyUsageOutput(REAL_SAMPLE_JSON)
    expect(filterPinnedGroups(snapshot.groups, null)).toHaveLength(2)
    expect(filterPinnedGroups(snapshot.groups, ['antigravity:gemini-models'])).toHaveLength(1)
    expect(filterPinnedGroups(snapshot.groups, [])).toHaveLength(0)
  })

  it('handles warning and critical severities', () => {
    const sample = JSON.stringify({
      status: 'SUCCESS',
      command: {
        name: 'usage',
        data: {
          groups: [
            {
              name: 'Gemini Models',
              buckets: [
                { id: 'gemini-5h', name: '5h', window: '5h', remaining_fraction: 0.35 },
                { id: 'gemini-weekly', name: 'weekly', window: 'weekly', remaining_fraction: 0.12 }
              ]
            }
          ]
        }
      }
    })
    const snapshot = parseAgyUsageOutput(sample)
    expect(snapshot.groups[0].fiveHourBucket?.severity).toBe('warning')
    expect(snapshot.groups[0].weeklyBucket?.severity).toBe('critical')
  })

  it('formats percent and reset countdown cleanly', () => {
    expect(formatPercent(1)).toBe('100%')
    expect(formatPercent(0.98679)).toBe('98.7%')
    expect(formatPercent(0)).toBe('0%')

    const unused = formatResetCountdown(null)
    expect(unused.countdownText).toBe('满额可用')

    const now = Date.parse('2026-12-11T01:47:00Z')
    const fiveH = formatResetCountdown('2026-12-11T06:43:21Z', now)
    expect(fiveH.countdownText).toBe('4小时 56分后重置')
    expect(fiveH.isResetting).toBe(false)

    const expired = formatResetCountdown('2026-12-11T01:00:00Z', now)
    expect(expired.isResetting).toBe(true)
    expect(expired.countdownText).toBe('已到重置时间')
  })

  it('builds a concise tray tooltip', () => {
    const snapshot = parseAgyUsageOutput(REAL_SAMPLE_JSON)
    const tip = buildTrayTooltip(snapshot)
    expect(tip).toContain('Gemini: 5h 99.0% / 周 98.7%')
    expect(tip).toContain('Claude / GPT: 5h 100% / 周 100%')
  })
})
