// @ts-check

/**
 * The per-rule `autofixSafety` option, exercised through markdownlint.
 * Each fixable rule that uses the safety layer accepts the option, and its
 * settings change which fixes apply and which go to the needs-review report.
 */

import { describe, test, expect, beforeEach } from '@jest/globals';
import { lint } from 'markdownlint/promise';
import { applyFixes } from 'markdownlint';
import rules from '../../src/index.js';
import { getNeedsReviewReporter, resetNeedsReviewReporter } from '../../src/cli/needs-review-reporter.js';

/**
 * Lint one Markdown string with a single custom rule enabled.
 * @param {string} markdown - Document text.
 * @param {string} ruleName - Rule to enable.
 * @param {unknown} ruleConfig - The rule's configuration value.
 * @returns {Promise<import('markdownlint').LintError[]>} Violations for the document.
 */
async function lintWith(markdown, ruleName, ruleConfig) {
  const results = await lint({
    strings: { 'doc.md': markdown },
    customRules: rules,
    config: { default: false, [ruleName]: ruleConfig }
  });
  return results['doc.md'];
}

/**
 * @param {import('markdownlint').LintError[]} violations - Lint output.
 * @returns {string[]} Details of the configuration errors among them.
 */
function configErrors(violations) {
  return violations
    .map((v) => v.errorDetail || '')
    .filter((detail) => detail.startsWith('Configuration Error'));
}

// The examples in the "Autofix safety tuning" section of docs/configuration.md.
const DOCUMENTED_EXAMPLES = {
  thresholds: { confidenceThreshold: 0.8, reviewThreshold: 0.4 },
  wordLists: { safeWords: ['webpack', 'babel', 'eslint'], unsafeWords: ['spring', 'rust', 'swift'] },
  termLists: { alwaysReview: ['legacy-widget'], neverFlag: ['example-tool'] },
  disabled: { enabled: false }
};

const FIXABLE_RULES = [
  ['sentence-case-heading', '# Widget Setup Guide\n'],
  ['backtick-code-elements', 'Edit the config.yaml file.\n'],
  ['no-bare-url', 'Visit https://example.com today.\n'],
  ['no-literal-ampersand', 'Cats & dogs.\n']
];

