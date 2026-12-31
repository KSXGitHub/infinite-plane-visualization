---
name: coverage-holes
description: Run the unit tests under coverage, find the code a change adds that no test runs and the branches it adds that no test takes both ways, and settle each hole by adding the test that reaches it or deleting it as dead code. Run before pushing a change that adds or edits TypeScript.
argument-hint: "[revision range]"
---

# Coverage holes

Code a change adds that no test runs, or a branch it adds that no test takes
both ways, is most often a case the tests miss or code that nothing can reach.
This skill finds those holes and settles each one.

## 1. Run the tests under coverage

```bash
just coverage
```

It runs the unit tests through Node's own coverage and writes
`coverage/lcov.info` along with a summary per file. Nothing is installed: the
counting is V8's, which the test runner turns into line, branch and function
counts.

Coverage measures only what a test imports. A module the tests never import
does not appear in the report at all, which reads as silence rather than as a
hole, so check the file list before reading the numbers: a file the change adds
lines to and the report does not name was never loaded, and the hole to settle
first is that no test imports it.

## 2. Find the holes the change adds

Given a revision range as an argument, the change is that range. Otherwise it
is the working tree against where the branch left `master`:

```bash
git diff --stat "$(git merge-base origin/master HEAD)"
```

Read the report against that diff. A hole is the change's when it falls on a
line the change adds or rewrites. A line the change moves counts as added, so a
refactor can bring a hole that was already there into the change; settle it
anyway, since nothing else will.

The kinds of hole, in the order they are worth reading:

- **A run of lines** that never ran.
- **A branch** that was never taken one of its two ways, on a line that ran.
  The condition of an `if`, each operand of `&&` and `||`, each arm of `?:`,
  and the right side of `??` are each a branch.
- **A function** that was never called.

A branch is the one to read closely. A line that ran tells you nothing about a
condition that was always true, and that condition is where a wrong comparison
hides.

## 3. Settle each hole

For each hole, find the input that would reach it, which for a branch is the
input that gives it the value it never had. Read the callers and the types, not
only the function the hole is in.

Before settling that no input reaches a hole, check it. Which inputs reach a
piece of code is easy to misjudge by reading. Plant a `throw new Error` with a
message of its own at the hole, or under the condition where it has the value
it never had, run the whole suite, and then undo it. A test that fails with
that message reaches the hole, and its input is the case to add.

- **An input reaches it.** The tests miss a case. Add the test that reaches the
  hole, and write it to the conventions in `CLAUDE.md`.
- **No input reaches it.** The code is dead. Delete it, along with whatever
  existed only to serve it. Where the branch is one the types could rule out,
  prefer changing the types so that it cannot be written. Where nothing reaches
  it only because of a guard elsewhere, name that guard in a comment where the
  code was, and add a case that fails when the guard is loosened. Loosen the
  guard to see that case fail, as the
  [`mutation-test`](../mutation-test/SKILL.md) skill describes.
- **Only a failure of the environment reaches it**, such as a fetch that the
  browser refused or a WebGL context the driver would not give. Keep it, and
  name it in the report so that a reader knows it was weighed.
- **Only a GPU reaches it.** A unit test has no WebGL context, so the code that
  issues draw calls is not reachable from one. Keep it, name it in the report,
  and check instead that the calculation it draws from is a function the tests
  do reach. Where it is not, separating the calculation from the draw call is
  the fix.

Then run the coverage again and check that every hole is either gone or named
in the report.

A new test or a deletion is a change like any other, so finish with `just all`.

## 4. Report

List each hole: where it is, which kind of hole it was, and what was done.
