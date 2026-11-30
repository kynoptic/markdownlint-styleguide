/**
 * @fileoverview Regression tests for issues #342 and #343 — destructive SC001 autofix.
 *
 * #342: the casing exemption for code identifiers (camelCase, PascalCase,
 * snake_case) was consulted by the heading subsequent-word validator but not by
 * the leading-emoji first-word path or the bold-text subsequent-word path, so
 * those two reported an identifier, and `--fix` lowercased `useEffect` into
 * `useeffect`.
 *
 * #343: the fix builder's own placeholder mechanism (`__P_<n>__`) is mangled by
 * the sentence-case transform, so the case-sensitive restore step misses it and
 * the placeholder reaches the document.
 *
 * The fix builder keeps every protected token (an exempt identifier, an
 * underscore constant, a path or filename, an acronym-shaped word) as written
 * and sentence-cases the rest of the line, reading the same predicate as the
 * guard. The guard still discards any candidate that would alter a protected
 * token or carry an internal placeholder, so a falsy `fixInfo` remains the
 * expected result wherever no safe fix exists.
 *
 * #343 is also repaired: an intraword underscore is no longer treated as
 * emphasis, placeholders are restored in any casing, and the fixer offers a fix
 * only after confirming each placeholder it issued was restored exactly once.
 */

import { describe, test, expect } from '@jest/globals';
import { lint } from 'markdownlint/promise';
import { applyFixes } from 'markdownlint';
import sentenceRule from '../../src/rules/sentence-case-heading.js';
import { buildBoldTextFix, toSentenceCase } from '../../src/rules/sentence-case/fix-builder.js';

/** Pattern matching the fix builder's internal placeholder in any casing. */
const PLACEHOLDER_PATTERN = /__p_\d+__/i;

/**
 * Lint one line with SC001 and return its violations.
 * @param {string} content - Markdown line to lint.
 * @param {object|boolean} [ruleConfig=true] - SC001 configuration.
 * @returns {Promise<Array<object>>} Violations reported for the line.
 */
async function violations(content, ruleConfig = true) {
  const result = await lint({
    strings: { t: `${content}\n` },
    customRules: [sentenceRule],
    config: { default: false, 'sentence-case-heading': ruleConfig },
    resultVersion: 3
  });
  return result.t || [];
}

/**
 * Lint one line with SC001 in fix mode and return the autofixed text.
 * @param {string} content - Markdown line to lint and fix.
 * @param {object|boolean} [ruleConfig=true] - SC001 configuration.
 * @returns {Promise<string>} The line after applying SC001 fixes.
 */
async function autofix(content, ruleConfig = true) {
  const source = `${content}\n`;
  const result = await lint({
    strings: { t: source },
    customRules: [sentenceRule],
    config: { default: false, 'sentence-case-heading': ruleConfig },
    resultVersion: 3,
    fix: true
  });
  return applyFixes(source, result.t || []).trimEnd();
}

