import { promises as fs } from 'node:fs'
import { normalizeFolder, isPathInside } from './path-utils.js'
import { walkJsonlFiles } from './filesystem.js'
import { parseThreadFile, readThreadMetadata } from './parser.js'
import { mergeSummaries, summarizeEntries } from './summarizer.js'
import type { ProjectDescriptor, Provider, ThreadRecord, ThreadSummary } from '../../src/shared/types.js'

interface CachedThread {
  provider: Provider
  sessionId: string
  cwd: string
  filePath: string
  title: string
  updatedAt: string
  entryCount: number
  summary: ThreadSummary
}

const CLAUDE_ROOT = normalizeFolder('~/.claude/projects')
const CODEX_ROOT = normalizeFolder('~/.codex/sessions')

export class ThreadStore {
  private cache = new Map<string, CachedThread>()

  async getProjects(): Promise<ProjectDescriptor[]> {
    const descriptors = new Map<string, ProjectDescriptor>()
    const [claudeFiles, codexFiles] = await Promise.all([
      walkJsonlFiles(CLAUDE_ROOT),
      walkJsonlFiles(CODEX_ROOT),
    ])

    await this.addProjectMetadata(descriptors, claudeFiles, 'claude')
    await this.addProjectMetadata(descriptors, codexFiles, 'codex')

    return [...descriptors.values()].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
  }

  async getThreadsForFolder(folder: string): Promise<ThreadRecord[]> {
    const normalizedFolder = normalizeFolder(folder)
    const [claudeFiles, codexFiles] = await Promise.all([
      walkJsonlFiles(CLAUDE_ROOT),
      walkJsonlFiles(CODEX_ROOT),
    ])

    const matches = await Promise.all([
      this.collectThreads(claudeFiles, 'claude', normalizedFolder),
      this.collectThreads(codexFiles, 'codex', normalizedFolder),
    ])

    return matches
      .flat()
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
  }

  private async addProjectMetadata(
    target: Map<string, ProjectDescriptor>,
    files: string[],
    provider: Provider,
  ): Promise<void> {
    for (const filePath of files) {
      const metadata = await readThreadMetadata(filePath, provider)
      if (!metadata) {
        continue
      }

      const folder = normalizeFolder(metadata.cwd)
      const existing = target.get(folder)
      if (existing) {
        existing.threadCount += 1
        if (!existing.providers.includes(provider)) {
          existing.providers.push(provider)
        }
        if (metadata.updatedAt > existing.updatedAt) {
          existing.updatedAt = metadata.updatedAt
        }
        continue
      }

      target.set(folder, {
        folder,
        threadCount: 1,
        providers: [provider],
        updatedAt: metadata.updatedAt,
      })
    }
  }

  private async collectThreads(files: string[], provider: Provider, folder: string): Promise<ThreadRecord[]> {
    const results: ThreadRecord[] = []

    for (const filePath of files) {
      const metadata = await readThreadMetadata(filePath, provider)
      if (!metadata || !isPathInside(folder, metadata.cwd)) {
        continue
      }

      const thread = await this.getThread(filePath, provider)
      if (thread) {
        results.push(thread)
      }
    }

    return results
  }

  private async getThread(filePath: string, provider: Provider): Promise<ThreadRecord | null> {
    const stats = await fs.stat(filePath)
    const updatedAt = stats.mtime.toISOString()
    const cached = this.cache.get(filePath)

    if (cached && cached.updatedAt === updatedAt) {
      return this.toThreadRecord(cached)
    }

    const parsed = await parseThreadFile(filePath, provider)
    if (!parsed) {
      return null
    }

    let summary: ThreadSummary
    let entryCount = parsed.entries.length
    let incrementalMessageCount = 0

    if (!cached) {
      summary = summarizeEntries(parsed.entries, 'full', 0)
    } else {
      const deltaEntries = parsed.entries.slice(cached.entryCount)
      const nextIncrementalCount = cached.summary.incrementalMessageCount + deltaEntries.length

      if (deltaEntries.length === 0) {
        summary = cached.summary
        entryCount = cached.entryCount
        incrementalMessageCount = cached.summary.incrementalMessageCount
      } else if (nextIncrementalCount >= 10) {
        summary = summarizeEntries(parsed.entries, 'full', 0)
      } else {
        const deltaSummary = summarizeEntries(deltaEntries, 'incremental', deltaEntries.length)
        summary = mergeSummaries(cached.summary, deltaSummary)
        incrementalMessageCount = nextIncrementalCount
      }
    }

    const nextCached: CachedThread = {
      provider,
      sessionId: parsed.sessionId,
      cwd: parsed.cwd,
      filePath,
      title: parsed.title,
      updatedAt,
      entryCount,
      summary: {
        ...summary,
        incrementalMessageCount,
        entryCount,
      },
    }

    this.cache.set(filePath, nextCached)
    return this.toThreadRecord(nextCached)
  }

  private toThreadRecord(thread: CachedThread): ThreadRecord {
    return {
      id: `${thread.provider}:${thread.sessionId}`,
      provider: thread.provider,
      sessionId: thread.sessionId,
      cwd: thread.cwd,
      filePath: thread.filePath,
      title: thread.title,
      updatedAt: thread.updatedAt,
      summary: thread.summary,
    }
  }
}
