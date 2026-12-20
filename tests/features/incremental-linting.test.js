/**
 * Feature tests for incremental (cached) linting
 * Tests end-to-end behavior of cachedLint() with real markdownlint rules
 */
import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import markdownIt from 'markdown-it';
import { getVersion } from 'markdownlint';
import { cachedLint } from '../../src/cache/cached-lint.js';
import * as lintCache from '../../src/cache/lint-cache.js';
import { clearCaches } from '../../src/rules/no-dead-internal-links.js';
import rules from '../../src/index.js';

// Config that enables our custom rules (default: false disables everything including custom rules)
const testConfig = {
  default: false,
  'sentence-case-heading': true,
  'backtick-code-elements': true,
  'no-bare-url': true,
  'no-dead-internal-links': true,
  'no-literal-ampersand': true,
  'no-empty-list-items': true
};

const markdownItFactory = () => markdownIt();

/** Create a temporary project directory with markdown files */
function createTestProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'incr-lint-test-'));

  // Create a simple markdown file with a known violation (title case heading)
  fs.writeFileSync(path.join(dir, 'guide.md'), [
    '# User Guide',
    '',
    'Welcome to the guide.',
    '',
    '## Getting Started With The Application',
    '',
    'Follow these steps to get started.',
    ''
  ].join('\n'));

  // Create a file that links to guide.md
  fs.writeFileSync(path.join(dir, 'readme.md'), [
    '# Project readme',
    '',
    'See [the guide](guide.md) for details.',
    '',
    '## Installation steps',
    '',
    'Run the installer to begin.',
    ''
  ].join('\n'));

  // Create a clean file with no violations
  fs.writeFileSync(path.join(dir, 'clean.md'), [
    '# Clean document',
    '',
    'This document has no violations.',
    ''
  ].join('\n'));

  return dir;
}

function removeTempDir(dirPath) {
  fs.rmSync(dirPath, { recursive: true, force: true });
}