describe('issue #342 — SC001 must not report or rewrite a code identifier', () => {
  test('GIVEN a heading whose first word after a leading emoji is camelCase WHEN linted THEN the identifier is neither reported nor rewritten', async () => {
    const input = '## 🚀 useEffect setup';
    const found = await violations(input);
    expect(found).toEqual([]);
    expect(await autofix(input)).toBe(input);
  });

  test('GIVEN bold text with a camelCase word after the first WHEN linted THEN the identifier is neither reported nor rewritten', async () => {
    const input = '- **Configure useEffect**';
    const found = await violations(input);
    expect(found).toEqual([]);
    expect(await autofix(input)).toBe(input);
  });

  test('GIVEN a bold camelCase identifier alone WHEN linted THEN no violation is reported', async () => {
    const input = '- **useEffect**';
    expect(await violations(input)).toEqual([]);
    expect(await autofix(input)).toBe(input);
  });

  test('GIVEN a genuine casing violation beside a camelCase word WHEN linted THEN it is fixed around the identifier', async () => {
    const input = '## Configure useEffect Support';
    const found = await violations(input);
    expect(found).toHaveLength(1);
    expect(found[0].errorDetail).toBe('Word "Support" in heading should be lowercase.');
    expect(found[0].fixInfo.insertText).toBe('Configure useEffect support');
    expect(await autofix(input)).toBe('## Configure useEffect support');
  });

  // The casing pass keeps the identifier verbatim and fixes the words around
  // it, whether the identifier is camelCase, PascalCase, or snake_case (whose
  // intraword underscores are no longer split as emphasis, #343).
  test.each([
    ['## Configure HttpClient Support', '## Configure HttpClient support'],
    ['## Configure max_retries Support', '## Configure max_retries support'],
    ['## Configure user_name_id Support', '## Configure user_name_id support'],
    ['## useEffect Setup', '## useEffect setup'],
    ['- **useEffect Setup**', '- **useEffect setup**'],
    ['## Set user_name_id Value', '## Set user_name_id value']
  ])('GIVEN %s WHEN autofixed THEN the identifier survives verbatim', async (input, expected) => {
    expect(await autofix(input)).toBe(expected);
  });

  test('GIVEN every SC001 fix builder entry point WHEN a fix is produced THEN it never alters an exempt identifier', async () => {
    const inputs = [
      '## 🚀 useEffect setup',
      '## Configure useEffect Support',
      '## useEffect Setup',
      '- **Configure useEffect**',
      '- **useEffect Setup**',
      '## Configure HttpClient Support',
      '## Set user_name_id Value'
    ];
    for (const input of inputs) {
      const output = await autofix(input);
      for (const identifier of ['useEffect', 'HttpClient', 'user_name_id']) {
        if (input.includes(identifier)) {
          expect(output).toContain(identifier);
        }
      }
    }
  });
});

describe('issue #343 — SC001 must not offer a fix carrying its own placeholder', () => {
  const placeholderInputs = [
    '## This_sentence Thing',
    '## This_is_sentence Thing',
    '## This_is_a_sentence Thing',
    '## A_b_c_d_e Thing',
    '## (**Bold**) Thing',
    '## (*em*) Thing',
    '## (_em_) Thing',
    '- **This_is_a_sentence Thing**'
  ];

  test('GIVEN the placeholder corpus WHEN linted THEN every line reports a violation, so the assertions below have inputs', async () => {
    const counts = [];
    for (const input of placeholderInputs) {
      counts.push((await violations(input)).length);
    }
    expect(counts.filter((count) => count > 0)).toHaveLength(placeholderInputs.length);
  });

  test.each(placeholderInputs)('GIVEN %s WHEN linted THEN no reported fixInfo carries a placeholder', async (input) => {
    for (const violation of await violations(input)) {
      if (violation.fixInfo?.insertText) {
        expect(violation.fixInfo.insertText).not.toMatch(PLACEHOLDER_PATTERN);
      }
    }
    expect(await autofix(input)).not.toMatch(PLACEHOLDER_PATTERN);
  });
});

