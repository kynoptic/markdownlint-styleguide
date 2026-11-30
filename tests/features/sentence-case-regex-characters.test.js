// @ts-check

/**
 * SC001 builds a pattern from an all-caps heading word to recognize a filename
 * such as `LICENSE.md`. A word carrying a regular-expression character, such as
 * the `B)` of a lettered option, used to reach that pattern unescaped and throw,
 * which aborted the whole lint run.
 */

import { describe, test, expect } from '@jest/globals';
import { lint } from 'markdownlint/promise';
import { applyFixes } from 'markdownlint';
import sentenceCaseRule from '../../src/rules/sentence-case-heading.js';

/**
 * Lint one Markdown string with SC001 and apply its fixes.
 * @param {string} content Markdown content.
 * @returns {Promise<{errors: object[], fixed: string}>} Violations and fixed text.
 */
async function lintAndFix(content) {
  const result = await lint({
    strings: { doc: content },
    config: { default: false, 'sentence-case-heading': true },
    customRules: [sentenceCaseRule]
  });
  const errors = result.doc || [];
  return { errors, fixed: applyFixes(content, errors) };
}

describe('heading words containing regular-expression characters', () => {
  test.each([
    ['a lettered option', '## Pick option B) Next\n'],
    ['a numbered step', '## Step one 2) Then more\n'],
    ['an unclosed parenthesis', '## Option C( Here\n']
  ])('test_should_finish_the_lint_and_report_when_the_heading_has_%s', async (_label, content) => {
    const { errors, fixed } = await lintAndFix(content);
    expect(errors).toHaveLength(1);
    expect(fixed).not.toBe(content);
  });
});
