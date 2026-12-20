---
'@shipbench/core': minor
'@shipbench/board': minor
---

New `@shipbench/core/handoff` subpath renders a project's handoff templates without I/O: `renderTaskHandoff(config, task)`, `renderNextHandoff(config, filters)`, `handoffQuery(filters)`, and the lower-level `renderHandoff`, `handoffPlaceholders`, and `unknownHandoffPlaceholders`. The barrel re-exports them.

`ShipbenchConfig` gains an optional `handoff` (`HandoffConfig`), which `loadConfig` always fills from `DEFAULT_HANDOFF`. `validateConfig` rejects a template that is not a string or an array of strings, and `validateProject` reports a placeholder a template's kind does not fill as the `handoff-placeholder-unknown` warning.

The board reads the templates from `getConfig()` and falls back to the defaults, so hosts need no new `BoardAPI` method. It adds "Copy handoff" to the detail view and "Next handoff" to the header toolbar.
