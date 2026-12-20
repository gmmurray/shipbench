---
'shipbench': minor
---

The `.shipbench/AGENTS.md` that `shipbench init` scaffolds no longer lists your columns and priorities. It used to copy the default values into its Field Rules and Operations sections, so once you added a column or renamed a priority the file contradicted `config.json`. It now points agents at the config fields instead: `columns[].id`, `priority.values`, `priority.default`, `default_column`, and `done_column`. It also stops treating `in-progress` as the column that means work has started, because that is only a default column name.

The file also tells agents that a task tagged `getting-started`, like the welcome task, is onboarding for whoever set up the board. Agents shouldn't pick it up or delete it.

Existing projects keep their current file. Merge the new template in as described in [Upgrading](https://shipbench.dev/docs/upgrading/).
