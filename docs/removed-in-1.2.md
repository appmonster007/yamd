# Removed in 1.2: leftover 0.1 syntax

YAMD 0.1 was a separate `.yamd` language (see [0.1/](0.1/)). YAMD 1.2 works on plain Markdown, but some 0.1 parser and renderer code stayed in the extension after the switch. Nothing in a 1.2 note could reach it, and it was not documented. This page lists what was removed in the 1.2 clean-up, what each feature did in 0.1, and what to use instead.

None of these removals change how a 1.2 note reads, builds or exports.

| Removed | 0.1 syntax | Use in 1.2 |
|---|---|---|
| [Cloze cards and quiz mode](#cloze-cards-and-quiz-mode) | `:cloze[answer]` | `> [!card] Question` callouts |
| [Extra emphasis kinds](#extra-emphasis-kinds) | `++u++`, `==h==`, `H_{2}O`, `x^2` | `<ins>`, `<mark>`, `<sub>`, `<sup>` HTML |
| [Inline spans with attributes](#inline-spans-with-attributes) | `[text]{.class key=value}` | `<span class="…">` HTML |
| [Attribute lines](#attribute-lines) | `{.wide}` or `{#id}` on its own line, `{start=5}` above a list | `<!-- yamd:attrs … -->`, `^id`, `5.` as the first item |
| [Raw HTML container](#raw-html-container) | `:::html` … `:::` | Plain HTML in the note |
| [Unknown-directive warning (Y601)](#unknown-directive-warning-y601) | `:::name`, `::name` | Callouts, widgets and `yamd:` markers |
| [Note resolution and embeds](#note-resolution-and-embeds) | `.yamd`/`.ymd` files, `![[note#Heading]]` | `.md` notes; links and backlinks through Foam |
| [`yamd` and `ydb` code-block languages](#yamd-and-ydb-code-block-languages) | ` ```yamd `, ` ```ydb ` | ` ```markdown `, ` ```yaml ` |
| [Planned `.ydb` write layer](#planned-ydb-write-layer) | `add-databases` and the database half of `add-kanban-boards` (never built) | CSV/JSON/SQLite read-only queries, the read-only `view=board`/`view=chart` query views, and companion SQLite/CSV extensions for editing |

## Cloze cards and quiz mode

**What it was.** In a 0.1 note, `:cloze[…]` hid a word or phrase. Each cloze in a paragraph became its own flashcard: the paragraph was shown with that phrase blanked, and the answer was the hidden text. Clozes in one paragraph could share a group with `{n=1}`.

```text
The :cloze[mitochondrion] is the :cloze[powerhouse] of the cell.
```

**How it worked.** The card collector made a card of kind `cloze` for each one. In the preview, **Quiz mode** rendered each cloze as a `.cloze-hidden` element, and clicking it (or pressing Enter or Space on it) toggled a `revealed` class to show the answer. The slide export ignored clicks on `.cloze` so that revealing an answer did not change slides.

**Why it went.** The 1.2 parser never produced cloze nodes, so the card kind, the click handler in the panel script and the slide-export selector were dead.

**Instead:** write a flashcard callout.

```markdown
> [!card] What is the powerhouse of the cell?
> The mitochondrion.
```

## Extra emphasis kinds

**What it was.** 0.1 added four inline styles to GFM's italic, bold and strikethrough:

| 0.1 syntax | Rendered as |
|---|---|
| `++text++` | underline (`<u>`) |
| `==text==` | highlight (`<mark>`) |
| `H_{2}O` | subscript (`<sub>`) |
| `x^2`, `x^{2}` | superscript (`<sup>`) |

`***text***` was also kept as its own "bold italic" kind.

**How it worked.** The 0.1 tokenizer recognised the markers and made emphasis nodes of kind `underline`, `highlight`, `sub`, `sup` or `boldItalic`, which the renderer turned into the tags above.

**Why it went.** The 1.2 parser only makes italic, bold and strike nodes (from GFM). The other kinds stayed in the type definitions and the renderer, but nothing could produce them. In 1.2 these markers are plain text, which matches GitHub and every other Markdown viewer.

**Instead:** use the HTML tags, which every viewer renders: `<ins>`, `<mark>`, `<sub>`, `<sup>`. `<ins>` and `<del>` also work as [review marks](../examples/01-writing/review-marks.md).

## Inline spans with attributes

**What it was.** A bracketed phrase followed by attributes became a styled span:

```text
[Warning]{color=red} [small print]{.muted}
```

A span with `ref=target-id` marked a word as a reference to another labelled element.

**How it worked.** After inline parsing, a step called `makeSpan` looked for an attribute block (`{…}`) right after a `]`, walked back to the matching `[`, and wrapped everything between them in a `span` node carrying the classes and attributes.

**Why it went.** In 1.2, prose is read as plain Markdown, where `{…}` is text. Inside widget blocks, `{key=value}` belongs to the card (`{due=… owner=…}`), so a span there was more likely a mistake than intended.

**Instead:** write `<span class="muted">small print</span>`, or style a whole element with `<!-- yamd:attrs class=muted -->`.

## Attribute lines

**What it was.** A line holding only an attribute block applied it to the block directly below:

```text
{.wide}
![The architecture](arch.svg)

{#intro}
This paragraph has the id "intro".

{start=5}
5. Five
6. Six
```

**How it worked.** A flow-level tokenizer (`yamdAttributesFlow`) matched a line of just `{…}`. The adapter held those attributes as "pending" and merged them into the next block if it started on the following line. For a list, `start=N` also set the first number.

**Why it went.** Prose in 1.2 is plain Markdown, so the construct could only be reached inside widget blocks, where it had no use.

**Instead:**
- extra attributes on the exported element: `<!-- yamd:attrs class=wide width=60% -->` on the line above
- an id for a figure, table or equation: `^fig-name` on its own line after it
- a list that starts at 5: begin it with `5.`, as in any Markdown

## Raw HTML container

**What it was.** `:::html` … `:::` held raw HTML that was rendered only in a "trusted mode", which was off by default. Otherwise it was shown as escaped source under the label "Raw HTML (not rendered: trusted mode is off)".

**How it worked.** The adapter kept the container's body unparsed, and the renderer printed it inside a `<pre>` block.

**Why it went.** 1.2 has no trusted mode. When a note is exported, any `:::` line typed in prose is escaped to text, so the container could not be reached.

**Instead:** write the HTML directly in the note. The export sanitizes it with GitHub's allow-list, as before.

## Unknown-directive warning (Y601)

**What it was.** 0.1 used `:::name` container directives and `::name` leaf directives for callouts, boards and page breaks. An unrecognised name produced the warning `Y601 Unknown directive "…"`.

**How it worked.** The adapter checked each directive name against a list of known names and recorded a diagnostic with the position of the name.

**Why it went.** In 1.2, directives exist only inside the extension: the export turns callouts, boards and `<!-- yamd:pagebreak -->` into known directives, and escapes anything else. No directive with an unknown name ever reached the check, and nothing showed its diagnostics to the user.

**Instead:** nothing is needed. Check This Note reports unknown callout types (C001) and unknown `yamd:` markers (M001).

## Note resolution and embeds

**What it was.** 0.1 notes were `.yamd` (or `.ymd`) files. Wikilinks resolved relative to the note, then from the workspace root, then by file name anywhere, then by an alias in front matter. Embeds showed another note's content in place:

```text
![[guide]]             the whole note
![[guide#Install]]     the section under a heading
![[guide#^run]]        one block marked with ^run
```

**How it worked.** `resolveNote` tried each place in turn and reported every match when a name was ambiguous (Y709). `findHeading` and `selectEmbed` cut out the requested section or block, and `relativeHref` turned the result into a link.

**Why it went.** Foam resolves wikilinks, backlinks and the graph in 1.2, and nothing in the extension called these functions. One helper that remained, `stripNoteExt`, still removed `.yamd` instead of `.md`. As a result, a note with no title in its front matter and no heading showed as `name.md` in the sidebar and dashboard. It now strips `.md`.

**Instead:** use Foam's `[[note]]`, `[[note#Heading]]` and `[[note|label]]`. There are no embeds.

## `yamd` and `ydb` code-block languages

**What it was.** Syntax highlighting treated ` ```yamd ` as Markdown and ` ```ydb ` as YAML. `.ydb` was 0.1's YAML database format.

**Why it went.** Neither file type exists in 1.2.

**Instead:** use ` ```markdown ` and ` ```yaml `.

## Planned `.ydb` write layer

**What it was.** Before the decisions in [yamd-1.2.0-spec.md](../yamd-1.2.0-spec.md) were final, two OpenSpec proposals (`openspec/changes/add-databases`, and the database-board half of `add-kanban-boards`) planned a full writable database layer: `.ydb` as a second, YAML-based database format alongside SQLite, a `::db[ref]` view directive with inline cell editing, an SQL Console with confirmed writes, and drag-and-drop database boards that wrote back through that console's write path.

**Why it went.** None of it was ever implemented — there is no `.ydb` loader, no `DatabaseService`, no SQL Console, and no `Y850`–`Y952` diagnostic in the code. The actual decision (D20, D21, D24, D25, D31) went the other way: `.ydb` is dropped with no migration, data lives in CSV/JSON/SQLite files, query blocks are read-only (`Q001`–`Q004`), and editing a data file is done in a companion extension (SQLite3 Editor, Edit CSV, Rainbow CSV), opened through an alias command. The two proposals were deleted rather than archived, since archiving implies the plan shipped.

**Instead:** a `sql` query block's `view=board` or `view=chart` (D38, `src/core/query/views.ts`) renders rows as a read-only kanban-style board or chart — grouping and visualizing, never editing. To change the data itself, open the file in its companion editor, or run write SQL in a companion SQL extension.

## Other clean-up

- Comments that pointed to 0.1 spec sections (`§6.3` and the like), the 0.1 "implicit database" model, the Crossref and Open Library lookups, document variables and old diagnostic codes (Y606, Y709) were rewritten to describe what the code does now.
- `instructionMarker`, an unused helper for writing `yamd:` markers, was removed.
- The chunked-parsing tests looked for `.yamd` example files that no longer exist, so they ran on no examples at all. They now run on every `.md` note in `examples/`.
