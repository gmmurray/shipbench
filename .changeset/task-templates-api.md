---
'@shipbench/core': minor
'@shipbench/board': minor
---

Task templates from `.shipbench/templates/`. `@shipbench/core` adds `listTaskTemplates` and `getTaskTemplate`, and `withTemplateFields` for merging a template's starting values with given ones, also exported from the browser-safe `@shipbench/core/template`. `validateProject` reports templates that can't be used.

`BoardAPI` gains an optional `listTemplates`, and `createTask` takes an optional third argument, `body`. A host that omits `listTemplates` sees no change. A host that adds it must also store `body`, or tasks created from a template lose their description.
