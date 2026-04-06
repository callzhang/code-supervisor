import { promises as fs } from 'node:fs'
import type { Provider } from '../../src/shared/types.js'

export interface ThreadEntry {
  timestamp: string
  role: 'user' | 'assistant' | 'tool' | 'system'
  kind: 'message' | 'tool' | 'event'
  text: string
  commands: string[]
}

export interface ParsedThread {
  provider: Provider
  sessionId: string
  cwd: string
  title: string
  updatedAt: string
  entries: ThreadEntry[]
}

interface ProviderMetadata {
  provider: Provider
  sessionId: string
  cwd: string
  title: string
  updatedAt: string
}

function parseJsonLines(raw: string): unknown[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line)]
      } catch {
        return []
      }
    })
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function toSentenceList(text: string): string[] {
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
}

function extractTextFromContent(content: unknown): string[] {
  if (typeof content === 'string') {
    return [content]
  }

  if (!Array.isArray(content)) {
    return []
  }

  return content.flatMap((item) => {
    if (!item || typeof item !== 'object') {
      return []
    }

    const typedItem = item as Record<string, unknown>
    const itemType = typedItem.type

    if (
      itemType === 'text' ||
      itemType === 'input_text' ||
      itemType === 'output_text'
    ) {
      return typeof typedItem.text === 'string' ? [typedItem.text] : []
    }

    if (itemType === 'tool_use') {
      const name = typeof typedItem.name === 'string' ? typedItem.name : 'tool'
      return [`[tool:${name}] ${safeStringify(typedItem.input)}`]
    }

    return []
  })
}

function parseCodexCommand(argumentsValue: unknown): string[] {
  if (typeof argumentsValue !== 'string') {
    return []
  }

  try {
    const parsed = JSON.parse(argumentsValue) as Record<string, unknown>
    return typeof parsed.cmd === 'string' ? [parsed.cmd] : []
  } catch {
    return []
  }
}

export function extractCodexMetadata(records: unknown[]): ProviderMetadata | null {
  let sessionId = ''
  let cwd = ''
  let updatedAt = ''
  let title = ''

  for (const record of records) {
    if (!record || typeof record !== 'object') {
      continue
    }

    const typedRecord = record as Record<string, unknown>
    const timestamp = typeof typedRecord.timestamp === 'string' ? typedRecord.timestamp : ''
    if (timestamp) {
      updatedAt = timestamp
    }

    if (typedRecord.type === 'session_meta') {
      const payload = typedRecord.payload as Record<string, unknown> | undefined
      sessionId = typeof payload?.id === 'string' ? payload.id : sessionId
      cwd = typeof payload?.cwd === 'string' ? payload.cwd : cwd
    }

    if (typedRecord.type === 'event_msg') {
      const payload = typedRecord.payload as Record<string, unknown> | undefined
      if (!title && payload?.type === 'user_message' && typeof payload.message === 'string') {
        title = payload.message.slice(0, 96)
      }
    }
  }

  if (!sessionId || !cwd) {
    return null
  }

  return {
    provider: 'codex',
    sessionId,
    cwd,
    title: title || `Codex ${sessionId.slice(0, 8)}`,
    updatedAt,
  }
}

export function extractClaudeMetadata(records: unknown[]): ProviderMetadata | null {
  let sessionId = ''
  let cwd = ''
  let updatedAt = ''
  let title = ''

  for (const record of records) {
    if (!record || typeof record !== 'object') {
      continue
    }

    const typedRecord = record as Record<string, unknown>
    const timestamp = typeof typedRecord.timestamp === 'string' ? typedRecord.timestamp : ''
    if (timestamp) {
      updatedAt = timestamp
    }

    if (!sessionId && typeof typedRecord.sessionId === 'string') {
      sessionId = typedRecord.sessionId
    }

    if (!cwd && typeof typedRecord.cwd === 'string') {
      cwd = typedRecord.cwd
    }

    if (typeof typedRecord.slug === 'string') {
      title = typedRecord.slug
    }

    if (!title && typedRecord.type === 'user') {
      const message = typedRecord.message as Record<string, unknown> | undefined
      if (typeof message?.content === 'string') {
        title = message.content.slice(0, 96)
      }
    }
  }

  if (!sessionId || !cwd) {
    return null
  }

  return {
    provider: 'claude',
    sessionId,
    cwd,
    title: title || `Claude ${sessionId.slice(0, 8)}`,
    updatedAt,
  }
}

