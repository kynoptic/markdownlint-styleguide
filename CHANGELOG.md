# Changelog

User-facing changes — new capabilities, behavior changes, fixes that affected usage.

## [Unreleased]

### Changed

- **The SC001 rule's `--fix` skips headings it scores as uncertain.** Such headings are still reported for you to fix by hand; lower `confidenceThreshold` in the rule's `autofixSafety` setting to fix more of them automatically.

### Fixed

- **The basic preset runs only its two custom rules.** It switches off the bare-URL, dead-link, ampersand, and empty-list-item rules that `"default": true` had been turning on, and the VS Code templates now carry exactly their preset's rules.
- **The BU001 rule leaves HTML, link text, and code spans alone.** Its fix no longer breaks `<a>` and `<img>` tags, nests a link inside a link, or swallows a table's `|` divider.
- **The DL001 rule accepts links with titles, query strings, and parentheses.** It now also checks links in nested lists and images with empty alt text, so archived pages can surface broken images.
- **The DL001 rule reports dead links whose names merely contain "link" or "workflow".** All-caps template tokens such as `SURVEY_LINK` still count as placeholders.
- **The DL001 rule notices files created, deleted, or edited between lints.** Editors and watch mode no longer need a restart to clear a stale result.
- **The DTC001 rule no longer guesses the year of a year-less date.** Set `defaultYear` to have such dates checked.
- **The BCE001 rule leaves product names like `eLedger` and `iTicket` alone.**
- **The BCE001 rule leaves "import" alone before verbs like "shown".** A default import from a quoted module, such as `import config from './config'`, now reports whatever the imported name.
- **The incremental lint cache no longer serves stale results.** Renamed headings, deleted targets, edited helper code, and package upgrades all invalidate cached entries.
- **The SC001 and DTC001 rules run several times faster on long documents.**
- **`mdsg` stops on a mistyped command, option, or preset.** It used to ignore the mistake and run the setup wizard; `--preset=basic` now works as well as `--preset basic`.
- **Workflows from `mdsg init --github-action` run a supported Node version.** They pinned Node 20, below the package's own minimum.
- **The `autofixSafety` setting works on the four rules that fix text.** SC001, BCE001, BU001, and NLA001 each rejected it as an unknown option.
- **The casing rules treat words like "constructor" as ordinary words.** They were kept capitalized as if they were known product names.
- **Telemetry imports from `markdownlint-styleguide/telemetry`, as the docs show.** Its threshold advice now centers on the 0.7 auto-fix threshold, and each recorded decision carries its line number.
- **The needs-review report no longer repeats findings from an unchanged file.** Editors and watch processes that lint the same file again used to add every item a second time.
- **The needs-review report shows each finding's column.** Two withheld fixes on one line, such as a pair of `&` characters, no longer look alike.

## [4.1.4] - 2026-11-30

Fewer false positives in all five custom rules on real documents.

### Fixed

- **The SC001 rule no longer capitalizes ordinary words that match brands.** Words like "render", "rest", and "may" stay lowercase, and headings that open with an ID such as `TICKET-123:` or an outline label such as `B.` pass.
- **The BCE001 rule no longer backticks versions, brand names, or footnote numbers.** Model names with versions, `v3.4`-style versions, brands such as xAI and their plurals, slash lists of IDs, and "import" before a helper verb are left alone.
- **The BU001 rule accepts a link whose text is its own address.**
- **The DL001 rule now finds headings that contain underscores.**
- **The DTC001 rule takes a missing year from an earlier date on the line.**

## [4.1.3] - 2026-11-30

Fixes across all five custom rules, safer SC001 autofixes, and `mdsg init` setups that take effect.

### Added

- **Flat basic and strict presets join the recommended one.** `basic-markdownlint.jsonc` and `strict-markdownlint.jsonc` hold each preset's rules in the form markdownlint's `extends` reads, and both are package exports.

### Changed

- **The NLA001 rule skips ampersands inside straight double quotes.** It now reports an ampersand after an unclosed `[`, which Markdown treats as plain text; typographic quotes create no exemption.
- **The ELI001 rule judges emptiness by what an item renders.** Block and nested-list content no longer count as empty, empty items in blockquoted lists now report, and `--fix` removes only a bare marker line.

