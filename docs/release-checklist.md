# Release checklist

Checklist for releasing markdownlint-styleguide versions, aligned with semantic versioning and optimized for AI agent workflows.

## Pre-release validation

### Code quality gates

- [ ] **Complete validation**: `npm run validate` (runs lint and tests)
- [ ] **Performance tests pass**: `npm run test:performance`
- [ ] **Integration tests pass**: `npm run test:integration`
- [ ] **External validation passes** (optional): `npm run test:integration:external`
- [ ] **Husky hooks are functional**: Test that pre-commit and pre-push hooks run correctly

### Version determination

Follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html) strictly. Analyze commit messages and actual code changes:

- [ ] **PATCH (`x.y.Z`)**: Bug fixes, type annotations, test improvements, documentation, internal refactoring
- [ ] **MINOR (`x.Y.0`)**: New features, new CLI commands, new user-facing functionality
- [ ] **MAJOR (`X.0.0`)**: Breaking changes, API changes, removed functionality

**Critical**: Use the lowest increment unless commit messages and code diffs both confirm a higher one.

### Evidence analysis

- [ ] **Review commit history**: `git log --oneline $(git describe --tags --abbrev=0)..HEAD`
- [ ] **Review code changes**: `git diff $(git describe --tags --abbrev=0)..HEAD`
- [ ] **Verify no breaking changes** unless intentional for a major release
- [ ] **Confirm new features** are user-facing, not just internal improvements

## Changelog preparation

- [ ] **Update `CHANGELOG.md`** following [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) format
- [ ] **Move items from [Unreleased]** to new version section
- [ ] **Categorize changes**:
  - `Added` for new features
  - `Changed` for modified existing functionality
  - `Deprecated` for features scheduled for removal
  - `Removed` for removed features
  - `Fixed` for bug fixes
  - `Security` for vulnerability fixes
- [ ] **Include date** in ISO format (YYYY-MM-DD)
- [ ] **Add comparison links** at bottom of file

## Package preparation

- [ ] **Update `package.json` version** to match release version
- [ ] **Verify `package.json` metadata**: description, keywords, repository
- [ ] **Check dependencies** for currency and security
- [ ] **Validate `package.json`** with `npm pack --dry-run`
- [ ] **Update the starter template pin**: set the `markdownlint-styleguide` tag in `templates/package.json` to the new version; a unit test fails until the two match

## Documentation updates

- [ ] **Update version references** in documentation
- [ ] **Review config documentation**: confirm `docs/configuration.md` (hand-maintained) reflects any rule or preset changes
- [ ] **Update `README.md`** if new features need documentation
- [ ] **Verify example configurations** still work
- [ ] **Update rule documentation** if rules have changed

## Distribution verification

- [ ] **Dry-run pack**: `npm pack --dry-run` — verify included files
- [ ] **Test installation** in a clean directory:

  ```bash
  cd /tmp && mkdir test-install && cd test-install
  npm init -y
  npm install /path/to/markdownlint-styleguide
  # Test basic functionality
  ```

## Release execution

### Git workflow

- [ ] **Commit all changes**: `git add -A && git commit`
- [ ] **Create release tag**: `git tag -a v1.x.y -m "Release v1.x.y"`
- [ ] **Push changes**: `git push github main`
- [ ] **Push the tag**: `git push github v1.x.y`

### GitHub release

- [ ] **Create GitHub release** from tag
- [ ] **Copy changelog entries** into release notes
- [ ] **Attach additional assets** if needed
- [ ] **Mark as pre-release** for beta/alpha versions

## Post-release validation

- [ ] **Install from the tag** in a scratch project: `npm install --save-dev github:kynoptic/markdownlint-styleguide#v1.x.y`
- [ ] **Test basic functionality** on sample Markdown files
- [ ] **Verify documentation links** resolve correctly
- [ ] **Monitor for issues** during the first 24 hours

## Rollback procedures

If a critical issue surfaces:

- [ ] **Release a hotfix tag** with the fix rather than changing the broken one
- [ ] **Never move or delete a published tag**: consumer lockfiles pin the commit a tag pointed to, so a moved tag breaks their `npm ci`
- [ ] **Notify users** via GitHub issues and release notes
- [ ] **Add migration notes** to documentation for a breaking fix

## Agent workflow integration

Both humans and AI agents use this checklist:

### For AI agents

- [ ] **Verify all automated checks** pass before proceeding
- [ ] **Use atomic release workflow**: commit changelog and version bump together
- [ ] **Validate semantic versioning** against evidence
- [ ] **Generate changelog entries** from conventional commits
- [ ] **Run dry-run validation** before tagging

### Human oversight

- [ ] **Review AI-generated changelog** for accuracy
- [ ] **Verify version increment** matches actual changes
- [ ] **Approve the tag push**
- [ ] **Monitor post-release** metrics and feedback

## Maintenance notes

- **Update this checklist** as the release process evolves
- **Review checklist effectiveness** after each release
- **Keep security practices** current with npm best practices
- **Back up** critical release artifacts