describe('issue #343 — placeholders are restored, and an underscore inside a word is not emphasis', () => {
  /** Either internal placeholder form, in any casing. */
  const ANY_PLACEHOLDER = /__p(?:reserved)?_\d+__/i;

  // The sentence-case transform lowercases a host word around a placeholder it
  // sits inside. Each row needs a change, so a null result cannot pass vacuously.
  test.each([
    ['this is_a_sentence Thing', 'This is_a_sentence thing'],
    ['This_is_a_sentence Thing', 'This_is_a_sentence thing'],
    ['A_b_c_d_e Thing', 'A_b_c_d_e thing'],
    ['Use foo*Bar*baz Here', 'Use foo*Bar*baz here'],
    ['(*em*) Thing', '(*em*) thing'],
    ['This is _Emphasis_ Here', 'This is _Emphasis_ here']
  ])('GIVEN %s WHEN sentence-cased THEN every placeholder is restored', (input, expected) => {
    const fixed = toSentenceCase(input, {});
    expect(fixed).not.toMatch(ANY_PLACEHOLDER);
    expect(fixed).toBe(expected);
  });

  test('GIVEN ## This_is_a_sentence WHEN linted THEN it is clean, because its first word is capitalized', async () => {
    expect(await violations('## This_is_a_sentence')).toEqual([]);
    expect(await autofix('## This_is_a_sentence')).toBe('## This_is_a_sentence');
  });

  test.each([
    ['## This_is_a_sentence Thing', 'Word "Thing" in heading should be lowercase.', 'This_is_a_sentence thing'],
    ['- **This_is_a_sentence Thing**', 'Word "Thing" in bold text should be lowercase.', 'This_is_a_sentence thing'],
    ['## Use foo*Bar*baz Here', 'Word "Here" in heading should be lowercase.', 'Use foo*Bar*baz here']
  ])('GIVEN %s WHEN linted THEN the fix is offered with every placeholder restored', async (input, detail, insertText) => {
    const found = await violations(input);
    expect(found).toHaveLength(1);
    expect(found[0].errorDetail).toBe(detail);
    expect(found[0].fixInfo.insertText).not.toMatch(ANY_PLACEHOLDER);
    expect(found[0].fixInfo.insertText).toBe(insertText);
  });

  // Genuine underscore emphasis is still preserved as markup: its casing is
  // left alone while the words around it are fixed.
  test.each([
    ['## This is _emphasis_ here', '## This is _emphasis_ here'],
    ['## This is _Emphasis_ Here', '## This is _Emphasis_ here'],
    ['## _Emphasis_ Leads Here', '## _Emphasis_ leads here'],
    ['## Read _The Guide_ Now', '## Read _The Guide_ now']
  ])('GIVEN genuine italic markup %s WHEN autofixed THEN the emphasis survives verbatim', async (input, expected) => {
    expect(await autofix(input)).toBe(expected);
  });

  test('GIVEN genuine italic markup in a sentence-case heading WHEN linted THEN no violation is reported', async () => {
    expect(await violations('## This is _emphasis_ here')).toEqual([]);
  });

  // The false-positive half: the middle segment of an identifier no longer turns
  // into a placeholder before the identifier check sees the token.
  test.each(['## HTTP_Client_V2', '## EasyAntiCheat_EOS_Build'])(
    'GIVEN the identifier heading %s WHEN linted THEN it is clean and untouched', async (input) => {
      expect(await violations(input)).toEqual([]);
      expect(await autofix(input)).toBe(input);
    });

  // A placeholder-shaped literal in the source would be matched by the restore
  // step alongside the real placeholder, writing a preserved segment where the
  // literal stood. The fixer offers a fix only after confirming each placeholder
  // it issued was restored exactly once, so this withholds instead.
  test('GIVEN a placeholder-shaped literal beside real markup WHEN sentence-cased THEN no fix is produced', () => {
    expect(toSentenceCase('Use x__p_0__y and *em* Here', {})).toBeNull();
  });

  test('GIVEN a placeholder-shaped literal beside real markup WHEN autofixed THEN the line is left untouched', async () => {
    const input = '## Use x__p_0__y and *em* Here';
    const found = await violations(input);
    expect(found).toHaveLength(1);
    expect(found[0].fixInfo).toBeFalsy();
    expect(await autofix(input)).toBe(input);
  });
});

