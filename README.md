# code-supervisor

`code-supervisor` is a local dashboard for people who run too many `Claude` and `Codex` threads and can no longer remember which agent decided what.

It turns raw local session logs into a project-level control room:

- choose a project folder
- see every matching `Claude` and `Codex` thread
- open the threads you care about into a draggable grid
- get rolling summaries of decisions, design changes, events, todos, and open questions

If your current workflow is "20 threads, 2 terminals, 1 fading memory", this project is for you.

## Why This Exists

AI coding tools are good at going deep inside one thread. They are much worse at helping you manage ten threads across the same repo.

The usual failure mode looks like this:

- one thread explored architecture
- one thread wrote tests
- one thread fixed a bug
- one thread documented something important
- you vaguely remember all of it, but not where it happened

`code-supervisor` gives you a local-first way to recover that context without manually opening every session and scrolling forever.

## What It Does

- Scans local `Claude` and `Codex` thread storage.
- Groups threads by project folder.
- Lets you select which threads belong on the board.
- Renders selected threads in a draggable grid layout.
- Summarizes each thread into:
  - key decisions
  - design changes
  - events such as commits, tests, evals, and docs work
  - pending tasks
  - pending decisions
- Polls every minute and updates summaries incrementally.
- Rebuilds a full summary after 10 incremental messages.

## Current Status

This is an early but working open-source project.

Today it already supports:

- local web UI
- project discovery from real `Claude` and `Codex` logs
- thread inventory and draggable board
- deterministic incremental summarization
- tests for parsing and summary refresh logic

It is intentionally local-first and does not send your thread history to a hosted backend.

## Demo Flow

1. Start the app locally.
2. Pick a project folder such as `/Users/you/Projects/my-repo`.
3. Review all matching `Claude` and `Codex` threads.
4. Toggle the ones you want visible.
5. Rearrange the board and leave it open while you keep coding.

## Quick Start

### Requirements

- Node.js 20+
- `pnpm`
- local `Claude` and/or `Codex` session data on the machine

### Install

```bash
git clone https://github.com/callzhang/code-supervisor.git
cd code-supervisor
pnpm install
```

### Run In Development

```bash
pnpm dev
```

This starts:

- the API server on `http://localhost:4318`
- the Vite frontend on `http://localhost:5173`

### Production Build

```bash
pnpm build
pnpm start
```

## How It Works

`code-supervisor` currently reads from:

- `~/.claude/projects`
- `~/.codex/sessions`

It normalizes those provider-specific JSONL logs into a shared thread model, then builds summaries using deterministic heuristics. That means the app works offline and locally, without requiring an LLM call for every refresh.

The summarization pipeline tracks:

- thread metadata
- normalized messages and tool activity
- event extraction from commands and text
- cached full summaries
- incremental deltas between polling cycles

## Good Fit

`code-supervisor` is especially useful if you:

- run multiple AI coding threads per repo
- switch between `Claude` and `Codex`
- use one thread for implementation and another for testing or review
- need a project-level picture instead of a thread-level picture

## Current Limitations

- Summaries are heuristic, not model-generated.
- UI persistence is currently session-level, not durable per project.
- There is no "reply into thread" or supervisor-to-agent control loop yet.
- Storage adapters currently target local `Claude` and `Codex` formats only.

## Roadmap

- persistent board layouts per project
- timeline mode across all threads
- stronger event extraction from git/test/eval outputs
- optional LLM-backed summarization mode
- thread-to-thread supervisor workflows
- support for more coding agents and log formats

## Development

Useful commands:

- `pnpm dev`
- `pnpm test`
- `pnpm build`
- `pnpm lint`

Project docs:

- [PRD](./docs/PRD.md)
- [Technical Spec](./docs/spec.md)

## Contributing

Issues and PRs are welcome.

Good contributions include:

- parser fixes for real-world `Claude` or `Codex` session formats
- improved summary extraction quality
- better board interactions and layout persistence
- additional provider adapters
- bug reports with anonymized fixture samples

If you open a PR, include a test when you touch parsing or summarization logic.

## License

[MIT](./LICENSE)
