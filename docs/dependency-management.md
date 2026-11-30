# Dependency management

## Overview

Dependencies are updated by hand. Two checks flag a dependency with a known vulnerability: GitHub vulnerability alerts, and the `security` job in CI. [ADR-006](adr/adr-006-manual-dependency-updates.md) records why the project has no automated update tool.

## Vulnerability alerts

GitHub vulnerability alerts are enabled for the repository. When a dependency in `package-lock.json` has a known vulnerability, GitHub lists it in the repository's Security tab and sends a notification. Automatic security-fix pull requests are off, so an alert never changes code on its own.

## Security checks in CI

The `security` job in `.github/workflows/ci.yml` runs on every push and pull request:

- `npm audit --omit=dev --audit-level=high` checks production dependencies. Run the same check locally with `npm run security`.
- osv-scanner checks the whole `package-lock.json`, development dependencies included. Documented exceptions live in `osv-scanner.toml`.

`npm run security` cannot see development dependencies, so a clean local run says nothing about them. Only osv-scanner covers those.

## Updating dependencies

1. List what is out of date with `npm outdated`.
2. Update one related group at a time, for example ESLint with its plugins, Jest with its plugins, or `markdownlint` with `markdownlint-cli2`.
3. For a major version, read the package's migration guide before updating.
4. Run `npm run validate` and `npm run lint:md`, then commit each group separately as `chore(deps): update <group> to <version>`.

## Overrides and held versions

The `overrides` block in `package.json` lifts vulnerable transitive dependencies to fixed versions when the package that pulls them in has not updated, so `osv-scanner.toml` needs no exceptions for them. Two entries need care:

- `glob@^10.0.0` raises every copy of glob 10, Jest's included, to a patched major.
- `babel-plugin-istanbul` gets `test-exclude` 7, outside the plugin's declared `^6` range. Version 6 calls `minimatch` and `glob` in forms the overridden versions removed, which crashed `jest --coverage`. The plugin uses only the `test-exclude` constructor and `shouldInstrument()`, which version 7 keeps.

`markdownlint-cli2` stays on its 0.22 line. Later releases move to `markdown-it` 15 and `markdownlint` 0.42, which change the token stream every rule reads, so an upgrade needs a full pass over the rules and their tests rather than a version bump.

## Responding to an alert

1. Open the alert in the Security tab to see the affected package, the vulnerable range, and the first fixed version.
2. Update the package, or the dependency that pulls it in, to a fixed version and run `npm run validate`.
3. When no fixed version exists or the vulnerable code path is unreachable, record the exception and its reason in `osv-scanner.toml` and dismiss the alert with that reason.

## Related

- [Manual dependency updates decision](adr/adr-006-manual-dependency-updates.md)
- CI configuration: `.github/workflows/ci.yml`
- Vulnerability scan exceptions: `osv-scanner.toml`