describe('a fix never changes the casing of an underscore, path or filename token', () => {
  // Treating an intraword underscore as plain text (#343) exposed tokens the
  // emphasis pass used to hide behind a placeholder, and their candidate fixes
  // lowercased them. A token with an intraword underscore, a slash, or a file
  // extension is protected: the fix keeps it verbatim, and the guard withholds
  // any candidate that would change it. Where the protected token is the only
  // violation, no fix is left to offer and the line stays as written.
  test.each([
    '## Set MAX_RETRY_COUNT value',
    '## Using MAX_RETRY_COUNT',
    '## Set MY_SECRET_KEY value',
    '- **Set LOG_LEVEL_DEBUG value** now',
    '## Set easy_Anti_Cheat value',
    '- **Set easy_Anti_Cheat value** now'
  ])('GIVEN the underscore constant in %s WHEN autofixed THEN it survives verbatim', async (input) => {
    const found = await violations(input);
    expect(found.length).toBeGreaterThan(0);
    for (const violation of found) {
      expect(violation.fixInfo).toBeFalsy();
    }
    expect(await autofix(input)).toBe(input);
  });

  // Each protected token survives verbatim while the ordinary word after it is
  // lowercased. The expected text repeats the token exactly, so a fix that
  // recased it would fail here.
  test.each([
    ['## Set `a` MAX_RETRY_COUNT Here', '## Set `a` MAX_RETRY_COUNT here'],
    ['## Read src/My_Module_Name.js Carefully', '## Read src/My_Module_Name.js carefully'],
    ['## Read src/Main.js Carefully', '## Read src/Main.js carefully'],
    ['## Read docs/Guide Carefully', '## Read docs/Guide carefully'],
    ['## Open src/Components Now', '## Open src/Components now'],
    ['## Edit Report.tex Today', '## Edit Report.tex today'],
    ['## Edit Report.markdown Today', '## Edit Report.markdown today'],
    ['## Edit Schema.graphql Today', '## Edit Schema.graphql today'],
    ['## Open Notes.vim Now', '## Open Notes.vim now'],
    ['## Build Project.cmake Now', '## Build Project.cmake now'],
    ['## Load Data.r Now', '## Load Data.r now'],
    ['## Open docs/Guides/Setup Now', '## Open docs/Guides/Setup now'],
    ['## Open ./Docs Now', '## Open ./Docs now'],
    ['## Open ~/Notes Now', '## Open ~/Notes now'],
    ['## Open README.md Now', '## Open README.md now'],
    ['## Edit Config.yaml Today', '## Edit Config.yaml today'],
    ['## Read src/my_module.js Carefully', '## Read src/my_module.js carefully']
  ])('GIVEN the protected token in %s WHEN autofixed THEN it survives verbatim and the rest is fixed', async (input, expected) => {
    expect((await violations(input)).length).toBeGreaterThan(0);
    expect(await autofix(input)).toBe(expected);
  });
});

describe('a single-slash pair of ordinary words is prose, not a path', () => {
  // A file extension, two or more slashes, a leading `./`, `../`, `~/` or `/`,
  // or a lowercase segment followed by a capitalized one (`docs/Guide`) marks a
  // token as a path. A pair like `Files/Folders` is prose and is sentence-cased
  // like any other word.
  test.each([
    ['## Manage Files/Folders', '## Manage files/folders'],
    ['## Handling Schema/Model Changes', '## Handling schema/model changes'],
    ['## Choose And/Or Here', '## Choose and/or here'],
    ['## Report Pass/Fail Results', '## Report pass/fail results'],
    ['## Handling Input/Output Errors', '## Handling input/output errors']
  ])('GIVEN %s WHEN autofixed THEN the prose pair is sentence-cased', async (input, expected) => {
    expect(await autofix(input)).toBe(expected);
  });

  // An acronym pair stays protected, through the acronym rule rather than the
  // path rule.
  test.each([
    ['## Configure ACME/BETA Access', '## Configure ACME/BETA access'],
    ['## Configure ZETA/OMEGA Roles', '## Configure ZETA/OMEGA roles']
  ])('GIVEN the acronym pair in %s WHEN autofixed THEN it survives verbatim', async (input, expected) => {
    expect((await violations(input)).length).toBeGreaterThan(0);
    expect(await autofix(input)).toBe(expected);
  });

  // `1.X` is not a file extension, but it mixes an uppercase letter with a
  // digit, so the acronym rule keeps its casing while the rest is fixed.
  test('GIVEN ## Upgrade To 1.X Today WHEN autofixed THEN the version token survives verbatim', async () => {
    expect((await violations('## Upgrade To 1.X Today')).length).toBeGreaterThan(0);
    expect(await autofix('## Upgrade To 1.X Today')).toBe('## Upgrade to 1.X today');
  });
});

