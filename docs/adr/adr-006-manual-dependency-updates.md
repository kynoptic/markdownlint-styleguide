# ADR 006: Manual dependency updates with vulnerability alerts

## Status

Accepted (2026-11-29). Supersedes ADR-003.

## Context

ADR-003 adopted Renovate, which ran as a scheduled GitHub Actions workflow and authenticated with a `RENOVATE_TOKEN` repository secret. When the repository was re-created, that secret did not carry over, and no copy of the token existed to restore it.

Restoring automated updates would have meant one of three things: creating and rotating a new personal access token, granting a third-party app access to the repository, or rebuilding the update policy in Dependabot's configuration.

The project has a single maintainer, a small dependency set, and a CI security job that already checks every push and pull request.

## Decision

Remove automated dependency updates. Update dependencies by hand, and rely on two signals to catch vulnerable dependencies:

- GitHub vulnerability alerts, enabled as a repository setting, which report a dependency with a known vulnerability in the Security tab and as a notification. Automatic security-fix pull requests stay off.
- The `security` job in `.github/workflows/ci.yml`, which runs `npm audit` on production dependencies and osv-scanner over the whole lockfile on every push and pull request.

## Rationale

Vulnerability alerts cover the gap that matters most without automation: they flag a vulnerable dependency even when nothing is pushed for weeks. They need no token, no app, and no configuration file. Routine version bumps carry little value for a project this size, and batching them by hand when convenient costs less than maintaining the automation.

## Alternatives considered

- *Renovate GitHub App*: keeps the existing configuration and policy with no token, but grants a third-party app write access to the repository.
- *Renovate with a new token*: keeps the setup exactly, but the token expires and has to be created, stored, and rotated.
- *Dependabot version updates*: built into GitHub with no token, but the batching and automerge policy would have to be rebuilt, automerge needs a workflow and a required-check rule on `main`, and ADR-003's tested configuration would be discarded.

## Consequences

- Positive: no token, app, or update configuration to maintain; no automated pull requests to review or merge.
- Negative / risks: routine updates happen only when the maintainer runs them, so dependencies drift between update passes. A vulnerability is still flagged, but its fix is a manual step.
- Follow-ups: run an update pass periodically and whenever an alert arrives, following the dependency management guide.

## References

- ADR-003: Automated dependency updates with Renovate
- The dependency management guide in `docs/dependency-management.md`
