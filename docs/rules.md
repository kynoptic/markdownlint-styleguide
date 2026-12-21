# Rule catalogue

Custom markdownlint rules for documentation. Each rule has an ID, autofix capability, and configurable options. See the [configuration reference](configuration.md) for preset tiers and global options.

## Rules

| Rule | ID | Autofix | Description |
|------|----|---------|-------------|
| `sentence-case-heading` | SC001 | Yes, withheld when unsafe | First word capitalized, rest lowercase except acronyms |
| `backtick-code-elements` | BCE001 | Yes | Wrap code-like terms in backticks |
| `no-bare-url` | BU001 | Yes | Autolink or wrap bare URLs |
| `no-dead-internal-links` | DL001 | No | Validate internal file and anchor links |
| `no-literal-ampersand` | NLA001 | Yes, withheld in open quotes | Replace literal `&` with "and" |
| `no-empty-list-items` | ELI001 | Bare markers only | Flag empty list items |
| `date-time-consistency` | DTC001 | Yes | Validate weekdays, `EST`/`EDT`, UTC offsets |

## Behavior shared by all rules

Rules that scan line by line share one helper, so none of them reports text inside a fenced code block (opened with three or more backticks or tildes and closed by a fence of the same character at least as long), an indented code block, an HTML comment (including one spanning several lines), or YAML frontmatter. Each rule section below lists the further spans that rule skips. The [shared line-scanning context decision](adr/adr-005-shared-line-scanning-context.md) records the design.

When a rule cannot be sure its automatic fix is safe, it still reports the violation but attaches no fix, so `--fix` leaves that line as written. The [withheld-fix decision](adr/adr-007-withhold-uncertain-autofixes.md) explains why the rules decline rather than repair.

