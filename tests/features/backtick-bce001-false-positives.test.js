/**
 * @feature
 * Tests for BCE001 false positives covering:
 * - #192: scientific/measurement terms (pH, fMRI, mTOR)
 * - #194: bare URLs flagged as file/directory paths
 * - #196: ellipsis-joined prose words (only...but)
 * - #319: prose phrases misread as imports, paths, and flags
 */
import { describe, test, expect } from "@jest/globals";
import { lint } from "markdownlint/promise";
import { applyFixes } from "markdownlint";
import backtickRule from "../../src/rules/backtick-code-elements.js";

/**
 * @param {string} markdown
 * @returns {Promise<Array>}
 */
async function getBCE001Violations(markdown) {
  const options = {
    customRules: [backtickRule],
    strings: { "test.md": markdown },
    resultVersion: 3,
  };
  const results = await lint(options);
  const violations = results["test.md"] || [];
  return violations.filter(
    (v) =>
      v.ruleNames.includes("backtick-code-elements") ||
      v.ruleNames.includes("BCE001"),
  );
}

describe("BCE001 scientific and measurement terms (#192)", () => {
  test("does not flag pH in prose", async () => {
    const violations = await getBCE001Violations(
      "The solution has a pH of 7.4.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag fMRI in prose", async () => {
    const violations = await getBCE001Violations(
      "Participants underwent fMRI scanning during the task.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag mTOR in prose", async () => {
    const violations = await getBCE001Violations(
      "The mTOR pathway regulates cell growth.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag mTORC1 in prose", async () => {
    const violations = await getBCE001Violations(
      "Inhibition of mTORC1 suppresses protein synthesis.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag sgRNA in prose", async () => {
    const violations = await getBCE001Violations(
      "The sgRNA guides Cas9 to the target site.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag mL in prose", async () => {
    const violations = await getBCE001Violations(
      "Add 5 mL of buffer to the sample.",
    );
    expect(violations).toHaveLength(0);
  });

  test("still flags genuine camelCase code identifiers", async () => {
    const violations = await getBCE001Violations(
      "Call useEffect to register your side effects.",
    );
    expect(violations.length).toBeGreaterThan(0);
  });
});

describe("BCE001 URL path component not flagged (#194)", () => {
  // Bare URLs are not BCE001's concern (handled by the no-bare-url rule), so the
  // path component of a bare URL must never produce a path violation.
  test("bare https URL produces no violation", async () => {
    const violations = await getBCE001Violations(
      "See https://code.claude.com/docs/en/mcp.md for details.",
    );
    expect(violations).toHaveLength(0);
  });

  test("bare https URL with directory path produces no violation", async () => {
    const violations = await getBCE001Violations(
      "Docs: https://github.com/settings/tokens",
    );
    expect(violations).toHaveLength(0);
  });

  test("path component alone (without protocol) inside a URL is not separately flagged", async () => {
    // The sub-path "code.claude.com/docs/en/mcp.md" should not appear as an errorContext
    const violations = await getBCE001Violations(
      "See https://code.claude.com/docs/en/mcp.md for details.",
    );
    const pathOnlyViolations = violations.filter(
      (v) => v.errorContext === "code.claude.com/docs/en/mcp.md",
    );
    expect(pathOnlyViolations).toHaveLength(0);
  });

  test("still flags actual file paths", async () => {
    const violations = await getBCE001Violations(
      "Edit the file at src/rules/backtick-code-elements.js.",
    );
    expect(violations.length).toBeGreaterThan(0);
  });
});

describe("BCE001 bare URLs are never flagged as paths", () => {
  // BCE001 must not treat http(s):// URLs (or other URI schemes) as filesystem
  // paths. Bare URLs are the domain of the separate no-bare-url rule.
  test("does not flag a bare https URL in prose", async () => {
    const violations = await getBCE001Violations(
      "See https://example.com/docs for details.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag a bare https URL with a directory path", async () => {
    const violations = await getBCE001Violations(
      "Docs: https://github.com/settings/tokens",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag an http URL", async () => {
    const violations = await getBCE001Violations(
      "Visit http://example.org/path/to/page now.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag an ftp URL", async () => {
    const violations = await getBCE001Violations(
      "Mirror at ftp://ftp.example.com/pub/file.tar.gz here.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not report a path-only violation for the URL path component", async () => {
    const violations = await getBCE001Violations(
      "See https://code.claude.com/docs/en/mcp.md for details.",
    );
    expect(violations).toHaveLength(0);
  });

  test("still flags actual file paths", async () => {
    const violations = await getBCE001Violations(
      "Edit the file at src/rules/backtick-code-elements.js.",
    );
    expect(violations.length).toBeGreaterThan(0);
  });
});

describe("BCE001 slash-joined prose words with apostrophes", () => {
  // A slash-joined word list containing an apostrophe (e.g. an ordinary prose
  // token like "stop/don't/wait/wrong/undo/actually") must not be flagged, and
  // no autofix may ever insert a backtick inside a word.
  test("does not flag a slash list containing an apostrophe", async () => {
    const violations = await getBCE001Violations(
      "stop/don't/wait/wrong/undo/actually",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not split mid-token at the apostrophe", async () => {
    const violations = await getBCE001Violations(
      "Use stop/don't/wait/wrong/undo/actually as the prompts.",
    );
    // No violation should wrap a fragment that begins mid-word (e.g. "t/wait/...")
    const midToken = violations.filter((v) =>
      typeof v.errorContext === "string" && /^t\//.test(v.errorContext),
    );
    expect(midToken).toHaveLength(0);
    expect(violations).toHaveLength(0);
  });
});

describe("BCE001 ellipsis-joined prose words (#196)", () => {
  test("does not flag ellipsis between common words", async () => {
    const violations = await getBCE001Violations(
      "The idea is only...but not always applicable.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag ellipsis between longer prose words", async () => {
    const violations = await getBCE001Violations(
      "The system...was updated overnight.",
    );
    expect(violations).toHaveLength(0);
  });

  test("still flags actual code identifiers containing dots", async () => {
    const violations = await getBCE001Violations(
      "The file config.json stores settings.",
    );
    expect(violations.length).toBeGreaterThan(0);
  });
});

describe("BCE001 import-homograph prose (#236)", () => {
  test("does not flag 'import with' in ordinary prose", async () => {
    const violations = await getBCE001Violations(
      "Large-scale import with deduplication runs nightly.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag 'import images' in ordinary prose", async () => {
    const violations = await getBCE001Violations(
      "You can import images from the shared folder.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag 'import image' in ordinary prose", async () => {
    const violations = await getBCE001Violations(
      "Use the panel to import image assets quickly.",
    );
    expect(violations).toHaveLength(0);
  });

  test("still flags a real module import like 'import pdfplumber'", async () => {
    const violations = await getBCE001Violations(
      "Add import pdfplumber at the top of the script.",
    );
    expect(violations.length).toBeGreaterThan(0);
  });

  test("still flags a real filename like fill_form.py in prose", async () => {
    const violations = await getBCE001Violations(
      "Run fill_form.py to populate the document.",
    );
    expect(violations.length).toBeGreaterThan(0);
  });
});

describe("BCE001 noun-phrase 'import' in prose (#319)", () => {
  test("does not flag 'import polish' after a product name", async () => {
    const violations = await getBCE001Violations(
      "Instagram import polish lands in this release.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag 'import success' after a determiner", async () => {
    const violations = await getBCE001Violations(
      "Improved the import success screen.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag 'import safety' as a bare noun compound", async () => {
    const violations = await getBCE001Violations(
      "Shipped import safety fixes for large libraries.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag import preceded by a determiner regardless of the following word", async () => {
    const violations = await getBCE001Violations(
      "The import parser opens the picker.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag import preceded by a mid-sentence proper noun", async () => {
    const violations = await getBCE001Violations(
      "Rebuilt the Salesforce import connector this week.",
    );
    expect(violations).toHaveLength(0);
  });

  test("still flags a standalone import statement", async () => {
    const violations = await getBCE001Violations("import Foundation");
    const importErrors = violations.filter(
      (v) => v.errorContext === "import Foundation",
    );
    expect(importErrors.length).toBeGreaterThan(0);
  });

  test("still flags a mid-sentence module import", async () => {
    const violations = await getBCE001Violations(
      "Add import pdfplumber at the top of the script.",
    );
    const importErrors = violations.filter(
      (v) => v.errorContext === "import pdfplumber",
    );
    expect(importErrors.length).toBeGreaterThan(0);
  });

  test("still flags a bare stdlib import whose name is an English noun", async () => {
    const violations = await getBCE001Violations("import warnings");
    const importErrors = violations.filter(
      (v) => v.errorContext === "import warnings",
    );
    expect(importErrors.length).toBeGreaterThan(0);
  });

  test("still flags a from-clause import with an English object word", async () => {
    const violations = await getBCE001Violations(
      "Use from sklearn import pipeline in the notebook.",
    );
    const importErrors = violations.filter(
      (v) => v.errorContext === "import pipeline",
    );
    expect(importErrors.length).toBeGreaterThan(0);
  });

  test("still flags a sentence-initial imperative with an ordinal", async () => {
    const violations = await getBCE001Violations(
      "First import numpy into the notebook.",
    );
    const importErrors = violations.filter(
      (v) => v.errorContext === "import numpy",
    );
    expect(importErrors.length).toBeGreaterThan(0);
  });

  test("does not flag an ordinal-preceded noun import mid-sentence", async () => {
    const violations = await getBCE001Violations(
      "Retry when the first import attempt stalls.",
    );
    expect(violations).toHaveLength(0);
  });

  test("still flags an import preceded by a language name", async () => {
    const violations = await getBCE001Violations(
      "For Python import pdfplumber at the top.",
    );
    const importErrors = violations.filter(
      (v) => v.errorContext === "import pdfplumber",
    );
    expect(importErrors.length).toBeGreaterThan(0);
  });

  test("does not flag noun usage after an emphasized modifier", async () => {
    const violations = await getBCE001Violations(
      "**Bulk** import parser now streams rows.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag a clause-initial proper noun compound", async () => {
    const violations = await getBCE001Violations(
      "Once enabled, Shopify import mapping runs automatically.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag 'from <determiner> import' English phrases", async () => {
    const violations = await getBCE001Violations(
      "Recover photos from the import screen.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag 'from your import' possessive phrases", async () => {
    const violations = await getBCE001Violations(
      "Load defaults from your import profile.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag 'from each import' quantified phrases", async () => {
    const violations = await getBCE001Violations(
      "Data flows from each import batch into the warehouse.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag a language name used attributively after a verb", async () => {
    const violations = await getBCE001Violations(
      "Improved Python import resolution in the bundler.",
    );
    expect(violations).toHaveLength(0);
  });

  test("still flags a language-name import after a preposition", async () => {
    const violations = await getBCE001Violations(
      "In Swift import Foundation loads the framework.",
    );
    const importErrors = violations.filter(
      (v) => v.errorContext === "import Foundation",
    );
    expect(importErrors.length).toBeGreaterThan(0);
  });
});

describe("BCE001 'import' before a past participle", () => {
  test("should not flag import when an irregular participle follows", async () => {
    const violations = await getBCE001Violations(
      "The billing import shown above now runs nightly.",
    );
    expect(violations).toHaveLength(0);
  });

  test("should not flag import when a regular -ed participle follows", async () => {
    const violations = await getBCE001Violations(
      "The vendor import used by the parser is faster, and the ledger import created on Monday stalled.",
    );
    expect(violations).toHaveLength(0);
  });

  test("should leave the sentence unchanged when fixes are applied", async () => {
    const markdown = "The billing import shown above now runs nightly.\n";
    const violations = await getBCE001Violations(markdown);
    expect(applyFixes(markdown, violations)).toBe(markdown);
  });

  test("should flag a bare module import", async () => {
    const violations = await getBCE001Violations("Add import foo at the top.");
    expect(violations.map((v) => v.errorContext)).toEqual(["import foo"]);
  });

  test("should flag a default import from a quoted module", async () => {
    const violations = await getBCE001Violations(
      "Add import x from 'y' to the module.",
    );
    expect(violations.map((v) => v.errorContext)).toEqual(["import x"]);
  });

  test("should flag an -ed module name whose stem has no vowel", async () => {
    const violations = await getBCE001Violations(
      "Run import sched before the loop.",
    );
    expect(violations.map((v) => v.errorContext)).toEqual(["import sched"]);
  });

  test("should flag a default import whose binding looks like a participle", async () => {
    const violations = await getBCE001Violations(
      "Add import shared from './shared' to the module.",
    );
    expect(violations.map((v) => v.errorContext)).toEqual(["import shared"]);
  });

  test("should flag a default import whose binding is an English noun", async () => {
    const violations = await getBCE001Violations(
      "Add import config from './config' to the module.",
    );
    expect(violations.map((v) => v.errorContext)).toEqual(["import config"]);
  });
});

describe("BCE001 prose slash-lists are not paths (#319)", () => {
  test("does not flag a slash list of plural nouns", async () => {
    const violations = await getBCE001Violations(
      "display modes: grades/stars/half-stars",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag a slash list with a short segment", async () => {
    const violations = await getBCE001Violations(
      "Search by title/id/year in the library.",
    );
    expect(violations).toHaveLength(0);
  });

  test("does not flag a slash list of hyphenated compounds", async () => {
    const violations = await getBCE001Violations(
      "Handle auto-renewal/cancellation/refund flows.",
    );
    expect(violations).toHaveLength(0);
  });

  test("still flags a real path with a file extension", async () => {
    const violations = await getBCE001Violations(
      "See src/utils/foo.ts for details.",
    );
    expect(violations.length).toBeGreaterThan(0);
  });
});

describe("BCE001 hyphenated compound after a code span (#319; behavior from #301/#306)", () => {
  test("does not flag '-returning' after a backticked identifier", async () => {
    const violations = await getBCE001Violations(
      "`Binding`-returning methods are now documented.",
    );
    expect(violations).toHaveLength(0);
  });

  test("still flags a genuine CLI flag", async () => {
    const violations = await getBCE001Violations(
      "Pass the --verbose option to see details.",
    );
    const flagErrors = violations.filter(
      (v) => v.errorContext === "--verbose",
    );
    expect(flagErrors.length).toBeGreaterThan(0);
  });
});
