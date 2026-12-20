/**
 * @fileoverview Unit tests for init.cjs setup wizard
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import { execSync, spawnSync } from 'child_process';
import { parse as parseJsonc } from 'jsonc-parser';

const scriptPath = path.resolve('./scripts/init.cjs');
const cliPath = path.resolve('./scripts/cli.cjs');

describe('cli.cjs', () => {
  let tempDir;

  beforeEach(() => {
    const timestamp = new Date().getTime();
    tempDir = path.join(process.cwd(), 'tests', 'tmp', 'cli-test-' + timestamp);
    fs.mkdirSync(tempDir, { recursive: true });
  });

  afterEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  describe('subcommand routing', () => {
    it('should run init by default when no subcommand given', () => {
      const output = execSync('node ' + cliPath + ' --preset recommended --dry-run', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('markdownlint-styleguide setup wizard');
    });

    it('should run init when init subcommand given', () => {
      const output = execSync('node ' + cliPath + ' init --preset recommended --dry-run', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('markdownlint-styleguide setup wizard');
    });

    it('should run doctor when doctor subcommand given', () => {
      const output = execSync('node ' + cliPath + ' doctor', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('markdownlint-styleguide diagnostics');
    });

    it('should show help with --help flag', () => {
      const output = execSync('node ' + cliPath + ' --help', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('markdownlint-styleguide');
      expect(output).toContain('init');
      expect(output).toContain('doctor');
    });

    it('should exit 1 and print usage to stderr when the command is unknown', () => {
      const result = spawnSync(process.execPath, [cliPath, 'bogus'], {
        encoding: 'utf8',
        cwd: tempDir,
        input: '',
        timeout: 30000,
      });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain('bogus');
      expect(result.stderr).toContain('Usage:');
      expect(result.stdout).not.toContain('setup wizard');
    });
  });
});

describe('init.cjs', () => {
  let tempDir;

  beforeEach(() => {
    // Create temp directory for testing
    const timestamp = new Date().getTime();
    tempDir = path.join(process.cwd(), 'tests', 'tmp', 'init-test-' + timestamp);
    fs.mkdirSync(tempDir, { recursive: true });
  });

  afterEach(() => {
    // Clean up temp directory
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  describe('help flag', () => {
    it('should display help message with --help flag', () => {
      const output = execSync('node ' + scriptPath + ' --help', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('mdsg init');
      expect(output).toContain('Usage:');
      expect(output).toContain('--preset');
      expect(output).toContain('--vscode');
      expect(output).toContain('--cli');
      expect(output).toContain('--force');
      expect(output).toContain('--dry-run');
    });
  });

  describe('argument validation', () => {
    const runInit = (args) => spawnSync(process.execPath, [scriptPath, ...args], {
      encoding: 'utf8',
      cwd: tempDir,
      input: '',
      timeout: 30000,
    });

    it('should exit 1 and name the flag when an unknown flag is given', () => {
      const result = runInit(['--bogus']);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain('--bogus');
      expect(result.stdout).not.toContain('setup wizard');
    });

    it('should exit 1 and name the argument when a positional argument is given', () => {
      const result = runInit(['basic']);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain('basic');
      expect(result.stdout).not.toContain('setup wizard');
    });

    it('should exit 1 and list the valid presets when the preset is unknown', () => {
      const result = runInit(['--preset', 'nope']);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain('nope');
      expect(result.stderr).toContain('basic');
      expect(result.stderr).toContain('recommended');
      expect(result.stderr).toContain('strict');
      expect(result.stdout).not.toContain('setup wizard');
    });

    it('should exit 1 when --preset is given without a value', () => {
      const result = runInit(['--preset']);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain('--preset');
      expect(result.stdout).not.toContain('setup wizard');
    });

    it('should create the named preset when the preset is joined with an equals sign', () => {
      const result = runInit(['--preset=basic', '--cli']);

      expect(result.status).toBe(0);
      const content = fs.readFileSync(path.join(tempDir, '.markdownlint-cli2.jsonc'), 'utf8');
      expect(parseJsonc(content).config.extends).toBe('markdownlint-styleguide/basic-markdownlint.jsonc');
    });

    it('should exit 1 and list the valid presets when an equals-joined preset is unknown', () => {
      const result = runInit(['--preset=nope']);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain('nope');
      expect(result.stderr).toContain('recommended');
      expect(result.stdout).not.toContain('setup wizard');
    });

    it('should exit 1 when the equals-joined preset is empty', () => {
      const result = runInit(['--preset=']);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain('--preset');
      expect(result.stdout).not.toContain('setup wizard');
    });
  });

  describe('dry-run mode', () => {
    it('should not create files in dry-run mode with --preset', () => {
      const output = execSync('node ' + scriptPath + ' --preset recommended --dry-run', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('[DRY RUN MODE');
      expect(output).toContain('Would write');
      expect(output).toContain('Run without --dry-run to apply changes');

      // Verify no files were created
      const cliConfig = path.join(tempDir, '.markdownlint-cli2.jsonc');
      const vscodeConfig = path.join(tempDir, '.vscode', 'settings.json');
      expect(fs.existsSync(cliConfig)).toBe(false);
      expect(fs.existsSync(vscodeConfig)).toBe(false);
    });
  });

  describe('preset selection', () => {
    it('should create CLI config with basic preset', () => {
      execSync('node ' + scriptPath + ' --preset basic --cli', {
        cwd: tempDir,
      });

      const cliConfig = path.join(tempDir, '.markdownlint-cli2.jsonc');
      expect(fs.existsSync(cliConfig)).toBe(true);

      const content = fs.readFileSync(cliConfig, 'utf8');
      expect(content).toContain('Basic configuration');
      expect(parseJsonc(content).config.extends).toBe('markdownlint-styleguide/basic-markdownlint.jsonc');
    });

    it('should create CLI config with recommended preset', () => {
      execSync('node ' + scriptPath + ' --preset recommended --cli', {
        cwd: tempDir,
      });

      const cliConfig = path.join(tempDir, '.markdownlint-cli2.jsonc');
      expect(fs.existsSync(cliConfig)).toBe(true);

      const content = fs.readFileSync(cliConfig, 'utf8');
      expect(content).toContain('Recommended configuration');
      expect(parseJsonc(content).config.extends).toBe('markdownlint-styleguide/recommended-markdownlint.jsonc');
    });

    it('should create CLI config with strict preset', () => {
      execSync('node ' + scriptPath + ' --preset strict --cli', {
        cwd: tempDir,
      });

      const cliConfig = path.join(tempDir, '.markdownlint-cli2.jsonc');
      expect(fs.existsSync(cliConfig)).toBe(true);

      const content = fs.readFileSync(cliConfig, 'utf8');
      expect(content).toContain('Strict configuration');
      expect(parseJsonc(content).config.extends).toBe('markdownlint-styleguide/strict-markdownlint.jsonc');
    });
  });

  describe('configuration file creation', () => {
    it('should create both CLI and VS Code configs by default', () => {
      execSync('node ' + scriptPath + ' --preset recommended', {
        cwd: tempDir,
      });

      const cliConfig = path.join(tempDir, '.markdownlint-cli2.jsonc');
      const vscodeConfig = path.join(tempDir, '.vscode', 'settings.json');

      expect(fs.existsSync(cliConfig)).toBe(true);
      expect(fs.existsSync(vscodeConfig)).toBe(true);
    });

    it('should create only CLI config with --cli flag', () => {
      execSync('node ' + scriptPath + ' --preset recommended --cli', {
        cwd: tempDir,
      });

      const cliConfig = path.join(tempDir, '.markdownlint-cli2.jsonc');
      const vscodeConfig = path.join(tempDir, '.vscode', 'settings.json');

      expect(fs.existsSync(cliConfig)).toBe(true);
      expect(fs.existsSync(vscodeConfig)).toBe(false);
    });

    it('should create only VS Code config with --vscode flag', () => {
      execSync('node ' + scriptPath + ' --preset recommended --vscode', {
        cwd: tempDir,
      });

      const cliConfig = path.join(tempDir, '.markdownlint-cli2.jsonc');
      const vscodeConfig = path.join(tempDir, '.vscode', 'settings.json');

      expect(fs.existsSync(cliConfig)).toBe(false);
      expect(fs.existsSync(vscodeConfig)).toBe(true);
    });
  });

  describe('existing file handling', () => {
    it('should skip existing files without --force flag', () => {
      const cliConfig = path.join(tempDir, '.markdownlint-cli2.jsonc');
      fs.writeFileSync(cliConfig, '{"existing": true}', 'utf8');

      const output = execSync('node ' + scriptPath + ' --preset basic --cli', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('File exists, skipping');

      const content = fs.readFileSync(cliConfig, 'utf8');
      expect(content).toContain('"existing": true');
    });

    it('should overwrite existing files with --force flag', () => {
      const cliConfig = path.join(tempDir, '.markdownlint-cli2.jsonc');
      fs.writeFileSync(cliConfig, '{"existing": true}', 'utf8');

      execSync('node ' + scriptPath + ' --preset basic --cli --force', {
        cwd: tempDir,
      });

      const content = fs.readFileSync(cliConfig, 'utf8');
      expect(content).not.toContain('"existing": true');
      expect(content).toContain('Basic configuration');
      expect(content).toContain('extends');
    });

    it('should merge VS Code settings with existing file', () => {
      const vscodeDir = path.join(tempDir, '.vscode');
      const vscodeConfig = path.join(vscodeDir, 'settings.json');
      fs.mkdirSync(vscodeDir, { recursive: true });
      fs.writeFileSync(
        vscodeConfig,
        JSON.stringify({ 'editor.formatOnSave': true }, null, 2),
        'utf8'
      );

      execSync('node ' + scriptPath + ' --preset basic --vscode', {
        cwd: tempDir,
      });

      const content = parseJsonc(fs.readFileSync(vscodeConfig, 'utf8'));
      expect(content['editor.formatOnSave']).toBe(true);
      expect(content['markdownlint.customRules']).toBeDefined();
    });
  });

  describe('output formatting', () => {
    it('should show success message after completion', () => {
      const output = execSync('node ' + scriptPath + ' --preset basic --cli', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('Setup complete!');
      expect(output).toContain('Files created:');
      expect(output).toContain('Next steps:');
    });

    it('should provide helpful next steps', () => {
      const output = execSync('node ' + scriptPath + ' --preset recommended', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      // "Install dependencies" only shown when cli2 is missing
      expect(output).toContain('Lint your markdown');
      expect(output).toContain('Enable auto-fix');
    });

    it('should show GitHub-based documentation link', () => {
      const output = execSync('node ' + scriptPath + ' --preset recommended', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      // Should reference GitHub repo in documentation section
      expect(output).toContain('github.com/kynoptic/markdownlint-styleguide');
    });
  });

  describe('--all flag', () => {
    it('should enable all optional features with --all flag', () => {
      fs.writeFileSync(
        path.join(tempDir, 'package.json'),
        JSON.stringify({ name: 'test-project', scripts: {} }, null, 2),
        'utf8'
      );

      const output = execSync('node ' + scriptPath + ' --preset recommended --all', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      // Should configure all features
      expect(output).toContain('GitHub Actions');
      expect(output).toContain('npm scripts');
      expect(output).toContain('pre-commit hooks');
    });

    it('should create all config files with --all flag', () => {
      fs.writeFileSync(
        path.join(tempDir, 'package.json'),
        JSON.stringify({ name: 'test-project', scripts: {} }, null, 2),
        'utf8'
      );

      execSync('node ' + scriptPath + ' --preset recommended --all', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      // Verify all files created
      expect(fs.existsSync(path.join(tempDir, '.markdownlint-cli2.jsonc'))).toBe(true);
      expect(fs.existsSync(path.join(tempDir, '.vscode', 'settings.json'))).toBe(true);
      expect(fs.existsSync(path.join(tempDir, '.vscode', 'extensions.json'))).toBe(true);
      expect(fs.existsSync(path.join(tempDir, '.github', 'workflows', 'markdown-lint.yml'))).toBe(true);

      // Verify package.json has scripts and lint-staged
      const pkg = JSON.parse(fs.readFileSync(path.join(tempDir, 'package.json'), 'utf8'));
      expect(pkg.scripts['lint:md']).toBeDefined();
      expect(pkg['lint-staged']).toBeDefined();
    });

    it('should mention --all flag in help output', () => {
      const output = execSync('node ' + scriptPath + ' --help', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('--all');
    });
  });

  describe('--upgrade flag', () => {
    it('should merge new config options while preserving existing customizations', () => {
      // Create existing config with custom settings
      const existingConfig = {
        customRules: ['markdownlint-styleguide'],
        config: {
          'sentence-case-heading': {
            specialTerms: ['MyCustomTerm', 'AnotherTerm']
          },
          'backtick-code-elements': true
        }
      };
      fs.writeFileSync(
        path.join(tempDir, '.markdownlint-cli2.jsonc'),
        JSON.stringify(existingConfig, null, 2),
        'utf8'
      );

      execSync('node ' + scriptPath + ' --preset recommended --upgrade', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      const updatedConfig = JSON.parse(
        fs.readFileSync(path.join(tempDir, '.markdownlint-cli2.jsonc'), 'utf8')
          .replace(/\/\/.*$/gm, '')
          .replace(/\/\*[\s\S]*?\*\//g, '')
      );

      // Should preserve custom specialTerms
      expect(updatedConfig.config['sentence-case-heading'].specialTerms).toContain('MyCustomTerm');
      expect(updatedConfig.config['sentence-case-heading'].specialTerms).toContain('AnotherTerm');

      // Should add extends from the preset template
      expect(updatedConfig.config.extends).toBe('markdownlint-styleguide/recommended-markdownlint.jsonc');
    });

    it('should repoint a nested-preset extends at the flat preset of the same level', () => {
      fs.writeFileSync(
        path.join(tempDir, '.markdownlint-cli2.jsonc'),
        JSON.stringify({
          customRules: ['markdownlint-styleguide'],
          config: { extends: 'markdownlint-styleguide/basic-config.jsonc' }
        }, null, 2),
        'utf8'
      );

      const output = execSync('node ' + scriptPath + ' --preset recommended --cli --upgrade', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      const updatedConfig = parseJsonc(
        fs.readFileSync(path.join(tempDir, '.markdownlint-cli2.jsonc'), 'utf8')
      );
      expect(updatedConfig.config.extends).toBe('markdownlint-styleguide/basic-markdownlint.jsonc');
      expect(output).toContain('basic-markdownlint.jsonc');
    });

    it('should repoint a submodule-path nested-preset extends at the flat preset', () => {
      fs.writeFileSync(
        path.join(tempDir, '.markdownlint-cli2.jsonc'),
        JSON.stringify({
          config: { extends: './tools/markdownlint-styleguide/strict-config.jsonc' }
        }, null, 2),
        'utf8'
      );

      execSync('node ' + scriptPath + ' --preset strict --cli --upgrade', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      const updatedConfig = parseJsonc(
        fs.readFileSync(path.join(tempDir, '.markdownlint-cli2.jsonc'), 'utf8')
      );
      expect(updatedConfig.config.extends).toBe('./tools/markdownlint-styleguide/strict-markdownlint.jsonc');
    });

    it('should keep an extends that names some other file', () => {
      fs.writeFileSync(
        path.join(tempDir, '.markdownlint-cli2.jsonc'),
        JSON.stringify({
          config: { extends: './shared/team-config.jsonc' }
        }, null, 2),
        'utf8'
      );

      execSync('node ' + scriptPath + ' --preset recommended --cli --upgrade', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      const updatedConfig = parseJsonc(
        fs.readFileSync(path.join(tempDir, '.markdownlint-cli2.jsonc'), 'utf8')
      );
      expect(updatedConfig.config.extends).toBe('./shared/team-config.jsonc');
    });

    it('should add new scripts without overwriting existing ones', () => {
      fs.writeFileSync(
        path.join(tempDir, 'package.json'),
        JSON.stringify({
          name: 'test-project',
          scripts: {
            'lint:md': 'my-custom-lint-command',
            'test': 'jest'
          }
        }, null, 2),
        'utf8'
      );

      execSync('node ' + scriptPath + ' --preset recommended --upgrade --scripts', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      const pkg = JSON.parse(fs.readFileSync(path.join(tempDir, 'package.json'), 'utf8'));

      // Should preserve existing custom script
      expect(pkg.scripts['lint:md']).toBe('my-custom-lint-command');

      // Should add new script that didn't exist
      expect(pkg.scripts['lint:md:fix']).toBeDefined();
    });

    it('should show what was upgraded in output', () => {
      // Create minimal existing config
      fs.writeFileSync(
        path.join(tempDir, '.markdownlint-cli2.jsonc'),
        JSON.stringify({ config: { 'sentence-case-heading': true } }, null, 2),
        'utf8'
      );

      const output = execSync('node ' + scriptPath + ' --preset recommended --upgrade', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('Upgrading');
      expect(output).toMatch(/added|merged|new/i);
    });

    it('should mention --upgrade flag in help output', () => {
      const output = execSync('node ' + scriptPath + ' --help', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('--upgrade');
    });
  });

  describe('dependency detection', () => {
    it('should check if markdownlint-cli2 is installed after setup', () => {
      const output = execSync('node ' + scriptPath + ' --preset recommended', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      // Should show dependency check section
      expect(output).toContain('Checking dependencies');
    });

    it('should show warning when markdownlint-cli2 is not installed', () => {
      // Run from an isolated temp dir with a minimal PATH that excludes
      // npx/npm so checkDependency's `npx markdownlint-cli2 --version`
      // fails. Use the absolute node path to bypass PATH for the script.
      const isolatedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'init-test-'));

      try {
        const output = execSync(process.execPath + ' ' + scriptPath + ' --preset recommended', {
          encoding: 'utf8',
          cwd: isolatedDir,
          env: {
            PATH: '/usr/bin:/bin',
            HOME: process.env.HOME,
            TMPDIR: process.env.TMPDIR || '/tmp',
          },
        });

        // Should warn about missing dependency
        expect(output).toContain('markdownlint-cli2');
        expect(output).toMatch(/not found|not installed|missing/i);
      } finally {
        fs.rmSync(isolatedDir, { recursive: true, force: true });
      }
    });

    it('should show success when markdownlint-cli2 is installed', () => {
      // Run from project root where markdownlint-cli2 is available
      const output = execSync('node ' + scriptPath + ' --preset recommended --dry-run', {
        encoding: 'utf8',
        cwd: process.cwd(),
      });

      expect(output).toContain('markdownlint-cli2');
      expect(output).toMatch(/installed|found|✓/i);
    });

    it('should suggest doctor command for troubleshooting', () => {
      const output = execSync('node ' + scriptPath + ' --preset recommended', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toMatch(/doctor|diagnos/i);
    });
  });

  describe('VS Code extension recommendations', () => {
    it('should create extensions.json when configuring VS Code', () => {
      execSync('node ' + scriptPath + ' --preset recommended --vscode', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      const extensionsPath = path.join(tempDir, '.vscode', 'extensions.json');
      expect(fs.existsSync(extensionsPath)).toBe(true);

      const content = JSON.parse(fs.readFileSync(extensionsPath, 'utf8'));
      expect(content.recommendations).toContain('DavidAnson.vscode-markdownlint');
    });

    it('should merge with existing extensions.json', () => {
      const vscodeDir = path.join(tempDir, '.vscode');
      fs.mkdirSync(vscodeDir, { recursive: true });
      fs.writeFileSync(
        path.join(vscodeDir, 'extensions.json'),
        JSON.stringify({ recommendations: ['esbenp.prettier-vscode'] }, null, 2),
        'utf8'
      );

      execSync('node ' + scriptPath + ' --preset recommended --vscode', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      const content = JSON.parse(fs.readFileSync(path.join(vscodeDir, 'extensions.json'), 'utf8'));
      expect(content.recommendations).toContain('esbenp.prettier-vscode');
      expect(content.recommendations).toContain('DavidAnson.vscode-markdownlint');
    });

    it('should not duplicate existing extension recommendations', () => {
      const vscodeDir = path.join(tempDir, '.vscode');
      fs.mkdirSync(vscodeDir, { recursive: true });
      fs.writeFileSync(
        path.join(vscodeDir, 'extensions.json'),
        JSON.stringify({ recommendations: ['DavidAnson.vscode-markdownlint'] }, null, 2),
        'utf8'
      );

      execSync('node ' + scriptPath + ' --preset recommended --vscode', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      const content = JSON.parse(fs.readFileSync(path.join(vscodeDir, 'extensions.json'), 'utf8'));
      const count = content.recommendations.filter(r => r === 'DavidAnson.vscode-markdownlint').length;
      expect(count).toBe(1);
    });
  });

  describe('GitHub Actions workflow', () => {
    it('should create workflow when --github-action flag is used', () => {
      execSync('node ' + scriptPath + ' --preset recommended --github-action', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      const workflowPath = path.join(tempDir, '.github', 'workflows', 'markdown-lint.yml');
      expect(fs.existsSync(workflowPath)).toBe(true);

      const content = fs.readFileSync(workflowPath, 'utf8');
      expect(content).toContain('markdownlint');
      expect(content).toContain('npm');
      expect(fs.existsSync(path.join(tempDir, '.gitea'))).toBe(false);
    });

    it('should set the CI Node version to the major of package.json engines.node', () => {
      // A copy of the script beside a package.json that declares a different
      // engines.node shows the version is read from that field, not hard-coded.
      const pkgRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mdsg-engines-'));
      try {
        fs.mkdirSync(path.join(pkgRoot, 'scripts'));
        fs.copyFileSync(scriptPath, path.join(pkgRoot, 'scripts', 'init.cjs'));
        fs.symlinkSync(path.resolve('templates'), path.join(pkgRoot, 'templates'), 'dir');
        fs.symlinkSync(path.resolve('node_modules'), path.join(pkgRoot, 'node_modules'), 'dir');
        fs.writeFileSync(
          path.join(pkgRoot, 'package.json'),
          JSON.stringify({ engines: { node: '>=26.1.0' } }),
          'utf8'
        );

        execSync('node ' + path.join(pkgRoot, 'scripts', 'init.cjs') + ' --preset recommended --github-action', {
          encoding: 'utf8',
          cwd: tempDir,
        });

        const workflow = fs.readFileSync(path.join(tempDir, '.github', 'workflows', 'markdown-lint.yml'), 'utf8');
        expect(workflow).toContain("node-version: '26'");
      } finally {
        fs.rmSync(pkgRoot, { recursive: true, force: true });
      }
    });

    it('should write the workflow to .gitea/workflows when that folder exists', () => {
      // Gitea Actions skips .github/workflows whenever .gitea/workflows exists.
      fs.mkdirSync(path.join(tempDir, '.gitea', 'workflows'), { recursive: true });

      const output = execSync('node ' + scriptPath + ' --preset recommended --github-action', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      const giteaPath = path.join(tempDir, '.gitea', 'workflows', 'markdown-lint.yml');
      expect(fs.existsSync(giteaPath)).toBe(true);
      expect(fs.readFileSync(giteaPath, 'utf8')).toContain('markdownlint-cli2');
      expect(fs.existsSync(path.join(tempDir, '.github', 'workflows', 'markdown-lint.yml'))).toBe(false);
      expect(output).toContain('Gitea Actions');
    });

    it('should write the workflow to .github/workflows when .gitea has no workflows folder', () => {
      fs.mkdirSync(path.join(tempDir, '.gitea', 'ISSUE_TEMPLATE'), { recursive: true });

      execSync('node ' + scriptPath + ' --preset recommended --github-action', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(fs.existsSync(path.join(tempDir, '.github', 'workflows', 'markdown-lint.yml'))).toBe(true);
      expect(fs.existsSync(path.join(tempDir, '.gitea', 'workflows'))).toBe(false);
    });

    it('should not overwrite existing workflow without --force', () => {
      const workflowDir = path.join(tempDir, '.github', 'workflows');
      fs.mkdirSync(workflowDir, { recursive: true });
      fs.writeFileSync(
        path.join(workflowDir, 'markdown-lint.yml'),
        'existing: content',
        'utf8'
      );

      const output = execSync('node ' + scriptPath + ' --preset recommended --github-action', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('File exists, skipping');
      const content = fs.readFileSync(path.join(workflowDir, 'markdown-lint.yml'), 'utf8');
      expect(content).toBe('existing: content');
    });
  });

  describe('npm scripts injection', () => {
    it('should add lint scripts when --scripts flag is used', () => {
      fs.writeFileSync(
        path.join(tempDir, 'package.json'),
        JSON.stringify({ name: 'test-project', scripts: {} }, null, 2),
        'utf8'
      );

      execSync('node ' + scriptPath + ' --preset recommended --scripts', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      const pkg = JSON.parse(fs.readFileSync(path.join(tempDir, 'package.json'), 'utf8'));
      expect(pkg.scripts['lint:md']).toBeDefined();
      expect(pkg.scripts['lint:md:fix']).toBeDefined();
    });

    it('should not overwrite existing lint scripts without --force', () => {
      fs.writeFileSync(
        path.join(tempDir, 'package.json'),
        JSON.stringify({
          name: 'test-project',
          scripts: { 'lint:md': 'custom command' }
        }, null, 2),
        'utf8'
      );

      const output = execSync('node ' + scriptPath + ' --preset recommended --scripts', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('already exists');
      const pkg = JSON.parse(fs.readFileSync(path.join(tempDir, 'package.json'), 'utf8'));
      expect(pkg.scripts['lint:md']).toBe('custom command');
    });

    it('should skip scripts if no package.json exists', () => {
      const output = execSync('node ' + scriptPath + ' --preset recommended --scripts', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('package.json not found');
    });
  });

  describe('pre-commit hook setup', () => {
    it('should configure lint-staged when --hooks flag is used', () => {
      fs.writeFileSync(
        path.join(tempDir, 'package.json'),
        JSON.stringify({ name: 'test-project' }, null, 2),
        'utf8'
      );

      execSync('node ' + scriptPath + ' --preset recommended --hooks', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      const pkg = JSON.parse(fs.readFileSync(path.join(tempDir, 'package.json'), 'utf8'));
      expect(pkg['lint-staged']).toBeDefined();
      expect(pkg['lint-staged']['*.md']).toBeDefined();
    });

    it('should merge with existing lint-staged config', () => {
      fs.writeFileSync(
        path.join(tempDir, 'package.json'),
        JSON.stringify({
          name: 'test-project',
          'lint-staged': { '*.js': ['eslint --fix'] }
        }, null, 2),
        'utf8'
      );

      execSync('node ' + scriptPath + ' --preset recommended --hooks', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      const pkg = JSON.parse(fs.readFileSync(path.join(tempDir, 'package.json'), 'utf8'));
      expect(pkg['lint-staged']['*.js']).toEqual(['eslint --fix']);
      expect(pkg['lint-staged']['*.md']).toBeDefined();
    });
  });

  describe('gitignore exclusion', () => {
    it('should include "gitignore": true in generated basic CLI config', () => {
      execSync('node ' + scriptPath + ' --preset basic --cli', {
        cwd: tempDir,
      });

      const cliConfig = path.join(tempDir, '.markdownlint-cli2.jsonc');
      const content = parseJsonc(fs.readFileSync(cliConfig, 'utf8'));
      expect(content.gitignore).toBe(true);
    });

    it('should include "gitignore": true in generated recommended CLI config', () => {
      execSync('node ' + scriptPath + ' --preset recommended --cli', {
        cwd: tempDir,
      });

      const cliConfig = path.join(tempDir, '.markdownlint-cli2.jsonc');
      const content = parseJsonc(fs.readFileSync(cliConfig, 'utf8'));
      expect(content.gitignore).toBe(true);
    });

    it('should include "gitignore": true in generated strict CLI config', () => {
      execSync('node ' + scriptPath + ' --preset strict --cli', {
        cwd: tempDir,
      });

      const cliConfig = path.join(tempDir, '.markdownlint-cli2.jsonc');
      const content = parseJsonc(fs.readFileSync(cliConfig, 'utf8'));
      expect(content.gitignore).toBe(true);
    });
  });

  describe('config validation', () => {
    it('should validate config after creation', () => {
      const output = execSync('node ' + scriptPath + ' --preset recommended', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('Validating');
    });

    it('should report validation success', () => {
      const output = execSync('node ' + scriptPath + ' --preset recommended', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toMatch(/valid|✓/i);
    });
  });

  describe('merge diff display', () => {
    it('should show what settings were preserved when merging', () => {
      const vscodeDir = path.join(tempDir, '.vscode');
      fs.mkdirSync(vscodeDir, { recursive: true });
      fs.writeFileSync(
        path.join(vscodeDir, 'settings.json'),
        JSON.stringify({ 'editor.formatOnSave': true }, null, 2),
        'utf8'
      );

      const output = execSync('node ' + scriptPath + ' --preset recommended --vscode', {
        encoding: 'utf8',
        cwd: tempDir,
      });

      expect(output).toContain('Preserved');
      expect(output).toContain('editor.formatOnSave');
    });
  });
});
