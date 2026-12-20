# ADR 011: Incremental lint cache

## Status

Accepted. Recorded 2026-11-29 from the project's pull-request history. Amended 2026-12-20: linked files are checked by content on every lookup, and the rule-set hash covers every package source file.

## Context

Editors, watchers, and large documentation sets lint the same unchanged files over and over. DL001 complicates skipping them: a file's results depend on the files it links to, so an unchanged file can gain a dead link when another file renames a heading.

## Decision

Ship an opt-in wrapper, `cachedLint`, exported as `markdownlint-styleguide/cache`, that caches results per file.

- **Opt-in** – Caching runs only when the caller passes `cache: { enabled: true }`. Without it, `cachedLint` is a plain `lint()` call.
- **Three hashes** – A stored result is reused only when the file's content, the rule set, and the configuration all hash the same. The rule-set hash covers every source file in the package's `src/`, the package and markdownlint versions, and each custom rule's names, description, and function source. The configuration hash sorts object keys at every depth with a replacer function; an earlier form that passed a key list to `JSON.stringify` silently dropped nested values such as a rule's term lists.
- **Link dependencies** – Each entry records the state of every file DL001 read while linting it, keyed by absolute path: its content hash, or that it is missing. A lookup whose recorded states differ from the files on disk lints the file again, so a renamed heading or deleted target surfaces however the run named its files. Only direct links count, because DL001 reads only the files a document links to.
- **Safe failure** – The cache is a versioned JSON file in `.markdownlint-cache/`, written to a temporary file and renamed into place. A missing, corrupt, or older-format cache is treated as empty, and an error while linting falls back to an uncached lint of every file.
- **No new dependency** – Hashing uses Node's built-in `crypto` module.

DL001's own in-process caches are separate. As recorded, they held file existence, file content, headings, and the repository root, and a caller that linted repeatedly in one process called the exported `clearCaches()` before each pass. Since the 2026-12-20 amendment, DL001 checks existence on every lint and reuses a file's headings only while its modification time and size match, so only the detected repository root persists for the process.

## Rationale

File-level caching is the smallest unit that stays correct: every rule reads whole-document context, such as DL001's heading list and NLA001's paragraph quote state, so a partial re-lint of one section could not reuse the rest. An explicit `clearCaches()` keeps a one-shot command-line run free of bookkeeping while giving long-running callers control.

## Alternatives considered

- *Re-lint only changed sections*: deferred, since every rule needs whole-document context.
- *Invalidate DL001's caches by a run ID, or clear them at the package entry point*: either adds work to every one-shot run to serve the rare long-running caller.

## Consequences

- Positive: repeated runs skip unchanged files, and a cache problem can only cost time, never correctness of the fallback lint.
- Negative / risks: every lookup reads and hashes the linked files, and two runs writing at once keep only the last writer's entries, which costs a re-lint, never a wrong result. A linked file edited between DL001 reading it and the lint returning is recorded in its edited state, so that one dependent can keep a stale result until it or the target changes again. A caller that supplies its own rule under DL001's name gets uncached lints, since its reads cannot be recorded.
- Follow-ups: none.

## References

- The incremental linting section of `docs/architecture.md`