describe('cachedLint', () => {
  let projectDir;
  let cacheDir;

  beforeEach(() => {
    projectDir = createTestProject();
    cacheDir = path.join(projectDir, '.markdownlint-cache');
  });

  afterEach(() => {
    removeTempDir(projectDir);
  });

  describe('basic caching behavior', () => {
    test('test_should_produce_same_results_as_uncached_lint', async () => {
      const files = [
        path.join(projectDir, 'guide.md'),
        path.join(projectDir, 'readme.md'),
        path.join(projectDir, 'clean.md')
      ];

      // First run — populates cache
      const cachedResults = await cachedLint({
        files,
        customRules: rules,
        config: testConfig,
        markdownItFactory,
        cache: { enabled: true, location: cacheDir }
      });

      // Run without cache for comparison
      const { lint } = await import('markdownlint/promise');
      const directResults = await lint({
        files,
        customRules: rules,
        config: testConfig,
        markdownItFactory,
        resultVersion: 3
      });

      // Compare violation counts per file
      for (const file of files) {
        const cachedCount = (cachedResults[file] || []).length;
        const directCount = (directResults[file] || []).length;
        expect(cachedCount).toBe(directCount);
      }
    });

    test('test_should_create_cache_directory_and_file', async () => {
      await cachedLint({
        files: [path.join(projectDir, 'clean.md')],
        customRules: rules,
        config: testConfig,
        markdownItFactory,
        cache: { enabled: true, location: cacheDir }
      });

      expect(fs.existsSync(cacheDir)).toBe(true);
      expect(fs.existsSync(path.join(cacheDir, 'cache.json'))).toBe(true);
    });

    test('test_should_use_cached_results_for_unchanged_files', async () => {
      const files = [path.join(projectDir, 'clean.md')];
      const opts = {
        files,
        customRules: rules,
        config: testConfig,
        markdownItFactory,
        cache: { enabled: true, location: cacheDir }
      };

      // First run — cache miss (full lint)
      const run1 = await cachedLint(opts);

      // Second run — cache hit (should return same results)
      const run2 = await cachedLint(opts);

      expect(run2[files[0]]).toEqual(run1[files[0]]);
    });

    test('test_should_detect_file_changes_and_relint', async () => {
      const filePath = path.join(projectDir, 'clean.md');
      const opts = {
        files: [filePath],
        customRules: rules,
        config: testConfig,
        markdownItFactory,
        cache: { enabled: true, location: cacheDir }
      };

      // First run — clean file, no violations expected from our rules
      const run1 = await cachedLint(opts);
      const violations1 = (run1[filePath] || []).length;

      // Modify the file to introduce a violation
      fs.writeFileSync(filePath, [
        '# Now Has Title Case Violations Here',
        '',
        'Content changed.',
        ''
      ].join('\n'));

      // Second run — should detect change and relint
      const run2 = await cachedLint(opts);
      const violations2 = (run2[filePath] || []).length;

      // Should find new violations in the modified file
      expect(violations2).toBeGreaterThan(violations1);
    });
  });

  describe('graceful fallback', () => {
    test('test_should_lint_normally_with_missing_cache', async () => {
      // Cache dir does not exist yet — should work fine
      const results = await cachedLint({
        files: [path.join(projectDir, 'clean.md')],
        customRules: rules,
        config: testConfig,
        markdownItFactory,
        cache: { enabled: true, location: path.join(projectDir, 'no-cache-here') }
      });

      expect(results).toBeDefined();
    });

    test('test_should_lint_normally_with_corrupt_cache', async () => {
      // Create a corrupt cache file
      fs.mkdirSync(cacheDir, { recursive: true });
      fs.writeFileSync(path.join(cacheDir, 'cache.json'), 'NOT VALID JSON!!!');

      const results = await cachedLint({
        files: [path.join(projectDir, 'clean.md')],
        customRules: rules,
        config: testConfig,
        markdownItFactory,
        cache: { enabled: true, location: cacheDir }
      });

      expect(results).toBeDefined();
    });

    test('test_should_fall_back_to_full_lint_when_cache_disabled', async () => {
      const results = await cachedLint({
        files: [path.join(projectDir, 'clean.md')],
        customRules: rules,
        config: testConfig,
        markdownItFactory,
        cache: { enabled: false }
      });

      expect(results).toBeDefined();
      // No cache file should be created
      expect(fs.existsSync(path.join(cacheDir, 'cache.json'))).toBe(false);
    });
  });

  describe('cross-file dependency invalidation', () => {
    test('test_should_invalidate_dependents_when_linked_file_changes', async () => {
      const guidePath = path.join(projectDir, 'guide.md');
      const readmePath = path.join(projectDir, 'readme.md');

      const opts = {
        files: [guidePath, readmePath],
        customRules: rules,
        config: testConfig,
        markdownItFactory,
        cache: { enabled: true, location: cacheDir }
      };

      // First run — populate cache for both files
      await cachedLint(opts);

      // Verify cache exists for both files
      const cacheData = JSON.parse(
        fs.readFileSync(path.join(cacheDir, 'cache.json'), 'utf8')
      );
      expect(cacheData.entries[guidePath]).toBeDefined();
      expect(cacheData.entries[readmePath]).toBeDefined();

      // Modify guide.md (which readme.md links to)
      fs.writeFileSync(guidePath, [
        '# Updated guide',
        '',
        'Content was changed.',
        ''
      ].join('\n'));

      // Second run — guide.md changed, readme.md (which links to it) should be re-validated
      const run2 = await cachedLint(opts);

      // Both files should have results (neither was incorrectly skipped)
      expect(run2[guidePath]).toBeDefined();
      expect(run2[readmePath]).toBeDefined();
    });
  });

  describe('config change detection', () => {
    test('test_should_invalidate_cache_when_config_changes', async () => {
      const filePath = path.join(projectDir, 'clean.md');

      // First run with config A
      await cachedLint({
        files: [filePath],
        customRules: rules,
        config: { default: false, 'sentence-case-heading': true },
        markdownItFactory,
        cache: { enabled: true, location: cacheDir }
      });

      // Second run with config B — cache should be invalidated
      const results = await cachedLint({
        files: [filePath],
        customRules: rules,
        config: { default: false, 'sentence-case-heading': { specialTerms: ['NewTerm'] } },
        markdownItFactory,
        cache: { enabled: true, location: cacheDir }
      });

      // Should still produce results (not use stale cache)
      expect(results).toBeDefined();
    });
  });

  describe('linked file freshness', () => {
    let originalCwd;

    /** DL001 details reported for one file. */
    const deadLinkDetails = (results, file) => (results[file] || [])
      .filter(violation => violation.ruleNames.includes('DL001'))
      .map(violation => violation.errorDetail);

    beforeEach(() => {
      originalCwd = process.cwd();
      process.chdir(projectDir);
      fs.writeFileSync('notes.md', [
        '# Field notes',
        '',
        'Read [the setup](setup.md#install-the-tools) first.',
        ''
      ].join('\n'));
      fs.writeFileSync('setup.md', [
        '# Setup',
        '',
        '## Install the tools',
        '',
        'Run the installer.',
        ''
      ].join('\n'));
      clearCaches();
    });

    afterEach(() => {
      process.chdir(originalCwd);
      clearCaches();
    });

    const relativeOpts = (files) => ({
      files,
      customRules: rules,
      config: testConfig,
      markdownItFactory,
      cache: { enabled: true, location: '.markdownlint-cache' }
    });

    test.each([
      ['with the target in the run', ['notes.md', 'setup.md']],
      ['with only the dependent in the run', ['notes.md']]
    ])('test_should_relint_dependent_when_target_heading_renamed_%s', async (_label, files) => {
      const run1 = await cachedLint(relativeOpts(files));
      expect(deadLinkDetails(run1, 'notes.md')).toEqual([]);

      fs.writeFileSync('setup.md', fs.readFileSync('setup.md', 'utf8')
        .replace('## Install the tools', '## Prepare the tools'));
      clearCaches();

      const uncached = await cachedLint({ ...relativeOpts(files), cache: { enabled: false } });
      expect(deadLinkDetails(uncached, 'notes.md')).toHaveLength(1);

      clearCaches();
      const run2 = await cachedLint(relativeOpts(files));
      expect(deadLinkDetails(run2, 'notes.md')).toEqual(deadLinkDetails(uncached, 'notes.md'));
    });

    test('test_should_report_dead_link_when_target_deleted', async () => {
      const run1 = await cachedLint(relativeOpts(['notes.md']));
      expect(deadLinkDetails(run1, 'notes.md')).toEqual([]);

      fs.rmSync('setup.md');
      clearCaches();

      const run2 = await cachedLint(relativeOpts(['notes.md']));
      const details = deadLinkDetails(run2, 'notes.md');
      expect(details).toHaveLength(1);
      expect(details[0]).toMatch(/does not exist/);
    });

    test('test_should_serve_cached_result_when_target_unchanged', async () => {
      await cachedLint(relativeOpts(['notes.md']));

      // Plant a marker in the stored result: only a cache hit can return it.
      const cacheFile = path.join('.markdownlint-cache', 'cache.json');
      const data = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      const key = path.resolve('notes.md');
      expect(data.entries[key]).toBeDefined();
      data.entries[key].results = [{ ruleNames: ['MARKER'] }];
      fs.writeFileSync(cacheFile, JSON.stringify(data));

      clearCaches();
      const run2 = await cachedLint(relativeOpts(['notes.md']));
      expect(run2['notes.md']).toEqual([{ ruleNames: ['MARKER'] }]);
    });
  });

  describe('link targets as DL001 resolves them', () => {
    let originalCwd;

    const deadLinkDetails = (results, file) => (results[file] || [])
      .filter(violation => violation.ruleNames.includes('DL001'))
      .map(violation => violation.errorDetail);

    const targetText = ['# Setup', '', '## Install the tools', '', 'Run the installer.', ''].join('\n');

    beforeEach(() => {
      originalCwd = process.cwd();
      process.chdir(projectDir);
      clearCaches();
    });

    afterEach(() => {
      process.chdir(originalCwd);
      clearCaches();
    });

    const rootConfig = {
      ...testConfig,
      'no-dead-internal-links': { linkBase: 'root', repoRoot: '.' }
    };

    test.each([
      { label: 'extension fallback', target: 'setup.md', link: '[the setup](setup#install-the-tools)' },
      { label: 'extension fallback without anchor', target: 'setup.md', link: '[the setup](setup)', change: 'delete' },
      { label: 'percent-encoded path', target: 'setup guide.md', link: '[the setup](setup%20guide.md#install-the-tools)' },
      { label: 'angle-bracketed path', target: 'setup guide.md', link: '[the setup](<setup guide.md#install-the-tools>)' },
      { label: 'query string', target: 'setup.md', link: '[the setup](setup.md?plain=1#install-the-tools)' },
      { label: 'parentheses in path', target: 'setup(v2).md', link: '[the setup](setup(v2).md#install-the-tools)' },
      { label: 'titled link', target: 'setup.md', link: '[the setup](setup.md "Setup guide")', change: 'delete' },
      {
        label: 'root-relative path', target: 'guides/setup.md', dependent: 'docs/notes.md',
        link: '[the setup](guides/setup.md#install-the-tools)', config: rootConfig
      },
      {
        label: 'leading-slash root path', target: 'guides/setup.md', dependent: 'docs/notes.md',
        link: '[the setup](/guides/setup.md#install-the-tools)', config: rootConfig
      }
    ])('test_should_relint_dependent_when_target_changes_through_$label', async ({
      target, link, dependent = 'notes.md', config = testConfig, change = 'rename'
    }) => {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.mkdirSync(path.dirname(dependent), { recursive: true });
      fs.writeFileSync(target, targetText);
      fs.writeFileSync(dependent, ['# Field notes', '', `Read ${link} first.`, ''].join('\n'));
      const opts = {
        files: [dependent],
        customRules: rules,
        config,
        markdownItFactory,
        cache: { enabled: true, location: '.markdownlint-cache' }
      };

      const run1 = await cachedLint(opts);
      expect(deadLinkDetails(run1, dependent)).toEqual([]);

      if (change === 'delete') {
        fs.rmSync(target);
      } else {
        fs.writeFileSync(target, targetText.replace('## Install the tools', '## Prepare the tools'));
      }
      clearCaches();

      const uncached = await cachedLint({ ...opts, cache: { enabled: false } });
      expect(deadLinkDetails(uncached, dependent)).toHaveLength(1);

      clearCaches();
      const run2 = await cachedLint(opts);
      expect(deadLinkDetails(run2, dependent)).toEqual(deadLinkDetails(uncached, dependent));
    });

    test('test_should_skip_cache_when_link_rule_reads_are_not_observable', async () => {
      // A DL001 the cache cannot observe, such as one from another copy of the
      // package, reads files the entry would not record as dependencies.
      const opaqueLinkRule = {
        names: ['DL001', 'no-dead-internal-links'],
        description: 'Stand-in link rule that reads its target directly',
        tags: ['links'],
        parser: 'none',
        function: (params, onError) => {
          const target = path.join(path.dirname(params.name), 'setup.md');
          if (!fs.readFileSync(target, 'utf8').includes('## Install the tools')) {
            onError({ lineNumber: 3, detail: 'Heading anchor "#install-the-tools" not found' });
          }
        }
      };
      fs.writeFileSync('setup.md', targetText);
      fs.writeFileSync('notes.md', ['# Field notes', '', 'Read [the setup](setup.md#install-the-tools) first.', ''].join('\n'));
      const opts = {
        files: ['notes.md'],
        customRules: [opaqueLinkRule],
        config: { default: false, DL001: true },
        cache: { enabled: true, location: '.markdownlint-cache' }
      };

      expect(deadLinkDetails(await cachedLint(opts), 'notes.md')).toEqual([]);
      fs.writeFileSync('setup.md', targetText.replace('## Install the tools', '## Prepare the tools'));
      expect(deadLinkDetails(await cachedLint(opts), 'notes.md')).toHaveLength(1);
    });
  });

  describe('rule version hash', () => {
    test('test_should_store_hash_of_package_sources_and_versions', async () => {
      const filePath = path.join(projectDir, 'clean.md');
      await cachedLint({
        files: [filePath],
        customRules: rules,
        config: testConfig,
        markdownItFactory,
        cache: { enabled: true, location: cacheDir }
      });

      const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
      const { version } = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
      const fingerprint = lintCache.computeSourceFingerprint({
        sourceDir: path.join(packageRoot, 'src'),
        versions: [version, getVersion()]
      });

      const data = JSON.parse(fs.readFileSync(path.join(cacheDir, 'cache.json'), 'utf8'));
      expect(data.entries[filePath].ruleVersionHash).toBe(lintCache.computeRuleVersionHash(rules, fingerprint));
    });
  });
});
