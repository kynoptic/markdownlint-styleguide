/**
 * @fileoverview Rule to enforce that URLs are always wrapped in a proper Markdown link.
 * @author
 */

import {
  validateStringArray,
  validateConfig,
  validateAutofixSafetyOption,
  logValidationErrors,
  createMarkdownlintLogger
} from './config-validation.js';
import { createSafeFixInfo, resolveAutofixSafetyConfig } from './autofix-safety.js';

/**
 * @typedef {import("markdownlint").Rule} Rule
 * @typedef {import("markdownlint").RuleParams} RuleParams
 * @typedef {import("markdownlint").RuleOnError} RuleOnError
 */

/**
 * Regex that matches bare URLs: http://, https://, or www. patterns.
 *
 * Matches from the protocol/www prefix through non-whitespace characters.
 * Trailing punctuation is stripped in post-processing by
 * {@link trimTrailingPunctuation}.
 *
 * Negative lookbehinds:
 * - `(?<!<)` — skip autolinks: <https://...>
 * - `(?<!\]\()` — skip link destinations: [text](https://...)
 * - `(?<![\w/])` — never start inside a word or a longer address, so the
 *   `www.` of `https://www.example.com` is not matched on its own when the
 *   parser leaves the address outside any link, as in a span it reads as math
 */
const BARE_URL_RE =
  /(?<!<)(?<!\]\()(?<![\w/])(?:https?:\/\/|www\.)\S+/g;

/**
 * Micromark token types whose text is not prose: code, HTML, links and their
 * text, autolinks, and reference definitions. A URL inside one is never bare,
 * and wrapping it would corrupt the construct. A table's cell divider is
 * listed so a URL written directly before a `|` ends at the cell.
 */
const NON_PROSE_TOKEN_TYPES = new Set([
  'codeFenced',
  'codeIndented',
  'codeText',
  'htmlFlow',
  'htmlText',
  'link',
  'image',
  'autolink',
  'definition',
  'tableCellDivider'
]);

/**
 * Collect, per line, the column ranges covered by non-prose tokens.
 *
 * A token spanning several lines, such as a code span that wraps or an HTML
 * block, covers the rest of its first line, every middle line, and the start
 * of its last line. The text between an inline `<a ...>` tag and the next
 * `</a>` among its siblings is link text, so it is covered too.
 *
 * @param {Array<{type: string, startLine: number, startColumn: number, endLine: number, endColumn: number, children: Array<any>}>} tokens
 *   Micromark tokens from `params.parsers.micromark.tokens`.
 * @param {number} lineCount - Number of lines in the document.
 * @returns {Array<Array<[number, number]>>} Zero-based `[start, end)` ranges per line.
 */
function nonProseRanges(tokens, lineCount) {
  const ranges = Array.from({ length: lineCount }, () => /** @type {Array<[number, number]>} */ ([]));
  const cover = (startLine, startColumn, endLine, endColumn) => {
    for (let ln = startLine; ln <= endLine && ln <= lineCount; ln++) {
      const start = ln === startLine ? startColumn - 1 : 0;
      const end = ln === endLine ? endColumn - 1 : Infinity;
      ranges[ln - 1].push([start, end]);
    }
  };
  const visit = (list) => {
    let anchorOpen = null;
    for (const token of list) {
      if (!NON_PROSE_TOKEN_TYPES.has(token.type)) {
        visit(token.children);
        continue;
      }
      cover(token.startLine, token.startColumn, token.endLine, token.endColumn);
      if (token.type !== 'htmlText') continue;
      if (/^<a[\s>]/i.test(token.text)) {
        anchorOpen = anchorOpen || token;
      } else if (anchorOpen && /^<\/a\s*>/i.test(token.text)) {
        cover(anchorOpen.endLine, anchorOpen.endColumn, token.startLine, token.startColumn);
        anchorOpen = null;
      }
    }
  };
  visit(tokens);
  return ranges;
}

/**
 * Check whether a column falls inside any of the given ranges.
 *
 * @param {Array<[number, number]>} ranges - `[start, end)` ranges.
 * @param {number} col - Zero-based column to test.
 * @returns {boolean}
 */
function inRanges(ranges, col) {
  return ranges.some(([start, end]) => col >= start && col < end);
}

