// @ts-check

/**
 * @fileoverview Tests for no-dead-internal-links rule.
 */

import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import { lint } from 'markdownlint/promise';
import { lint as lintSync } from 'markdownlint/sync';
import noDeadInternalLinksRule, { _forTesting, clearCaches } from '../../src/rules/no-dead-internal-links.js';

const { getCacheStats } = _forTesting;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Parse markdown the way markdownlint does and return the micromark tokens it
 * hands a rule, so direct calls to the rule function see real links.
 * @param {string} markdown - Markdown content
 * @returns {object[]} The document's micromark tokens
 */
function micromarkTokens(markdown) {
  let tokens = [];
  lintSync({
    strings: { capture: markdown },
    config: { default: false, 'capture-tokens': true },
    customRules: [{
      names: ['capture-tokens'],
      description: 'Capture micromark tokens',
      tags: ['test'],
      parser: 'micromark',
      function: (params) => { tokens = params.parsers.micromark.tokens; }
    }]
  });
  return tokens;
}

/**
 * Helper function to run the rule on a file with proper file path context.
 * @param {string} fixturePath - Path to the fixture file
 * @returns {Promise<Object[]>} Array of linting errors
 */
async function runRuleOnFixture(fixturePath) {
  const options = {
    files: [fixturePath],
    customRules: [noDeadInternalLinksRule],
    config: {
      'no-dead-internal-links': true,
      'default': false // Disable all default rules
    }
  };

  const results = await lint(options);
  return results[fixturePath] || [];
}

/**
 * Helper function to run the rule on a file synchronously for cache testing.
 * @param {string} filePath - Path to the file
 * @returns {Object[]} Array of errors
 */
function runRuleOnFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  
  const errors = [];
  const onError = (error) => errors.push(error);

  const params = {
    name: filePath,
    lines: content.split('\n'),
    parsers: {
      micromark: {
        tokens: micromarkTokens(content)
      }
    }
  };

  noDeadInternalLinksRule.function(params, onError);
  return errors;
}

/**
 * Helper function to run the rule on markdown content with a specific file context.
 * @param {string} markdown - Markdown content
 * @param {string} fileName - File name for context
 * @param {Object} config - Configuration for the rule
 * @returns {Array} Array of errors
 */
function runRuleWithContent(markdown, fileName, config = {}) {
  const errors = [];
  const onError = (error) => errors.push(error);

  const params = {
    name: fileName,
    lines: markdown.split('\n'),
    config: {
      'no-dead-internal-links': config
    },
    parsers: {
      micromark: {
        tokens: micromarkTokens(markdown)
      }
    }
  };

  noDeadInternalLinksRule.function(params, onError);
  return errors;
}

