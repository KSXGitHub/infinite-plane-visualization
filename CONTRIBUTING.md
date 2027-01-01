# Contributing

The sandbox is a page that draws an infinite plane and lets somebody walk
around on it. [`README.md`](README.md) says what it is. [`CLAUDE.md`](CLAUDE.md)
is the implementation guide, written as rules for an agent; this file is the
same ground covered for a person, and says what to install, what to run and
what a reviewer will look for.

## Getting set up

Node and [just](https://just.systems) are the two things to have, at the
versions `package.json` pins under `engines`. Everything else is a package it
lists, and pnpm comes with Node through corepack at the version
`packageManager` names.

```bash
just install
just install-git-hooks
```

The hooks check a commit message before it is written, which saves a rewrite
later. `just uninstall-git-hooks` puts that back.

`just --list` prints the recipes. The ones worth knowing are `just check` for
the checks that do not build, `just build` to write the site into `dist/`,
`just preview` to serve that on a local port, and `just fix` to apply what the
formatter and the linter can fix themselves.

## Running the page

```bash
just build
just preview
```

Then open the port it prints. Serve it rather than opening `dist/index.html`
from disk: the two sky catalogues are fetched, and a browser refuses that for a
`file:` page.

The page is built for Firefox 136 on a desktop, Safari 17 on iOS and Chrome
120 on Android, each with WebGL2 and no WebGPU. A feature newer than any of
those versions needs a fallback that works without it, not only an `@supports`
branch around it. Safari on iOS is the one to try first: it is the only engine
a browser on that system may use, and it gives a page neither the pointer lock
nor the element fullscreen this page asks for.

## Before you open a pull request

```bash
just all
```

That is the gate: formatting, types, lints, unit tests, and the build. A single
sub-recipe passing is not the same thing.

`just all` draws no pixels, so a change to a shader, to the camera or to
anything the page puts on screen needs a look in a browser too. Build it, serve
it, and compare the views the change touches against what they looked like
before. A change to the layout needs that look on a phone and a tablet as well
as on a desktop, in both orientations, since a phone turned on its side is
about 414 CSS pixels tall.

## What a reviewer looks for

### Correctness over appearance

The sandbox is a set of physical and geometric claims somebody can walk around
in. A shortcut that makes one of those claims wrong is a defect even where the
result looks better.

Two shapes of that recur:

- **Some functions exist twice**, once in TypeScript and once in GLSL, and the
  two must agree. Change one and the other drifts with no error anywhere:
  labels, stars, plants and ground simply stop lining up. The shared GLSL is in
  `src/shaders/common.glsl`, and every TypeScript module that reimplements a
  piece of it says so in its module doc.
- **Formulas written the long way round are deliberate.** Distances here run
  from centimetres to 10²⁷ metres and a GPU has only 32-bit floats, so a
  formula that could be written more simply is often avoiding a subtraction of
  two nearly equal numbers. Before simplifying one, work out what it avoids.

### Every word comes from a catalogue

Nothing outside `src/i18n/` writes a word of English. A module carries a key
and the catalogue turns that key into a sentence, so a sentence carrying a
value is a function of its parts rather than a template with a hole in it:
where the value falls in the sentence differs between languages. Adding a word
means adding it to the `Say` interface and to every catalogue, which the types
will insist on.

### Prose is reviewed like code

[`CLAUDE.md`](CLAUDE.md) holds the writing conventions, and they apply to every
doc comment, code comment, commit message and markdown file. They exist because
prose that breaks them still compiles, lints clean and passes the tests, so a
reviewer is the only check it has. The short version:

- Do not restate in prose a fact the code already states. Nothing fails when
  the code changes and the prose does not.
- Say what something does, not what it resembles. A metaphor borrowed from
  another field states nothing a reader can check.
- Use the same word for the same thing every time, and spell a value the way
  the code spells it.
- Write each passage so it reads on its own, since a reader arrives from a
  search hit rather than in writing order.
- Do not join two clauses with an em dash. Restructure the sentence instead.

### Tests

A test is worth keeping when it fails once the behaviour it claims to pin
breaks. What is worth testing is what can be checked without a GPU: the hash
and the noise, the camera, the light paths, what the crosshair reports, the
wording of a distance, and the state a tour stop leaves behind. Code that mixes
a calculation with a draw call is hard to test and easy to separate: take the
calculation out as a function of its inputs.

A comment describing a whole test goes above it as a doc comment. A comment
inside the body belongs to one line or one region of lines.

`just coverage` writes a report of what the tests reached, which is the quickest
way to find a branch a change added and nothing runs.

## Commit messages

Every commit follows
[Conventional Commits](https://www.conventionalcommits.org/): a
`type(scope): subject` header, the scope optional, and a `!` after the type or
scope for a breaking change.

The subject is one line of at most 72 characters, because GitHub truncates a
longer one and folds the overflow into the body, so the commit reads as a
mangled title and body. Move what does not fit into the body, after a blank
line.

Two things the hook rejects outright. A bare `#123` autolinks against this
repository, so a number meant for another project points at the wrong issue:
write `KSXGitHub/infinite-plane-visualization#123`, `owner/repo#123`, or the
full URL. A bare `@handle` autolinks as a mention, which pings that account
again on every commit, comment and rebase carrying the message: wrap it in
backticks, and put a genuinely intended mention in the pull request instead.

## Licence

By contributing you agree that your work is published under the licence in
[`LICENSE.md`](LICENSE.md).
