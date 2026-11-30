/**
 * @fileoverview Lints a fixture through the `.markdownlint-cli2.jsonc` that
 * `mdsg init` writes into a throwaway consumer project, and checks that the
 * chosen preset's settings take effect.
 *
 * The consumer project links `node_modules/markdownlint-styleguide` to this
 * checkout, so the generated config resolves the preset through the package
 * name and its `exports` map, the same way an installed copy does.
 *
 * Two markers prove the preset loaded, not only the default rules:
 * - `MD004` reports a `*` list marker only under the presets' `dash` style;
 *   markdownlint's default `consistent` style accepts a single `*` list.
 * - `MD013` reports the long line only under markdownlint's defaults; every
 *   preset turns it off.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { parse as parseJsonc } from 'jsonc-parser';

const repoRoot = path.resolve('.');
const initScript = path.join(repoRoot, 'scripts', 'init.cjs');
const cli2Bin = path.join(repoRoot, 'node_modules', 'markdownlint-cli2', 'markdownlint-cli2-bin.mjs');

const FIXTURE = [
  '# Sample notes',
  '',
  '## Getting Started Guide',
  '',
  'This sentence keeps going well past the eighty character mark so the default line length check reports it.',
  '',
  '* First item',
  '* Second item',
  '',
].join('\n');

/**
 * Creates an empty consumer project that has the style guide installed.
 * @returns {string} Absolute path to the project.
 */
function makeConsumer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdsg-consumer-'));
  fs.mkdirSync(path.join(dir, 'node_modules'));
  fs.symlinkSync(repoRoot, path.join(dir, 'node_modules', 'markdownlint-styleguide'), 'dir');
  fs.writeFileSync(path.join(dir, 'sample.md'), FIXTURE, 'utf8');
  return dir;
}

/**
 * Runs `mdsg init` in the consumer. A minimal PATH keeps the dependency check
 * from reaching `npx`, which would otherwise try the network.
 * @param {string} dir Consumer project.
 * @param {string[]} args Arguments for init.
 */
function runInit(dir, args) {
  execFileSync(process.execPath, [initScript, ...args], {
    cwd: dir,
    encoding: 'utf8',
    env: { PATH: '/usr/bin:/bin', HOME: process.env.HOME, TMPDIR: os.tmpdir() },
  });
}

/**
 * Lints the fixture with the consumer's own config.
 * @param {string} dir Consumer project.
 * @returns {{status: number|null, output: string}} Exit status and combined output.
 */
function lintFixture(dir) {
  const result = spawnSync(process.execPath, [cli2Bin, 'sample.md'], { cwd: dir, encoding: 'utf8' });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

/**
 * Asserts the lint ran to completion with the preset's settings in force.
 * @param {{status: number|null, output: string}} result Lint result.
 */
function expectPresetInForce(result) {
  // Exit 1 means violations were found; 2 would mean the config failed to load.
  expect(result.status).toBe(1);
  // The style guide's own rules ran.
  expect(result.output).toMatch(/sentence-case-heading/);
  // The preset's MD004 `dash` style ran.
  expect(result.output).toMatch(/MD004/);
  // The preset's MD013 `false` held.
  expect(result.output).not.toMatch(/MD013/);
}

describe('config written by mdsg init', () => {
  let dir;

  beforeEach(() => {
    dir = makeConsumer();
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test.each(['basic', 'recommended', 'strict'])('should apply the %s preset settings when linting', (preset) => {
    runInit(dir, ['--preset', preset, '--cli']);

    expectPresetInForce(lintFixture(dir));
  });

  test('should apply the preset when --upgrade repairs a nested-preset reference', () => {
    const configPath = path.join(dir, '.markdownlint-cli2.jsonc');
    fs.writeFileSync(
      configPath,
      JSON.stringify({
        customRules: ['markdownlint-styleguide'],
        config: {
          extends: 'markdownlint-styleguide/recommended-config.jsonc',
          'no-literal-ampersand': false,
        },
      }, null, 2),
      'utf8'
    );

    runInit(dir, ['--preset', 'recommended', '--cli', '--upgrade']);

    const upgraded = parseJsonc(fs.readFileSync(configPath, 'utf8'));
    expect(upgraded.config.extends).toBe('markdownlint-styleguide/recommended-markdownlint.jsonc');
    expect(upgraded.config['no-literal-ampersand']).toBe(false);
    expectPresetInForce(lintFixture(dir));
  });
});