/**
 * Strip trailing punctuation from a URL match so we don't include sentence-
 * ending characters that are not part of the URL.
 *
 * Handles:
 * - Trailing `.`, `,`, `!`, `?`, `;`, `:` — sentence punctuation
 * - Trailing `)` only when it has no matching `(` inside the URL
 *   (balanced parens like Wikipedia URLs stay intact)
 * - Trailing `>`, `"`, `'` — markup characters
 *
 * Iterates until no more trimming is possible so that combined trailing chars
 * like `.).` are fully stripped.
 *
 * @param {string} url - Raw URL string from the regex match.
 * @returns {string} URL with trailing punctuation removed.
 */
function trimTrailingPunctuation(url) {
  let prev;
  do {
    prev = url;
    // Strip trailing sentence punctuation and unmatched closing brackets.
    url = url.replace(/[.,!?;:<>"']+$/, '');
    // Strip a trailing `)` only if there is no unmatched `(` inside the URL.
    if (url.endsWith(')')) {
      const opens = (url.match(/\(/g) || []).length;
      const closes = (url.match(/\)/g) || []).length;
      if (closes > opens) {
        url = url.slice(0, -1);
      }
    }
  } while (url !== prev);
  return url;
}

/** @type {Rule} */
export default {
  names: ["no-bare-url", "BU001"],
  description: "Bare URL used. Surround with < and >.",
  tags: ["links", "url"],
  parser: "micromark",
  information: new URL("https://github.com/davidanson/markdownlint/blob/main/doc/md034.md"),
  function:
    /**
     * @param {RuleParams} params
     * @param {RuleOnError} onError
     */
    function rule(params, onError) {
      // params.config is already scoped to this rule by markdownlint.
      // When the top-level config is { "no-bare-url": true }, params.config is
      // true (boolean); when it is { "no-bare-url": { allowedDomains: [...] } },
      // params.config is { allowedDomains: [...] }.
      const config = (params.config && typeof params.config === 'object') ? params.config : {};

      // Validate configuration
      const configSchema = {
        allowedDomains: validateStringArray,
        autofixSafety: validateAutofixSafetyOption
      };

      const validationResult = validateConfig(config, configSchema, 'no-bare-url');
      if (!validationResult.isValid) {
        const logger = createMarkdownlintLogger(onError, 'no-bare-url');
        logValidationErrors('no-bare-url', validationResult.errors, logger);
        // Continue execution with default values to prevent crashes
      }

      // Extract configuration with defaults
      const allowedDomains = Array.isArray(config.allowedDomains) ? config.allowedDomains : [];
      const safetyConfig = resolveAutofixSafetyConfig(config.autofixSafety, validationResult.errors);

      const lines = params.lines;
      const excluded = nonProseRanges(params.parsers.micromark.tokens, lines.length);

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineExcluded = excluded[i];

        // Scan for bare URL matches using the regex.
        BARE_URL_RE.lastIndex = 0;
        let match;
        while ((match = BARE_URL_RE.exec(line)) !== null) {
          const urlStart = match.index;

          // Skip a URL that starts inside code, HTML, a link, or an autolink.
          if (inRanges(lineExcluded, urlStart)) continue;

          // End the URL where the next non-prose span begins, so an HTML tag
          // or code span written directly after it stays outside the fix.
          let urlEnd = urlStart + match[0].length;
          for (const [start] of lineExcluded) {
            if (start > urlStart && start < urlEnd) urlEnd = start;
          }

          // Strip trailing punctuation that slipped through the regex.
          const url = trimTrailingPunctuation(line.slice(urlStart, urlEnd));

          // If stripping left nothing meaningful, skip.
          if (!url || url.length < 4) continue;

          // Apply allowedDomains filter.
          if (allowedDomains.length > 0) {
            try {
              const urlObj = new URL(url.startsWith('www.') ? `https://${url}` : url);
              if (allowedDomains.includes(urlObj.hostname)) continue;
            } catch (_e) {
              // If we can't parse, proceed to flag it.
            }
          }

          // Build autofix: replace the bare URL with <url>.
          const editColumn = urlStart + 1; // 1-based
          const basicFixInfo = {
            editColumn,
            deleteCount: url.length,
            insertText: `<${url}>`
          };
          const safeFixInfo = createSafeFixInfo(
            basicFixInfo,
            'no-bare-url',
            url,
            basicFixInfo.insertText,
            { line, file: params.name, lineNumber: i + 1 },
            safetyConfig
          );

          onError({
            lineNumber: i + 1,
            detail: 'Bare URL used.',
            context: url,
            fixInfo: safeFixInfo
          });
        }
      }
    },
};
