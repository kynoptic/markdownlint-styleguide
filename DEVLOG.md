# Dev log

Engineering record — refactors, internal tooling, build changes, ADRs, dependency updates.

## [Unreleased]

- **The BU001 and DL001 rules read links, code, and HTML from micromark tokens.** Their line scans lost track of nested code fences, HTML blocks, and lists indented four spaces, which ADR-008's one-derivation rule now covers.
- **The lint cache records the files DL001 reads instead of parsing links itself.** Its separate regex tracker disagreed with DL001 on the extension fallback, percent-encoding, and `linkBase: "root"`, so edits to those targets went unnoticed.
- **Tests that could pass without asserting now assert unconditionally.** Rewriting them exposed four inputs that never reached the intended state and 17 filters reading result fields markdownlint never sets.
- **The release checklist releases by GitHub tag instead of `npm publish`.** The package was never on the npm registry, and consumer lockfiles pin a tag's commit, so the checklist also forbids moving a published tag.
- **The package stops shipping a test file and the validation tooling.** `package.json` `files` now excludes them; the removed root `.npmignore` listed both but had no effect, because `files` overrides it.
- **The starter `templates/package.json` installs the current release.** A test fails when its pinned tag differs from `package.json`'s version, so a release that bumps one must bump both.
- **The validation tool's config loader stops on a malformed config file.** It loaded whatever part of a truncated file parsed, so a run could silently use the wrong sources.
- **The validation tool checks repo names and clones without a shell.** A space in the working directory split the clone path, and a `..` or leading `-` in a name escaped the clone folder or read as a `gh` option.
- **Updated `cross-spawn`, `minimatch`, and `semver` to clear the CI security job.** New advisories against these dev-only packages had kept `osv-scanner` failing on `main` since early December.
- **Four rules resolve `autofixSafety` through one shared helper.** Config validation reports an invalid option and the rule falls back to the defaults, so a typo never switches the safety check off.
- **Term-table reads go through `lookupTerm`, which checks own properties only.** Bracket reads matched `Object.prototype` members, so `constructor` and `toString` read as known terms.
- **Telemetry's near-threshold band centers on the auto-fix threshold.** It stayed hard-coded at 0.5 after the threshold moved to 0.7, so its tuning advice described the wrong boundary.

## [4.1.4] - 2026-11-30

A project skill for measuring the rules on consumer repositories.

- **A project skill validates rules against consumer repositories.** It lints read-only copies with each consumer's own settings, searches for misses, and records the traps that make an empty run read as clean.

## [4.1.3] - 2026-11-30

Single-derivation rewrites behind the rule fixes, a withholding SC001 fix guard, stricter commit and PR gates, test tooling fixes, and dev dependency updates.

