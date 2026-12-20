# ADR 007: Withhold uncertain autofixes instead of repairing them

## Status

Accepted. Recorded 2026-11-29 from the project's pull-request history.

## Context

Three rules rewrite text under `--fix`, and each had inputs where the rewrite damaged the document:

- SC001 rewrites the whole heading line. It lowercased code identifiers, paths, filenames, and acronyms, and leaked the fix builder's internal placeholder markers into headings and messages.
- NLA001 replaces `&` with "and". It rewrote ampersands inside a quotation wrapped across lines, where the quote was meant verbatim.
- ELI001 deletes empty list items. Its whole-line delete removed items whose content was a heading, blockquote, or HTML block, removed a parent marker sharing a line with an empty child, and exposed the body of a multi-line comment. Run over two consumer document sets, it deleted 1,787 lines of real content.

Consumers run `--fix` unattended in editors and commit hooks, so a damaging fix lands without review.

## Decision

A rule attaches a fix only when it can show the fix is safe. Otherwise it reports the same violation with no fix, and `--fix` leaves the line as written.

- **SC001** – After building a candidate line, `isCorruptingFix` declines it when any internal placeholder marker survives in any casing, when the token count changes, or when a protected token's position holds anything other than that token verbatim or the casing configuration requires. Protected tokens are code identifiers, words with an inner underscore, paths, filenames, and acronym-shaped tokens in mixed-case text.
- **NLA001** – No fix on a line where a straight double quote opens without closing, or on later lines of the same paragraph or setext heading text until a quote closes it.
- **ELI001** – Delete a line only when it holds nothing but the empty item's own marker and the item spans no other line.

Reports are unchanged in every case. A declined fix never reaches `createSafeFixInfo`, so autofix telemetry does not count it as applied.

## Rationale

Declining cannot damage a file; the worst outcome is a warning the author fixes by hand. A repair step can damage a file in new ways: attempts to restore protected tokens into the rewritten line downcased configured multi-word phrases and left a test unable to fail. The confidence score from ADR-001 rates how likely a term is code, not whether one particular rewrite damages its line, so it could not catch these cases.

## Alternatives considered

- *Repair the candidate*: keeps more fixes, but each repair is a second rewrite with its own failure modes, and it depends on a second derivation of what is protected.
- *Exempt the warning instead*: a cross-line quote exemption for NLA001, or exempting every built-in and configured term from SC001's acronym protection. It hides real violations; the SC001 version reopened acronym lowercasing on 313 consumer lines.
- *Lower the fix's confidence tier*: the tiers act on ADR-001's confidence score, which cannot see token-level damage.

## Consequences

- Positive: `--fix` never makes a line worse in these cases, and the warning still points the author at it.
- Negative / risks: a single protected token withholds SC001's fix for its whole line, including words that could have been fixed safely, so `## Working with ACME Data` keeps `Data` capitalized when `ACME` is a proper noun rather than an acronym. After a stray inch mark such as `12"`, NLA001 offers no fix to the end of its paragraph.
- Follow-ups: SC001's guard re-derives what the fix builder decides, so the two can disagree; [ADR-008](adr-008-one-derivation-per-decision.md) records the remaining instance and the planned single-pass fix builder.
- Update (2026-11-30): the SC001 fix builder now keeps protected tokens verbatim and fixes the rest of the line, so a protected token no longer costs the whole line its fix. The guard stays as a safety net.

## References

- ADR-001: Autofix safety strategy
- The rule reference in `docs/rules.md`, which lists each rule's withheld cases and known limits
