---
title: >-
  Tell users to keep dev-server watchers off .shipbench/ in the scaffolded
  README and the quickstart
status: done
priority: low
tags:
  - docs
  - site
  - convention
  - dx
related:
  - >-
    keep-the-scaffolded-agents-md-accurate-after-config-edits-and-skip-the-welcome-task
created: '2026-12-22T01:14:06.144Z'
updated: '2026-12-22T01:20:15.855Z'
---

## Goal

Someone whose dev server reloads every time a task changes can find out why and fix it: from the scaffolded `.shipbench/README.md` in their repository, and from a search on shipbench.dev.

## Why

Dogfood feedback from another project. Every `task comment`, `task move`, or Board edit writes a file under `.shipbench/`, often several times a minute while an agent is working. In a Vite app with Tailwind v4, each write set off the dev server. The owner fixed it by hand with `server.watch.ignored: ["**/.shipbench/**"]` in `vite.config.ts` and `@source not "../../.shipbench"` in `index.css`. Tailwind v4's automatic source detection scans every file that isn't gitignored, `.md` included, so it is the likely main cause. Which of the two changes actually stopped the reloads hasn't been checked.

The agent suggested having `init` detect Vite or Tailwind and print a tip. Not doing that: `init` runs once, so projects that add a framework later, and projects already set up, never see the tip, and the list of watchers to detect never ends. A general line in the README and a searchable paragraph on the site reach everyone and need no upkeep.

## Scope

- **Scaffolded README.** One line in "Working with the board" in `generateReadme` ([init.ts](../../packages/core/src/init.ts)), after the Board UI's live file watching. It stays general and names two tools only as examples. Draft:

  > Files here change whenever a task does, often several times a minute while work is underway. If a dev server or build watcher reacts to those writes, exclude `.shipbench/` from it (for example Vite's `server.watch.ignored`, or `@source not` in Tailwind v4).

- **Quickstart.** A short paragraph after "`init` is non-destructive" in step 1 of [the quickstart](../../apps/site/src/content/docs/quickstart.md). It names the symptom in the words people search for (page reloads, HMR, CSS rebuilds when a task changes) and gives both snippets, then the general rule for any other watcher. Check each snippet against current Vite and Tailwind v4 documentation, including the path form `@source not` expects relative to the CSS file.
- **This board's `.shipbench/README.md`** gets the same line, by hand, the way scaffold changes reach existing projects.

## Not doing

- Detecting frameworks in `init`, or printing tips from it.
- A line in the scaffolded `.shipbench/AGENTS.md`. Agents act on that file. A watcher line there invites an agent to edit a project's build config without being asked, and the file describes operating the board, not the project's tooling.
- A standalone docs page.

## Acceptance

- `init` scaffolds the README line, and a test in `init.test.ts` covers it.
- The quickstart paragraph turns up in a site search for "vite", "tailwind", and "reload".
- Both snippets are checked against current upstream docs.
- A `shipbench` minor changeset for the scaffold change. It can go out in the same release as [the config-accuracy task](keep-the-scaffolded-agents-md-accurate-after-config-edits-and-skip-the-welcome-task.md), which also changes the scaffold.

## Task Updates

### 2026-12-22T01:18:19.638Z
Done; ready for review.

- **Scaffold:** `generateReadme` in `packages/core/src/init.ts` adds the line after the list in "Working with the board". A new test in `init.test.ts` checks the line is in the README and that neither snippet appears in AGENTS.md.
- **This board:** `.shipbench/README.md` gets the same line by hand.
- **Quickstart:** a new "If your dev server reloads when a task changes" section in step 1 gives the Tailwind snippet first and Vite's as the next fix, then the general rule. The page's `updated` date is now 2026-12-21.
- **Changeset:** `.changeset/scaffold-readme-watchers.md`, a `shipbench` minor.

Checked against upstream docs: Tailwind v4 scans every file that isn't gitignored, Markdown included, and resolves `@source not` paths relative to the stylesheet, so `src/index.css` uses `"../.shipbench"`. Vite hands `server.watch` to chokidar 3.6, which accepts globs in `ignored`, and says it applies HMR "only if needed". That is why the Quickstart puts Tailwind first and calls the Vite setting a second step. I didn't reproduce the reload in a real Vite app.

Search: the new heading and paragraph sit inside the page's `data-pagefind-body` and outside every `data-pagefind-ignore` region in the built HTML. I didn't run the Playwright search spec.

Verification: workspace tests 1227/1227, core 504/504, site 124/124, site build, `pnpm typecheck`, and `pnpm lint` all pass.
