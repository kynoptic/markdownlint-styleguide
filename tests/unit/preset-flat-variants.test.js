/**
 * @unit
 * Each preset ships twice: `<level>-config.jsonc` is a markdownlint-cli2 file
 * with its rules under `config`, and `<level>-markdownlint.jsonc` holds the same
 * rules flat, which is the only shape markdownlint's `extends` reads. These
 * tests keep the pair identical and keep the flat file reachable through the
 * package name.
 */
import { describe, test, expect } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as jsonc from 'jsonc-parser';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readJsonc = (file) =>
  jsonc.parse(readFileSync(join(repoRoot, file), 'utf8'), undefined, { allowTrailingComma: true });

const LEVELS = ['basic', 'recommended', 'strict'];

describe('flat preset variants', () => {
  const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));

  test.each(LEVELS)('should hold the same rules as the nested %s preset', (level) => {
    const nested = readJsonc(`${level}-config.jsonc`);
    const flat = readJsonc(`${level}-markdownlint.jsonc`);

    expect(Object.keys(nested.config).length).toBeGreaterThan(0);
    expect(flat).toEqual(nested.config);
  });

  test.each(LEVELS)('should ship and export the flat %s preset', (level) => {
    const file = `${level}-markdownlint.jsonc`;

    expect(pkg.files).toContain(file);
    expect(pkg.exports[`./${file}`]).toBe(`./${file}`);
  });

  test.each(LEVELS)('should point the %s CLI template at the flat preset', (level) => {
    const template = readJsonc(`templates/markdownlint-cli2-${level}.jsonc`);

    expect(template.config.extends).toBe(`markdownlint-styleguide/${level}-markdownlint.jsonc`);
  });
});