### Fixed

- **Setups written by `mdsg init` now take effect.** Configs load the chosen preset instead of markdownlint's defaults, and `--github-action` writes to `.gitea/workflows/` when that folder exists.
- **The SC001 rule's `--fix` no longer damages code names or accepted words.** `useEffect`, `React.useEffect`, `VPN's`, the pronoun `I`, and a capital after a colon stay as written; uncertain fixes are withheld, not applied.
- **The SC001 rule no longer flags mixed-case underscore names.** Names such as `EasyAntiCheat_EOS` are exempt, including in bold list items; prose compounds such as `New_York` are still flagged.
- **The SC001 rule no longer stops the lint on some headings.** A heading word holding a pattern character, such as the `B)` of a lettered option, made the rule throw.
- **The DL001 rule now matches GitHub's anchors, including repeated headings.** Each space gets its own hyphen, and a second `## Setup` resolves as `#setup-1`.
- **The NLA001 rule's `--fix` no longer rewrites `&` after an unclosed quote.** After an inch mark such as `12"`, the ampersand is still reported but gets no fix until a quote closes.
- **The DTC001 rule now honors its `timezone` and `defaultYear` settings.** Both were ignored, so every date was checked against New York time and the current year.

### Migration

- **Repoint configs that extend a `*-config.jsonc` preset.** Run `npx mdsg init --cli --upgrade --preset <level>`, or change `config.extends` to the matching `*-markdownlint.jsonc` file. Findings change once the preset applies: line-length errors stop, and preset styles start reporting.
- **Update links written against DL001's old anchor forms.** Collapsed, edge-trimmed, and `#foo-` anchors now report as dead; use the form GitHub renders.

---

## [4.1.2] - 2026-07-21

Fixes DL001 false positives on percent-encoded link paths.

### Fixed

- **The DL001 rule now finds files linked through percent-encoded paths.** A target like `How%20to%20access.md` no longer reports a false "does not exist"; malformed escapes fall back to the raw path.

---

## [4.1.1] - 2026-07-16

Stops BCE001 from flagging ordinary prose as code elements.

### Fixed

- **Backtick checks no longer flag "import" used as a noun.** Phrases like "the import success screen" pass, while statements like `import Foundation` still fire.
- **The BCE001 rule no longer treats prose slash-lists as file paths.** Lists like "title/id/year" pass; placeholder paths like `path/to/folder` and paths with extensions are still flagged.

---

## [4.1.0] - 2026-06-30

Fixes sentence-case, backtick, bare-URL, and ampersand false positives, and adds gitignore-aware init.

### Added

- **`init` now skips gitignored paths by default.** The generated config no longer scans `node_modules` and other ignored directories on first run.
- **The SC001 rule accepts the en dash as a sentence-case separator.** A capitalized second part after an en dash validates the same as after an em dash or colon.

### Changed

- **The BU001 rule now detects bare URLs under `markdownlint-cli2`.** Repositories upgrading may see new bare-URL findings that the rule previously missed.

### Fixed

- **The SC001 rule autofix keeps mixed-case proper nouns like `qBittorrent`.** All-caps terms like `PATCH` still normalize.
- **The SC001 rule no longer flags allowlisted proper nouns wrapped in punctuation.**
- **The SC001 rule exempts identifier-shaped bold labels from first-word casing.** The exemption covers labels followed by an em dash, en dash, or colon; Title-Case prose labels stay checked.
- **Backtick checks no longer flag or corrupt hyphen suffixes after emphasis.**
- **The NLA001 rule now honors `exceptions` supplied as flat config.** The exemption covers only the ampersand inside an allowlisted phrase.
- **The NLA001 rule no longer hangs on empty or zero-width exception patterns.**

---

## [4.0.4] - 2026-06-06

Preserves acronym and proper-noun casing inside punctuation during autofix.

### Fixed

- **Sentence-case autofix keeps configured acronyms and proper nouns in punctuation.** `## Phase 2: The Structure (PARA)` now fixes to `the structure (PARA)` instead of `(para)`.

---

## [4.0.3] - 2026-06-05

Teaches the sentence-case dictionary Apple and Microsoft brand names.