function parseCodexEntries(records: unknown[]): ThreadEntry[] {
  const entries: ThreadEntry[] = []

  for (const record of records) {
    if (!record || typeof record !== 'object') {
      continue
    }

    const typedRecord = record as Record<string, unknown>
    const timestamp = typeof typedRecord.timestamp === 'string' ? typedRecord.timestamp : new Date().toISOString()

    if (typedRecord.type === 'event_msg') {
      const payload = typedRecord.payload as Record<string, unknown> | undefined
      if (payload?.type === 'user_message' && typeof payload.message === 'string') {
        entries.push({
          timestamp,
          role: 'user',
          kind: 'message',
          text: payload.message,
          commands: [],
        })
      }
    }

    if (typedRecord.type === 'response_item') {
      const payload = typedRecord.payload as Record<string, unknown> | undefined
      const payloadType = payload?.type

      if (payloadType === 'message') {
        const role = payload?.role === 'assistant' ? 'assistant' : 'system'
        const content = extractTextFromContent(payload?.content)
        if (content.length > 0) {
          entries.push({
            timestamp,
            role,
            kind: 'message',
            text: content.join('\n'),
            commands: [],
          })
        }
      }

      if (payloadType === 'function_call') {
        const name = typeof payload?.name === 'string' ? payload.name : 'function_call'
        const commands = parseCodexCommand(payload?.arguments)
        entries.push({
          timestamp,
          role: 'tool',
          kind: 'tool',
          text: `[function:${name}] ${typeof payload?.arguments === 'string' ? payload.arguments : ''}`.trim(),
          commands,
        })
      }
    }
  }

  return entries
}

function parseClaudeEntries(records: unknown[]): ThreadEntry[] {
  const entries: ThreadEntry[] = []

  for (const record of records) {
    if (!record || typeof record !== 'object') {
      continue
    }

    const typedRecord = record as Record<string, unknown>
    const timestamp = typeof typedRecord.timestamp === 'string' ? typedRecord.timestamp : new Date().toISOString()
    const recordType = typedRecord.type

    if (recordType === 'user' || recordType === 'assistant') {
      const message = typedRecord.message as Record<string, unknown> | undefined
      const content = extractTextFromContent(message?.content ?? message)
      if (content.length > 0) {
        entries.push({
          timestamp,
          role: recordType,
          kind: 'message',
          text: content.join('\n'),
          commands: [],
        })
      }
    }

    if (recordType === 'queue-operation' && typeof typedRecord.content === 'string') {
      entries.push({
        timestamp,
        role: 'system',
        kind: 'event',
        text: typedRecord.content,
        commands: [],
      })
    }

    const toolUseResult = typedRecord.toolUseResult as Record<string, unknown> | undefined
    const stdout = typeof toolUseResult?.stdout === 'string' ? toolUseResult.stdout : ''
    const stderr = typeof toolUseResult?.stderr === 'string' ? toolUseResult.stderr : ''
    if (stdout || stderr) {
      entries.push({
        timestamp,
        role: 'tool',
        kind: 'tool',
        text: [stdout, stderr].filter(Boolean).join('\n'),
        commands: [],
      })
    }

    if (recordType === 'assistant') {
      const message = typedRecord.message as Record<string, unknown> | undefined
      const content = Array.isArray(message?.content) ? message.content : []
      for (const item of content) {
        if (!item || typeof item !== 'object') {
          continue
        }

        const typedItem = item as Record<string, unknown>
        if (typedItem.type === 'tool_use') {
          const input = typedItem.input as Record<string, unknown> | undefined
          const command = typeof input?.command === 'string' ? input.command : ''
          const description = typeof input?.description === 'string' ? input.description : ''
          entries.push({
            timestamp,
            role: 'tool',
            kind: 'tool',
            text: description || command,
            commands: command ? [command] : [],
          })
        }
      }
    }
  }

  return entries
}

export async function parseThreadFile(filePath: string, provider: Provider): Promise<ParsedThread | null> {
  const raw = await fs.readFile(filePath, 'utf8')
  const records = parseJsonLines(raw)
  const metadata = provider === 'claude' ? extractClaudeMetadata(records) : extractCodexMetadata(records)

  if (!metadata) {
    return null
  }

  return {
    ...metadata,
    entries: provider === 'claude' ? parseClaudeEntries(records) : parseCodexEntries(records),
  }
}

export async function readThreadMetadata(filePath: string, provider: Provider): Promise<ProviderMetadata | null> {
  const raw = await fs.readFile(filePath, 'utf8')
  const previewRecords = parseJsonLines(raw).slice(0, 20)
  return provider === 'claude' ? extractClaudeMetadata(previewRecords) : extractCodexMetadata(previewRecords)
}

export function splitTextLines(text: string): string[] {
  return toSentenceList(text)
}
