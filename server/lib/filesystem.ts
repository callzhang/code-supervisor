import { promises as fs } from 'node:fs'
import path from 'node:path'

export async function walkJsonlFiles(root: string): Promise<string[]> {
  const results: string[] = []

  async function visit(currentPath: string): Promise<void> {
    let entries
    try {
      entries = await fs.readdir(currentPath, { withFileTypes: true })
    } catch {
      return
    }

    for (const entry of entries) {
      const resolved = path.join(currentPath, entry.name)
      if (entry.isDirectory()) {
        await visit(resolved)
        continue
      }

      if (entry.isFile() && resolved.endsWith('.jsonl')) {
        results.push(resolved)
      }
    }
  }

  await visit(root)
  return results
}
