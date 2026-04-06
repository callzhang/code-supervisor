import path from 'node:path'
import os from 'node:os'

export function expandHome(inputPath: string): string {
  if (inputPath === '~') {
    return os.homedir()
  }

  if (inputPath.startsWith('~/')) {
    return path.join(os.homedir(), inputPath.slice(2))
  }

  return inputPath
}

export function normalizeFolder(inputPath: string): string {
  return path.resolve(expandHome(inputPath))
}

export function isPathInside(parent: string, candidate: string): boolean {
  const normalizedParent = normalizeFolder(parent)
  const normalizedCandidate = normalizeFolder(candidate)
  return normalizedCandidate === normalizedParent || normalizedCandidate.startsWith(`${normalizedParent}${path.sep}`)
}
