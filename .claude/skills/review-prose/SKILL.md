---
name: review-prose
description: Review the prose a change adds or edits (doc comments, comments, markdown, test names, the page's own text) against the writing conventions in CLAUDE.md, and fix every violation. Run before every commit over the staged diff, and by hand over a branch or a pull request.
argument-hint: "[revision range]"
---

# Review prose

The writing conventions live in [`CLAUDE.md`](../../../CLAUDE.md). This skill
says how to check a diff against them. It does not restate them, so read them
from the file every time rather than from memory.

## 1. Settle the diff

- Given a revision range as an argument, review `git diff <range>`.
- Before a commit, review the staged diff, `git diff --cached`.
- Otherwise, review the working tree against `origin/master`:
  `git diff "$(git merge-base origin/master HEAD)"`.

## 2. Read the conventions

Read `CLAUDE.md` whole. Every section about how prose is written applies, and
so does every section that governs one kind of doc. Two of them are narrower
than the rest and have to be settled first: the writing section separates docs
somebody reads without cloning from the rest, and the test section puts a
test's documentation above the test rather than inside its body. Settle which
kind each passage is before applying the others.

## 3. Collect the passages

The prose under review is every passage the diff adds or edits. Among the
kinds:

- doc comments and comments in TypeScript, and the comments in GLSL;
- markdown, this skill and the other skills included;
- the text the page shows: a control's label, a tour stop's wording, a
  readout's sentence, an error screen;
- test names, and the comments inside a test;
- comments in the `justfile`, in the workflows and in the shell of
  `.githooks/`.

Read each passage whole, not only its changed lines. Read the untouched
passages next to it as well: a passage inserted between two others can turn an
unchanged "the case below" into a reference to the wrong item.

## 4. Check every passage against every convention

Take the conventions one at a time, and check every passage in the diff against
each one. Reading a passage once against all of them at once checks it only
against the few that come to mind.

Where a convention names a search, run it over the files in the diff, and judge
each hit by reading it whole rather than counting hits.

Two searches are worth running over any diff that touches prose:

```bash
git diff --cached -U0 | grep -nP '^\+.*[\x{2014}\x{2013}]'
git diff --cached -U0 | grep -niE '^\+.*(likewise|ditto|the same|as well|above|below)'
```

The first finds an em dash or en dash, which the conventions forbid between
clauses. The second finds the words that carry a dangling comparative or a
positional reference. Most hits of the second are innocent, a threshold or a
back-reference inside its own passage, so read each one.

## 5. Fix

Rewrite each violation where it is written, then read the rewrite against the
conventions again, since a rewrite can break a convention the original kept.

Before rewriting a passage, search the repository for a phrase of it. A copy
elsewhere can mean that a test holds the passage to a fixed text, and the gate
then fails on a rewrite of one copy. The page's own text is where this happens:
a sentence in a tour stop or a readout can be what a test asserts. Either
rewrite every copy together, or leave the passage and name it in the report.

A fix to a TypeScript file goes through `just all` like any other change to one.

## 6. Report

List each violation: where it is, which convention it breaks (by heading), and
how it was fixed. If the diff held none, say so.
