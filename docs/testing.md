# Testing strategy and conventions

Run and understand the test suites for markdownlint-styleguide.

## Commands

### Run all tests

```bash
npm test                      # Run full test suite (unit + feature + integration)
npm run lint                  # ESLint code quality checks
```

### Run specific test suites

```bash
npm test -- tests/unit/       # Unit tests only (~200ms)
npm test -- tests/features/   # Feature/integration tests
npm run test:integration      # Integration scenarios
npm run test:performance      # Performance benchmarks
```

### Run individual test files

```bash
npm test tests/unit/sentence-case-classifier.test.js
npm test tests/features/sentence-case-passing.test.js
```

### Run specific test by name

```bash
npm test -- --testNamePattern="should_allow_autofix_for_high_confidence"
```

### Debug mode

Enable debug logging during tests:

```bash
DEBUG=markdownlint-styleguide* npm test
```

## Testing strategy

The project uses multi-layered testing to balance fast feedback with thorough validation. All tests run on Node.js `>=24.16.0`, the `engines` floor in `package.json`; `.mise.toml` pins the toolchain's major version.

### 🔬 Unit tests (`tests/unit/` and `src/rules/*.test.js`)

Unit tests verify isolated components with synthetic inputs:

- **Purpose**: Fast feedback (~200ms total), precise failure diagnosis, internal module validation
- **Scope**: Individual functions and modules, isolated from markdownlint
- **When to write**: Complex business logic, heuristics, validation functions, utility modules
- **Naming**: `test_should_<behavior>_when_<condition>` format for readability

**Example**: Test case classification without the full markdownlint pipeline:

```javascript
test('test_should_detect_title_case_when_multiple_words_capitalized', () => {
  const result = validateHeading('This Is Title Case');
  expect(result.valid).toBe(false);
  expect(result.reason).toMatch(/title case detected/i);
});
```

Representative unit test files:

- `src/rules/autofix-safety.test.js` - Safety layer confidence scoring and decision logic
- `tests/unit/sentence-case-classifier.test.js` - Case classification and validation heuristics
- `tests/unit/sentence-case-heading-functions.test.js` - Internal validation functions
- `tests/unit/sentence-case-fix-builder.test.js` - Auto-fix generation and transformations
- `tests/unit/sentence-case-token-extraction.test.js` - Token parsing from ATX headings
- `tests/unit/shared-heuristics.test.js` - Shared utility functions (acronym detection, segment preservation)

### 🧪 Feature tests (`tests/features/`)

Feature tests validate end-to-end rule behavior with realistic markdown:

- **Purpose**: Validate complete rule integration with markdownlint: parsing, violation detection, and auto-fix
- **Scope**: Full rule lifecycle from markdown input through markdownlint API to violation output
- **When to write**: Every rule feature, edge case, and user-facing behavior
- **Naming**: Descriptive test names matching expected behavior

**Example**: Test full rule integration with markdown fixtures:

```javascript
test('does not report violations for passing fixture', async () => {
  const options = {
    customRules: [sentenceRule],
    files: ['tests/fixtures/sentence-case/passing.fixture.md'],
    resultVersion: 3,
  };
  const results = await lint(options);
  expect(results[fixturePath]).toHaveLength(0);
});
```

A fixture test asserts the exact line numbers it expects to be reported, and that each expected violation carries or lacks a fix, rather than a count. A count stays green when one line stops being reported and another starts.

**Feature test categories**:

- Passing fixtures (valid markdown that should not trigger violations)
- Failing fixtures (invalid markdown that should trigger violations)
- Auto-fix validation (transformations and safety checks)
- Configuration validation (rule options and error handling)
- Edge cases (emoji, inline code, formatting interactions)

### 🔗 Integration tests (`tests/integration/`)

Integration tests validate rules against real-world repositories and combined rule scenarios:

- **Purpose**: Catch unexpected interactions, verify performance at scale, validate production use cases
- **Scope**: Multiple rules enabled simultaneously, large documents, external repositories
- **When to write**: Adding new rules, changing shared utilities, or addressing performance concerns
- **Examples**: `curated-repos.test.js`, `rule-combinations.test.js`, `real-world-patterns.test.js`

