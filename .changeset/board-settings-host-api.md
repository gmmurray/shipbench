---
'@shipbench/board': minor
---

The Board has a settings view, opened from a new **Settings** header button. It shows the effective config, and edits the handoff templates, `name`, and `done_display.max` when the host implements the optional `BoardAPI.updateConfig()` and isn't `readOnly`. Implement `BoardAPI.getConfigFile()` as well so each value is labeled as set in `config.json` or a default. Without it the view shows values with no source.

The "Copy handoff" and "Next handoff" controls are now button groups that include a link to their template. A test that counts header buttons will see two more.