describe('a fix never lowercases an acronym-shaped token', () => {
  // A token, or any segment of it split on `/` or `-`, is acronym-shaped when it
  // is all uppercase with two or more letters, mixes uppercase letters with
  // digits, or has an uppercase letter after a lowercase one. The fix keeps such
  // a token as written unless the configuration sets its casing.
  test.each([
    '### XYZ-4.1 family — GA 2031-01-09',
    '# FY31 team goals',
    '- **Review "Getting Started" page on ACMEAT site.**',
    '## Switch from using BitLocker to 2Vault'
  ])('GIVEN %s WHEN autofixed THEN the line is left untouched', async (input) => {
    expect((await violations(input)).length).toBeGreaterThan(0);
    expect(await autofix(input)).toBe(input);
  });

  test.each([
    ['##### ZORBA Directory Information', '##### ZORBA directory information'],
    ['### Acme ID Numbers', '### Acme ID numbers'],
    ['## Deploy M365 Tenants', '## Deploy M365 tenants'],
    ['## Review ACMEAT Site Now', '## Review ACMEAT site now']
  ])('GIVEN %s WHEN autofixed THEN the acronym-shaped token survives and the rest is fixed', async (input, expected) => {
    expect((await violations(input)).length).toBeGreaterThan(0);
    expect(await autofix(input)).toBe(expected);
  });

  // UX keeps its casing here because the default configuration sets it, so the
  // fix to the rest of the line is still offered.
  test('GIVEN a configured acronym beside a fixable word WHEN autofixed THEN only the fixable word changes', async () => {
    expect(await autofix('- **Discussion on Self-Service portal UX design**'))
      .toBe('- **Discussion on self-service portal UX design**');
  });

  test('GIVEN a candidate fix lowercasing an unconfigured acronym WHEN guarded THEN the fix is withheld', () => {
    const line = '- **Discussion on Self-Service portal UX design** now';
    const original = 'Discussion on Self-Service portal UX design';
    expect(buildBoldTextFix(line, original, 'Discussion on self-service portal ux design', {}, 0, {}))
      .toBeUndefined();
    expect(buildBoldTextFix(line, original, 'Discussion on self-service portal UX design', {}, 0, {}))
      .not.toBeUndefined();
  });

  // A single-capital word such as a name stays lowercasable unless configured.
  test('GIVEN a capitalized name WHEN autofixed THEN it is still lowercased', async () => {
    expect(await autofix('## Meeting With Morgan')).toBe('## Meeting with morgan');
  });
});

describe('an all-caps heading or bold span is still sentence-cased', () => {
  // The acronym-shape protection applies only inside mixed-case text. When the
  // whole span is all caps, the all-caps violation covers it and the fix runs.
  test.each([
    ['## THIS IS SHOUTING LOUDLY', '## This is shouting loudly'],
    ['# SINGLE WORD HEADING', '# Single word heading'],
    ['- **COMMON PATTERNS REFERENCE** here', '- **Common patterns reference** here']
  ])('GIVEN the all-caps span %s WHEN autofixed THEN it is sentence-cased', async (input, expected) => {
    expect(await autofix(input)).toBe(expected);
  });

  // Only the #305 SemVer terms (PATCH, MINOR, MAJOR) normalize, rather than
  // being kept as an acronym.
  test.each([
    ['## Understanding PATCH Releases', '## Understanding patch releases'],
    ['## Understanding MINOR Releases', '## Understanding minor releases'],
    ['## Understanding MAJOR Releases', '## Understanding major releases']
  ])('GIVEN the SemVer term in %s WHEN autofixed THEN it normalizes', async (input, expected) => {
    expect(await autofix(input)).toBe(expected);
  });

  // Every other built-in, ambiguous or configured term keeps its acronym casing,
  // while the rest of the line is fixed.
  test.each([
    ['## Install the SDK Now', true, '## Install the SDK now'],
    ['## Read the CHANGELOG File', true, '## Read the CHANGELOG file'],
    ['## Working with NASA Data', { properNouns: ['NASA'] }, '## Working with NASA data']
  ])('GIVEN the listed term in %s WHEN autofixed THEN it keeps its casing', async (input, config, expected) => {
    expect((await violations(input, config)).length).toBeGreaterThan(0);
    expect(await autofix(input, config)).toBe(expected);
  });

  // Inside mixed-case text the protection still holds.
  test.each([
    ['### XYZ-4.1 family — GA 2031-01-09', '### XYZ-4.1 family — GA 2031-01-09'],
    ['# FY31 team goals', '# FY31 team goals'],
    ['##### ZORBA Directory Information', '##### ZORBA directory information'],
    ['## Configure ACME/BETA Access', '## Configure ACME/BETA access'],
    ['## Configure ZETA/OMEGA Roles', '## Configure ZETA/OMEGA roles']
  ])('GIVEN the mixed-case line %s WHEN autofixed THEN its acronym-shaped tokens survive', async (input, expected) => {
    expect(await autofix(input)).toBe(expected);
  });
});

