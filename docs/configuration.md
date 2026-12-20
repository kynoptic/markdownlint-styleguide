# Configuration and presets

## Getting started

```jsonc
{
  "customRules": ["markdownlint-styleguide"],
  "config": { "extends": "markdownlint-styleguide/basic-markdownlint.jsonc" }
}
```

## Presets

All three presets share a common set of standard markdownlint opinions:

| Rule | Setting | Rationale |
|------|---------|-----------|
| `MD004` | `dash` | Consistent unordered list marker |
| `MD013` | `false` | Line length is universally noisy |
| `MD029` | `one` | All-ones numbering is easy to reorder |

Presets differ in custom rule coverage and standard rule relaxations:

| | Basic | Recommended | Strict |
|---|---|---|---|
| Custom rules | 2 (sentence-case, backticks) | All | All |
| `MD041` first-line-h1 | off | off | **on** |
| `MD024` duplicate heading | on | off | on |
| `MD036` emphasis as heading | on | off | on |
| `MD060` table-column-style | `any` | **`compact`** | `any` |

- **Basic** (`basic-markdownlint.jsonc`) — high-signal custom rules only
- **Recommended** (`recommended-markdownlint.jsonc`) — all custom rules, pragmatic relaxations for real-world docs
- **Strict** (`strict-markdownlint.jsonc`) — all custom rules, only `MD013` relaxed

Each preset ships in two forms with identical rules:

- `<level>-markdownlint.jsonc` holds the rules flat, the form markdownlint's `extends` reads. Point `config.extends` at this file.
- `<level>-config.jsonc` holds the same rules in the `.markdownlint-cli2.jsonc` layout, nested under a `config` key. `extends` does not read that key, so a config that extends this file runs markdownlint's default rules instead of the preset.

### Extend the recommended preset

```jsonc
{
  "customRules": ["markdownlint-styleguide"],
  "config": { "extends": "markdownlint-styleguide/recommended-markdownlint.jsonc" }
}
```

## Templates

Bootstrap starters in `templates/` for new consumer repos:

- `markdownlint-cli2-*.jsonc` — for CLI usage (CI pipelines, pre-commit hooks). Uses `extends` to inherit from the corresponding flat preset.
- `vscode-settings-*.jsonc` — for the VS Code markdownlint extension (different config shape)

CLI templates use `extends` to inherit all rules from the flat `<level>-markdownlint.jsonc` preset. They also include `"gitignore": true` so markdownlint-cli2 skips `node_modules` and any other paths listed in `.gitignore` by default. Distribution creates these once via `skipIfExists` and never overwrites them, so repo-specific overrides are preserved.

## Consumer repo setup

A consumer repo's `.markdownlint-cli2.jsonc` should extend the preset and add only repo-specific overrides:

```jsonc
{
  "customRules": ["markdownlint-styleguide"],
  "config": {
    "extends": "markdownlint-styleguide/recommended-markdownlint.jsonc",
    // Repo-specific overrides below
    "sentence-case-heading": {
      "acronyms": ["SSO", "OIDC"],
      "properNouns": ["Acme", "Okta"]
    }
  }
}
```

When the preset is updated upstream, every consumer automatically inherits the new rules with no redistribution needed. To add repo-specific ignores, add them at the top level alongside `config`:

```jsonc
{
  "ignores": ["vendor/**", "third_party/**"],
  "customRules": ["markdownlint-styleguide"],
  "config": {
    "extends": "markdownlint-styleguide/recommended-markdownlint.jsonc"
  }
}
```

## Configuration flow

```mermaid
flowchart TD
  A[Your config<br/>extends preset] --> B[Preset file]
  B --> C[customRules<br/>rules from src/]
  C --> D[markdownlint engine]
  D --> E[Rules run on Markdown]
  E --> F{Violations?}
  F -- yes --> G[Report + fixes]
  F -- no --> H[Pass]
```

---

## `sentence-case-heading` (SC001)

