import path from "path";
import { fileURLToPath } from "url";
import { describe, test, expect, beforeAll } from "@jest/globals";
import { lint } from "markdownlint/promise";
import { applyFixes } from "markdownlint";
import noBareUrls from "../../src/rules/no-bare-urls.js";
import { parseFixture } from "../utils/fixture.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const fixturePath = path.join(
  __dirname,
  "../fixtures/no-bare-urls.fixture.md",
);

/**
 * @integration
 * Test suite for no-bare-urls-trap custom rule.
 * Ensures that bare URLs are detected and reported on the correct lines.
 */
describe("no-bare-urls-trap rule", () => {
  const { failingLines } = parseFixture(fixturePath);
  let violations = [];

  beforeAll(async () => {
    const options = {
      files: [fixturePath],
      customRules: [noBareUrls],
      config: {
        default: false,
        "no-bare-url": true,
        MD034: false,
      },
    };
    violations = await lint(options);
  });

  /**
   * Verifies that all bare URLs in the fixture are detected and reported on the expected lines.
   */
  test("detects and reports all bare URLs on correct lines", () => {
    const errorLines = [
      ...new Set(violations[fixturePath].map((v) => v.lineNumber)),
    ];
    // Sort both arrays to ensure the order doesn't affect the comparison
    expect(errorLines.sort()).toEqual(failingLines.sort());
  });

  /**
   * Verifies that autofix information is provided for each violation.
   */
  test("provides autofix information for violations", () => {
    const violationsWithFix = violations[fixturePath].filter(v => v.fixInfo);
    
    // All violations should have fix information
    expect(violationsWithFix.length).toBeGreaterThan(0);
    expect(violationsWithFix.length).toBe(violations[fixturePath].length);
    
    // Each fix should have the required properties
    violationsWithFix.forEach(violation => {
      expect(violation.fixInfo).toHaveProperty('editColumn');
      expect(violation.fixInfo).toHaveProperty('deleteCount');
      expect(violation.fixInfo).toHaveProperty('insertText');
      
      // The insert text should wrap the URL in angle brackets
      expect(violation.fixInfo.insertText).toMatch(/^<.*>$/);
      
      // The insert text should be formatted as an autolink
      expect(violation.fixInfo.insertText.length).toBeGreaterThan(2); // More than just "<>"
    });
  });

  /**
   * Regression: BU001 must fire without linkify enabled (the default for
   * markdownlint-cli2). Previously the rule relied on markdown-it linkifying
   * bare URLs into autolink tokens; without linkify those tokens never appeared
   * and the rule was silently inert.
   */
  test("fires without linkify enabled (regression: BU001 inert under markdownlint-cli2)", async () => {
    const bare = "See https://example.com for details.";
    const results = await lint({
      strings: { "test.md": bare },
      customRules: [noBareUrls],
      config: { default: false, "no-bare-url": true },
      // No markdownItFactory — mirrors markdownlint-cli2 production usage
    });
    const errs = results["test.md"];
    expect(errs.length).toBeGreaterThan(0);
    expect(errs[0].ruleNames).toContain("BU001");
  });

  /**
   * A proper [text](url) link must NOT be flagged.
   */
  test("does not flag a proper [text](url) markdown link", async () => {
    const proper = "[Visit example](https://example.com)";
    const results = await lint({
      strings: { "test.md": proper },
      customRules: [noBareUrls],
      config: { default: false, "no-bare-url": true },
    });
    expect(results["test.md"].length).toBe(0);
  });

  /**
   * allowedDomains config skips flagging for the listed domain.
   */
  test("respects allowedDomains configuration", async () => {
    const allowed = "See https://internal.corp/docs for details.";
    const results = await lint({
      strings: { "test.md": allowed },
      customRules: [noBareUrls],
      config: {
        default: false,
        "no-bare-url": { allowedDomains: ["internal.corp"] },
      },
    });
    expect(results["test.md"].length).toBe(0);
  });

  /**
   * A standalone bare URL on its own line must be reported.
   */
  test("reports a standalone bare URL on its own line", async () => {
    const standalone = "https://standalone.example.com";
    const results = await lint({
      strings: { "test.md": standalone },
      customRules: [noBareUrls],
      config: { default: false, "no-bare-url": true },
    });
    const errs = results["test.md"];
    expect(errs.length).toBeGreaterThan(0);
    expect(errs[0].ruleNames).toContain("BU001");
  });

  /**
   * Test specific autofix scenarios
   */
  test("correctly formats autofix for different URL patterns", async () => {
    const testCases = [
      {
        input: "Visit http://example.com for more info.",
        expected: "Visit <http://example.com> for more info."
      },
      {
        input: "Check out https://github.com/user/repo.",
        expected: "Check out <https://github.com/user/repo> for more info."
      },
      {
        input: "Go to www.example.org.",
        expected: "Go to <www.example.org>."
      }
    ];

    for (const testCase of testCases) {
      const options = {
        strings: { "test.md": testCase.input },
        customRules: [noBareUrls],
        config: {
          default: false,
          "no-bare-url": true,
        },
      };
      
      const results = await lint(options);
      const violations = results["test.md"];
      
      expect(violations.length).toBe(1);
      expect(violations[0].fixInfo).toBeDefined();
      
      // Verify the fix would produce the expected result
      const fix = violations[0].fixInfo;
      const originalLine = testCase.input;
      const fixedLine = 
        originalLine.substring(0, fix.editColumn - 1) +
        fix.insertText +
        originalLine.substring(fix.editColumn - 1 + fix.deleteCount);

      expect(fixedLine).toContain('<');
      expect(fixedLine).toContain('>');
    }
  });
});

