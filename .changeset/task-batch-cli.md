---
'shipbench': minor
---

New `shipbench task batch --file <path>` creates several tasks from one Markdown file in a single validated write. Write each task the way a task file is written: a `---` frontmatter block, then its description. Give an entry a `key`, and `depends_on` or `related` in another entry can name it before the task has a slug. The `--json` output maps each key to the slug it became.

Every entry is checked before anything is written, so one invalid entry or dependency cycle rejects the whole file, and the error lists every problem by entry and line. `--dry-run` runs the same checks without writing.

Newly scaffolded `AGENTS.md` files list the command under Operations.
