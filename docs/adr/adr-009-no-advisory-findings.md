# ADR 009: No advisory findings through the violation channel

## Status

Accepted. Recorded 2026-11-29 from the project's pull-request history.

## Context

markdownlint has no severity levels. Every call a rule makes to `onError` is a violation, and any violation fails a CI run or a commit hook.

SC001 once reported words that read two ways, such as "Go" (the language or the verb) and "Word" (the product or the noun), with a message asking the author to review them and no fix attached. The intent was a soft hint. In practice each one was a hard failure, and the author's only way to clear it was to change correct text.

## Decision

A rule reports only what it believes is wrong, never what is merely uncertain.

- Built-in terms that read two ways, such as `go`, `word`, `swift`, `rust`, `patch`, `minor`, and `major`, pass SC001 in either casing.
- Configured `properNouns` behave the same way: the capitalized form is allowed and the lowercase common word is not flagged.
- Uncertainty lowers a fix's confidence score under ADR-001, which decides whether a fix applies automatically or goes to the needs-review report. It never decides whether a violation is reported.

## Rationale

A warning that cannot be satisfied without making the text worse trains authors to disable the rule. The needs-review report already gives an uncertain fix a place to go that does not fail a build.

## Alternatives considered

- *A violation with no fix as a soft warning*: still fails CI, because markdownlint cannot mark it advisory.
- *A configuration option listing words to warn about*: moves the same hard failure behind a setting each project has to learn.

## Consequences

- Positive: every SC001 violation is actionable, and correct text never has to change to pass.
- Negative / risks: a real casing mistake on a two-way word, such as "go" meant as the language, passes silently.
- Follow-ups: none.

## References

- ADR-001: Autofix safety strategy, which defines the confidence score; the auto-fix, needs-review, and skip tiers built on it are set by `THREE_TIER_THRESHOLDS` in `src/rules/autofix-safety.js`
