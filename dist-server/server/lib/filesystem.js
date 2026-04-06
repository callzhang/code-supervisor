import { promises as fs } from 'node:fs';
import path from 'node:path';
export async function walkJsonlFiles(root) {
    const results = [];
    async function visit(currentPath) {
        let entries;
        try {
            entries = await fs.readdir(currentPath, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const entry of entries) {
            const resolved = path.join(currentPath, entry.name);
            if (entry.isDirectory()) {
                await visit(resolved);
                continue;
            }
            if (entry.isFile() && resolved.endsWith('.jsonl')) {
                results.push(resolved);
            }
        }
    }
    await visit(root);
    return results;
}
