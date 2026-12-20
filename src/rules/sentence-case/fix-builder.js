// @ts-check

/**
 * Fix builder module for sentence-case-heading rule.
 * Handles generation of auto-fix transformations.
 */

import { createSafeFixInfo } from '../autofix-safety.js';
import { isAllCapsHeading, prepareTextForValidation, stripLeadingSymbols } from './case-classifier.js';
import { escapeRegExp } from '../shared-utils.js';
import { contextualAllCapsTerms, lookupTerm } from '../shared-constants.js';
import { exemptCodeTokens, isProtectedToken, splitTokenAffixes } from './word-validators.js';

/**
 * Separators after which the heading checker, validateSubsequentWords, accepts
 * a capitalized word, as in `## Priority 1: Critical fixes` or
 * `## ADR 7 — Email template`. The checker looks only at the first occurrence
 * of each in the raw text, including one inside a code span, link, emphasis,
 * or quote. The bold-text checker has no such allowance.
 */
const CAPITALIZING_SEPARATORS = [':', '—', '–', '&'];

/**
 * Reports where a separator first occurs in one word of the placeholder text:
 * in the word itself, or hidden inside a preserved segment that comes first.
 *
 * @param {string} word A whitespace-delimited word that may hold placeholders.
 * @param {string} separator The separator to look for.
 * @param {string[]} preserved The original text of each placeholder.
 * @returns {'visible'|'hidden'|null} Where the first occurrence is, or null if absent.
 */
function firstSeparatorPlacement(word, separator, preserved) {
  for (const part of word.split(/(__P_\d+__)/)) {
    const placeholder = /^__P_(\d+)__$/.exec(part);
    if (placeholder) {
      if ((preserved[Number(placeholder[1])] || '').includes(separator)) {
        return 'hidden';
      }
    } else if (part.includes(separator)) {
      return 'visible';
    }
  }
  return null;
}

/**
 * Finds the word positions the heading checker lets stay capitalized: the word
 * right after the first occurrence of each separator, when that occurrence ends
 * its word. When the first occurrence is hidden in a preserved segment, the
 * checker's follower is inside that segment, so no word is freed. A separator in
 * the middle of a word (`Foo:Bar`) frees nothing here, although the checker
 * accepts the word after it; that allowance is not mirrored.
 *
 * @param {string[]} words The whitespace-delimited words of the span.
 * @param {string[]} preserved The original text of each placeholder.
 * @returns {Set<number>} Indices of words that may keep a leading capital.
 */
function capitalizedFollowerIndices(words, preserved) {
  const followers = new Set();
  for (const separator of CAPITALIZING_SEPARATORS) {
    for (let index = 0; index < words.length; index++) {
      const placement = firstSeparatorPlacement(words[index], separator, preserved);
      if (placement === null) {
        continue;
      }
      if (placement === 'visible' && words[index].endsWith(separator) && index + 1 < words.length) {
        followers.add(index + 1);
      }
      break;
    }
  }
  return followers;
}

/**
 * Matches any internal bookkeeping token that must never reach a document: the
 * fix builder's own `__P_<n>__` placeholder in either casing, and the
 * `__PRESERVED_<n>__` form used by shared-heuristics.js. A placeholder landing
 * inside a larger token is lowercased with its host word, and the case-sensitive
 * restore step then misses it (#343); this pattern is what catches the resulting
 * text before it can be offered as a fix.
 */
const INTERNAL_TOKEN_PATTERN = /__P_\d+__|__PRESERVED_\d+__/i;

/**
 * Rejects a candidate fix that would corrupt the document, so a casing path that
 * mangles an exempt identifier or leaks a placeholder degrades to "no autofix
 * offered" instead of "document corrupted" (#342, #343). This withholding is the
 * whole safety mechanism: nothing here repairs a bad candidate.
 *
 * A fix is corrupting when it carries an internal marker, or when any protected
 * token's slot in the result holds something other than one of that token's
 * allowed replacements — the token verbatim, or the casing the configuration
 * forces on it. Comparing by position rather than by substring means a fix that
 * moves, duplicates or absorbs a protected token is caught too.
 *
 * @param {string} originalText The text the fix would replace.
 * @param {string} fixedText The replacement text.
 * @param {Object} specialCasedTerms Map of lowercase terms to their proper casing.
 * @param {boolean} [allCapsSpan=false] True when the span is all caps as a whole,
 *   which turns off the acronym-shape protection so its words can be fixed.
 * @returns {boolean} True when the fix must be discarded.
 */
