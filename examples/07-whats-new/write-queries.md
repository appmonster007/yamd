---
title: Write queries
---

# Write queries

A `sql` block in a note is read-only on purpose: it auto-runs whenever the note is previewed, built or exported, so a write there would fire just from opening the note. A **write query** is a separate, plain `.sql` file instead — never a block in any note — so it only ever runs when you tell it to:

```text
-- source="bugs.csv"
UPDATE bugs SET status = 'closed' WHERE status = 'open' AND days_open > 14;
```

**YAMD: New Write Query** creates one, by default in `.yamd/queries/`, from a template. **YAMD: Run Write Query** (Command Palette, or the "Run Write Query" CodeLens above the file's `-- source=...` line) is the only way it runs: it asks you to confirm the first write to a file each session, refuses if the file changed on disk since it was last read, applies every statement in the file as one transaction, rewrites CSV and JSON files in full and SQLite through a temp file and atomic rename, and logs what it did to the "YAMD Databases" output channel. It's refused outright in an untrusted workspace.

A working one lives at [`.yamd/queries/close-stale-bugs.sql`](../03-queries/.yamd/queries/close-stale-bugs.sql), next to [queries.md](../03-queries/queries.md)'s `bugs.csv`.

## Try it

1. Open [queries.md](../03-queries/queries.md) and run **YAMD: Run Write Query**; pick "close-stale-bugs".
2. Confirm the write to `bugs.csv` the first time you're asked; it won't ask again this session.
3. Open `bugs.csv` and see the matching rows moved to `closed`.
4. Run **YAMD: New Write Query** to start one of your own.