describe('no-dead-internal-links rule', () => {
  beforeEach(() => clearCaches());

  const fixturesDir = path.resolve(__dirname, '../fixtures/no-dead-internal-links');
  const passingFixture = path.join(fixturesDir, 'passing.fixture.md');
  const failingFixture = path.join(fixturesDir, 'failing.fixture.md');

  describe('passing fixtures', () => {
    test('does not report violations for valid internal links', async () => {
      const errors = await runRuleOnFixture(passingFixture);
      const ruleViolations = errors.filter(
        (v) => v.ruleNames.includes('no-dead-internal-links') || v.ruleNames.includes('DL001')
      );

      expect(ruleViolations).toHaveLength(0);
    });
  });

  describe('failing fixtures', () => {
    test('reports violations for invalid internal links', async () => {
      const errors = await runRuleOnFixture(failingFixture);
      const ruleViolations = errors.filter(
        (v) => v.ruleNames.includes('no-dead-internal-links') || v.ruleNames.includes('DL001')
      );

      expect(ruleViolations.length).toBeGreaterThan(0);
      
      // Verify some specific error messages
      const errorDetails = ruleViolations.map(v => v.errorDetail);
      
      expect(errorDetails).toContain('Heading anchor "#this-heading-does-not-exist" not found in current file');
      expect(errorDetails).toContain('Link target "non-existent-file.md" does not exist');
      expect(errorDetails).toContain('Heading anchor "#non-existent-section" not found in "existing-file.md"');
      expect(errorDetails).toContain('Link target "missing-directory/" does not exist');
    });
  });

  describe('specific link validation', () => {
    const testFile = path.join(fixturesDir, 'test-file.md');

    test('validates same-page anchor links', () => {
      const markdown = `
# Main heading
## Section one
This is [a link to section one](#section-one).
This is [a link to non-existent section](#missing-section).
`;
      
      const errors = runRuleWithContent(markdown, testFile);
      
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#missing-section" not found in current file');
    });

    test('validates file existence', () => {
      const markdown = `
[Existing file](existing-file.md)
[Missing file](missing-file.md)
[Existing subdirectory file](subdirectory/nested-file.md)
[Missing subdirectory file](subdirectory/missing.md)
`;
      
      const errors = runRuleWithContent(markdown, testFile);
      
      expect(errors).toHaveLength(2);
      expect(errors[0].detail).toContain('Link target "missing-file.md" does not exist');
      expect(errors[1].detail).toContain('Link target "subdirectory/missing.md" does not exist');
    });

    test('resolves percent-encoded spaces to real filenames', () => {
      const markdown = `
[Encoded space, target exists](spaced%20file.md)
[Encoded space, target missing](missing%20file.md)
`;

      const errors = runRuleWithContent(markdown, testFile);

      // The encoded link to "spaced file.md" resolves; only the missing one
      // errors, and it reports the decoded target name.
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "missing file.md" does not exist');
    });

    test('does not throw on a malformed percent escape', () => {
      const markdown = '[Bad escape](bad%ZZname.md)\n';

      const errors = runRuleWithContent(markdown, testFile);

      // Malformed escapes fall back to the raw path rather than crashing.
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "bad%ZZname.md" does not exist');
    });

    test('validates heading anchors in other files', () => {
      const markdown = `
[Valid heading](existing-file.md#section-one)
[Invalid heading](existing-file.md#missing-heading)
[Valid nested heading](existing-file.md#nested-heading)
[Invalid nested heading](existing-file.md#wrong-nested)
`;
      
      const errors = runRuleWithContent(markdown, testFile);
      
      expect(errors).toHaveLength(2);
      expect(errors[0].detail).toContain('Heading anchor "#missing-heading" not found in "existing-file.md"');
      expect(errors[1].detail).toContain('Heading anchor "#wrong-nested" not found in "existing-file.md"');
    });

    test('ignores external links', () => {
      const markdown = `
[Google](https://google.com)
[GitHub](https://github.com)
[Email](mailto:test@example.com)
[File protocol](file:///etc/hosts)
[FTP](ftp://files.example.com)
`;
      
      const errors = runRuleWithContent(markdown, testFile);
      
      expect(errors).toHaveLength(0);
    });

    test('validates directory links', () => {
      const markdown = `
[Existing directory](subdirectory/)
[Missing directory](missing-dir/)
[Current directory](./)
[Parent directory](../)
`;
      
      const errors = runRuleWithContent(markdown, testFile);
      
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "missing-dir/" does not exist');
    });

    test('handles files without extensions', () => {
      const markdown = `
[File without extension](existing-file)
[Missing file without extension](missing-file)
`;
      
      const errors = runRuleWithContent(markdown, testFile);
      
      // The rule should find existing-file.md when looking for existing-file
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "missing-file" does not exist');
    });

    test('handles complex anchor formatting', () => {
      const markdown = `
# Test Heading With Special Characters!
## Another Section & More Text

[Link to first heading](#test-heading-with-special-characters)
[Link to second heading](#another-section--more-text)
[Link to wrong format](#Test-Heading-With-Special-Characters!)
`;
      
      const errors = runRuleWithContent(markdown, testFile);
      
      // Should report 1 error: case is ignored, but the "!" never appears in a slug
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#Test-Heading-With-Special-Characters!" not found in current file');
    });
  });

  describe('edge cases', () => {
    test('handles empty file name gracefully', () => {
      const markdown = '[Link](test.md)';
      const errors = runRuleWithContent(markdown, '');
      
      // Should not crash and should not report errors without file context
      expect(errors).toHaveLength(0);
    });

    test('handles stdin input gracefully', () => {
      const markdown = '[Link](test.md)';
      const errors = runRuleWithContent(markdown, '<stdin>');
      
      // Should not crash and should not report errors for stdin
      expect(errors).toHaveLength(0);
    });

    test('handles malformed links gracefully', () => {
      const markdown = `
[Incomplete link](
[Missing closing](test.md
Broken [link format
[](empty-text.md)
[Empty URL]()
`;
      
      const testFile = path.join(fixturesDir, 'test.md');
      const errors = runRuleWithContent(markdown, testFile);
      
      // Should handle malformed links without crashing
      // Only well-formed links should be validated
      expect(Array.isArray(errors)).toBe(true);
    });

    test('validates multiple links on same line', () => {
      const markdown = 'Check [existing file](existing-file.md) and [missing file](missing.md) for details.';
      
      const testFile = path.join(fixturesDir, 'test.md');
      const errors = runRuleWithContent(markdown, testFile);
      
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "missing.md" does not exist');
    });
  });

  describe('rule metadata', () => {
    test('has correct rule names', () => {
      expect(noDeadInternalLinksRule.names).toEqual(['no-dead-internal-links', 'DL001']);
    });

    test('has appropriate description', () => {
      expect(noDeadInternalLinksRule.description).toBe('Detects broken internal links to files or headings. Uses caching for performance with large projects.');
    });

    test('has correct tags', () => {
      expect(noDeadInternalLinksRule.tags).toEqual(['links', 'validation', 'performance']);
    });

    test('is not fixable', () => {
      expect(noDeadInternalLinksRule.fixable).toBe(false);
    });

    test('uses micromark parser', () => {
      expect(noDeadInternalLinksRule.parser).toBe('micromark');
    });
  });

  describe('performance optimizations', () => {
    test('provides cache management functions', () => {
      expect(typeof clearCaches).toBe('function');
      expect(typeof getCacheStats).toBe('function');
    });

    test('cache stats provide meaningful information', () => {
      // Clear caches first to ensure clean state
      clearCaches();
      
      // Check initial state
      const initialStats = getCacheStats();
      expect(initialStats).toHaveProperty('headingCache');
      expect(typeof initialStats.headingCache).toBe('number');
    });

    test('cache clearing works correctly', () => {
      // Run a test that should populate caches
      const testFile = path.join(__dirname, '../fixtures/no-dead-internal-links/passing.fixture.md');
      runRuleOnFile(testFile);
      
      // Check that caches have some data
      const beforeClear = getCacheStats();
      expect(beforeClear.headingCache).toBeGreaterThan(0);
      
      // Clear caches
      clearCaches();
      
      // Check that caches are empty
      const afterClear = getCacheStats();
      expect(afterClear.headingCache).toBe(0);
    });
  });

  describe('allowedExtensions configuration', () => {
    const testFile = path.join(fixturesDir, 'test-file.md');

    test('uses default extensions (.md, .markdown) when not configured', () => {
      const markdown = `
[Link without extension](existing-file)
[Link to non-markdown file](test-file.txt)
[Link to missing file](missing-file.xyz)
`;

      const errors = runRuleWithContent(markdown, testFile);

      // Should find existing-file.md, find test-file.txt (since it exists), but fail on missing file
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "missing-file.xyz" does not exist');
    });

    test('respects custom allowedExtensions configuration', () => {
      const markdown = `
[Link without extension](test-file)
[Link to markdown](existing-file)
[Link to html file](test-file.html)
`;

      const config = {
        allowedExtensions: ['.txt', '.html']
      };

      const errors = runRuleWithContent(markdown, testFile, config);

      // With custom extensions, should find test-file.txt but not existing-file.md
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "existing-file" does not exist');
    });

    test('allows multiple custom extensions', () => {
      const markdown = `
[Link to text file](test-file)
[Link to html file](test-file)
[Link to missing file](missing-file)
`;

      const config = {
        allowedExtensions: ['.txt', '.html', '.md']
      };

      const errors = runRuleWithContent(markdown, testFile, config);

      // Should find test-file.txt and test-file.html, but fail on missing-file
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "missing-file" does not exist');
    });

    test('handles empty allowedExtensions array', () => {
      const markdown = `
[Link without extension](existing-file)
[Link with extension](existing-file.md)
`;

      const config = {
        allowedExtensions: []
      };

      const errors = runRuleWithContent(markdown, testFile, config);

      // With empty extensions, only files with exact names should work
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "existing-file" does not exist');
    });

    test('validates anchors work with custom extensions', () => {
      const markdown = `
[Link to text file with anchor](test-file#heading)
`;

      const config = {
        allowedExtensions: ['.txt'],
        checkAnchors: true
      };

      const errors = runRuleWithContent(markdown, testFile, config);

      // Should find test-file.txt but fail on anchor validation
      // (since .txt files don't have markdown headings)
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#heading" not found in "test-file"');
    });

    test('works with files that have explicit extensions', () => {
      const markdown = `
[Direct link to txt](test-file.txt)
[Direct link to html](test-file.html)
[Direct link to missing](missing.txt)
`;

      const config = {
        allowedExtensions: ['.md']  // Different from actual file extensions
      };

      const errors = runRuleWithContent(markdown, testFile, config);

      // Should validate existing files regardless of allowedExtensions when extension is explicit
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "missing.txt" does not exist');
    });

    test('reports configuration errors for non-string values in allowedExtensions', () => {
      const markdown = `
[Link without extension](existing-file)
`;

      const config = {
        allowedExtensions: ['.md', null, undefined, 123, '.txt']  // Mixed types
      };

      const errors = runRuleWithContent(markdown, testFile, config);

      // Should report configuration validation errors
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].detail).toContain('Configuration validation failed');
      expect(errors[0].detail).toContain('allowedExtensions');
    });

    test('reports configuration errors for invalid type', () => {
      const markdown = `
[Link without extension](existing-file)
`;

      const config = {
        allowedExtensions: "not-an-array"  // Invalid type
      };

      const errors = runRuleWithContent(markdown, testFile, config);

      // Should report configuration error for wrong type
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].detail).toContain('Configuration validation failed');
      expect(errors[0].detail).toContain('allowedExtensions must be an array');
    });

    test('case sensitivity in extensions (when filesystem supports it)', () => {
      const markdown = `
[Link without extension](test-file)
[Link to missing file](missing-file)
`;

      const config = {
        allowedExtensions: ['.TXT', '.HTML']  // Uppercase extensions
      };

      const errors = runRuleWithContent(markdown, testFile, config);

      // On case-sensitive filesystems, extensions should be case sensitive
      // On case-insensitive filesystems (like macOS default), this may still find files
      // Test should have at least 1 error (for missing-file)
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some(e => e.detail.includes('missing-file'))).toBe(true);
    });
  });

  describe('setext heading support', () => {
    const testFile = path.join(fixturesDir, 'test-file.md');

    test('recognizes setext H1 headings (underlined with =)', () => {
      const markdown = `
Setext Heading Level 1
======================

This is [a link to setext heading](#setext-heading-level-1).
This is [a link to non-existent heading](#missing-setext-heading).
`;

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#missing-setext-heading" not found in current file');
    });

    test('recognizes setext H2 headings (underlined with -)', () => {
      const markdown = `
Setext Heading Level 2
----------------------

This is [a link to setext H2](#setext-heading-level-2).
This is [a link to missing H2](#missing-h2).
`;

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#missing-h2" not found in current file');
    });

    test('handles mixed ATX and setext headings', () => {
      const markdown = `
# ATX Heading

Setext Heading
==============

## Another ATX

Another Setext
--------------

[Link to ATX](#atx-heading)
[Link to setext H1](#setext-heading)
[Link to ATX H2](#another-atx)
[Link to setext H2](#another-setext)
[Link to missing](#missing-heading)
`;

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#missing-heading" not found in current file');
    });

    test('requires minimum underline length for setext headings', () => {
      const markdown = `
Too Short Underline
=

Valid Underline
===============

[Link to short](#too-short-underline)
[Link to valid](#valid-underline)
`;

      const errors = runRuleWithContent(markdown, testFile);

      // Should not recognize "Too Short Underline" because underline is < 3 chars
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#too-short-underline" not found in current file');
    });

    test('handles setext headings with special characters', () => {
      const markdown = `
Special Characters & Symbols!
=============================

Mixed Content-123 (Test)
------------------------

[Link to special](#special-characters--symbols)
[Link to mixed](#mixed-content-123-test)
[Link to wrong format](#Special-Characters-&-Symbols!)
`;

      const errors = runRuleWithContent(markdown, testFile);

      // Should only fail on the wrong format link
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#Special-Characters-&-Symbols!" not found in current file');
    });

    test('ignores lines that look like setext but are not headings', () => {
      // The "====" below has a blank line above it (not preceded by heading
      // text), so it must not be treated as a setext underline.
      const markdown = `
Regular paragraph text.

====
Another paragraph.

---

[Link to fake heading](#regular-paragraph-text)
`;

      const errors = runRuleWithContent(markdown, testFile);

      // Should not recognize the fake heading
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#regular-paragraph-text" not found in current file');
    });

    test('validates setext headings in external files', () => {
      const markdown = `
[Link to setext in existing file](setext-headings-test.md#setext-heading-level-1)
[Link to missing setext](setext-headings-test.md#non-existent-setext)
`;

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#non-existent-setext" not found in "setext-headings-test.md"');
    });
  });

  describe('placeholder pattern detection', () => {
    const testFile = path.join(fixturesDir, 'test-file.md');

    describe('allowPlaceholders: true', () => {
      test('should allow URL placeholder', () => {
        const markdown = `
[Documentation](URL)
[Another link](url)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['URL', 'link', 'PLACEHOLDER', 'TODO', 'XXX', 'path/to/', 'example.com']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(0);
      });

      test('should allow link placeholder', () => {
        const markdown = `
[View in browser](link)
[Service portal](link)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['URL', 'link', 'PLACEHOLDER', 'TODO', 'XXX', 'path/to/', 'example.com']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(0);
      });

      test('should allow PLACEHOLDER.md', () => {
        const markdown = `
[Configuration guide](PLACEHOLDER.md)
[Template](PLACEHOLDER)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['URL', 'link', 'PLACEHOLDER', 'TODO', 'XXX', 'path/to/', 'example.com']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(0);
      });

      test('should allow TODO.md', () => {
        const markdown = `
[Pending items](TODO.md)
[Implementation plan](TODO)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['URL', 'link', 'PLACEHOLDER', 'TODO', 'XXX', 'path/to/', 'example.com']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(0);
      });

      test('should allow adr-XXX-title.md pattern', () => {
        const markdown = `
[ADR template](adr-XXX-title.md)
[Decision doc](doc-XXX-format.md)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['URL', 'link', 'PLACEHOLDER', 'TODO', 'XXX', 'path/to/', 'example.com']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(0);
      });

      test('should allow path/to/ prefix', () => {
        const markdown = `
[Example file](path/to/file.md)
[Image](path/to/image.png)
[Resource](path/to/nested/resource.txt)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['URL', 'link', 'PLACEHOLDER', 'TODO', 'XXX', 'path/to/', 'example.com']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(0);
      });

      test('should still flag actual broken links', () => {
        const markdown = `
[Real broken link](non-existent-file.md)
[Missing doc](missing-document.md)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['URL', 'link', 'PLACEHOLDER', 'TODO', 'XXX', 'path/to/', 'example.com']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(2);
        expect(errors[0].detail).toContain('Link target "non-existent-file.md" does not exist');
        expect(errors[1].detail).toContain('Link target "missing-document.md" does not exist');
      });

      test('should handle mixed placeholders and real links', () => {
        const markdown = `
[Placeholder](URL)
[Real file](existing-file.md)
[Missing file](broken.md)
[Another placeholder](TODO.md)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['URL', 'link', 'PLACEHOLDER', 'TODO', 'XXX', 'path/to/', 'example.com']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(1);
        expect(errors[0].detail).toContain('Link target "broken.md" does not exist');
      });
    });

    describe('allowPlaceholders: false', () => {
      test('should validate placeholders as normal links when disabled', () => {
        const markdown = `
[Documentation](URL)
[Guide](PLACEHOLDER.md)
[Items](TODO.md)
`;

        const config = {
          allowPlaceholders: false,
          placeholderPatterns: ['URL', 'link', 'PLACEHOLDER', 'TODO', 'XXX', 'path/to/', 'example.com']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(3);
        expect(errors[0].detail).toContain('Link target "URL" does not exist');
        expect(errors[1].detail).toContain('Link target "PLACEHOLDER.md" does not exist');
        expect(errors[2].detail).toContain('Link target "TODO.md" does not exist');
      });
    });

    describe('custom placeholderPatterns', () => {
      test('should respect custom placeholder patterns', () => {
        const markdown = `
[Custom placeholder](CUSTOM.md)
[Example](EXAMPLE)
[Template](TEMPLATE.md)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['CUSTOM', 'EXAMPLE', 'TEMPLATE']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(0);
      });

      test('should not match default patterns when custom patterns provided', () => {
        const markdown = `
[Custom works](CUSTOM.md)
[Default URL does not work](URL)
[Default PLACEHOLDER does not work](PLACEHOLDER.md)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['CUSTOM']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(2);
        expect(errors[0].detail).toContain('Link target "URL" does not exist');
        expect(errors[1].detail).toContain('Link target "PLACEHOLDER.md" does not exist');
      });

      test('should work with empty patterns array', () => {
        const markdown = `
[Link](URL)
[Guide](PLACEHOLDER.md)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: []
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(2);
      });
    });

    describe('default patterns inside a longer name', () => {
      test('test_should_report_dead_link_when_placeholder_word_is_only_part_of_the_name', () => {
        const markdown = [
          '[a](docs/release-workflow.md)',
          '[b](guides/link-checker.md)',
          '[c](notes/url_rules.md)',
          '[d](docs/filename-conventions.md)',
          '[e](plans/project-todo.md)'
        ].join('\n');

        const errors = runRuleWithContent(markdown, testFile);

        expect(errors.map((e) => [e.lineNumber, e.detail])).toEqual([
          [1, 'Link target "docs/release-workflow.md" does not exist'],
          [2, 'Link target "guides/link-checker.md" does not exist'],
          [3, 'Link target "notes/url_rules.md" does not exist'],
          [4, 'Link target "docs/filename-conventions.md" does not exist'],
          [5, 'Link target "plans/project-todo.md" does not exist']
        ]);
      });

      test('test_should_skip_link_when_whole_name_is_a_placeholder', () => {
        const markdown = [
          '[a](workflow.md)',
          '[b](docs/filename.md)',
          '[c](Link)',
          '[d](path/to/anything.md)',
          '[e](adr-XXX-title.md)'
        ].join('\n');

        const errors = runRuleWithContent(markdown, testFile);

        expect(errors).toEqual([]);
      });
    });

    describe('default behavior (no configuration)', () => {
      test('should allow placeholders by default', () => {
        const markdown = `
[Documentation](URL)
[Guide](PLACEHOLDER.md)
`;

        // No config provided - should use defaults
        const errors = runRuleWithContent(markdown, testFile);

        // Default is allowPlaceholders: true, so these should NOT be flagged
        expect(errors).toHaveLength(0);
      });
    });

    describe('edge cases', () => {
      test('should handle case-insensitive placeholder matching', () => {
        const markdown = `
[Link 1](url)
[Link 2](URL)
[Link 3](Url)
[Link 4](uRl)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['URL']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(0);
      });

      test('should handle placeholders in image links', () => {
        const markdown = `
![Alt text](URL)
![Diagram](path/to/image.png)
![Screenshot](PLACEHOLDER.png)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['URL', 'PLACEHOLDER', 'path/to/']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(0);
      });

      test('should not flag same-page anchors as placeholders', () => {
        const markdown = `
# URL Section

[Link to URL section](#url-section)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['URL']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(0);
      });

      test('should handle placeholders with anchors', () => {
        const markdown = `
[Link with anchor](URL#section)
[Placeholder with anchor](PLACEHOLDER.md#heading)
`;

        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['URL', 'PLACEHOLDER']
        };

        const errors = runRuleWithContent(markdown, testFile, config);
        expect(errors).toHaveLength(0);
      });
    });

    describe('integration with placeholders.fixture.md', () => {
      test('validates placeholders fixture with allowPlaceholders enabled', async () => {
        const placeholdersFixture = path.join(fixturesDir, 'placeholders.fixture.md');

        // Read fixture and run with allowPlaceholders: true
        const content = fs.readFileSync(placeholdersFixture, 'utf8');
        const config = {
          allowPlaceholders: true,
          placeholderPatterns: ['URL', 'link', 'PLACEHOLDER', 'TODO', 'XXX', 'path/to/', 'example.com']
        };

        const errors = runRuleWithContent(content, placeholdersFixture, config);

        // Should only flag actual broken links, not placeholders
        // The fixture has intentional broken links in "Should flag" section
        const brokenLinkErrors = errors.filter(e =>
          e.detail.includes('does-not-exist.md') ||
          e.detail.includes('nonexistent-section') ||
          e.detail.includes('real-file.md') ||
          e.detail.includes('actual-image.png') ||
          e.detail.includes('api-guide.md') ||
          e.detail.includes('guide.md')
        );

        expect(brokenLinkErrors.length).toBeGreaterThan(0);

        // Should not flag placeholder patterns
        const placeholderErrors = errors.filter(e =>
          e.detail.includes('Link target "URL"') ||
          e.detail.includes('Link target "link"') ||
          e.detail.includes('Link target "PLACEHOLDER') ||
          e.detail.includes('Link target "TODO') ||
          e.detail.includes('Link target "path/to/')
        );

        expect(placeholderErrors).toHaveLength(0);
      });
    });
  });

  describe('GitHub slug algorithm (punctuation removal)', () => {
    const testFile = path.join(fixturesDir, 'test-file.md');

    test('removes punctuation rather than converting it to hyphens', () => {
      const markdown = `
# evals.json

[Link to dotted heading](#evalsjson)
[Link to old hyphenated form](#evals-json)
`;

      const errors = runRuleWithContent(markdown, testFile);

      // "evals.json" -> "evalsjson" (dot removed, not hyphenated)
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#evals-json" not found in current file');
    });

    test('removes apostrophes and keeps word boundaries', () => {
      const markdown = `
# Words that work vs don't

[Correct anchor](#words-that-work-vs-dont)
`;

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(0);
    });

    test('converts ordinary spaced headings to hyphenated slugs', () => {
      const markdown = `
# Some Heading

[Correct anchor](#some-heading)
`;

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(0);
    });

    test('gives each space around a stripped em dash its own hyphen', () => {
      const markdown = `
# Test

### Theft — host hardening does not close it

See [Theft](#theft--host-hardening-does-not-close-it) for details.
`;

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(0);
    });

    test('reports the collapsed single-hyphen form as a dead anchor', () => {
      const markdown = `
# Test

### Theft — host hardening does not close it

See [Theft](#theft-host-hardening-does-not-close-it) for details.
`;

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain(
        'Heading anchor "#theft-host-hardening-does-not-close-it" not found in current file'
      );
    });

    // GitHub's Markdown API and Gitea's renderer both give this heading the id
    // "alpha--beta-gamma": the en dash goes, and each space keeps its hyphen.
    test('gives each space around a stripped en dash its own hyphen', () => {
      const markdown = `
## Alpha – Beta gamma

See [Alpha](#alpha--beta-gamma) and [the collapsed form](#alpha-beta-gamma).
`;

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain(
        'Heading anchor "#alpha-beta-gamma" not found in current file'
      );
    });
  });

  // Expected slugs below were checked against the published github-slugger 2.0.0.
  describe('GitHub slug algorithm (#346, #347, #348)', () => {
    const testFile = path.join(fixturesDir, 'test-file.md');

    test('should accept a numbered suffix when a heading repeats (#346)', () => {
      const markdown = `
## Repeat

## Repeat

See [the second one](#repeat-1).
`;

      expect(runRuleWithContent(markdown, testFile)).toHaveLength(0);
    });

    test('should report a suffix when it exceeds the repeat count (#346)', () => {
      const markdown = `
## Repeat

## Repeat

See [the first](#repeat), [the second](#repeat-1), and [a third](#repeat-2).
`;

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#repeat-2" not found in current file');
    });

    test('should skip a suffix when another heading already claimed it (#346)', () => {
      const markdown = `
## Repeat

## Repeat 1

## Repeat

See [one](#repeat), [two](#repeat-1), and [three](#repeat-2).
`;

      expect(runRuleWithContent(markdown, testFile)).toHaveLength(0);
    });

    test('should match a same-page fragment when its case differs (#347)', () => {
      const markdown = `
## Foo bar

See [it](#Foo-bar).
`;

      expect(runRuleWithContent(markdown, testFile)).toHaveLength(0);
    });

    test('should match a cross-file fragment when its case differs (#347)', () => {
      const markdown = `
See [section one](existing-file.md#Section-One).
`;

      expect(runRuleWithContent(markdown, testFile)).toHaveLength(0);
    });

    test('should report a mixed-case fragment when no heading matches (#347)', () => {
      const markdown = `
## Foo bar

See [it](#Foo-baz) and [there](existing-file.md#Section-Nine).
`;

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(2);
      expect(errors[0].detail).toContain('Heading anchor "#Foo-baz" not found in current file');
      expect(errors[1].detail).toContain('Heading anchor "#Section-Nine" not found in "existing-file.md"');
    });

    test('should keep edge hyphens when edge punctuation is stripped (#348)', () => {
      const markdown = `
### — Alpha —

See [Alpha](#-alpha-).
`;

      expect(runRuleWithContent(markdown, testFile)).toHaveLength(0);
    });

    test('should report the edge-trimmed form when the slug keeps edge hyphens (#348)', () => {
      const markdown = `
### — Alpha —

See [Alpha](#alpha).
`;

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#alpha" not found in current file');
    });

    test('should drop the closing sequence when an ATX heading is closed', () => {
      const markdown = `
## Foo ##

See [Foo](#foo).
`;

      expect(runRuleWithContent(markdown, testFile)).toHaveLength(0);
    });

    test('should report the trailing-hyphen form when an ATX heading is closed', () => {
      const markdown = `
## Foo ##

See [Foo](#foo-).
`;

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Heading anchor "#foo-" not found in current file');
    });

    // Known limit: heading extraction does not detect code blocks, so a heading
    // line inside one still creates an anchor and advances the repeat counter.
    test('still counts a heading line inside fenced code toward repeat suffixes', () => {
      const markdown = [
        '## Repeat',
        '',
        '```markdown',
        '## Repeat',
        '```',
        '',
        'See [the heading](#repeat) and [a second one](#repeat-1).'
      ].join('\n');

      expect(runRuleWithContent(markdown, testFile)).toHaveLength(0);
    });

    test('keeps a setext heading nested in a list item as a link target', () => {
      const markdown = '-   item\n\n    Title\n    -----\n\n[x](#title)';

      expect(runRuleWithContent(markdown, testFile)).toHaveLength(0);
    });

    test('keeps headings after an inline triple-backtick span as link targets', () => {
      const markdown = '[x](#visible)\n\n```js```\n\n## Visible';

      expect(runRuleWithContent(markdown, testFile)).toHaveLength(0);
    });

    test('keeps headings after a fence marker inside an HTML comment as link targets', () => {
      const markdown = '[x](#visible)\n\n<!--\n```\n-->\n\n## Visible';

      expect(runRuleWithContent(markdown, testFile)).toHaveLength(0);
    });
  });

  describe('code-block blindness', () => {
    const testFile = path.join(fixturesDir, 'test-file.md');

    test('does not report links inside fenced code blocks', () => {
      const markdown = [
        '# Heading',
        '',
        '```markdown',
        '[Title](non-existent-file.md)',
        '```',
        ''
      ].join('\n');

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(0);
    });

    test('does not report links inside tilde-fenced code blocks', () => {
      const markdown = [
        '# Heading',
        '',
        '~~~',
        '[Title](non-existent-file.md)',
        '~~~',
        ''
      ].join('\n');

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(0);
    });

    test('does not report links inside inline code spans', () => {
      const markdown = 'Use the form `[x](non-existent-file.md)` in your docs.';

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(0);
    });

    test('still reports real links outside code', () => {
      const markdown = [
        '```',
        '[InCode](ignored-file.md)',
        '```',
        '',
        '[Real](non-existent-file.md)'
      ].join('\n');

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "non-existent-file.md" does not exist');
    });
  });

  describe('angle-bracket destinations', () => {
    const testFile = path.join(fixturesDir, 'test-file.md');

    test('resolves angle-bracket-wrapped destinations with spaces', () => {
      const markdown = '[x](<dir/Some File.md>)';

      const errors = runRuleWithContent(markdown, testFile);

      // dir/Some File.md exists, so no error after stripping < >
      expect(errors).toHaveLength(0);
    });

    test('still reports missing angle-bracket-wrapped destinations', () => {
      const markdown = '[x](<dir/Missing File.md>)';

      const errors = runRuleWithContent(markdown, testFile);

      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "dir/Missing File.md" does not exist');
    });
  });

  describe('linkBase configuration (DL001 #237)', () => {
    let repoRoot;
    let nestedFile;

    beforeEach(() => {
      repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dl001-linkbase-'));
      // Mark this directory as a repo root so auto-detection finds it.
      fs.mkdirSync(path.join(repoRoot, '.git'));
      // Root-relative target.
      fs.mkdirSync(path.join(repoRoot, 'docs', 'design'), { recursive: true });
      fs.writeFileSync(path.join(repoRoot, 'docs', 'design', 'x.md'), '# X\n');
      // Source file lives in a nested subdirectory.
      const nestedDir = path.join(repoRoot, 'a', 'b');
      fs.mkdirSync(nestedDir, { recursive: true });
      nestedFile = path.join(nestedDir, 'source.md');
      fs.writeFileSync(nestedFile, '# Source\n');
      clearCaches();
    });

    afterEach(() => {
      fs.rmSync(repoRoot, { recursive: true, force: true });
      clearCaches();
    });

    test('resolves root-relative link against repo root when linkBase is "root"', () => {
      const markdown = '[design](docs/design/x.md)';
      const errors = runRuleWithContent(markdown, nestedFile, { linkBase: 'root' });
      expect(errors).toHaveLength(0);
    });

    test('reports the same root-relative link as dead under default file base', () => {
      const markdown = '[design](docs/design/x.md)';
      const errors = runRuleWithContent(markdown, nestedFile, {});
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "docs/design/x.md" does not exist');
    });

    test('honors an explicit repoRoot over auto-detection', () => {
      const markdown = '[design](docs/design/x.md)';
      const errors = runRuleWithContent(markdown, nestedFile, {
        linkBase: 'root',
        repoRoot
      });
      expect(errors).toHaveLength(0);
    });

    test('still reports a genuinely missing target under linkBase "root"', () => {
      const markdown = '[missing](docs/design/missing.md)';
      const errors = runRuleWithContent(markdown, nestedFile, { linkBase: 'root' });
      expect(errors).toHaveLength(1);
      expect(errors[0].detail).toContain('Link target "docs/design/missing.md" does not exist');
    });

    test('leaves same-page anchors unaffected by linkBase', () => {
      const markdown = '# Source\n\n[self](#source)';
      const errors = runRuleWithContent(markdown, nestedFile, { linkBase: 'root' });
      expect(errors).toHaveLength(0);
    });

    test('config validation accepts linkBase and repoRoot keys', () => {
      const markdown = '[design](docs/design/x.md)';
      const errors = runRuleWithContent(markdown, nestedFile, {
        linkBase: 'root',
        repoRoot
      });
      const validationErrors = errors.filter(e =>
        /Configuration validation failed|Unknown configuration option/.test(e.detail || '')
      );
      expect(validationErrors).toHaveLength(0);
    });

    test('config validation rejects an invalid linkBase value', () => {
      const markdown = '[design](docs/design/x.md)';
      const errors = runRuleWithContent(markdown, nestedFile, { linkBase: 'nonsense' });
      const validationErrors = errors.filter(e =>
        /Configuration validation failed/.test(e.detail || '')
      );
      expect(validationErrors.length).toBeGreaterThan(0);
    });
  });
});

