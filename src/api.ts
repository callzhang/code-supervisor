import type { ProjectDescriptor, ThreadRecord } from './shared/types'

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`)
  }
  return response.json() as Promise<T>
}

export function getProjects(): Promise<ProjectDescriptor[]> {
  return fetchJson<ProjectDescriptor[]>('/api/projects')
}

export function getThreads(folder: string): Promise<ThreadRecord[]> {
  const query = new URLSearchParams({ folder })
  return fetchJson<ThreadRecord[]>(`/api/threads?${query.toString()}`)
}