### ⚡ Performance tests (`tests/performance/`)

Performance tests check that rules meet latency and memory thresholds:

- **Purpose**: Prevent performance regressions, validate optimizations, establish baseline metrics
- **Scope**: Execution time, memory usage, garbage collection profiling, throughput
- **When to write**: After optimizations, when changing hot paths, or when adding new rules
- **Documentation**: See `tests/performance/README.md` for detailed usage and interpretation guide

Wall-clock benchmarks run only under `npm run test:performance`, whose configuration uses a single worker. The default `npm test` run excludes `tests/performance/` and keeps no tight timing thresholds, because parallel workers share the CPU and inflate timings past any tight threshold. Test that disabled telemetry costs nothing by asserting nothing is recorded, not by measuring time.

Run with garbage collection profiling:

```bash
npm run test:performance:gc
```

**Test files**:

- `rule-performance.test.js` - Rule execution benchmarks for all custom rules
- `autofix-safety.test.js` - Autofix safety classifier performance benchmarks
- `incremental-linting.test.js` - Incremental lint cache benchmarks
- `shared-utils-performance.test.js` - Code block, inline code, and memory benchmarks for the shared utilities

## Test quality principles

### Write behavioral tests

Test **observable behavior**, not implementation details:

```javascript
// Good: Tests behavior
test('test_should_preserve_acronyms_when_validating_headings', () => {
  const result = validateHeading('API and HTTP guide');
  expect(result.valid).toBe(true);
});

// Bad: Tests implementation
test('checks if preserveSegments was called', () => {
  const spy = jest.spyOn(module, 'preserveSegments');
  validateHeading('Some text');
  expect(spy).toHaveBeenCalled(); // Fragile, coupled to implementation
});
```

### Strategic mocking

Mock **external dependencies** (file system, APIs), not internal logic:

- Maximum 5 mocks per test
- 3:1 mock-to-assertion ratio
- Mock boundaries: markdownlint API, file I/O, network calls
- Don't mock: validation functions, heuristics, transformations

### Test both success and error paths

Cover boundaries, invalid inputs, and failure modes:

```javascript
describe('when_confidence_is_below_threshold', () => {
  test('should_block_autofix_and_require_manual_review', () => {
    const result = shouldApplyAutofix('sentence-case', 'PM2', 'pm2', {}, config);
    expect(result.safe).toBe(false);
    expect(result.requiresReview).toBe(true);
  });
});
```

## Intentional test overlap

> [!NOTE]
> Unit and feature tests intentionally overlap. Unit tests give fast feedback and pinpoint failures in isolated components. Feature tests verify real-world integration. This redundancy catches different bug classes and speeds up debugging.

**Example overlap**: `sentence-case-classifier.test.js` (unit) tests `validateHeading()` in isolation with synthetic inputs. `sentence-case-passing.test.js` (feature) validates the same logic through the full markdownlint pipeline with realistic markdown.

### Rationale for two test layers

Unit tests fail immediately when logic breaks, giving fast feedback. Feature tests catch integration issues across parsing, token extraction, and the markdownlint API. Each layer catches a different bug class: logic errors surface in unit tests, integration errors in feature tests. See the [rule architecture overview](architecture.md) for the design rationale.

## Test file naming conventions

All test files use the `*.test.js` suffix for Jest auto-discovery:

- **Unit tests**: `tests/unit/<module-name>.test.js` or `src/rules/<module>.test.js` (co-located)
- **Feature tests**: `tests/features/<rule-name>-<scenario>.test.js`
- **Integration tests**: `tests/integration/<scenario>.test.js`
- **Performance tests**: `tests/performance/<component>-performance.test.js` or `tests/performance/<benchmark-name>.test.js`

## When to write unit vs. feature tests

### Write unit tests when

- Testing complex logic in isolation (heuristics, classification, validation)
- Iterating rapidly on algorithms or decision trees
- Precise failure diagnosis matters (shared utilities, safety checks)
- Testing boundaries without markdownlint overhead

### Write feature tests when

- Validating end-to-end rule behavior with real markdown
- Testing auto-fix transformations and safety guardrails
- Verifying rule configuration options
- Covering edge cases with inline code, formatting, or emoji

