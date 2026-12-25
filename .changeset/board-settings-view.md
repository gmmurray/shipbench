---
'shipbench': minor
---

`shipbench board` has a **Settings** view in its header. It shows every value in `.shipbench/config.json` and whether the file sets it or it's a default. You can edit the handoff templates there, with a live preview of the text they copy, along with the project `name` and `done_display.max`. The pencil button beside "Copy handoff" and "Next handoff" opens its template.

An edit writes only that key to `config.json` and leaves the rest of the file as written. Review and commit it like any other change. Columns, priorities, and custom fields are shown but stay file-only, because task files name those values.
