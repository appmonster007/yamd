# Proposal

## Why

YAMD's `` ```sql `` query block is deliberately read-only and auto-runs on preview (every open/refresh re-runs it against the data file). That's correct for reads, but it means the same mechanism can never safely run `UPDATE`/`DELETE`/`INSERT`: a write tied to preview would fire just from opening a note. Users still want a quick way to save and re-run the write SQL they use often (bulk status updates, cleanups) against their CSV/JSON/SQLite data — but that needs an execution path that only ever runs from an explicit, user-initiated action, never from opening or previewing a file.

## What Changes

- A **write query** is its own file (not a `` ```sql `` fence in a note), created by `YAMD: New Write Query` (parallel to the existing `YAMD: New Query`) with a template carrying a `-- source="file.csv"` header and a placeholder write statement.
- Write-query files are **never read, rendered or executed** by preview, Build, export, or any workspace-trust-gated read path. The extension does not watch them, does not refresh them on save, and does not run them as a side effect of anything. The only way to run one is the explicit command below.
- `YAMD: Run Write Query` Quick-Picks a write-query file (scanning `.yamd/queries/` and the rest of the workspace) and, on confirmation, runs it:
  1. Resolve its `source=` file and check it's within the workspace (same scope rule as read queries).
  2. Ask for confirmation once per data file per session ("Allow YAMD to modify `applications.csv`?").
  3. Check the data file's mtime against the last time it was read; refuse and ask to reload if it changed.
  4. Apply every statement in the file in **one transaction** — all of it commits, or none of it does.
  5. For CSV/JSON: apply to an in-memory copy loaded the same way reads already do (`DataSourceStrategy.load`), then re-serialize the file. For SQLite: write to a temp copy and atomically rename over the original.
  6. Log the outcome (file, statement count, rows changed, timestamp) to a "YAMD Databases" output channel.
- The existing read-only `` ```sql `` block, `YAMD: New Query`, `YAMD: Run Query` and `YAMD: Insert Query…` are unchanged — they stay auto-run-on-preview and read-only. This change adds a structurally separate path; it does not extend or gate the existing one.

## Capabilities

### New Capabilities
- `write-queries`: the write-query file format, its confirmation/transaction/mtime safety mechanics across CSV/JSON/SQLite, the write log, and the explicit commands (`YAMD: New Write Query`, `YAMD: Run Write Query`) that are the only way to execute one.

### Modified Capabilities
None. The read-only query block's behavior, auto-refresh, and diagnostics (`Q001`–`Q004`) are unchanged.

## Impact

- `vscode-yamd/src/core/query/`: a write-query parser/validator (file format, one or more statements, no implicit read-only check — these are meant to write) and the transactional-apply logic for CSV/JSON (apply to an in-memory `DataSourceStrategy`-loaded copy, re-serialize only changed rows where the format allows it) and SQLite (temp file + atomic rename, reusing the existing read `DataSourceStrategy`).
- `vscode-yamd/src/extension/query/`: `yamd.newWriteQuery` and `yamd.runWriteQuery` commands, a per-session "allow writes" confirmation keyed by resolved file path, an mtime cache, and a "YAMD Databases" `OutputChannel`.
- `package.json`: two new commands, the output channel contribution, and `YAMD: Menu` entries.
- No changes to `vscode-yamd/src/core/query/engine.ts`'s read-only check, `queryWidget.ts`'s read path, or workspace-trust gating for reads.
