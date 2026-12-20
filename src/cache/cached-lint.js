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
  hashContent,
  hashConfig,
  computeRuleVersionHash,
  computeSourceFingerprint,
  readDependencyState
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
 * Check that every linked file is still in the state recorded with an entry.
 * An entry without recorded states predates this check and never matches.
 * @param {import('./lint-cache.js').CacheEntry} entry
 * @param {(filePath: string) => string} currentState - Current state of a linked file
 * @returns {boolean}
 */
function dependenciesUnchanged(entry, currentState) {
  const recorded = entry.dependencyStates;
  if (!recorded || typeof recorded !== 'object') {
    return false;
  }
  return Object.entries(recorded).every(([dependency, state]) => currentState(dependency) === state);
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

  // Linked-file states, read once per run and shared by every entry.
  /** @type {Map<string, string>} */
  const dependencyStates = new Map();
  /** @param {string} dependency */
  const currentState = (dependency) => {
    if (!dependencyStates.has(dependency)) {
      dependencyStates.set(dependency, readDependencyState(dependency));
    }
    return /** @type {string} */ (dependencyStates.get(dependency));
  };

  // Separate files into cached (hit) and uncached (miss). Entries are keyed by
  // absolute path; results stay keyed by the path the caller passed.
  const cachedResults = {};
  const filesToLint = [];
  /** @type {Map<string, { contentHash: string, dependencyStates: Object<string, string> }>} */
  const pendingEntries = new Map();

  for (const filePath of files) {
    const absolutePath = path.resolve(filePath);
    let content;
    try {
      content = fs.readFileSync(filePath, 'utf8');
    } catch {
      // File cannot be read — let markdownlint handle the error
      filesToLint.push(filePath);
      continue;
    }
    const contentHashValue = hashContent(content);
    const entry = store.get(absolutePath);

    if (
      entry &&
      store.isValid(absolutePath, contentHashValue, ruleVersionHash, configHashValue) &&
      dependenciesUnchanged(entry, currentState)
    ) {
      // Cache hit — use stored results
      cachedResults[filePath] = entry.results;
      continue;
    }

    // Cache miss — needs linting. Record the linked files' states now, before
    // the lint reads them, so a change made during the lint shows up as a
    // mismatch on the next run rather than hiding behind a fresh-looking entry.
    filesToLint.push(filePath);
    /** @type {Object<string, string>} */
    const states = {};
    for (const dependency of extractDependencies(content, absolutePath)) {
      states[dependency] = currentState(dependency);
    }
    pendingEntries.set(filePath, { contentHash: contentHashValue, dependencyStates: states });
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

  // Update cache with fresh results, using the hashes read before the lint
  for (const [filePath, pending] of pendingEntries) {
    store.set(path.resolve(filePath), {
      contentHash: pending.contentHash,
      ruleVersionHash,
      configHash: configHashValue,
      results: freshResults[filePath] || [],
      dependencyStates: pending.dependencyStates,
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