- **`AGENTS.md` requires hook setup in new worktrees.** A fresh worktree runs no hooks until `npm ci` generates `.husky/_`, so two commits skipped every message, secret, and private-term check.
- **The commit-msg hook scans messages for registered private terms.** The pre-commit scan covered staged files only, so a private term could still reach history through a commit message.
- **`AGENTS.md` forbids copying text from other repos and archives.** Consumer headings and personal notes reached tests and fixtures at least three times; findings are now recorded as their shape with invented examples.
- **`toSentenceCase` keeps protected tokens verbatim via `isProtectedToken`.** Over nine consumer repos, 6,465 reports were unchanged and fixed lines rose from 4,155 to 5,601. Fix-changed words the checker accepts fell from 574 to 360.
- **The SC001 fixer mirrors three checker allowances.** Possessives, the pronoun `I`, and a capitalized word after a heading's first colon, dash, or ampersand; the wider short-all-caps allowance is not mirrored, since it would keep a title-cased "A".
- **`isIdentifierDefinitionLabel` reads the configured term table.** It was the last SC001 path still reading the built-in table; no tested output changed.
- **Moved `babel-plugin-istanbul` to `test-exclude` 7, restoring `jest --coverage`.** Version 6 called `minimatch` and glob 7 in forms the security overrides removed; the plugin uses only calls version 7 keeps, though outside its declared range.
- **Removed the empty `.npmauditrc.json`.** npm reads no such file, so a waiver written there had no effect; `osv-scanner.toml` is the only exception file.
- **`check-commit-body.sh` rejects a blank line between two body bullets.** `git commit -m` joins each `-m` with a blank line, so a list passed as separate flags passed every bullet check while arriving spaced apart.
- **Wrote the reasoning from the pre-relaunch pull requests into the docs.** A sampled audit found about half the archived decisions missing from the docs; each added claim was checked by running the rules on invented examples.
- **ADR-007: Withhold uncertain autofixes instead of repairing them** — see `docs/adr/adr-007-withhold-uncertain-autofixes.md`
- **ADR-008: One derivation per decision** — see `docs/adr/adr-008-one-derivation-per-decision.md`
- **ADR-009: No advisory findings through the violation channel** — see `docs/adr/adr-009-no-advisory-findings.md`
- **ADR-010: Precision over recall in rule heuristics** — see `docs/adr/adr-010-precision-over-recall.md`
- **ADR-011: Incremental lint cache** — see `docs/adr/adr-011-incremental-lint-cache.md`
- **Corrected doc claims that the code contradicted.** Among them: BU001 needs no `linkify`, `linkBase` governs plain relative links, DTC001 reads no numeric dates, and `npm audit` has no waiver file.
- **Removed Renovate in favor of manual dependency updates.** Its workflow needed a token the re-created repository lacked; GitHub vulnerability alerts and the CI security job now flag vulnerable dependencies.
- **ADR-006: Manual dependency updates with vulnerability alerts** — see `docs/adr/adr-006-manual-dependency-updates.md`
- **Batched ESLint, globals, and lint-staged updates into one lockfile regeneration.** One regeneration replaced three conflicting merges, and the security overrides survived byte-identical.
- **Most of the lockfile churn is upstream regeneration, not a chosen change.** The lint-staged update drops `listr2`, and ESLint's `file-entry-cache` bump moves `keyv` to version 5, which swaps `json-buffer` for `@keyv/serialize`.
- **The osv-scanner in CI, not `npm run security`, gates dev dependencies.** `npm run security` runs `npm audit --omit=dev`, so it cannot see `devDependencies`; osv-scanner reads the whole `package-lock.json`.
- **Cleared the dev-dependency advisories osv-scanner reported.** Direct bumps plus overrides, including a version-scoped `glob@^10.0.0` override for Jest's copies.
- **Anchored the Jest worktree exclusion to `<rootDir>/.claude/worktrees/`.** The unanchored entry also matched the worktree Jest ran from, so `npm test` and the pre-push hook found no tests there and every worktree push failed.
- **The PR checklist gate ignores checkboxes opening with an HTML comment.** Renovate's rebase box can never legitimately be checked and failed every dependency PR. Verified against Renovate only; Dependabot bodies carry no checkbox.
- **The checklist gate passes only on an explicit numeric zero.** Previously "not greater than zero" reached the success message, so a broken comparison would have reported a pass.
- **The checklist gate reports unchecked items at the author's line number.** Numbering after filtering was off by the count of filtered lines.
- **Dropped the commit-compliance section from the PR template.** Two boxes duplicated what the commit hook checks, and the "no scope" box contradicted both the hook and the repository's history.
- **`check-commit-body.sh` now enforces the `<type>: <description>` subject shape.** Its only subject rule was length, though the hook claimed Conventional Commits. Enforcement is local only: no CI job checks commit messages, so bypassed and server-side bot commits skip it.
- **Exempted eight workflow subject forms from the shape check.** Covers `Merge`, `Revert`, `Reapply`, `Squashed commit of the following:`, `fixup!`, `squash!`, `amend!`, and `initial commit`. Chosen by which commands reach the hook, such as `git merge --no-ff`; the length cap still applies.
- **Rejected commit descriptions that start with whitespace.** A rejected subject is echoed in square brackets, because a leading space is otherwise invisible.
- **The commit hook accepts the line `git cherry-pick -x` writes.** The body check rejected it as prose, blocking every conflicted `-x` cherry-pick. The match is anchored on git's exact wording and a hex object name.
- **Calibrated the subject check against every distinct commit subject.** Five fail, all predating the convention or using undefined types. Re-derive with `--branches --remotes --tags`, since `--all` adds stash subjects that never reach the hook.
- **The ELI001 rule walks the whole token tree to decide emptiness.** Any token that renders something counts as content and HTML comments do not; a whitespace check failed because comment-marked empty items parse as `htmlFlow` blocks.
- **The ELI001 rule `--fix` deletes only a line holding just the marker.** That is the only deletion that cannot remove content or expose a comment body.
- **`headingToAnchor` now mirrors `github-slugger` whitespace handling.** It drops every whitespace character except U+0020, then maps each space to one hyphen. Two old test expectations were corrected against the real library's output.
- **The DL001 rule still counts headings inside code blocks.** Skipping them needs fence detection, and the shared `isInFencedCode` helper misfires on list indentation, inline triple backticks, and fences in HTML comments; fixing it would change five other rules.
- **`collectVerbatimSpans` derives NLA001's verbatim spans in one pass.** The rule previously judged ampersands and quotes from different mechanisms, and each mismatch dropped a violation. A quote inside another span cannot delimit a string.
- **Removed the `lastIndexOf` probes from `no-literal-ampersand.js`.** They asked whether an unclosed opener lay behind, not whether a position was inside a span.
- **The NLA001 rule bounds quotes with markdownlint's paragraph and setext tokens.** Three rounds of hand-built line boundaries each missed a case, the last missing setext heading text. Known gap: a link-reference-definition title wrapped across three or more lines.
- **`isCodeIdentifier` gained a segment-level check for underscore identifiers.** No single regex separates `HTTP_Client` from `ABC_Def`, so a term-table lookup on the all-caps segment decides. A looser first draft exempted ordinary prose compounds.
- **Threaded config-merged `specialCasedTerms` into the identifier exemption.** The segment check asks that table for an uppercase spelling instead of pairing the four-character `isAcronym` cap with the built-in table. `isIdentifierDefinitionLabel` is not yet threaded but agrees today.
- **Made the SC001 code-identifier exemption a single derivation.** Validators, the bold-text classifier, and the fix builder read `isExemptCodeToken`, so a fixer and a checker cannot disagree.
- **Traced underscore false positives to the emphasis pass.** It turned a middle segment, as in `HTTP_Client_V2`, into a placeholder before the identifier check saw the raw token. Intraword underscores are no longer emphasis, matching CommonMark.
- **Traced the placeholder leak to the fix builder's own markers.** A `__P_<n>__` marker inside a larger token was lowercased with its host, so the case-sensitive restore missed it.
- **The fixer offers a fix only after restoring each placeholder exactly once.** Restore now matches placeholders in any casing; a placeholder-shaped literal in the source would be restored too, so that fix is withheld.
- **Chose withholding over repair for corrupting SC001 fixes.** `isCorruptingFix` can only decline a candidate, so it cannot damage a file. Repair attempts downcased configured phrases and left a test unable to fail.
- **Made the SC001 fix guard positional.** It compares each exempt token with its source slot and rejects any fix that changes the token count.
- **Fix guard limits protected tokens to themselves or their configured casing.** Excluding configured tokens from protection, as the first version did, permitted any rewrite of them.
- **The fix guard matches configured multi-word phrases over the token stream.** The fix builder substitutes a phrase before its word loop, so the single-token lookup withheld legitimate fixes; matching tokens, not offsets, keeps punctuation from breaking alignment.
- **`splitTokenAffixes` is now the one derivation of a token's core.** The guard had used the reporters' lookup, which strips underscores, leaving `user_name` unprotected under `properNouns: ['Username']`. The base commit had the same hole.
- **`splitTokenAffixes` treats an edge underscore as an affix on purpose.** It must reproduce the fix builder's regexes exactly, so it differs from `isExemptCodeToken` there.
- **The fix guard withholds whole-line fixes recasing protected tokens.** Covers intraword underscores, paths, filenames, and mixed-case acronyms. Rewrite and guard remain two derivations that kept disagreeing; the follow-up is one `toSentenceCase` pass keeping protected tokens verbatim.
- **Retuned the autofix-corruption test's limits block after the identifier change.** `HTTP_CLIENT` is now clean, and the block's old comments wrongly credited the guard's marker half. `MAX_RETRIES` lacks an acronym segment, so it is still reported, with its fix withheld.
- **Measured the first fix guard against the base on this repository's headings.** When it landed, reports matched on every line, and the five withheld fixes were all destructive in the base.
- **Updated two `real-world-patterns` snapshots to record withheld fixes.** Reported violations are unchanged in both.
- **Compared every rule change's reports and fixes over two consumer corpora.** That caught what the test suites missed: ELI001's `--fix` on `main` deleting real content, and an SC001 revision that reopened acronym lowercasing.

