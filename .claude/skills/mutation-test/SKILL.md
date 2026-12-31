---
name: mutation-test
description: Check that every test a change adds or edits fails when what it pins is broken, by making temporary mutations and running it. Fix a test that survives a mutation it should catch, and delete a vacuous one. Run before pushing a change that adds or edits tests.
argument-hint: "[revision range]"
---

# Mutation test

A test is worth keeping when it fails once the behaviour it claims to pin
breaks, and passes while that behaviour holds. The steps below break, one at a
time, what each test claims to pin, and run the test to confirm that it fails.

## 1. Start from a clean tree

Commit the work first. Each mutation is undone with `git restore`, which also
discards whatever was not committed, and `git status --short` has to print
nothing before the first mutation.

## 2. Find the tests

Given a revision range as an argument, the change is that range. Otherwise it
is the branch from where it left `master`:

```bash
git diff --stat "$(git merge-base origin/master HEAD)" HEAD
```

The tests under review are every test the change adds or edits, and every case
inside one. A table-driven test holding several rows is several tests: each row
claims something of its own.

## 3. State what each test pins

For each test or case, write down the behaviour it pins, taken from its doc or
its name, and the code that produces that behaviour. A test whose claim cannot
be stated is the first finding.

## 4. Mutate, predict, run

For each claim, make the smallest edit that breaks it, write down the failure
you expect, run the test, and compare. The kinds of mutation:

- **Break the code under test.** Invert the condition the test is about, move a
  threshold by one, swap two arguments, drop a clamp, return before the branch
  runs, or replace a `+` with a `-`. A test that stays green does not pin that
  code.
- **Break the input.** Change a case's input to one the code treats
  differently: the expected value has to change with it. A case that gives the
  same answer either way does not sit where it claims to.
- **Break the expectation.** Edit the value the test compares against. If the
  test still passes, it never compares against it, which happens when an
  assertion is inside a loop that never runs or behind a condition that is
  never true.

The expected failure is the predicted test failing for the predicted reason. A
failure for any other reason means either that the mutation missed its target
or that the test pins something other than its claim. Find out which before
going on.

Run only the test that holds the claim, not the whole suite:

```bash
just test <pattern>
```

A mutation to code fails every test that reaches the code it breaks, not only
the one under review, and each of those failures belongs to the prediction.
Mutations to code cannot share a run: each one changes code that every test
runs through, so a failure does not show which mutation caused it.

Undo each mutation with `git restore <path>` before making the next, and check
that `git status --short` prints nothing.

## 5. Act on each result

- **Fails as predicted.** The test is good. Leave it.
- **Passes.** The test is flawed. Fix it so that the mutation makes it fail:
  add the case that reaches the code, assert the value rather than its
  presence, or point the test at what it was meant to run. Repeat the mutation
  to confirm the fix.
- **Fails some other way.** Find out why before changing the test.
- **Passes under every mutation of its claim.** The test is vacuous, so delete
  it. It asserts something true by construction: an `every` over an empty
  array, a property the type already guarantees, a comparison of a value with
  itself.
- **Fails only where another test with the same claim fails.** If every
  mutation tried fails both, one of them is redundant, so delete it.

A fix or a deletion is a change like any other, so finish with `just all`.

## 6. Report

Give one row per test or case: its claim, each mutation tried, the result, and
what was done about it.
