// @ts-check

/**
 * Word-level validation helpers for the SC001 sentence-case-heading rule.
 *
 * Extracted from case-classifier.js per ADR-004 to reduce that file
 * below the ~500 LOC threshold and make word validation testable
 * in isolation (#208).
 */

import { isAcronym } from '../shared-heuristics.js';
import { escapeRegExp } from '../shared-utils.js';
import {
  camelCaseExemptions,
  casingTerms,
  mcMacNamePattern,
  contextualAllCapsTerms,
  lookupTerm,
  UPPERCASE_WORD_REGEX
} from '../shared-constants.js';

/**
 * Acronyms that are commonly miswritten in title case as the first segment of a
 * hyphenated compound (e.g. "Yaml-based" → "YAML-based"). Only prefixes in this
 * set are flagged as misspelled acronyms; any other capitalized hyphenated first
 * word (e.g. "Repo-specific", "Per-step", "Tie-breaker") is a normal word and is
 * left alone. Keys are lowercase; values are the canonical all-caps form.
 */
const KNOWN_HYPHEN_PREFIX_ACRONYMS = new Map([
  ['yaml', 'YAML'],
  ['json', 'JSON'],
  ['toml', 'TOML'],
  ['xml', 'XML'],
  ['html', 'HTML'],
  ['css', 'CSS'],
  ['sql', 'SQL'],
  ['api', 'API'],
  ['rest', 'REST'],
  ['http', 'HTTP'],
  ['csv', 'CSV'],
  ['url', 'URL'],
  ['cli', 'CLI'],
  ['sdk', 'SDK'],
  ['jwt', 'JWT'],
  ['saas', 'SaaS']
]);

/**
 * Code identifier patterns for detecting programming constructs in headings.
 * These should preserve their original casing (not be lowercased).
 */
