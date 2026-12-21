// @ts-check

/**
 * Term tables are plain objects, so a word that names an Object.prototype
 * property must be looked up as an own property, never through the prototype.
 */

import { describe, test, expect } from '@jest/globals';
import { lint } from 'markdownlint/promise';
import { applyFixes } from 'markdownlint';
import sentenceRule from '../../src/rules/sentence-case-heading.js';
import { shouldApplyAutofix, DEFAULT_SAFETY_CONFIG } from '../../src/rules/autofix-safety.js';
import { validateHeading } from '../../src/rules/sentence-case/case-classifier.js';
import { validateBoldText } from '../../src/rules/sentence-case/bold-text-classifier.js';
import { toSentenceCase } from '../../src/rules/sentence-case/fix-builder.js';
import { casingTerms, ambiguousTerms } from '../../src/rules/shared-constants.js';

const PROTOTYPE_WORDS = ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf', 'isPrototypeOf'];

describe('own-property term lookups', () => {
  for (const word of PROTOTYPE_WORDS) {
    test(`test_should_score_without_throwing_when_text_contains_${word}`, () => {
      const result = shouldApplyAutofix('sentence-case', `Using the Widget ${word}`, `Using the widget ${word}`, {}, DEFAULT_SAFETY_CONFIG);

      expect(result.ambiguityInfo).toBeUndefined();
      expect(result.heuristics.ambiguousTerm).toBeUndefined();
    });

    test(`test_should_flag_later_capitalized_word_when_heading_contains_${word}`, () => {
      const result = validateHeading(`Using ${word} With Widgets`, casingTerms, ambiguousTerms);

      expect(result.isValid).toBe(false);
    });

    test(`test_should_flag_later_capitalized_word_when_bold_label_contains_${word}`, () => {
      const result = validateBoldText(`Using ${word} With Widgets`, casingTerms, ambiguousTerms);

      expect(result.isValid).toBe(false);
    });

    test(`test_should_sentence_case_rest_of_heading_when_it_contains_${word}`, () => {
      expect(toSentenceCase(`Using ${word} With Widgets`, casingTerms, ambiguousTerms, { isHeading: true }))
        .toBe(`Using ${word} with widgets`);
    });
  }

  test('test_should_flag_capitalized_constructor_when_not_a_known_term', () => {
    const result = validateHeading('The Constructor pattern', casingTerms, ambiguousTerms);

    expect(result.isValid).toBe(false);
  });

  test('test_should_allow_constructor_both_ways_when_configured_as_proper_noun', async () => {
    const markdown = '# The Constructor pattern\n\n# Using a constructor\n';
    const results = await lint({
      strings: { 'doc.md': markdown },
      customRules: [sentenceRule],
      config: { default: false, 'sentence-case-heading': { properNouns: ['Constructor'] } }
    });

    expect(results['doc.md']).toEqual([]);
    expect(applyFixes(markdown, results['doc.md'])).toBe(markdown);
  });
});
