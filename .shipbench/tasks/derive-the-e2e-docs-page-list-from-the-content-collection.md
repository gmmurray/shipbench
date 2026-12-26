---
title: Derive the e2e docs page list from the content collection
status: done
priority: medium
tags:
  - site
  - testing
  - ci
related:
  - document-updating-scaffolded-files-after-a-shipbench-upgrade
created: '2026-12-25T16:17:09.682Z'
updated: '2026-12-26T02:43:53.536Z'
---

The e2e workflow failed on `main` in `e2e/built-output.spec.ts`, in "the Pagefind index exists and covers every docs page". The test expected 14 pages and Pagefind had indexed 15.

The cause was the hand-written `DOC_PAGES` list in that spec. Adding `src/content/docs/upgrading.md` added a 15th docs page, but the list wasn't updated. Every per-page probe that loops over `DOC_PAGES` (theme bootstrap, analytics, canonical and social tags, heading hierarchy, `data-pagefind-body` scoping) had also been skipping the new page without any error.

## Change

`DOC_PAGES` is now read from `apps/site/src/content/docs/`. The collection's glob loader turns every `**/*.md` file there into a `/docs/<path>` route, so a new page is counted against the Pagefind index and run through the per-page probes without editing the spec. A new page no longer needs a test edit. A page that is in the source tree but missing from the build now fails the probes when they read its HTML.

## Done when

- `pnpm --filter @shipbench/site test:e2e` passes, with `/docs/upgrading` among the probed routes.
- `built-output.spec.ts` has no hand-written list of docs routes.

## Task Updates

### 2026-12-25T16:17:13.118Z
Verified locally: site build plus e2e/built-output.spec.ts, 81 passed, including the /docs/upgrading probes; pnpm typecheck and biome are clean. The full Playwright suite was not rerun locally; CI's e2e run on push confirms it.

### 2026-12-26T02:32:21.264Z
Merged origin/main, which brought in f550e67 (another agent's fix adding 'docs/upgrading' to the hand-written list). That commit conflicted with this change and is superseded by it: the resolution keeps the derived list. Re-verified after the merge: site build plus e2e/built-output.spec.ts pass.
