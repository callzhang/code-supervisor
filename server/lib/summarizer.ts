import type { ThreadEvent, ThreadSummary } from '../../src/shared/types.js'
import type { ThreadEntry } from './parser.js'
import { splitTextLines } from './parser.js'

const decisionPattern = /\b(decide|decided|choose|chose|use|adopt|will|plan)\b|采用|决定|定成|方案/iu
const designPattern = /\b(implement|add|update|refactor|wire|create|fix|remove|introduce|build)\b|接口|前端|后端|改成|重构|新增/iu
const todoPattern = /\b(todo|next|remaining|need to|still need|follow up)\b|待完成|下一步|还需要|后续/iu
const pendingDecisionPattern = /\?|open question|pending decision|unclear|blocked|是否|要不要|待决策/u

function unique<T>(items: T[], keyFn: (item: T) => string): T[] {
  const seen = new Set<string>()
  const result: T[] = []

  for (const item of items) {
    const key = keyFn(item)
    if (!seen.has(key)) {
      seen.add(key)
      result.push(item)
    }
  }

  return result
}

function normalizeLine(line: string): string {
  return line.replace(/\s+/g, ' ').trim()
}

function classifyEvent(line: string, timestamp: string): ThreadEvent | null {
  const lowered = line.toLowerCase()

  if (lowered.includes('git commit')) {
    return { type: 'commit', timestamp, description: normalizeLine(line) }
  }

  if (
    lowered.includes('pnpm test') ||
    lowered.includes('npm test') ||
    lowered.includes('vitest') ||
    lowered.includes('pytest') ||
    lowered.includes('jest') ||
    lowered.includes('go test') ||
    lowered.includes('cargo test')
  ) {
    return { type: 'test', timestamp, description: normalizeLine(line) }
  }

  if (lowered.includes('eval') || lowered.includes('benchmark') || lowered.includes('scorer')) {
    return { type: 'eval', timestamp, description: normalizeLine(line) }
  }

  if (
    lowered.includes('readme') ||
    lowered.includes('docs/') ||
    lowered.includes('.md') ||
    lowered.includes('prd') ||
    lowered.includes('spec')
  ) {
    return { type: 'document', timestamp, description: normalizeLine(line) }
  }

  if (line.startsWith('[function:') || line.startsWith('[tool:')) {
    return { type: 'command', timestamp, description: normalizeLine(line) }
  }

  return null
}

function pickHighlights(entries: ThreadEntry[]): string[] {
  const ordered = [...entries].reverse()
  const highlights = ordered
    .map((entry) => normalizeLine(entry.text))
    .filter((line) => line.length > 0)
    .slice(0, 5)

  return unique(highlights, (item) => item).slice(0, 5)
}

export function summarizeEntries(
  entries: ThreadEntry[],
  mode: 'full' | 'incremental',
  incrementalMessageCount: number,
): ThreadSummary {
  const decisions: string[] = []
  const designChanges: string[] = []
  const todoItems: string[] = []
  const pendingDecisions: string[] = []
  const events: ThreadEvent[] = []

  for (const entry of entries) {
    const lines = splitTextLines(entry.text)

    for (const command of entry.commands) {
      const commandEvent = classifyEvent(command, entry.timestamp)
      if (commandEvent) {
        events.push(commandEvent)
      }
    }

    for (const rawLine of lines) {
      const line = normalizeLine(rawLine)
      if (!line) {
        continue
      }

      const event = classifyEvent(line, entry.timestamp)
      if (event) {
        events.push(event)
      }

      if (decisionPattern.test(line)) {
        decisions.push(line)
      }

      if (designPattern.test(line)) {
        designChanges.push(line)
      }

      if (todoPattern.test(line)) {
        todoItems.push(line)
      }

      if (pendingDecisionPattern.test(line)) {
        pendingDecisions.push(line)
      }
    }
  }

  return {
    mode,
    lastSummarizedAt: new Date().toISOString(),
    incrementalMessageCount,
    entryCount: entries.length,
    keyDecisions: unique(decisions.reverse(), (item) => item.toLowerCase()).slice(0, 8),
    designChanges: unique(designChanges.reverse(), (item) => item.toLowerCase()).slice(0, 8),
    events: unique(events.reverse(), (item) => `${item.type}:${item.timestamp}:${item.description}`).slice(0, 12),
    todoItems: unique(todoItems.reverse(), (item) => item.toLowerCase()).slice(0, 8),
    pendingDecisions: unique(pendingDecisions.reverse(), (item) => item.toLowerCase()).slice(0, 8),
    recentHighlights: pickHighlights(entries),
  }
}

export function mergeSummaries(base: ThreadSummary, delta: ThreadSummary): ThreadSummary {
  return {
    mode: 'incremental',
    lastSummarizedAt: delta.lastSummarizedAt,
    incrementalMessageCount: base.incrementalMessageCount + delta.entryCount,
    entryCount: base.entryCount + delta.entryCount,
    keyDecisions: unique([...delta.keyDecisions, ...base.keyDecisions], (item) => item.toLowerCase()).slice(0, 8),
    designChanges: unique([...delta.designChanges, ...base.designChanges], (item) => item.toLowerCase()).slice(0, 8),
    events: unique([...delta.events, ...base.events], (item) => `${item.type}:${item.timestamp}:${item.description}`).slice(0, 12),
    todoItems: unique([...delta.todoItems, ...base.todoItems], (item) => item.toLowerCase()).slice(0, 8),
    pendingDecisions: unique([...delta.pendingDecisions, ...base.pendingDecisions], (item) => item.toLowerCase()).slice(0, 8),
    recentHighlights: unique([...delta.recentHighlights, ...base.recentHighlights], (item) => item.toLowerCase()).slice(0, 5),
  }
}