SC001, BCE001, BU001, and NLA001 also score each fix for confidence. A fix that scores below the auto-fix threshold, 0.7 by default, is withheld the same way and may go to the needs-review report; the [autofix safety settings](configuration.md#autofix-safety-tuning) describe the tiers and how to tune them per rule.

## `sentence-case-heading` (SC001)

Flag ATX headings and bold list-item labels that are not in sentence case: first word capitalized, everything else lowercase unless it is a configured acronym or proper noun.

Configure with `acronyms` (terms that must be uppercase) and `properNouns` (terms whose capitalized form is allowed).

```jsonc
{
  "sentence-case-heading": {
    "acronyms": ["API", "JSON", "HTML"],
    "properNouns": ["JavaScript", "TypeScript", "GitHub"]
  }
}
```

Words like "Skill", "Feature", or "Workspace" that your project uses as capitalized product terms should be added to `properNouns`. The rule cannot distinguish the common noun "skill" from a product concept "Skill" without project-specific context.

```jsonc
{
  "sentence-case-heading": {
    "properNouns": ["Skill", "Workspace", "Pipeline"],
    "acronyms": ["API"]
  }
}
```

The deprecated `specialTerms` key still works as an alias for `properNouns` but emits a console warning; migrate to `acronyms`/`properNouns`.

### Bold list-item labels

A bold span is checked only in an item with a `-` marker, only when it is the first text in the item after any leading emoji or symbols, and only the first bold span in that item. `- 🔐 **Secrets scanner**: details` is checked; `- See the **Release Notes** page`, `- Step 4: **Open Settings**`, and items with `*`, `+`, or numbered markers are not.

A label followed by an em or en dash skips the first-word check, so `- **url** — the address` passes, but its later words are still checked. A label followed by a colon gets the same first-word exemption only when it is one token that starts lowercase or looks like code, such as `- **node.js**: the runtime`; `- **the config file**: details` is reported.

### Headings the rule skips

The whole heading is left unchecked when it:

- Is line 1 of a file named `README.md`, `AGENTS.md`, or `CLAUDE.md` in any folder and any letter case, since that heading is the project title. Later headings in the file are checked.
- Is enclosed in brackets, such as `## [Unreleased]`.
- Starts with a quoted string followed by a lowercase word, such as `## "npm test" fails silently`.
- Starts with a code span, such as ``## `npm` install steps``.
- Is mostly code: code spans and parenthesized all-caps tokens make up more than 40% of its text.
- Is a filename or file path alone (`### config.yaml`, `### docs/setup.md`), or starts with an all-caps filename (`## SKILL.md format`).
- Starts with an emoji followed by a numbered item, such as `## 🔧 1. getting started`.
- Is a form-field label such as `## name (required)` or `## timeout (optional)`.
- Contains no letters, such as a version number.

### First word

- **Leading emoji** – Ignored for the check and kept by the fix, so `# 🚀 Quick start` passes.
- **Leading number** – A heading that starts with a number or a step label such as `5a` is checked from the next word, which must be capitalized. A four-digit year is the exception: `## 2031 planning notes` passes either way.
- **Leading placeholder** – A bracketed placeholder such as `[Project Name]` is kept as written and the words after it are checked.
- **Code-shaped first words** – A lowercase kebab-case name (`acme-cli setup guide`) and a short all-caps term (`TL;DR`) are accepted as written.
- **After a colon** – The first word after a colon may be capitalized, so `## Step 2: Configure the server` passes.

### Later words

- **Acronyms** – A configured or built-in acronym must be uppercase. A lowercase or mixed-case form is reported and fixed to the configured form.
- **Proper nouns** – A configured proper noun may be capitalized, and its lowercase common-word form is also accepted.
- **Words that read both ways** – Built-in terms that are both a common word and a product name, such as Go, Swift, and Rust, pass in either casing. The [advisory-findings decision](adr/adr-009-no-advisory-findings.md) explains why the rule does not ask for a review instead.
- **GitHub alert words** – `NOTE`, `TIP`, `IMPORTANT`, `WARNING`, and `CAUTION` are accepted in capitals; lowercase use, as in `## Use the note field`, is ordinary prose.
- **Version words** – `PATCH`, `MINOR`, and `MAJOR` are accepted in capitals, but a fix applied to the same line lowercases them, even when they are listed in `acronyms`.
- **Mixed tokens** – A hyphenated word whose segment is a configured acronym (`high-SSO`), a token containing a digit (`25KB`), and an all-caps filename (`LICENSE.md`) are accepted as written.
- **Quoted text** – Text inside single quotes, such as `'Quick Start'`, is kept as written. An apostrophe between letters, as in `Don't` or `it's`, never opens or closes a quote.
- **Formatting words** – Words that name a style, such as "bold" or "italic", are ordinary words and follow sentence case. Rephrase a heading that needs to show emphasis.
- **Letters outside English** – Case rules apply to any script that has letter case, so `Grüne` is lowercased like any other word. Scripts without case, such as Chinese, are never reported.

`ignoreAfterEmoji` (default `false`) checks only the text before the first emoji, for status headings such as `## Release plan 🚧 Waiting On Review`. An emoji inside a code span does not count, and the fix changes only the text before the emoji.

### Code identifiers

A token shaped like code keeps its casing and is not reported:

- Names in camel or Pascal case with an inner capital, such as `useEffect`.
- Lowercase `snake_case` names, such as `user_name`.
- Underscore names that start with a capital, when a segment has an inner capital or is an acronym spelled in uppercase in the built-in or configured term table, at any length: `HTTP_Client`, `HTTPS_Client`, and `IO_Error` once `IO` is in `acronyms` or `properNouns`.

An underscore inside a word is part of the word, not emphasis, matching CommonMark. Ordinary words joined by an underscore (`New_York`), unrecognized acronym pairs (`ABC_Def`), and all-caps constants (`MAX_RETRIES`) are still reported.

### Automatic fix

The fix sentence-cases the line word by word and keeps every protected token as written, so `## Working with ACME Data` becomes `## Working with ACME data`. A protected token changes only to the casing an `acronyms` entry or the built-in dictionary sets for it. These tokens are protected:

- A token with an underscore between letters, such as `MAX_RETRY_COUNT`.
- A path: two or more slashes; a `./`, `../`, `~/`, or `/` prefix; or a lowercase segment followed by a capitalized one, such as `docs/Guide`.
- A filename whose extension is one to ten letters or digits starting with a letter, such as `Report.tex`.
- An acronym-shaped token in mixed-case text: two or more capitals in a row, capitals mixed with digits (`FY31`), or a capital after a lowercase letter.
- A code identifier as described above.

The fix also leaves alone words the check accepts: a possessive (`VPN's`, `Morgan's`), the pronoun `I`, and, in a heading, a capitalized word right after the first colon, em dash, en dash, or ampersand, as in `## Priority 1: Critical fixes`. A separator inside a code span, link, emphasis, or quote counts as the first one, and a bold label gets no separator allowance, because the bold-label check has none. A guard checks every candidate and withholds any fix that would still change a protected token.

A heading or bold label written entirely in capitals is sentence-cased normally, so `## INSTALL THE TOOL` becomes `## Install the tool`; an underscore name or path inside it is still kept. A single slash between two ordinary words (`Files/Folders`) is prose and is fixed. Punctuation around a word is kept, so `(SSO)` stays intact. A proper noun with deliberate inner capitals (`qBitTool`) is kept as written, and so is a miscased variant of it; the fix does not correct one to the other.

Known limits:

- A word the check reports but the fix protects, such as an unconfigured `MAX_RETRIES`, stays reported after `--fix`.
- A lone all-caps word in mixed text, as in `- **Common PATTERNS reference**`, is reported without a fix.
- Acronyms inside an all-caps heading are lowercased: `## CONFIGURE HTTP/HTTPS ACCESS` becomes `## Configure http/https access`.
- Words inside parentheses are not checked, but a fix applied to the same line still lowercases them: `## Release Notes (Optional Step)` becomes `## Release notes (optional step)`.
- A capitalized name not listed in `properNouns` is lowercased, as the check reports it: `## Meeting With Morgan` becomes `## Meeting with morgan`.

## `backtick-code-elements` (BCE001)

Flag code-like elements in prose that are not wrapped in backticks: file paths, filenames, function calls, commands such as `npm install`, command flags, environment variables, and import statements.

Enable `detectPascalCase` (boolean, default `false`) to flag PascalCase identifiers; it is opt-in because product and brand names frequently use PascalCase and would produce false positives.

A product-style name made of a lowercase `e` or `i` and one capitalized word (`eLedger`, `iTicket`) is not flagged, as with `eBay` and `iPhone`. Other one-letter prefixes (`xCoordinate`) are still flagged, and a Hungarian-style code name such as `iCount` goes unflagged.

```jsonc
{
  "backtick-code-elements": {
    "detectPascalCase": false
  }
}
```

The rule favors missing a real code term over flagging prose; the [precision decision](adr/adr-010-precision-over-recall.md) records why. Add a project term the rule misreads to `ignoredTerms`.

### What counts as a path

A token with a slash is a path only with positive evidence: a filename extension (`src/index.js`), a `~/` prefix (`~/.config/tool`, matched as one unit), or a first segment that is a known directory name such as `src`, `docs`, or `tests` (`docs/guide`). These are not paths:

- Numbers and dates (`1/2`, `2031/10/15`).
- Option pairs and enumerations (`on/off`, `pass/fail`, `Essential/Useful/Optional`).
- Three or more plain words (`voice/tone/formatting`).
- Any other two-segment pair with no extension. The cost is that a real directory outside the known list, such as `k8s/deployments`, is not flagged.

### What the rule leaves alone

- Anything inside inline code, a `<kbd>`, `<code>`, `<samp>`, or `<var>` element on one line, or a bracketed placeholder not followed by `(`, such as `[DEVICE_NAME]`.
- URLs with a protocol, which belong to BU001, and domain names in prose (`Example.com`). A name ending in a file extension, such as `config.yaml`, is still a filename.
- A path or name directly after `@`, which covers `@docs/guide.md` imports, scoped package names, and email addresses.
- English suffixes written with a hyphen, such as `-ism`, `-like`, `-based`, and `-ing`. Real flags such as `-v` and `--verbose` are still flagged.
- A hyphenated word joined to emphasis or a code span, such as `*Acme*-style` or `` `Reports`-level ``. A flag after emphasis, as in `*git* --verbose`, is still flagged.
- A match followed directly by a letter outside ASCII, so a phonetic spelling like `sim-pəl` is not split into a flag.
- Words joined by an ellipsis (`wait...done`).
- "import" used as an English verb or noun, as in "import data from the old system", including before a past-tense or participle verb, as in "the billing import shown above". `import os` is still flagged, and so is `import x from 'y'` whatever the imported name.
- Plural acronyms (`PDFs`, `APIs`) and scientific or unit terms with an inner capital (`pH`, `mL`).

### Automatic fix

The fix wraps the detected element in backticks. Two results are rejected outright for every pattern: wrapping a URL in a code span, and inserting a backtick mid-token at a letter or apostrophe boundary.

## `no-bare-url` (BU001)

Flag bare URLs in prose. The autofix wraps them in angle brackets (`<https://example.com>`).

The rule scans each line's raw text, so it needs no markdown-it `linkify` setting. It skips the spans markdownlint's micromark parser marks as code or markup, so it does not report a URL inside an angle-bracket autolink, inline code (including a code span that wraps onto the next line), a code block, an HTML tag or HTML block, the text of an HTML `<a>` element, a Markdown link or image (its text as well as its destination), or a link reference definition. It also skips a URL whose domain is in `allowedDomains`. A URL written directly before an HTML tag ends where the tag begins, so the fix leaves the tag outside the angle brackets.

## `no-dead-internal-links` (DL001)

Validate internal links to files and heading anchors. Reports links whose target file or `#anchor` does not exist.

```jsonc
{
  "no-dead-internal-links": {
    "allowPlaceholders": true,
    "linkBase": "file",
    "repoRoot": "."
  }
}
```

- `allowPlaceholders` (default `true`): skip links that look like templated placeholders such as `path/to/file` or `TODO`.
- `linkBase` (`"file"` or `"root"`, default `"file"`): resolve relative links such as `docs/guide.md` from the linking file's folder, or from the repository root.
- `repoRoot` (string, default auto-detected): the repository root used when `linkBase` is `"root"`. Auto-detected by walking up to a `.git` marker.

### How link targets resolve

The rule checks inline links and images, reading each destination from markdownlint's micromark parse, so a link title (`[guide](docs/guide.md "Guide")`) and balanced or escaped parentheses in a path (`docs/a(1).md`) are handled as CommonMark does. Reference-style links are not checked. A link inside inline code, a code block, or an HTML block is not checked, since GitHub renders none of them as a link. A query string such as `?plain=1` is dropped before the path resolves. The rule percent-decodes a link path before every other check, so `How%20to.md` finds `How to.md`; a malformed escape such as a bare `%` falls back to the path as written. Angle brackets around a destination, as in `[guide](<How to.md>)`, are removed first. A link without an extension also matches a file with an extension from `allowedExtensions`. Under `linkBase` `"root"`, a link that starts with `/` resolves from the repository root, as GitHub resolves it; under `"file"`, or when no repository root is found, it is checked as an absolute path on disk.

### Placeholders

With `allowPlaceholders` on, a target is skipped when it matches a placeholder pattern in one of three ways. A pattern ending in `/` matches a target it starts, so `path/to/` matches `path/to/file.md`. Any other pattern matches, ignoring case, when it equals the whole target or the target's file name without its extension, so `TODO` matches `todo` and `docs/TODO.md`. A pattern written in capitals, such as `XXX`, also matches as a whole part of the file name between `-`, `_`, or `.`, with the same capitals, so `XXX` matches `adr-XXX-title.md`. A pattern that is only part of a longer name does not match, so a missing `docs/release-workflow.md` or `plans/project-todo.md` is reported. The built-in patterns are `URL`, `link`, `PLACEHOLDER`, `TODO`, `XXX`, `TBD`, `path/to/`, `example.com`, `your-`, `my-`, `workflow`, `task-a`, `task-b`, `task-c`, `filename`, `file-name`, `your-file`, and `example-file`. Because `workflow` is among them, a missing `docs/workflow.md` is not reported. `placeholderPatterns` replaces the built-in list rather than adding to it.

### Anchors

Anchor checks follow GitHub's heading slugs. Unicode letters are kept and punctuation is dropped, so "Diátaxis" becomes `diátaxis` and `evals.json` becomes `evalsjson`. Each space becomes its own hyphen, so "Alpha — Beta" becomes `alpha--beta`, and other whitespace such as a tab is dropped. Hyphens left at the edges stay, so "— Alpha —" becomes `-alpha-`. An ATX closing sequence is dropped before slugging, so `## Foo ##` is `#foo` and a link to `#foo-` is reported.

A repeated heading gets a numbered suffix that skips any number another heading already claimed: after `## Repeat`, `## Repeat 1`, and `## Repeat`, the second "Repeat" is `#repeat-2`. Fragments match case-insensitively in the same file and in other files, and messages show the fragment as written.

Known differences from GitHub: underscores are dropped from slugs where GitHub keeps them (`## my_var` becomes `#myvar`), fragments are not percent-decoded, and headings inside code blocks still count as link targets.

## `no-literal-ampersand` (NLA001)

Flag standalone literal `&` in prose and suggest "and". An ampersand is ignored inside a code block or YAML frontmatter, an HTML entity such as `&amp;`, and any of the six verbatim spans the rule derives per line: an inline code span, a link destination, an HTML comment, an HTML tag, bracketed link text, and a double-quoted string. An unclosed `[` is literal text, so an ampersand after it is flagged.

The rule also skips ATX heading lines and any line containing a built-in brand name written with an ampersand, such as `AT&T` or `Barnes & Noble`; the brand skip covers the whole line, so another ampersand on it is not reported. `exceptions` lists phrases whose ampersand is allowed. Matching is by position, so with `exceptions: ["User & Group"]` the line `User & Group plus dogs & cats` still flags the second ampersand.

Text between a matched pair of straight double quotes is treated as verbatim, so `"Max of CPU & GPU"` is left alone. Quotes pair in order of appearance, so an ampersand following a single unmatched `"` is still flagged. Typographic quotes (`“”`) and single quotes do not create an exemption. A quote that is backslash-escaped, or that sits inside one of the other five spans above, is not counted as a delimiter, so it cannot pair with a later quote and swallow the prose between them. Pairing is per line, so a quoted string that opens on one line and closes on the next gets no exemption and its ampersand is still flagged.

Warnings are unchanged, but no automatic fix is offered on a line that opens a double quote without closing it, or on any later line of the same paragraph or setext heading text until a quote closes it, so a stray inch mark such as `12"` withholds fixes to the end of its paragraph. The open-quote state resets at every block boundary. Known limit: the middle line of a link reference definition title wrapped across three or more lines keeps its fix.

## `no-empty-list-items` (ELI001)

Flag list items with no rendered content at any nesting depth, including items in a list inside a blockquote. An item has content when anything between its marker and the next marker renders: text, or a block such as a blockquote, heading, table, code block with text, or HTML block with text outside comments. These items are empty:

- An item whose only content is HTML comments, since it renders an empty bullet.
- A bare block opener, such as `- >` or `- #`.
- A code block holding nothing but whitespace.
- An item whose only content is another empty marker, such as `1. 1.` or `- -`.

Each line is reported at most once. The automatic fix deletes a line only when it holds nothing but the empty item's own marker and the item spans no other line. Every other empty item is reported without a fix.

Known limits: an empty math block counts as content when the math extension is enabled, and deleting an empty item can re-parent an indented paragraph that follows it after two blank lines.

## `date-time-consistency` (DTC001)

Validate weekday names, `EST`/`EDT` timezone abbreviations, and UTC offsets against the date they describe.

```jsonc
{
  "date-time-consistency": {
    "timezone": "America/New_York"
  }
}
```

The rule reads written dates: an optional weekday, a month name, a day with an optional ordinal, and an optional year, with full or three-letter names, such as `Monday, January 1, 2026` or `Mon, Jan 1st`. Numeric dates such as `2026-01-01` are not read. A time is read when it carries a meridiem and an abbreviation, optionally followed by an offset in parentheses, as in `3:00 PM EST (UTC-5)`.

Checks performed:

- Weekday matches the calendar date (e.g. flag `Monday, January 1, 2026`, since that date is a Thursday).
- `EST`/`EDT` matches whether the date falls in daylight saving time.
- UTC offset matches the stated timezone and date.

A date without a year takes the year of an earlier date on the same line, or `defaultYear` when set; otherwise neither the date nor a time after it is checked, since the weekday depends on a year the text never states.

The numbered date is treated as correct, so the fix changes the weekday, abbreviation, or offset to match it. A time that does not exist on its date (skipped at the spring change) or occurs twice (repeated at the autumn change) is reported without a fix, because only the author knows the intended time.

## See also

- [Custom rule authoring guide](extending.md) — write and register new rules.
- [Configuration reference](configuration.md) — preset tiers and global options.
- [Architecture overview](architecture.md) — module structure and shared helpers.
