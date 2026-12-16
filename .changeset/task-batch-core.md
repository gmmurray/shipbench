---
'@shipbench/core': minor
---

New `createTasks(adapter, config, drafts, { dryRun })` creates several tasks in one validated write and returns them with a `keys` map from each draft's `key` to its created slug. `depends_on` and `related` in a `TaskDraft` may name another draft's key or an existing slug. Any problem throws `TaskBatchError`, whose `problems` list every one found, and nothing is written. `parseTaskBatch(text)` reads the Markdown batch format `shipbench task batch` uses into drafts.

The task files go to the adapter in one `writeFiles` call. If that call fails partway, `createTasks` removes the files it wrote before rethrowing.
