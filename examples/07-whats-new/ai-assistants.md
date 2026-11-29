---
title: Briefing an AI coding assistant
---

# Briefing an AI coding assistant

An AI assistant working in a YAMD workspace doesn't have to guess the widget, query or write-query syntax. YAMD can tell it directly, two ways:

- **A written file.** The first time you open a trusted workspace with no `AGENTS.md`, YAMD offers to create one: a short summary of widgets, read-only queries, write queries, callouts and the commands behind them, written between `<!-- yamd:agents-start -->` / `<!-- yamd:agents-end -->` markers so it can update its own section without touching anything else you add to the file. Run **YAMD: Update AGENTS.md for AI Assistants** any time to refresh it, whether or not you took the original offer; `yamd.agentsFile.enabled` turns the one-time offer off (the command still works).
- **A live tool.** The same summary is also registered as a VS Code Language Model Tool, `yamd_list_features`. A chat participant that supports the Language Model Tools API — GitHub Copilot Chat, for one — can call it directly, with nothing written to disk.

Neither path changes what a note, query or write-query file actually does; both just describe it.

## Try it

1. Open a trusted workspace with no `AGENTS.md` and reload. Accept the offer, or run **YAMD: Update AGENTS.md for AI Assistants** yourself.
2. Open the generated `AGENTS.md` and check it names real commands like `yamd.newWriteQuery`.
3. Add your own notes to `AGENTS.md`, then run the command again — your notes stay; only the marked section changes.
4. In Copilot Chat (or another assistant that lists tools), ask it to use "List YAMD Features" before writing a query block.
