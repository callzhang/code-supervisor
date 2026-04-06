import path from 'node:path';
import os from 'node:os';
export function expandHome(inputPath) {
    if (inputPath === '~') {
        return os.homedir();
    }
    if (inputPath.startsWith('~/')) {
        return path.join(os.homedir(), inputPath.slice(2));
    }
    return inputPath;
}
export function normalizeFolder(inputPath) {
    return path.resolve(expandHome(inputPath));
}
export function isPathInside(parent, candidate) {
    const normalizedParent = normalizeFolder(parent);
    const normalizedCandidate = normalizeFolder(candidate);
    return normalizedCandidate === normalizedParent || normalizedCandidate.startsWith(`${normalizedParent}${path.sep}`);
}
