---
'shipbench': minor
---

`shipbench task list` groups tasks under a heading per column with a count, as a Markdown list that also reads well pasted into a chat. With no filters, the done column shows only its count; `--status done` lists it. `--available`, `--blocked`, and `--archived` print one list in their own order.

**Breaking:** text output no longer has one `[status] title (slug)` line per task, and it leaves out slugs. Pass `--oneline` to get the previous format. `--json` is unchanged.