### Write integration tests when

- Testing multiple rules enabled together
- Validating performance at scale
- Verifying compatibility with external repositories

## Fixtures

Markdown samples in `tests/fixtures/` are organized by rule:

```text
tests/fixtures/
├── sentence-case/
│   ├── passing.fixture.md
│   └── failing.fixture.md
├── backtick/
│   ├── passing.fixture.md
│   └── failing.fixture.md
└── ...
```

Feature tests reference fixtures via absolute paths. Integration tests also generate synthetic strings for specific edge cases.

## False positive validation

Use this validation loop to identify and fix false positives when improving rules:

1. **Run auto-fix on a consumer repository**:

   ```bash
   cd /path/to/consumer-repo
   npm install /path/to/markdownlint-styleguide  # Install local version
   npx markdownlint-cli2 --fix "**/*.md"
   ```

2. **Review changes with `git diff`** for false positives:
   - Abbreviation plurals incorrectly backticked (PRs, IDs, MCPs)
   - Product/brand names incorrectly backticked (CrowdStrike, SharePoint)
   - Common English phrases matched as code (e.g., "import them")
   - Proper nouns incorrectly lowercased (English, Civil War)
   - Filenames in headings incorrectly altered (`SKILL.md` → `Skill.md`)

   Record each finding as its shape, such as "an all-caps employer acronym beside a capitalized word", never as the consumer's text.

3. **Create failing tests** in `tests/features/false-positive-*.test.js` capturing each issue with invented text of the same shape, such as `## Working with ACME Data` or a person named `Morgan`. Never copy the consumer's text into a test, fixture, doc, or commit message.

4. **Fix the rules** by updating the relevant source:
   - `src/rules/shared-constants.js` for new terms in `casingTerms`, `camelCaseExemptions`, or `backtickIgnoredTerms`
   - `src/rules/backtick-code-elements.js` for pattern exclusions
   - `src/rules/sentence-case/case-classifier.js` for heading exemptions

5. **Verify fixes**: run `npm test` and re-run auto-fix on the consumer.

6. **Undo consumer changes** with `git checkout -- .` before committing markdownlint-styleguide fixes.

### Compare a rule change against `main`

A rule change can pass every test and still damage real documents, because the tests pin chosen examples. Before review, and again after each revision, run the rule from `main` and the rule from the branch over a read-only copy of each consumer repository, with only that rule enabled and the consumer's own configuration for it. Compare both the reports and the `--fix` output line by line. When counting report lines, match file paths that contain spaces, such as `^.+\.md:[0-9]+`; a pattern that stops at the first space undercounts. Report differences as counts and shapes, as in the loop above.

`tests/features/fp-regression-corpus.test.js` keeps one entry per false-positive class found this way. Each entry pairs a fixture that must report nothing with a true positive of the same class that must still be reported, so a fix cannot pass by muting the rule.

## False-positive audit round consolidation

Audit rounds are numbered files (`false-positive-audit-round<N>.test.js`) created during the [false positive validation](#false-positive-validation) loop. They accumulate over time and make the feature suite harder to navigate, so fold closed rounds into themed archives.

A round is eligible for consolidation only when its fixes are merged and all its tests are green on `main`. Consolidate when several closed rounds share a logical theme or when their combined size dominates the suite. Do not consolidate an open or in-progress round.

To consolidate, create `tests/features/false-positive-consolidated-<theme>.test.js` (use `rounds-<first>-<last>` when the rounds cover unrelated themes), move every `describe` block and `test` case from the source files into it while preserving the original labels, delete the source files, then run `npm test` to confirm nothing is lost.

### Naming convention

| File pattern | Purpose |
|---|---|
| `false-positive-audit-round<N>.test.js` | Open audit round (in progress or just merged) |
| `false-positive-consolidated-<theme>.test.js` | Archive of closed rounds grouped by theme |
| `false-positive-audit-fixes.test.js` | One-off fixes not tied to a numbered round |
| `false-positive-consumer-repo.test.js` | Consumer-specific regression tests (named by repo) |

## Notes

- Tests `import` ESM from `src/` directly via `babel-jest`; no build step required.
