// @ts-check

/**
 * Detection helper utilities for the BCE001 backtick-code-elements rule.
 *
 * Extracted from backtick-code-elements.js per ADR-004 to reduce that file
 * below the ~500 LOC threshold and make individual detection modes testable
 * in isolation (#207).
 */

import {
  commonConceptualWords,
  knownDirectoryPrefixes,
} from '../shared-constants.js';

// Pre-compiled regexes reused by inMarkdownLink and inWikiLink.
const linkRegex = /!?\[[^\]]*\]\([^)]*\)/g;
const wikiLinkRegex = /!?\[\[[^\]]+\]\]/g;

// Words that, when they follow "import", mark ordinary English prose rather
// than a code import statement ("import them", "import success screen").
// Formerly inlined as a giant negative lookahead in the import regex; moved
// here so the list is maintainable and the check is testable (#319).
// Matching is case-sensitive: capitalized tokens ("import Foundation",
// "import System") keep firing as genuine module imports.
const importProseObjects = new Set([
  // Pronouns, articles, prepositions, conjunctions
  'the', 'a', 'an', 'your', 'my', 'our', 'their', 'its', 'some', 'all',
  'any', 'this', 'that', 'these', 'those', 'from', 'into', 'in', 'on',
  'with', 'without', 'for', 'via', 'using', 'under', 'over', 'to',
  'them', 'it', 'and', 'or', 'is', 'are', 'was', 'were', 'will', 'be',
  // Helper and modal verbs: "an import would load", "the import does nothing"
  'would', 'could', 'should', 'does', 'did', 'can', 'may', 'might', 'must',
  'has', 'had',
  // Irregular past participles and past tenses: "the import shown above",
  // "the import took an hour". Regular "-ed" forms are matched by shape in
  // isProseImportUsage.
  'shown', 'known', 'done', 'made', 'built', 'sent', 'found', 'given',
  'taken', 'written', 'seen', 'kept', 'held', 'broken', 'chosen', 'hidden',
  'drawn', 'grown', 'thrown', 'brought', 'caught', 'thought', 'begun',
  'driven', 'spent', 'lost', 'left', 'meant', 'paid', 'told', 'said',
  'ran', 'took', 'broke', 'went', 'came', 'began', 'wrote', 'gave',
  // Quantifiers and generic modifiers
  'new', 'old', 'more', 'something', 'everything', 'anything', 'nothing',
  'other', 'custom', 'external', 'internal', 'local', 'global', 'default',
  'specific', 'relevant', 'existing', 'additional', 'required', 'necessary',
  'important', 'direct', 'proper',
  // Common nouns that follow "import" used as a noun or verb in prose
  'system', 'systems', 'updates', 'path', 'paths', 'data', 'files',
  'modules', 'packages', 'settings', 'config', 'options', 'rules', 'code',
  'process', 'changes', 'statements', 'functions', 'classes', 'types',
  'errors', 'values', 'items', 'records', 'content', 'text', 'names',
  'tool', 'tools', 'image', 'images', 'photo', 'photos', 'video', 'videos',
  'asset', 'assets', 'document', 'documents', 'record', 'entry', 'entries',
  'contact', 'contacts', 'user', 'users', 'product', 'products', 'order',
  'orders', 'transaction', 'transactions', 'customer', 'customers', 'book',
  'books', 'song', 'songs', 'track', 'tracks', 'recipe', 'recipes',
  'template', 'templates', 'model', 'models',
  // Attributive nouns common in changelogs and release notes (#319).
  // Real module names must stay OUT of this list: 'warnings' (Python
  // stdlib), 'views'/'tasks' (Django/Celery), and 'retry' (PyPI) are
  // deliberately absent so bare statements like "import warnings" fire.
  'polish', 'success', 'safety', 'quality', 'speed', 'performance',
  'reliability', 'stability', 'progress', 'history', 'preview', 'screen',
  'screens', 'flow', 'flows', 'button', 'buttons', 'wizard', 'dialog',
  'dialogs', 'experience', 'support', 'handling', 'validation', 'behavior',
  'behaviour', 'workflow', 'workflows', 'feature', 'features',
  'functionality', 'improvements', 'fixes', 'logic', 'pipeline',
  'pipelines', 'status', 'summary', 'report', 'reports', 'page', 'pages',
  'view', 'tab', 'tabs', 'panel', 'banner', 'prompt', 'prompts',
  'limit', 'limits', 'count', 'counts', 'failure', 'failures', 'warning',
  'notification', 'notifications', 'retries', 'job',
  'jobs', 'task', 'session', 'sessions', 'step', 'steps'
]);

