import path from "path";
import { fileURLToPath } from "url";
import { describe, test, expect, beforeAll } from "@jest/globals";
import { applyFixes } from "markdownlint";
import { lint } from "markdownlint/promise";
import noEmptyListItems from "../../src/rules/no-empty-list-items.js";
import { parseFixture } from "../utils/fixture.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const fixturePath = path.join(
  __dirname,
  "../fixtures/no-empty-list-items.fixture.md",
);

/**
 * @integration
 * Test suite for no-empty-list-items custom rule.
 * Ensures that empty list items are detected and reported on the correct lines.
 */
describe("no-empty-list-items rule", () => {
  const { failingLines } = parseFixture(fixturePath);
  let violations = [];

  beforeAll(async () => {
    const options = {
      files: [fixturePath],
      customRules: [noEmptyListItems],
      config: {
        default: false,
        "no-empty-list-items": true,
      },
    };
    violations = await lint(options);
  });

  test("detects and reports all empty list items on correct lines", () => {
    const errorLines = [
      ...new Set(violations[fixturePath].map((v) => v.lineNumber)),
    ];
    expect(errorLines.sort((a, b) => a - b)).toEqual(failingLines.sort((a, b) => a - b));
  });

  test("does not flag non-empty list items", () => {
    const { passingLines } = parseFixture(fixturePath);
    expect(passingLines).toHaveLength(16);
    const errorLines = violations[fixturePath].map((v) => v.lineNumber);
    for (const line of passingLines) {
      expect(errorLines).not.toContain(line);
    }
  });

  test("should omit fixInfo when the empty item's line also holds a comment", () => {
    // Every fixture violation line carries a "<!-- ❌ -->" marker, so deleting
    // the line would delete more than the item's own marker.
    expect(violations[fixturePath].length).toBeGreaterThan(0);
    for (const violation of violations[fixturePath]) {
      expect(violation.fixInfo).toBeNull();
    }
  });
});

describe("no-empty-list-items rule with inline content", () => {
  test("flags empty unordered items in string input", async () => {
    const results = await lint({
      strings: { test: "- First\n- \n- Third\n" },
      customRules: [noEmptyListItems],
      config: { default: false, "no-empty-list-items": true },
    });
    expect(results.test.length).toBe(1);
    expect(results.test[0].lineNumber).toBe(2);
  });

  test("flags empty ordered items in string input", async () => {
    const results = await lint({
      strings: { test: "1. First\n2. \n3. Third\n" },
      customRules: [noEmptyListItems],
      config: { default: false, "no-empty-list-items": true },
    });
    expect(results.test.length).toBe(1);
    expect(results.test[0].lineNumber).toBe(2);
  });

  test("does not flag items with content", async () => {
    const results = await lint({
      strings: { test: "- Has content\n- Also content\n" },
      customRules: [noEmptyListItems],
      config: { default: false, "no-empty-list-items": true },
    });
    expect(results.test.length).toBe(0);
  });
});

describe("no-empty-list-items rule with digit-period leading tokens", () => {
  test("does not flag ordered items whose text starts with a digit and period", async () => {
    const results = await lint({
      strings: {
        test:
          "1. 1. Some text starting with a digit\n" +
          "2. 2. More text\n" +
          "3. Normal item with no leading digit\n",
      },
      customRules: [noEmptyListItems],
      config: { default: false, "no-empty-list-items": true },
    });
    expect(results.test).toEqual([]);
  });

  test("does not flag unordered items whose text starts with a dash", async () => {
    const results = await lint({
      strings: { test: "- - dash prefixed text\n- plain text\n" },
      customRules: [noEmptyListItems],
      config: { default: false, "no-empty-list-items": true },
    });
    expect(results.test).toEqual([]);
  });

  test("still flags a genuinely empty item beside a digit-period item", async () => {
    const results = await lint({
      strings: { test: "1. 1. Real content\n2. \n3. Third\n" },
      customRules: [noEmptyListItems],
      config: { default: false, "no-empty-list-items": true },
    });
    expect(results.test.length).toBe(1);
    expect(results.test[0].lineNumber).toBe(2);
  });
});

describe("no-empty-list-items rule with empty nested lists", () => {
  test("flags an ordered item whose only content is an empty nested marker", async () => {
    const results = await lint({
      strings: { test: "1. 1.\n" },
      customRules: [noEmptyListItems],
      config: { default: false, "no-empty-list-items": true },
    });
    expect(results.test.map((v) => v.lineNumber)).toEqual([1]);
  });

  test("flags an unordered item whose only content is an empty nested marker", async () => {
    const results = await lint({
      strings: { test: "- -\n" },
      customRules: [noEmptyListItems],
      config: { default: false, "no-empty-list-items": true },
    });
    expect(results.test.map((v) => v.lineNumber)).toEqual([1]);
  });

  test("flags an item empty through two levels of nested markers", async () => {
    const results = await lint({
      strings: { test: "1. 1. 1.\n" },
      customRules: [noEmptyListItems],
      config: { default: false, "no-empty-list-items": true },
    });
    expect(results.test.map((v) => v.lineNumber)).toEqual([1]);
  });

  test("does not flag an item with text below two levels of nested markers", async () => {
    const results = await lint({
      strings: { test: "1. 1. 1. deep text\n" },
      customRules: [noEmptyListItems],
      config: { default: false, "no-empty-list-items": true },
    });
    expect(results.test).toEqual([]);
  });
});

