// @ts-check

/**
 * Rule that detects broken internal links in Markdown files.
 * Validates that linked files exist and that heading anchors are valid.
 * 
 * PERFORMANCE CHARACTERISTICS:
 * - This rule performs synchronous file I/O operations which can become bottlenecks
 * - File existence checks and content reading scale O(n) with number of unique links
 * - Caching is implemented to minimize redundant file system operations within a lint run
 * - Cache is per-lint-run only (not persistent) due to markdownlint's design constraints
 */

import fs from 'fs';
import path from 'path';
import {
  validateStringArray,
  validateBoolean,
  validateString,
  validateEnum,
  validateConfig,
  logValidationErrors,
  createMarkdownlintLogger
} from './config-validation.js';

// Performance optimization: Cache for file existence and heading extraction
// These caches are shared across all rule invocations within a single lint run
const fileExistenceCache = new Map(); // filepath -> boolean
const headingCache = new Map(); // filepath -> string[] (anchors)
const contentCache = new Map(); // filepath -> string (file content)

/**
 * Convert a heading text to an anchor format used in GitHub-flavored markdown.
 * Follows GitHub's punctuation handling (strip, don't hyphenate) and retains
 * Unicode letters such as accented Latin characters, matching GitHub.
 * @param {string} heading - The heading text
 * @returns {string} The anchor-formatted heading
 */
