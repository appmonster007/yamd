# Tasks

## 1. Core: write-query parsing and transactional apply

- [x] 1.1 Implement `src/core/query/writeEngine.ts`: split a write-query file's body (after the `-- source="file"` header line) into statements with `db.iterateStatements`, reusing the keyword scan from `readOnlyProblem` to block `ATTACH`/`DETACH`/`PRAGMA`/`VACUUM`/`load_extension` (but not to require read-only); verify with tests that a plain multi-statement `UPDATE`/`DELETE` file parses and that an `ATTACH` is refused with a problem result
- [x] 1.2 Implement `applyWrite(db, statements)`: run every statement inside `BEGIN`/`COMMIT`, `ROLLBACK` on the first error, returning rows-changed or the error; verify with tests for an all-succeed run and a run where a later statement fails, asserting the earlier statements' effects are rolled back too
- [x] 1.3 Implement the header parser for a write-query file's `-- source="file"` first line (reusing the existing attribute-comment grammar), reporting a clear problem when it's missing or malformed; verify with tests for a present, missing and malformed header

## 2. Core: per-backend write-back

- [x] 2.1 Implement CSV/JSON write-back: after `applyWrite` commits, serialize the in-memory table's current rows back to the source format and return the new file bytes; verify with tests that an `UPDATE`/`DELETE`/`INSERT` round-trips through CSV and through JSON (array and `{ rows: [...] }` forms)
- [x] 2.2 Implement SQLite write-back: `db.export()` to bytes, written by the caller to a temp file next to the original and renamed over it; verify with a test that the exported bytes reopen as a valid SQLite database with the write applied (and, found along the way, that the loader used for this must skip `loadSqlite`'s `PRAGMA query_only = ON` — see `loadForWrite` and design.md §2)
- [x] 2.3 Implement the mtime staleness check (`Map<path, mtimeMs>` compared against `fs.stat` before applying); verify with a test that a changed mtime refuses the write with a "reload" problem and an unchanged one proceeds

## 3. Extension: commands, confirmation, logging

- [x] 3.1 Implement `yamd.newWriteQuery` in `src/extension/query/` (`writeQueryCommands.ts`): prompts for a name, creates `.yamd/queries/<slug>.sql` (never overwriting, same suffixing as `yamd.newQuery`), inserts the `-- source="${1:data.csv}"` + placeholder-statement snippet, and opens it; verified by hand that running it twice with the same name creates `<slug>-2.sql`
- [x] 3.2 Implement the per-session confirmation (`Set<string>` of confirmed resolved paths) and the "YAMD Databases" output channel (one line per committed write: file, statement count, timestamp); the confirmation/skip-on-repeat logic is exercised by hand (it needs a real modal dialog, which this project's `node:test` suite can't drive — see note on 3.3)
- [x] 3.3 Implement `yamd.runWriteQuery`: workspace-trust check, folder-scope check using a stricter, symlink-resolving containment check than the read path (found while implementing — see design.md note below), Quick Pick over `vscode.workspace.findFiles('**/*.sql')` with `.yamd/queries/` entries listed first, then confirmation → staleness check → parse → `applyWrite` → write-back → log, surfacing any refusal as an error message. Deviation from the task's verification: this project has no automated harness for VS Code's modal dialogs or Quick Pick (its `node:test` suite is vscode-free; its VS Code-extension-host integration suite only checks command registration and non-interactive flows) — so the untrusted-workspace refusal, the out-of-scope refusal and the confirmation/staleness gating are verified by hand, while the underlying parse/apply/write-back logic they call has full automated coverage in `test/query.test.ts` (task 1-2 tests)
- [x] 3.4 Wire a direct "run this file" entry point via a `CodeLens` (`WriteQueryLensProvider`, registered on `{ language: 'sql' }`) that shows "Run Write Query" above a file's `-- source=...` header line and calls the same `yamd.runWriteQuery` command with the file's URI; verified by hand that it runs the same path as 3.3

## 4. Docs, commands and menu

- [x] 4.1 Add `yamd.newWriteQuery` and `yamd.runWriteQuery` to `package.json` (`contributes.commands`), and add both to the "Widgets and data" group in `src/core/onboarding/menu.ts`; verified the menu entries' commands and labels, and that `test/onboarding.test.ts` still passes
- [x] 4.2 Update `vscode-yamd/README.md` (new "Write queries" subsection) and `yamd-1.2.0-spec.md` (new decision D81, referenced from §11 Data widgets) with the write-query file format, the isolation guarantee, and the two commands, making clear the existing `` ```sql `` block and its commands are unchanged; verified both sections name `YAMD: New Write Query` and `YAMD: Run Write Query` and state the no-auto-run guarantee
- [x] 4.3 Add a fixture under `examples/03-queries/.yamd/queries/close-stale-bugs.sql` (targeting the existing `bugs.csv` fixture) and a "Write queries" section in `queries.md` demonstrating the feature end to end; verified end to end with a one-off script driving `parseWriteHeader`/`writeQueryProblem`/`applyWrite`/`serializeCsv` against the real fixture files (row 2 moves from `open`/30 days to `closed`), and confirmed `test/examples.test.ts` still passes with the new files present; running it through the actual `YAMD: Run Write Query` command in a live VS Code window is still a by-hand check (see note on 3.3)

## Workflow follow-up

- Archive this change with `/opsx:archive` after review.
