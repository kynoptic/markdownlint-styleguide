# Setup and installation

Apply `markdownlint-styleguide` rules in another repo using `markdownlint-cli2`.

## Quick start

```bash
npm install -D github:kynoptic/markdownlint-styleguide#<tag> markdownlint-cli2
npx mdsg init --preset recommended --all
```

Replace `<tag>` with a [release tag](https://github.com/kynoptic/markdownlint-styleguide/tags). Without a tag, every install pulls whatever `main` holds that day.

This configures the CLI, VS Code integration, CI workflow, npm scripts, and pre-commit hooks. The CI workflow goes in `.gitea/workflows/` when the repo has that folder, because Gitea Actions then skips `.github/workflows/`; otherwise it goes in `.github/workflows/`.

```bash
npm run lint:md          # check for issues
npm run lint:md:fix      # auto-fix issues
```

For a lighter setup without CI or hooks, omit `--all`:

```bash
npx mdsg init --preset recommended
npx markdownlint-cli2 "**/*.md"
```

### Common tweaks

Disable a rule:

```jsonc
{
  "customRules": ["markdownlint-styleguide"],
  "config": {
    "extends": "markdownlint-styleguide/basic-markdownlint.jsonc",
    "no-literal-ampersand": false
  }
}
```

Add special terms for headings:

```jsonc
{
  "customRules": ["markdownlint-styleguide"],
  "config": {
    "extends": "markdownlint-styleguide/basic-markdownlint.jsonc",
    "sentence-case-heading": {
      "properNouns": ["GitHub", "JavaScript", "TypeScript"]
    }
  }
}
```

### Tips

- Start with the Basic preset. Move to Recommended or Strict when your team is ready.
- Run `--fix` locally. Keep CI non-fixing so violations stay visible in reviews.
- Scope globs for large repos (e.g., `docs/**/*.md`).

## Consumption methods

```mermaid
flowchart TD
  A[Start] --> B{How to consume?}
  B -- GitHub tag/commit --> C[Option A<br/>Git dependency]
  B -- Submodule OK --> D[Option B<br/>Git submodule]
  B -- Local dev only --> E[Option C<br/>npm link]
  B -- All projects --> F[Option D<br/>Global install]
  C --> G[Extend preset<br/>in .markdownlint-cli2.jsonc]
  D --> G
  E --> G
  F --> G
  G --> H[Run markdownlint-cli2]
```

### Option A: GitHub dependency (recommended)

- Install a [release tag](https://github.com/kynoptic/markdownlint-styleguide/tags): `npm i -D github:kynoptic/markdownlint-styleguide#<tag> markdownlint-cli2`
  - Or pin a commit: `npm i -D github:kynoptic/markdownlint-styleguide#<commit-sha> markdownlint-cli2`
- Configure `.markdownlint-cli2.jsonc`:

  ```jsonc
  {
    "customRules": ["markdownlint-styleguide"],
    "config": { "extends": "markdownlint-styleguide/basic-markdownlint.jsonc" },
    "globs": ["**/*.md", "!node_modules/**/*", "!dist/**/*"]
  }
  ```

- Run: `npx markdownlint-cli2 "**/*.md"` (add `--fix` to auto-fix)

### Option B: Git submodule

- Add: `git submodule add https://github.com/kynoptic/markdownlint-styleguide tools/markdownlint-styleguide`
- Configure `.markdownlint-cli2.jsonc`:

  ```jsonc
  {
    "customRules": ["./tools/markdownlint-styleguide/src/index.js"],
    "config": { "extends": "./tools/markdownlint-styleguide/basic-markdownlint.jsonc" },
    "globs": ["**/*.md", "!node_modules/**/*", "!dist/**/*"]
  }
  ```

- Run: `npx markdownlint-cli2 "**/*.md"`
- Update later: `git submodule update --remote --merge tools/markdownlint-styleguide`

### Option C: npm link (local development)

- From this repo: `npm link`
- In target repo: `npm link markdownlint-styleguide`
- Configure like Option A and run the linter. To unlink: `npm unlink markdownlint-styleguide --no-save`

### Option D: Global installation (works everywhere)

Works in all projects, including non-`Node.js` projects.

```bash
# Automated via distribution script
npm run dist:local

# Or manual installation
npm run install:global
```

**Benefits:**

- Works in any directory without `package.json`
- VS Code extension works automatically
- Single source of truth for rules

**Usage:**

```bash
cd ~/any-project
markdownlint-cli2 "**/*.md"
```

## Distribution system

The distribution system sets up all your projects with a single command.

### Configuration

Edit `.github/distribution.local.yml`:

```yaml
# Global installation (recommended)
globalInstall:
  enabled: true
  linkLocal: true  # Use npm link for local development

# VS Code settings distribution
targets:
  - name: vscode-recommended
    enabled: true
    src: templates/vscode-settings-recommended.jsonc
    dest:
      - ~/Projects/*/.vscode/settings.json

  - name: cli-recommended
    enabled: true
    src: templates/markdownlint-cli2-recommended.jsonc
    dest:
      - ~/Projects/*/.markdownlint-cli2.jsonc
```

A target's `merge`, `cleanDest`, and `createDirs` settings fall back to the file's `defaults` block, then to `false`. With `merge` on, a JSON or JSONC destination is merged one level deep: the template's value wins for a key both files define, keys only the destination defines are kept, and the template's comments survive. If the destination cannot be merged, the template overwrites it. A destination or wildcard containing `..` is rejected before it is expanded. A target with `skipIfExists` never overwrites an existing file.

### Available presets

- **Basic** - Minimal enforcement; good for getting started
- **Recommended** - Balanced defaults; fits most projects
- **Strict** - Maximum enforcement; targets high-quality documentation

### Commands

```bash
npm run dist:local:dry      # Preview changes
npm run dist:local          # Apply distribution

npm run link:projects:dry   # Preview project linking
npm run link:projects       # Link to all Node.js projects

npm run unlink:projects     # Unlink from all projects
```

## Package manager support

The distribution and linking scripts detect your package manager automatically:

| Lock file | Package manager | Command used |
|-----------|----------------|--------------|
| `pnpm-lock.yaml` | pnpm | `pnpm link <path>` |
| `yarn.lock` | yarn | `yarn link` |
| `bun.lockb` | bun | `bun link` |
| (default) | npm | `npm link` |

## VS Code integration

After distribution, VS Code:

- Loads custom rules from `markdownlint-styleguide`
- Uses the configured preset (`basic/recommended/strict`)
- Shows inline diagnostics and suggestions
- Offers autofix on save

**Requirements:**

- [markdownlint VS Code extension](https://marketplace.visualstudio.com/items?itemName=DavidAnson.vscode-markdownlint)
- Global installation OR project-level installation of `markdownlint-styleguide`

## Verification and troubleshooting

### Verify installation

```bash
# Check global installation
npm list -g markdownlint-styleguide
which markdownlint-cli2

# Check project linking
ls -la ~/my-project/node_modules/markdownlint-styleguide

# Test CLI
cd ~/any-project
markdownlint-cli2 --help
```

### Cannot find custom rules when extending the preset

Confirm that `markdownlint-styleguide` is installed (`npm list markdownlint-styleguide`) and that `.markdownlint-cli2.jsonc` references `customRules: ["markdownlint-styleguide"]` or the correct submodule path for Option B.

### No violations but expected rules

Confirm `.markdownlint-cli2.jsonc` extends the preset (Option A/C) or points to the submodule paths (Option B). Test with: `npx markdownlint-cli2 README.md`.

### Preset settings ignored, default rules running

`MD013` line-length errors at 80 columns mean markdownlint is running its defaults instead of the preset. Check that `config.extends` names a `*-markdownlint.jsonc` file. The `*-config.jsonc` files keep their rules under a nested `config` key, which `extends` does not read. `npx mdsg init --cli --upgrade --preset <level>` repoints a `*-config.jsonc` reference to the `*-markdownlint.jsonc` file of the same level and keeps your overrides.

### VS Code extension not loading rules

1. Verify `markdownlint-styleguide` is installed (globally or locally).
2. Check that `.vscode/settings.json` includes `markdownlint.customRules: ["markdownlint-styleguide"]`.
3. Reload the VS Code window: `Cmd+Shift+P` > "Reload Window".

### CLI not finding rules

1. Verify the global installation: `npm list -g markdownlint-styleguide`.
2. Check that `.markdownlint-cli2.jsonc` has the correct `customRules` path.
3. Reinstall: `npm run dist:local`.

### Pnpm projects failing to link

Use the distribution script, which handles pnpm with `pnpm link <path>`:

```bash
npm run link:projects
```

### Projects without `Node.js` not working

Use global installation (enabled by default):

```bash
npm run dist:local
```

The rules become available everywhere without requiring `package.json`.

## Automated updates

- **Renovate**: Match `markdownlint-styleguide` and group updates under "markdownlint rules".
- **Dependabot**: Allow `markdownlint-styleguide`; GitHub installs update on new tags.

Update markdownlint-styleguide across all projects:

```bash
# Pull latest changes
git pull

# Redistribute
npm run dist:local
```

Global installations take effect immediately in all projects.

## Advanced configuration

For per-rule overrides and autofix safety tuning, see the [configuration guide](configuration.md).
