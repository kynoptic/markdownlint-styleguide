/**
 * @unit
 * Guards what consumers install. `package.json` `files` decides the package
 * contents (a root .npmignore cannot remove anything `files` includes), and the
 * starter `templates/package.json` and the README must install the release this
 * checkout is.
 */
import { describe, test, expect } from '@jest/globals';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readJson = (file) => JSON.parse(readFileSync(join(repoRoot, file), 'utf8'));

describe('published package contents', () => {
  const packed = JSON.parse(
    execFileSync('npm', ['pack', '--dry-run', '--ignore-scripts', '--json'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }),
  )[0].files.map((file) => file.path);

  test('should ship the rule entry point and every flat preset', () => {
    expect(packed).toContain('src/index.js');
    expect(packed).toEqual(
      expect.arrayContaining([
        'basic-markdownlint.jsonc',
        'recommended-markdownlint.jsonc',
        'strict-markdownlint.jsonc',
      ]),
    );
  });

  test('should not ship test files', () => {
    expect(packed.filter((path) => /\.test\.[cm]?js$/.test(path))).toEqual([]);
  });

  test('should not ship the external-validation tooling', () => {
    expect(packed.filter((path) => path.startsWith('src/validation/'))).toEqual([]);
  });
});

describe('install instructions', () => {
  const { version } = readJson('package.json');
  const release = `github:kynoptic/markdownlint-styleguide#v${version}`;

  test('should pin the starter package template to the release this checkout is', () => {
    const template = readJson('templates/package.json');

    expect(template.devDependencies['markdownlint-styleguide']).toBe(release);
  });

  test('should pin every README install command to the release this checkout is', () => {
    const readme = readFileSync(join(repoRoot, 'README.md'), 'utf8');
    const specs = readme.match(/github:kynoptic\/markdownlint-styleguide\S*/g) ?? [];

    expect(specs.length).toBeGreaterThan(0);
    expect(specs.filter((spec) => spec !== release)).toEqual([]);
  });
});
