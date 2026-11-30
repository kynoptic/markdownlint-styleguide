# Changelog

User-facing changes — new capabilities, behavior changes, fixes that affected usage.

## [Unreleased]

### Added

- NLA001 treats a double-quoted string as verbatim, the way it already treated a backtick code span. An ampersand inside matched straight double quotes is no longer reported, so a literal label copied from another system — `- Label: "Max of CPU & GPU"` — stops being flagged. Quotes pair in order of appearance, so an ampersand merely following one stray quotation mark is still reported. Typographic quotes and apostrophes create no exemption.

### Changed

- A link written against the old collapsed anchor now correctly reports as dead. Any document whose links were authored to satisfy the previous behavior will need those anchors updated to the form GitHub renders.
- An ampersand inside an unclosed `[` is now reported. Previously the rule exempted everything after a bracket with no closing partner; an unclosed bracket is literal text in Markdown, so `See [odd & thing without a close bracket.` is prose and is flagged.
- DL001 reports a link written against the edge-trimmed form of a heading (`#alpha` for "— Alpha —") or against `#foo-` for `## Foo ##` as dead. A heading inside a code block still counts as a link target.
- ELI001 now reports empty items in nested lists and in lists inside blockquotes. A comment-only item and a bare block opener (`- >`, `- #`, an empty code fence) count as empty, and are reported without an automatic fix.
- NLA001: after a stray double quote such as an inch mark (`12"`), the rest of its paragraph is still reported but offers no automatic fix.
- SC001 `--fix` rewrites fewer lines, as listed under Fixed. A lone all-caps word inside mixed-case text (`- **Common PATTERNS reference** here`) is still reported but no longer fixed, because it cannot be told apart from an acronym.

### Fixed

