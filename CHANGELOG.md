# Changelog

## 1.2.0

YAMD stops being a separate language: notes are plain Markdown, and the extension adds widgets, callouts, Build, queries, study tools and exports on top.

### Widgets and notes
- Kanban, calendar, timeline, gallery and SQL query blocks in fenced code; each opens in a panel beside the note and edits the note in place.
- A pencil on each card opens a form for due date, owner, tags and notes; a filter box (text, `@owner`, `#tag`); overdue items in red; gallery image picker and click-to-enlarge.
- Callouts (`> [!note]`, `[!theorem]`, `[!card]`, …), numbered figures, tables and equations with `[@fig-…]` references, citations and a generated bibliography, table of contents and page breaks, all through `YAMD: Build`.

### Writing
- `YAMD: Menu`, status-bar item, welcome walkthrough, `New Note` templates and a sample note.
- Snippets, completion (fence types, files, callouts, citations, references, SQL columns) and hover on `source=`.
- Insert Callout / Figure, Table or Equation / Citation / Query, Add Card / Event / Timeline Item / Image, Turn Selection into a Widget.

### Diagrams and navigation
- Mermaid diagrams in the Markdown preview and in HTML and slide exports.
- An Outline view (headings, callouts, targets) and an Unlinked Mentions view that can turn a mention into a `[[wikilink]]`.

### Data and media
- SQL over CSV, JSON and SQLite (read-only), with table, board and chart views, snapshots, Run All Queries and optional refresh on save.
- Record audio into the note; transcribe it with a tool you choose.
- Export HTML, slides, a single Markdown file (images and query results inlined) and one widget as HTML.

### Study
- The flashcard view has a **Review** and a **Browse** tab. Review a note, a folder, a course, a tag or every note (a link above a note's first card reviews that note), and browse every card with its status, next review, interval and ease.
- Each workspace folder keeps its own `.yamd/srs.json`. Before, grades were saved to the folder of whichever note was open. Schedules saved in the wrong folder by the old behaviour are still found, and move to the right folder when the card is next graded.
- Check This Note (C003) reports two cards in a note that ask the same question, which would share one schedule, and offers to add an `^id`.
- Flashcards from `> [!card]` callouts with spaced repetition, Study This Note, deadlines, dashboard, timer, once-a-day reminders.

### Reliability
- Check This Note lists missing images and data files, dangling references and unknown citation keys beside the widget, callout and marker diagnostics.
- CI runs typecheck, tests and packaging; an integration suite drives a real VS Code window.

### Packaging
- **YAMD Studio** (`appmonster007.vscode-yamd-ext`) and **YAMD Studio Pack** (`appmonster007.yamd-pack`), an extension pack with no code that installs YAMD with Foam, SQLite3 Editor, Edit CSV, Rainbow CSV and Markdown All in One. `make release` builds both `.vsix` files.

### Removed from 0.1
`.yamd` files, the custom editor, `.ydb` databases, document variables and DOCX export. Use Foam for links and the graph.

### Removed
- Leftover 0.1 syntax that 1.2 notes could no longer reach: cloze cards and quiz mode, the `++`/`==`/`_{}`/`^` emphasis kinds, `[text]{attrs}` spans, `{…}` attribute lines, the `:::html` container, the Y601 unknown-directive warning, `.yamd` note resolution and embeds, and the `yamd`/`ydb` highlight aliases. [docs/removed-in-1.2.md](docs/removed-in-1.2.md) describes each one and what to use instead.

### Fixed
- Math in exports and Review Cards: inline `$…$` was shown as text, and `$$ … $$` on one line was not an equation. Math now follows GitHub's rules everywhere a note is read: `$…$`, `$$ … $$` on one line or on lines of their own, and ` ```math ` blocks. Check This Note (N005) reports an `^eq-…` target that isn't under an equation.
- Flashcards in HTML and slide exports showed the question as a heading and the answer uncovered. Exports, slides and Review Cards now draw a card with the same code, with the answer behind "Show answer".
- Insert Widget made timeline items with `end=`, which nothing reads, so they showed as one-day bars. Insert Widget, fence completion and the snippets now come from one template table and start with today's date.
- Check This Note (W008) reports calendar and timeline items that would be hidden: no date, a date that isn't one, or `end=` on a timeline, with a quick fix to `due=`.
- A note with no title or heading showed as `name.md` in the sidebar and dashboard.
