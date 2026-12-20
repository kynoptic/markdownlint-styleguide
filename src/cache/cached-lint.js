// @ts-check

/**
 * Cached lint wrapper for markdownlint.
 * Wraps the markdownlint lint() API with file-level caching to skip
 * unchanged files on subsequent runs.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getVersion } from 'markdownlint';
import { lint } from 'markdownlint/promise';
import {
  CacheStore,
  hashFile,
  hashConfig,
  computeRuleVersionHash,
  computeSourceFingerprint
} from './lint-cache.js';
import { extractDependencies } from './dependency-tracker.js';

const PACKAGE_ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** @type {string | null} */
let packageFingerprint = null;

/**
 * Fingerprint of this package's code: every file under `src/` (the rules and
 * every module they import) plus the package and markdownlint versions.
 * Computed once per process.
 * @returns {string}
 */
function getPackageFingerprint() {
  if (packageFingerprint === null) {
    const { version } = JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, 'package.json'), 'utf8'));
    packageFingerprint = computeSourceFingerprint({
      sourceDir: path.join(PACKAGE_ROOT, 'src'),
      versions: [version, getVersion()]
    });
  }
  return packageFingerprint;
}

/**
 * @typedef {Object} CacheOptions
 * @property {boolean} enabled - Whether caching is enabled
 * @property {string} [location] - Cache directory path (default: .markdownlint-cache/)
 */

/**
 * @typedef {Object} CachedLintOptions
 * @property {string[]} files - Array of file paths to lint
 * @property {Array} [customRules] - Custom markdownlint rules
 * @property {Object} [config] - Markdownlint configuration
 * @property {CacheOptions} cache - Cache configuration
 * @property {number} [resultVersion] - Markdownlint result version (default: 3)
 * @property {Function} [markdownItFactory] - Factory for markdown-it instances (required when rules use markdown-it parser)
 */

/**
 * Lint markdown files with file-level caching.
 * On first run, performs full lint and stores results.
 * On subsequent runs, skips files whose content, rules, and config are unchanged.
 * Falls back to full lint on any cache error.
 *
 * @param {CachedLintOptions} options
 * @returns {Promise<Object>} Lint results keyed by file path
 */
export async function cachedLint(options) {
  const { files, customRules = [], config = {}, cache, resultVersion = 3, markdownItFactory } = options;

  /** Build base lint options (shared between cached and uncached paths) */
  const baseLintOpts = { customRules, config, resultVersion };
  if (markdownItFactory) {
    baseLintOpts.markdownItFactory = markdownItFactory;
  }

  // If caching is disabled, do a straight-through lint
  if (!cache || !cache.enabled) {
    return lint({ ...baseLintOpts, files });
  }

  const cacheLocation = cache.location || '.markdownlint-cache';
  const store = new CacheStore(cacheLocation);

  // Load cache — falls back to empty on error
  try {
    store.load();
  } catch {
    // Corrupt cache — proceed with empty store
  }

  let ruleVersionHash;
  try {
    ruleVersionHash = computeRuleVersionHash(customRules, getPackageFingerprint());
  } catch {
    // Package sources unreadable: no safe rule-set hash, so skip the cache.
    return lint({ ...baseLintOpts, files });
  }
  const configHashValue = hashConfig(config);

  // Separate files into cached (hit) and uncached (miss)
  const cachedResults = {};
  const filesToLint = [];
  const changedFiles = [];

  for (const filePath of files) {
    const contentHashValue = hashFile(filePath);
    if (contentHashValue === null) {
      // File cannot be read — let markdownlint handle the error
      filesToLint.push(filePath);
      continue;
    }

    if (store.isValid(filePath, contentHashValue, ruleVersionHash, configHashValue)) {
      // Cache hit — use stored results
      cachedResults[filePath] = store.get(filePath).results;
    } else {
      // Cache miss — needs linting
      filesToLint.push(filePath);
      changedFiles.push(filePath);
    }
  }

  // Invalidate dependents of changed files
  for (const changedFile of changedFiles) {
    const invalidated = store.invalidateDependents(changedFile);
    for (const inv of invalidated) {
      // If the invalidated file was in our cached results, move it to lint queue
      if (cachedResults[inv] !== undefined) {
        delete cachedResults[inv];
        if (!filesToLint.includes(inv)) {
          filesToLint.push(inv);
        }
      }
    }
  }

  // Lint uncached files
  let freshResults = {};
  if (filesToLint.length > 0) {
    try {
      freshResults = await lint({ ...baseLintOpts, files: filesToLint });
    } catch (error) {
      // If lint fails, fall back to full lint without cache
      return lint({ ...baseLintOpts, files });
    }
  }

  // Update cache with fresh results
  for (const filePath of filesToLint) {
    const contentHashValue = hashFile(filePath);
    if (contentHashValue === null) {
      continue;
    }

    // Extract dependencies for cross-file invalidation
    let dependencies = [];
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      dependencies = extractDependencies(content, filePath);
    } catch {
      // Can't read file for dependency extraction — skip
    }

    store.set(filePath, {
      contentHash: contentHashValue,
      ruleVersionHash,
      configHash: configHashValue,
      results: freshResults[filePath] || [],
      dependencies,
      timestamp: Date.now()
    });
  }

  // Persist cache to disk
  try {
    store.save();
  } catch {
    // Cache write failure is non-fatal
  }

  // Merge cached and fresh results
  const allResults = { ...cachedResults };
  for (const filePath of filesToLint) {
    allResults[filePath] = freshResults[filePath] || [];
  }

  return allResults;
}