- ELI001 no longer reports a list item as empty when its text merely begins with something shaped like a list marker. An ordered item written `1. 1. Some text` has real content, but micromark tokenizes that content as a nested list rather than as a flat `content` sibling, and the rule read the missing sibling as an empty item. Genuinely empty items are still reported.
- DL001 now gives each space in a heading its own hyphen when building the anchor, matching what GitHub actually generates. Where stripping punctuation leaves two adjacent spaces — an em dash between two words is the common case — the rule previously collapsed them to a single hyphen, so `### Theft — host hardening does not close it` produced `theft-host-hardening-does-not-close-it` while GitHub produces `theft--host-hardening-does-not-close-it`. A correct link was reported dead.
- Non-space whitespace in a heading (tab, newline, carriage return, vertical tab, form feed, and Unicode spaces such as a non-breaking space) is now dropped rather than converted to a hyphen, again matching GitHub's slugger.
- SC001 no longer flags a mixed-case identifier containing an underscore. `EasyAntiCheat_EOS` and `HTTP_Client` begin with an uppercase letter, but the identifier exemption's patterns all omitted `_` from their character classes, so the token matched none of them and fell through to the capitalization error — which also offered an autofix rewriting it to `Easyanticheat_eos`. Plain capitalized compounds joined by underscores, such as `New_York` or `Read_Me`, are still flagged: at least one underscore-joined segment must itself carry a `camelCase` hump or be a recognized all-caps acronym.
- SC001 no longer reports a code identifier as a casing violation on the two paths that skipped the exemption altogether: the first word after a leading emoji, and a non-first word in bold text. `## 🚀 useEffect setup` reported `useEffect`; it now reports nothing, and `- **Configure useEffect Support**` reports `Support` instead of `useEffect`. (#342)
- SC001 `--fix` no longer rewrites an exempt code identifier and no longer writes its own internal placeholder into a document. A candidate fix that would move, alter, duplicate or absorb a `camelCase`, `PascalCase`, or `snake_case` token, or that still carries an internal marker, is discarded: the violation is reported with no fix attached and the line is left untouched. A token the configuration names may become the casing the configuration forces on it and nothing else, whether that casing comes from a single-word entry or a multi-word phrase. `## This_is_a_sentence` previously became `This__p_0__a_sentence` and `## Configure useEffect Support` previously became `## Configure useeffect support`; both are now left alone. This holds under a configured `properNouns` or `acronyms` entry whose letters-and-digits form collides with a `snake_case` identifier's — with `properNouns: ['Username']` configured, `## user_name Is wrong` previously became `## User_name is wrong`. When #342 landed, across the 1,338 distinct heading and bold-text lines in this repository, five fixes were withheld that the previous release offered, and every one of the five was destructive. (#342)
- SC001 no longer treats an underscore inside a word as emphasis, matching CommonMark, so `This_is_a_sentence`, `HTTP_Client_V2`, and `EasyAntiCheat_EOS_Build` are no longer falsely reported, and a reported message no longer quotes a garbled `__PRESERVED_n__` token. `--fix` restores its own placeholders in any casing and offers a fix only after confirming each was restored exactly once. (#343)
- SC001 `--fix` no longer recases a token whose casing is likely meaningful: one with an underscore inside it (`MAX_RETRY_COUNT`, `HTTP_CLIENT`), a path (`docs/Guide`, `src/My_Module_Name.js`), a filename (`Report.tex`, `Report.markdown`), an acronym inside mixed-case text (`ACME`, `FY31`, `XYZ-4.1`), or a token with a capital after a lowercase letter, such as `React.useEffect` or `MyComponent<T>`. The line is still reported and left as written. A heading written wholly in capitals is still sentence-cased, `PATCH`, `MINOR` and `MAJOR` still normalize (#305), and a slash pair of ordinary words such as `Files/Folders` is still fixed. (#343)
- SC001's code-identifier exemption honors configured `acronyms`, `properNouns`, and `specialTerms`, so with `IO` configured `## An IO_Error occurred` is no longer flagged. It also accepts an acronym of any length that the term table spells in uppercase, so `## Tuning the HTTPS_Client pool` passes like `HTTP_Client`. (#349)
- DL001 now matches the anchors GitHub generates in four more cases: repeated headings get numbered suffixes (`repeat`, `repeat-1`); link fragments are compared case-insensitively, so `#Foo-bar` finds "Foo bar"; edge hyphens are kept, so "— Alpha —" is `#-alpha-`; and an ATX closing sequence is dropped, so `## Foo ##` is `#foo`. (#346, #347, #348)
- ELI001 no longer reports a list item as empty when its content is a block such as a heading, blockquote, code block, HTML block, or table, and it now checks items in nested lists and in lists inside blockquotes. Previously `--fix` deleted such items, removing real content; it now deletes only a line that holds nothing but an empty item's marker. (#344, #345)
- NLA001 `--fix` no longer rewrites `&` to `and` inside a double-quoted string that wraps across lines. The fix is withheld on a line where a quote opens without closing and on the following lines of the same paragraph or setext heading until a quote closes it; what is reported does not change. A withheld fix is not recorded as applied in telemetry. (#350)

---

## [4.1.2] - 2026-07-21

Resolve DL001 false positives on percent-encoded link paths.

### Fixed

- DL001 now resolves percent-encoded link paths. A link whose target uses URL-encoded spaces — `[Guide](How%20to%20access.md)` — is decoded before the existence check, so pointing at a file whose name contains spaces no longer reports a false "does not exist." Malformed escapes fall back to the raw path rather than crashing the rule.

---

## [4.1.1] - 2026-07-16

Stop BCE001 flagging ordinary prose as code elements.

### Fixed

- BCE001 no longer flags prose uses of "import" as a noun or attributive
  modifier — "Instagram import polish", "the import success screen", "import
  safety fixes" — while genuine statements like `import Foundation` and
  `import pdfplumber` still fire. The common-word exclusion list moved out of
  the regex into a maintainable set, and noun usage is now also detected from
  context (a preceding determiner or mid-sentence proper noun). (#319)
- BCE001 no longer treats prose slash-lists with short or hyphenated segments
  — "grades/stars/half-stars", "title/id/year",
  "auto-renewal/cancellation/refund" — as file paths. Placeholder paths like
  `path/to/folder` and paths with extensions are still flagged. (#319)

---

## [4.1.0] - 2026-06-30

Fix sentence-case, backtick, bare-URL, and ampersand false positives, and add gitignore-aware init.

### Added

- `init` now excludes gitignored paths by default, so the generated config no
  longer scans `node_modules` and other ignored directories on first run. (#300)
- SC001 recognizes the en dash as a sentence-case separator alongside the em
  dash and colon, so a heading whose second part is capitalized after an en dash
  validates the same way it already did for em dashes.

### Changed

- BU001 now detects bare URLs when run under `markdownlint-cli2` (`parser: none`),
  not only inside this package's tests. Repositories upgrading may see new
  bare-URL findings that the rule previously missed. (#307)

### Fixed

- SC001 autofix preserves mixed-case proper nouns such as `qBittorrent` and
  `1Password` instead of forcing their canonical form, while all-caps terms like
  `PATCH` still normalize. (#305)
- SC001 no longer flags the later words of an allowlisted proper noun when it is
  wrapped in parentheses or other punctuation. (#303)
- SC001 exempts identifier-shaped bold labels in definition lists and list items
  — those followed by an em dash, en dash, or colon — from the first-word casing
  check, while Title-Case prose labels stay checked. (#297, #317)
- BCE001 no longer flags or corrupts a hyphen suffix that follows emphasis or a
  code span, so compounds like `*Acme*`-style and `` `Documents` ``-level are
  left intact. (#301, #306)
- NLA honors the `exceptions` config option when supplied as flat config, scopes
  the exemption to the ampersand inside an allowlisted phrase, and no longer
  hangs on empty or zero-width exception patterns. (#298, #304)

---

## [4.0.4] - 2026-06-06

Preserve acronym and proper-noun casing inside punctuation during autofix.

### Fixed

- The SC001 autofix no longer lowercases a configured acronym or proper noun
  when it is wrapped in punctuation. `## Phase 2: The Structure (PARA)` now
  autofixes to `the structure (PARA)` instead of `(para)`. The per-word
  dictionary lookup now strips surrounding punctuation and re-wraps the
  corrected casing, matching the validation path. (#290)

---

## [4.0.3] - 2026-06-05

Teach the sentence-case dictionary the Apple and Microsoft brand names.

### Fixed

- SC001 keeps the canonical casing of `iCloud`, `iPhone`, `iPad`, `iMac`, `iPod`,
  `iTunes`, `iMovie`, `iWork`, `iPadOS`, `watchOS`, `tvOS`, `MacBook`,
  `MacBook Air`, `MacBook Pro`, `Apple Photos`, `Apple Music`, and `OneDrive` in
  headings and bold text. Previously a heading like `## iCloud sync` was
  autofixed to `Icloud sync`. Terms that collide with common English (such as
  "Time Machine") stay in per-repo `properNouns` config by design. (#288)

---

## [4.0.2] - 2026-06-05

Stop BCE001 from corrupting paths that begin with `@`.

### Fixed

- BCE001 no longer wraps the path that follows an `@` in backticks. Previously a
  Claude Code include such as `@docs/foo.md` was autofixed to `` @`docs/foo.md` ``,
  which broke the file-inclusion mechanism that `AGENTS.md` and `CLAUDE.md` rely
  on. The guard also covers scoped npm packages (`@scope/pkg`) and email local
  parts. (#286)

---

## [4.0.1] - 2026-06-05

Align recommended presets and broaden the project-title heading exemption.

### Changed

- Recommended presets now set the base `MD060` table-column-style rule to `compact`

### Fixed

- The sentence-case rule now treats the first H1 of `AGENTS.md` and `CLAUDE.md` as a project title, exempting it from sentence-case (previously only `README.md` was exempt); the exemption matches the exact filename, so paths such as `MY-README.md` are no longer wrongly skipped
- The flat `recommended-markdownlint.jsonc` config now enables the `date-time-consistency` rule, matching the nested `recommended-config.jsonc` preset

---

## [4.0.0] - 2026-06-01

Renamed to `markdownlint-styleguide` — the name now reflects the developer-documentation style guide it enforces.

### Changed

- Package renamed from `markdownlint-trap` to `markdownlint-styleguide`
- CLI command renamed to `mdsg` (e.g., `npx mdsg init`)
- Validation config file renamed to `.markdownlint-styleguide-validation.jsonc`
- Debug namespace renamed to `markdownlint-styleguide*`

### Migration

- Reinstall under the new name: `npm i -D github:kynoptic/markdownlint-styleguide#v4.0.0 markdownlint-cli2`
- Replace `markdownlint-trap` with `markdownlint-styleguide` in `customRules` and `extends`
- Change CLI invocations from `npx markdownlint-trap …` to `npx mdsg …`
- Rename `.markdownlint-trap-validation.jsonc` to `.markdownlint-styleguide-validation.jsonc`
- Update `DEBUG=markdownlint-trap*` to `DEBUG=markdownlint-styleguide*`
- No backward-compatible aliases ship — the old names stop resolving at `v4.0.0`

---

## [3.0.2] - 2026-05-30

Fix a backtick-rule false positive on hyphenated words containing non-ASCII letters.

### Fixed

- Backtick rule no longer flags a hyphenated word containing a non-ASCII letter (such as `-pəl`) as a bare command-line flag; genuine flags like `-p` and `--verbose` are still detected

---

## [3.0.1] - 2026-05-30

Fix a sentence-case false positive on contraction first words.

### Fixed

- Sentence-case rule no longer flags a correctly capitalized contraction such as `Don't` as the first word when a later word in the same heading or bold list item is also a contraction (e.g. `it's`)

---

## [3.0.0] - 2026-05-30

New date-time-consistency rule and importable config presets, with the runtime floor raised to Node 24.

### Added

- New `date-time-consistency` rule that validates weekday names, timezone abbreviations, and UTC offsets against the calendar date they accompany, with autofix; enabled in all presets
- Config presets importable directly as package subpaths (`recommended-config.jsonc`, `basic-config.jsonc`, `strict-config.jsonc`, `recommended-markdownlint.jsonc`)
- Flat `recommended-markdownlint.jsonc` config for composing rules through markdownlint's `extends`
- Sentence-case rule accepts separate `acronyms` and `properNouns` lists for finer casing control
- Dead-link rule resolves internal links from a configurable `linkBase` root

### Changed

- Minimum Node.js version raised to 24.16.0 — Node 20 and 22 are no longer supported
- `markdownlint-cli2` peer dependency floor raised to 0.22.1
- Sentence-case `specialTerms` option deprecated in favor of `acronyms` and `properNouns` (the old option still works)

### Fixed

- Backtick rule autofix no longer corrupts surrounding content when rewriting code spans
- Sentence-case rule resolves misfires on reopened first words and other residual false positives
- Dead-link rule preserves Unicode letters when generating heading slugs
- Dead-link rule targets the correct bold span when a heading repeats the same text

### Migration

- Upgrade your runtime to Node.js 24.16.0 or later
- Upgrade `markdownlint-cli2` to 0.22.1 or later if you pin it
- Replace any `specialTerms` configuration with `acronyms` and/or `properNouns`

---

## [2.9.0] - 2026-03-17

Config inheritance for distribution presets and false positive reductions across rules.

### Added

- Config inheritance via `extends` property, allowing preset tiers to compose and override cleanly

### Changed

- Minimum Node.js version raised to 20 (Node 18 reached end-of-life April 2025)

### Fixed

- Backtick rule no longer flags English suffixes like `-ing`, `-ed`, and `-est` as CLI flags
- Sentence-case rule correctly handles method names like `indexOf` and kebab-case exemptions
- Dead-link rule no longer serves stale results in watch mode after files change

---

## [2.8.0] - 2026-02-22

Add incremental linting cache and reduce false positives across rules.

### Added

- Incremental linting with file-level caching to skip unchanged files on repeat runs

### Fixed

- Import regex now uses word boundaries to prevent false matches on partial identifiers
- English prefixes no longer trigger acronym detection in sentence-case headings
- Tilde-prefixed paths correctly detected as code units in backtick rule
- "skills" and "skill" treated as common words in sentence-case validation
- ALL-CAPS filenames in headings no longer flagged by sentence-case rule
- "PDFs" no longer flagged as unrecognized acronym plural

---

## [2.7.0] - 2026-02-20

New empty-list-items rule, per-rule autofix safety configuration, and reduced false positives.

### Added

- New `no-empty-list-items` rule to flag list items with no meaningful content
- Per-rule autofix safety configuration allowing custom confidence thresholds per rule
- Common special terms (e.g., technical abbreviations) added to recommended preset casing dictionary

### Fixed

- Sentence-case heading rule no longer flags digit-leading headings for capitalization
- Backtick code elements rule no longer flags English suffixes (e.g., "'s", "'d") on CLI flags

---

## [2.6.0] - 2026-02-11

Standardize preset defaults and expand casing dictionary.

### Added

- ADR, ADRs, and "GitHub Markdown Alerts" terms in the casing dictionary for correct sentence-case heading preservation

### Fixed

- Aligned list style defaults (MD004: dash, MD029: one) consistently across all three presets and their CLI/VS Code templates

---

## [2.5.0] - 2026-01-26

Autofix confidence system, machine-readable output, and setup wizard improvements.

### Added

- Three-tier autofix system with confidence-based categorization (auto-fix ≥0.7, needs-review 0.3–0.7, skip <0.3)
- Needs-review reporter for flagging ambiguous terms like "Word", "Go", "Swift" for human/AI verification
- Machine-readable JSON output for AI agent consumption
- Setup wizard `--all` flag to enable CI, scripts, and hooks in one command
- Setup wizard `--upgrade` flag to merge new config options while preserving customizations

### Fixed

- Sentence-case autofix now correctly preserves lowercase after multi-word special terms
- Reduced false positives for proper nouns, abbreviations, and code spans

---

## [2.4.0] - 2025-01-25

Identifier detection in backtick and sentence-case rules with false positive reductions.

### Added

- `snake_case` identifier detection in `backtick-code-elements` rule (e.g., `max_retries`, `user_name`, `fetch_data`)
- `camelCase` identifier detection in `backtick-code-elements` rule (e.g., `useEffect`, `useState`, `fetchData`)
- PascalCase identifier detection in `backtick-code-elements` rule (e.g., `MyComponent`, `HttpClient`, `XMLHttpRequest`)
- Code identifier preservation in `sentence-case-heading` rule to prevent incorrect lowercasing of programming constructs in headings

### Fixed

- Reduced false positives by exempting locale codes (en_US, zh_CN, ja_JP) from `snake_case` detection
- Reduced false positives by exempting brand names (iPhone, eBay, YouTube, LinkedIn) from `camelCase`/PascalCase detection
- Reduced false positives by exempting Mc/Mac surname patterns (McDonald, MacArthur) from identifier detection
- Improved placeholder detection and added documentation-related acronyms to reduce false positives

---

## [2.3.0] - 2025-12-09

New configuration options, native ESM distribution, and rule accuracy improvements.

### Added

- New `ignoreAfterEmoji` configuration option for `sentence-case-heading` rule to skip validation of headings following emoji prefixes
- New `placeholderPatterns` configuration option for `no-dead-internal-links` rule with word-boundary matching to customize placeholder detection patterns

### Changed

- Package entry point updated from `.markdownlint-rules/index.cjs` to `src/index.js` (native ESM) — update imports if referencing the package entry point directly
- Enhanced `backtick-code-elements` rule to distinguish domain names (like `example.com` in prose) from full URLs requiring backticks
- Improved placeholder detection in `no-dead-internal-links` using word boundaries to prevent false matches (e.g., "TODO" won't match "`PHOTODOC.md`")

### Fixed

- Reduced false positives in `sentence-case-heading` rule for bold text validation
- Fixed incorrect flagging of domain names in prose by `backtick-code-elements` rule

---

## [2.2.0] - 2025-11-06

External validation command, acronym-compound detection, and false positive reductions.

### Added

- New `npm run validate:external` command for validating rules against real-world markdown sources
- Configuration via `.markdownlint-trap-validation.jsonc` for specifying local files, directories, and GitHub repositories
- JSON and Markdown report generation with autofix safety statistics
- Enhanced acronym-compound detection in `sentence-case-heading` rule for patterns like "YAML-based", "API-driven", "HTML/CSS-based", "SQL/NoSQL-hybrid" with autofix suggestions
- Ambiguous term handling to reduce false positives for words that could be proper nouns or common nouns (e.g., "go", "rust", "word")
- Enhanced product name and timezone detection: timezone codes (UTC, GMT, EST, EDT, CST, CDT, MST, MDT, PST, PDT, AEST, AEDT, CET, CEST, JST, IST), product names (Auth0, Datadog, SendGrid, Pandoc, Microsoft Word), and technology terms (NoSQL, OAuth)

### Changed

- Improved `backtick-code-elements` rule accuracy with sentence boundary detection to prevent false positives on patterns like `computer.New` at sentence boundaries; excludes time ranges from network address detection

### Fixed

- Reduced false positives in `sentence-case-heading` for acronym-prefixed compounds
- Eliminated false positives for ambiguous terms in product/technology contexts
- Fixed incorrect flagging of valid sentence boundaries in `backtick-code-elements`

---

## [2.1.0] - 2025-11-06

Distribution improvements, Unicode support, and false positive reductions.

### Added

- Automated `package.json` bootstrapping for projects without Node.js setup — creates minimal config with lint scripts, runs `npm install`, preserves existing files, customizes project name from directory
- Global installation support with `npm link` integration in distribution script
- New installation scripts: `install-global.sh`, `link-to-projects.sh`, `unlink-from-projects.sh`
- Support for placeholder detection in `no-dead-internal-links` rule with `allowPlaceholders` configuration option

### Changed

- Enhanced `sentence-case-heading` rule with Unicode-aware emoji and internationalization support for accented, CJK, Arabic, Cyrillic, and other extended Unicode scripts
- Improved distribution script with directory creation support via `createDirs` option
- Rules now support both nested and direct configuration formats for better API compatibility
- Distribution now automatically creates local `node_modules/` symlinks for VS Code extension integration

### Fixed

- Reduced `backtick-code-elements` false positives for enumeration patterns (e.g., "Essential/Useful/Nice-to-have", "Value/Effort")
- Fixed false positives for BDD-style patterns (GIVEN/WHEN/THEN)
- Prevented incorrect flagging of WCAG contrast ratios (e.g., 4.5:1, 3:1)
- Fixed false positives for grammar pluralization patterns (e.g., "word(s)", "term(s)")
- Preserved multi-word special terms during autofix generation in `sentence-case-heading` rule
- Removed "breaking" and "breaking changes" from default casing dictionary to reduce false positives in general documentation

---

## [2.0.0] - 2025-10-30

Setup wizard, diagnostics, multi-project distribution, and built-in casing dictionary expansions.

### Added

- Setup wizard (`npx markdownlint-trap init`) with interactive preset selection and configuration file generation
- Diagnostics command (`npm run doctor`) to validate installation and configuration
- Multi-project distribution system for deploying configurations across multiple projects with wildcard support
- Rules build automatically when installing from git source
- Built-in support for standard all-caps terminology in `sentence-case-heading` rule: SemVer terms (PATCH, MINOR, MAJOR, BREAKING), GitHub Markdown Alerts (NOTE, TIP, IMPORTANT, WARNING, CAUTION), and SemVer
- Built-in support for multi-word product names: GitHub Actions, GitHub Projects
- Built-in support for Conventional Commit multi-word phrases: BREAKING Changes, npm Publishing

### Changed

- **Breaking**: Package `main` field now points to compiled output (`.markdownlint-rules/index.cjs`) instead of source (`src/index.js`); npm users need no action — git source users should run `npm run build` manually or rely on the postinstall hook
- Improved error messages in `npm run doctor` to distinguish between missing modules and syntax errors

### Fixed

- Reduced `backtick-code-elements` false positives for slash-containing text by 65–70%: absolute Unix paths, known directory prefixes (e.g., `src/`, `docs/`), and conceptual pairs like "Integration/E2E" and "pass/fail" are recognized as prose
- Fixed `sentence-case-heading` false positives for Conventional Commit phrases: "BREAKING Changes" and "npm Publishing"

### Security

- Added path validation in distribution script to prevent directory traversal attacks

---

## [1.7.1] - 2025-10-30

Rule consistency improvement for PM2-style terms.

### Changed

- PM2-style terms (containing numbers) are now correctly identified consistently across all rules

---

## [1.7.0] - 2025-09-17

Expanded casing dictionary, Setext heading support, and false positive reductions.

### Added

- Expanded casing dictionary with 50+ terms for emerging tech (AI, ML, LLMs), modern frameworks (`Next.js`, SvelteKit), and cloud services (DynamoDB, Supabase)
- Enhanced `no-dead-internal-links` rule to support Setext headings (`---` and `===`)
- `npm validate` script to check the development environment

### Fixed

- Reduced false positives by removing generic phrases from casing dictionary

---

## [1.6.0] - 2025-09-17

Three new rules, configuration presets, autofix safety, and performance enhancements.

### Added

- New rule: `no-dead-internal-links` to validate internal file links and heading anchors
- New rule: `no-literal-ampersand` to enforce replacing `&` with "and" in prose
- New rule: `no-bare-urls` to ensure all URLs are formatted as markdown links
- Configuration presets: `basic`, `recommended`, and `strict` for easier project setup
- Robust autofix safety system to prevent incorrect modifications
- Performance caching system for large documents
- Configuration validation system that integrates with `markdownlint`

### Fixed

- Resolved Mermaid diagram parsing error involving parentheses in node labels
- Corrected line break rendering in Mermaid diagrams by replacing `\n` with `<br/>`
- Fixed various violations in the `sentence-case-heading` rule, especially for bracketed headings and complex emojis

---

## [1.5.0] - 2025-06-28

Sentence-case improvements and casing dictionary consolidation.

### Added

- Exempted headings that start with inline code spans from sentence case rules

### Changed

- Improved the `sentence-case-heading` rule by consolidating all casing terms into a unified, expanded dictionary

---

## [1.4.0] - 2025-06-28

Custom rules directory support.

### Added

- Support for custom rules in a `.markdownlint-rules/` directory for easy extension

---

## [1.3.0] - 2025-06-27

Sentence-case autofix for bolded list items and false positive reductions.

### Added

- Enhanced the `sentence-case` rule to autofix bolded list items
- Expanded the special-cased terms dictionary with more tech acronyms and brand names

### Changed

- Extended the `sentence-case` rule to validate the leading words of bolded list items

### Fixed

- Improved regex patterns to avoid false positives for `host:port` formats, shell variables, and version numbers

---

## [1.2.0] - 2025-06-26

New rules, configurable proper nouns, and false positive reductions.

### Added

- Implemented the `no-bare-urls` rule with auto-fix capabilities
- Implemented the `backtick-code-elements` rule with auto-fix
- Enhanced `sentence-case-heading` rule to support user-configurable proper nouns
- Added detection for LaTeX math and shell commands to avoid false positives in multiple rules

### Changed

- Renamed `no-bare-urls` to `wt-no-bare-urls` — update rule references in configuration files

### Fixed

- Hardened custom rules against false positives for hyphens, tildes, and environment variables
- Improved multi-word proper noun handling in the `sentence-case` rule

---

## [1.1.0] - 2025-06-06

New backtick-code-elements rule and sentence-case improvements.

### Added

- The `backtick-code-elements` markdownlint rule
- Debug logging system for easier troubleshooting

### Changed

- Simplified `sentence-case` rule logic and improved its handling of special cases

---

## [1.0.0] - 2025-06-03

Initial stable release with ES Module migration.

### Added

- Initial stable release
- The `sentence-case-heading` markdownlint rule

### Changed

- **Breaking**: Migrated to ES Modules (`type: module`) — old import paths and rule structures are no longer valid

### Removed

- Support for old import paths and rule structures due to ES Module migration

---

## [0.3.0] - 2025-06-03

npm publication and ALL CAPS heading detection.

### Added

- Published the initial package to npm with an `index.js` entry point
- Enhanced the `sentence-case` rule to detect and handle ALL CAPS headings

### Fixed

- Prevented false positives for common abbreviations (e.g., `e.g.`, `i.e.`)
- Fixed issues with emoji-prefixed headings and bold text in the `sentence-case` rule

---

## [0.2.2] - 2025-05-31

False positive fixes for dot notation and bolded phrase detection.

### Fixed

- Fixed false positives in `backtick-code-elements` for technology names with dot notation (e.g., `Node.js`)
- Improved the `sentence-case` rule to correctly handle short, bolded phrases used as labels

---

## [0.2.1] - 2025-05-31

False positive fix for code keywords inside markdown links.

### Fixed

- Fixed a false positive in the `backtick-code-elements` rule where code keywords were flagged inside descriptive markdown links

---

## [0.2.0] - 2025-05-31

Configuration format flexibility and performance improvement.

### Added

- Alternative markdownlint configuration formats for improved flexibility

### Changed

- Optimized the `backtick-code-elements` rule for better performance with precompiled regex patterns

---

## [0.1.0] - 2025-05-30

Initial release.

### Added

- Initial release of `markdownlint-custom-rules`
- Introduced `sentence-case-headings-bold` and `backtick-code-elements` rules

[unreleased]: https://github.com/kynoptic/markdownlint-styleguide/compare/v4.1.2...HEAD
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