const CODE_IDENTIFIER_PATTERNS = {
  // camelCase: starts lowercase, has internal uppercase (useEffect, fetchData)
  camelCase: /^[a-z][a-z0-9]*[A-Z][a-zA-Z0-9]*$/,
  // PascalCase: starts uppercase, has another uppercase, has lowercase (MyComponent, HttpClient)
  // Uses requirement of 2+ uppercase letters to avoid matching proper nouns like "Paris"
  pascalCase: /^[A-Z](?=[a-zA-Z0-9]*[A-Z])[a-zA-Z0-9]*[a-z][a-zA-Z0-9]*$/,
  // snake_case: lowercase with underscores (user_name, max_retries)
  snakeCase: /^_?[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/
};

/**
 * Shape of one underscore-joined segment: alphanumeric, starting with a letter.
 */
const UNDERSCORE_SEGMENT_PATTERN = /^[A-Za-z][A-Za-z0-9]*$/;

/**
 * A segment carrying an internal lowercase-to-uppercase transition, the shape of
 * a multi-word code identifier ("EasyAntiCheat", "HttpClient"). A plain
 * capitalized word ("York", "Client", "Def") has no such transition, which is
 * what separates an identifier from an English word typed with underscores.
 */
const CAMEL_HUMP_PATTERN = /[a-z][A-Z]/;

/**
 * Determines whether an uppercase-leading, underscore-joined token is a code
 * identifier rather than an English phrase typed with underscores instead of
 * spaces. The other identifier patterns exclude the underscore from their
 * character classes, so a token like "EasyAntiCheat_EOS" matched none of them and
 * was flagged as an uncapitalized first word (#335).
 *
 * At least one segment must be identifier-shaped on its own: either it carries a
 * camelCase hump ("EasyAntiCheat") or it is an all-caps word that the effective
 * term table, built-in casingTerms plus the project's configured terms, spells
 * exactly that way ("HTTP", "HTTPS", a configured "IO"). Requiring a recognized
 * acronym rather than any all-caps run is what keeps "ABC_Def" flagged while
 * "HTTP_Client" passes. The table decides alone, with no length cap, so a
 * five-letter "HTTPS" counts like "HTTP" (#349). Remaining segments may be plain
 * words, acronyms, or digit-bearing suffixes.
 *
 * Consequently an ordinary capitalized compound stays flagged: "New_York",
 * "Star_Wars", "Read_Me", "The_Thing", "Well_Known", and "Q1_Results" have no
 * identifier-shaped segment. An all-caps constant does reach this check and is
 * decided by the same acronym rule: "MAX_RETRIES" is rejected because neither
 * segment is a recognized acronym, while "HTTP_CLIENT" is exempted on exactly
 * the grounds "HTTP_Client" is. Rejection here is not the rule's last word —
 * a digit-bearing token such as "MAX_RETRIES_V2" is exempted downstream. Lowercase-leading tokens
 * ("easy_Anti_Cheat", "easyAntiCheat_EOS") return false at the first guard,
 * keeping their existing treatment.
 * @param {string} word The token to check.
 * @param {Object} specialCasedTerms Map of lowercase terms to their proper casing.
 * @returns {boolean} True when the token reads as an underscore-joined identifier.
 */
function isMixedCaseUnderscoreIdentifier(word, specialCasedTerms) {
  if (!/^[A-Z]/.test(word) || !word.includes('_')) {
    return false;
  }

  const segments = word.split('_');
  if (segments.length < 2) {
    return false;
  }

  let sawIdentifierSegment = false;
  for (const segment of segments) {
    if (!UNDERSCORE_SEGMENT_PATTERN.test(segment)) {
      return false;
    }
    if (CAMEL_HUMP_PATTERN.test(segment)) {
      sawIdentifierSegment = true;
      continue;
    }
    if (UPPERCASE_WORD_REGEX.test(segment) && lookupTerm(specialCasedTerms, segment.toLowerCase()) === segment) {
      sawIdentifierSegment = true;
    }
  }

  return sawIdentifierSegment;
}

/**
 * Checks if a word is a code identifier that should preserve its casing.
 * @param {string} word The word to check.
 * @param {Object} [specialCasedTerms=casingTerms] Map of lowercase terms to their
 *   proper casing; pass the config-merged table so configured acronyms count.
 * @returns {boolean} True if the word is a code identifier.
 */
export function isCodeIdentifier(word, specialCasedTerms = casingTerms) {
  // Check against exemptions first (brand names like iPhone, eBay)
  if (camelCaseExemptions.has(word)) {
    return false; // It's a brand name, not a code identifier
  }

  // Check Mc/Mac surname pattern (McDonald, MacArthur)
  if (mcMacNamePattern.test(word)) {
    return false; // It's a name, not a code identifier
  }

  // Check identifier patterns
  return (
    CODE_IDENTIFIER_PATTERNS.camelCase.test(word) ||
    CODE_IDENTIFIER_PATTERNS.pascalCase.test(word) ||
    CODE_IDENTIFIER_PATTERNS.snakeCase.test(word) ||
    isMixedCaseUnderscoreIdentifier(word, specialCasedTerms)
  );
}

/**
 * Surrounding characters that are not part of an identifier. Underscores are
 * kept because a snake_case identifier may legitimately open with one, so only
 * characters that are neither a letter, a digit, nor an underscore are stripped.
 */
const IDENTIFIER_AFFIX_LEAD = /^[^\p{L}\p{N}_]+/u;
const IDENTIFIER_AFFIX_TRAIL = /[^\p{L}\p{N}_]+$/u;

/**
 * The single decision every SC001 casing path consults: must this
 * whitespace-delimited token be left exactly as the author wrote it?
 *
 * Every reporting path and the fix builder read this one answer, and the fix
 * guard in fix-builder.js verifies the answer held, so a fixer and a checker
 * cannot disagree about which tokens are off limits (#342). The token may carry
 * surrounding markup or punctuation (`**useEffect**`, `(useEffect)`,
 * `useEffect.`); those affixes are stripped before the identifier patterns run.
 *
 * @param {string} token A whitespace-delimited token from the source text.
 * @param {Object} [specialCasedTerms=casingTerms] Map of lowercase terms to their
 *   proper casing; pass the config-merged table so configured acronyms count.
 * @returns {boolean} True when no casing path may report or rewrite the token.
 */
export function isExemptCodeToken(token, specialCasedTerms = casingTerms) {
  const core = token.replace(IDENTIFIER_AFFIX_LEAD, '').replace(IDENTIFIER_AFFIX_TRAIL, '');
  return core !== '' && isCodeIdentifier(core, specialCasedTerms);
}

/**
 * Token shapes whose casing is meaningful to a machine rather than to a reader:
 * an underscore between two word characters (`MAX_RETRY_COUNT`,
 * `easy_Anti_Cheat`) or a path. A token is a path only when it ends in a file
 * extension (`README.md`, `Report.tex`), contains two or more slashes
 * (`docs/Guides/Setup`), starts with `./`, `../`, `~/` or `/`, or has a
 * lowercase first segment followed by a capitalized one (`docs/Guide`). Any
 * other single-slash pair of words (`Files/Folders`, `And/Or`) is prose.
 *
 * A file extension is a dot followed by one to ten letters or digits, starting
 * with a letter. The character before the dot must not be a digit, which keeps
 * a version-like token such as `1.X` out of the rule.
 */
const INTRAWORD_UNDERSCORE_PATTERN = /[\p{L}\p{N}]_+[\p{L}\p{N}]/u;
const FILE_EXTENSION_PATTERN = /[\p{L}_-]\.[A-Za-z][A-Za-z0-9]{0,9}$/u;
/**
 * The #305 SemVer terms, whose all-caps form normalizes to lowercase rather
 * than being kept as an acronym.
 */
const SEMVER_NORMALIZED_TERMS = new Set(['patch', 'minor', 'major']);
const PATH_PREFIX_PATTERN = /^[^\p{L}\p{N}_.~/]*(?:\.{1,2}\/|~\/|\/)[^\s/]/u;

/**
 * Determines whether a slash-separated token reads as a directory followed by a
 * capitalized entry (`docs/Guide`, `src/Components`): its first segment starts
 * lowercase and a later segment starts uppercase.
 *
 * @param {string} core The token with surrounding punctuation removed.
 * @returns {boolean} True when the token reads as a path.
 */
function isLowercaseDirectoryPath(core) {
  const [first, ...rest] = core.split('/');
  return rest.length > 0 && /^\p{Ll}/u.test(first) && rest.some((segment) => /^\p{Lu}/u.test(segment));
}

/**
 * Determines whether one token, or one `/`- or `-`-separated segment of it, is
 * acronym-shaped: all uppercase with two or more letters (`ZORBA`, `GA`), mixing
 * uppercase letters with digits (`FY27`, `1Password`, `M365`), or carrying an
 * uppercase letter after a lowercase one (`KeyChain`, `macOS`).
 *
 * @param {string} text The token core or segment.
 * @returns {boolean} True when the text is acronym-shaped.
 */
function isAcronymShaped(text) {
  const letterCount = (text.match(/\p{L}/gu) || []).length;
  if (letterCount >= 2 && !/\p{Ll}/u.test(text)) {
    return true;
  }
  if (/\p{Lu}/u.test(text) && /\p{N}/u.test(text)) {
    return true;
  }
  return /\p{Ll}\p{Lu}/u.test(text);
}

/**
 * Determines whether a token's casing must survive a fix even though the token
 * is not recognized as a code identifier: an underscore constant, a path, or an
 * acronym-shaped token. Reporting is unaffected: the token may still be flagged,
 * but the fix guard withholds any candidate that recases it unless the
 * configuration sets that casing (#343).
 *
 * The acronym-shape protection applies only inside mixed-case text, so the
 * caller turns it off for a span that is all caps as a whole. It also skips the
 * #305 SemVer terms PATCH, MINOR and MAJOR, which must normalize. Every other
 * built-in, ambiguous or configured term stays protected.
 *
 * @param {string} token A whitespace-delimited token from the source text.
 * @param {boolean} protectAcronymShapes False when the whole span is all caps.
 * @returns {boolean} True when no fix may change the token's casing.
 */
function hasCasingSensitiveShape(token, protectAcronymShapes) {
  const core = token.replace(IDENTIFIER_AFFIX_LEAD, '').replace(IDENTIFIER_AFFIX_TRAIL, '');
  if (core === '') {
    return false;
  }
  const isPath =
    FILE_EXTENSION_PATTERN.test(core) ||
    (core.match(/\//g) || []).length >= 2 ||
    PATH_PREFIX_PATTERN.test(token) ||
    isLowercaseDirectoryPath(core);
  if (INTRAWORD_UNDERSCORE_PATTERN.test(core) || isPath) {
    return true;
  }
  if (!protectAcronymShapes || SEMVER_NORMALIZED_TERMS.has(core.toLowerCase())) {
    return false;
  }
  return [core, ...core.split(/[/-]/)].some(isAcronymShaped);
}

/**
 * The one answer to "may a fix change this token's casing freely?", read by
 * both the fix builder's word loop and the fix guard (exemptCodeTokens below),
 * so the rewrite and its check cannot disagree about which tokens are off
 * limits. A protected token is an exempt code identifier or has a
 * casing-sensitive shape.
 *
 * @param {string} token A whitespace-delimited token from the source text.
 * @param {Object} specialCasedTerms Map of lowercase terms to their proper casing.
 * @param {boolean} protectAcronymShapes False when the whole span is all caps.
 * @returns {boolean} True when the token may keep only its own or its configured casing.
 */
export function isProtectedToken(token, specialCasedTerms, protectAcronymShapes) {
  return isExemptCodeToken(token, specialCasedTerms) || hasCasingSensitiveShape(token, protectAcronymShapes);
}

/**
 * Splits a token into the surrounding punctuation the fix builder's word loop
 * peels off and the core it keys the casing dictionary on.
 *
 * An edge underscore IS an affix here, unlike in IDENTIFIER_AFFIX_LEAD above,
 * which keeps it: `splitTokenAffixes('_user_name')` gives a lead of `_` and a
 * core of `user_name`, while `isExemptCodeToken('_user_name')` is true because
 * it tests the whole `_user_name`. The two differ on purpose — this one has to
 * reproduce the fix builder's regexes exactly, and those treat any
 * non-letter, non-digit edge character as punctuation.
 *
 * The one derivation both the fix builder and the fix guard read, so the two
 * cannot disagree about what the dictionary is keyed on (#342).
 *
 * @param {string} token A whitespace-delimited token from the source text.
 * @returns {{lead: string, core: string, trail: string}} The token's three parts.
 */
export function splitTokenAffixes(token) {
  const lead = (token.match(/^[^\p{L}\p{N}]+/u) || [''])[0];
  const trail = (token.match(/[^\p{L}\p{N}]+$/u) || [''])[0];
  return { lead, core: token.slice(lead.length, token.length - trail.length), trail };
}

/**
 * Reads the casing the fix builder's word loop will force on a token.
 *
 * The fix guard must ask the question the fixer answers, not the one the
 * reporting paths answer. Those paths — validateSubsequentWords below and the
 * subsequent-word loop in bold-text-classifier.js — try a second key that
 * strips every non-alphanumeric character, including a `snake_case`
 * identifier's own underscores, so with `properNouns: ['Username']` configured
 * they treat `user_name` as a configured term. The fix builder does not: it
 * keys only on the token's core with internal characters intact, finds no
 * `user_name` entry, and generically sentence-cases the identifier to
 * `User_name`. Reading the reporters' answer here therefore let that rewrite
 * onto the allowed list — the #342 corruption shape, reachable through ordinary
 * `properNouns` and `acronyms` configuration.
 *
 * @param {string} token A whitespace-delimited token from the source text.
 * @param {Object} specialCasedTerms Map of lowercase terms to their proper casing.
 * @returns {string|undefined} The configured casing, or undefined when unconfigured.
 */
export function fixerConfiguredCasing(token, specialCasedTerms) {
  return lookupTerm(specialCasedTerms, splitTokenAffixes(token).core.toLowerCase());
}

/**
 * Maps each whitespace-token position a configured multi-word phrase covers to
 * the word that phrase's configured casing puts at that position.
 *
 * The fix builder substitutes a configured multi-word phrase before its
 * word-by-word loop runs, so `{ acronyms: ['MYCOMPONENT API'] }` turns
 * `myComponent api` into `MYCOMPONENT API`. A per-token lookup cannot see that:
 * neither `mycomponent` nor `api` is a key on its own. Matching runs over the
 * token stream rather than character offsets so surrounding punctuation on a
 * token cannot break the alignment.
 *
 * @param {string[]} tokens The span's whitespace-delimited tokens, in order.
 * @param {Object} specialCasedTerms Map of lowercase terms to their proper casing.
 * @returns {Map<number, string>} Token index to the configured word at that index.
 */
function configuredPhraseWords(tokens, specialCasedTerms) {
  const covered = new Map();
  const cores = tokens.map((token) => splitTokenAffixes(token).core.toLowerCase());

  for (const [phraseLower, phraseCorrect] of Object.entries(specialCasedTerms)) {
    if (!phraseLower.includes(' ')) {
      continue;
    }
    const words = phraseLower.split(/\s+/).filter(Boolean);
    const correctWords = phraseCorrect.split(/\s+/).filter(Boolean);
    if (words.length !== correctWords.length) {
      continue;
    }
    for (let start = 0; start + words.length <= cores.length; start += 1) {
      if (words.every((word, offset) => cores[start + offset] === word)) {
        words.forEach((_word, offset) => covered.set(start + offset, correctWords[offset]));
      }
    }
  }
  return covered;
}

/**
 * Lists the tokens of a span that no casing path may rewrite freely, with the
 * position each one holds among the span's whitespace-delimited tokens and every
 * replacement that is legitimate there. The fix guard in fix-builder.js checks
 * exactly these tokens at exactly these positions, from this one derivation (#342).
 * A token is listed when it is an exempt code identifier or has a
 * casing-sensitive shape (see hasCasingSensitiveShape).
 *
 * A token is always allowed to survive verbatim. It is additionally allowed to
 * become the casing the configuration forces on it, because the reporting paths
 * let that configuration win over the identifier exemption and withholding the
 * fix that carries it out would strand the violation with no way to resolve it.
 * Both spellings of "the configuration forces" are covered: a single-word entry
 * read through fixerConfiguredCasing, and a multi-word phrase read through
 * configuredPhraseWords above.
 *
 * Listing the allowed replacements rather than dropping a configured token from
 * the list keeps the guard active on it: a configured token may become its
 * configured casing and nothing else, where dropping it permitted any rewrite.
 * The only terms left off the acronym-shape check are the #305 SemVer terms
 * PATCH, MINOR and MAJOR, which normalize.
 *
 * @param {string} text The span to scan.
 * @param {Object} [specialCasedTerms={}] Map of lowercase terms to their proper casing.
 * @param {{protectAcronymShapes?: boolean}} [options] Set protectAcronymShapes to
 *   false when the whole span is all caps, so its words may be sentence-cased.
 * @returns {Array<{token: string, index: number, allowed: string[]}>} The protected tokens.
 */
export function exemptCodeTokens(text, specialCasedTerms = {}, options = {}) {
  const protectAcronymShapes = options.protectAcronymShapes !== false;
  const tokens = text.split(/\s+/).filter((token) => token !== '');
  const phraseWords = configuredPhraseWords(tokens, specialCasedTerms);

  return tokens
    .map((token, index) => ({ token, index }))
    .filter(({ token }) => isProtectedToken(token, specialCasedTerms, protectAcronymShapes))
    .map(({ token, index }) => {
      const { lead, trail } = splitTokenAffixes(token);
      const allowed = [token];
      const single = fixerConfiguredCasing(token, specialCasedTerms);
      if (single) {
        allowed.push(lead + single + trail);
      }
      const fromPhrase = phraseWords.get(index);
      if (fromPhrase) {
        allowed.push(lead + fromPhrase + trail);
      }
      return { token, index, allowed };
    });
}

/**
 * Determines whether a hyphenated compound is acceptable because every segment
 * is individually valid: a lowercase word, a short acronym, or a segment whose
 * casing matches a configured acronym or proper noun (e.g. "high-CEFR",
 * "issue-PR", "FAQ-shaped"). At least one segment must be a configured term or
 * acronym so ordinary mixed-case compounds like "issue-Relationship" still flag
 * (#233 Part B.2, extended to the heading subsequent-word path in #245).
 * @param {string} word The hyphenated token to check.
 * @param {Object} specialCasedTerms Special casing terms dictionary.
 * @returns {boolean} True when the compound should be left alone.
 */
export function isAcceptableHyphenatedCompound(word, specialCasedTerms) {
  if (!word.includes('-')) {
    return false;
  }
  const segments = word.split('-');
  if (segments.length < 2) {
    return false;
  }

  let sawConfiguredOrAcronym = false;
  for (const segment of segments) {
    if (segment === '') {
      return false;
    }
    if (segment === segment.toLowerCase()) {
      continue;
    }
    const configured = lookupTerm(specialCasedTerms, segment.toLowerCase());
    if (configured && segment === configured) {
      sawConfiguredOrAcronym = true;
      continue;
    }
    if (isAcronym(segment)) {
      sawConfiguredOrAcronym = true;
      continue;
    }
    return false;
  }

  return sawConfiguredOrAcronym;
}

/**
 * Validates the first word's capitalization.
 * @param {string} firstWord The first word to validate.
 * @param {number} firstIndex Index of the first word.
 * @param {Set<number>} phraseIgnore Indices to ignore.
 * @param {Object} specialCasedTerms Special casing terms.
 * @param {string} headingText Original heading text.
 * @param {boolean} hadLeadingEmoji Whether the original text had leading emoji.
 * @param {Object} ambiguousTerms Ambiguous terms to skip (optional).
 * @returns {{isValid: boolean, errorMessage?: string}} Validation result.
 */
export function validateFirstWord(firstWord, firstIndex, phraseIgnore, specialCasedTerms, headingText, hadLeadingEmoji, ambiguousTerms = {}) {
  const firstWordLower = firstWord.toLowerCase();
  const firstWordForLookup = firstWord.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const expectedFirstWordCasing = lookupTerm(specialCasedTerms, firstWordLower);

  // Skip ambiguous terms - words that could be either common nouns or proper nouns (e.g., "go", "rust", "word")
  if (lookupTerm(ambiguousTerms, firstWordLower) || lookupTerm(ambiguousTerms, firstWordForLookup)) {
    return { isValid: true };
  }

  // Skip numeric headings
  if (/^\d/.test(firstWord)) {
    return { isValid: true };
  }

  // An all-caps ID with a hyphenated suffix ("TICKET-123", a "TICKET-XXX"
  // placeholder) is a reference, not a word to sentence-case.
  if (/^[A-Z]{2,}(?:-[A-Z0-9]+)+:?$/.test(firstWord) && /[0-9]|-X+\b/.test(firstWord)) {
    return { isValid: true };
  }

  // Skip if year at start
  if (/^\d{4}(?:\D|$)/.test(headingText)) {
    return { isValid: true };
  }

  // Skip first-word capitalisation when the heading starts with a numbered
  // criterion identifier like "1.a", "2.b", "10.c" (issue #146).  After
  // punctuation cleanup these split into separate tokens ("1" + "a"), so
  // the first validation word is a single lowercase letter that was part
  // of the numbering scheme, not a regular English word.
  if (/^\d+[.)]\s*[a-z]\b/.test(headingText) && firstWord.length === 1) {
    return { isValid: true };
  }

  // Skip if part of ignored phrase or preserved
  if (phraseIgnore.has(firstIndex) || firstWord.startsWith('__PRESERVED_')) {
    return { isValid: true };
  }

  // If there was a leading emoji, the first word after it should be treated as the first word
  // and follow standard first-word capitalization rules
  if (hadLeadingEmoji) {
    // Skip kebab-case identifiers (e.g., "🚀 consumer-repo overview")
    if (/^[a-z][a-z0-9]*(-[a-z][a-z0-9]*)+$/.test(firstWord)) {
      return { isValid: true };
    }

    // For first word after emoji, it should be capitalized (unless it's a special term)
    if (expectedFirstWordCasing) {
      // Contextual ALL_CAPS terms accept sentence case after emoji too
      if (contextualAllCapsTerms.has(firstWordLower)) {
        const sentenceCased = firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase();
        if (firstWord === sentenceCased || firstWord === expectedFirstWordCasing) {
          return { isValid: true };
        }
      }
      // Known proper noun or technical term
      const firstWordWithoutParens = firstWord.replace(/[()]/g, '');
      if (firstWord !== expectedFirstWordCasing && firstWordWithoutParens !== expectedFirstWordCasing) {
        return {
          isValid: false,
          errorMessage: `First word "${firstWord}" should be "${expectedFirstWordCasing}".`
        };
      }
    } else {
      // Regular sentence case - first letter uppercase, rest lowercase
      const expectedSentenceCase = firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase();
      if (firstWord !== expectedSentenceCase) {
        // Allow short acronyms (<= 4 chars, all caps) and code identifiers.
        // The identifier exemption applies here exactly as it does on the
        // no-emoji path below; this branch returned before reaching it, so
        // "## 🚀 useEffect setup" was flagged and lowercased (#342).
        if (!isAcronym(firstWord) && !isExemptCodeToken(firstWord, specialCasedTerms)) {
          return {
            isValid: false,
            errorMessage: `First word "${firstWord}" should be "${expectedSentenceCase}".`
          };
        }
      }
    }
    return { isValid: true };
  }

  if (expectedFirstWordCasing) {
    // Contextual ALL_CAPS terms (NOTE, TIP, etc.) should be accepted in sentence case
    // when used as the first word (e.g., "Note about security" is valid)
    if (contextualAllCapsTerms.has(firstWordLower)) {
      const sentenceCased = firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase();
      if (firstWord === sentenceCased || firstWord === expectedFirstWordCasing) {
        return { isValid: true };
      }
    }

    // Known proper noun or technical term
    // Allow parentheses around special terms like (TCO)
    const firstWordWithoutParens = firstWord.replace(/[()]/g, '');
    if (firstWord !== expectedFirstWordCasing && firstWordWithoutParens !== expectedFirstWordCasing) {
      return {
        isValid: false,
        errorMessage: `First word "${firstWord}" should be "${expectedFirstWordCasing}".`
      };
    }
  } else if (firstWord.includes('/') && !firstWord.includes('://')) {
    // Check for slash-separated terms (e.g., "macOS/Linux", "Linux/WSL")
    // Exclude URL protocols
    const slashParts = firstWord.split('/');
    const allPartsKnown = slashParts.every(part => {
      const partLower = part.toLowerCase();
      return lookupTerm(specialCasedTerms, partLower) !== undefined;
    });

    if (allPartsKnown) {
      // All parts are known terms - check each has correct casing
      const allCorrectlyCased = slashParts.every(part => {
        const partLower = part.toLowerCase();
        const expected = lookupTerm(specialCasedTerms, partLower);
        return part === expected;
      });

      if (!allCorrectlyCased) {
        const expectedCasing = slashParts.map(part => {
          const partLower = part.toLowerCase();
          return lookupTerm(specialCasedTerms, partLower) || part;
        }).join('/');
        return {
          isValid: false,
          errorMessage: `First word "${firstWord}" should be "${expectedCasing}".`
        };
      }
      return { isValid: true };
    }
    // If not all parts are known, fall through to standard handling
  } else {
    // Check for hyphenated terms
    const hyphenBase = firstWordLower.split('-')[0];
    const hyphenExpected = lookupTerm(specialCasedTerms, hyphenBase);

    if (hyphenExpected) {
      // A pure kebab-case identifier (e.g. "claude-code") takes precedence over
      // the hyphen-base special-term lookup so it is never incorrectly flagged
      // as needing capitalisation (#195).
      if (/^[a-z][a-z0-9]*(-[a-z][a-z0-9]*)+$/.test(firstWord)) {
        return { isValid: true };
      }
      // The prefix must use the special-term casing and every hyphenated suffix
      // segment must be lowercase (e.g. "Node.js-based" is valid, "Node.js-Based"
      // is not). Lowercasing the suffix yields the expected form.
      const prefixLen = firstWord.toLowerCase().indexOf(hyphenBase) + hyphenBase.length;
      const expected = hyphenExpected + firstWord.slice(prefixLen).toLowerCase();
      if (firstWord !== expected) {
        return {
          isValid: false,
          errorMessage: `First word "${firstWord}" should be "${expected}".`
        };
      }
    } else {
      // Check for acronym-prefixed compounds (e.g., "YAML-based", "API-driven", "HTML/CSS-based", "SQL/NoSQL-hybrid")
      // Pattern: ALL_CAPS acronym (2-4 letters, no lowercase) optionally with slash-separated acronyms, then hyphen and lowercase
      // Special case: allows mixed-case after slash like "SQL/NoSQL" but NOT at the start like "Well-known"
      const acronymPrefixMatch = /^([A-Z]{2,4}(?:\/[A-Z][a-z]+)?(?:\/[A-Z]{2,})*)(-[a-z].*)$/.exec(firstWord);
      if (acronymPrefixMatch) {
        // This is the correct form (e.g., "YAML-based", "HTML/CSS-based", "SQL/NoSQL-hybrid") - allow it
        return { isValid: true };
      }

      // Check for incorrect acronym-prefix forms (e.g., "Yaml-based", "Api-driven", "Json-based").
      // A capitalized hyphenated first word is only a misspelled acronym when its first
      // segment is a recognized acronym (see KNOWN_HYPHEN_PREFIX_ACRONYMS). Ordinary
      // capitalized words like "Repo-specific" or "Per-step" have an uppercase first
      // letter and are valid sentence case, so they are not flagged (#bug-1).
      const incorrectAcronymMatch = /^([A-Z][a-z]+)(-[a-z].*)$/.exec(firstWord);
      if (incorrectAcronymMatch) {
        const prefixLower = incorrectAcronymMatch[1].toLowerCase();
        const canonicalAcronym = KNOWN_HYPHEN_PREFIX_ACRONYMS.get(prefixLower);
        if (canonicalAcronym && canonicalAcronym !== incorrectAcronymMatch[1]) {
          return {
            isValid: false,
            errorMessage: `First word "${firstWord}" should be "${canonicalAcronym}${incorrectAcronymMatch[2]}".`
          };
        }
      }

      // Skip kebab-case identifiers (e.g., "consumer-repo", "my-component")
      if (/^[a-z][a-z0-9]*(-[a-z][a-z0-9]*)+$/.test(firstWord)) {
        return { isValid: true };
      }

      // A hyphenated first word is valid sentence case when its first segment
      // is a properly capitalized word (satisfying the first-word requirement)
      // and every later segment is lowercase, a configured proper noun, or an
      // acronym (e.g. "Word-Markdown", "Non-Italian"). A later segment that is a
      // plain capitalized word ("Well-Known") is still flagged (#245).
      if (firstWord.includes('-')) {
        const segs = firstWord.split('-');
        const firstSegCapitalized = /^[A-Z][a-z]*$/.test(segs[0]);
        const restValid = segs.slice(1).every((seg) => {
          if (seg === '') return false;
          if (seg === seg.toLowerCase()) return true;
          const configured = lookupTerm(specialCasedTerms, seg.toLowerCase());
          if (configured && seg === configured) return true;
          return isAcronym(seg);
        });
        if (firstSegCapitalized && restValid && segs.length > 1) {
          return { isValid: true };
        }
      }

      // Regular sentence case
      const expectedSentenceCase = firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase();
      if (firstWord !== expectedSentenceCase) {
        // Allow short acronyms (<= 4 chars, all caps)
        // Allow code identifiers (camelCase, PascalCase, snake_case)
        if (!isAcronym(firstWord) && !isExemptCodeToken(firstWord, specialCasedTerms)) {
          return {
            isValid: false,
            errorMessage: "Heading's first word should be capitalized."
          };
        }
      }
    }
  }

  return { isValid: true };
}

/**
 * Validates subsequent words in the heading.
 * @param {string[]} words Array of all words.
 * @param {number} startIndex Index to start validation from.
 * @param {Set<number>} phraseIgnore Indices to ignore.
 * @param {Object} specialCasedTerms Special casing terms.
 * @param {string} headingText Original heading text.
 * @param {Object} ambiguousTerms Ambiguous terms to skip (optional).
 * @returns {{isValid: boolean, errorMessage?: string}} Validation result.
 */
export function validateSubsequentWords(words, startIndex, phraseIgnore, specialCasedTerms, headingText, ambiguousTerms = {}) {
  const colonIndex = headingText.indexOf(':');
  const emDashIndex = headingText.indexOf('—');
  const enDashIndex = headingText.indexOf('–');
  const ampersandIndex = headingText.indexOf('&');

  // Initialise search cursor past the first content word so repeated words
  // resolve to their true position rather than the first occurrence (#205).
  let searchPos = 0;
  if (startIndex >= 0 && startIndex < words.length) {
    const firstPos = headingText.indexOf(words[startIndex]);
    if (firstPos !== -1) searchPos = firstPos + words[startIndex].length;
  }

  for (let i = startIndex + 1; i < words.length; i++) {
    if (phraseIgnore.has(i)) {
      continue;
    }

    const word = words[i];
    const wordLower = word.toLowerCase();
    // Strip punctuation for lookup in specialCasedTerms
    const wordForLookup = word.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const expectedWordCasing = lookupTerm(specialCasedTerms, wordLower) || lookupTerm(specialCasedTerms, wordForLookup);

    // Skip ambiguous terms - words that could be either common nouns or proper nouns (e.g., "go", "rust", "word")
    if (lookupTerm(ambiguousTerms, wordLower) || lookupTerm(ambiguousTerms, wordForLookup)) {
      continue;
    }

    // Skip preserved segments (including when wrapped in parentheses like "(__PRESERVED_0__)")
    if (word.includes('__PRESERVED_') && word.includes('__')) {
      continue;
    }

    // Skip possessive words (likely part of proper nouns like "Patel's")
    if (word.endsWith("'s") || word.endsWith("\u2019s")) {
      continue;
    }

    // Treat a dotted identifier (e.g. "Claude.ai", "Node.js") as a single product
    // or domain token. When it has no matching special term it is left as-is so a
    // segment like "ai" is never independently flagged (#bug-3).
    if (!expectedWordCasing && /^[A-Za-z][A-Za-z0-9]*\.[A-Za-z][A-Za-z0-9.]*$/.test(word)) {
      continue;
    }

    // Find this word's actual position using the running cursor to handle
    // repeated words correctly (#205).
    const wordPos = headingText.indexOf(word, searchPos);
    if (wordPos !== -1) searchPos = wordPos + word.length;

    // Allow proper capitalization for the first word after colon (e.g., "Priority 1: Critical fixes")
    // But only if the word is correctly cased (first letter uppercase, rest lowercase) or matches a special term
    if (colonIndex !== -1 && wordPos > colonIndex) {
      const afterColon = headingText.slice(colonIndex + 1).trimStart();
      if (afterColon.startsWith(word)) {
        // Check if word is correctly sentence-cased or matches expected special term casing
        const expectedSentenceCase = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
        const matchesSpecialTerm = expectedWordCasing && word === expectedWordCasing;
        const isCorrectlyCased = word === expectedSentenceCase || isAcronym(word) || matchesSpecialTerm;
        // Only skip if correctly cased AND no special term violation
        if (isCorrectlyCased && !(expectedWordCasing && word !== expectedWordCasing)) {
          continue;
        }
      }
    }

    // Allow proper capitalization for the first word after em-dash (e.g., "ADR 001 — Email template")
    if (emDashIndex !== -1 && wordPos > emDashIndex) {
      const afterEmDash = headingText.slice(emDashIndex + 1).trimStart();
      if (afterEmDash.startsWith(word)) {
        const expectedSentenceCase = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
        const matchesSpecialTerm = expectedWordCasing && word === expectedWordCasing;
        const isCorrectlyCased = word === expectedSentenceCase || isAcronym(word) || matchesSpecialTerm;
        if (isCorrectlyCased && !(expectedWordCasing && word !== expectedWordCasing)) {
          continue;
        }
      }
    }

    // Allow proper capitalization for the first word after en-dash (e.g., "Task 1 – Create records")
    // En dash is accepted as a two-part-heading separator alongside the em dash.
    if (enDashIndex !== -1 && wordPos > enDashIndex) {
      const afterEnDash = headingText.slice(enDashIndex + 1).trimStart();
      if (afterEnDash.startsWith(word)) {
        const expectedSentenceCase = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
        const matchesSpecialTerm = expectedWordCasing && word === expectedWordCasing;
        const isCorrectlyCased = word === expectedSentenceCase || isAcronym(word) || matchesSpecialTerm;
        if (isCorrectlyCased && !(expectedWordCasing && word !== expectedWordCasing)) {
          continue;
        }
      }
    }

    // Allow capitalization for the word after ampersand (e.g., "Body & Outer Container")
    // This handles title-like headings with ampersand
    if (ampersandIndex !== -1 && wordPos > ampersandIndex) {
      const afterAmpersand = headingText.slice(ampersandIndex + 1).trimStart();
      if (afterAmpersand.startsWith(word)) {
        const expectedSentenceCase = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
        const matchesSpecialTerm = expectedWordCasing && word === expectedWordCasing;
        const isCorrectlyCased = word === expectedSentenceCase || isAcronym(word) || matchesSpecialTerm;
        if (isCorrectlyCased && !(expectedWordCasing && word !== expectedWordCasing)) {
          continue;
        }
      }
    }

    // Skip words in parentheses
    if (
      headingText.includes(`(${word})`) ||
      (headingText.includes('(') && headingText.includes(')') &&
        headingText.substring(headingText.indexOf('('), headingText.indexOf(')') + 1).includes(word))
    ) {
      continue;
    }

    if (expectedWordCasing) {
      // Contextual ALL_CAPS terms (NOTE, TIP, etc.) accept lowercase in subsequent position
      if (contextualAllCapsTerms.has(wordLower) && word === word.toLowerCase()) {
        continue;
      }

      // Known proper noun or technical term
      // Allow parentheses around special terms like (TCO)
      const wordWithoutParens = word.replace(/[()]/g, '');
      if (
        word !== expectedWordCasing &&
        wordWithoutParens !== expectedWordCasing &&
        !(expectedWordCasing === 'Markdown' && wordLower === 'markdown')
      ) {
        return {
          isValid: false,
          errorMessage: `Word "${word}" should be "${expectedWordCasing}".`
        };
      }
    }

    // Check hyphenated words
    if (word.includes('-')) {
      // A hyphenated special term (e.g. "Anglo-Saxon") matches as a whole token, so
      // no sub-segment is independently checked for lowercase casing (#bug-4).
      if (expectedWordCasing && word === expectedWordCasing) {
        continue;
      }

      // Check if this is an acronym-prefixed compound (e.g., "YAML-based", "API-driven", "HTML/CSS-based", "SQL/NoSQL-hybrid")
      // Pattern: ALL_CAPS acronym (2-4 letters, no lowercase) optionally with slash-separated acronyms, then hyphen and lowercase
      const acronymPrefixMatch = /^([A-Z]{2,4}(?:\/[A-Z][a-z]+)?(?:\/[A-Z]{2,})*)(-[a-z].*)$/.exec(word);
      if (acronymPrefixMatch) {
        // This is valid - acronym prefix with lowercase suffix
        continue;
      }

      // A compound whose every segment is a lowercase word or a configured
      // acronym/proper noun (e.g. "high-CEFR", "issue-PR") is acceptable. This
      // whole-token reasoning previously ran only on the bold path (#245).
      if (isAcceptableHyphenatedCompound(word, specialCasedTerms)) {
        continue;
      }

      const parts = word.split('-');

      // Check if first part is a known special term (e.g., "Codex-compatible", "Claude-based")
      // If so, validate the hyphenated word has correct casing: special term + lowercase suffix
      const firstPartLower = parts[0].toLowerCase();
      const expectedFirstPart = lookupTerm(specialCasedTerms, firstPartLower);
      if (expectedFirstPart && parts.length > 1) {
        // First part is a product name or special term
        if (parts[0] === expectedFirstPart && parts.slice(1).every(p => p === p.toLowerCase())) {
          // Correctly cased: "Codex-compatible" where Codex is preserved and rest is lowercase
          continue;
        }
      }

      if (parts.length > 1 && parts[1] !== parts[1].toLowerCase()) {
        return {
          isValid: false,
          errorMessage: `Word "${parts[1]}" in heading should be lowercase.`
        };
      }
    }

    // Skip ALL-CAPS words that are part of a filename in the original text
    // (e.g., "LICENSE" from "LICENSE.md" after dot removal in the clean step)
    if (word === word.toUpperCase() && word.length > 1) {
      // Escaped because a heading word such as the "B)" of a lettered option
      // is not a valid pattern on its own, and the throw aborted the lint run.
      const filenameInHeading = new RegExp(`\\b${escapeRegExp(word)}\\.[a-zA-Z]+\\b`);
      if (filenameInHeading.test(headingText)) {
        continue;
      }
    }

    // Exempt digit-bearing tokens that are NOT title-cased words: units,
    // versions, and all-caps product names ("25KB", "BCE-500", "PM2", "v1.5")
    // are not subject to sentence-case casing. A title-cased word with an
    // incidental digit ("Database2") still falls through to the check (#bug-2).
    if (/\d/.test(word) && !/^[A-Z][a-z]/.test(word)) {
      continue;
    }

    // Check general lowercase requirement
    if (
      word !== word.toLowerCase() &&
      !isAcronym(word) && // Allow short acronyms
      word !== 'I' && // Allow the pronoun "I"
      !expectedWordCasing && // If it's not a known proper noun/technical term
      !word.startsWith('PRESERVED') &&
      !isExemptCodeToken(word, specialCasedTerms) // Allow code identifiers (camelCase, PascalCase, snake_case)
    ) {
      return {
        isValid: false,
        errorMessage: `Word "${word}" in heading should be lowercase.`
      };
    }
  }

  return { isValid: true };
}