### Fixed

- **The SC001 rule keeps the casing of Apple and Microsoft brand names.** Covers names like `iCloud`, `MacBook Pro`, and `OneDrive`; terms that collide with common English, such as Time Machine, stay in per-repo `properNouns` config.

---

## [4.0.2] - 2026-06-05

Stops BCE001 from corrupting paths that begin with `@`.

### Fixed

- **The BCE001 rule no longer backticks the path that follows an `@`.** Claude Code includes like `@docs/foo.md` stay intact, as do scoped npm packages and email local parts.

---

## [4.0.1] - 2026-06-05

Aligns recommended presets and broadens the project-title heading exemption.

### Changed

- **Recommended presets set the `MD060` table-column style to `compact`.**

### Fixed

- **Sentence case treats first H1s in `AGENTS.md` and `CLAUDE.md` as titles.** Previously only `README.md` was exempt from sentence case.
- **The project-title exemption now matches exact filenames only.** Paths such as `MY-README.md` are no longer wrongly skipped.
- **The flat recommended config now enables `date-time-consistency`.** It now matches the nested recommended preset.
- **Local distribution no longer writes invalid JSON into editor settings.** A setting after the `markdownlint.config` block lacked a separating comma.
- **Local distribution now installs with pnpm in pnpm projects.** `npm install` aborted on a pnpm workspace.

---

## [4.0.0] - 2026-06-01

Renamed to `markdownlint-styleguide` — the name now reflects the developer-documentation style guide it enforces.

### Changed

- **Package renamed from `markdownlint-trap` to `markdownlint-styleguide`.**
- **CLI command renamed to `mdsg`.** For example, run `npx mdsg init`.
- **Validation config file renamed to `.markdownlint-styleguide-validation.jsonc`.**
- **Debug namespace renamed to `markdownlint-styleguide`.**

### Migration

- **Reinstall the package under its new name.** Install `markdownlint-styleguide` from the `v4.0.0` GitHub tag alongside `markdownlint-cli2`. No backward-compatible aliases ship, so the old names stop resolving.
- **Replace `markdownlint-trap` with `markdownlint-styleguide` in your config.** Update both `customRules` and `extends`.
- **Change CLI invocations from `npx markdownlint-trap` to `npx mdsg`.**
- **Rename your validation config file to the new name.** `.markdownlint-trap-validation.jsonc` becomes `.markdownlint-styleguide-validation.jsonc`.
- **Update `DEBUG` values to the new namespace.** `DEBUG=markdownlint-trap*` becomes `DEBUG=markdownlint-styleguide*`.

---

## [3.0.2] - 2026-05-30

Fixes a backtick-rule false positive on hyphenated words containing non-ASCII letters.

### Fixed

- **Backtick checks no longer flag hyphenated words with accented letters.** Words like `-pəl` pass; genuine flags like `-p` and `--verbose` are still detected.

---

## [3.0.1] - 2026-05-30

Fixes a sentence-case false positive on contraction first words.

### Fixed

- **Sentence case no longer flags a capitalized contraction as first word.** The false positive hit words like `Don't` when a later word in the same heading or bold list item was also a contraction.

---

## [3.0.0] - 2026-05-30

Adds a date-time-consistency rule and importable config presets, and raises the runtime floor to Node 24.

### Added

- **New `date-time-consistency` rule checks weekdays and timezones against dates.** It also validates UTC offsets, includes autofix, and is enabled in all presets.
- **Config presets load directly as package subpaths.** The flat `recommended-markdownlint.jsonc` config composes rules through markdownlint's `extends`.
- **Sentence-case rule accepts separate `acronyms` and `properNouns` lists.**
- **Dead-link rule resolves internal links from a configurable `linkBase` root.**

### Changed

- **Node.js 24.16.0 and `markdownlint-cli2` 0.22.1 are now the minimums.** Node 20 and 22 are no longer supported.
- **Sentence-case `specialTerms` option is deprecated.** The old option still works; `acronyms` and `properNouns` replace it.

### Fixed