describe('the corrupting-fix guard', () => {
  const line = '- **Configure useEffect Now** and more';
  const original = 'Configure useEffect Now';

  test('GIVEN a candidate fix that leaves the exempt token in place WHEN guarded THEN the fix is offered', () => {
    const result = buildBoldTextFix(line, original, 'Configure useEffect now', {});
    expect(result).not.toBeUndefined();
    expect(result.insertText).toBe('Configure useEffect now');
  });

  test('GIVEN a candidate fix that rewrites the exempt token WHEN guarded THEN the fix is withheld', () => {
    expect(buildBoldTextFix(line, original, 'Configure useeffect now', {})).toBeUndefined();
  });

  test('GIVEN a candidate fix that moves the exempt token WHEN guarded THEN the fix is withheld', () => {
    expect(buildBoldTextFix(line, original, 'useEffect configure now', {})).toBeUndefined();
  });

  test('GIVEN a candidate fix that duplicates the exempt token WHEN guarded THEN the fix is withheld', () => {
    expect(buildBoldTextFix(line, original, 'Configure useEffect useEffect now', {})).toBeUndefined();
  });

  test('GIVEN a candidate fix that absorbs the exempt token into its neighbour WHEN guarded THEN the fix is withheld', () => {
    expect(buildBoldTextFix(line, original, 'ConfigureuseEffect now', {})).toBeUndefined();
  });

  test('GIVEN a candidate fix carrying a lowercased placeholder WHEN guarded THEN the fix is withheld', () => {
    expect(buildBoldTextFix(line, original, 'Configure__p_0__now useEffect', {})).toBeUndefined();
  });

  test('GIVEN a token whose casing the configuration forces WHEN linted THEN the fix applying that casing is still offered', async () => {
    const input = '## Configure myComponent support';
    const config = { acronyms: ['MYCOMPONENT'] };
    const found = await violations(input, config);
    expect(found).toHaveLength(1);
    expect(found[0].errorDetail).toBe('Word "myComponent" should be "MYCOMPONENT".');
    expect(found[0].fixInfo.insertText).toBe('Configure MYCOMPONENT support');
    expect(await autofix(input, config)).toBe('## Configure MYCOMPONENT support');
  });

  test('GIVEN a snake_case token whose casing the configuration forces WHEN linted THEN the fix resolves the violation in one pass', async () => {
    const input = '## Configure open_api Support';
    const config = { acronyms: ['OPEN_API'] };
    expect(await autofix(input, config)).toBe('## Configure OPEN_API support');
    expect(await violations('## Configure OPEN_API support', config)).toEqual([]);
  });
});

