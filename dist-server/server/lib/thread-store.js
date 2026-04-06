import { promises as fs } from 'node:fs';
import { normalizeFolder, isPathInside } from './path-utils.js';
import { walkJsonlFiles } from './filesystem.js';
import { parseThreadFile, readThreadMetadata } from './parser.js';
import { mergeSummaries, summarizeEntries } from './summarizer.js';
const CLAUDE_ROOT = normalizeFolder('~/.claude/projects');
const CODEX_ROOT = normalizeFolder('~/.codex/sessions');
export class ThreadStore {
    cache = new Map();
    async getProjects() {
        const descriptors = new Map();
        const [claudeFiles, codexFiles] = await Promise.all([
            walkJsonlFiles(CLAUDE_ROOT),
            walkJsonlFiles(CODEX_ROOT),
        ]);
        await this.addProjectMetadata(descriptors, claudeFiles, 'claude');
        await this.addProjectMetadata(descriptors, codexFiles, 'codex');
        return [...descriptors.values()].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
    }
    async getThreadsForFolder(folder) {
        const normalizedFolder = normalizeFolder(folder);
        const [claudeFiles, codexFiles] = await Promise.all([
            walkJsonlFiles(CLAUDE_ROOT),
            walkJsonlFiles(CODEX_ROOT),
        ]);
        const matches = await Promise.all([
            this.collectThreads(claudeFiles, 'claude', normalizedFolder),
            this.collectThreads(codexFiles, 'codex', normalizedFolder),
        ]);
        return matches
            .flat()
            .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
    }
    async addProjectMetadata(target, files, provider) {
        for (const filePath of files) {
            const metadata = await readThreadMetadata(filePath, provider);
            if (!metadata) {
                continue;
            }
            const folder = normalizeFolder(metadata.cwd);
            const existing = target.get(folder);
            if (existing) {
                existing.threadCount += 1;
                if (!existing.providers.includes(provider)) {
                    existing.providers.push(provider);
                }
                if (metadata.updatedAt > existing.updatedAt) {
                    existing.updatedAt = metadata.updatedAt;
                }
                continue;
            }
            target.set(folder, {
                folder,
                threadCount: 1,
                providers: [provider],
                updatedAt: metadata.updatedAt,
            });
        }
    }
    async collectThreads(files, provider, folder) {
        const results = [];
        for (const filePath of files) {
            const metadata = await readThreadMetadata(filePath, provider);
            if (!metadata || !isPathInside(folder, metadata.cwd)) {
                continue;
            }
            const thread = await this.getThread(filePath, provider);
            if (thread) {
                results.push(thread);
            }
        }
        return results;
    }
    async getThread(filePath, provider) {
        const stats = await fs.stat(filePath);
        const updatedAt = stats.mtime.toISOString();
        const cached = this.cache.get(filePath);
        if (cached && cached.updatedAt === updatedAt) {
            return this.toThreadRecord(cached);
        }
        const parsed = await parseThreadFile(filePath, provider);
        if (!parsed) {
            return null;
        }
        let summary;
        let entryCount = parsed.entries.length;
        let incrementalMessageCount = 0;
        if (!cached) {
            summary = summarizeEntries(parsed.entries, 'full', 0);
        }
        else {
            const deltaEntries = parsed.entries.slice(cached.entryCount);
            const nextIncrementalCount = cached.summary.incrementalMessageCount + deltaEntries.length;
            if (deltaEntries.length === 0) {
                summary = cached.summary;
                entryCount = cached.entryCount;
                incrementalMessageCount = cached.summary.incrementalMessageCount;
            }
            else if (nextIncrementalCount >= 10) {
                summary = summarizeEntries(parsed.entries, 'full', 0);
            }
            else {
                const deltaSummary = summarizeEntries(deltaEntries, 'incremental', deltaEntries.length);
                summary = mergeSummaries(cached.summary, deltaSummary);
                incrementalMessageCount = nextIncrementalCount;
            }
        }
        const nextCached = {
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
        };
        this.cache.set(filePath, nextCached);
        return this.toThreadRecord(nextCached);
    }
    toThreadRecord(thread) {
        return {
            id: `${thread.provider}:${thread.sessionId}`,
            provider: thread.provider,
            sessionId: thread.sessionId,
            cwd: thread.cwd,
            filePath: thread.filePath,
            title: thread.title,
            updatedAt: thread.updatedAt,
            summary: thread.summary,
        };
    }
}