- **Backtick rule autofix no longer corrupts content around rewritten code spans.**
- **Sentence-case rule no longer misfires on reopened first words.** This release also resolves other residual sentence-case false positives.
- **Dead-link rule fixes heading slugs and repeated-heading targeting.** Slugs keep Unicode letters, and the rule targets the correct bold span when a heading repeats the same text.

### Migration

- **Upgrade Node.js and `markdownlint-cli2` to the new minimums.** Upgrade `markdownlint-cli2` only if you pin it, and replace any `specialTerms` config with `acronyms` or `properNouns`.

---

## [2.9.0] - 2026-03-17

Adds config inheritance for distribution presets and reduces false positives across rules.

### Added

- **Config inheritance through `extends` lets preset tiers compose and override.**

### Changed

- **Minimum Node.js version raised to 20.**

### Fixed

- **Backtick rule no longer flags suffixes like `-ing` as CLI flags.** Suffixes such as `-ed` and `-est` also pass.
- **The SC001 rule handles method names like `indexOf` and kebab-case exemptions.**
- **Dead-link rule no longer serves stale results in watch mode.**

---

## [2.8.0] - 2026-02-22

Adds an incremental linting cache and reduces false positives across rules.

### Added

- **Incremental linting skips unchanged files on repeat runs.**

### Fixed

- **Import detection no longer matches partial identifiers.**
- **English prefixes no longer trigger acronym detection in sentence-case headings.**
- **Backtick rule now detects tilde-prefixed paths as code.**
- **Sentence-case rule treats "skill" and "skills" as common words.**
- **Sentence-case rule no longer flags ALL-CAPS filenames in headings.**
- **Sentence-case rule no longer flags "PDFs" as an unrecognized acronym plural.**

---

## [2.7.0] - 2026-02-20

Adds an empty-list-items rule and per-rule autofix safety settings, and reduces false positives.

### Added

- **New `no-empty-list-items` rule flags list items with no meaningful content.**
- **Autofix confidence thresholds can now be set per rule.**
- **Recommended preset's casing dictionary now includes common special terms.** These include technical abbreviations.

### Fixed

- **Sentence-case rule no longer flags headings that start with a digit.**
- **Backtick rule no longer flags English suffixes on CLI flags.** Suffixes like `'s` and `'d` pass.

---

## [2.6.0] - 2026-02-11

Standardizes preset defaults and expands the casing dictionary.

### Added

- **Casing dictionary now preserves ADR, ADRs, and "GitHub Markdown Alerts".**

### Fixed

- **List style defaults now match across all three presets and their templates.** Every preset and its CLI and VS Code templates use MD004 dash and MD029 one.

---

## [2.5.0] - 2026-01-26

Autofix confidence tiers, machine-readable output, and new setup wizard flags.

### Added

- **Autofixes now sort into three confidence tiers.** Confidence of 0.7 or higher fixes automatically, 0.3 to 0.7 needs review, and below 0.3 is skipped.
- **A needs-review reporter flags ambiguous terms for verification.** Terms like "Word", "Go", and "Swift" go to a human or AI to confirm.
- **Added machine-readable JSON output for AI agents.**
- **The setup wizard's `--all` flag enables CI, scripts, and hooks.**
- **The setup wizard's `--upgrade` flag merges new config options.** Your existing customizations are preserved.

### Fixed

- **Sentence-case autofix keeps lowercase after multi-word special terms.**
- **Reduced false positives for proper nouns, abbreviations, and code spans.**

---

## [2.4.0] - 2025-01-25

Identifier detection in the backtick and sentence-case rules, with fewer false positives.

### Added

- **`backtick-code-elements` flags `snake_case`, `camelCase`, and PascalCase names.**
- **`sentence-case-heading` no longer lowercases code identifiers in headings.**

### Fixed

- **Identifier detection skips locale codes, brand names, and surnames.** Examples include `en_US`, iPhone, eBay, and McDonald.
- **Improved placeholder detection and recognized more documentation acronyms.**

---

## [2.3.0] - 2025-12-09

New configuration options, native ESM distribution, and rule accuracy fixes.

### Added

- **`sentence-case-heading` has a new `ignoreAfterEmoji` option.** It skips validation of headings that follow an emoji prefix.
- **`no-dead-internal-links` has a new `placeholderPatterns` option.** It customizes placeholder detection with word-boundary matching.