// Determiners and modifiers that mark the following "import" as a noun
// ("the import wizard", "bulk import support"), never a code statement.
const importNounSignals = new Set([
  'the', 'a', 'an', 'this', 'that', 'these', 'those',
  'my', 'your', 'our', 'their', 'its', 'his', 'her',
  'each', 'every', 'any', 'some', 'another', 'no', 'one',
  'bulk', 'mass', 'batch', 'data', 'manual', 'automatic', 'automated',
  'nightly', 'daily', 'weekly', 'monthly', 'initial', 'full', 'partial',
  'failed', 'successful', 'new', 'existing'
]);

// Positional modifiers are noun signals only mid-sentence ("the first import
// failed"). Sentence-initial they are imperative adverbs — "First import
// numpy into the notebook" is a real statement and must keep firing.
const importPositionalSignals = new Set([
  'first', 'second', 'last', 'next', 'previous'
]);

// Language names preceding "import" introduce a real statement ("For Python
// import pdfplumber", "In Swift import Foundation"), unlike attributive
// proper nouns ("the Salesforce import connector"). Only applied when the
// language name is clause-initial or follows a preposition — after a verb
// ("Improved Python import resolution") it is attributive prose.
const importLanguageNames = new Set([
  'Python', 'Swift', 'JavaScript', 'TypeScript', 'Java', 'Kotlin', 'Rust',
  'Go', 'Ruby', 'PHP', 'Haskell', 'Scala', 'Perl', 'Julia', 'Dart',
  'Elixir', 'Lua', 'Clojure', 'Node'
]);

// Prepositions that put a following language name in statement-introducing
// position ("For Python import X", "In Swift import Y").
const importLanguagePrepositions = new Set([
  'for', 'in', 'with', 'on', 'to', 'under', 'via', 'using', 'from'
]);

// Determiners and pronouns that can never be a module name in a Python-style
// `from X import Y` clause — "from the import screen" is English, not code.
const importFromDeterminers = new Set([
  'the', 'a', 'an', 'your', 'my', 'our', 'their', 'its', 'his', 'her',
  'this', 'that', 'these', 'those', 'each', 'every', 'any', 'some',
  'no', 'one', 'another'
]);

/**
 * Decide whether a matched `import <word>` sequence is ordinary English
 * prose ("Instagram import polish", "the import success screen") rather
 * than a code import statement ("import Foundation").
 *
 * Signals treated as prose (#319):
 * 1. The word after `import` is a common English word or a past-tense or
 *    participle verb form ("import shown", "import used"), not a plausible
 *    module identifier.
 * 2. `import` is preceded by a determiner or noun-marking modifier
 *    ("the import …", "bulk import …"), or a mid-sentence positional
 *    modifier ("the first import failed"). Sentence-initial positionals
 *    are imperative ("First import numpy") and keep firing.
 * 3. `import` is preceded by a capitalized word that is not the start of
 *    its sentence or clause — a proper noun used attributively
 *    ("…the Salesforce import connector"). Language names ("For Python
 *    import pdfplumber") and sentence-initial verbs ("Add import
 *    pdfplumber") keep firing.
 *
 * A `from X import Y` clause counts as a real statement whatever the
 * object word — unless X is a determiner or pronoun ("from the import
 * screen"), which is always English prose. So does `import Y from 'X'`
 * with a quoted module.
 *
 * @param {string} line - Line being evaluated.
 * @param {number} start - Start index of the `import …` match.
 * @param {string} match - The matched text (e.g., "import polish").
 * @returns {boolean} True when the match is prose, not a code statement.
 */
