/**
 * @fileoverview Rule to detect empty list items (common Word-to-Markdown conversion artifacts).
 */

/**
 * @typedef {import("markdownlint").Rule} Rule
 * @typedef {import("markdownlint").RuleParams} RuleParams
 * @typedef {import("markdownlint").RuleOnError} RuleOnError
 */

/** Token types micromark uses for a list. */
const LIST_TYPES = new Set(["listOrdered", "listUnordered"]);

/** Matches an HTML comment, including one left unterminated. */
const HTML_COMMENT_PATTERN = /<!--[\s\S]*?(?:-->|$)/g;

/**
 * Reports whether a token carries rendered list item content.
 *
 * Any block that renders something counts: a paragraph, blockquote, code
 * block, table, heading, thematic break, HTML block, and so on. A block whose
 * only text is its own syntax does not. An HTML block holding only comments
 * renders an empty bullet, so a comment-only item such as "- <!-- note -->"
 * counts as empty, as do a bare "- >", "- #", or an empty fenced code block.
 * A nested list only counts when one of its own items carries content, so
 * "1. 1." (an empty inner marker) stays empty however deep the nesting goes.
 * @param {object} token - Micromark token that follows a list item marker
 * @returns {boolean} True when the token carries content
 */
function carriesContent(token) {
  // A list inside a blockquote repeats the ">" prefix between its items.
  if (token.type === "blockQuotePrefix") {
    return false;
  }
  if (LIST_TYPES.has(token.type)) {
    return listCarriesContent(token);
  }
  if (token.type === "htmlFlow") {
    return token.text.replace(HTML_COMMENT_PATTERN, "").trim() !== "";
  }
  // The ">", "#", and fence characters are syntax, so test what the construct
  // holds rather than its raw text.
  const children = token.children || [];
  if (token.type === "blockQuote") {
    return children.some((child) => carriesContent(child));
  }
  if (token.type === "atxHeading") {
    return children.some((child) => child.type === "atxHeadingText");
  }
  if (token.type === "codeFenced") {
    return children.some(
      (child) => child.type === "codeFlowValue" && child.text.trim() !== "",
    );
  }
  // Indent, line endings, and blank lines are whitespace and render nothing.
  return token.text.trim() !== "";
}

/**
 * Reports whether the item whose marker sits at `prefixIndex` carries content.
 * The item owns every sibling up to the next marker, so the walk steps past
 * blank lines and indentation rather than reading only the next sibling.
 * @param {object[]} children - Child tokens of a list
 * @param {number} prefixIndex - Index of the item's listItemPrefix
 * @returns {boolean} True when the item carries content
 */
function itemCarriesContent(children, prefixIndex) {
  for (let i = prefixIndex + 1; i < children.length; i++) {
    if (children[i].type === "listItemPrefix") {
      return false;
    }
    if (carriesContent(children[i])) {
      return true;
    }
  }
  return false;
}

/**
 * Reports whether deleting the item's line is a safe fix. It is only when the
 * line holds nothing but the item's own marker and every token the item owns
 * is whitespace. Otherwise the line also holds a parent marker ("- -") or the
 * item owns text on other lines (a multiline comment), and deleting the line
 * would drop the parent or expose the rest, so the item is reported unfixed.
 * @param {string} line - Source line holding the item's marker
 * @param {object[]} children - Child tokens of a list
 * @param {number} prefixIndex - Index of the item's listItemPrefix
 * @returns {boolean} True when the whole line can be deleted
 */
function isLineDeletable(line, children, prefixIndex) {
  if (line.trim() !== children[prefixIndex].text.trim()) {
    return false;
  }
  for (let i = prefixIndex + 1; i < children.length; i++) {
    if (children[i].type === "listItemPrefix") {
      break;
    }
    if (children[i].text.trim() !== "") {
      return false;
    }
  }
  return true;
}

/**
 * Reports whether any item of a list carries content.
 * @param {object} list - Micromark list token
 * @returns {boolean} True when at least one item carries content
 */
function listCarriesContent(list) {
  const children = list.children || [];
  return children.some(
    (child, i) =>
      child.type === "listItemPrefix" && itemCarriesContent(children, i),
  );
}

/**
 * Main rule implementation using micromark tokens.
 * Detects list items with no rendered content, at any nesting depth.
 * @param {RuleParams} params - Parsed Markdown input
 * @param {RuleOnError} onError - Callback to report violations
 */
function noEmptyListItems(params, onError) {
  // "1. 1." puts an empty outer and an empty inner marker on one line; both
  // would delete the same line, so report each line once.
  const reportedLines = new Set();

  /**
   * Validates every item of every list among the tokens, recursively.
   * @param {object[]} tokens - Micromark tokens to walk
   */
  function walk(tokens) {
    for (const token of tokens) {
      if (LIST_TYPES.has(token.type)) {
        const children = token.children || [];
        children.forEach((child, i) => {
          if (child.type !== "listItemPrefix") {
            return;
          }
          const lineNumber = child.startLine;
          if (itemCarriesContent(children, i) || reportedLines.has(lineNumber)) {
            return;
          }
          reportedLines.add(lineNumber);
          const line = params.lines[lineNumber - 1];
          onError({
            lineNumber,
            detail: "Empty list item found",
            context: line.trim(),
            fixInfo: isLineDeletable(line, children, i)
              ? { deleteCount: -1 }
              : undefined,
          });
        });
      }
      // markdownlint re-parses HTML block content into children; those are
      // not real lists in the document, so do not descend into them.
      if (token.type !== "htmlFlow") {
        walk(token.children || []);
      }
    }
  }

  walk(params.parsers?.micromark?.tokens || []);
}

/** @type {Rule} */
export default {
  names: ["no-empty-list-items", "ELI001"],
  description: "Empty list items are not allowed",
  tags: ["lists", "blank_lines"],
  parser: "micromark",
  function: noEmptyListItems,
};
