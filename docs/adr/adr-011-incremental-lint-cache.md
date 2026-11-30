# ADR 011: Incremental lint cache

## Status

Accepted. Recorded 2026-11-29 from the project's pull-request history.

## Context

Editors, watchers, and large documentation sets lint the same unchanged files over and over. DL001 complicates skipping them: a file's results depend on the files it links to, so an unchanged file can gain a dead link when another file renames a heading.

## Decision

Ship an opt-in wrapper, `cachedLint`, exported as `markdownlint-styleguide/cache`, that caches results per file.

- **Opt-in** – Caching runs only when the caller passes `cache: { enabled: true }`. Without it, `cachedLint` is a plain `lint()` call.
- **Three hashes** – A stored result is reused only when the file's content, the rule set, and the configuration all hash the same. The configuration hash sorts object keys at every depth with a replacer function; an earlier form that passed a key list to `JSON.stringify` silently dropped nested values such as a rule's term lists.
- **Link dependencies** – When a file changes, every cached file that links to it, directly or through other files, is linted again.
- **Safe failure** – The cache is a versioned JSON file in `.markdownlint-cache/`. A missing, corrupt, or older-format cache is treated as empty, and an error while linting falls back to an uncached lint of every file.
- **No new dependency** – Hashing uses Node's built-in `crypto` module.

DL001's own in-process caches are separate: module-level maps of file existence, file content, headings, and the repository root. Nothing clears them automatically; a caller that lints repeatedly in one process calls the exported `clearCaches()` before each pass.

## Rationale

File-level caching is the smallest unit that stays correct: every rule reads whole-document context, such as DL001's heading list and NLA001's paragraph quote state, so a partial re-lint of one section could not reuse the rest. An explicit `clearCaches()` keeps a one-shot command-line run free of bookkeeping while giving long-running callers control.

## Alternatives considered

- *Re-lint only changed sections*: deferred, since every rule needs whole-document context.
- *Invalidate DL001's caches by a run ID, or clear them at the package entry point*: either adds work to every one-shot run to serve the rare long-running caller.

## Consequences

- Positive: repeated runs skip unchanged files, and a cache problem can only cost time, never correctness of the fallback lint.
- Negative / risks: the rule-set hash covers each rule's names, description, and main function source, not the helper modules it imports, so a change confined to a helper does not invalidate the cache. Delete `.markdownlint-cache/` after upgrading the package.
- Follow-ups: none.

## References

- The incremental linting section of `docs/architecture.md`