function isCorruptingFix(originalText, fixedText, specialCasedTerms, allCapsSpan = false) {
  if (INTERNAL_TOKEN_PATTERN.test(fixedText)) {
    return true;
  }

  const protectedTokens = exemptCodeTokens(originalText, specialCasedTerms, {
    protectAcronymShapes: !allCapsSpan
  });
  if (protectedTokens.length === 0) {
    return false;
  }

  // Positions are only comparable while the fix is a token-for-token rewrite, so
  // a fix that changed the token count has moved, duplicated or absorbed
  // something and is rejected without inspecting positions.
  const originalTokens = originalText.split(/\s+/).filter(Boolean);
  const fixedTokens = fixedText.split(/\s+/).filter(Boolean);
  if (fixedTokens.length !== originalTokens.length) {
    return true;
  }

  return protectedTokens.some(({ allowed, index }) => !allowed.includes(fixedTokens[index]));
}

/**
 * Decides whether a span is all caps as a whole, with the same call its
 * validator makes: a heading passes its cleaned text to isAllCapsHeading, and
 * bold text does not (#343).
 *
 * @param {string} text The heading or bold span.
 * @param {boolean} isHeading True for a heading, false for bold text.
 * @returns {boolean} True when the validator treats the span as all caps.
 */
function isAllCapsSpan(text, isHeading) {
  const prepared = prepareTextForValidation(text);
  if (!prepared) {
    return false;
  }
  return isHeading ?
    isAllCapsHeading(prepared.words, prepared.cleanedText) :
    isAllCapsHeading(prepared.words);
}

/**
 * Converts a string to sentence case, respecting preserved segments and multi-word special terms.
 *
 * Each word is first checked with isProtectedToken, the same predicate the fix
 * guard reads. A protected word keeps its casing, or takes the casing a forcing
 * term configures, and the rest of the span is still sentence-cased, so one
 * protected word no longer costs the whole line its fix.
 *
 * @param {string} text - The text to convert
 * @param {Record<string, string>} specialCasedTerms - Map of lowercase terms to their proper casing
 * @param {Record<string, unknown>} [ambiguousTerms={}] - Map of terms that should preserve their original casing
 * @param {{isHeading?: boolean}} [options] - Set isHeading to false for bold text, which
 *   decides whether the span counts as all caps the way its validator does
 * @returns {string | null} The fixed text, or null if no change is needed or no
 *   placeholder-safe fix can be built
 */
