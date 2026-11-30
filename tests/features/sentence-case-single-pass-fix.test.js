// @ts-check

/**
 * The SC001 fix builder keeps every protected token as written and
 * sentence-cases the rest of the line, rather than rewriting the whole line and
 * leaving the corrupting-fix guard to discard it. Each case below was withheld
 * outright, or rewrote a word the checker accepts, before the fixer consulted
 * the same protection predicate as the guard.
 */

import { describe, test, expect } from '@jest/globals';
import { lint } from 'markdownlint/promise';
import { applyFixes } from 'markdownlint';
import sentenceCaseRule from '../../src/rules/sentence-case-heading.js';

/**
 * Lint one Markdown string with SC001 and apply every fix it offers.
 * @param {string} content Markdown content.
 * @param {object} [config] SC001 configuration.
 * @returns {Promise<{errors: object[], fixed: string}>} Violations and fixed text.
 */
async function lintAndFix(content, config = {}) {
  const result = await lint({
    strings: { doc: content },
    config: { default: false, 'sentence-case-heading': config },
    customRules: [sentenceCaseRule]
  });
  const errors = result.doc || [];
  return { errors, fixed: applyFixes(content, errors) };
}

describe('protected tokens no longer block the rest of the line', () => {
  test.each([
    ['a proper noun written in capitals', '## Working with ACME Data\n', { properNouns: ['ACME'] }, '## Working with ACME data\n'],
    ['an unconfigured acronym-shaped word', '## Congratulations to Morgan on 30 Years at ACME\n', { properNouns: ['Morgan'] }, '## Congratulations to Morgan on 30 years at ACME\n'],
    ['an acronym-shaped first word', '## ACME Tools Guide\n', {}, '## ACME tools guide\n'],
    ['a filename', '## Edit Report.tex for Setup\n', {}, '## Edit Report.tex for setup\n'],
    ['an underscore constant', '## Tune MAX_RETRY_COUNT for Speed\n', {}, '## Tune MAX_RETRY_COUNT for speed\n'],
    ['an underscore constant in an all-caps heading', '## SET MAX_RETRY_COUNT VALUE\n', {}, '## Set MAX_RETRY_COUNT value\n'],
    ['a two-way word written in capitals', '## Learn GO Basics Today\n', {}, '## Learn GO basics today\n'],
    ['a bold label with a proper noun in capitals', '- **Working with ACME Data**: details\n', { properNouns: ['ACME'] }, '- **Working with ACME data**: details\n']
  ])('test_should_fix_the_other_words_when_the_line_has_%s', async (_label, content, config, expected) => {
    const { errors, fixed } = await lintAndFix(content, config);
    expect(errors.length).toBeGreaterThan(0);
    expect(fixed).toBe(expected);
  });
});

describe('the fix keeps words the checker accepts', () => {
  test.each([
    ['a capitalized word after a colon', '## Priority 1: Critical Fixes\n', '## Priority 1: Critical fixes\n'],
    ['a capitalized word after an em dash', '## ADR 7 — Email Template Rules\n', '## ADR 7 — Email template rules\n'],
    ['a possessive acronym', "## The VPN's Settings\n", "## The VPN's settings\n"],
    ['a possessive name', "## Read Morgan's Field Notes\n", "## Read Morgan's field notes\n"],
    ['the pronoun I', '## Notes I Wrote Today\n', '## Notes I wrote today\n']
  ])('test_should_keep_%s_when_fixing_the_rest', async (_label, content, expected) => {
    const { errors, fixed } = await lintAndFix(content);
    expect(errors.length).toBeGreaterThan(0);
    expect(fixed).toBe(expected);
  });

  test('test_should_keep_a_miscased_proper_noun_as_written_when_fixing_the_rest', async () => {
    const { fixed } = await lintAndFix('## Using QBitTool Daily\n', { properNouns: ['qBitTool'] });
    expect(fixed).toBe('## Using QBitTool daily\n');
  });

  test('test_should_still_apply_a_configured_acronym_casing_when_the_word_is_protected', async () => {
    const { fixed } = await lintAndFix('## Read the AcMe Guide\n', { acronyms: ['ACME'] });
    expect(fixed).toBe('## Read the ACME guide\n');
  });
});

// The separator allowance mirrors the heading checker only: the bold checker
// has none, a separator hidden in code, a link, emphasis, or quotes is the one
// the checker sees first, and an all-caps span is sentence-cased throughout.
// Each row is linted again after the fix, so a fix that leaves a violation it
// cannot clear fails here.
describe('the separator allowance matches what the checker accepts', () => {
  test.each([
    ['a bold label with an ampersand', '- **Body & Outer Container**\n', '- **Body & outer container**\n'],
    ['a bold label with an em dash', '- **ADR 7 — Email Template Rules**\n', '- **ADR 7 — email template rules**\n'],
    ['a bold label with an en dash', '- **Fast – Reliable Tools Here**\n', '- **Fast – reliable tools here**\n'],
    ['a colon inside a code span before the real one', '## Set `host:port` Value Today: Critical Fixes\n', '## Set `host:port` value today: critical fixes\n'],
    ['an ampersand inside a code span before the real one', '## Using `Q&A` Tools & Plugins\n', '## Using `Q&A` tools & plugins\n'],
    ['an all-caps heading with a colon', '## STEP 1: SET UP THE TOOL\n', '## Step 1: set up the tool\n'],
    ['an all-caps heading with an em dash', '## NOTES — WHAT TO DO\n', '## Notes — what to do\n'],
    ['a heading colon', '## Priority 1: Critical Fixes\n', '## Priority 1: Critical fixes\n'],
    ['a heading ampersand', '## Marketing & Outreach Plans\n', '## Marketing & Outreach plans\n']
  ])('test_should_leave_no_violation_after_the_fix_when_the_line_has_%s', async (_label, content, expected) => {
    const { fixed } = await lintAndFix(content);
    expect(fixed).toBe(expected);
    expect((await lintAndFix(fixed)).errors).toEqual([]);
  });
});

describe('configured acronyms reach every first-word path', () => {
  // The emoji-led first-word branch reads the config-merged term table; with the
  // built-in table instead, IO_Error is not an identifier and is reported.
  test('test_should_accept_an_underscore_identifier_after_a_leading_emoji_when_its_acronym_is_configured', async () => {
    const { errors } = await lintAndFix('## 🚀 IO_Error handling\n', { acronyms: ['IO'] });
    expect(errors).toHaveLength(0);
  });

  test('test_should_report_the_same_heading_when_the_acronym_is_not_configured', async () => {
    const { errors } = await lintAndFix('## 🚀 IO_Error handling\n');
    expect(errors).toHaveLength(1);
  });
});
