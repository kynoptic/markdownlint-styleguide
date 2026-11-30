# Architecture Decision Records

This directory contains Architecture Decision Records (ADRs) documenting
significant architectural choices in the markdownlint-styleguide project.

## About ADRs

An ADR captures the context, decision, alternatives, and consequences of an
important architectural choice. ADRs help future maintainers understand why
the system is designed the way it is, not just how it works.

## When to create an ADR

Create an ADR when making decisions about:

- System architecture and module boundaries
- Technology choices (libraries, frameworks, build tools)
- Design patterns and coding conventions
- Performance vs. maintainability tradeoffs
- Security or safety mechanisms

## ADR format

Each ADR follows this structure:

1. **Status** - Proposed, Accepted, Deprecated, Superseded
2. **Context** - The problem or situation requiring a decision
3. **Decision** - The chosen approach and implementation details
4. **Alternatives considered** - Other approaches evaluated and why they were rejected
5. **Consequences** - Benefits, tradeoffs, and migration impact

## Naming convention

Files are named `adr-NNN-short-title.md` where:

- `NNN` is a zero-padded sequential number (001, 002, 003...)
- `short-title` is a kebab-case description

## Index

- [ADR-001: Autofix safety strategy](adr-001-autofix-safety-strategy.md) -
  Confidence-based safety system for preventing false positive autofixes
- [ADR-002: Native ESM distribution](adr-002-native-esm-distribution.md) -
  Eliminating Babel transpilation in favor of native ES modules
- [ADR-003: Automated dependency updates](adr-003-automated-dependency-updates.md) -
  Renovate-based automation for dependency management (superseded by ADR-006)
- [ADR-004: v1.7.0 refactoring initiative](adr-004-refactoring-2025.md) -
  Architectural decisions from the modular decomposition refactor
- [ADR-005: Shared line-scanning context helper](adr-005-shared-line-scanning-context.md) -
  Centralized document context detection shared across rules
- [ADR-006: Manual dependency updates](adr-006-manual-dependency-updates.md) -
  Manual updates with GitHub vulnerability alerts and CI security checks
- [ADR-007: Withhold uncertain autofixes](adr-007-withhold-uncertain-autofixes.md) -
  Report without a fix rather than repair a fix that could damage text
- [ADR-008: One derivation per decision](adr-008-one-derivation-per-decision.md) -
  Compute each shared answer once so checker and fixer cannot disagree
- [ADR-009: No advisory findings](adr-009-no-advisory-findings.md) -
  Never report an uncertain finding, since every markdownlint violation fails
- [ADR-010: Precision over recall](adr-010-precision-over-recall.md) -
  Heuristics report only on positive evidence and accept known misses
- [ADR-011: Incremental lint cache](adr-011-incremental-lint-cache.md) -
  Opt-in per-file result cache with link-dependency invalidation
