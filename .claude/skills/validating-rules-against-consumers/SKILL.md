---
name: validating-rules-against-consumers
description: Measures this repo's custom markdownlint rules on the user's own projects that depend on markdownlint-styleguide, to find false positives, missed problems (false negatives), and unsafe autofixes, then turns each accepted finding into a test with invented text and a rule fix. Use when tuning a rule, checking a rule change before opening its PR, auditing how the rules behave on real documents, or whenever the user asks to try the rules on their other repos, even if they only say "run it on my projects" or "what is it getting wrong". Not for cleaning up one project's Markdown (run that project's lint:md:fix) or for adding lint to a project's CI.
---

# Validating rules against consumers

Run the rules over read-only copies of the user's consumer projects, classify what they report and what they miss, and encode every accepted finding as a failing test before changing a rule. This is the runnable form of the loop in `docs/testing.md#false-positive-validation`.

Assumes house conventions: TDD and `testing-standards`, and the "Private text" section of `AGENTS.md`.

These hold for the whole task:

- **Nothing from a consumer enters this repo.** Tests, fixtures, docs, commit messages, and PR text carry counts and shapes, with invented tokens of the same shape (`## Working with ACME Data` for a heading with an employer acronym, `Morgan` for a person, `team-list@example.org` for an address). The repo is public, and a worker turns every quoted example into a committed test row. Telling the user what you found in chat is fine; the hooks refuse registered private terms in commits, and when one does, rewrite with invented text rather than bypassing it.
- **Copies are read-only and live outside every git repository.** Delete them when the work ends; they hold private documents.
- **Every number carries what it counted**: `412 SC001 reports (lines matching ^.+\.md:[0-9]+ in 9 consumer logs)`, not `412 findings`.

## Gotchas

- **A copy inside this repo lints zero files and reports clean.** Consumers set `"gitignore": true`, this repo ignores `.tmp/`, and markdownlint-cli2 then skips every file and prints `Summary: 0 error(s)`. Put copies under `~/.cache/markdownlint-styleguide/consumers/`, and treat any run whose `Linting: N file(s)` line shows 0 as broken, not clean.
- **`npm run validate:external` is not "what the consumer sees".** It runs five rules (SC001, BCE001, BU001, DL001, NLA001) with default options, ignores each consumer's `specialTerms`, `properNouns`, and preset, and skips ELI001 and DTC001. Use it for a broad first pass. It reads `.markdownlint-styleguide-validation.jsonc` from the working folder or the nearest parent, and the tracked copy at the repo root points at `tests/fixtures`; to scan consumers, run it from the copies' parent folder with an untracked config there, so consumer paths never land in a tracked file.
- **Check what a consumer extends before blaming a rule.** `config.extends` must name a flat preset, `markdownlint-styleguide/<basic|recommended|strict>-markdownlint.jsonc`. A `*-config.jsonc` target nests its rules under `config`, so none of the preset loads and every default rule runs (MD013 at 80 columns among them). Report a consumer on the broken form to the user rather than measuring through it.
- **Lint what the consumer lints.** Run the arguments of the consumer's own `lint:md` script, not a blanket `"**/*.md"`: one consumer's script lints three folders, and a blanket glob read several times as many files and buried it in thousands of reports its CI never sees. A script with no arguments uses the globs in its `.markdownlint-cli2.jsonc`.
- **Resolve settings the way markdownlint does.** Use markdownlint's `readConfig` with the copy's `node_modules/markdownlint-styleguide` symlinked to the checkout under test, so `extends` resolves; hand-merging presets gets `extends` wrong. `readConfig` rejects a `.jsonc` file unless it is given a parser, so pass `jsonc-parser`'s `parse` (a dependency of this repo). A rule the resolved config never names runs with its defaults (`?? true`), as markdownlint runs it.
- **Consumer file names contain spaces.** Count report lines with `^.+\.md:[0-9]+`; a `^[^ ]+` match silently undercounts. Cross-check: parsed lines must equal the `Summary: N error(s)` figure for the same run.
- **Local consumer checkouts are often behind or dirty.** Fetch, then export the remote's `main`; never lint or edit the working checkout. A folder whose `.git` is a file is a worktree of another consumer, so skip it as a duplicate. Archived repos export fine.
- **One consumer can crash a rule** (a heading word that reaches a regex unescaped, for example). Wrap each lint in try/catch so the comparison finishes, and report the crash as a finding.

## Find the consumers

Derive the list each time instead of keeping one, because projects come and go and a stored list leaks names into whatever file holds it:

```bash
grep -l '"markdownlint-styleguide"' ~/Projects/*/package.json
```

Drop this repo, its `-old-history` folder, and any hit whose `.git` is a file.

## Make the copies

