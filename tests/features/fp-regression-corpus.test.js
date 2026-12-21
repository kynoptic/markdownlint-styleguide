/**
 * @feature False Positive Regression Corpus
 *
 * Permanent regression fixtures derived from the external false-positive audit.
 * The audit surfaced ~95 FP instances across the custom rules. Each FP class is
 * captured here so future rule changes cannot silently reintroduce it.
 *
 * Every class has two assertions:
 *   - the false-positive fixture must report zero errors
 *   - a true-positive counterpart must still fire, proving the rule is not muted
 *
 * FP classes (from the audit, see #238 and #235/#232/#233/#234/#236/#237):
 *   slug, code-context, hyphenated headings, all-caps alphanumerics,
 *   dotted tokens, URL-as-path, prose homographs.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { lint } from 'markdownlint/promise';
import sentenceCaseHeading from '../../src/rules/sentence-case-heading.js';
import backtickCodeElements from '../../src/rules/backtick-code-elements.js';
import noDeadInternalLinks from '../../src/rules/no-dead-internal-links.js';
import noBareUrls from '../../src/rules/no-bare-urls.js';
import dateTimeConsistency from '../../src/rules/date-time-consistency.js';

/**
 * Lint a Markdown string with a single custom rule.
 * @param {string} content - Markdown content to lint.
 * @param {object} rule - The custom rule to apply.
 * @param {object} [config] - Optional rule configuration.
 * @returns {Promise<object[]>} Array of lint errors for the content.
 */
async function lintWithRule(content, rule, config = {}) {
  const result = await lint({
    strings: { test: content },
    config: {
      default: false,
      [rule.names[0]]: config
    },
    customRules: [rule]
  });
  return result.test || [];
}