### Changed

- **The package entry point is now native ESM at `src/index.js`.** Update imports that reference the old `.markdownlint-rules/index.cjs` entry point directly.
- **`no-dead-internal-links` placeholder detection matches whole words only.** For example, "TODO" no longer matches `PHOTODOC.md`.

### Fixed

- **`backtick-code-elements` no longer flags domain names in prose.** Full URLs still need backticks.
- **Reduced `sentence-case-heading` false positives in bold text.**

---

## [2.2.0] - 2025-11-06

External validation command, acronym-compound detection, and fewer false positives.

### Added

- **Added an external validation script for real Markdown.** Run `npm run validate:external` and configure files, directories, and GitHub repositories in `.markdownlint-trap-validation.jsonc`; reports come as JSON and Markdown with autofix safety statistics.
- **`sentence-case-heading` handles acronym compounds like "YAML-based".** It flags fewer of them and suggests autofixes for patterns such as "API-driven" and "HTML/CSS-based".
- **Ambiguous terms like "go", "rust", and "word" cause fewer false positives.** They're no longer flagged in product and technology contexts.
- **Added more timezone codes, product names, and technology terms.** Examples include UTC, AEST, Auth0, Datadog, Microsoft Word, NoSQL, and OAuth.

### Changed

- **`backtick-code-elements` respects sentence boundaries and ignores time ranges.** Patterns like `computer.New` at a sentence boundary no longer trigger, and time ranges aren't read as network addresses.

---

## [2.1.0] - 2025-11-06

Global installation, Unicode heading support, and fewer false positives.

### Added

- **Distribution bootstraps a `package.json` for projects without Node.js.** It adds lint scripts, runs `npm install`, names the project after its directory, and keeps existing files.
- **Added global installation with `npm link` support.** The `install-global.sh`, `link-to-projects.sh`, and `unlink-from-projects.sh` scripts handle installing and linking.
- **`no-dead-internal-links` accepts placeholders through `allowPlaceholders`.**

### Changed

- **`sentence-case-heading` supports emoji and non-Latin scripts.** Coverage includes accented, CJK, Arabic, Cyrillic, and other extended Unicode text.
- **Distribution can create directories and VS Code symlinks.** Use the `createDirs` option for directories; local `node_modules/` symlinks for the VS Code extension are created automatically.
- **Rules accept both nested and direct configuration formats.**

### Fixed

- **Reduced false positives for enumerations, BDD keywords, ratios, and plurals.** Examples include "Value/Effort", GIVEN/WHEN/THEN, WCAG contrast ratios like 4.5:1, and "word(s)".
- **`sentence-case-heading` autofix preserves multi-word special terms.**
- **Removed "breaking" and "breaking changes" from the default casing dictionary.** General documentation sees fewer false positives.

---

## [2.0.0] - 2025-10-30

Setup wizard, diagnostics, multi-project distribution, and casing dictionary additions.

### Added

- **Added a setup wizard with interactive preset selection.** Run `npx markdownlint-trap init` to choose a preset and generate configuration files.
- **Added `npm run doctor` to check installation and configuration.** Its errors tell missing modules apart from syntax errors.
- **Added multi-project distribution with wildcard support.**
- **Rules build automatically when installed from git source.**
- **`sentence-case-heading` recognizes standard all-caps terms and product names.** Covers SemVer terms like BREAKING, GitHub alert labels like NOTE, GitHub Actions, and GitHub Projects.

### Changed

- **Breaking: the package `main` field now points to compiled output.** npm users need no action; git source users run `npm run build` or rely on the postinstall hook.

### Fixed

- **Cut `backtick-code-elements` false positives on slash text by 65–70%.** Absolute Unix paths, directory prefixes like `src/`, and pairs like "pass/fail" read as prose.
- **`sentence-case-heading` accepts "BREAKING Changes" and "npm Publishing".**
- **The distribution script blocks directory traversal attacks.**

---

## [1.7.1] - 2025-10-30

Consistent handling of terms that contain numbers.

### Changed

- **All rules identify PM2-style terms with numbers consistently.**

---

## [1.7.0] - 2025-09-17

Expanded casing dictionary, Setext heading support, and fewer false positives.

