// @ts-check

/**
 * Token extraction module for sentence-case-heading rule.
 * Handles parsing and extracting plain text from ATX headings.
 */

// Heading sequence tokens keyed by `startLine:startColumn`, built once per token
// array. Scanning every token for each heading made the rule quadratic in the
// heading count.
const sequenceIndexes = new WeakMap();

/**
 * Extract the plain heading text from tokens.
 * @param {object[]} tokens - Array of micromark tokens
 * @param {string[]} lines - Array of source lines
 * @param {object} token - The current ATX heading token
 * @returns {string} The extracted heading text (HTML comments stripped, whitespace trimmed)
 */
export function extractHeadingText(tokens, lines, token) {
  const lineNumber = token.startLine;
  const lineText = lines[lineNumber - 1];

  let sequences = sequenceIndexes.get(tokens);
  if (!sequences) {
    sequences = new Map();
    for (const t of tokens) {
      if (t.type === 'atxHeadingSequence') {
        const key = `${t.startLine}:${t.startColumn}`;
        // The first token at a position wins, matching what a linear find returns.
        if (!sequences.has(key)) {
          sequences.set(key, t);
        }
      }
    }
    sequenceIndexes.set(tokens, sequences);
  }

  // Try to find the atxHeadingSequence token (the # sequence)
  const seq = sequences.get(`${lineNumber}:${token.startColumn}`);

  if (seq) {
    // Use sequence end column to determine where text starts
    const textStartColumn = seq.endColumn;
    const text = lineText.substring(textStartColumn - 1, token.endColumn - 1);
    return text.replace(/<!--.*-->/g, '').trim();
  }

  // Fallback: use regex to extract text after the # sequence
  const match = lineText.match(/^#+\s*(.*)/);
  return match && match[1] ? match[1].replace(/<!--.*-->/g, '').trim() : '';
}
