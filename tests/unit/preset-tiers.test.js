/**
 * @unit
 * Each preset tier promises a set of custom rules (see docs/configuration.md):
 * basic runs only the sentence-case and backtick rules, recommended and strict
 * run every custom rule. A preset sets `"default": true`, which turns on every
 * rule it does not name, so a custom rule the basic preset forgets to switch
 * off runs there too. These tests lint one sample that triggers every custom
 * rule through each preset with the real engine, and keep each VS Code
 * template's rules identical to its preset.
 */
import { describe, test, expect } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as jsonc from 'jsonc-parser';
import { lint } from 'markdownlint/promise';
import customRules from '../../src/index.js';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readJsonc = (file) =>
  jsonc.parse(readFileSync(join(repoRoot, file), 'utf8'), undefined, { allowTrailingComma: true });

const sample = join(repoRoot, 'tests', 'fixtures', 'preset-tiers', 'all-custom-rules.md');
const customRuleNames = customRules.map((rule) => rule.names[0]);

const EXPECTED_CUSTOM_RULES = {
  basic: ['backtick-code-elements', 'sentence-case-heading'],
  recommended: [...customRuleNames].sort(),
  strict: [...customRuleNames].sort(),
};

async function firedCustomRules(config) {
  const results = await lint({ files: [sample], config, customRules });
  const fired = new Set(
    results[sample]
      .map((violation) => violation.ruleNames[0])
      .filter((name) => customRuleNames.includes(name)),
  );
  return [...fired].sort();
}

describe('preset tiers', () => {
  test.each(Object.keys(EXPECTED_CUSTOM_RULES))(
    'should run only the documented custom rules in the %s preset',
    async (level) => {
      const preset = readJsonc(`${level}-markdownlint.jsonc`);

      expect(await firedCustomRules(preset)).toEqual(EXPECTED_CUSTOM_RULES[level]);
    },
  );

  test('should trigger every custom rule from the sample when all are enabled', async () => {
    const allOn = Object.fromEntries(customRuleNames.map((name) => [name, true]));

    expect(await firedCustomRules({ default: true, ...allOn })).toEqual([...customRuleNames].sort());
  });

  test.each(Object.keys(EXPECTED_CUSTOM_RULES))(
    'should give the %s VS Code template the same rules as its preset',
    (level) => {
      const template = readJsonc(`templates/vscode-settings-${level}.jsonc`);
      const preset = readJsonc(`${level}-markdownlint.jsonc`);

      expect(template['markdownlint.config']).toEqual(preset);
    },
  );
});