function headingToAnchor(heading) {
  return heading
    .toLowerCase()
    .trim()
    // Remove HTML tags
    .replace(/<[^>]+>/g, '')
    // Remove markdown formatting. Underscores go only at a word's edge, where
    // they mark emphasis; GitHub keeps one inside a word ("run_data").
    .replace(/[*`[\]]/g, '')
    .replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, '')
    // Remove every character that is not a Unicode letter, number, mark,
    // underscore, whitespace, or hyphen. GitHub keeps accented Latin letters
    // (Di\u00e1taxis -> di\u00e1taxis) but strips punctuation rather than hyphenating it,
    // so "evals.json" becomes "evalsjson" and "don't" becomes "dont".
    .replace(/[^\p{L}\p{N}\p{M}_\s-]+/gu, '')
    // Drop non-space whitespace (tab, newline, form feed, carriage return),
    // which github-slugger removes with the rest of the C0 control range.
    .replace(/[^\S ]+/g, '')
    // Replace each remaining space with its own hyphen rather than collapsing
    // runs, matching github-slugger's `.replace(/ /g, '-')`. A heading like
    // "Theft \u2014 host hardening" loses the em dash but keeps both spaces
    // around it, so GitHub generates "theft--host-hardening". github-slugger
    // has no edge-trimming step, so "— Alpha —" keeps both hyphens: "-alpha-".
    .replace(/ /g, '-');
}

/**
 * Extract headings from a markdown file content.
 * Supports both ATX headings (# Heading) and Setext headings (underlined).
 * PERFORMANCE: This function is lightweight but called frequently.
 * Headings extraction results are cached at the file level.
 * @param {string} content - The markdown content
 * @returns {string[]} Array of heading anchors
 */
function extractHeadings(content) {
  const headings = [];
  const lines = content.split('\n');

  // Disambiguate repeated slugs the way github-slugger does: a repeat of
  // "repeat" becomes "repeat-1", then "repeat-2", skipping any suffix another
  // heading already produced. `occurrences` holds each base slug's last suffix.
  /** @type {Map<string, number>} */
  const occurrences = new Map();
  /** @param {string} headingText */
  const addHeading = (headingText) => {
    const baseSlug = headingToAnchor(headingText);
    let slug = baseSlug;
    while (occurrences.has(slug)) {
      const count = (occurrences.get(baseSlug) ?? 0) + 1;
      occurrences.set(baseSlug, count);
      slug = `${baseSlug}-${count}`;
    }
    occurrences.set(slug, 0);
    headings.push(slug);
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Match ATX headings (# Heading)
    const atxMatch = line.match(/^#{1,6}\s+(.+)/);
    if (atxMatch) {
      // Drop the optional closing sequence ("## Foo ##"): CommonMark treats a
      // run of "#" that follows a space or tab, or forms the whole content, as
      // syntax rather than heading text.
      const headingText = atxMatch[1].replace(/(^|[ \t])#+[ \t]*$/, '').trim();
      addHeading(headingText);
      continue;
    }

    // Match Setext headings (underlined with = or -)
    // Check if next line exists and is a setext underline
    if (i + 1 < lines.length) {
      const nextLine = lines[i + 1];
      const currentLineText = line.trim();

      // Setext H1: underlined with = (at least 3 characters)
      if (currentLineText && /^=+$/.test(nextLine.trim()) && nextLine.trim().length >= 3) {
        addHeading(currentLineText);
        continue;
      }

      // Setext H2: underlined with - (at least 3 characters)
      if (currentLineText && /^-+$/.test(nextLine.trim()) && nextLine.trim().length >= 3) {
        addHeading(currentLineText);
        continue;
      }
    }
  }

  return headings;
}

/**
 * Resolve a relative path from the current file.
 * @param {string} currentFile - Path to the current markdown file
 * @param {string} linkPath - The relative link path
 * @returns {string} Resolved absolute path
 */
function resolvePath(currentFile, linkPath) {
  const dir = path.dirname(currentFile);
  return path.resolve(dir, linkPath);
}

/**
 * Percent-decode a link path so URL-encoded destinations resolve against real
 * filenames on disk — e.g. "How%20to%20access.md" -> "How to access.md".
 * Returns the input unchanged when it carries a malformed escape (a bare "%"),
 * which decodeURIComponent rejects, so the link is still checked rather than
 * silently skipped.
 * @param {string} linkPath - The raw link path, before resolution
 * @returns {string} The decoded path, or the original on a malformed escape
 */
function decodeLinkPath(linkPath) {
  try {
    return decodeURIComponent(linkPath);
  } catch {
    return linkPath;
  }
}

// Cache resolved repo roots per starting directory to avoid repeated upward
// filesystem walks within a single lint run.
const repoRootCache = new Map(); // startDir -> string|null

/**
 * Detect the repository root by walking up from a starting directory until a
 * `.git` entry is found. Returns null when no marker is found before the
 * filesystem root.
 * @param {string} startDir - Directory to start searching from
 * @returns {string|null} Absolute path to the repo root, or null
 */
function detectRepoRoot(startDir) {
  if (repoRootCache.has(startDir)) {
    return repoRootCache.get(startDir);
  }

  let dir = startDir;
  let found = null;
  while (true) {
    if (fileExists(path.join(dir, '.git'))) {
      found = dir;
      break;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      break;
    }
    dir = parent;
  }

  repoRootCache.set(startDir, found);
  return found;
}

/**
 * Check if a file exists with caching for performance.
 * PERFORMANCE: Caches results to avoid redundant fs.statSync() calls.
 * @param {string} filePath - Path to check
 * @returns {boolean} True if file exists
 */
function fileExists(filePath) {
  // Check cache first to avoid redundant file system calls
  if (fileExistenceCache.has(filePath)) {
    return fileExistenceCache.get(filePath);
  }
  
  let exists;
  try {
    const stats = fs.statSync(filePath);
    exists = stats.isFile() || stats.isDirectory();
  } catch {
    exists = false;
  }
  
  // Cache the result for future checks within this lint run
  fileExistenceCache.set(filePath, exists);
  return exists;
}

/**
 * Get file content with caching for performance.
 * PERFORMANCE: Caches file content to avoid redundant fs.readFileSync() calls.
 * @param {string} filePath - Path to the file
 * @returns {string|null} File content or null if not readable
 */
function getFileContent(filePath) {
  // Check cache first to avoid redundant file reads
  if (contentCache.has(filePath)) {
    return contentCache.get(filePath);
  }
  
  let content;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch {
    content = null;
  }
  
  // Cache the content for future reads within this lint run
  contentCache.set(filePath, content);
  return content;
}

/**
 * Get headings from a file with caching for performance.
 * PERFORMANCE: Caches extracted headings to avoid redundant parsing.
 * @param {string} filePath - Path to the markdown file
 * @returns {string[]|null} Array of heading anchors or null if file not readable
 */
function getFileHeadings(filePath) {
  // Check cache first to avoid redundant extraction
  if (headingCache.has(filePath)) {
    return headingCache.get(filePath);
  }
  
  const content = getFileContent(filePath);
  if (content === null) {
    headingCache.set(filePath, null);
    return null;
  }
  
  const headings = extractHeadings(content);
  
  // Cache the headings for future checks within this lint run
  headingCache.set(filePath, headings);
  return headings;
}

/**
 * Check if a heading anchor exists in a file.
 * PERFORMANCE: Uses cached file content and heading extraction.
 * @param {string} filePath - Path to the markdown file
 * @param {string} anchor - The heading anchor to find
 * @returns {boolean} True if anchor exists
 */
function anchorExists(filePath, anchor) {
  const headings = getFileHeadings(filePath);
  // Slugs are lowercase; GitHub matches fragments case-insensitively.
  return headings ? headings.includes(anchor.toLowerCase()) : false;
}

/**
 * Check if a link target matches common placeholder patterns.
 * Used to avoid false positives for intentional placeholders in documentation templates.
 *
 * Matching strategy:
 * 1. Exact match (case-insensitive): "URL" matches "url", "URL", "Url"
 * 2. Path prefix match: "path/to/" matches "path/to/file.md"
 * 3. Word-boundary substring match: "TODO" matches "TODO.md", "project-TODO.md" but NOT "PHOTODOC.md"
 *
 * @param {string} target - Link target to check
 * @param {string[]} patterns - Array of placeholder patterns to match
 * @returns {boolean} True if target matches a placeholder pattern
 */
function isPlaceholder(target, patterns) {
  if (!target || !Array.isArray(patterns) || patterns.length === 0) {
    return false;
  }

  // Check each pattern
  for (const pattern of patterns) {
    // Skip non-string patterns (defensive programming - validation should catch this at config level)
    if (typeof pattern !== 'string') {
      continue;
    }

    // Exact match (case-insensitive for common keywords)
    if (target.toLowerCase() === pattern.toLowerCase()) {
      return true;
    }

    // Check if target starts with the pattern (for path patterns like "path/to/")
    if (pattern.endsWith('/') && target.startsWith(pattern)) {
      return true;
    }

    // Word-boundary substring match: check if pattern appears as a complete word/segment
    // This prevents "link" from matching "unlinked.md" or "TODO" from matching "PHOTODOC.md"
    // Uses word boundaries defined by: start/end of string, hyphens, underscores, dots, slashes
    const wordBoundaryPattern = new RegExp(
      `(^|[-_./])${escapeRegExp(pattern)}([-_./]|$)`,
      'i'
    );
    if (wordBoundaryPattern.test(target)) {
      return true;
    }
  }

  return false;
}

/**
 * Escape special regex characters in a string for use in RegExp constructor.
 * @param {string} string - String to escape
 * @returns {string} Escaped string safe for use in regex
 */
function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Read a resource destination's text from its micromark token, without the
 * angle brackets of a `<...>` destination and with backslash escapes resolved,
 * so `docs/a\(1\).md` becomes `docs/a(1).md`.
 * @param {import("markdownlint").MicromarkToken} destination - A `resourceDestination` token
 * @returns {string} The destination as written, or "" for an empty `<>`
 */
function destinationText(destination) {
  const wrapper = destination.children[0];
  const string = wrapper?.children.find((child) => child.type === 'resourceDestinationString');
  if (!string) {
    return '';
  }
  return string.children
    .map((child) => child.type === 'characterEscape' ? child.text.slice(1) : child.text)
    .join('');
}

/**
 * Collect every inline link and image that has a resource destination, in
 * document order. Reference-style links carry no destination and are skipped.
 * micromark already leaves out code spans and code blocks, and keeps a link's
 * title in its own token, so the destination is never mixed with either.
 * @param {import("markdownlint").MicromarkToken[]} tokens - Document tokens
 * @returns {{ token: import("markdownlint").MicromarkToken, url: string }[]} Links and their destinations
 */
function collectLinks(tokens) {
  /** @type {{ token: import("markdownlint").MicromarkToken, url: string }[]} */
  const links = [];
  /** @param {import("markdownlint").MicromarkToken[]} list */
  const walk = (list) => {
    for (const token of list) {
      if (token.type === 'link' || token.type === 'image') {
        const resource = token.children.find((child) => child.type === 'resource');
        const destination = resource?.children.find((child) => child.type === 'resourceDestination');
        if (destination) {
          links.push({ token, url: destinationText(destination) });
        }
      }
      // markdownlint re-parses an HTML block's content into children, but
      // GitHub renders that content as raw HTML, so a link there is not a link.
      if (token.type !== 'htmlFlow') {
        walk(token.children || []);
      }
    }
  };
  walk(tokens);
  return links;
}

/**
 * Main rule implementation.
 * @param {import("markdownlint").RuleParams} params - Parsed Markdown input
 * @param {import("markdownlint").RuleOnError} onError - Callback to report violations
 */
function noDeadInternalLinks(params, onError) {
  if (!params || !params.lines || typeof onError !== 'function') {
    return;
  }

  // Support both nested config (from .markdownlint-cli2.jsonc) and direct config (from lint API)
  const config = params.config?.['no-dead-internal-links'] || params.config?.DL001 || params.config || {};

  // Validate configuration
  const configSchema = {
    ignoredPaths: validateStringArray,
    checkAnchors: validateBoolean,
    allowedExtensions: validateStringArray,
    allowPlaceholders: validateBoolean,
    placeholderPatterns: validateStringArray,
    linkBase: validateEnum(['file', 'root']),
    repoRoot: validateString
  };

  const validationResult = validateConfig(config, configSchema, 'no-dead-internal-links');
  if (!validationResult.isValid) {
    const logger = createMarkdownlintLogger(onError, 'no-dead-internal-links');
    logValidationErrors('no-dead-internal-links', validationResult.errors, logger);
    // Continue execution with default values to prevent crashes
  }

  // Extract configuration with defaults
  const ignoredPaths = Array.isArray(config.ignoredPaths) ? config.ignoredPaths : [];
  const checkAnchors = typeof config.checkAnchors === 'boolean' ? config.checkAnchors : true;
  const allowedExtensions = Array.isArray(config.allowedExtensions) ? config.allowedExtensions : ['.md', '.markdown'];
  const allowPlaceholders = typeof config.allowPlaceholders === 'boolean' ? config.allowPlaceholders : true;
  const linkBase = config.linkBase === 'root' ? 'root' : 'file';
  const configuredRepoRoot = typeof config.repoRoot === 'string' && config.repoRoot.trim() !== ''
    ? config.repoRoot
    : null;
  const placeholderPatterns = Array.isArray(config.placeholderPatterns)
    ? config.placeholderPatterns
    : [
      // Common placeholder keywords
      'URL', 'url', 'link', 'Link', 'PLACEHOLDER', 'TODO', 'XXX', 'TBD',
      // Template path patterns
      'path/to/', 'example.com', 'your-', 'my-',
      // Workflow/task template patterns
      'workflow', 'task-a', 'task-b', 'task-c',
      // Documentation template patterns
      'filename', 'file-name', 'your-file', 'example-file'
    ];

  const lines = params.lines;
  const currentFile = params.name || '';
  
  // Skip if we don't have a valid file path
  if (!currentFile || currentFile.includes('<stdin>')) {
    return;
  }

  // When linkBase is "root", resolve non-anchor links from the repo root
  // (explicitly configured, or auto-detected by walking up for a .git marker)
  // rather than from the current file's directory. Falls back to file-relative
  // resolution when no root can be determined.
  let linkBaseDir = null;
  if (linkBase === 'root') {
    linkBaseDir = configuredRepoRoot
      ? path.resolve(configuredRepoRoot)
      : detectRepoRoot(path.dirname(currentFile));
  }

  // PERFORMANCE: Pre-extract current file headings once for same-page anchor validation
  // This avoids re-parsing the current file content for every same-page anchor check
  const currentFileContent = params.lines.join('\n');
  const currentFileHeadings = extractHeadings(currentFileContent);

  for (const { token, url: linkUrl } of collectLinks(params.parsers?.micromark?.tokens || [])) {
    const lineNumber = token.startLine;
    const columnStart = token.startColumn;
    // A link that wraps onto later lines is reported to the end of its first line.
    const rangeEnd = token.endLine === token.startLine
      ? token.endColumn
      : lines[token.startLine - 1].length + 1;

    // Skip external links (http://, https://, mailto:, etc.)
    if (/^[a-z]+:/.test(linkUrl)) {
      continue;
    }
    
    // Skip links that start with # (same-page anchors)
    if (linkUrl.startsWith('#')) {
      // Validate these against current file's headings if configured
      // PERFORMANCE: Uses pre-extracted currentFileHeadings to avoid repeated parsing
      if (checkAnchors) {
        const anchor = linkUrl.substring(1);
        if (anchor && currentFile) {
          // Slugs are lowercase; GitHub matches fragments case-insensitively.
          if (!currentFileHeadings.includes(anchor.toLowerCase())) {
            onError({
              lineNumber,
              detail: `Heading anchor "#${anchor}" not found in current file`,
              context: token.text,
              range: [columnStart, rangeEnd - columnStart]
            });
          }
        }
      }
      continue;
    }
    
    // Parse the link URL to separate file path and anchor, drop a query string
    // such as "?plain=1", then percent-decode the path so URL-encoded spaces
    // and other escapes resolve to real files.
    const [pathAndQuery, anchor] = linkUrl.split('#');
    const filePath = decodeLinkPath(pathAndQuery.split('?')[0]);

    if (filePath) {
      // Check if this path should be ignored
      if (ignoredPaths.some(ignored => filePath.includes(ignored))) {
        continue;
      }

      // Skip placeholder patterns if configured
      if (allowPlaceholders && isPlaceholder(filePath, placeholderPatterns)) {
        continue;
      }

      // Resolve the relative path. Under linkBase "root", non-absolute links
      // resolve from the repo root; otherwise from the current file's dir.
      const resolvedPath = linkBaseDir && !path.isAbsolute(filePath)
        ? path.resolve(linkBaseDir, filePath)
        : resolvePath(currentFile, filePath);
      
      // Check if it's a directory link (ends with /)
      const isDirectory = filePath.endsWith('/');
      
      // PERFORMANCE: File existence checks are now cached to avoid redundant fs.statSync calls
      // For directories, check if the directory exists
      // For files, check if the file exists (try with and without .md extension)
      let exists;

      if (isDirectory) {
        exists = fileExists(resolvedPath);
      } else {
        exists = fileExists(resolvedPath);
        
        // If not found and doesn't have extension, try with allowed extensions
        // PERFORMANCE: Extension checking uses cached fileExists results
        if (!exists && !path.extname(filePath)) {
          for (const ext of allowedExtensions) {
            if (fileExists(resolvedPath + ext)) {
              exists = true;
              break;
            }
          }
        }
      }
      
      if (!exists) {
        onError({
          lineNumber,
          detail: `Link target "${filePath}" does not exist`,
          context: token.text,
          range: [columnStart, rangeEnd - columnStart]
        });
      } else if (anchor && checkAnchors) {
        // If file exists and there's an anchor, validate the anchor
        // PERFORMANCE: Anchor validation uses cached file content and heading extraction
        let targetFile = resolvedPath;
        if (!path.extname(filePath)) {
          // Try to find the file with an allowed extension
          for (const ext of allowedExtensions) {
            if (fileExists(resolvedPath + ext)) {
              targetFile = resolvedPath + ext;
              break;
            }
          }
        }
        
        if (!anchorExists(targetFile, anchor)) {
          onError({
            lineNumber,
            detail: `Heading anchor "#${anchor}" not found in "${filePath}"`,
            context: token.text,
            range: [columnStart, rangeEnd - columnStart]
          });
        }
      }
    }
  }
}

/**
 * Clear performance caches between lint runs.
 *
 * Call this before each lint pass in watch mode to prevent stale-cache false
 * negatives: if a linked file is deleted between runs, the cached "exists"
 * result would otherwise suppress the broken-link error.
 *
 * Single-shot `lint()` calls (non-watch) do not need to call this; the
 * caches are populated fresh at process start and benefit all files in the
 * same run.
 *
 * @example
 * // watch-mode integration
 * import noDeadInternalLinks, { clearCaches } from './no-dead-internal-links.js';
 * watcher.on('change', async () => {
 *   clearCaches(); // invalidate before each pass
 *   await lint({ ... });
 * });
 */
export function clearCaches() {
  fileExistenceCache.clear();
  headingCache.clear();
  contentCache.clear();
  repoRootCache.clear();
}

/**
 * Get cache statistics for performance monitoring.
 * @returns {Object} Cache size information
 * @private
 */
function getCacheStats() {
  return {
    fileExistenceCache: fileExistenceCache.size,
    headingCache: headingCache.size,
    contentCache: contentCache.size
  };
}

// Export the rule
export default {
  names: ['no-dead-internal-links', 'DL001'],
  description: 'Detects broken internal links to files or headings. Uses caching for performance with large projects.',
  tags: ['links', 'validation', 'performance'],
  parser: 'micromark',
  function: noDeadInternalLinks,
  fixable: false
};

// Re-export for test compatibility; prefer the named export `clearCaches` in new code
export const _forTesting = {
  clearCaches,
  getCacheStats,
  headingToAnchor
};