---

## [4.1.2] - 2026-07-21

Percent-decodes link paths in DL001 before resolution.

- **The DL001 rule percent-decodes link paths once, right after the anchor split.** Decoding before ignore-matching, placeholder checks, and disk resolution means every downstream consumer sees the real filename.
- **`decodeLinkPath` wraps `decodeURIComponent` in a try/catch.** A bare `%` degrades to the raw path instead of throwing out of the lint pass.

---

## [4.1.1] - 2026-07-16

Detection-helper internals, dependency refresh, and release hygiene behind the BCE001 fix.

- **Replaced the BCE001 import-exclusion regex with named sets.** A roughly 100-alternative negative lookahead became `importProseObjects` plus determiner, positional, and language-name signal sets.
- **Added the `isProseImportUsage` helper with a documented decision order.** It detects noun usage of "import" from context, such as a preceding determiner or a mid-sentence proper noun.
- **Updated globals, js-yaml, and markdown-it, and refreshed the dev lockfile.** js-yaml ^4.3.0 adds upstream merge-key hardening; the GHSA-h67p-54hq-rp68 fix was already in ^4.2.0. `overrides` stay in lockstep.
- **Pointed `templates/package.json` at the `v4.1.0` tag.** Bootstrapped consumers pull the current release.
- **Widened the PR checklist gate's optional-item filter.** It also accepts `*(optional — reason)*` and `<!-- optional: reason -->` markers.
- **Corrected the swapped advisory IDs in the 4.1.0 entry.**