describe('FP regression corpus - sentence-case-heading (SC001)', () => {
  describe('hyphenated headings', () => {
    test('should not flag a hyphenated compound in a sentence-case heading', async () => {
      const content = '## Built-in helpers';
      const errors = await lintWithRule(content, sentenceCaseHeading);
      expect(errors).toHaveLength(0);
    });

    test('should still flag a title-case hyphenated heading', async () => {
      const content = '## Built-In Helpers And Tools';
      const errors = await lintWithRule(content, sentenceCaseHeading);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('all-caps alphanumerics', () => {
    test('should not flag alphanumeric acronyms like HTTP2 and OAuth2', async () => {
      const content = '## Using HTTP2 and OAuth2';
      const errors = await lintWithRule(content, sentenceCaseHeading);
      expect(errors).toHaveLength(0);
    });

    test('should still flag a genuine title-case heading containing an acronym', async () => {
      const content = '## Using The HTTP Protocol Today';
      const errors = await lintWithRule(content, sentenceCaseHeading);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('dotted tokens', () => {
    test('should not flag dotted identifiers like Node.js and package.json', async () => {
      const content = '## Using Node.js and package.json';
      const errors = await lintWithRule(content, sentenceCaseHeading);
      expect(errors).toHaveLength(0);
    });

    test('should still flag a title-case heading without dotted tokens', async () => {
      const content = '## Configuring The Build System Settings';
      const errors = await lintWithRule(content, sentenceCaseHeading);
      expect(errors.length).toBeGreaterThan(0);
    });
  });
});

describe('FP regression corpus - backtick-code-elements (BCE001)', () => {
  describe('URL-as-path', () => {
    test('should not backtick a bare URL that resembles a file path', async () => {
      const content = 'Visit https://example.com/path/to/page for info.';
      const errors = await lintWithRule(content, backtickCodeElements);
      expect(errors).toHaveLength(0);
    });

    test('should still backtick a genuine file path in prose', async () => {
      const content = 'Edit the src/index.js file here.';
      const errors = await lintWithRule(content, backtickCodeElements);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('prose homographs', () => {
    test('should not backtick a code-keyword used as an ordinary verb', async () => {
      const content = 'You can import data from the file.';
      const errors = await lintWithRule(content, backtickCodeElements);
      expect(errors).toHaveLength(0);
    });

    test('should still backtick a genuine function-call token', async () => {
      const content = 'Call the getUserData() function now.';
      const errors = await lintWithRule(content, backtickCodeElements);
      expect(errors.length).toBeGreaterThan(0);
    });
  });
});

describe('FP regression corpus - no-dead-internal-links (DL001)', () => {
  describe('GitHub-style slug anchors', () => {
    test('should not flag a slug anchor that matches a heading', async () => {
      const content = '[link](#my-section-heading)\n\n## My section heading';
      const errors = await lintWithRule(content, noDeadInternalLinks);
      expect(errors).toHaveLength(0);
    });

    test('should still flag a slug anchor with no matching heading', async () => {
      const content = '[link](#nonexistent-anchor)\n\n## My section heading';
      const errors = await lintWithRule(content, noDeadInternalLinks);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('code-context links', () => {
    test('should not flag a broken link inside a fenced code block', async () => {
      const content = '```\n[x](./missing.md)\n```';
      const errors = await lintWithRule(content, noDeadInternalLinks);
      expect(errors).toHaveLength(0);
    });

    test('should still flag a broken link in ordinary prose', async () => {
      const content = '[x](./definitely-missing-file.md)';
      const errors = await lintWithRule(content, noDeadInternalLinks);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('link destinations beyond a bare path', () => {
    let dir;
    let source;

    beforeAll(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl001-destinations-'));
      fs.mkdirSync(path.join(dir, '.git'));
      fs.mkdirSync(path.join(dir, 'docs'));
      fs.writeFileSync(path.join(dir, 'docs', 'guide.md'), '# Guide\n\n## Setup\n');
      fs.writeFileSync(path.join(dir, 'docs', 'a(1).md'), '# Copy\n');
      source = path.join(dir, 'page.md');
    });

    afterAll(() => {
      fs.rmSync(dir, { recursive: true, force: true });
    });

    /**
     * Lint content as if it lived in the temporary folder, so relative
     * destinations resolve against the files created above.
     * @param {string} content - Markdown content to lint.
     * @param {object|boolean} [config] - Rule configuration.
     * @returns {Promise<string[]>} Error details for the content.
     */
    async function lintInDir(content, config = true) {
      const result = await lint({
        strings: { [source]: content },
        config: { default: false, 'no-dead-internal-links': config },
        customRules: [noDeadInternalLinks]
      });
      return (result[source] || []).map((e) => e.errorDetail);
    }

    const destinationCases = [
      ['a link title', '[x](docs/guide.md "Guide title")', '[x](docs/missing.md "Guide title")', 'Link target "docs/missing.md" does not exist'],
      ['a query string', '[x](docs/guide.md?plain=1)', '[x](docs/missing.md?plain=1)', 'Link target "docs/missing.md" does not exist'],
      ['parentheses in the path', '[x](docs/a(1).md)', '[x](docs/a(2).md)', 'Link target "docs/a(2).md" does not exist'],
      ['escaped parentheses in the path', '[x](docs/a\\(1\\).md)', '[x](docs/a\\(2\\).md)', 'Link target "docs/a(2).md" does not exist'],
      ['a title after an anchor', '[x](docs/guide.md#setup "Guide")', '[x](docs/guide.md#teardown "Guide")', 'Heading anchor "#teardown" not found in "docs/guide.md"']
    ];

    describe.each(destinationCases)('%s', (_label, falsePositive, truePositive, detail) => {
      test('should not report the false-positive fixture', async () => {
        expect(await lintInDir(falsePositive)).toEqual([]);
      });

      test('should still report the same-class true positive', async () => {
        expect(await lintInDir(truePositive)).toEqual([detail]);
      });
    });

    describe('a path starting with / under linkBase root', () => {
      test('should not report the false-positive fixture', async () => {
        expect(await lintInDir('[x](/docs/guide.md)', { linkBase: 'root' })).toEqual([]);
      });

      test('should still report the same-class true positive', async () => {
        expect(await lintInDir('[x](/docs/missing.md)', { linkBase: 'root' }))
          .toEqual(['Link target "/docs/missing.md" does not exist']);
      });
    });
  });
});

/**
 * Classes from a consumer survey: each pair is a false-positive fixture that
 * must stay clean and a same-class true positive that must still be reported.
 */
const cases = [
  ['SC001 ordinary word matching a casing term', sentenceCaseHeading, '# Notes\n\n- **Tables now render as plain text and the rest may wait.**', '# Notes\n\n- **Call the Rest API From Here**'],
  ['SC001 placeholder ID as first word', sentenceCaseHeading, '## TICKET-XXX: summary line', '## TICKET-XXX: Summary Line Here'],
  ['SC001 lettered outline label', sentenceCaseHeading, '### B. The role of the cache', '### B. The Role Of The Cache'],
  ['BCE001 model name with a version', backtickCodeElements, 'The reviewer runs on Model-7.2 at high effort.', 'Edit config-7.2.json before the run.'],
  ['BCE001 version number', backtickCodeElements, 'The index was read at release v3.4 last week.', 'Open release-notes.md before the run.'],
  ['BCE001 brand names in mixed case', backtickCodeElements, 'Models from xAI and pages using reCAPTCHA load slowly on iPhones and iPads.', 'Set the userName variable in getUserData() first.'],
  ['BCE001 product name with an e- or i- prefix', backtickCodeElements, 'Staff sign in through the eLedger portal or the iTicket kiosk.', 'Call useState before the first render.'],
  ['BCE001 product name joined to a version', backtickCodeElements, '| Client | Mode |\n| --- | --- |\n| Mail app iOS13 | dark |', '| Client | Mode |\n| --- | --- |\n| Run npm install | dark |'],
  ['BCE001 import followed by an English word', backtickCodeElements, 'An inline import would load the whole file, and the import does nothing else.', 'Add import os at the top of the script.'],
  ['BCE001 import followed by a past participle', backtickCodeElements, 'The billing import shown above and the vendor import used by the parser both run nightly.', 'Run import sched before the loop.'],
  ['BCE001 footnote number after a period', backtickCodeElements, 'It fails in older desktop clients.4 Most teams test early.', 'It fails when clients.json is missing.'],
  ['BCE001 slash list of IDs or versions', backtickCodeElements, 'See ADR-021/022/024 and the 5.5/5.4-mini pair for the history.', 'See src/rules/index.js for the history.'],
  ['BU001 URL used as its own link text', noBareUrls, 'Docs. Accessed May 2, 2026. [https://example.com/docs/guide](https://example.com/docs/guide).', 'Docs. Accessed May 2, 2026. https://example.com/docs/guide'],
  ['BU001 URL in an inline HTML attribute', noBareUrls, 'Text <a href="https://example.com/docs">Docs</a> and <img src="https://example.com/logo.png"> here.', 'Text https://example.com/docs and <img src="https://example.com/logo.png"> here.'],
  ['BU001 URL in an HTML block', noBareUrls, '<img src="https://example.com/logo.png">\n\n<p align="center">\n  <a href="https://example.com/docs">Docs</a>\n  Mirror: https://example.com/mirror\n</p>', '- Logo at https://example.com/logo.png\n\n<img src="https://example.com/logo.png">'],
  ['BU001 URL as the text of an HTML anchor', noBareUrls, 'Text <a href="https://example.com/x">https://example.com/y</a> and <a href="#top">https://example.com/z</a>.\n\nOpen <a name="top">\nhttps://example.com/w\n</a> now.\n\n<div>\n<a href="https://example.com/x">\nhttps://example.com/v\n</a>\n</div>', 'Text <a href="#top">https://example.com/y</a> then https://example.com/after.'],
  ['BU001 URL inside link text', noBareUrls, 'See [the docs at https://example.com/a for info](https://example.com/a) today.', '| Link | Mirror |\n| --- | --- |\n| [the docs](https://example.com/a) | https://example.com/b |'],
  ['BU001 URL in a code span that wraps lines', noBareUrls, 'Run `curl\nhttps://example.com/x` now.', 'Run `curl` against\nhttps://example.com/x now.'],
  ['BU001 address tail after a scheme inside math', noBareUrls, 'At $4 the [release page](https://www.example.com/notes) says it beats the $8 tier.', 'Prices rose to 4 dollars, so see www.example.com/notes for the old tier.'],
  ['DL001 all-caps template token naming a placeholder', noDeadInternalLinks, '**[Take the survey](SURVEY_LINK)**\n\nYou can [opt out](OPT_OUT_URL) at any time.', 'Read the [release notes](RELEASE_NOTES) first.'],
  ['DL001 heading anchor with underscores and a dot', noDeadInternalLinks, '- [sample_run_data.json](#sample_run_datajson)\n\n## sample_run_data.json\n\nText.', '- [sample](#sample_run_data_missing)\n\n## sample_run_data.json\n\nText.'],
  ['DTC001 date range inheriting the first date\'s year', dateTimeConsistency, 'The window ran from Wednesday, January 1, 2020, to Friday, January 3.', 'The window ran from Wednesday, January 1, 2020, to Thursday, January 3.']
];

describe('FP regression corpus - consumer survey classes', () => {
  describe.each(cases)('%s', (_label, rule, falsePositive, truePositive) => {
    test('should not report the false-positive fixture', async () => {
      const errors = await lintWithRule(falsePositive, rule);
      expect(errors.map((e) => e.errorDetail || e.ruleDescription)).toEqual([]);
    });

    test('should still report the same-class true positive', async () => {
      const errors = await lintWithRule(truePositive, rule);
      expect(errors.length).toBeGreaterThan(0);
    });
  });
});
