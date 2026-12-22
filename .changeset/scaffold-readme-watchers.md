---
'shipbench': minor
---

The `.shipbench/README.md` that `shipbench init` scaffolds now says that task files change often while work is underway, and that a dev server or build tool that reacts to those writes should exclude `.shipbench/`. It gives Tailwind CSS v4's `@source not` and Vite's `server.watch.ignored` as examples. If your page reloads every time a task changes, the [Quickstart](https://shipbench.dev/docs/quickstart/) has the snippets.

Existing projects keep their current file. Merge the new template in as described in [Upgrading](https://shipbench.dev/docs/upgrading/).
