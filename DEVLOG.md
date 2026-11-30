# Dev log

Engineering record — refactors, internal tooling, build changes, ADRs, dependency updates.

## [Unreleased]

- Batched the three open Renovate dev-tooling updates into one lockfile regeneration rather than three conflicting merges, the way #273-#277 were handled: eslint 10.7.0 to 10.10.0, globals 17.7.0 to 17.12.0, and lint-staged 17.0.8 to 17.5.0. A fourth, prettier, was in scope when this branch was cut but Renovate merged #329 itself at 06:06 UTC while the batch was in review, so `main` already carries it and this branch does not change it.
- The lockfile delta against `main` is 9 additions, 23 removals and 11 version changes, measured by diffing every key of the `packages` map rather than reading the textual diff, with zero downgrades. 22 of the 23 removals are `listr2` and its former graph, which lint-staged 17.5.0 drops upstream. The 23rd, `json-buffer`, is not lint-staged's: eslint's `file-entry-cache` bump moves `keyv` from 4.5.4 to 5.6.0, and keyv 5 swaps `json-buffer` for `@keyv/serialize`. The 9 additions and 6 of the version changes are that same eslint cache-tree regeneration — `cacheable`, `hashery`, `hookified`, `qified` and the `@keyv`/`@cacheable` scopes — not something this branch chose.
- The security overrides survive the regeneration byte-identical, and every pinned package resolves to a single copy at or above its floor: js-yaml 4.3.2 against `^4.3.1` and 3.15.2 against the nested `^3.15.1`, brace-expansion 5.0.9, browserslist 4.28.9, minimatch 10.2.5, markdown-it 14.3.0.
- Worth knowing which gate covers this: all three are `devDependencies`, and `npm run security` runs `npm audit --omit=dev`, so it cannot see any of them and its green says nothing about this change. `npm audit --audit-level=low` over the whole tree reports 0 vulnerabilities, and CI's osv-scanner step, which reads the entire `package-lock.json` with no ignores configured, is the gate that actually covers the dev tree.
- Retuned the limits block in `tests/features/sentence-case-autofix-corruption-342-343.test.js` against #340, which landed first and moved the boundary it records. `HTTP_CLIENT`, `HTTP_Client_V2` and `EasyAntiCheat_EOS_Build` are now recognized identifiers, so `## HTTP_CLIENT` is clean outright rather than flattened to `## Http_client`, and `## Configure HTTP_CLIENT Now` is reported but withheld rather than corrupted. The two comments explaining the old mechanism were false while their tests still passed: they credited the guard's internal-marker half, and disabling that half leaves all three rows withheld, so the protection half is what holds them. `MAX_RETRIES` is the one shape left with no recognized-acronym segment, so it is the only row still flattened.
- The PR checklist gate no longer counts a bot's control checkbox as an unchecked item. Renovate ends every PR body with `- [ ] <!-- rebase-check -->If you want to rebase/retry this PR, check this box`, which requests a rebase when ticked — so it can never legitimately be checked, and the gate failed all five open dependency PRs on it. The filter matches a checkbox whose text opens with an HTML comment rather than the literal word `rebase-check`, so a future bot adopting the same convention is covered; a human checklist line never opens with a comment. Verified against all ten open PR bodies, and against a Renovate body with a genuine unchecked item appended, which still fails.
- Scope of that claim, corrected in review: it is verified against Renovate only. A sample of Dependabot PR bodies carries no checkbox at all — Dependabot offers comment commands such as `@dependabot rebase` inside a `<details>` block — so there was never anything of Dependabot's to exclude.
- The gate's success path now requires the count to be a number and to equal zero, with a final `else` that fails. Previously "not greater than zero" reached the success message, so a broken comparison would have reported a pass. The numeric guard matches whole-line, so a multi-line value cannot satisfy it on one of its lines and then die in the integer comparison.
- Unchecked items are now reported at the author's line number. The body is numbered before filtering rather than after, because `grep -n` over a filtered stream was off by the count of filtered lines and sent the reader to the wrong line.
- Dropped the "Conventional commit compliance" section from the PR template. Two of its three boxes asked a contributor to certify what `check-commit-body.sh` already checks at commit time — the 50-character subject limit and the body-line grammar — so the attestation added a step and no information. The third asked for "no scope", which contradicts both the hook, whose only line-1 check is length, and the repository's own history, where 15 of the last 25 subjects carry one. That box was declined three times in a single sprint, each with a written explanation, which is what a wrong checklist item looks like. The PR-title guidance the first box duplicated already appears in the template's own instruction comment.
- Scope of that enforcement, corrected in review: it is a local git hook and nothing else. No CI job checks commit messages — a grep across every workflow finds only the script itself — so `--no-verify`, a fresh clone or worktree whose hooks were never installed, and bot-authored commits all bypass it. Renovate commits server-side, which is why its `chore(deps):` subjects never met the hook. The deletion still stands, since an unverified self-attestation was not the missing layer, but "cannot be violated" was too strong.
- What that deletion did not cover: at the time, nothing enforced the `<type>:` prefix itself, because `check-commit-body.sh` did not check it. The claim that it did was in `.husky/commit-msg`, whose comment reads "Enforce Conventional Commits format and body style"; the script's own header says "Enforce commit message conventions" and then lists accurately what it enforces, so the misattribution was mine, not the script's. Deleting an unenforced checkbox did not change that; the entry below adds the check to the hook, which closes the gap in this same release.
- `check-commit-body.sh` now enforces the `<type>: <description>` subject shape. Its only line-1 rule was length, so `banana: do a thing`, `: leading colon only`, and bare prose all committed cleanly — while `.husky/commit-msg`, the hook that calls it, announced "Enforce Conventional Commits format and body style". The script's own header claimed no such thing; it said "Enforce commit message conventions" and listed accurately what it checked, so the gap was between the hook's description and the script's behaviour rather than a script that lied about itself. The eleven allowed types come from the shared convention; scope and a `!` breaking marker are both optional, so `feat: x`, `feat(api): x` and `feat(api)!: x` all pass while `fix:` with no description does not.
- Enforcement is local only. No CI job checks commit messages, so `--no-verify`, a clone or worktree whose hooks were never installed, and server-side bot commits all bypass this check as they bypassed the length one. Renovate commits server-side, so its `chore(deps):` subjects have never met the hook — they satisfy the convention by Renovate's own configuration, not by this gate.
- Eight subject forms are exempt, because rejecting them would break real workflows rather than enforce a convention: the `Merge`, `Squashed commit of the following:`, `Revert` and `Reapply` prefixes git writes itself; `fixup!`, `squash!` and `amend!`; and the literal `initial commit` the shared convention specifies for a new repository's first commit. What decides the list is which commands actually reach the hook, and an earlier version of this entry named the wrong ones: `git rebase -i --autosquash` and plain `git revert` invoke no `commit-msg` hook at all, so the exemption exists for `git commit --fixup`, `git commit --squash`, `git commit --fixup=amend:<rev>`, `git revert --continue` and `git merge --squash` followed by `git commit --no-edit`, each measured with a logging hook on git 2.50.1. `Reapply "<subject>"` is what git 2.43 and later writes for a revert of a revert.
- The exemption skips the subject shape check and nothing else. The 50-character cap is deliberately unchanged, so `Merge branch 'issue-180-sentence-case-false-positives'` at 54 characters and `Revert "feat: enforce the commit type prefix in the hook"` at 57 are still rejected on length — being exempt from the shape rule does not make those workflows complete unaided. The exemption is also anchored: `initial commit of the whole thing` is still rejected.
- The description must start with a non-whitespace character, so `fix:` followed by a second space, and `fix:` followed by a space and then a tab, are rejected rather than counted as a description made of whitespace. A rejected subject is echoed inside square brackets, because a leading space is part of the verdict and is otherwise invisible next to the report's own indentation.
- Accepted the provenance line `git cherry-pick -x` writes into the body, found by independent review. It carries no colon, so nothing marked it as a trailer and the pre-existing body-grammar check rejected it as prose — blocking every conflicted `git cherry-pick -x`, including one whose subject is perfectly conventional. Confirmed on git 2.50.1 with a logging hook that a clean cherry-pick invokes no `commit-msg` hook while `--continue` after a conflict does, then confirmed end to end that a conflicted `-x` cherry-pick now completes with the hook installed. The exemption is anchored on git's exact wording and a hex object name at both ends, so `(cherry picked from commit <sha>) and reworked`, `(cherry picked from branch …)`, a non-hex name and a name shorter than seven characters all still report as prose; breaking the pattern turns the accepted case red, which is what shows the new branch is doing the accepting
- Corrected the `"Merge "` exemption's stated rationale, also from review. It read as though a conflicted merge finished with `git commit` was what made the entry necessary; an everyday non-conflicted `git merge --no-ff` reaches the hook with `Merge branch 'x'` too, measured with the same logging hook, and that routine path is the actual reason
- Calibrated against every distinct commit subject reachable from branches, remotes and tags, listing subjects with the pretty format and de-duplicating with `sort -u`. The total drifts as commits land (626 when the check was written, 633 on re-derivation at `b048dab`), so the figure that matters is the failure set, which has stayed the same five: three version-only subjects from before the convention existed (`0.2.0`, `0.2.1`, `0.2.2`) and two using types the convention does not define, `config:` and `cleanup:`, both of which it would have written as `chore:`. The ref scope is part of the number, so re-derive with `--branches --remotes --tags` rather than `--all`, which also reads `refs/stash` and reports two extra distinct subjects and two extra failures; the extras are stash subjects (`On main: …`, `index on main: …`), and a stash commit never reaches a `commit-msg` hook.
- Incidental finding, not addressed and not a regression: 320 of those distinct subjects exceed the 50-character cap the same script already enforced (re-derived at `b048dab`). The limit clearly postdates most of the history, so the recorded history disagrees with the gate that now guards it.
- `no-empty-list-items.js` decides emptiness from a `CONTENT_TOKEN_TYPES` set (`content`, `listOrdered`, `listUnordered`) rather than from a single `next.type === "content"` comparison. A whitespace-based check was tried first and rejected: the fixture marks its empty items with an HTML comment, which CommonMark parses as an `htmlFlow` block, so "any non-whitespace content" swallowed exactly the cases the fixture exists to assert.
- `headingToAnchor` in `no-dead-internal-links.js` replaced its `\s+` run-collapse with a two-step pass: drop every whitespace character except U+0020 via `[^\S ]+`, then map each remaining space one-for-one. That mirrors `github-slugger`, whose strip class covers the whole JavaScript `\s` set and whose only hyphenation step is a literal-space replace. Two pre-existing test expectations encoded the old collapsing behavior and were corrected against the real library's output rather than preserved.
- `no-literal-ampersand.js` derives its verbatim spans once. `collectVerbatimSpans` returns the line's complete span list in dependency order — the three shared-context predicates, then HTML tags, then bracketed link text, then quoted strings — and both consumers read that one array through `isInVerbatimSpan`. The quote census is a stage of the same derivation rather than a second opinion, so a quote inside any other span cannot delimit a string.
- That shape replaced two rounds of patching. The rule previously answered "is this position verbatim?" twice, once for the ampersand and once per quote, from different sets of mechanisms; every mismatch silently dropped a violation. Three were reported in sequence — a quote inside a code span, then inside an HTML tag, then inside link text — plus a backslash-escaped quote. Adding a mechanism now changes one array and both consumers see it in the same call.
- The two `lastIndexOf` probes are gone. `lastIndexOf` answers "is an unclosed opener behind me?" rather than "am I inside a span," which is why an unclosed `[` used to exempt the rest of the line.
- `isCodeIdentifier` in `sentence-case/word-validators.js` gained a segment-level check rather than another entry in the `CODE_IDENTIFIER_PATTERNS` table. A single regex cannot separate `HTTP_Client` from `ABC_Def` — the two are structurally identical, an all-caps run plus a capitalized word — so the discriminator is a `casingTerms` lookup on the all-caps segment. A first draft required only "starts capitalized, contains a lowercase letter somewhere," which exempted ordinary prose compounds; the segment loop replaced it. The check reads the default `casingTerms` table rather than the config-merged terms every other decision in the module receives, which is tracked in #349.
- Made the SC001 code-identifier exemption a single derivation. `isExemptCodeToken` and `exemptCodeTokens` in `word-validators.js` wrap the existing `isCodeIdentifier` predicate with token-affix stripping; the validators, `bold-text-classifier.js`, and `fix-builder.js` all read that one answer, and the fix guard verifies it from the same list, so a fixer and a checker cannot disagree about which tokens are off limits (#342)
- Traced the placeholder leak to the fix builder's own marker mechanism, not to `preserveSegments` in `shared-heuristics.js`: `preserveSegments` emits `__PRESERVED_<n>__`, while the leaked text was `__p_0__`, the lowercased form of the fix builder's `__P_<n>__`. A marker landing inside a larger token escaped the whole-word guard, was lowercased with its host, and the case-sensitive restore regex then failed to match it (#343)
- Chose withholding over repair for both corrupting outputs. An earlier revision of this branch also held exempt identifiers out of the casing pass and re-delimited the marker with a NULL character; both were removed. The preservation pass ran ahead of the multi-word `properNouns` substitution and downcased a configured phrase (`## Triaging GitHub Issues Effectively` became `## Triaging GitHub issues effectively`), and the new marker format left the regression test watching for a token the code could no longer emit — a test structurally unable to fail. `isCorruptingFix` is now the whole mechanism: it can only ever decline a candidate, so it cannot introduce a new way to damage a file
- Made the fix guard positional. It compares each exempt token against the whitespace-token slot it occupied in the source, and rejects a fix whose token count changed at all, so a fix that moves, duplicates or absorbs an exempt token is caught alongside one that rewrites it. `configuredWordCasing` lifts the `expectedWordCasing` lookup out of the two reporting paths, so a token the configuration forces a casing on is excluded from the protected list and its fix is still offered (#342)
- Measured the branch against the base commit across the 1,338 distinct heading and bold-text lines in this repository, under both the default config and `.markdownlint-cli2.jsonc`: reports identical on every line, five fixes withheld, none newly offered, none altered, and lines whose fixed output carried an internal marker down from one to zero. All five withheld fixes were destructive in the base
- Corrected an attribution while enumerating the exemption's limits. #343 blames its emphasis-preservation pass for the `HTTP_Client_V2` false positives; dropping that pass leaves them unchanged, because the `snake_case` pattern is `/^_?[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/` and never covered a token mixing a capital with an underscore. Such a token gets no protection from the guard either, so `## HTTP_CLIENT` is still rewritten to `## Http_client`, identically to the base commit
- Closed a hole independent review found in the guard itself. `exemptCodeTokens` excluded a configured token from the protected list by asking `configuredWordCasing`, the *reporting* paths' lookup, whose fallback key strips every non-alphanumeric character including a `snake_case` identifier's own underscores. With `properNouns: ['Username']` configured it answered "configured" for `user_name`, so the guard had nothing to protect, while `toSentenceCase` — which keys on the token's core with internal characters intact — found no entry and generically rewrote the identifier to `User_name`. `splitTokenAffixes` is now the one derivation of a token's core, read by both `toSentenceCase` and the new `fixerConfiguredCasing`, so the guard asks the question the fixer answers rather than the question the reporters answer. Present on the base commit too, and missed by the base-versus-branch corpus method by construction, since both sides behaved identically (#342)
- Closed a second review finding, this one a regression rather than a corruption. The fix builder substitutes a configured multi-word phrase before its word-by-word loop runs, so `{ acronyms: ['MYCOMPONENT API'] }` turns `myComponent api` into `MYCOMPONENT API`; the guard read only the single-token lookup, where neither `mycomponent` nor `api` is a key, so it kept `myComponent` protected and withheld a legitimate fix the previous release offered. `configuredPhraseWords` matches configured phrases over the token stream rather than character offsets, so punctuation on a token cannot break the alignment.
- Replaced the guard's configured-token exclusion with an allowed-replacement list, which is strictly tighter. A protected token may now become itself or the casing the configuration forces on it and nothing else; dropping a configured token from the protected list, as the first version did, permitted any rewrite of it. Reverting to that exclusion turns exactly the one test written for it red.
- Corrected a comment that had `splitTokenAffixes` backwards. It claimed an edge underscore is not treated as an affix, contrasting with `IDENTIFIER_AFFIX_LEAD`; measured, `splitTokenAffixes('_user_name')` gives a lead of `_` and a core of `user_name` while `isExemptCodeToken('_user_name')` is true, so the two differ in the opposite direction from what the comment said. They differ on purpose — this splitter has to reproduce the fix builder's regexes exactly.
- Removed `configuredWordCasing`, which a third review pass found had no callers left. An earlier revision added it for the guard's exclusion; once the guard moved to `fixerConfiguredCasing` it became an exported function nothing reached, and the reporting paths it was named after still perform their lookup inline. The comment that pointed at it now states the reporters' normalization directly, which survives the deletion and describes behaviour rather than a symbol.
- Corrected an off-by-one in this entry: the corpus figure read 1,337 while `CHANGELOG.md`, the PR body and three separate runs of the harness all report 1,338. The count grows when this repository's own Markdown is edited, which is what stranded the older number.
- Updated two `real-world-patterns` snapshots, which now record a withheld `fixInfo` where they had recorded the destructive replacement; reported violations are unchanged in both
- Anchored the Jest worktree exclusion to `<rootDir>/.claude/worktrees/`. The unanchored `/.claude/worktrees/` entry also matched the worktree Jest was running from, so `npm test` and the pre-push hook found no tests in any checkout under `.claude/worktrees/` and every worktree push failed. From the main checkout, worker worktrees stay excluded: 0 of their test files are listed, against 380 with the entry removed.
- Cleared the 13 live dev-dependency advisories osv-scanner reported (#361) with direct bumps plus overrides: a version-scoped `glob@^10.0.0` override for jest's copies (leaving `test-exclude` its glob 7), `katex` and `smol-toml` overrides for parents that pin vulnerable ranges, and raised `minimatch` and `brace-expansion` overrides. `deepmerge` needed nothing; its advisory was withdrawn upstream. Still open and pre-existing: the unscoped `minimatch` override gives `test-exclude` a non-callable `minimatch`, so `jest --coverage` throws.
- Superseded the ELI001 `CONTENT_TOKEN_TYPES` set described above (#365). The rule now walks the whole token tree, counts any token that renders something as content, treats HTML comments as non-content, and limits `--fix` to a line that holds nothing but the empty item's marker, the only deletion that cannot remove content or expose a comment body.
- NLA001 decides where a quotation may continue from markdownlint's own `paragraph` and `setextHeadingText` tokens rather than from line heuristics (#363). Three rounds of hand-built boundaries each missed a case: blank lines only, then fences and indented code, which reset on an indented continuation line, then paragraphs only, which missed setext text. Known gap: a link-reference-definition title wrapped across three or more lines is not covered.
- DL001 heading extraction keeps counting headings inside code blocks (#364). Skipping them needed fence detection, and the shared `isInFencedCode` helper misfires on list-item indentation, inline triple backticks, and fences inside HTML comments; fixing it there would change five other rules. The maintainer accepted the limit instead.
- SC001's fix guard withholds a whole-line fix when the rewrite would recase a token with an intraword underscore, a path, a filename, or an acronym-shaped token in mixed-case text (#362). The rewrite and the guard are still two derivations of one decision, and each review round found a shape where they disagreed. The follow-up is a single pass in which `toSentenceCase` keeps protected tokens verbatim and fixes the rest of the line.
- Threaded the config-merged `specialCasedTerms` table into `isCodeIdentifier` and `isExemptCodeToken` (#349), defaulting to `casingTerms` for callers that omit it. The underscore-segment check now asks that table whether it spells the segment in uppercase, instead of pairing `isAcronym`'s four-character cap with the built-in table. Not yet threaded: `isIdentifierDefinitionLabel`, which agrees today because a label then passes through the threaded first-word path.
- Validated every rule change in this batch against `main` over two private consumer corpora of 2,894 Markdown files, with each corpus's own configuration, comparing both the reports and the `--fix` output. That comparison found what the test suites missed: ELI001's `--fix` on `main` deleting 1,787 lines of real content, and an SC001 revision that reopened acronym lowercasing on 313 lines.

---

## [4.1.2] - 2026-07-21

Percent-decode link paths in DL001 before resolution.

- Percent-decode happens once, right after the anchor split, in `no-dead-internal-links.js`. Decoding before ignore-matching, placeholder checks, and disk resolution means every downstream consumer sees the real filename; the `decodeLinkPath` helper wraps `decodeURIComponent` in a try/catch so a bare `%` degrades to the raw path instead of throwing out of the lint pass.

---

## [4.1.1] - 2026-07-16

Detection-helper internals, dependency refresh, and release hygiene behind the BCE001 fix.

- Replaced the BCE001 import exclusion regex — a ~100-alternative negative lookahead — with named `Set`s in `detection-helpers.js` (`importProseObjects` plus determiner, positional, and language-name signal sets), with the prose-vs-statement decision order documented on the new `isProseImportUsage` helper
- Updated dependencies — globals ^17.7.0, js-yaml ^4.3.0 (upstream merge-key hardening; the GHSA-h67p-54hq-rp68 fix was already in ^4.2.0), markdown-it ^14.3.0 — plus a lockfile maintenance pass confined to the dev-dependency tree, with `overrides` kept in lockstep
- Pointed `templates/package.json` at the `v4.1.0` tag so bootstrapped consumers pull the current release
- Widened the PR checklist gate's optional-item filter to also accept `*(optional — reason)*` and `<!-- optional: reason -->` markers
- Corrected the 4.1.0 entry below — the two GHSA IDs were swapped between markdown-it and js-yaml

---

## [4.1.0] - 2026-06-30

Dependency-advisory hygiene, preset guard, and CI cleanup behind the rule fixes.

- Patched the markdown-it and js-yaml advisories (GHSA-6v5v-wf23-fmfq, GHSA-h67p-54hq-rp68) via lockfile regen plus `overrides` for markdownlint-cli2 nested copies and istanbul's js-yaml — transitive/dev only, no user-facing exposure, so kept out of CHANGELOG
- Removed the pr-checklist-gate Gitea workflow — the repo is GitHub-hosted, so the Gitea-only gate never ran and was dead config
- Added a regression test asserting MD013 stays disabled across presets, locking in the line-length policy against accidental re-enable
- Updated dev tooling — prettier ^3.9.4, eslint ^10.6.0, lint-staged v17 — and ran lockfile maintenance

---

## [4.0.1] - 2026-06-05

Hardened local distribution, refreshed dependencies, and tidied debug-namespace handling.

- Rewrote `mergeJsonSettings` on `jsonc.modify`/`applyEdits` — the line-splice approach never added a trailing comma to the template's last property, so any project with a key after the `markdownlint.config` block received invalid JSON
- Routed pnpm projects to `pnpm install`; `npm install` aborts on a pnpm workspace
- Exported `mergeJsonSettings`/`usesPnpm` so the merge and install-routing logic carry direct unit coverage instead of subprocess-only tests
- Switched the bootstrap `templates/package.json` dependency from `file:../markdownlint-styleguide` to the `github:` tag — a relative `file:` path only resolves where the consumer is a sibling of this repo, breaking CI and fresh clones (#282)
- Replaced the exact-string `DEBUG` check in sentence-case logging with the shared `debug.enabled` flag, so the documented `markdownlint-styleguide*` namespace and wildcard `DEBUG` values are honored consistently
- Documented the recommended `MD060` choice and clarified the `safeWords`/`unsafeWords` confidence mechanics in `docs/configuration.md`
- Updated dev tooling — `eslint`, `jest`, `globals`, `markdown-it` — and `js-yaml`; batched the five open Renovate updates into one tested commit instead of five conflicting lockfile merges (#273-#277)

---

## [4.0.0] - 2026-06-01

Package rename to `markdownlint-styleguide`.

- Renamed from `markdownlint-trap` so the package name describes what it enforces — a developer-documentation style guide, distinct from base markdownlint's syntax rules
- CLI bin shortened to `mdsg`; "lint" already lives in the package name, so the command carries only the distinguishing part
- Hard cut with no compat aliases — github-only distribution and a sole consumer made the deprecation-shim cost outweigh its benefit
- Added `package.json` `keywords` for npm discoverability (`markdownlint-rule` is the ecosystem's discovery tag, not the package name)

---

## [3.0.2] - 2026-05-30

Root-cause fix and regression coverage for the BCE001 non-ASCII flag false positive.

- Skip a flag match when the following character is a Unicode letter or combining mark — ASCII word boundaries truncated hyphenated words like `-pəl` and flagged the `-p` fragment (#269)
- Tested the match remainder against astral-plane (surrogate-pair) letters so supplementary-plane characters are handled
- Added feature tests for schwa, diaeresis, bold-adjacent, and astral-plane cases
- Stabilized the flaky multi-file caching benchmark

---

## [3.0.1] - 2026-05-30

Root-cause fix and regression coverage for the sentence-case contraction false positive.

- Anchored single-quote preservation in `preserveSegments` to word boundaries — bare contraction apostrophes were being paired as quote delimiters, preserving the span between them and mangling the first word (#267)
- Added feature tests covering contraction first words alongside later contractions, possessives, and genuine single-quoted phrases including ones with interior contractions

---

## [3.0.0] - 2026-05-30

Shared line-scanning context, autofix confidence scoring, and tooling consolidation.

- Added `shared-context.js`, a shared line-scanning context helper used across rules — see ADR-005
- Added `autofix-confidence.js` confidence-scoring module and split `autofix-safety.js` into focused modules
- Removed the `rule-helpers.js` facade and its migration tests; callers now use the named utilities directly
- Retired the config-docs generator (`scripts/generate-config-docs.js`) and the `docs:config` script — `docs/configuration.md` is hand-maintained
- Added a false-positive regression corpus and a docs-consistency guard test
- Added a PR checklist gate workflow for Gitea and GitHub
- Updated `.nvmrc` to 24; CI installs with `npm ci` and enforces the markdown lint gate
- Disabled the Renovate dependency dashboard
- Scrubbed consumer-specific identity strings from fixtures and tests
- Dependency updates: eslint ^10.1.0, prettier ^3.8.3, minimatch ^10.2.5; regenerated lockfile to v3

---

## [2.9.0] - 2026-03-17

Module decomposition and dependency updates.

- Decomposed `backtick-code-elements.js` into `backtick/detection-helpers.js` and `backtick/error-messages.js` — file exceeded 500 LOC threshold per ADR-004
- Extracted `bold-text-classifier.js` and `word-validators.js` from `case-classifier.js` for testability
- Memoized `specialCasedTerms` construction in BCE001 to avoid per-invocation rebuilds
- Added Husky `commit-msg` hook and body-format checker to enforce conventional commit style locally
- Updated `.nvmrc` from 14 to 20 to match engine requirement
- Dependency updates: eslint ^10.0.3, jest ^30.3.0, lint-staged ^16.4.0, globals ^17.4.0

---

## [2.8.0] - 2026-02-22

Security dependency update.

- Resolved minimatch ReDoS vulnerability in dev dependencies

---

## [2.7.0] - 2026-02-20

New tests, documentation, and internal module additions for the 2.7.0 features.

- New `src/rules/config-validation.js` module for rule configuration validation (internal, no public API)
- New test files: `backtick-english-suffixes.test.js`, `no-empty-list-items.test.js`, `per-rule-autofix-safety.test.js`
- New unit tests for the `generate-config-docs` script (`tests/unit/generate-config-docs.test.js`)
- `docs/extending.md` created — rule authoring and extension guide for contributors
- `docs/advanced-configuration.md` created — comprehensive reference for advanced configuration options
- `AGENTS.md` significantly streamlined; content moved to dedicated docs

---

## [2.6.0] - 2026-02-11

ESLint flat config migration and dependency updates.

- Migrated ESLint configuration from legacy `.eslintrc.json` to flat config format (`eslint.config.js`) — forced by ESLint v9 deprecation of the old format
- Dependency updates via Renovate (`package-lock.json`)

---

## [2.5.0] - 2026-01-26

Dependency upgrades.

- Upgraded to Jest 30 and markdownlint 0.40

---

## [2.4.0] - 2025-01-25

Removed repo-level Claude configuration, new test and script additions, and dependency updates.

- Removed repo-level `.claude/` directory (agents, commands, skills, settings) — migrated to user-level Claude configuration to avoid coupling project-specific tools to the repo
- New test files for identifier detection features: `snake-case-detection.test.js`, `camel-case-detection.test.js`, `pascal-case-detection.test.js`, `sentence-case-identifiers.test.js`
- Eight false-positive audit test files added (`false-positive-audit-round{1-8}.test.js`) from external repo validation passes
- New scripts: `scripts/analyze-violations.mjs`, `scripts/batch-validate.mjs`
- Dependency updates via Renovate (`package-lock.json`)

---

## [2.3.0] - 2025-12-09

Native ESM migration, Renovate setup, performance tests, and ADRs.

- Eliminated Babel transpilation pipeline — now ships native ES modules directly from `src/`
- Removed 6 Babel-related `devDependencies`, reducing build complexity
- Rule authoring helpers added to `src/rules/rule-helpers.js` to eliminate boilerplate across rules
- Comprehensive performance test suite covering autofix safety, rule performance, and memory stability
- Automated dependency management via Renovate with weekly updates and security patch automation
- Documentation for dependency management workflow in `docs/dependency-management.md`
- ADR-002: Native ESM distribution — see `docs/adr/adr-002-native-esm-distribution.md`
- ADR-003: Automated dependency updates — see `docs/adr/adr-003-automated-dependency-updates.md`
- `docs/rule-authoring.md` updated to cover new helper utilities
- Resolved Renovate configuration issue by explicitly specifying repository to scan
- Updated dev dependencies to resolve security vulnerabilities (markdownlint-cli2, glob, prettier)
- Replaced flaky timing assertion in performance tests with functional validation

---

## [2.2.0] - 2025-11-06

Autofix telemetry system and internal validation module implementation.

- Autofix telemetry system: structured decision tracking with confidence scores and heuristic contributions
- Telemetry capture, aggregation, and analysis capabilities
- Comprehensive test coverage (401 unit tests, 309 integration tests)
- Internal validation modules: config-loader, report-generator, source-processor

---

## [2.1.0] - 2025-11-06

Unicode regex patterns and distribution script internals.

- Unicode regex patterns for internationalized text validation (`UNICODE_LETTER_REGEX`, `UNICODE_UPPERCASE_REGEX`, `UPPERCASE_WORD_REGEX`)
- Documentation for false positive fixes from real-world repository testing

---

## [2.0.0] - 2025-10-30

ADR system established and postinstall hook implementation.

- ADR-001: Autofix safety strategy — see `docs/adr/adr-001-autofix-safety-strategy.md`
- Postinstall hook implementation for automatic build on git install

---

## [1.7.1] - 2025-10-30

Major refactoring of sentence-case rule, test expansion, and CI improvements.

- Consolidated shared heuristics (acronym detection, markup preservation, code span checking) into `shared-heuristics.js` to prevent behavioral drift
- Eliminated duplicate implementations of core detection logic
- Broke down monolithic `sentence-case-heading` rule (1,111 LOC) into composable modules: `case-classifier.js` (721 LOC), `fix-builder.js` (127 LOC), `token-extraction.js` (36 LOC); 78% faster concurrent test execution
- Comprehensive unit tests for autofix safety layer (568 tests)
- Unit tests for `sentence-case-heading` internal functions (1,244 tests across 4 files)
- Unit tests for shared heuristics module (210 tests)
- Enhanced architecture documentation with module organization and testing strategy
- ADR created for 2025 refactoring work
- Updated testing documentation with multi-layered testing strategy
- Updated rules documentation to reflect shared heuristics
- Updated agent handbook (`CLAUDE.md`) with new module structure
- Automated vulnerability scanning added to CI pipeline using `npm audit` and `osv-scanner`
- GitHub issue and pull request templates for standardized contributions
- Comprehensive semantic label system documentation in `.github/LABELS.md`
- Security policy documentation added in `SECURITY.md`

---

## [1.7.0] - 2025-09-17

Husky hooks, build safety improvements, and internal tooling.

- Strengthened code quality with comprehensive Husky pre-commit and pre-push hooks
- Improved build safety with a `prepare` script that detects build artifact drift
- Updated project roadmap to reflect completed tasks
- Added network test opt-in feature using the `RUN_NETWORK_TESTS` environment variable
- Comprehensive release checklist with semantic versioning guidance
- Corrected test snapshots to reflect resolved false positives in sentence-case validation

---

## [1.6.0] - 2025-09-17

Documentation restructure, Husky integration, and project tooling setup.

- Husky and lint-staged for automated pre-commit quality checks
- Comprehensive agent handbook (`CLAUDE.md`) for AI development assistance
- Project roadmap outlining future development milestones
- Auto-generated configuration documentation
- Restructured all documentation for improved clarity and consolidated setup guides
- Replaced `CONTRIBUTING.md` with `CLAUDE.md` to provide guidance for AI agent contributors

---

## [1.5.0] - 2025-06-28

Build automation with Husky pre-commit hook and directory restructuring.

- Automated rule compilation and staging with a new Husky pre-commit hook
- Migrated rule files to CommonJS and reorganized the project's directory structure

---

## [1.4.0] - 2025-06-28

Build script and test directory reorganization.

- Build script to automate the bundling and distribution of custom rules
- Improved project organization by moving all test files to a new `features/` directory
- Updated import paths and project structure to align with modern ESM conventions

---

## [1.3.0] - 2025-06-27

CI, documentation, and test tooling updates.

- `.github/workflows/ci.yml` updated
- `docs/explanations/test-fixtures.md` created — documents fixture conventions for contributors
- `docs/ROADMAP.md` updated to reflect completed items
- VS Code custom rules updated alongside rule changes

---

## [1.2.0] - 2025-06-26

Internal refactoring and test infrastructure modernization.

- Consolidated all special-cased terms and markdownlint configurations into shared modules for better consistency
- Modernized the test infrastructure

---

## [1.1.0] - 2025-06-06

Test directory reorganization.

- Reorganized the test directory and fixture structure for better clarity

---

## [1.0.0] - 2025-06-03

Dependency updates and documentation reorganization.

- Updated all major dependencies, including `markdownlint` and `Jest`
- Documentation structure was significantly reorganized

---

## [0.3.0] - 2025-06-03

Test suite migration to Jest and repository restructuring.

- Migrated the entire test suite to Jest
- Restructured the repository to improve organization and testability

---

## [0.2.2] - 2025-05-31

Comprehensive feature test suite established.

- New feature tests for `backtick-code-elements`: common-phrases, descriptive, filenames, proper-nouns
- New feature tests for `sentence-case`: bold-text, changelog patterns
- Unit tests expanded for both rules; shared `tests/helpers/test-helpers.js` extracted

---

## [0.2.1] - 2025-05-31

Test infrastructure restructured into layered directories.

- Test suite reorganized into `tests/features/`, `tests/helpers/`, `tests/integration/`, `tests/unit/` directories — previous flat layout made it hard to distinguish test types
- New fixtures for backtick-code-elements and sentence-case scenarios

---

## [0.2.0] - 2025-05-31

Test infrastructure setup.

- Created a `test-fixtures` directory to support unit tests and manual rule testing
- Migrated to a Jest-based test structure with shared test utilities

---

## [0.1.0] - 2025-05-30

Documentation structure established.

- Established the project documentation structure using the Diátaxis framework

[unreleased]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.1.2...HEAD
[4.1.2]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.1.1...v4.1.2
[4.1.1]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.1.0...v4.1.1
[4.1.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.0.4...v4.1.0
[4.0.1]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.0.0...v4.0.1
[4.0.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v3.0.2...v4.0.0
[3.0.2]: https://github.com/kynoptic/markdownlint-styleguide/compare/v3.0.1...v3.0.2
[3.0.1]: https://github.com/kynoptic/markdownlint-styleguide/compare/v3.0.0...v3.0.1
[3.0.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v2.9.0...v3.0.0
[2.9.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v2.8.0...v2.9.0
[2.8.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v2.7.0...v2.8.0
[2.7.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v2.6.0...v2.7.0
[2.6.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v2.5.0...v2.6.0
[2.5.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v2.4.0...v2.5.0
[2.4.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v2.3.0...v2.4.0
[2.3.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v2.2.0...v2.3.0
[2.2.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v1.7.1...v2.0.0
[1.7.1]: https://github.com/kynoptic/markdownlint-styleguide/compare/v1.7.0...v1.7.1
[1.7.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v0.3.0...v1.0.0
[0.3.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v0.2.2...v0.3.0
[0.2.2]: https://github.com/kynoptic/markdownlint-styleguide/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/kynoptic/markdownlint-styleguide/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/kynoptic/markdownlint-styleguide/releases/tag/v0.1.0