---

## [4.1.0] - 2026-06-30

Dependency-advisory hygiene, a preset guard, and CI cleanup behind the rule fixes.

- **Patched markdown-it and js-yaml advisories via lockfile regen and `overrides`.** The markdown-it advisory is GHSA-6v5v-wf23-fmfq and the js-yaml one GHSA-h67p-54hq-rp68. Both were transitive or dev-only, with no user-facing exposure.
- **Removed a pr-checklist-gate workflow that never ran.** The repo is GitHub-hosted, so the gate never ran and was dead config.
- **Added a regression test keeping MD013 disabled across presets.** It locks in the line-length policy against accidental re-enable.
- **Updated Prettier to 3.9.4, ESLint to 10.6.0, and lint-staged to 17.** Also ran lockfile maintenance.

---

## [4.0.4] - 2026-06-06

No engineering-only changes.

---

## [4.0.3] - 2026-06-05

No engineering-only changes.

---

## [4.0.2] - 2026-06-05

No engineering-only changes.

---

## [4.0.1] - 2026-06-05

Hardened local distribution, refreshed dependencies, and tidied debug-namespace handling.

- **Rewrote `mergeJsonSettings` on `jsonc.modify` and `applyEdits`.** The line-splice approach never added a trailing comma after the template's last property, so a key after the `markdownlint.config` block produced invalid JSON.
- **Exported `mergeJsonSettings` and `usesPnpm` for direct unit coverage.** The merge and install-routing logic previously had only subprocess tests.
- **Pointed the bootstrap template dependency at the `github:` tag.** A relative `file:` path resolves only when the consumer sits beside this repo, which broke CI and fresh clones.
- **Sentence-case logging now uses the shared `debug.enabled` flag.** The exact-string `DEBUG` check is gone, so the documented namespace and wildcard `DEBUG` values work consistently.
- **Documented the `MD060` choice and the `safeWords` and `unsafeWords` mechanics.**
- **Batched five Renovate updates into one tested commit.** The batch covered eslint, jest, globals, markdown-it, and js-yaml, avoiding five conflicting lockfile merges.

