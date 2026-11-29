---
title: Cheat sheet
---

# YAMD cheat sheet

Every item YAMD supports, with the smallest example. All samples sit in code blocks so Build and the checker ignore them. Copy one into a note.

Part 1 is syntax you type while writing. Part 2 is the bigger features: boards, calendars, timelines, galleries, queries and diagrams.

## Part 1: Writing syntax

### Tasks and deadlines

`- [ ] Hand in report {due=2026-12-01}` becomes a deadline in the dashboard and the daily reminder.

### Callouts

````markdown
> [!note] Title ^optional-id
> Body.
````

Types: `note` `tip` `warning` `danger`; study blocks `definition` `theorem` `lemma` `proof` `example` `question` `remark` `summary` `derivation`; flashcard `card`.

### Flashcards

````markdown
> [!card] What is the capital of Australia?
> Canberra.
````

Add `^id` to the question to keep its schedule through edits. Run **Review Flashcards** and pick this note, its folder, a course, a tag or all notes; **Browse Flashcards** lists every card with its next review. Each project keeps its schedule in its own `.yamd/srs.json`.

### Review marks

````markdown
Meet on <del>Tuesday</del><ins>Wednesday</ins>. Check <mark>this</mark>.
````

Accept / Reject at cursor, in a selection, or in the whole note.

### Linked notes (Foam)

````markdown
[[ideas]]  [[people/ada|Ada]]  [[ideas#Parked]]  #planning
````

Front matter `aliases: [start]` and `tags: [hub]` also work.

### Math

````markdown
Inline: $e^{i\pi} + 1 = 0$

$$ E = mc^2 $$

$$
\int_0^1 x\,dx = \tfrac{1}{2}
$$

```math
a^2 + b^2 = c^2
```
````

The three display forms are the same as on GitHub. `$5 and $10` stays text.

### Cross-references

`^id` on its own line after a figure, table or equation; prefix sets the numbering.

````markdown
![Architecture](assets/architecture.svg)

^fig-arch

$$ E = mc^2 $$

^eq-energy

See [@fig-arch] and [@eq-energy].   (Build turns these into [Figure 1](#fig-arch) links.)
````

Prefixes: `fig-`, `tbl-`, `eq-`. A table needs `Table: Caption` above it.

### Citations

````markdown
---
bibliography: refs.bib
citation-style: apa     # apa ieee chicago harvard mla
---

One key [@lamport1978]; locator [@dean2008, p. 107]; several [@a; @b].
````

### Generated regions

Between a `yamd:` open and close marker, each on its own line. Build rewrites only the inside.

````markdown
<!-- yamd:toc depth=3 -->
<!-- /yamd:toc -->

<!-- yamd:bibliography -->
<!-- /yamd:bibliography -->
````

`cards` (Study This Note) and `query:ID` (Run Query) work the same way.

### Export instructions

````markdown
<!-- yamd:pagebreak -->

<!-- yamd:attrs class=wide width=50% -->
![A picture](assets/team.svg)
````

## Part 2: Widgets, data and diagrams

### Widgets

A fenced block: `type id`. Items are list items; `{key=value}`, `#tags` and indented lines belong to the item.

````markdown
```kanban sprint
## Todo
- [ ] Write notes {due=2026-12-14 owner=ada} #docs
## Done
- [x] Kick-off
```

```calendar releases
- [ ] Beta {due=2026-12-20}
```

```timeline roadmap
## Platform
- [ ] Migrate auth {start=2026-01-19 due=2026-03-13}
```

```gallery photos
- ![The team](assets/team.svg)
```
````

Kanban: `##` headings are columns. Calendar needs `due=`. Timeline: `##` headings are lanes, items need `start=` and `due=`. Gallery can instead read a folder: `` ```gallery id=photos source="assets/" ``. Open with the link above the block. Filter box: text, `@owner`, `#tag`.

### Queries

````markdown
```sql
-- id="open-bugs" source="bugs.csv" view="table"
SELECT id, title FROM bugs WHERE status = 'open';
```
````

| `view=` | Extra attributes |
|---|---|
| `table` | none |
| `board` | `group="status"` |
| `chart` | `type="bar"` (or `line`), `x="col"`, `y="col"` |

Sources: CSV, JSON, SQLite. Run Query fills `<!-- yamd:query:open-bugs -->` … `<!-- /yamd:query:open-bugs -->`.

### Write queries

A query block can't write — it auto-runs on preview. A **write query** is a separate `.sql` file instead (never a note block), so it only ever runs when you run it:

````markdown
```text
-- source="bugs.csv"
UPDATE bugs SET status = 'closed' WHERE status = 'open' AND days_open > 14;
```
````

**New Write Query** creates one in `.yamd/queries/`. **Run Write Query** (Command Palette, or the file's CodeLens) confirms once per file per session, refuses a file that changed on disk since it was last read, and applies every statement as one transaction.

### Diagrams

````markdown
```mermaid
graph LR; A --> B
```
````

## Commands to know

| Do this | Run |
|---|---|
| See everything | **YAMD: Menu** |
| New note from template | **New Note** |
| Fill toc, bibliography, references | **Build** |
| Run queries | **Run Query** / **Run All Queries in This Note** |
| Change a data file on purpose | **New Write Query** / **Run Write Query** |
| Make cards from a note | **Study This Note** |
| Find problems | **Check This Note** |
| Share | **Export HTML** / **Slides** / **Single Markdown File** / **Widget as HTML** |
| Voice | **Record Audio and Add Link**, **Transcribe Audio** |
| Brief an AI coding assistant | **Update AGENTS.md for AI Assistants** (also live as the `yamd_list_features` tool) |

Snippets (type + Tab): `kanban` `callout` `theorem` `card` `toc` `figure`.