describe('the guard reads the fixer\'s dictionary lookup, not the reporters\'', () => {
  // The reporting paths' expectedWordCasing lookup has a fallback key that
  // strips every non-alphanumeric character, so with properNouns: ['Username']
  // it answers "configured" for the token `user_name`. The fix builder keys on
  // the token's core with internal characters intact, finds no `user_name`
  // entry, and generically sentence-cases the identifier to `User_name`.
  // Excluding a token from the protected list on the reporters' answer left the
  // guard nothing to check and let that rewrite through, reopening #342 under
  // ordinary configuration. exemptCodeTokens now reads fixerConfiguredCasing.
  const collide = { properNouns: ['Username'] };

  test.each([
    ['## user_name Is wrong', '## user_name is wrong'],
    ['- **user_name Is wrong**', '- **user_name is wrong**']
  ])('GIVEN %s under a colliding properNoun WHEN autofixed THEN the identifier is not rewritten',
    async (input, expected) => {
      expect(await autofix(input, collide)).toBe(expected);
    });

  // Withholding is per candidate fix, not per line: where the casing pass
  // happens to leave the identifier alone the fix is still offered, so the
  // collision guard above is not simply switching autofix off for these lines.
  test('GIVEN a colliding properNoun beside a fixable word WHEN autofixed THEN only that word changes', async () => {
    expect(await autofix('## Set user_name Now', collide)).toBe('## Set user_name now');
  });

  // Pins the choice of lookup directly. The allowed-replacement list already
  // withholds the generic `User_name` rewrite whichever lookup is used, so only
  // this case distinguishes them: reading the reporters' lookup would put
  // `Username` on the allowed list for `user_name` and permit that rewrite,
  // even though the configuration never named `user_name` and the fix builder
  // never produces it.
  test('GIVEN a fix rewriting the identifier to the colliding term WHEN guarded THEN it is withheld', () => {
    const line = '- **user_name Is wrong** and more';
    const terms = { username: 'Username' };
    expect(buildBoldTextFix(line, 'user_name Is wrong', 'Username is wrong', {}, 0, terms)).toBeUndefined();
    expect(buildBoldTextFix(line, 'user_name Is wrong', 'User_name is wrong', {}, 0, terms)).toBeUndefined();
    // The identifier surviving verbatim is still fixable around it.
    expect(buildBoldTextFix(line, 'user_name Is wrong', 'user_name is wrong', {}, 0, terms)).not.toBeUndefined();
  });

  test('GIVEN a colliding properNoun WHEN linted THEN the violation is reported and fixed around the identifier', async () => {
    const found = await violations('## user_name Is wrong', collide);
    expect(found).toHaveLength(1);
    expect(found[0].errorDetail).toBe('Word "Is" in heading should be lowercase.');
    expect(found[0].fixInfo.insertText).toBe('user_name is wrong');
  });

  // A configured multi-word phrase is substituted before the word-by-word loop
  // runs, so no per-token lookup can see it: neither `mycomponent` nor `api` is
  // a key on its own. Reading only the single-token lookup made the guard
  // withhold a legitimate configured fix that the previous release offered —
  // a regression rather than a corruption, found by independent review.
  test.each([
    ['## Working with myComponent api', '## Working with MYCOMPONENT API'],
    ['- **Working with myComponent api**', '- **Working with MYCOMPONENT API**'],
    ['## Working with myComponent api.', '## Working with MYCOMPONENT API.']
  ])('GIVEN %s under a configured multi-word phrase WHEN autofixed THEN the phrase casing is applied',
    async (input, expected) => {
      expect(await autofix(input, { acronyms: ['MYCOMPONENT API'] })).toBe(expected);
    });

  // The allowed-replacement list is what keeps the guard active on a configured
  // token: it may become its configured casing and nothing else. Dropping such a
  // token from the protected list instead would have permitted any rewrite.
  test('GIVEN a configured token WHEN a fix rewrites it to something other than the configured casing THEN the fix is withheld', () => {
    const line = '- **Configure myComponent now** and more';
    const config = { mycomponent: 'MYCOMPONENT' };
    expect(buildBoldTextFix(line, 'Configure myComponent now', 'Configure MYCOMPONENT now', {}, 0, config))
      .not.toBeUndefined();
    expect(buildBoldTextFix(line, 'Configure myComponent now', 'Configure mycomponent now', {}, 0, config))
      .toBeUndefined();
  });

  // The other half of the same decision: a token the configuration really does
  // name must stay fixable, or the guard would withhold the fix that carries
  // the configuration out. Both spellings the fixer's lookup can reach.
  test.each([
    ['## Configure myComponent support', { acronyms: ['MYCOMPONENT'] }, '## Configure MYCOMPONENT support'],
    ['## Configure open_api Support', { acronyms: ['OPEN_API'] }, '## Configure OPEN_API support']
  ])('GIVEN %s WHEN autofixed THEN the configured casing is still applied',
    async (input, config, expected) => {
      expect(await autofix(input, config)).toBe(expected);
    });
});

