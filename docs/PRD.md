# Coder Supervisor PRD

## Overview

`code-supervisor` is a local-first supervisor dashboard for browsing and summarizing `Claude` and `Codex` threads that belong to a selected project folder. It reduces thread sprawl by turning raw session logs into a navigable workspace with timeline summaries, event tracking, and a draggable multi-thread board.

## Problem

Developers running multiple `Claude` and `Codex` threads inside one project lose track of:

- which thread owns which task
- what decisions have already been made
- what changed in the design over time
- whether important events such as tests, commits, evals, and docs happened
- which threads still contain unresolved work or decisions

Raw JSONL logs exist locally, but there is no unified local UI that groups them by project and continuously summarizes them.

## Goals

- Provide a local web app launched by a local service.
- Let the user select a project folder and see all matching `Claude` and `Codex` threads.
- Let the user choose which threads appear in a movable dashboard grid.
- Summarize each thread into operational categories:
  - key decisions
  - design changes
  - events (`commit`, `test`, `eval`, `document`)
  - pending tasks
  - pending decisions
- Poll every minute and update summaries incrementally.
- After 10 incremental message additions, force a full thread re-summary.

## Non-Goals

- Editing or sending messages back into Claude/Codex threads.
- Full semantic LLM summarization in v1.
- Cross-machine sync.
- Authentication or multi-user support.

## Users

- Solo developers using local `Claude` and `Codex` clients.
- Agent-heavy workflows with many parallel sessions per repository.

## User Stories

1. As a developer, I can choose a local project folder and see all known threads for it.
2. As a developer, I can open several thread panels at once and rearrange them.
3. As a developer, I can quickly understand what each thread decided, changed, and still owes.
4. As a developer, I can leave the page open and have summaries stay current without refreshing.

## Functional Requirements

### Local Service

- Starts on localhost and serves a web UI plus JSON API.
- Scans local `Claude` and `Codex` thread stores.

### Project Selection

- Show discovered project folders from thread metadata.
- Allow manual folder path entry.
- Selecting a folder filters threads by `cwd` prefix match.

### Thread Discovery

- Discover `Claude` threads from `~/.claude/projects/**.jsonl`.
- Discover `Codex` threads from `~/.codex/sessions/**/*.jsonl`.
- Normalize each thread into one shared data model.

### Thread Board

- User can toggle which threads appear on the board.
- Visible thread cards render in a sortable grid.
- Ordering is client-side and persists during the session.

### Summarization

- Each thread summary must expose:
  - key decisions
  - design changes
  - events
  - pending tasks
  - pending decisions
- Summary should include recency metadata.

### Polling and Refresh

- Poll every 60 seconds.
- If thread file has no new content, return cached summary.
- If new content exists:
  - summarize only the delta
  - merge it into the cached summary
- If 10 or more new summarizable messages have accumulated since the last full summary:
  - re-summarize the entire thread

## UX Requirements

- Interface should feel like an operational control board, not a default admin table.
- Layout must work on desktop first, while remaining usable on tablet/mobile widths.
- Thread cards should emphasize chronology and status.

## Success Criteria

- Project discovery works on real local `Claude` and `Codex` thread stores.
- Thread board is interactive and draggable.
- Polling refreshes summaries without page reload.
- Test suite covers parsing and incremental summarization rules.
