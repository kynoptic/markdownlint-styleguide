// @ts-check

/**
 * @fileoverview Tests for no-literal-ampersand rule.
 */

import { describe, test, expect, afterEach } from '@jest/globals';
import path from 'path';
import { fileURLToPath } from 'url';
import { lint } from 'markdownlint/promise';
import noLiteralAmpersandRule from '../../src/rules/no-literal-ampersand.js';
import { initTelemetry } from '../../src/rules/autofix-telemetry.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Helper function to run the rule on a fixture file.
 * @param {string} fixturePath - Path to the fixture file
 * @returns {Promise<Object[]>} Array of linting errors
 */
async function runRuleOnFixture(fixturePath) {
  const options = {
    files: [fixturePath],
    customRules: [noLiteralAmpersandRule],
    config: {
      'no-literal-ampersand': true,
      'default': false // Disable all default rules
    }
  };

  const results = await lint(options);
  return results[fixturePath] || [];
}

/**
 * Helper function to run the rule on markdown content.
 * @param {string} markdown - Markdown content
 * @returns {Array} Array of errors
 */
function runRuleWithContent(markdown) {
  const errors = [];
  const onError = (error) => errors.push(error);

  const params = {
    name: 'test.md',
    lines: markdown.split('\n'),
    parsers: {
      micromark: {
        tokens: []
      }
    }
  };

  noLiteralAmpersandRule.function(params, onError);
  return errors;
}

/**
 * Run the rule with a flat config object (markdownlint-cli2 form: params.config IS the config).
 * @param {string} markdown
 * @param {object} config - flat config, e.g. { exceptions: ['Foo & Bar'] }
 * @returns {Array} Array of errors
 */
function runRuleWithConfig(markdown, config) {
  const errors = [];
  const onError = (error) => errors.push(error);

  // In markdownlint-cli2, params.config IS the flat config object for the rule.
  const params = {
    name: 'test.md',
    lines: markdown.split('\n'),
    config,
    parsers: {
      micromark: {
        tokens: []
      }
    }
  };

  noLiteralAmpersandRule.function(params, onError);
  return errors;
}

/**
 * Lint markdown through markdownlint so the rule receives real parser tokens.
 * @param {string} markdown - Markdown content
 * @returns {Promise<Array<[number, boolean]>>} Line number and whether a fix is offered, per violation
 */
async function lintFixes(markdown) {
  const results = await lint({
    strings: { 'test.md': markdown },
    customRules: [noLiteralAmpersandRule],
    config: { default: false, 'no-literal-ampersand': true }
  });
  return results['test.md'].map((e) => [e.lineNumber, e.fixInfo !== null]);
}