describe('caches that follow the disk between lints in one process', () => {
  let tmpDir;
  let sourcePath;
  let targetPath;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl001-fresh-'));
    sourcePath = path.join(tmpDir, 'source.md');
    targetPath = path.join(tmpDir, 'target.md');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  /**
   * Lint the source file through markdownlint, as an editor or watcher would.
   * @returns {Promise<string[]>} Error details for the source file
   */
  async function lintSource() {
    const results = await lint({
      files: [sourcePath],
      config: { default: false, 'no-dead-internal-links': true },
      customRules: [noDeadInternalLinksRule]
    });
    return results[sourcePath].map((e) => e.errorDetail);
  }

  test('test_should_stop_reporting_when_missing_target_is_created', async () => {
    fs.writeFileSync(sourcePath, '# Source\n\nSee [target](target.md).\n');
    expect(await lintSource()).toEqual(['Link target "target.md" does not exist']);

    fs.writeFileSync(targetPath, '# Target\n');

    expect(await lintSource()).toEqual([]);
  });

  test('test_should_report_when_linked_target_is_deleted', async () => {
    fs.writeFileSync(targetPath, '# Target\n');
    fs.writeFileSync(sourcePath, '# Source\n\nSee [target](target.md).\n');
    expect(await lintSource()).toEqual([]);

    fs.rmSync(targetPath);

    expect(await lintSource()).toEqual(['Link target "target.md" does not exist']);
  });

  test('test_should_report_when_heading_of_settled_target_is_renamed', async () => {
    fs.writeFileSync(targetPath, '# Target\n\n## Alpha\n');
    const settled = new Date(Date.now() - 60_000);
    fs.utimesSync(targetPath, settled, settled);
    fs.writeFileSync(sourcePath, '# Source\n\nSee [alpha](target.md#alpha).\n');
    expect(await lintSource()).toEqual([]);

    fs.writeFileSync(targetPath, '# Target\n\n## Bravo\n');

    expect(await lintSource()).toEqual(['Heading anchor "#alpha" not found in "target.md"']);
  });

  test('test_should_report_when_linked_heading_is_renamed_within_one_timestamp', async () => {
    // Both writes get the same whole-millisecond mtime, as a coarse
    // filesystem clock would record for two writes in one tick.
    const tick = new Date(Math.floor(Date.now()));
    fs.writeFileSync(targetPath, '# Target\n\n## Alpha\n');
    fs.utimesSync(targetPath, tick, tick);
    fs.writeFileSync(sourcePath, '# Source\n\nSee [alpha](target.md#alpha).\n');
    expect(await lintSource()).toEqual([]);

    fs.writeFileSync(targetPath, '# Target\n\n## Bravo\n');
    fs.utimesSync(targetPath, tick, tick);

    expect(await lintSource()).toEqual(['Heading anchor "#alpha" not found in "target.md"']);
  });

  test('test_should_read_unchanged_target_once_when_linked_repeatedly', () => {
    fs.writeFileSync(targetPath, '# Target\n\n## Alpha\n');
    const settled = new Date(Date.now() - 60_000);
    fs.utimesSync(targetPath, settled, settled);
    const readSpy = jest.spyOn(fs, 'readFileSync');
    const markdown = '[a](target.md#alpha)\n\n[b](target.md#alpha)\n\n[c](target.md#alpha)';

    expect(runRuleWithContent(markdown, sourcePath)).toEqual([]);
    expect(runRuleWithContent(markdown, sourcePath)).toEqual([]);

    expect(readSpy.mock.calls.filter(([file]) => file === targetPath)).toHaveLength(1);
  });
});

