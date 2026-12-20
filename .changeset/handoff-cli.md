---
'shipbench': minor
---

New `shipbench task handoff <slug>` prints the text you paste when handing a task to an agent, a person, or yourself later. Without a slug it prints a handoff for finding the next task, whose `{{query}}` is a `task list --available` command narrowed by the same filter flags `task list` takes. It composes with launching an agent: `claude "$(shipbench task handoff build-api)"`. `--json` prints `{ kind, slug?, text }`.

The text comes from a new `handoff` block in `config.json`, with a `task` and a `next` template. Write how you work into them. The defaults point at `.shipbench/AGENTS.md` and the task file. A template can be an array of lines. `shipbench validate` warns about a placeholder a template does not fill.

The board copies the same text: "Copy handoff" in a task's detail view, and "Next handoff" in the header, carrying the board's search and Flagged filter.

`shipbench init` scaffolds the block in `config.json` and describes it in `README.md`.
