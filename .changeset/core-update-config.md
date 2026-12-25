---
'@shipbench/core': minor
---

New `updateConfig(adapter, changes)` writes the settings no task depends on to `config.json`: `name`, `done_display.max`, `handoff.task`, and `handoff.next`. Any other key throws `ConfigUpdateError`, as does a result that fails `validateConfig`. In either case nothing is written. The file is re-read just before the write and only the given keys change, so partial configs, unknown keys, and other hand edits are kept. It returns the resolved config and the file as written (`ConfigUpdateResult`).

New `readConfigFile(adapter)` returns `config.json` as written, before defaults merge in.

`BoardAPI` gains two optional methods: `getConfigFile()` and `updateConfig(changes)`. Existing hosts keep working without them, and the Board's settings view is read-only until a host adds `updateConfig`.
