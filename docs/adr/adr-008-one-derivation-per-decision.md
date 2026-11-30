# ADR 008: One derivation per decision

## Status

Accepted. Recorded 2026-11-29 from the project's pull-request history.

## Context

Several defects had one shape: two pieces of code answered the same question independently and disagreed on inputs no test covered.

- NLA001 asked "is this position verbatim?" in two places, once to judge an ampersand and once to pair quotes, using different mechanisms. Each mismatch dropped a violation, and two review rounds in a row found a new instance of the same class.
- SC001's checker and fix builder each decided whether a token was a code identifier. The fix guard used the reporters' term lookup, which strips underscores, so `user_name` was unprotected when `Username` was a configured proper noun.
- An underscore inside a word was treated as emphasis before the identifier check ran, so a middle segment of `HTTP_Client_V2` became a placeholder and the check never saw the raw token.

## Decision

When two consumers need the same answer, compute it once and pass the result to both.

- **NLA001** – `collectVerbatimSpans` derives every verbatim span on a line in dependency order: code span, link destination, HTML comment, HTML tag, bracketed link text, then double-quoted string. The ampersand check and the quote pairing both read that one list, so a quote inside another span can never delimit a string.
- **SC001** – `isExemptCodeToken` answers "must this token stay as written?" for the first-word check, the later-word check, the bold-label classifier, and the fix guard. `splitTokenAffixes` is the one derivation of a token's core on the fix side. It treats an edge underscore as punctuation on purpose, to match the fix builder's own token boundaries, so it differs from `isExemptCodeToken` there.
- **Emphasis** – An underscore inside a word is never emphasis, in both the segment preserver and the fix builder, matching CommonMark.

## Rationale

Two derivations of one decision disagree silently: each is locally correct, every test passes, and the mismatch shows up only on an input nobody wrote down. Patching each disagreement as review finds it does not converge, because the next unlisted input finds the next one. A single derivation makes the disagreement impossible rather than unlikely.

## Alternatives considered

- *Patch each disagreement*: what early review rounds did. Each round found a new token shape where the two answers differed.
- *One regular expression for identifiers*: no single pattern separates `HTTP_Client` from `ABC_Def`; the decision needs a lookup of the all-caps segment in the term table.

## Consequences

- Positive: the NLA001 span logic and SC001's exemption logic can no longer drift apart between checker and fixer.
- Negative / risks: three known double derivations remain in SC001.
  - The whole-line rewrite in `toSentenceCase` and the fix guard from [ADR-007](adr-007-withhold-uncertain-autofixes.md) both decide which tokens may change. Four review rounds each found a token shape where they disagreed.
  - The checker accepts a capitalized first word after a colon, as in `## Priority 1: Critical Fixes`, but the fixer lowercases it while fixing another word on the line.
  - The fix builder and the segment preserver keep separate emphasis patterns, which agree on underscores but are not shared.
- Follow-ups: rebuild the SC001 fix so it consults the protection predicate token by token, keeps protected tokens verbatim, and sentence-cases the rest, leaving the guard as a net that never fires. `isIdentifierDefinitionLabel` still reads the built-in term table rather than the configured one; it gives the same answers today.
- Update (2026-11-30): `toSentenceCase` and the guard now both read `isProtectedToken`, and the fix keeps the later words the checker accepts as written: possessives, the pronoun `I`, and, in headings, a capitalized word after the first colon, dash, or ampersand, counting one hidden in a code span or link as the first. `isIdentifierDefinitionLabel` reads the configured term table. Still separate: the two emphasis patterns, and the checker's acceptance of any short all-caps word, of words in parentheses, and of a word after a separator in the middle of a word (`Foo:Bar`), which the fix does not mirror.

## References

- ADR-005: Shared line-scanning context helper, an earlier instance of the same principle
- ADR-007: Withhold uncertain autofixes instead of repairing them