### Added

- **Added 50+ casing dictionary terms for AI, frameworks, and cloud services.** Examples include LLMs, `Next.js`, SvelteKit, DynamoDB, and Supabase.
- **`no-dead-internal-links` supports Setext headings.**

### Fixed

- **Removed generic phrases from the casing dictionary to cut false positives.**

---

## [1.6.0] - 2025-09-17

Three new rules, configuration presets, autofix safety, and caching.

### Added

- **Added `no-dead-internal-links` to check internal links and heading anchors.**
- **Added `no-literal-ampersand` to replace `&` with "and" in prose.**
- **Added `no-bare-urls` to require URLs formatted as Markdown links.**
- **Added `basic`, `recommended`, and `strict` configuration presets.**
- **Added an autofix safety system that prevents incorrect changes.**
- **Added caching to speed up large documents.**
- **Added configuration validation that integrates with markdownlint.**

### Fixed

- **`sentence-case-heading` handles bracketed headings and complex emoji.**

---

## [1.5.0] - 2025-06-28

Inline code heading exemption and a unified casing dictionary.

### Added

- **Headings that start with inline code skip sentence-case checks.**

### Changed

- **`sentence-case-heading` uses one unified, expanded casing dictionary.**

---

## [1.4.0] - 2025-06-28

Custom rules directory support.

### Added

- **Custom rules can live in a `.markdownlint-rules/` directory.**

---

## [1.3.0] - 2025-06-27

Sentence-case checks and autofix for bolded list items, plus fewer false positives.

### Added

- **The sentence-case rule checks and autofixes bolded list items.** It validates each item's leading words.
- **Added more tech acronyms and brand names to the dictionary.**

### Fixed

- **Reduced false positives for `host:port`, shell variables, and version numbers.**

---

## [1.2.0] - 2025-06-26

New rules, configurable proper nouns, and fewer false positives.

### Added

- **Added the `no-bare-urls` rule with autofix.**
- **`backtick-code-elements` now ships with autofix.**
- **`sentence-case-heading` accepts user-configured proper nouns.**
- **Multiple rules now ignore math blocks and shell commands.**

### Changed

- **Renamed `no-bare-urls` to `wt-no-bare-urls`.** Update rule references in your configuration files.

### Fixed

- **Reduced false positives for hyphens, tildes, and environment variables.**
- **The sentence-case rule handles multi-word proper nouns better.**

---

## [1.1.0] - 2025-06-06

New backtick-code-elements rule, debug logging, and better special-case handling.

### Added

- **Added the `backtick-code-elements` rule.**
- **Added debug logging for easier troubleshooting.**

### Changed

- **The sentence-case rule handles special cases better.**

---

## [1.0.0] - 2025-06-03

Initial stable release, moving the package to ES Modules.

### Added

- **Added the `sentence-case-heading` rule.**

### Changed

- **Breaking: the package now uses ES Modules.** Old import paths and rule structures are no longer valid.

---

## [0.3.0] - 2025-06-03

npm publication and ALL CAPS heading detection.

### Added

- **Published the package to npm.** The entry point is `index.js`.
- **The sentence-case rule detects and handles ALL CAPS headings.**

### Fixed

- **Common abbreviations like `e.g.` and `i.e.` no longer trigger.**
- **The sentence-case rule handles emoji-prefixed headings and bold text.**

---

## [0.2.2] - 2025-05-31

False positive fixes for dot notation and bolded labels.

### Fixed

- **`backtick-code-elements` no longer flags dotted names like `Node.js`.**
- **The sentence-case rule handles short bolded phrases used as labels.**

---

## [0.2.1] - 2025-05-31

False positive fix for code keywords inside Markdown links.

### Fixed

- **`backtick-code-elements` ignores code keywords in descriptive link text.**

---

## [0.2.0] - 2025-05-31

Alternative configuration formats and a faster backtick rule.

### Added

- **Added support for alternative markdownlint configuration formats.**

### Changed

- **`backtick-code-elements` runs faster.**

---

## [0.1.0] - 2025-05-30

Initial release of `markdownlint-custom-rules`.

### Added

- **Added the `sentence-case-headings-bold` and `backtick-code-elements` rules.**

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