// Captures the word preceding the end of a text slice, skipping trailing
// emphasis markers so "**Bulk** " still exposes "Bulk".
const precedingWordPattern = /([A-Za-z][\w'’-]*)[*_]{0,3}\s+$/;

export function isProseImportUsage(line, start, match) {
  const beforeImport = line.slice(0, start);

  // "from sklearn import pipeline" is a Python statement regardless of how
  // English the imported name looks — but "from the import screen" is prose
  // (no module is named "the"); let those fall through to the noun checks.
  const fromClauseMatch = /\bfrom\s+([\w.]+)\s+$/.exec(beforeImport);
  if (fromClauseMatch && !importFromDeterminers.has(fromClauseMatch[1].toLowerCase())) {
    return false;
  }

  // "import shared from './shared'" is a JavaScript statement whatever the
  // binding name, the mirror of the Python from-clause above.
  if (/^\s+from\s+['"]/.test(line.slice(start + match.length))) {
    return false;
  }

  const objectWord = match.replace(/^import\s+/, '');
  // Lowercase "-ed" verb forms ("the import used by the parser") join the
  // listed words. The stem before "-ed" must hold a vowel, so module names
  // of that shape such as Python's sched keep firing.
  if (importProseObjects.has(objectWord) || /^[a-z]*[aeiouy][a-z]*ed$/.test(objectWord)) {
    return true;
  }

  const precedingWordMatch = precedingWordPattern.exec(beforeImport);
  if (!precedingWordMatch) {
    return false;
  }

  const precedingWord = precedingWordMatch[1];
  const beforeWord = beforeImport.slice(0, precedingWordMatch.index);
  // Sentence- or clause-initial: only whitespace/list markers before the
  // word, or the word follows boundary punctuation.
  const wordIsSentenceInitial =
    /^\s*(?:(?:[-*+>]|\d+[.)])\s+)*$/.test(beforeWord) ||
    /[.!?:;]["')\]]*\s+$/.test(beforeWord);

  const precedingLower = precedingWord.toLowerCase();
  if (importNounSignals.has(precedingLower)) {
    return true;
  }
  if (importPositionalSignals.has(precedingLower) && !wordIsSentenceInitial) {
    return true;
  }

  if (/^[A-Z]/.test(precedingWord)) {
    if (importLanguageNames.has(precedingWord)) {
      // "For Python import pdfplumber" introduces a statement; "Improved
      // Python import resolution" uses the language name attributively.
      const wordBeforeLanguage = precedingWordPattern.exec(beforeWord);
      if (
        wordIsSentenceInitial ||
        (wordBeforeLanguage &&
          importLanguagePrepositions.has(wordBeforeLanguage[1].toLowerCase()))
      ) {
        return false;
      }
    }
    if (!wordIsSentenceInitial) {
      return true;
    }
  }

  return false;
}

// Common sentence starters that indicate a sentence boundary, not a filename.
const sentenceStarters = new Set([
  'The', 'A', 'An', 'This', 'That', 'These', 'Those',
  'It', 'They', 'We', 'You', 'He', 'She',
  'New', 'Go', 'Then', 'Next', 'First', 'Second', 'Finally',
  'However', 'Therefore', 'Additionally', 'Furthermore',
  'In', 'On', 'At', 'For', 'With', 'From', 'To',
  'Some', 'Many', 'Most', 'All', 'Few', 'Several'
]);

/**
 * Check if a match appears at a sentence boundary.
 * Returns true if the text before the period ends a sentence and the text after starts a new one.
 *
 * @param {string} match - The matched text (e.g., "computer.New")
 * @param {string} fullText - The complete line text for context
 * @returns {boolean} True if this appears to be a sentence boundary, not a filename
 */
export function isSentenceBoundary(match, fullText) {
  // Pattern: word.Word where second word starts with capital
  if (!/^[a-z]+\.[A-Z][a-z]*$/.test(match)) {
    return false;
  }

  const matchIndex = fullText.indexOf(match);
  if (matchIndex === -1) return false;

  // Check if there's whitespace or sentence punctuation before the match
  // (indicating end of previous sentence)
  const beforeMatch = fullText.substring(0, matchIndex);
  if (!/[.!?]\s+$/.test(beforeMatch) && !/^\s*$/.test(beforeMatch)) {
    // Not preceded by sentence-ending punctuation + space, could be a real filename
    return false;
  }

  // Extract the word after the period
  const afterPeriod = match.split('.')[1];

  // If it's a common sentence starter, it's likely a sentence boundary
  if (sentenceStarters.has(afterPeriod)) {
    return true;
  }

  // Additional check: if the word after the period is followed by lowercase text,
  // it's likely starting a new sentence
  const afterMatch = fullText.substring(matchIndex + match.length);
  if (/^\s+[a-z]/.test(afterMatch)) {
    return true;
  }

  return false;
}

/**
 * Trim trailing punctuation from URLs that is likely sentence punctuation.
 * URLs can legitimately end with these chars, but when in prose like
 * "(https://example.com/path)." the trailing ")." is usually sentence punctuation.
 * Also trims markdown syntax characters that may be captured when URLs appear
 * inside bold/italic markdown links like **[text](url)**.
 *
 * @param {string} url - The matched URL
 * @returns {string} The URL with trailing sentence punctuation trimmed
 */
export function trimUrlTrailingPunctuation(url) {
  // Count opening and closing parens to handle balanced parens in URLs
  let openParens = 0;
  let closeParens = 0;
  for (const char of url) {
    if (char === '(') openParens++;
    if (char === ')') closeParens++;
  }

  // Trim trailing punctuation that's likely sentence-ending
  // Keep trimming while we have unbalanced closing parens or sentence punctuation
  let trimmed = url;
  while (trimmed.length > 0) {
    const lastChar = trimmed[trimmed.length - 1];

    // Trim trailing periods, commas, semicolons, exclamation, question marks
    if ('.,:;!?'.includes(lastChar)) {
      trimmed = trimmed.slice(0, -1);
      continue;
    }

    // Trim trailing markdown syntax characters (bold/italic markers)
    // These can be captured when URLs appear in **[text](url)** patterns
    if ('*_'.includes(lastChar)) {
      trimmed = trimmed.slice(0, -1);
      continue;
    }

    // Trim trailing closing parens only if unbalanced
    if (lastChar === ')' && closeParens > openParens) {
      trimmed = trimmed.slice(0, -1);
      closeParens--;
      continue;
    }

    // No more trimming needed
    break;
  }

  return trimmed;
}

/**
 * Determine if an index range is within a Markdown link or image.
 *
 * @param {string} text - Line being evaluated.
 * @param {number} start - Start index of match.
 * @param {number} end - End index of match.
 * @returns {boolean}
 */
export function inMarkdownLink(text, start, end) {
  let m;
  linkRegex.lastIndex = 0;
  while ((m = linkRegex.exec(text)) !== null) {
    if (start >= m.index && end <= m.index + m[0].length) {
      return true;
    }
  }
  return false;
}

/**
 * Check if an index range falls inside a wiki-style link.
 *
 * @param {string} text - Line being evaluated.
 * @param {number} start - Start index of match.
 * @param {number} end - End index of match.
 * @returns {boolean} True when the range is within a wiki link.
 */
export function inWikiLink(text, start, end) {
  let m;
  wikiLinkRegex.lastIndex = 0;
  while ((m = wikiLinkRegex.exec(text)) !== null) {
    if (start >= m.index && end <= m.index + m[0].length) {
      return true;
    }
  }
  return false;
}

/**
 * Check if an index range falls inside an HTML comment.
 *
 * @param {string} text - Line being evaluated.
 * @param {number} start - Start index of match.
 * @param {number} end - End index of match.
 * @returns {boolean} True when the range is within an HTML comment.
 */
export function inHtmlComment(text, start, end) {
  const commentRegex = /<!--.*?-->/g;
  let m;
  while ((m = commentRegex.exec(text)) !== null) {
    if (start >= m.index && end <= m.index + m[0].length) {
      return true;
    }
  }
  return false;
}

/**
 * Check if an index range falls inside an HTML semantic code tag.
 * Handles <kbd>, <code>, <samp>, and <var> tags.
 *
 * @param {string} text - Line being evaluated.
 * @param {number} start - Start index of match.
 * @param {number} end - End index of match.
 * @returns {boolean} True when the range is within a semantic code tag.
 */
export function inHtmlSemanticTag(text, start, end) {
  const semanticTagRegex = /<(kbd|code|samp|var)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi;
  let m;
  while ((m = semanticTagRegex.exec(text)) !== null) {
    if (start >= m.index && end <= m.index + m[0].length) {
      return true;
    }
  }
  return false;
}

/**
 * Check if an index range falls inside a LaTeX math expression.
 * Handles both inline ($...$) and block ($$...$$) math expressions.
 * Distinguishes between LaTeX math and shell variables like $value.
 *
 * @param {string} text - Line being evaluated.
 * @param {number} start - Start index of match.
 * @param {number} end - End index of match.
 * @returns {boolean} True when the range is within a LaTeX math expression.
 */
export function inLatexMath(text, start, end) {
  // Check for inline math expressions ($...$)
  const inlineMathRegex = /\$([^$]+?)\$/g;
  let m;
  while ((m = inlineMathRegex.exec(text)) !== null) {
    const content = m[1];
    const isMathLike =
      /[\\{}^_]/.test(content) || // Contains LaTeX special characters
      /[a-zA-Z][+\-*/=<> ]/.test(content) || // Contains variables in equations
      / [+\-*/=] /.test(content) || // Contains operators with spacing
      !/^\d+(\.\d+)?$/.test(content.trim()); // Not just a number (price)

    if (isMathLike && start >= m.index && end <= m.index + m[0].length) {
      return true;
    }
  }

  // Check for block math expressions ($$...$$) on a single line
  const blockMathRegex = /\$\$([^$]|\$[^$])*\$\$/g;
  blockMathRegex.lastIndex = 0; // Reset regex state
  while ((m = blockMathRegex.exec(text)) !== null) {
    if (start >= m.index && end <= m.index + m[0].length) {
      return true;
    }
  }

  // If the line contains common LaTeX math functions, it's likely math-related.
  if (/\\(?:sum|frac|int|lim|sqrt|sin|cos|log|alpha|beta|gamma|delta|theta|pi|sigma)\b/.test(text)) {
    return true;
  }

  return false;
}

/**
 * Heuristically determine if a string looks like a file path.
 * This is used to reduce false positives from natural language
 * that can resemble a path (e.g., "pass/fail", "read/write").
 *
 * @param {string} str - Text to evaluate.
 * @returns {boolean} True if the string resembles a file path.
 */
export function isLikelyFilePath(str) {
  // Paths must contain a slash.
  if (!str.includes('/')) {
    return false;
  }

  // Paths with spaces are uncommon in un-quoted prose.
  if (/\s/.test(str)) {
    return false;
  }

  const segments = str.split('/');

  // Reject if all segments are numeric (e.g., "1/2", "2023/10/15").
  // Allows for empty segments from leading/trailing slashes.
  if (segments.every((s) => /^\d+$/.test(s) || s === '')) {
    return false;
  }

  // Common option/alternative patterns that should not be treated as paths
  const commonOptionPatterns = [
    'on/off', 'true/false', 'yes/no', 'read/write', 'input/output', 'pass/fail',
    'enable/disable', 'start/stop', 'open/close', 'get/set', 'push/pull',
    'left/right', 'up/down', 'in/out', 'and/or', 'either/or', 'http/https',
    'import/export', 'GET/POST', 'PUT/POST', 'PUT/PATCH', 'CREATE/UPDATE',
    'add/remove', 'insert/delete', 'show/hide', 'expand/collapse', 'min/max',
    'first/last', 'prev/next', 'before/after', 'old/new', 'src/dest',
    'source/target', 'from/to', 'client/server', 'local/remote', 'dev/prod',
    // Issue #89: Additional non-path patterns
    'integration/e2e', 'value/effort', 'feature/module', 'added/updated',
    'adapt/extend', 'start/complete', 'lowest/most', 'pass/fail',
    // Technology choice patterns (not paths)
    'npm/node.js', 'client/device/os',
    // Issue #round10: Format listings and prose alternatives (not file paths)
    'csv/json', 'csv/json/markdown', 'json/xml', 'html/css', 'js/ts',
    'pages/documents', 'files/folders', 'users/groups', 'roles/permissions',
    'read/write/execute', 'owner/group/other'
  ];

  // Check if this matches a common option pattern (case-insensitive)
  if (commonOptionPatterns.includes(str.toLowerCase())) {
    return false;
  }

  // Detect capitalized enumeration patterns (e.g., "Essential/Useful/Nice-to-have", "Heavy/Moderate/Light")
  // These are option sets, not file paths. Pattern: starts with capital letter, contains multiple slashes
  if (segments.length >= 2) {
    const allCapitalized = segments.every(s => /^[A-Z]/.test(s));
    const hasMultiWordSegments = segments.some(s => s.includes('-'));
    const allShortSegments = segments.every(s => s.length <= 8); // Data/API, Value/Effort

    if (allCapitalized && (segments.length >= 3 || hasMultiWordSegments || allShortSegments)) {
      // This looks like an enumerated option set (Essential/Useful/Nice-to-have)
      return false;
    }
  }

  // Detect BDD-style patterns (GIVEN/WHEN/THEN)
  if (segments.length >= 2 && segments.every(s => /^[A-Z]+$/.test(s))) {
    return false;
  }

  // For simple "a/b" paths without file extensions, be more skeptical.
  if (segments.length === 2 && !/\.[^/]+$/.test(segments[1])) {
    // Avoids flagging common short phrases like "on/off", "i/o".
    if (segments[0].length <= 2 || segments[1].length <= 2) {
      return false;
    }

    // Additional heuristics for two-segment paths:
    // If both segments are common English words, it's likely an option pattern
    const [first, second] = segments.map(s => s.toLowerCase());
    if (commonConceptualWords.includes(first) && commonConceptualWords.includes(second)) {
      return false;
    }
  }

  // Issue #89: Additional heuristic - check for known directory prefixes
  // Real file paths typically start with directory indicators like src/, docs/, tests/, etc.
  // If it's a two-segment path without an extension and doesn't start with a known directory,
  // and doesn't look like a typical file path pattern, it's likely not a path
  if (segments.length === 2 && !/\.[^/]+$/.test(segments[1])) {
    const firstSegmentLower = segments[0].toLowerCase();

    // Check if it starts with a known directory or contains path-like indicators
    const hasDirectoryPrefix = knownDirectoryPrefixes.includes(firstSegmentLower);
    const hasPathIndicators = /^\.\.?\//.test(str) || /^\//.test(str) || /^~\//.test(str);

    if (!hasDirectoryPrefix && !hasPathIndicators) {
      // This looks more like a conceptual pair or category than a path
      return false;
    }
  }

  // Detect prose patterns with slashes that describe lists or combinations
  // e.g., "letters/numbers/hyphens", "tests/lints/quality", "Build/test"
  // These are typically common English words (often plural), not directory names
  const proseListWords = new Set([
    'letters', 'numbers', 'hyphens', 'symbols', 'characters', 'words', 'spaces',
    'tests', 'lints', 'checks', 'builds', 'runs', 'tasks', 'jobs', 'steps',
    'files', 'folders', 'items', 'entries', 'records', 'rows', 'columns',
    'inputs', 'outputs', 'results', 'errors', 'warnings', 'issues', 'bugs',
    'features', 'options', 'settings', 'configs', 'values', 'keys', 'names',
    'build', 'test', 'lint', 'check', 'run', 'start', 'stop', 'deploy',
    'quality', 'performance', 'security', 'safety', 'stability',
    // Issue #round10: Additional prose words for alternatives
    'pages', 'documents', 'users', 'groups', 'roles', 'permissions', 'owner', 'group', 'other',
    'csv', 'json', 'xml', 'html', 'css', 'markdown', 'yaml', 'toml'
  ]);

  // If all segments (lowercase) are common prose words, it's not a path
  const allSegmentsAreProse = segments.every(s => proseListWords.has(s.toLowerCase()));
  if (allSegmentsAreProse) {
    return false;
  }

  // If the majority of segments are prose words and there's no file extension, skip it
  const proseCount = segments.filter(s => proseListWords.has(s.toLowerCase())).length;
  if (proseCount >= segments.length - 1 && !/\.[^/]+$/.test(segments[segments.length - 1])) {
    return false;
  }

  // If all segments (3+) are plain English word shapes with no file extensions,
  // and nothing marks the string as a real path, it's likely natural language.
  // A word shape is 2+ letters, optionally hyphen-joined ("half-stars",
  // "auto-renewal"), so prose alternative lists like "grades/stars/half-stars"
  // or "title/id/year" are not treated as paths (#319). Path signals that
  // override the bail-out: an absolute/relative prefix, or a "to" placeholder
  // segment ("path/to/folder"). Additionally, the broadened word shapes
  // (hyphenated or 2-letter segments) do not exempt a run that also contains
  // a known directory name — "my-app/src/components" and "dist/es/lib" stay
  // paths — while runs of plain 3+-letter words keep the pre-existing prose
  // treatment even when directory-like ("models/views/controllers", see the
  // passing fixture).
  const nonEmptySegments = segments.filter(s => s !== '');
  const isAbsoluteOrRelative = /^[/~.]/.test(str);
  const hasPlaceholderSegment = nonEmptySegments.includes('to');
  const allPlainWords = nonEmptySegments.every(s => /^[a-zA-Z]{3,}$/.test(s));
  const hasKnownDirectorySegment = nonEmptySegments.some(
    s => knownDirectoryPrefixes.includes(s.toLowerCase())
  );
  if (
    !isAbsoluteOrRelative &&
    !hasPlaceholderSegment &&
    nonEmptySegments.length >= 3 &&
    nonEmptySegments.every(s => /^[a-zA-Z]{2,}(?:-[a-zA-Z]+)*$/.test(s)) &&
    !nonEmptySegments.some(s => /\.\w+$/.test(s)) &&
    (allPlainWords || !hasKnownDirectorySegment)
  ) {
    return false;
  }

  // A likely path should contain at least one letter.
  return /[a-zA-Z]/.test(str);
}
