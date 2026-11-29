# Design

## Context

The read-only `` ```sql `` query block (`vscode-yamd/src/core/query/engine.ts`, `vscode-yamd/src/extension/query/queryWidget.ts`) loads a CSV/JSON/SQLite source through a `DataSourceStrategy` (one `load` implementation per kind, selected by `strategyFor(file)`) and checks every statement with `readOnlyProblem` before running it. That block lives inside a note and is re-run automatically on preview and on the data file changing — correct for reads, wrong for writes, since it means opening a note could run SQL with no explicit action from the user. See proposal.md for why this needs a separate path rather than an extension of that one.

## Goals / Non-Goals

**Goals:**
- A write only ever runs from an explicit command the user invoked, never from opening, previewing, building or exporting anything.
- Reuse the existing `DataSourceStrategy` for loading, so CSV/JSON/SQLite are handled uniformly on the write side too.
- A write-query file is also a valid, standalone file any SQL tool (a companion extension, `sqlite3` on the command line) can open and run, so nothing here is YAMD-proprietary.

**Non-Goals:**
- A query editor/console UI. Files are edited as plain text in whatever editor is open.
- Row-level, comment-preserving CSV writes (the concern that drove `.ydb`'s row-only-edit requirement, which doesn't exist). A write-query run may rewrite the whole CSV file.
- Multi-user locking beyond the existing mtime check. Out of scope, same as the read path.

## Decisions

### 1. A write-query file is a plain `.sql` file, not a `.md` note
This is the main decision the isolation requirement rests on. A `.md` note, however it's marked, always risks being picked up by some future render/Build/export path that iterates "every note" — isolation would then depend on every such path remembering to check an opt-out flag. A plain `.sql` file has no `languageId === 'markdown'`, so it is never parsed by the widget scanner, the note parser, Build or export; there is nothing to opt it out of because it was never in scope for them in the first place.

The file's first line is still `-- source="file.csv"`, the same attribute-comment convention the read-only block's first line already uses (so the format is familiar), followed by one or more plain SQL statements. Because it's just SQL with one leading comment, it opens and runs unmodified in a companion SQL extension too — a user who prefers that tool over `YAMD: Run Write Query` isn't blocked from using it.

*Alternative considered:* a `.md` note with a distinguishing fence (e.g. `` ```sql write `` or a front-matter flag). Rejected: isolation would be a convention every future code path has to honor, not a structural fact.

### 2. Execution reuses `DataSourceStrategy`'s loaders, except SQLite's read-side lock
`strategyFor(file).load(...)`'s CSV/JSON loaders are reused as-is. Its SQLite loader isn't: `loadSqlite` sets `PRAGMA query_only = ON` as the read path's defense-in-depth, which would also block a write. `writeEngine.ts` adds `loadForWrite(SQL, kind, file, bytes)`, which reuses `loadCsv`/`loadJson` unchanged but opens SQLite with a plain `new SQL.Database(bytes)` — no lock. Found while writing the write-back test for task 2.2. The write path otherwise:
1. Loads the source the same way a read does.
2. Splits the file into statements (reusing the iteration `engine.ts` already does for its single-statement check, without the single-statement restriction).
3. Rejects `ATTACH`, `DETACH`, `PRAGMA`, `VACUUM` and `load_extension` with the same scan `readOnlyProblem` already uses for keywords — a write query may write, but still may not reach outside its declared `source=` file.
4. Runs every statement inside one `BEGIN`/`COMMIT` (or `ROLLBACK` on the first error).
5. CSV/JSON: serializes the in-memory table back to the file's format and replaces the file's contents in one write. SQLite: `db.export()` to a temp file next to the original, then an atomic rename over it — the same mechanism `add-databases` designed for its (never-built) SQLite write path, legitimately reusable here because the trust model that blocked it no longer applies: this path only ever runs from an explicit command, not from a document.

### 3. Confirmation, staleness and the log are per-run-command state, not per-document
- **Confirmation**: an in-memory `Set<string>` of resolved file paths confirmed this session (VS Code extension-host lifetime). Cleared on reload — consistent with other per-session state in the extension, and acceptable because a reload is already a trust-boundary reset.
- **Staleness**: a `Map<string, { mtimeMs: number }>` recorded when a source is last read, checked before every write. A separate cache from `queryWidget.ts`'s read-side schema cache, to keep this change's surface small and avoid the read path depending on anything write-related.
- **Log**: one `vscode.OutputChannel` ("YAMD Databases"), one line per committed write (file, statement count, timestamp).

### 4. Discovery for `YAMD: Run Write Query`
`vscode.workspace.findFiles('**/*.sql')` (respecting the workspace's default excludes), with files under `.yamd/queries/` sorted first in the Quick Pick. No new storage or manifest — a write-query file's existence on disk is the whole of its "registration."

### 5. `YAMD: New Write Query`
Mirrors the already-shipped `yamd.newQuery` (creates a never-overwritten file under `.yamd/queries/`, opens it, inserts a snippet) but writes a `.sql` file with `-- source="${2:data.csv}"` and a placeholder `UPDATE`/`DELETE` statement as tab stops, instead of the read-only `` ```sql `` fence template.

### 6. The write-path scope check resolves symlinks; the read path's doesn't
The read path's `allowed()` in `queryWidget.ts` only compares `path.relative`, with no symlink resolution — a read query can be pointed through a symlink out of the workspace today. The spec's folder-scope requirement for writes promises more than that (explicitly refusing a symlink escape), so the write path's check (`inWorkspace` in `writeQueryCommands.ts`) resolves both the source file and each workspace folder with `fs.realpath` before comparing. This is a deliberate, write-only tightening, not a port of the read path's exact check — found while implementing task 3.3 and worth a second look if the read path is ever tightened to match, at which point the two could share one helper.

## Risks / Trade-offs

- [Rewriting a whole CSV/JSON file on every write loses nothing CSV/JSON had to begin with (no comments, no required row order), unlike `.ydb`] → Acceptable; documented as a non-goal above.
- [Session-only write confirmation resets on every extension reload] → Matches the precedent in the deleted `add-databases` design; a reload already resets other trust state (e.g. workspace trust re-evaluation), so this isn't a new category of reset.
- [A race between the mtime check and the write, if something else writes the same file in between] → Same residual risk accepted for the original SQLite write design; no cross-platform file lock is used. Out of scope, as for the read path.
- [`.yamd/queries/` now holds both read-only `.md` query files (from `yamd.newQuery`) and write `.sql` files (from this change) side by side] → No actual collision (different extensions, same never-overwrite-suffix rule each), but the Quick Pick for `YAMD: Run Write Query` filters to `.sql` only so the two never appear in the same picker.

## Migration Plan

1. Net-new capability; nothing existing changes behavior. The read-only `` ```sql `` block, `yamd.newQuery`, `yamd.runQuery` and `yamd.insertQuery` are untouched.
2. Land the core write-apply logic (`src/core/query/`) with tests first, then the two commands and the output channel.
3. Rollback: remove the two new commands and the write-apply module. Any `.sql` write-query files already on disk remain ordinary, valid SQL files — nothing about them depends on the extension being installed.