/**
 * Lint a string with only this rule enabled and return its violations.
 * @param {string} text - Markdown to lint
 * @returns {Promise<object[]>} Violations for the string
 */
async function lintString(text) {
  const results = await lint({
    strings: { test: text },
    customRules: [noEmptyListItems],
    config: { default: false, "no-empty-list-items": true },
  });
  return results.test;
}

describe("no-empty-list-items rule with block content", () => {
  test.each([
    ["a blockquote", "- > a quoted line\n"],
    ["an indented code block", "-     an indented code block\n"],
    ["a fenced code block", "- ```\n  code\n  ```\n"],
    ["an HTML block", "- <div>html block</div>\n"],
    ["a thematic break", "1. ---\n"],
    ["an ATX heading", "- # a heading\n"],
    ["a setext heading", "- a heading\n  ---\n"],
    ["a table", "- | a | b |\n  | - | - |\n  | 1 | 2 |\n"],
    ["an HTML block with text after a comment", "- <!-- note --> visible text\n"],
  ])("should not flag an item when its content is %s", async (_name, text) => {
    expect(await lintString(text)).toEqual([]);
  });

  test.each([
    ["an empty blockquote", "- >\n"],
    ["an empty ATX heading", "- #\n"],
    ["an empty fenced code block", "- ```\n  ```\n"],
  ])("should flag an item when its content is %s", async (_name, text) => {
    const violations = await lintString(text);
    expect(violations.map((v) => v.lineNumber)).toEqual([1]);
  });

  test("should not flag an item when a blockquote follows a blank first line", async () => {
    expect(await lintString("-\n  > a quoted line\n")).toEqual([]);
  });

  test("should flag an item when its only content is an HTML comment", async () => {
    const violations = await lintString("- <!-- note -->\n");
    expect(violations.map((v) => v.lineNumber)).toEqual([1]);
  });

  test("should flag an item when its only content is several HTML comments", async () => {
    const violations = await lintString("- <!-- a -->\n  <!-- b -->\n- text\n");
    expect(violations.map((v) => v.lineNumber)).toEqual([1]);
  });
});

describe("no-empty-list-items rule with nested lists", () => {
  test("should flag an empty item when it sits in an indented sublist", async () => {
    const violations = await lintString("- outer\n  - inner one\n  -\n");
    expect(violations.map((v) => v.lineNumber)).toEqual([3]);
  });

  test("should flag an empty item when it sits in a list inside a blockquote", async () => {
    const violations = await lintString("> - \n> - x\n");
    expect(violations.map((v) => v.lineNumber)).toEqual([1]);
  });
});

/**
 * Lint a string with only this rule enabled and apply the rule's fixes.
 * @param {string} text - Markdown to lint
 * @returns {Promise<string>} The document after applyFixes
 */
async function fixString(text) {
  return applyFixes(text, await lintString(text));
}

describe("no-empty-list-items rule autofix", () => {
  test("should delete the line when it holds only the empty item's marker", async () => {
    expect(await fixString("- a\n-\n- b\n")).toBe("- a\n- b\n");
  });

  test("should delete the line when an empty marker-only item sits in a sublist", async () => {
    expect(await fixString("- outer\n  - inner\n  -\n")).toBe("- outer\n  - inner\n");
  });

  test("should keep the parent marker when an empty nested item shares its line", async () => {
    const text = "- -\n  - keep\n";
    const violations = await lintString(text);
    expect(violations.map((v) => v.lineNumber)).toEqual([1]);
    expect(violations[0].fixInfo).toBeNull();
    expect(applyFixes(text, violations)).toBe(text);
  });

  test("should keep a multiline comment when its nested item is reported", async () => {
    const text = "- outer\n  - <!--\n    hidden text\n    -->\n";
    const violations = await lintString(text);
    expect(violations.map((v) => v.lineNumber)).toEqual([2]);
    expect(applyFixes(text, violations)).toBe(text);
  });

  test("should keep a comment when it follows a bare marker on later lines", async () => {
    const text = "-\n  <!--\n  hidden text\n  -->\n- x\n";
    const violations = await lintString(text);
    expect(violations.map((v) => v.lineNumber)).toEqual([1]);
    expect(applyFixes(text, violations)).toBe(text);
  });

  test("should keep a multiline comment when its top-level item is reported", async () => {
    const text = "- <!-- a\n  b -->\n- x\n";
    const violations = await lintString(text);
    expect(violations.map((v) => v.lineNumber)).toEqual([1]);
    expect(applyFixes(text, violations)).toBe(text);
  });
});