---

## [4.0.0] - 2026-06-01

Package rename to `markdownlint-styleguide`.

- **Renamed the package to describe what it enforces.** It is a developer-documentation style guide, distinct from base markdownlint's syntax rules.
- **Shortened the CLI bin to `mdsg`.** "Lint" already lives in the package name, so the command carries only the distinguishing part.
- **Cut over to the new names with no compatibility aliases.** GitHub-only distribution and a sole consumer made the deprecation-shim cost outweigh its benefit.
- **Added `package.json` keywords for npm discoverability.** `markdownlint-rule` is the ecosystem's discovery tag, not the package name.

---

## [3.0.2] - 2026-05-30

Root-cause fix and regression coverage for the BCE001 non-ASCII flag false positive.

- **Backtick checks skip flag matches followed by a letter or combining mark.** ASCII word boundaries truncated hyphenated words like `-pəl` and flagged the `-p` fragment.
- **The match-remainder check now handles astral-plane letters.** It tests for surrogate-pair letters so supplementary-plane characters are covered.
- **Added feature tests for schwa, diaeresis, bold-adjacent, and astral-plane cases.**
- **Stabilized the flaky multi-file caching benchmark.**

---

## [3.0.1] - 2026-05-30

Root-cause fix and regression coverage for the sentence-case contraction false positive.

- **Anchored single-quote preservation in `preserveSegments` to word boundaries.** Bare contraction apostrophes were paired as quote delimiters, preserving the span between them and mangling the first word.
- **Added feature tests for contractions, possessives, and single-quoted phrases.** The phrase cases include ones with interior contractions.

---

## [3.0.0] - 2026-05-30

Shared line-scanning context, autofix confidence scoring, and tooling consolidation.

- **ADR-005: Shared line-scanning context helper** — see `docs/adr/adr-005-shared-line-scanning-context.md`
- **Added the `autofix-confidence.js` confidence-scoring module.** The same change split `autofix-safety.js` into focused modules.
- **Removed the `rule-helpers.js` facade.** Callers now use the named utilities directly.
- **Retired the config-docs generator and the `docs:config` script.** `docs/configuration.md` is hand-maintained.
- **Added a false-positive regression corpus and a docs-consistency guard test.**
- **Added a PR checklist gate workflow.** It targeted both CI platforms.
- **Updated `.nvmrc` to 24.**
- **CI now installs with `npm ci` and enforces the Markdown lint gate.**
- **Disabled the Renovate dependency dashboard.**
- **Scrubbed consumer-specific identity strings from fixtures and tests.**
- **Updated ESLint, Prettier, and minimatch, and regenerated the lockfile to v3.**

---

## [2.9.0] - 2026-03-17

Module decomposition and dependency updates.

- **Split detection helpers and error messages out of `backtick-code-elements.js`.** The file exceeded the 500-line threshold set by ADR-004.
- **Extracted bold-text classifier and word validators from `case-classifier.js`.** The split was for testability.
- **Memoized `specialCasedTerms` construction in BCE001.** It avoids a rebuild on every invocation.
- **Added a Husky `commit-msg` hook and body-format checker.** They enforce conventional commit style locally.
- **Updated `.nvmrc` from 14 to 20 to match the engine requirement.**
- **Updated ESLint, Jest, lint-staged, and globals.**

---

## [2.8.0] - 2026-02-22

Security dependency update.

- **Resolved a minimatch ReDoS vulnerability in dev dependencies.**

---

## [2.7.0] - 2026-02-20

