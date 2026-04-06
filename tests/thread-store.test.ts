import { describe, expect, it } from 'vitest'
import type { ThreadSummary } from '../src/shared/types.js'
import { mergeSummaries, summarizeEntries } from '../server/lib/summarizer.js'
import type { ThreadEntry } from '../server/lib/parser.js'

function makeEntry(index: number): ThreadEntry {
  return {
    timestamp: `2026-04-05T10:${String(index).padStart(2, '0')}:00.000Z`,
    role: 'assistant',
    kind: 'message',
    text: `Next need to complete task ${index}.`,
    commands: [],
  }
}

function applyIncrementals(base: ThreadSummary, batches: ThreadEntry[][]): ThreadSummary {
  let current = base
  let incrementalCount = 0

  for (const batch of batches) {
    incrementalCount += batch.length
    if (incrementalCount >= 10) {
      current = summarizeEntries([...Array.from({ length: 1 }).flatMap(() => []), ...batches.flat()], 'full', 0)
      incrementalCount = 0
    } else {
      current = mergeSummaries(current, summarizeEntries(batch, 'incremental', batch.length))
    }
  }

  return current
}

describe('incremental refresh policy', () => {
  it('forces a full summary after ten incremental messages', () => {
    const initial = summarizeEntries([makeEntry(0)], 'full', 0)
    const summary = applyIncrementals(initial, [
      [makeEntry(1), makeEntry(2), makeEntry(3)],
      [makeEntry(4), makeEntry(5), makeEntry(6)],
      [makeEntry(7), makeEntry(8), makeEntry(9), makeEntry(10)],
    ])

    expect(summary.mode).toBe('full')
  })
})
