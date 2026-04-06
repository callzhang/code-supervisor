export type Provider = 'claude' | 'codex'

export type EventType = 'commit' | 'test' | 'eval' | 'document' | 'command' | 'note'

export interface ThreadEvent {
  type: EventType
  timestamp: string
  description: string
}

export interface ThreadSummary {
  mode: 'full' | 'incremental'
  lastSummarizedAt: string
  incrementalMessageCount: number
  entryCount: number
  keyDecisions: string[]
  designChanges: string[]
  events: ThreadEvent[]
  todoItems: string[]
  pendingDecisions: string[]
  recentHighlights: string[]
}

export interface ThreadRecord {
  id: string
  provider: Provider
  sessionId: string
  cwd: string
  filePath: string
  title: string
  updatedAt: string
  summary: ThreadSummary
}

export interface ProjectDescriptor {
  folder: string
  threadCount: number
  providers: Provider[]
  updatedAt: string
}

export interface HealthResponse {
  ok: boolean
  now: string
}
