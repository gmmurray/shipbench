---
'shipbench': minor
---

Start a task from a template. Add Markdown files to `.shipbench/templates/`, then pick one in the board's New task dialog or run `shipbench task create "Title" --template bug`. The file's text becomes the description, and optional frontmatter sets a starting `status`, `priority`, `assignee`, or `tags`. Anything you set yourself wins.

On the board, a task created from a template opens with its description ready to edit. `shipbench task templates` lists the templates, and `shipbench validate` reports any that can't be used.

Projects without the folder see no change. The `AGENTS.md` and `README.md` that `shipbench init` writes now describe templates; existing projects can [merge in the new text](https://shipbench.dev/docs/upgrading/).