export function toSentenceCase(text, specialCasedTerms, ambiguousTerms = {}, options = {}) {
  const protectAcronymShapes = !isAllCapsSpan(text, options.isHeading !== false);
  // Strip emoji prefix before processing, re-prepend after
  const stripped = stripLeadingSymbols(text);
  const emojiPrefix = stripped !== text ? text.slice(0, text.indexOf(stripped)) : '';
  const textToProcess = stripped;

  /** @type {string[]} */
  const preserved = [];
  // Preserve markup, code, links, versions, dates, bold, italic, and quoted text
  // An underscore delimiter counts as emphasis only outside a word, matching
  // preserveSegments in shared-heuristics.js: `This_is_a_sentence` is one plain
  // token, not a word wrapped around an italic `_is_` (#343).
  const preservedSegmentsRegex = /`[^`]+`|\[[^\]]+\]\([^)]+\)|\[[^\]]+\]|\b(v?\d+\.\d+(?:\.\d+)?(?:-[a-zA-Z0-9.]+)?)\b|\b(\d{4}-\d{2}-\d{2})\b|\*\*.*?\*\*|(?<![\p{L}\p{N}_])__.*?__(?![\p{L}\p{N}_])|\*.*?\*|(?<![\p{L}\p{N}_])_.*?_(?![\p{L}\p{N}_])|"[^"]+"|(?<!\w)'[^']+'/gu;

  let processed = textToProcess.replace(preservedSegmentsRegex, (m) => {
    preserved.push(m);
    return `__P_${preserved.length - 1}__`;
  });

  // Handle multi-word special terms BEFORE word-by-word processing
  // Replace multi-word phrases with placeholders to preserve them through word processing
  for (const [phraseLower, phraseCorrect] of Object.entries(specialCasedTerms)) {
    if (!phraseLower.includes(' ')) {
      continue; // Skip single-word terms, they'll be handled in word loop
    }

    // Case-insensitive regex to find the phrase
    const regex = new RegExp(`\\b${escapeRegExp(phraseLower)}\\b`, 'gi');
    processed = processed.replace(regex, () => {
      // Preserve the correctly-cased phrase
      preserved.push(phraseCorrect);
      return `__P_${preserved.length - 1}__`;
    });
  }

  const words = processed.split(/\s+/).filter(Boolean);
  const firstWordIndex = words.findIndex((w) => !w.startsWith('__P_'));

  if (firstWordIndex === -1) {
    return null;
  }

  // Only the heading checker accepts a capitalized word after a separator.
  const capitalizedFollowers = options.isHeading === false ?
    new Set() :
    capitalizedFollowerIndices(words, preserved);

  let firstVisibleWordCased = false;
  const fixedWords = words.map((w, index) => {
    if (w.startsWith('__P_')) {
      // Multi-word special terms (like "Agent Skills") count as having the first word
      // so subsequent words should be lowercase
      firstVisibleWordCased = true;
      return w;
    }

    // Separate surrounding punctuation (e.g. "(PARA)", "Storj)") so the bare
    // word still matches the casing dictionary, which is keyed on the word
    // alone. Without this, "(PARA)" keys on "(para)", misses, and is
    // lowercased even though validation (which strips punctuation) passes. (#290)
    const { lead, core, trail } = splitTokenAffixes(w);
    const lowerCore = core.toLowerCase();

    // A protected word may become only what the guard allows: itself, or the
    // casing a forcing term configures. An allowed-both-ways term keeps the
    // author's casing, since the checker accepts either form.
    if (isProtectedToken(w, specialCasedTerms, protectAcronymShapes)) {
      firstVisibleWordCased = true;
      const configured = lookupTerm(specialCasedTerms, lowerCore);
      return configured && !lookupTerm(ambiguousTerms, lowerCore) ? lead + configured + trail : w;
    }

    // Preserve ambiguous terms - they could be common nouns or proper nouns
    // (e.g., "Word" could be common noun "word" or Microsoft Word)
    // But only preserve if they're already in valid form (capitalized like a proper noun)
    // Don't preserve ALL CAPS or all lowercase - convert those appropriately
    if (lookupTerm(ambiguousTerms, lowerCore)) {
      // A deliberately mixed-case proper noun — an internal capital like
      // "qBittorrent" or a leading digit/symbol like "1Password" — must survive
      // --fix verbatim. Plain sentence-casing capitalizes the first character
      // and lowercases the rest, silently renaming the product. The input is
      // preserved exactly as written rather than normalized to the configured
      // proper form, because the allowed-both-ways contract must also let the
      // lowercase homograph stay lowercase. All-caps forms are excluded so
      // SemVer-style words (e.g. "PATCH") still normalize. (#305)
      const isMixedCaseProperNoun =
        core !== core.toUpperCase() && /\p{Lu}/u.test(core.slice(1));
      if (isMixedCaseProperNoun) {
        firstVisibleWordCased = true;
        return lead + core + trail;
      }
      if (!firstVisibleWordCased) {
        firstVisibleWordCased = true;
        // For first word, capitalize it appropriately
        return lead + core.charAt(0).toUpperCase() + core.slice(1).toLowerCase() + trail;
      }
      // For subsequent words, check if it looks like a proper noun (first letter upper, rest lower)
      // If so, preserve it. If ALL CAPS or all lowercase, convert to lowercase.
      const looksLikeProperNoun = /^[A-Z][a-z]/.test(core);
      if (looksLikeProperNoun) {
        return w; // Preserve "Word" as-is
      }
      return lead + core.toLowerCase() + trail; // Convert "WORD" or "word" to lowercase
    }

    // validateSubsequentWords accepts these later words as written, so the fix
    // must not rewrite them: a possessive (`Morgan's`, `VPN's`), the pronoun
    // `I`, and a capitalized word right after the first colon, dash, or
    // ampersand when no configured casing applies to it. The checker's wider
    // allowance for any short all-caps word is not mirrored, so a title-cased
    // article such as "A" is still lowercased.
    if (firstVisibleWordCased) {
      if (/['’]s$/u.test(core) || core === 'I') {
        return w;
      }
      // Sentence form only: a short all-caps word is already protected in
      // mixed-case text, and in an all-caps span it must be lowercased.
      const isCapitalized = core === core.charAt(0).toUpperCase() + core.slice(1).toLowerCase();
      if (capitalizedFollowers.has(index) && !lookupTerm(specialCasedTerms, lowerCore) && isCapitalized) {
        return w;
      }
    }

    if (lookupTerm(specialCasedTerms, lowerCore)) {
      // Contextual ALL_CAPS terms (NOTE, TIP, etc.) should follow normal sentence case
      // unless the word is already ALL_CAPS in the input
      if (contextualAllCapsTerms.has(lowerCore) && core !== core.toUpperCase()) {
        if (!firstVisibleWordCased) {
          firstVisibleWordCased = true;
          return lead + core.charAt(0).toUpperCase() + core.slice(1).toLowerCase() + trail;
        }
        return lead + core.toLowerCase() + trail;
      }
      // Special term counts as the first visible word if we haven't seen one yet
      if (!firstVisibleWordCased) {
        firstVisibleWordCased = true;
      }
      return lead + lookupTerm(specialCasedTerms, lowerCore) + trail;
    }

    if (!firstVisibleWordCased) {
      firstVisibleWordCased = true;

      // Don't capitalize kebab-case identifiers
      if (/^[a-z][a-z0-9]*(-[a-z][a-z0-9]*)+$/.test(w)) {
        return w;
      }

      // Check for acronym-prefixed compounds (e.g., "YAML-based", "API-driven")
      // Pattern: ALL_CAPS followed by hyphen and lowercase word
      const acronymPrefixMatch = /^([A-Z]{2,})(-[a-z].*)$/.exec(w);
      if (acronymPrefixMatch) {
        // Preserve the acronym prefix, lowercase the rest
        return acronymPrefixMatch[1] + acronymPrefixMatch[2];
      }

      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    }

    return w.toLowerCase();
  });

  // A placeholder inside a larger word ("foo*Bar*baz" becomes "foo__P_0__baz")
  // is cased along with its host word, so the restore matches in any casing.
  // Each restore is counted, and the fix is offered only after confirming every
  // placeholder issued above was restored exactly once: a mangled placeholder
  // the pattern cannot see, or a placeholder-shaped literal in the source that
  // it wrongly matches, then yields no fix rather than a corrupted one (#343).
  const restoreCounts = new Array(preserved.length).fill(0);
  const fixed = fixedWords.join(' ').replace(/__P_(\d+)__/gi, (placeholder, idx) => {
    const index = Number(idx);
    if (index >= preserved.length) {
      return placeholder;
    }
    restoreCounts[index]++;
    return preserved[index];
  });

  const everyPlaceholderRestoredOnce = restoreCounts.every((count) => count === 1);
  if (!everyPlaceholderRestoredOnce) {
    return null;
  }

  const fullFixed = emojiPrefix + fixed;
  return fullFixed === text ? null : fullFixed;
}

/**
 * Generate fix information for a heading.
 * @param {string} line - The source line containing the heading
 * @param {string} text - The heading text to fix
 * @param {Object} specialCasedTerms - Map of lowercase terms to their proper casing
 * @param {Object} safetyConfig - Safety configuration for autofix
 * @param {Object} [ambiguousTerms={}] - Map of terms that should preserve their original casing
 * @param {{ file?: string, lineNumber?: number }} [location={}] - Where the heading is, for the needs-review report
 * @returns {object|undefined} Fix information or undefined if no fix available
 */
export function buildHeadingFix(line, text, specialCasedTerms, safetyConfig, ambiguousTerms = {}, location = {}) {
  const match = /^(#{1,6})(\s+)(.*)$/.exec(line);
  if (!match) {
    return undefined;
  }

  const prefixLength = match[1].length + match[2].length;
  const fixedText = toSentenceCase(text, specialCasedTerms, ambiguousTerms, { isHeading: true });

  if (!fixedText || isCorruptingFix(text, fixedText, specialCasedTerms, isAllCapsSpan(text, true))) {
    return undefined;
  }

  const originalFixInfo = {
    editColumn: prefixLength + 1,
    deleteCount: text.length,
    insertText: fixedText
  };

  // Apply safety checks to the fix
  return createSafeFixInfo(
    originalFixInfo,
    'sentence-case',
    text,
    fixedText,
    { line, ...location },
    safetyConfig
  );
}

/**
 * Generate fix information for bold text.
 * @param {string} line - The source line containing the bold text
 * @param {string} originalBoldText - The original bold text to fix
 * @param {string} fixedBoldText - The corrected bold text
 * @param {Object} safetyConfig - Safety configuration for autofix
 * @param {number} [startIndex=0] - Character offset to begin searching from, used to
 *   locate the correct occurrence when the same bold text appears multiple times on a line
 * @param {Object} [specialCasedTerms={}] - Map of lowercase terms to their proper casing,
 *   read by the corrupting-fix guard so a configured term is not mistaken for an identifier
 * @param {{ file?: string, lineNumber?: number }} [location={}] - Where the bold text is, for the needs-review report
 * @returns {object|undefined} Fix information or undefined if no fix available
 */
export function buildBoldTextFix(line, originalBoldText, fixedBoldText, safetyConfig, startIndex = 0, specialCasedTerms = {}, location = {}) {
  // Use literal string search (indexOf) — no regex escaping needed
  const boldPattern = `**${originalBoldText}**`;
  const boldIndex = line.indexOf(boldPattern, startIndex);

  if (
    boldIndex === -1 ||
    isCorruptingFix(originalBoldText, fixedBoldText, specialCasedTerms, isAllCapsSpan(originalBoldText, false))
  ) {
    return undefined;
  }

  const originalFixInfo = {
    editColumn: boldIndex + 3, // After the opening **
    deleteCount: originalBoldText.length,
    insertText: fixedBoldText
  };

  // Apply safety checks to the fix
  return createSafeFixInfo(
    originalFixInfo,
    'sentence-case',
    originalBoldText,
    fixedBoldText,
    { line, ...location },
    safetyConfig
  );
}