- `acronyms`: string[] — Acronyms that must be uppercase. The lowercase or mixed-case form is flagged and fixed to the configured uppercase form (e.g. `cefr` → `CEFR`).
- `properNouns`: string[] — Proper nouns whose capitalized form is allowed. The lowercase common-word homograph is **not** flagged, so adding `Craft` permits both `Craft` and the everyday word `craft`.
- `ignoreAfterEmoji`: boolean (default: false) — Check only the text before the first emoji in a heading or bold label, for status markers such as `## Release plan 🚧 Waiting On Review`. An emoji inside a code span does not count.
- `autofixSafety`: object — Scores that decide which fixes apply, go to review, or are withheld; see [autofix safety tuning](#autofix-safety-tuning).
- Deprecated: `specialTerms` — Alias for `properNouns`; existing configs keep working. `technicalTerms` is also deprecated. Prefer `acronyms` for terms that must be uppercase and `properNouns` for terms that merely allow a capitalized form.

Configured `acronyms` and `properNouns` add to the built-in dictionary rather than replacing it, and both count when the rule decides whether an underscore name such as `IO_Error` is a code identifier.

Defaults: The built-in dictionary holds official product and brand names (`GitHub Actions`) and common technical acronyms. Generic feature names stay in sentence case, so "API reference" is never forced to capitals. Names that are also everyday words, such as "Time Machine", are left out; add them to a project's `properNouns`. Fixable: Yes, except where the fix is withheld; see the [rule reference](rules.md#automatic-fix).

---

## `backtick-code-elements` (BCE001)

- `ignoredTerms`: string[] — Terms to ignore beyond the built-in list.
- `skipCodeBlocks`: boolean (default: true) — Skip fenced/indented code blocks.
- `skipMathBlocks`: boolean (default: true) — Skip LaTeX `$$` math blocks.
- `detectPascalCase`: boolean (default: false) — Flag PascalCase identifiers as code. Opt-in because brand names (`GitHub`, `PowerPoint`) are PascalCase and would otherwise be false positives.
- `autofixSafety`: object — Scores that decide which fixes apply, go to review, or are withheld; see [autofix safety tuning](#autofix-safety-tuning).

Fixable: Yes.

---

## `no-bare-url` (BU001)

- `allowedDomains`: string[] — Domains exempt from bare URL reporting.
- `autofixSafety`: object — Scores that decide which fixes apply, go to review, or are withheld; see [autofix safety tuning](#autofix-safety-tuning).

Fixable: Yes (wrap in `<...>`). The rule scans raw text, so it needs no markdown-it `linkify` setting.

---

## `no-dead-internal-links` (DL001)

- `ignoredPaths`: string[] — Paths to exclude from link target checks.
- `checkAnchors`: boolean (default: true) — Validate `#anchors` against headings. Anchors use GitHub-style slugs that retain Unicode letters and strip punctuation, so a heading "Diátaxis" resolves to `diátaxis`.
- `allowedExtensions`: string[] (default: ["`.md`", "`.markdown`"]) — Extensions to append when resolving extensionless links.
- `allowPlaceholders`: boolean (default: true) — Skip placeholder-looking targets (e.g. `path/to/file`). Set to `false` to flag them.
- `placeholderPatterns`: string[] — Patterns that mark a target as a placeholder. Replaces the built-in list rather than adding to it; the [rule reference](rules.md#placeholders) lists the defaults and how matching works.
- `linkBase`: `"file"` | `"root"` (default: `"file"`) — How relative links such as `docs/guide.md` resolve: from the linking file's folder, or from the repository root. Same-file anchors are unaffected, and a link beginning with `/` is checked as an absolute path on disk under either setting.
- `repoRoot`: string (default: auto-detected) — Repository root used when `linkBase` is `"root"`. When omitted, detected by walking up to the nearest `.git` marker.

Fixable: No.

---

## `no-literal-ampersand` (NLA001)

- `exceptions`: string[] — Phrases where `&` is allowed (e.g., `R&D`), added to the defaults `R&D`, `Q&A`, `M&A`, `S&P`, and `AT&T`. Only the ampersand inside a listed phrase is exempt; another ampersand on the same line is still reported.
- `skipCodeBlocks`: boolean (default: true) — Skip fenced/indented code blocks.
- `skipInlineCode`: boolean (default: true) — Skip inline code spans.
- `autofixSafety`: object — Scores that decide which fixes apply, go to review, or are withheld; see [autofix safety tuning](#autofix-safety-tuning).

Fixable: Yes (replace `&` with `and`).

---

## `date-time-consistency` (DTC001)

- `timezone`: string (default: `America/New_York`) — IANA timezone the numbered date is interpreted in.
- `defaultYear`: number | null (default: `null`) — Year assumed when a date omits it and no earlier date on the line gives one; with `null`, such a date and any time after it are not checked.

Off by default in the `basic` preset; on in `recommended` and `strict`.

Fixable: Yes for weekday, abbreviation, and offset mismatches. DST transition edge hours (skipped or ambiguous) are flagged lint-only.

See the [rule reference](rules.md) for the validation model and examples.

---

## Autofix safety tuning

markdownlint-styleguide scores each automatic fix from SC001, BCE001, BU001, and NLA001 for confidence, and the score picks one of three tiers. Every tier reports the violation; the tier decides only what happens to the fix.

| Tier | Default threshold | Behavior |
|------|-------------------|----------|
| Auto-fix | >= 0.7 | Applied with `--fix` |
| Needs review | 0.3 -- 0.7 | Not applied; added to the needs-review report |
| Skip | < 0.3 | Not applied |

The needs-review report lives in the linting process. Read it after a run with `getNeedsReviewReporter()` from the package's main export. BU001 fixes score 0.9 and NLA001 fixes 0.85, so for those two rules the settings below decide whether a fix leaves the auto-fix tier.

Tune each rule with its own `autofixSafety` object. A setting left out keeps its default, so `"autofixSafety": {}` behaves like no setting. An invalid setting is reported as a `Configuration Error` and ignored, and the rule then runs on the defaults.

- `enabled`: boolean (default: true) — `false` turns the scoring off, so every fix the rule builds applies. BCE001 still withholds a fix that would wrap a URL, insert a backtick inside a word, or wrap text that reads as prose.
- `confidenceThreshold`: number from 0 to 1 (default: 0.7) — Lowest score that applies a fix.
- `reviewThreshold`: number from 0 to 1 (default: 0.3) — Lowest score that sends a fix to the needs-review report. It may not be above `confidenceThreshold`.
- `safeWords` and `unsafeWords`: string[] — Raise or lower the score, described below.
- `alwaysReview` and `neverFlag`: string[] — Send a fix to review, or withhold it, described below.

### Adjust confidence thresholds

```jsonc
{
  "config": {
    "extends": "markdownlint-styleguide/recommended-markdownlint.jsonc",
    "sentence-case-heading": {
      "autofixSafety": {
        "confidenceThreshold": 0.8,
        "reviewThreshold": 0.4
      }
    }
  }
}
```

### Safe and unsafe words

Both lists nudge the confidence score that picks a fix's tier:
boosting pushes a fix toward auto-apply, penalizing demotes it toward review.
Each matches the text the fix changes by exact, case-insensitive string (not
substring), and a word may not appear in both lists. That text is the flagged
token for BCE001, the URL for BU001, and `&` for NLA001; for SC001 it is the
whole heading or bold label, so a single word matches only a one-word heading.
Configured `safeWords`, `unsafeWords`, `alwaysReview`, and `neverFlag` lists
add to the built-in lists rather than replacing them; the scalar settings
replace their defaults.

- `safeWords` (+0.3): the term is unambiguously code, so apply the fix
  automatically — e.g. tool names like `webpack`.
- `unsafeWords` (-0.5): the term is a homograph that is often ordinary prose
  (`spring`, `rust`, `swift`), so route the fix to needs-review instead of
  guessing. This tilts toward caution; it does not veto the fix. To suppress or
  always-review a term outright, use `neverFlag` or `alwaysReview` below.

```jsonc
{
  "config": {
    "backtick-code-elements": {
      "autofixSafety": {
        "safeWords": ["webpack", "babel", "eslint"],
        "unsafeWords": ["spring", "rust", "swift"]
      }
    }
  }
}
```

### Force review or withhold specific terms

Both lists match when the text the fix changes contains the term, ignoring case.

- `alwaysReview`: send the fix to the needs-review report whatever its score.
- `neverFlag`: withhold the fix and leave it out of the needs-review report. The violation is still reported.

```jsonc
{
  "config": {
    "backtick-code-elements": {
      "autofixSafety": {
        "alwaysReview": ["legacy-widget"],
        "neverFlag": ["example-tool"]
      }
    }
  }
}
```

### Disable safety checks entirely

```jsonc
{
  "config": {
    "sentence-case-heading": {
      "autofixSafety": { "enabled": false }
    }
  }
}
```

## Override individual rules

Extend a preset and override specific rules:

```jsonc
{
  "config": {
    "extends": "markdownlint-styleguide/recommended-markdownlint.jsonc",
    "sentence-case-heading": {
      "acronyms": ["SSO"],
      "properNouns": ["GraphQL", "OAuth"]
    },
    "no-literal-ampersand": false,
    "MD024": true,
    "no-dead-internal-links": {
      "ignoredPaths": ["vendor", "third_party"]
    }
  }
}
```

> [!WARNING]
> Your overrides must be in the same `config` block as `extends`. A second `config` key silently replaces the first.

### Debug autofix decisions

```bash
DEBUG=markdownlint-styleguide* npx markdownlint-cli2 --fix "**/*.md"
```

## Migration notes

Deprecated options and their replacements:

| Rule | Deprecated | Replacement |
|------|------------|-------------|
| `sentence-case-heading` | `specialTerms`, `technicalTerms` | `acronyms` (must be uppercase) and `properNouns` (capitalized form allowed) |

`specialTerms` forced casing both ways — adding a proper noun to allow its capitalized form also flagged the lowercase homograph. Split terms into `acronyms` for casing that is required and `properNouns` for casing that is merely allowed. `specialTerms` continues to work as a deprecated alias for `properNouns`.