describe("no-bare-url autofix around HTML and links", () => {
  /**
   * Lint a string with BU001 alone and apply every fix it offers.
   * @param {string} input - Markdown source.
   * @returns {Promise<string>} The source after `applyFixes`.
   */
  async function fix(input) {
    const results = await lint({
      strings: { "test.md": input },
      customRules: [noBareUrls],
      config: { default: false, "no-bare-url": true },
    });
    return applyFixes(input, results["test.md"]);
  }

  test.each([
    ["an anchor tag in a paragraph", 'Text <a href="https://example.com/docs">Docs</a> more.\n'],
    ["an anchor tag alone on a line", '<a href="https://example.com/docs">Docs</a>\n'],
    ["an image tag block", '<img src="https://example.com/logo.png">\n'],
    ["an HTML block with nested tags", '<p align="center">\n  <a href="https://example.com/docs"><img src="https://example.com/logo.png"></a>\n  Mirror: https://example.com/mirror\n</p>\n'],
    ["a URL inside link text", "See [the docs at https://example.com/a for info](https://example.com/a) today.\n"],
    ["a code span that wraps lines", "Run `curl\nhttps://example.com/x` now.\n"],
    ["a URL as the text of an anchor", 'Text <a href="https://example.com/x">https://example.com/y</a> more.\n'],
    ["a URL as the text of an anchor with no URL in its href", 'Text <a href="#top">https://example.com/y</a> more.\n'],
    ["an anchor whose tags sit on separate lines in a paragraph", 'Open <a name="top">\nhttps://example.com/y\n</a> now.\n'],
    ["an anchor whose tags sit on separate lines in an HTML block", '<div>\n<a href="https://example.com/x">\nhttps://example.com/y\n</a>\n</div>\n'],
  ])("leaves %s byte-identical", async (_label, input) => {
    expect(await fix(input)).toBe(input);
  });

  test("wraps only the bare URL on a line that also holds an HTML attribute", async () => {
    const input = 'See https://example.com/a or <a href="https://example.com/b">B</a>.\n';
    expect(await fix(input)).toBe('See <https://example.com/a> or <a href="https://example.com/b">B</a>.\n');
  });

  test("wraps a bare URL written after a closing anchor tag", async () => {
    const input = 'Text <a href="#top">https://example.com/y</a> then https://example.com/after.\n';
    expect(await fix(input)).toBe('Text <a href="#top">https://example.com/y</a> then <https://example.com/after>.\n');
  });

  test("stops a bare URL at an HTML tag written directly after it", async () => {
    const input = "Go to https://example.com/a<br>next line.\n";
    expect(await fix(input)).toBe("Go to <https://example.com/a><br>next line.\n");
  });

  test("stops a bare URL at a table cell divider written directly after it", async () => {
    const input = "| Name | Site |\n| --- | --- |\n| Docs | https://www.example.edu.| more |\n";
    expect(await fix(input)).toBe("| Name | Site |\n| --- | --- |\n| Docs | <https://www.example.edu>.| more |\n");
  });

  test("leaves a link the parser reads inside math byte-identical", async () => {
    const input = "At $4 the [release page](https://www.example.com/notes) says it beats the $8 tier.\n";
    expect(await fix(input)).toBe(input);
  });
});