describe('watch-mode stale cache (NIL001 #204)', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nil001-watch-'));
    clearCaches();
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    clearCaches();
  });

  /**
   * Runs the rule directly against a file, simulating a watcher re-invoking lint()
   * on the same long-running Node.js process (watch mode).
   */
  function lintFile(filePath) {
    const content = fs.readFileSync(filePath, 'utf8');
    const errors = [];
    noDeadInternalLinksRule.function(
      {
        name: filePath,
        lines: content.split('\n'),
        config: { 'no-dead-internal-links': { checkAnchors: false } },
        parsers: { micromark: { tokens: micromarkTokens(content) } }
      },
      (e) => errors.push(e)
    );
    return errors;
  }

  test('detects broken link on second run after target file is deleted', () => {
    // Arrange: source file links to target.md which exists on first run
    const targetPath = path.join(tmpDir, 'target.md');
    const sourcePath = path.join(tmpDir, 'source.md');

    fs.writeFileSync(targetPath, '# Target\n\nContent.\n');
    fs.writeFileSync(sourcePath, '# Source\n\nSee [target](target.md) for details.\n');

    // First lint run — target exists, no errors expected
    const run1Errors = lintFile(sourcePath);
    expect(run1Errors).toHaveLength(0);

    // Watch mode: target.md is deleted between runs
    fs.rmSync(targetPath);

    // A caller may still clear caches between runs; the result must be the same.
    clearCaches();
    const run2Fixed = lintFile(sourcePath);

    // After cache clear, the rule correctly detects the broken link
    expect(run2Fixed).toHaveLength(1);
    expect(run2Fixed[0].detail).toContain('Link target "target.md" does not exist');
  });

  test('detects broken link after clearing caches between watch-mode runs', () => {
    // Arrange
    const targetPath = path.join(tmpDir, 'page.md');
    const sourcePath = path.join(tmpDir, 'index.md');

    fs.writeFileSync(targetPath, '# Page\n');
    fs.writeFileSync(sourcePath, '# Index\n\nSee [page](page.md).\n');

    // Populate cache via first run
    const run1 = lintFile(sourcePath);
    expect(run1).toHaveLength(0);

    // Delete the linked file
    fs.rmSync(targetPath);

    // Clear caches before the second run
    clearCaches();

    // Second run must detect the missing file
    const run2 = lintFile(sourcePath);
    expect(run2).toHaveLength(1);
    expect(run2[0].detail).toContain('Link target "page.md" does not exist');
  });
});