describe('shapes the identifier exemption misses stay protected', () => {
  // Enumerated rather than described in a comment, so a later change that widens
  // the exemption or reworks emphasis preservation fails here and has to say so.
  // These shapes used to be lowercased because the identifier exemption reads a
  // bare token only. Each now carries an uppercase letter after a lowercase one,
  // so the acronym-shape protection keeps it verbatim (#343).
  test.each([
    ['a dotted member expression', '## Configure React.useEffect Support', '## Configure React.useEffect support'],
    ['a call expression', '## Configure obj.useEffect() Support', '## Configure obj.useEffect() support'],
    ['a generic type parameter', '## Configure MyComponent<T> Support', '## Configure MyComponent<T> support']
  ])('GIVEN %s WHEN autofixed THEN it survives verbatim, though the exemption reads a bare token only',
    async (_label, input, expected) => {
      expect(await autofix(input)).toBe(expected);
    });

  // `## HTTP_Client_V2` and `## EasyAntiCheat_EOS_Build` used to sit here,
  // reported because the emphasis pass turned their middle segment into a
  // placeholder before the identifier check (#340) saw the raw token. With
  // intraword underscores no longer treated as emphasis (#343) both are clean;
  // that is pinned in the #343 block above. This row remains reported because
  // "Now" is a genuine violation, and its fix keeps HTTP_CLIENT verbatim.
  test.each([
    ['## Configure HTTP_CLIENT Now', 'Word "Now" in heading should be lowercase.', '## Configure HTTP_CLIENT now']
  ])('GIVEN %s WHEN linted THEN it is still reported, and fixed around the protected token',
    async (input, detail, expected) => {
      const found = await violations(input);
      expect(found).toHaveLength(1);
      expect(found[0].errorDetail).toBe(detail);
      expect(await autofix(input)).toBe(expected);
    });

  // The one shape the exemption still misses: an all-caps compound with no
  // recognized-acronym segment. #340 exempts HTTP_CLIENT because HTTP is a
  // configured acronym; MAX_RETRIES has no such segment, so it is still
  // reported. It used to be flattened to Max_retries as well; its intraword
  // underscore now keeps it verbatim while the rest of the line is fixed (#343).
  test('GIVEN ## MAX_RETRIES Setup WHEN linted THEN it is still reported, and the identifier survives the fix', async () => {
    const found = await violations('## MAX_RETRIES Setup');
    expect(found.length).toBeGreaterThan(0);
    expect(await autofix('## MAX_RETRIES Setup')).toBe('## MAX_RETRIES setup');
  });

  // A limit this file used to record that #340 has since lifted: HTTP_CLIENT was
  // reported and flattened to Http_client. It is now clean outright. Pinned here
  // so the guard cannot quietly reintroduce either a report or a rewrite on it.
  test('GIVEN ## HTTP_CLIENT WHEN linted THEN it is clean and left untouched', async () => {
    expect(await violations('## HTTP_CLIENT')).toHaveLength(0);
    expect(await autofix('## HTTP_CLIENT')).toBe('## HTTP_CLIENT');
  });

  // A limit this file used to record that #343 has lifted: the emphasis pass
  // split `user_name_id` into `user__PRESERVED_0__id`, so the identifier check
  // missed it and the message quoted the placeholder. It is now clean outright.
  test('GIVEN a snake_case identifier after a leading emoji WHEN linted THEN it is clean and left untouched', async () => {
    expect(await violations('## \u{1F680} user_name_id setup')).toEqual([]);
    expect(await autofix('## \u{1F680} user_name_id setup')).toBe('## \u{1F680} user_name_id setup');
  });
});
