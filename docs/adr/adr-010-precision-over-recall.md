# ADR 010: Precision over recall in rule heuristics

## Status

Accepted. Recorded 2026-11-29 from the project's pull-request history.

## Context

The rules judge prose written by many authors, and consumers run `--fix` in commit hooks. A false positive costs a manual revert or a disabled rule; a false negative costs one missed backtick or capital.

Early measurements on consumer documents showed the cost. BCE001's path detection treated most slash-separated words as paths, with roughly two-thirds of its path reports false. SC001 checked every bold span in every list item, and bold text in the middle of a sentence produced about a third of all its reports across the consumer projects measured.

## Decision

Heuristics report only on positive evidence and accept known false negatives.

- **Positive evidence** – A slash-separated token is a path only with an extension, a known directory as its first segment, or a path prefix. A bold span is checked only when it is the first text in a `-` list item. SC001 skips headings that are code, filenames, form-field labels, or project titles.
- **Code signals win** – A prose reading applies only when nothing marks the text as code, so `import os` is still flagged while "import data from the old system" is not.
- **Narrow built-in lists** – The built-in casing dictionary holds official product and brand names and common technical acronyms. It leaves out names that are also everyday words and terms specific to one consumer project; projects add those through `acronyms`, `properNouns`, or `ignoredTerms`.
- **Paired regression tests** – Each false-positive class fixed gets a fixture that must report nothing and a true positive of the same class that must still be reported, kept in `tests/features/fp-regression-corpus.test.js`.

## Rationale

A rule that is right when it speaks keeps its place in a commit hook. Missing an occasional real path or acronym costs less than training authors to ignore or disable the rule. The paired tests stop a false-positive fix from passing by silencing the rule.

## Alternatives considered

- *Blocklists of known prose*: every new document adds entries, and the list never ends.
- *A setting for every pattern*: moves the cost of each false positive to every consumer.
- *One large negative-lookahead expression for prose imports*: replaced by a word set plus a context check, which a maintainer can read and extend.

## Consequences

- Positive: reports are trusted, and `--fix` can run unattended.
- Negative / risks: accepted false negatives include a two-segment directory outside the known list (`k8s/deployments`), an all-caps word containing a digit (`ACME2GO`), and any other ampersand on an NLA001 line that names a built-in brand such as `AT&T`.
- Follow-ups: none.

## References

- The false positive validation loop and the comparison against `main` in `docs/testing.md`
- The rule reference in `docs/rules.md`
