# Agent handbook

## Targeted tests

- `npm test -- --testNamePattern="test name"` — Run by name.
- `npm test tests/features/specific-file.test.js` — Run single file.

## Worktrees

A new git worktree runs no hooks until `.husky/_` exists, because `core.hooksPath` is relative and `npm install` generates that folder. Run `npm ci` in the worktree, then confirm a hook refuses a bad commit message before committing.

## Coding style

- Kebab-case rule filenames. Named exports for utilities. 2-space indent.
- JSDoc typedefs for public rule helpers.
- `docs/configuration.md` documents the preset tiers (`*-markdownlint.jsonc` and their `*-config.jsonc` twins) by hand, so update it when a preset changes.

## Rules and testing

See `docs/rules.md` for the full rule reference and `docs/testing.md` for test strategy and conventions.

## False positive validation

Always validate rule changes against a consumer repository before merging. Follow the 6-step loop documented in `docs/testing.md#false-positive-validation`.

## Private text

Never copy text from the user's other repositories (including the consumer repositories used for false-positive validation), personal files, or archived pull-request and issue discussions into this repository: not into code, tests, fixtures, docs, commit messages, or pull-request text. Describe the behavior in your own words and invent an example of the same shape, such as `## Working with ACME Data` for a heading with an employer acronym or `Morgan` for a person's name. The pre-commit and commit-msg hooks refuse registered private terms; when one blocks a commit, rewrite the text with invented examples. Never bypass the hooks with `--no-verify`, and never edit the term list.
