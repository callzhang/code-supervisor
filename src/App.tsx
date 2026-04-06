import { useEffect, useMemo, useState, startTransition } from 'react'
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import './App.css'
import { getProjects, getThreads } from './api'
import type { ProjectDescriptor, ThreadRecord } from './shared/types'

function relativeTime(value: string): string {
  const diffMs = Date.now() - new Date(value).getTime()
  const diffMinutes = Math.max(1, Math.floor(diffMs / 60000))
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`
  }
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) {
    return `${diffHours}h ago`
  }
  return `${Math.floor(diffHours / 24)}d ago`
}

function providerLabel(provider: ThreadRecord['provider']): string {
  return provider === 'claude' ? 'Claude' : 'Codex'
}

function SortableThreadCard({ thread }: { thread: ThreadRecord }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: thread.id,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <article className="thread-card" ref={setNodeRef} style={style}>
      <header className="thread-card__header" {...attributes} {...listeners}>
        <div>
          <span className={`provider-badge provider-badge--${thread.provider}`}>{providerLabel(thread.provider)}</span>
          <h3>{thread.title}</h3>
        </div>
        <div className="thread-card__meta">
          <span>{relativeTime(thread.updatedAt)}</span>
          <span>{thread.summary.mode}</span>
        </div>
      </header>

      <dl className="thread-card__details">
        <div>
          <dt>Folder</dt>
          <dd>{thread.cwd}</dd>
        </div>
        <div>
          <dt>Summary</dt>
          <dd>
            {thread.summary.entryCount} entries, {thread.summary.incrementalMessageCount} incremental
          </dd>
        </div>
      </dl>

      <section>
        <h4>Key Decisions</h4>
        <ul>
          {thread.summary.keyDecisions.length > 0 ? thread.summary.keyDecisions.map((item) => <li key={item}>{item}</li>) : <li>No detected decisions yet.</li>}
        </ul>
      </section>

      <section>
        <h4>Design Changes</h4>
        <ul>
          {thread.summary.designChanges.length > 0 ? thread.summary.designChanges.map((item) => <li key={item}>{item}</li>) : <li>No detected design changes yet.</li>}
        </ul>
      </section>

      <section>
        <h4>Events</h4>
        <ul>
          {thread.summary.events.length > 0 ? thread.summary.events.map((event) => <li key={`${event.timestamp}-${event.description}`}>[{event.type}] {event.description}</li>) : <li>No detected events yet.</li>}
        </ul>
      </section>

      <section>
        <h4>Todo</h4>
        <ul>
          {thread.summary.todoItems.length > 0 ? thread.summary.todoItems.map((item) => <li key={item}>{item}</li>) : <li>No pending tasks detected.</li>}
        </ul>
      </section>

      <section>
        <h4>Pending Decisions</h4>
        <ul>
          {thread.summary.pendingDecisions.length > 0 ? thread.summary.pendingDecisions.map((item) => <li key={item}>{item}</li>) : <li>No open decisions detected.</li>}
        </ul>
      </section>
    </article>
  )
}

export default function App() {
  const [projects, setProjects] = useState<ProjectDescriptor[]>([])
  const [selectedFolder, setSelectedFolder] = useState('')
  const [manualFolder, setManualFolder] = useState('')
  const [threads, setThreads] = useState<ThreadRecord[]>([])
  const [visibleThreadIds, setVisibleThreadIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [threadLoading, setThreadLoading] = useState(false)
  const [error, setError] = useState('')

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))

  useEffect(() => {
    let cancelled = false

    async function loadProjects() {
      try {
        const nextProjects = await getProjects()
        if (cancelled) {
          return
        }

        startTransition(() => {
          setProjects(nextProjects)
          if (!selectedFolder && nextProjects[0]) {
            setSelectedFolder(nextProjects[0].folder)
            setManualFolder(nextProjects[0].folder)
          }
        })
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Failed to load projects')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadProjects()
    return () => {
      cancelled = true
    }
  }, [selectedFolder])

  useEffect(() => {
    if (!selectedFolder) {
      return
    }

    let cancelled = false

    async function loadThreads() {
      setThreadLoading(true)

      try {
        const nextThreads = await getThreads(selectedFolder)
        if (cancelled) {
          return
        }

        startTransition(() => {
          setThreads(nextThreads)
          setVisibleThreadIds((current) => {
            if (current.length === 0) {
              return nextThreads.slice(0, 4).map((thread) => thread.id)
            }

            const currentSet = new Set(nextThreads.map((thread) => thread.id))
            const filtered = current.filter((id) => currentSet.has(id))
            const additions = nextThreads
              .map((thread) => thread.id)
              .filter((id) => !filtered.includes(id))

            return [...filtered, ...additions]
          })
        })
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Failed to load threads')
        }
      } finally {
        if (!cancelled) {
          setThreadLoading(false)
        }
      }
    }

    void loadThreads()
    const timer = window.setInterval(() => void loadThreads(), 60_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [selectedFolder])

  const visibleThreads = useMemo(() => {
    const byId = new Map(threads.map((thread) => [thread.id, thread]))
    return visibleThreadIds.map((id) => byId.get(id)).filter(Boolean) as ThreadRecord[]
  }, [threads, visibleThreadIds])

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) {
      return
    }

    setVisibleThreadIds((current) => {
      const oldIndex = current.indexOf(String(active.id))
      const newIndex = current.indexOf(String(over.id))
      if (oldIndex === -1 || newIndex === -1) {
        return current
      }
      return arrayMove(current, oldIndex, newIndex)
    })
  }

  function toggleThread(id: string) {
    setVisibleThreadIds((current) => (
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    ))
  }

  function submitManualFolder() {
    if (!manualFolder.trim()) {
      return
    }

    setSelectedFolder(manualFolder.trim())
    setVisibleThreadIds([])
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar__hero">
          <p className="eyebrow">Local Supervisor</p>
          <h1>Coder Superivor</h1>
          <p>Track Claude and Codex threads by project, then turn active sessions into a movable control board.</p>
        </div>

        <section className="panel">
          <div className="panel__header">
            <h2>Project Folder</h2>
            <button type="button" onClick={() => void getProjects().then(setProjects)}>
              Refresh
            </button>
          </div>
          <div className="folder-picker">
            <input
              value={manualFolder}
              onChange={(event) => setManualFolder(event.target.value)}
              placeholder="/absolute/path/to/project"
            />
            <button type="button" onClick={submitManualFolder}>
              Open
            </button>
          </div>
          <ul className="project-list">
            {projects.map((project) => (
              <li key={project.folder}>
                <button
                  type="button"
                  className={project.folder === selectedFolder ? 'is-active' : ''}
                  onClick={() => {
                    setSelectedFolder(project.folder)
                    setManualFolder(project.folder)
                    setVisibleThreadIds([])
                  }}
                >
                  <strong>{project.folder}</strong>
                  <span>{project.threadCount} threads</span>
                  <span>{project.providers.join(' + ')}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </aside>

      <main className="workspace">
        <section className="toolbar">
          <div>
            <p className="eyebrow">Active Folder</p>
            <h2>{selectedFolder || 'Choose a project folder'}</h2>
          </div>
          <div className="toolbar__status">
            <span>{loading ? 'Loading projects' : `${projects.length} projects`}</span>
            <span>{threadLoading ? 'Refreshing threads' : `${threads.length} threads loaded`}</span>
          </div>
        </section>

        {error ? <p className="error-banner">{error}</p> : null}

        <section className="inventory panel">
          <div className="panel__header">
            <h2>Thread Inventory</h2>
            <span>{visibleThreads.length} visible</span>
          </div>
          <div className="inventory__list">
            {threads.map((thread) => {
              const checked = visibleThreadIds.includes(thread.id)
              return (
                <label key={thread.id} className={`inventory__item ${checked ? 'inventory__item--active' : ''}`}>
                  <input
                    checked={checked}
                    onChange={() => toggleThread(thread.id)}
                    type="checkbox"
                  />
                  <div>
                    <span className={`provider-badge provider-badge--${thread.provider}`}>{providerLabel(thread.provider)}</span>
                    <strong>{thread.title}</strong>
                    <small>{relativeTime(thread.updatedAt)}</small>
                  </div>
                </label>
              )
            })}
          </div>
        </section>

        <section className="board">
          <div className="panel__header">
            <h2>Thread Board</h2>
            <span>Drag cards to reorder the grid</span>
          </div>

          {visibleThreads.length === 0 ? (
            <div className="empty-state">
              <p>Select one or more threads from the inventory to open them on the board.</p>
            </div>
          ) : (
            <DndContext collisionDetection={closestCenter} onDragEnd={onDragEnd} sensors={sensors}>
              <SortableContext items={visibleThreadIds} strategy={rectSortingStrategy}>
                <div className="board__grid">
                  {visibleThreads.map((thread) => (
                    <SortableThreadCard key={thread.id} thread={thread} />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </section>
      </main>
    </div>
  )
}