Internal modules, tests, and contributor docs behind the 2.7.0 features.

- **Added an internal `config-validation.js` module for rule configuration.** It has no public API.
- **Added tests for the release's features and the config-docs generator.**
- **Added a contributor guide to rule authoring and extension.**
- **Added a reference for advanced configuration options.**
- **Streamlined `AGENTS.md` by moving its content into dedicated docs.**

---

## [2.6.0] - 2026-02-11

ESLint flat config migration and dependency updates.

- **Migrated ESLint from `.eslintrc.json` to flat config.** ESLint v9's deprecation of the old format forced the move.
- **Updated dependencies through Renovate.**

---

## [2.5.0] - 2026-01-26

Dependency upgrades.

- **Upgraded to Jest 30 and markdownlint 0.40.**

---

## [2.4.0] - 2025-01-25

Moved Claude configuration out of the repo and added validation tooling and tests.

- **Removed the repo-level `.claude/` directory.** Agents, commands, skills, and settings moved to user-level configuration to avoid coupling project-specific tools to the repo.
- **Added test suites for the new identifier detection.**
- **Added false-positive audit tests from external repo validation passes.**
- **Added `analyze-violations.mjs` and `batch-validate.mjs` scripts.**
- **Updated dependencies through Renovate.**

---

## [2.3.0] - 2025-12-09

Native ESM migration, Renovate setup, rule helpers, and performance tests.

- **ADR-002: Native ESM distribution without Babel transpilation** — see `docs/adr/adr-002-native-esm-distribution.md`
- **Dropped the Babel pipeline to ship native ES modules from `src/`.** Removing the Babel `devDependencies` reduced build complexity.
- **ADR-003: Automated dependency updates with Renovate** — see `docs/adr/adr-003-automated-dependency-updates.md`
- **Added Renovate for weekly dependency updates and security patches.** The configuration names the repository to scan explicitly, which resolved a configuration issue.
- **Documented the dependency management workflow.**
- **Added rule authoring helpers in `rule-helpers.js` to cut boilerplate.** The rule authoring guide covers the helpers.
- **Added performance tests for autofix safety, rule speed, and memory stability.**
- **Replaced a flaky performance-test timing assertion with functional validation.**
- **Updated markdownlint-cli2, glob, and Prettier to fix security vulnerabilities.**

---

## [2.2.0] - 2025-11-06

Autofix telemetry and internal validation modules.

- **Added autofix telemetry that records each decision with its confidence.** It captures heuristic contributions and supports aggregation and analysis.
- **Added internal config-loader, report-generator, and source-processor modules.**
- **Expanded unit and integration test coverage.**

---

## [2.1.0] - 2025-11-06

Unicode regex patterns and false positive documentation.

- **Added regex patterns for internationalized text validation.**
- **Documented false positive fixes from real-world repository testing.**

---

## [2.0.0] - 2025-10-30

Established the ADR system and added a postinstall build hook.

- **ADR-001: Autofix safety strategy** — see `docs/adr/adr-001-autofix-safety-strategy.md`
- **Added a postinstall hook that builds rules on git install.**

---

## [1.7.1] - 2025-10-30

Split the sentence-case rule into modules, consolidated heuristics, and expanded CI checks.

- **Consolidated shared detection heuristics into `shared-heuristics.js`.** Acronym detection, markup preservation, and code span checks had duplicate implementations; one module prevents behavioral drift.
- **Split `sentence-case-heading` into classifier, fix, and token modules.** Breaking up the monolithic rule made concurrent test execution 78% faster.
- **ADR-004: Refactoring initiative for release 1.7.0** — see `docs/adr/adr-004-refactoring-2025.md`
- **Added unit tests for autofix safety, sentence-case, and shared heuristics.**
- **Updated architecture, testing, rules, and agent handbook docs for the modules.** The testing docs now describe the multi-layered testing strategy.
- **Added `npm audit` and `osv-scanner` vulnerability scans to CI.**
- **Added issue and pull request templates for contributions.**
- **Documented the semantic label system.**
- **Added a security policy in `SECURITY.md`.**

