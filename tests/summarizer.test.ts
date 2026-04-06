import { describe, expect, it } from 'vitest'
import { summarizeEntries, mergeSummaries } from '../server/lib/summarizer.js'
import type { ThreadEntry } from '../server/lib/parser.js'

function entry(text: string, timestamp: string, commands: string[] = []): ThreadEntry {
  return {
    timestamp,
    role: 'assistant',
    kind: 'message',
    text,
    commands,
  }
}

describe('summarizer', () => {
  it('classifies decisions, events, todos, and pending decisions', () => {
    const summary = summarizeEntries(
      [
        entry('We will use Express and React for the dashboard.', '2026-04-05T10:00:00.000Z'),
        entry('Next we need to add polling. 是否要支持自动重算？', '2026-04-05T10:01:00.000Z'),
        entry('Run docs/spec.md and README updates.', '2026-04-05T10:02:00.000Z', ['pnpm test', 'git commit -m "feat: x"']),
      ],
      'full',
      0,
    )

    expect(summary.keyDecisions.some((item) => item.includes('use Express and React'))).toBe(true)
    expect(summary.todoItems.some((item) => item.includes('Next we need to add polling'))).toBe(true)
    expect(summary.pendingDecisions.some((item) => item.includes('是否要支持自动重算'))).toBe(true)
    expect(summary.events.some((event) => event.type === 'test')).toBe(true)
    expect(summary.events.some((event) => event.type === 'commit')).toBe(true)
    expect(summary.events.some((event) => event.type === 'document')).toBe(true)
  })

  it('merges incremental summaries', () => {
    const base = summarizeEntries([entry('We will adopt a thread cache.', '2026-04-05T10:00:00.000Z')], 'full', 0)
    const delta = summarizeEntries([entry('Next need to add polling.', '2026-04-05T10:01:00.000Z')], 'incremental', 1)
    const merged = mergeSummaries(base, delta)

    expect(merged.keyDecisions.length).toBeGreaterThan(0)
    expect(merged.todoItems.length).toBeGreaterThan(0)
    expect(merged.mode).toBe('incremental')
  })
})
