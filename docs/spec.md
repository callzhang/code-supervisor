# Coder Supervisor Technical Spec

## Architecture

- Frontend: `React 19 + Vite + TypeScript`
- Backend: `Express 5 + TypeScript`
- Transport: local JSON API over `http://localhost:4318`
- State: in-memory summary cache on the server

## Data Sources

### Claude

- Root: `~/.claude/projects`
- Files: project-scoped `*.jsonl`
- Project membership: inferred from thread `cwd`

### Codex

- Root: `~/.codex/sessions`
- Files: nested `*.jsonl`
- Project membership: inferred from `session_meta.payload.cwd`

## Core Domain Model

### ProjectDescriptor

- `folder`: absolute path
- `threadCount`: number
- `providers`: `claude[]`, `codex[]`, or both
- `updatedAt`: ISO timestamp

### ThreadRecord

- `id`: `${provider}:${sessionId}`
- `provider`: `claude | codex`
- `sessionId`: string
- `cwd`: absolute path
- `filePath`: absolute path
- `title`: derived from slug, first user prompt, or filename
- `updatedAt`: ISO timestamp
- `summary`: `ThreadSummary`

### ThreadSummary

- `mode`: `full | incremental`
- `lastSummarizedAt`: ISO timestamp
- `incrementalMessageCount`: number
- `entryCount`: number
- `keyDecisions`: string[]
- `designChanges`: string[]
- `events`: `ThreadEvent[]`
- `todoItems`: string[]
- `pendingDecisions`: string[]
- `recentHighlights`: string[]

### ThreadEvent

- `type`: `commit | test | eval | document | command | note`
- `timestamp`: ISO string
- `description`: string

## Parsing Strategy

### Metadata Scan

- Walk all candidate JSONL files.
- Read line-by-line until enough metadata is found:
  - provider
  - session id
  - cwd
  - candidate title
  - updatedAt

### Full Parse

- Read complete JSONL file.
- Convert provider-specific records into normalized `ThreadEntry[]`.
- Each `ThreadEntry` contains:
  - `timestamp`
  - `role`
  - `kind`
  - `text`
  - `commands[]`

## Summarization Heuristics

v1 uses deterministic heuristics rather than live model calls.

### Key Decisions

Capture sentences containing decision-oriented markers such as:

- `decide`
- `choose`
- `use`
- `adopt`
- `will`
- `采用`
- `决定`
- `定成`

### Design Changes

Capture implementation-oriented statements such as:

- `implement`
- `add`
- `update`
- `refactor`
- `wire`
- `create`
- `fix`
- file and API references

### Events

Infer event types from commands or textual markers.

- `commit`: `git commit`
- `test`: `pnpm test`, `npm test`, `vitest`, `pytest`, `jest`, `go test`, `cargo test`
- `eval`: `eval`, `benchmark`, `scorer`
- `document`: `README`, `docs/`, `PRD`, `spec`, `.md`

### Pending Tasks

Capture lines matching:

- `TODO`
- `next`
- `remaining`
- `need to`
- `still need`
- `待完成`
- `下一步`

### Pending Decisions

Capture lines matching:

- `?`
- `open question`
- `pending decision`
- `unclear`
- `是否`
- `要不要`
- `待决策`

## Incremental Refresh State Machine

For each thread file:

1. Read file and normalize entries.
2. Compare `entryCount` with cached count.
3. If unchanged:
   - return cached summary
4. If changed and delta count `< 10`:
   - summarize only new entries
   - merge unique items into cached summary
   - increase `incrementalMessageCount`
   - set `mode = incremental`
5. If changed and cumulative incremental count `>= 10`:
   - regenerate summary from the full entry list
   - reset `incrementalMessageCount = 0`
   - set `mode = full`

## API

### `GET /api/health`

Returns process health.

### `GET /api/projects`

Returns discovered project folders and summary metadata.

### `GET /api/threads?folder=/abs/path`

Returns all threads whose `cwd` equals or is nested under the selected folder.

## Frontend Structure

### Left Rail

- discovered project list
- manual folder input
- refresh button

### Thread Inventory

- provider badges
- checkbox to show/hide thread on board
- updated time

### Thread Board

- sortable grid using `@dnd-kit`
- one card per visible thread
- sections for summary categories and event timeline

## Test Plan

- parser test for Claude fixture
- parser test for Codex fixture
- summary classification test for decisions/events/todos
- incremental refresh test:
  - initial full summary
  - delta merge
  - full recompute after 10 incremental messages

## Risks

- Heuristic summaries can miss subtle decisions.
- Large JSONL files may become slow without future indexing.
- Claude/Codex storage formats can evolve and require parser updates.