describe('autofixSafety option', () => {
  beforeEach(() => {
    resetNeedsReviewReporter();
  });

  describe('config validation', () => {
    for (const [ruleName, markdown] of FIXABLE_RULES) {
      for (const [exampleName, example] of Object.entries(DOCUMENTED_EXAMPLES)) {
        test(`test_should_accept_documented_${exampleName}_example_when_configured_on_${ruleName}`, async () => {
          const violations = await lintWith(markdown, ruleName, { autofixSafety: example });

          expect(configErrors(violations)).toEqual([]);
          expect(violations.length).toBeGreaterThan(0);
        });
      }
    }

    test('test_should_report_config_error_when_autofix_safety_is_not_an_object', async () => {
      const violations = await lintWith('# Widget Setup Guide\n', 'sentence-case-heading', { autofixSafety: true });

      expect(configErrors(violations)).toEqual([expect.stringContaining('autofixSafety must be an object')]);
    });

    test('test_should_report_config_error_naming_nested_field_when_threshold_out_of_range', async () => {
      const violations = await lintWith('Cats & dogs.\n', 'no-literal-ampersand', { autofixSafety: { confidenceThreshold: 2 } });

      expect(configErrors(violations)).toEqual([expect.stringContaining('autofixSafety.confidenceThreshold')]);
    });

    test('test_should_report_config_error_naming_both_thresholds_when_confidence_below_review', async () => {
      const violations = await lintWith('Visit https://example.com today.\n', 'no-bare-url', {
        autofixSafety: { confidenceThreshold: 0.4, reviewThreshold: 0.6 }
      });

      const errors = configErrors(violations);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('confidenceThreshold');
      expect(errors[0]).toContain('reviewThreshold');
    });

    test('test_should_keep_default_safety_when_autofix_safety_is_invalid', async () => {
      // An invalid setting is reported and ignored, so the fix still follows the defaults.
      const violations = await lintWith('Cats & dogs.\n', 'no-literal-ampersand', {
        autofixSafety: { confidenceThreshold: 'high' }
      });

      const ampersand = violations.find((v) => v.ruleNames.includes('NLA001') && !configErrors([v]).length);
      expect(ampersand?.fixInfo).toBeTruthy();
    });
  });

  describe('sentence-case-heading (SC001)', () => {
    // "Writing Go Code" scores 0.75: a clean fix, less the ambiguity penalty for "go".
    const BETWEEN_DEFAULT_AND_STRICT = '# Writing Go Code\n';
    // "API For Go Developers" scores 0.65: no first-word boost, plus the "go" penalty.
    const BELOW_DEFAULT = '# API For Go Developers\n';

    test('test_should_apply_fix_when_score_meets_default_threshold', async () => {
      const violations = await lintWith(BETWEEN_DEFAULT_AND_STRICT, 'sentence-case-heading', true);

      expect(applyFixes(BETWEEN_DEFAULT_AND_STRICT, violations)).toBe('# Writing Go code\n');
    });

    test('test_should_withhold_fix_and_report_for_review_when_score_below_configured_threshold', async () => {
      const violations = await lintWith(BETWEEN_DEFAULT_AND_STRICT, 'sentence-case-heading', {
        autofixSafety: { confidenceThreshold: 0.9 }
      });

      expect(violations.map((v) => v.lineNumber)).toEqual([1]);
      expect(applyFixes(BETWEEN_DEFAULT_AND_STRICT, violations)).toBe(BETWEEN_DEFAULT_AND_STRICT);
      expect(getNeedsReviewReporter().items).toEqual([
        expect.objectContaining({
          rule: 'sentence-case',
          file: 'doc.md',
          line: 1,
          original: 'Writing Go Code',
          suggested: 'Writing Go code'
        })
      ]);
    });

    test('test_should_leave_heading_unchanged_when_score_below_default_threshold', async () => {
      const violations = await lintWith(BELOW_DEFAULT, 'sentence-case-heading', true);

      expect(violations.map((v) => v.lineNumber)).toEqual([1]);
      expect(applyFixes(BELOW_DEFAULT, violations)).toBe(BELOW_DEFAULT);
      expect(getNeedsReviewReporter().items).toEqual([
        expect.objectContaining({ rule: 'sentence-case', original: 'API For Go Developers' })
      ]);
    });

    test('test_should_list_each_withheld_heading_once_when_the_same_file_is_linted_again', async () => {
      await lintWith(BELOW_DEFAULT, 'sentence-case-heading', true);
      await lintWith(BELOW_DEFAULT, 'sentence-case-heading', true);

      expect(getNeedsReviewReporter().items).toEqual([
        expect.objectContaining({ rule: 'sentence-case', file: 'doc.md', line: 1, original: 'API For Go Developers' })
      ]);
    });

    test('test_should_apply_low_score_fix_when_safety_disabled', async () => {
      const violations = await lintWith(BELOW_DEFAULT, 'sentence-case-heading', { autofixSafety: { enabled: false } });

      expect(applyFixes(BELOW_DEFAULT, violations)).toBe('# API for Go developers\n');
      expect(getNeedsReviewReporter().items).toEqual([]);
    });

    test('test_should_match_defaults_when_autofix_safety_is_empty_object', async () => {
      const withEmpty = await lintWith(BELOW_DEFAULT + '\n' + BETWEEN_DEFAULT_AND_STRICT, 'sentence-case-heading', { autofixSafety: {} });
      const withNone = await lintWith(BELOW_DEFAULT + '\n' + BETWEEN_DEFAULT_AND_STRICT, 'sentence-case-heading', true);

      expect(withEmpty.map((v) => [v.lineNumber, Boolean(v.fixInfo)])).toEqual([[1, false], [3, true]]);
      expect(withNone.map((v) => [v.lineNumber, Boolean(v.fixInfo)])).toEqual([[1, false], [3, true]]);
    });

    // markdownlint configs treat null as unset, so a null safety setting keeps its default.
    test.each(['enabled', 'confidenceThreshold', 'reviewThreshold', 'requireManualReview'])(
      'test_should_keep_default_safety_when_%s_is_null',
      async (setting) => {
        const violations = await lintWith(BELOW_DEFAULT, 'sentence-case-heading', { autofixSafety: { [setting]: null } });

        expect(configErrors(violations)).toEqual([]);
        expect(applyFixes(BELOW_DEFAULT, violations)).toBe(BELOW_DEFAULT);
      }
    );

    test('test_should_report_heading_when_it_contains_object_prototype_word', async () => {
      const violations = await lintWith('# The Constructor pattern\n', 'sentence-case-heading', true);

      expect(violations.map((v) => [v.lineNumber, v.errorDetail])).toEqual([
        [1, expect.stringContaining('Constructor')]
      ]);
    });
  });

  describe('backtick-code-elements (BCE001)', () => {
    test('test_should_apply_fix_when_flagged_token_is_a_configured_safe_word', async () => {
      const markdown = 'Use the --verbose flag.\n';
      const withoutSetting = await lintWith(markdown, 'backtick-code-elements', true);
      const withSafeWord = await lintWith(markdown, 'backtick-code-elements', { autofixSafety: { safeWords: ['--verbose'] } });

      expect(withoutSetting[0].fixInfo).toBeFalsy();
      expect(applyFixes(markdown, withSafeWord)).toBe('Use the `--verbose` flag.\n');
    });

    test('test_should_withhold_fix_when_enabled_is_null', async () => {
      const markdown = 'Use the --verbose flag.\n';
      const violations = await lintWith(markdown, 'backtick-code-elements', { autofixSafety: { enabled: null } });

      expect(configErrors(violations)).toEqual([]);
      expect(applyFixes(markdown, violations)).toBe(markdown);
    });

    test('test_should_withhold_fix_without_review_when_token_is_in_never_flag', async () => {
      const violations = await lintWith('Edit the config.yaml file.\n', 'backtick-code-elements', {
        autofixSafety: { neverFlag: ['config.yaml'] }
      });

      expect(violations.map((v) => [v.lineNumber, Boolean(v.fixInfo)])).toEqual([[1, false]]);
      expect(getNeedsReviewReporter().items).toEqual([]);
    });

    test('test_should_route_fix_to_review_when_token_is_in_always_review', async () => {
      const violations = await lintWith('Edit the config.yaml file.\n', 'backtick-code-elements', {
        autofixSafety: { alwaysReview: ['config.yaml'] }
      });

      expect(violations.map((v) => [v.lineNumber, Boolean(v.fixInfo)])).toEqual([[1, false]]);
      expect(getNeedsReviewReporter().items).toEqual([
        expect.objectContaining({ rule: 'backtick', file: 'doc.md', line: 1, original: 'config.yaml' })
      ]);
    });
  });

  describe('no-bare-url (BU001)', () => {
    test('test_should_route_fix_to_review_when_threshold_above_url_score', async () => {
      const violations = await lintWith('Visit https://example.com today.\n', 'no-bare-url', {
        autofixSafety: { confidenceThreshold: 0.95 }
      });

      expect(violations.map((v) => [v.lineNumber, Boolean(v.fixInfo)])).toEqual([[1, false]]);
      expect(getNeedsReviewReporter().items).toEqual([
        expect.objectContaining({ rule: 'no-bare-url', file: 'doc.md', line: 1 })
      ]);
    });
  });

  describe('no-literal-ampersand (NLA001)', () => {
    test('test_should_route_fix_to_review_when_ampersand_is_in_always_review', async () => {
      const violations = await lintWith('Cats & dogs.\n', 'no-literal-ampersand', {
        autofixSafety: { alwaysReview: ['&'] }
      });

      expect(violations.map((v) => [v.lineNumber, Boolean(v.fixInfo)])).toEqual([[1, false]]);
      expect(getNeedsReviewReporter().items).toEqual([
        expect.objectContaining({ rule: 'no-literal-ampersand', file: 'doc.md', line: 1 })
      ]);
    });

    test('test_should_list_both_ampersands_when_two_fixes_on_one_line_are_withheld', async () => {
      await lintWith('Cats & dogs & birds.\n', 'no-literal-ampersand', { autofixSafety: { confidenceThreshold: 0.9 } });

      expect(getNeedsReviewReporter().items.map((item) => [item.line, item.column, item.original])).toEqual([
        [1, 6, '&'],
        [1, 13, '&']
      ]);
    });
  });
});