describe('no-literal-ampersand rule', () => {
  const fixturesDir = path.resolve(__dirname, '../fixtures/no-literal-ampersand');
  const passingFixture = path.join(fixturesDir, 'passing.fixture.md');
  const failingFixture = path.join(fixturesDir, 'failing.fixture.md');

  describe('passing fixtures', () => {
    test('does not report violations for valid ampersand usage', async () => {
      const errors = await runRuleOnFixture(passingFixture);
      const ruleViolations = errors.filter(
        (v) => v.ruleNames.includes('no-literal-ampersand') || v.ruleNames.includes('NLA001')
      );

      expect(ruleViolations).toHaveLength(0);
    });
  });

  describe('failing fixtures', () => {
    test('reports violations for standalone ampersands', async () => {
      const errors = await runRuleOnFixture(failingFixture);
      const ruleViolations = errors.filter(
        (v) => v.ruleNames.includes('no-literal-ampersand') || v.ruleNames.includes('NLA001')
      );

      // Pin each violating line, not just a nonzero total: a line that stops
      // violating (#351) or a fix that disappears (#350) must turn this red.
      expect(ruleViolations.map((v) => v.lineNumber)).toEqual([
        8, 10, 16, 17, 20, 20, 23, 24, 27, 30, 32, 32, 35, 38, 41, 42, 43
      ]);
      expect(ruleViolations.every((v) => v.fixInfo)).toBe(true);

      // Verify some specific error messages
      const errorDetails = ruleViolations.map(v => v.errorDetail);
      expect(errorDetails.every(detail => detail.includes('Use "and" instead of literal ampersand (&)'))).toBe(true);
    });
  });

  describe('specific ampersand detection', () => {
    test('flags standalone ampersands in regular text', () => {
      const markdown = 'This is a test & it should be flagged.';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Use "and" instead of literal ampersand (&)');
      expect(errors[0].range).toEqual([16, 1]); // Position of &
    });

    test('flags multiple ampersands on same line', () => {
      const markdown = 'First & second & third item.';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(2);
      expect(errors[0].range[0]).toBeLessThan(errors[1].range[0]);
    });

    test('ignores ampersands in inline code', () => {
      const markdown = 'Use the `&` operator for bitwise AND operations.';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(0);
    });

    test('ignores ampersands in HTML entities', () => {
      const markdown = 'Use &amp; for ampersand and &lt; for less than.';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(0);
    });

    test('ignores ampersands in code blocks', () => {
      const markdown = `\`\`\`javascript
function test() {
  return a & b;
}
\`\`\``;
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(0);
    });

    test('ignores ampersands in indented code blocks', () => {
      const markdown = '    if (condition & mask) {\n        return true;\n    }';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(0);
    });

    test('ignores ampersands in link URLs', () => {
      const markdown = '[Search](https://example.com/search?q=cats&dogs)';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(0);
    });

    test('ignores ampersands in link text', () => {
      const markdown = '[Johnson & Johnson](https://jnj.com)';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(0);
    });

    test('allows ampersands in headings (common documentation pattern)', () => {
      // Headings often use & for brevity (e.g., "Research & Development")
      // This is acceptable in section titles and should not be flagged
      const markdown = '## Research & Development';
      const errors = runRuleWithContent(markdown);

      expect(errors).toHaveLength(0);
    });

    test('flags ampersands in list items', () => {
      const markdown = '- Item one & item two\n- Another & more';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(2);
    });

    test('ignores non-standalone ampersands', () => {
      const markdown = 'Check out R&D and AT&T services.';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(0);
    });

    test('flags ampersands at line boundaries', () => {
      const markdown = '& this starts with ampersand\nThis ends with ampersand &';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(2);
    });
  });

  describe('autofix functionality', () => {
    test('provides fix info for standalone ampersands', () => {
      const markdown = 'Dogs & cats are pets.';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(1);
      expect(errors[0].fixInfo).toBeDefined();
      expect(errors[0].fixInfo.editColumn).toBe(6); // Position of &
      expect(errors[0].fixInfo.deleteCount).toBe(1);
      expect(errors[0].fixInfo.insertText).toBe('and');
    });

    test('provides fix info for multiple ampersands', () => {
      const markdown = 'A & B & C';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(2);
      expect(errors[0].fixInfo).toBeDefined();
      expect(errors[1].fixInfo).toBeDefined();
      expect(errors[0].fixInfo.insertText).toBe('and');
      expect(errors[1].fixInfo.insertText).toBe('and');
    });
  });

  describe('edge cases', () => {
    test('handles empty lines gracefully', () => {
      const markdown = '\n\n& test\n\n';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(1);
    });

    test('handles lines with only whitespace', () => {
      const markdown = '   \nTest & example\n\t\t';
      const errors = runRuleWithContent(markdown);
      
      expect(errors).toHaveLength(1);
    });

    test('handles malformed HTML gracefully', () => {
      const markdown = 'Test < & > more text';
      const errors = runRuleWithContent(markdown);
      
      // The & should be flagged because it's not part of a valid HTML entity
      expect(errors).toHaveLength(1);
    });

    test('handles mixed contexts', () => {
      const markdown = 'Normal text & `code with &` & more text';
      const errors = runRuleWithContent(markdown);
      
      // Should flag the first and third & but not the one in code
      expect(errors).toHaveLength(2);
    });
  });

  describe('exceptions config — flat form (#304)', () => {
    test('flat { exceptions: [...] } config suppresses flagged phrase in prose', () => {
      // params.config IS the flat object — the || params.config fallback must be present
      const markdown = 'See the User & Group settings page.';
      const errors = runRuleWithConfig(markdown, { exceptions: ['User & Group'] });
      expect(errors).toHaveLength(0);
    });

    test('flat config exceptions do not suppress unrelated ampersands', () => {
      const markdown = 'See the User & Group page and also dogs & cats.';
      const errors = runRuleWithConfig(markdown, { exceptions: ['User & Group'] });
      // "dogs & cats" should still be flagged
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Use "and" instead of literal ampersand (&)');
    });

    test('flat config exceptions work as substring match in headings (#298)', () => {
      const markdown = '### Foo & Bar\n\nSome prose about it.';
      const errors = runRuleWithConfig(markdown, { exceptions: ['Foo & Bar'] });
      expect(errors).toHaveLength(0);
    });

    test('flat config exceptions work as substring match in regular prose (#298)', () => {
      const markdown = 'See the Foo & Bar section for details.';
      const errors = runRuleWithConfig(markdown, { exceptions: ['Foo & Bar'] });
      expect(errors).toHaveLength(0);
    });

    test('unconfigured ampersand in prose is still flagged when exceptions present', () => {
      const markdown = 'Dogs & cats.\n\n### Foo & Bar';
      const errors = runRuleWithConfig(markdown, { exceptions: ['Foo & Bar'] });
      // "dogs & cats" in prose should still be flagged; heading "Foo & Bar" is excepted
      expect(errors).toHaveLength(1);
    });

    test('multiple exceptions suppress multiple phrases', () => {
      const markdown = 'User & Group plus Foo & Bar are both fine.';
      const errors = runRuleWithConfig(markdown, { exceptions: ['User & Group', 'Foo & Bar'] });
      expect(errors).toHaveLength(0);
    });

    test('empty exception string does not hang and is ignored', () => {
      const markdown = 'Dogs & cats.';
      const errors = runRuleWithConfig(markdown, { exceptions: [''] });
      // An empty pattern must be skipped (no zero-width infinite loop) and
      // must not suppress a genuine literal ampersand. The config-validation
      // layer also surfaces the empty entry as a configuration error.
      expect(errors.some((e) => e.detail.includes('literal ampersand'))).toBe(true);
      expect(errors.some((e) => e.detail.includes('Configuration'))).toBe(true);
    });
  });

  describe('double-quoted literal strings (#336)', () => {
    test('ignores an ampersand inside a matched pair of double quotes', () => {
      const markdown = '# Test\n\n- Label: "Max of CPU & GPU" sensor (`Max of CPU & GPU`)';
      const errors = runRuleWithContent(markdown);

      expect(errors).toHaveLength(0);
    });

    test('flags an ampersand that merely follows a single unmatched double quote', () => {
      // A lone quotation mark does not open a quoted string, so prose after it
      // must still be reported.
      const markdown = 'He said "hello there and then dogs & cats appeared.';
      const errors = runRuleWithContent(markdown);

      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Use "and" instead of literal ampersand (&)');
    });

    test('flags an ampersand between two separate quoted spans', () => {
      const markdown = 'Compare "CPU & GPU" & "disk & network" readings.';
      const errors = runRuleWithContent(markdown);

      // Only the & sitting between the two quoted spans is a violation.
      expect(errors).toHaveLength(1);
      expect(errors[0].range[0]).toBe(21);
    });

    test('flags an ampersand in prose that appears after a closed quoted span', () => {
      const markdown = 'The "verbatim" label covers dogs & cats too.';
      const errors = runRuleWithContent(markdown);

      expect(errors).toHaveLength(1);
    });

    test('does not exempt an ampersand before the first double quote', () => {
      const markdown = 'Dogs & cats appear in the "Max of CPU & GPU" sensor.';
      const errors = runRuleWithContent(markdown);

      expect(errors).toHaveLength(1);
      expect(errors[0].range[0]).toBe(6);
    });

    test('flags prose ampersands after an unpaired quote inside a code span', () => {
      // A quote inside a code span must not vote in the quote census, or its
      // parity flip silences every prose ampersand later on the line.
      const markdown = 'Use `it\'s a "test` value and real & dogs "quoted" cats & mice.';
      const errors = runRuleWithContent(markdown);

      expect(errors).toHaveLength(2);
      expect(errors.map((e) => e.range[0])).toEqual([35, 56]);
    });

    test('flags an ampersand between a pair of typographic quotes', () => {
      // Curly quotes are not verbatim delimiters, so the & between them counts.
      const markdown = 'The \u201cCPU & GPU\u201d sensor is fast.';
      const errors = runRuleWithContent(markdown);

      expect(errors).toHaveLength(1);
    });

    test('still flags an ampersand in prose containing typographic quotes', () => {
      // Curly quotes are not treated as verbatim string delimiters.
      const markdown = 'The \u201cMax of CPU\u201d sensor covers dogs & cats.';
      const errors = runRuleWithContent(markdown);

      expect(errors).toHaveLength(1);
    });
  });

  describe('no autofix on a line with an unclosed quote (#350)', () => {
    test('should withhold fixInfo when a quoted string wraps across two lines', () => {
      // Quotes pair per line, so neither line sees its ampersand as quoted.
      // The warnings remain; only the fix that would rewrite quoted text goes.
      const markdown = 'He copied "Max of CPU & GPU\nand memory & disk" from the sensor.';
      const errors = runRuleWithContent(markdown);

      expect(errors.map((e) => e.lineNumber)).toEqual([1, 2]);
      expect(errors.map((e) => e.fixInfo)).toEqual([undefined, undefined]);
    });

    test('should withhold fixInfo from a prose report when its line has an unclosed quote', () => {
      // Suppression is per line, not per violation: this ampersand really is
      // prose, but the line's unclosed quote withholds its fix anyway.
      const errors = runRuleWithContent('He said "hello there and then dogs & cats appeared.');

      expect(errors.map((e) => e.range[0])).toEqual([36]);
      expect(errors[0].fixInfo).toBeUndefined();
    });

    test('should keep fixInfo when every quote on the line closes', () => {
      const errors = runRuleWithContent('Compare "CPU & GPU" & "disk & network" readings.');

      expect(errors.map((e) => e.range[0])).toEqual([21]);
      expect(errors[0].fixInfo).toMatchObject({ editColumn: 21, insertText: 'and' });
    });

    describe('a quotation spanning several lines of one paragraph', () => {
      // These lint through markdownlint so the rule sees real paragraph tokens.
      test('should withhold fixInfo when a line starts inside a quotation opened earlier', async () => {
        expect(await lintFixes('He said "foo\nbar & baz\nqux" end.')).toEqual([[2, false]]);
      });

      test('should withhold fixInfo on every middle line of a four-line quotation', async () => {
        expect(await lintFixes('He said "foo\nbar & baz\nmore & less\nqux" end.')).toEqual([
          [2, false],
          [3, false]
        ]);
      });

      test('should keep fixInfo when the quotation closed on an earlier line', async () => {
        expect(await lintFixes('He said "foo\nbar" end.\nCats & dogs.')).toEqual([[3, true]]);
      });

      test('should withhold fixInfo when a list paragraph continues on a deeply indented line', async () => {
        // The 4-space line is a paragraph continuation, not indented code, so
        // the quotation stays open through it.
        const markdown = '- item says "foo\n    bar\n  baz & qux\n  end" tail.';

        expect(await lintFixes(markdown)).toEqual([[3, false]]);
      });

      test('should withhold fixInfo inside a quotation in a multiline setext heading', async () => {
        expect(await lintFixes('He said "foo\nbar & baz\nqux"\n===')).toEqual([[2, false]]);
      });

      test('should keep fixInfo in a paragraph after a one-line setext heading', async () => {
        expect(await lintFixes('A 12" display\n===\nDogs & cats.')).toEqual([[3, true]]);
      });

      test('should skip the quote pre-pass when the document has no ampersand', () => {
        let tokensRead = false;
        const params = {
          name: 'test.md',
          lines: ['He said "foo', 'bar baz', 'qux" end.'],
          parsers: {
            micromark: {
              get tokens() {
                tokensRead = true;
                return [];
              }
            }
          }
        };

        noLiteralAmpersandRule.function(params, () => {});

        expect(tokensRead).toBe(false);
      });

      // A stray unmatched quote must not reach past its own paragraph.
      test.each([
        ['a blank line', 'He said "foo bar.\n\nCats & dogs.', 3],
        ['fenced code', 'He said "foo bar.\n```\ncode\n```\nCats & dogs.', 5],
        // Pins markdownlint's front-matter stripping, not the rule: lint never passes these lines.
        ['front matter', '---\ntitle: "x\n---\nCats & dogs.', 4],
        ['a heading', '# A 12" display\nDogs & cats.', 2],
        ['a list item', '- Use a 5" ruler\n- Dogs & cats are pets', 2],
        ['a table row', '| a | b |\n|---|---|\n| 5" | x |\n| Dogs & cats | y |', 4]
      ])('should keep fixInfo when the stray quote is cut off by %s', async (_boundary, markdown, line) => {
        expect(await lintFixes(markdown)).toEqual([[line, true]]);
      });
    });

    describe('telemetry', () => {
      afterEach(() => {
        initTelemetry({ enabled: false });
      });

      test('should record no applied decision when the fix is withheld', () => {
        const telemetry = initTelemetry({ enabled: true });
        const errors = runRuleWithContent('He said "dogs & cats.');

        expect(errors).toHaveLength(1);
        expect(telemetry.getData().decisions).toEqual([]);
      });

      test('should record an applied decision when the fix is offered', () => {
        const telemetry = initTelemetry({ enabled: true });
        runRuleWithContent('Dogs & cats.');

        expect(telemetry.getData().decisions.map((d) => [d.rule, d.applied])).toEqual([
          ['no-literal-ampersand', true]
        ]);
      });
    });
  });

  describe('unified verbatim-span derivation (#336)', () => {
    // The ampersand decision and the quote census read one span list, so an
    // unbalanced quote inside any verbatim span cannot flip the parity of the
    // prose that follows it. One row per mechanism that contributes a span.
    const mechanismCases = [
      ['inline code', 'Use `a "b` and dogs & cats.', 21],
      ['link destination', 'See [x](https://e.com/a"b) and dogs & cats.', 37],
      ['HTML comment', '<!-- note "x --> and dogs & cats.', 27],
      ['HTML tag', '<span title="x> and dogs & cats" tail.', 26],
      ['link text', 'Read [a "b] and dogs & cats" now.', 22],
      ['backslash escape', 'A literal \\" precedes dogs & cats, then "quoted".', 28]
    ];

    test.each(mechanismCases)(
      'an unbalanced quote in %s still leaves the prose ampersand flagged',
      (_mechanism, markdown, column) => {
        const errors = runRuleWithContent(markdown);

        expect(errors.map((e) => e.range[0])).toEqual([column]);
      }
    );

    test('flags a prose ampersand after an odd quote inside an HTML tag', () => {
      // Round 2: the tag span ends at its `>`, so the attribute-delimiting
      // quote never votes in the census and both ampersands stay prose.
      const markdown = '<img alt="x> stray & inside odd-tag" more & prose.';
      const errors = runRuleWithContent(markdown);

      expect(errors.map((e) => e.range[0])).toEqual([20, 43]);
    });

    test('flags a prose ampersand after an odd quote inside link text', () => {
      // Round 2: the bracketed label is a span, so its stray quote is not a
      // prose delimiter and the later quoted span pairs correctly.
      const markdown = 'See [odd "quote in text] and real & prose "closed" more & stuff.';
      const errors = runRuleWithContent(markdown);

      expect(errors.map((e) => e.range[0])).toEqual([35, 57]);
    });

    test('an escaped quote does not open or close a quoted span', () => {
      // A `\"` renders as a plain quote but delimits nothing, so it must not
      // pair with a later opening quote and swallow the prose between them.
      const markdown = 'A literal \\" precedes dogs & cats, then "quoted".';
      const errors = runRuleWithContent(markdown);

      expect(errors.map((e) => e.range[0])).toEqual([28]);
    });

    test('an escaped backslash before a quote leaves the quote delimiting', () => {
      // `\\"` is an escaped backslash followed by a real delimiter, which
      // opens a span covering the ampersand that follows.
      const markdown = 'A \\\\" real quote pairs, dogs & cats "x".';
      const errors = runRuleWithContent(markdown);

      expect(errors).toHaveLength(0);
    });

    test('an unmatched opening bracket does not exempt later prose', () => {
      // A lone `[` opens no span, exactly as a lone quote opens no span.
      const markdown = 'See [odd & thing without a close bracket.';
      const errors = runRuleWithContent(markdown);

      expect(errors.map((e) => e.range[0])).toEqual([10]);
    });

    test('an unterminated HTML tag covers the rest of the line', () => {
      // A tag whose `>` is on a later line still spans to the line end, the
      // same rule the shared map applies to an unterminated HTML comment.
      const markdown = 'A tag left open <div class=a & b';
      const errors = runRuleWithContent(markdown);

      expect(errors).toHaveLength(0);
    });

    test('an ampersand inside link text stays exempt', () => {
      const markdown = 'See [Research & Development](https://example.com) today.';
      const errors = runRuleWithContent(markdown);

      expect(errors).toHaveLength(0);
    });

    describe('a genuinely quoted ampersand stays exempt', () => {
      test('quoted span containing a code span with a stray quote', () => {
        const markdown = 'Label "CPU `a "b` & GPU" done.';
        const errors = runRuleWithContent(markdown);

        expect(errors).toHaveLength(0);
      });

      test('two quoted spans separated by a code span with a stray quote', () => {
        const markdown = 'Use "A & B" `x "y` and "C & D" here.';
        const errors = runRuleWithContent(markdown);

        expect(errors).toHaveLength(0);
      });

      test('quoted span inside link text', () => {
        const markdown = 'See [the "A & B" list](x.md) now.';
        const errors = runRuleWithContent(markdown);

        expect(errors).toHaveLength(0);
      });

      test('quoted span after a code span holding only a quote', () => {
        const markdown = 'Use `"`, then "CPU & GPU".';
        const errors = runRuleWithContent(markdown);

        expect(errors).toHaveLength(0);
      });

      test('quoted span whose inner quotes are backslash-escaped', () => {
        const markdown = '"Run \\"CPU & GPU\\" now".';
        const errors = runRuleWithContent(markdown);

        expect(errors).toHaveLength(0);
      });
    });

    describe('previously verified behaviors survive the restructure', () => {
      test('an ampersand inside an HTML attribute stays exempt', () => {
        const errors = runRuleWithContent('<img alt="a & b">');

        expect(errors).toHaveLength(0);
      });

      test('an ampersand inside a link title stays exempt', () => {
        const errors = runRuleWithContent('[x](y "a & b")');

        expect(errors).toHaveLength(0);
      });

      test('an ampersand after a single unmatched quote is still flagged', () => {
        const errors = runRuleWithContent('He said "hello there and then dogs & cats appeared.');

        expect(errors.map((e) => e.range[0])).toEqual([36]);
      });

      test('only the inside ampersands are exempt across two quoted spans', () => {
        const errors = runRuleWithContent('Compare "CPU & GPU" & "disk & network" readings.');

        expect(errors.map((e) => e.range[0])).toEqual([21]);
      });

      test('typographic quotes create no exemption', () => {
        const errors = runRuleWithContent('The “CPU & GPU” sensor is fast.');

        expect(errors.map((e) => e.range[0])).toEqual([10]);
      });

      test('a stray angle bracket is not an HTML tag', () => {
        const errors = runRuleWithContent('Test < & > more text');

        expect(errors.map((e) => e.range[0])).toEqual([8]);
      });

      test('skipInlineCode false reports the code ampersand, quotes still do not delimit', () => {
        const markdown = 'Use `a "b & c` and dogs & mice.';

        // Default: the code-span ampersand is exempt, the prose one is not.
        expect(runRuleWithContent(markdown).map((e) => e.range[0])).toEqual([25]);
        // skipInlineCode: false reports the code-span ampersand as well, and
        // the quote inside the code span still delimits nothing.
        expect(
          runRuleWithConfig(markdown, { skipInlineCode: false }).map((e) => e.range[0])
        ).toEqual([11, 25]);
      });
    });
  });

  describe('rule metadata', () => {
    test('has correct rule names', () => {
      expect(noLiteralAmpersandRule.names).toEqual(['no-literal-ampersand', 'NLA001']);
    });

    test('has appropriate description', () => {
      expect(noLiteralAmpersandRule.description).toBe('Flags standalone ampersands (&) and suggests replacing with "and"');
    });

    test('has correct tags', () => {
      expect(noLiteralAmpersandRule.tags).toEqual(['readability', 'style']);
    });

    test('is fixable', () => {
      expect(noLiteralAmpersandRule.fixable).toBe(true);
    });

    test('uses micromark parser', () => {
      expect(noLiteralAmpersandRule.parser).toBe('micromark');
    });
  });
});