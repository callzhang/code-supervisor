import { describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { extractClaudeMetadata, extractCodexMetadata, parseThreadFile } from '../server/lib/parser.js'

async function readFixture(name: string): Promise<unknown[]> {
  const fixturePath = path.join(process.cwd(), 'tests', 'fixtures', name)
  const raw = await fs.readFile(fixturePath, 'utf8')
  return raw
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

describe('parser', () => {
  it('extracts claude metadata and entries', async () => {
    const records = await readFixture('claude-thread.jsonl')
    const metadata = extractClaudeMetadata(records)
    expect(metadata?.cwd).toBe('/tmp/demo')
    expect(metadata?.sessionId).toBe('claude-1')

    const parsed = await parseThreadFile(path.join(process.cwd(), 'tests', 'fixtures', 'claude-thread.jsonl'), 'claude')
    expect(parsed?.entries.length).toBeGreaterThan(2)
    expect(parsed?.title).toContain('bold-thread')
  })

  it('extracts codex metadata and entries', async () => {
    const records = await readFixture('codex-thread.jsonl')
    const metadata = extractCodexMetadata(records)
    expect(metadata?.cwd).toBe('/tmp/demo')
    expect(metadata?.sessionId).toBe('codex-1')

    const parsed = await parseThreadFile(path.join(process.cwd(), 'tests', 'fixtures', 'codex-thread.jsonl'), 'codex')
    expect(parsed?.entries.some((entry) => entry.commands.includes('pnpm test'))).toBe(true)
  })
})