---

## [1.7.0] - 2025-09-17

Husky hooks, build safety checks, and internal tooling.

- **Added Husky pre-commit and pre-push hooks.**
- **Added a `prepare` script that detects build artifact drift.**
- **Added an `npm validate` script to check the development environment.**
- **Network tests run only when `RUN_NETWORK_TESTS` is set.**
- **Added a release checklist with semantic versioning guidance.**
- **Updated test snapshots for resolved sentence-case false positives.**
- **Updated the project roadmap for completed tasks.**

---

## [1.6.0] - 2025-09-17

Documentation restructure, Husky integration, and project tooling.

- **Added Husky and lint-staged for pre-commit quality checks.**
- **Replaced `CONTRIBUTING.md` with the `CLAUDE.md` agent handbook.** It gives guidance to AI agent contributors.
- **Added a project roadmap of future milestones.**
- **Auto-generated the configuration documentation.**
- **Restructured the documentation and consolidated setup guides.**
- **Fixed a diagram parsing error from parentheses in node labels.**
- **Fixed diagram line breaks by replacing `\n` with `<br/>`.**

---

## [1.5.0] - 2025-06-28

Husky build automation and directory restructuring.

- **A Husky pre-commit hook compiles and stages the rules.**
- **Migrated rule files to CommonJS and reorganized the directories.**

---

## [1.4.0] - 2025-06-28

Build script and test directory reorganization.

- **Added a build script that bundles and distributes the custom rules.**
- **Moved all test files into a `features/` directory.**
- **Updated import paths and structure to match ESM conventions.**

---

## [1.3.0] - 2025-06-27

CI, documentation, and test tooling updates.

- **Updated the CI workflow.**
- **Documented test fixture conventions for contributors.**
- **Updated the roadmap for completed items.**
- **Updated the VS Code custom rules alongside the rule changes.**

---

## [1.2.0] - 2025-06-26

Internal consolidation and test infrastructure modernization.

- **Consolidated special-cased terms and markdownlint configs into shared modules.**
- **Modernized the test infrastructure.**

---

## [1.1.0] - 2025-06-06

Sentence-case simplification and test reorganization.

- **Simplified the sentence-case rule logic.**
- **Reorganized the test directory and fixture structure.**

---

## [1.0.0] - 2025-06-03

Dependency updates and documentation reorganization.

- **Updated major dependencies, including markdownlint and Jest.**
- **Reorganized the documentation structure.**

---

## [0.3.0] - 2025-06-03

Test suite migration to Jest and repository restructuring.

- **Migrated the entire test suite to Jest.**
- **Restructured the repository for organization and testability.**

---

## [0.2.2] - 2025-05-31

Feature test suite for both rules.

- **Added feature tests for backtick-code-elements and sentence-case.**
- **Expanded unit tests and extracted shared test helpers.**

---

## [0.2.1] - 2025-05-31

Test infrastructure restructured into layered directories.

- **Split tests into features, helpers, integration, and unit directories.** The flat layout made test types hard to tell apart.
- **Added fixtures for backtick-code-elements and sentence-case scenarios.**

---

## [0.2.0] - 2025-05-31

Test infrastructure setup and precompiled backtick patterns.

- **Precompiled the `backtick-code-elements` regex patterns.**
- **Added a `test-fixtures` directory for unit and manual rule testing.**
- **Moved to a Jest-based test structure with shared utilities.**

---

## [0.1.0] - 2025-05-30

Documentation structure established.

- **Organized the documentation with the Diátaxis framework.**

[unreleased]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.1.2...HEAD
[4.1.4]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.1.3...v4.1.4
[4.1.3]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.1.2...v4.1.3
[4.1.2]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.1.1...v4.1.2
[4.1.1]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.1.0...v4.1.1
[4.1.0]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.0.4...v4.1.0
[4.0.4]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.0.3...v4.0.4
[4.0.3]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.0.2...v4.0.3
[4.0.2]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.0.1...v4.0.2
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