For each consumer, export the remote `main` into its own folder. Write the archive to a file rather than piping it, so a failed export can't hide behind `tar`'s exit status:

```bash
git -C ~/Projects/<name> fetch gitea --quiet
git -C ~/Projects/<name> archive -o ~/.cache/markdownlint-styleguide/consumers/<name>.tar gitea/main
mkdir -p ~/.cache/markdownlint-styleguide/consumers/<name>
tar -xf ~/.cache/markdownlint-styleguide/consumers/<name>.tar -C ~/.cache/markdownlint-styleguide/consumers/<name>
```

Then point the copy at the checkout under test, and lint with the checkout's own markdownlint-cli2 from inside the copy, passing the arguments of the consumer's `lint:md` script (`<lint-md-args>`):

```bash
mkdir -p <copy>/node_modules
ln -s <checkout> <copy>/node_modules/markdownlint-styleguide
node <checkout>/node_modules/markdownlint-cli2/markdownlint-cli2-bin.mjs <lint-md-args>
```

Save each consumer's output to a log beside the copies, and record its `Linting:` and `Summary:` lines.

## Pick the mode

| Mode | When | What it compares |
|------|------|------------------|
| Survey | Tuning rules, hunting false positives and false negatives, no specific change yet | Each rule's reports and fixes against what a careful reader would want |
| Differential | A rule changed on a branch | Main's rule against the branch's rule, on the same copies |

### Survey

1. Lint every copy with its own settings (above).
2. Run `--fix` on a second copy of each (`cp -Rc`), diff it against the first, and lint the fixed copy again. The diff shows unsafe edits; the re-lint shows fixes that leave a violation they can't clear.
3. Classify each report as a true hit, a false positive, or ambiguous. Group reports by the flagged word or term first, since a repeated term exposes a class faster than reading reports one by one, then read the source line at the reported `file:line` for any group in doubt: BCE001's `Context` holds only the flagged token, not the sentence around it.
4. Hunt false negatives on purpose, because an empty report proves nothing. For each rule, search the copies for the shape it exists to catch and subtract what it reported; read every remaining hit. Before calling a hit a miss, check `docs/rules.md`: some skips are deliberate (NLA001 skips headings, SC001 skips words in parentheses and a README's first line). A file the linter reported nothing on can't be told apart from one it never read, so state what share of the linted files the search covered. Link reference definitions (`[label]: https://…`) are not bare URLs:

   | Rule | Search for |
   |------|-----------|
   | SC001 | Headings and bold list leads with two or more capitalized words after the first |
   | BCE001 | File names, paths, commands, and flags outside backticks |
   | BU001 | `http://` and `https://` outside angle brackets, link syntax, and code |
   | DL001 | Relative links and `#anchors`; resolve each against the copy |
   | NLA001 | A standalone `&` outside code |
   | ELI001 | List markers with nothing after them |
   | DTC001 | Weekday-and-date pairs, `EST`/`EDT` beside dates, UTC offsets |

5. Reproduce each suspected class with invented text of the same shape, linted with this checkout's rules and a flat preset, outside any consumer. Accept a class only when the invented case behaves like the consumer's; drop or rework one that comes out clean, because the consumer's line differs from your shape in a way that matters.
6. Write the findings up per rule as count, shape, and how many consumers show it. Separate rule bugs from findings a consumer settles in its own config (a product or model name for its `properNouns`) and from real problems in the consumer's documents.

### Differential

1. Create a worktree of `main` under `.claude/worktrees/` (`git worktree add` alone in its call) and run `npm ci` there.
2. For each copy, lint with only the changed rule enabled and that consumer's resolved settings for it, once with the symlink pointing at the branch checkout and once at the `main` worktree.
3. Compare the two reports line by line, then the two `--fix` outputs, then lint each fixed text again.
4. Report added reports, removed reports, and changed fixes, each as counts and shapes. The two arms' totals before any fix must agree with what each measuring script reported; a disagreement means a script is miscounting.

Run this before the first review round and again on each new head of the branch.

## Turn findings into fixes

1. Write the failing test first, with invented text. A false-positive class gets one entry in `tests/features/fp-regression-corpus.test.js`: a fixture that must report nothing, paired with a true positive of the same class that must still be reported, so a fix can't pass by muting the rule. A false negative gets a test in that rule's own test file. Watch each test fail.
2. Fix the rule in the source `docs/testing.md` names for that kind of fix.
3. Run `npm test`, then repeat the measurement and report each consumer's before and after totals with what was counted.

## Clean up

Move the copies, their archives and logs, and any `main` worktree to the Trash by exact path once the findings are written up.

## Integration

- `docs/testing.md` — the false-positive loop and differential comparison this skill runs
- `docs/external-validation.md` — the broad first-pass report script and its settings file
- `pair-reviewing-prs` — the review loop for the PR that carries the rule fix
