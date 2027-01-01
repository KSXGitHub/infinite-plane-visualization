# Working on the infinite plane sandbox

This file is the implementation guide. It is also exposed as `AGENTS.md`, a
symlink to it, so that other agent harnesses pick it up. Edit `CLAUDE.md` only.

[`README.md`](README.md) says what the sandbox is and who it is for. This file
says how to change it.

## Publish the built site as an Artifact

**If a session has changed the code of the website, build the site and publish
the result as an Artifact, every time, without being asked.** An Artifact is a
page Claude publishes and hands back as a link; it is a feature of both Claude
(Chat) and Claude Code. The owner reads that link to see the change rather than
cloning, building and serving a copy.

So the last step of such a session is:

1. `just build`, which writes the site to `dist/`.
2. Publish every file of `dist/` as one Artifact, `index.html` included.
3. Give the owner the link.

Publish the built site, never the sources: the page needs one JavaScript bundle
and the two sky catalogues beside it, which is what `dist/` holds and what the
repository root does not.

Every path the page uses is relative, which is what lets the same files serve
from an Artifact's root and from `/infinite-plane-visualization/` on GitHub
Pages. Keep it that way.

A session that changed no code of the website, such as one that only edited
this guide, publishes nothing.

## What the code has to get right

The sandbox is a set of physical and geometric claims that somebody can walk
around in, so **being correct matters more than looking good**. A shortcut that
makes a claim wrong is a defect even where it looks better.

### The same maths exists on the CPU and on the GPU

Some functions are written twice, once in TypeScript and once in GLSL, and the
two must agree. If one changes and the other does not, labels, stars, plants
and ground drift apart with no error anywhere.

The pairs are findable rather than listed: the GLSL that both sides share lives
in `src/shaders/common.glsl`, and every TypeScript module that reimplements a
piece of it says so in its module doc. Among them are the integer hash, value
noise, the forest and meadow functions, the depth value, where falling light
meets the ground, and where a point appears.

The integer hash must use unsigned 32-bit arithmetic on both sides, which in
TypeScript means `Math.imul` and `>>> 0`.

### Formulas written the long way round are deliberate

Distances here run from centimetres to 10²⁷ metres, and a GPU has only 32-bit
floats. `C / (q - X)` where `X + q` would read more simply avoids subtracting
two nearly equal numbers. Do not simplify one of these; check what it avoids
first.

The same thinking produces three more shapes that look odd and are not:

- The viewer's position is reduced modulo each grid spacing in 64-bit on the
  CPU, and the small offsets are sent to the shader. Without it, metre-sized
  detail a light-year away turns into noise.
- The depth value reads the bits of a float as an integer, because they grow
  like its logarithm and, unlike `log2`, never lose the order of two nearby
  distances.
- Powers of ten are a table of literals, because `pow(10., k)` is not exact.

Everything that writes depth must measure it the same way: along the view axis
for straight light, by horizontal distance for falling light.

### Only vertices are bent, so edges must be short

The vertex shader moves each vertex along the light path. The edge between two
vertices is still drawn straight, so a long edge cuts the corner. Every mesh
goes through the splitter, which halves each edge until it is shorter than the
limit, and every new mesh must be defined through the same entry point that
calls it. Skip it and a pier stays straight while the sea under it curves.

### A resting frame averages depth

The final frame of a rest takes four samples per pixel. Where every sample hits
the ground, the ground pass writes the *average* depth. Writing the nearest one
instead hides everything that lies flat on the ground, such as shadows and
wakes.

### Performance

The reference figures, script time only, are 1.3 ms a frame when only life
moves, 2 to 3 ms while turning or walking, and about 10 ms for the first fill
of plants. Placing the stars takes 2 to 3 ms, and up to 10 ms halfway between
perspective and parallel projection with gravity on.

Buffers and typed arrays are reused rather than reallocated in the per-frame
paths. A change that allocates per call in one of them needs a measurement, not
an argument.

What a frame costs beyond its script is proportional to the pixels it covers,
because the ground is solved for every one of them. A handheld packs two or
three of its own pixels into a CSS pixel, so a frame drawn at all of them
costs several times what the same page costs on a desktop, on a weaker GPU.
Where the pointer is coarse the frame therefore starts at one pixel of the
display for each CSS pixel, and the pacer grows it from there on a handheld
that can afford more.

## The shaders are files

Each shader is a `.glsl` file under `src/shaders/`, imported with
`with { type: 'text' }` and inlined into the bundle as a string. TypeScript
types the import from the ambient module declaration in `src/shaders/glsl.d.ts`,
so an import that forgets the attribute is an error rather than an untyped
`any`.

Write GLSL as GLSL. The shared chunk is a file that both the ground shader and
the life shaders import, rather than a region cut out of one of them.

## The browsers to target

Firefox 136 on a desktop, Safari 17 on iOS and Chrome 120 on Android, each
with WebGL2 and no WebGPU. Those are the floors the site is built for, so a
feature newer than any of them needs a fallback that is not merely an
`@supports` branch.

The handheld floors are not Firefox, and their engines differ from it and from
each other, so a feature seen working in one of them is not thereby checked in
the others. Safari on iOS is the one to check first: it is the only engine a
browser on that system may use, and it gives a page neither the pointer lock
nor the element fullscreen this page asks for. What a browser will not do is
found by asking it rather than by reading the user agent, and a control for
something it refuses is taken off the page rather than left to do nothing when
pressed.

## Layout

```text
src/          the page's TypeScript, one concern per file
src/i18n/     the languages the page speaks
src/shaders/  the GLSL, imported as text
tools/        the commands the justfile and the git hooks run
tools/lib/    what those commands are built from
tests/        the unit tests
```

A module says in its first doc comment what it is for. Where two modules want
the same helper, the helper moves into a module of its own rather than being
written twice or exported sideways.

### The frame's controls are laid out by the frame, not by the window

The panel sits beside the frame on a wide window and over the whole screen on
a narrow or a short one, so the frame is not as wide as the window whenever
the panel is beside it. A control that rides the frame is placed by a
container query on the stage rather than by a media query on the viewport, and
the rules that decide where the panel itself goes are the only ones that read
the viewport's own size. `src/boot.ts` decides whether a visit opens with the
panel hidden, and the sizes it decides at are the sizes the panel turns into a
sheet at. A sheet covers the plane, so it is a thing the reader opens and
leaves rather than a part of the sandbox that is kept between visits.

The page is as tall as the viewport that can be seen rather than as tall as
the viewport becomes once the browser's own bars move away, because the bottom
of the page is where the readings and the page's own chrome sit. What the
screen's shape takes off each edge is read once into a custom property per
edge, so a notch or a home indicator covers the frame and never a control.

A finger lands on about 44 pixels, which is larger than a control drawn for a
pointer. Where the pointer is coarse the page's controls are drawn that large,
and nowhere else, so a window narrowed on a desktop is laid out as it always
was.

### The page says nothing in its own words

Every word a reader sees comes from a catalogue in `src/i18n/`, one file per
language filling the `Say` interface. Nothing outside those files writes a
word of English: the modules carry keys, and the catalogue turns a key into
the sentence.

So a sentence that carries a value is a function of its parts rather than a
template with a hole in it, because where a value falls in a sentence differs
between languages. A function that joins a fragment of one language to a value
formatted by another is the fault this shape exists to stop, and a number goes
through `toLocaleString` with the catalogue's own tag.

The markup names its keys in `data-say` and `data-say-attr`, and the English
written beside each key is what a reader sees before any catalogue is applied.
Where a run of text sits beside something the markup keeps, such as a key cap
or a link, that run is its own element with its own key.

Adding a word means adding it to `Say` and to every catalogue, which the types
require. Adding a language means one more file and one more entry in
`src/i18n/index.ts`.

### The sandbox is kept between visits

`src/store.ts` writes the whole sandbox and the language to `localStorage`
while the frame loop runs, and `src/main.ts` reads it back when the page
opens. Its key is reverse-DNS and carries the version of what it holds,
because every page opened from a `file:` URL shares one store, whichever
directory it sits in.

A stored sandbox is read back field by field against the bounds the panel
itself keeps to, and anything that fails is rejected whole: half a setup is a
sandbox nobody chose. So a field added to `Sandbox` is a field to add to
`src/store.ts`, and a bound the panel changes is one to change there too.

Reaching the store can throw rather than answer, which is what a browser with
storage turned off does, and a write can throw where the quota is full. A
refused store becomes one that keeps nothing, so the page runs as it always
does.

### Taking a string apart

Where a string has to be parsed, build the parse from `take*` functions, each
offered a string and either consuming a prefix and handing back the remainder
or declining. The parse that owns its input finishes by requiring the remainder
to be empty; a `take*` never asserts the end of its input.

A regular expression is right for an anchored, total check. It is wrong for a
scan, because what a scan gets wrong is boundaries and repetition, which is
what a regular expression hides. `tools/lib/github-text.ts` is written that
way, and its module doc names the two faults that retired the patterns it
replaced.

### Choosing a collection by observable order

What decides between a `Map` or `Set` and a sorted array is whether anything
depends on the order entries come back out in. Size does not decide it, and at
these sites neither does speed.

That order reaches the reader when it sequences what is drawn, orders a
suggestion, or lands in a generated file. Where no order reaches the reader the
collection is a lookup table, either spelling is correct, and rewriting a
working one from one to the other is noise.

## Validating a change

`just all` is the gate before committing. It checks the formatting, the types,
the lints and the tests, and builds the site. Do not rely on one sub-recipe.

Run `just --list` for the recipes. The ones to know are:

- `just check` runs the formatting, type, lint and test checks.
- `just build` writes the site to `dist/`.
- `just fix` applies what the formatter and the linter can fix.
- `just install-git-hooks` points git at `.githooks/`.

`just all` does not check how the page looks, so a change to the rendering
needs a look as well. Drive a headless Chromium from a throwaway Playwright
script: load the built `dist/index.html` from a local server, set the reduced
motion preference so that life pauses and tour transitions jump to their end,
fix the clock, wait for the resting frame, and screenshot each view the change
touches. Keep the script out of the repository, under `tmp/` or a name matching
`tmp.*`.

Chromium is not proof, and a phone or a tablet is shot by emulating one, which
draws the page at that size without running that browser's engine. So pair a
screenshot with a check of what each browser in the support floor does with
anything recent the change relies on, and shoot a handheld in both
orientations, since a phone turned on its side is about 414 CSS pixels tall
and a control built for a desktop column does not fit across it.

Every one of these checks compares the page against what it was, which is how
a regression is caught while something else is being fixed. None of them finds
a fault it does not model. A press on a slider that moved the value before any
drag began, a panel that covered half a phone, and icons sitting in the corner
of the square a finger hits each passed the overlap sweep and the screenshots,
and each was found by somebody holding a phone. So a change to how the page is
handled is checked by handling it, on the kind of device it is for, and the
automated checks are what hold the rest of the page still while that change
lands.

A comparison of two screenshots can differ in the text without the page having
changed, because a glyph lands on different sub-pixels between runs. Shoot a
build against itself before calling a difference a regression.

## Tests

A test is worth keeping when it fails once the behaviour it claims to pin
breaks, and passes while that behaviour holds. `just test` runs them;
`just coverage` writes a report of what they reached.

What is worth testing here is what can be checked without a GPU: the hash and
the noise, the camera, the light paths, what the crosshair reports, the
wording of a distance or an angle, the shape of the painted square, and the
state a tour stop leaves behind. Code that mixes a calculation with a draw call
is hard to test and easy to separate: take the calculation out as a function of
its inputs, and give the part that draws a context object it can be handed in a
test.

A test that pins a reference value says in its doc what the value is of and
where it came from, so that a later change can tell a drift from a correction.

### Test documentation goes above the test

A comment describing a whole test is documentation, so it goes above the test
as a doc comment. A comment inside the body belongs to one line or one region
of lines. A leading comment inside the body that covers every line in it is
documentation in disguise: move it above the test, or delete it where it only
restates the body.

## Writing

These conventions apply to every doc comment, code comment, commit message and
markdown file here. They exist because prose that breaks them still compiles,
lints clean and passes the tests.

### Do not write documentation that restates the code

Prose that duplicates a fact the code already states is unverified by
construction: nothing fails when the code changes and the prose does not.
Before writing such a sentence, ask what would make it go stale, and prefer the
form that cannot.

- **A count over a list that can grow is a second copy of it.** "The scene
  holds six kinds of bird" goes stale the moment a seventh is added. Write "The
  scene holds one entry per kind of bird".
- **Prefer a greppable predicate to a hand-maintained list.** "Every module
  that imports `noise.ts`" stays true; a list of module names does not.
- **State a fact in exactly one place.** A default, a path and a constant each
  have one home; everything else points at it.
- **Do not paste real code into a guide.** An example copied out of a live
  source file drifts the moment that file changes.
- **If a passage exists only to restate the code beneath it, delete it.**
  Length is not thoroughness.

### Say what it does, not what it resembles

A metaphor borrowed from outside software states nothing the reader can check.
"The guard is load-bearing" claims that removing it breaks something without
saying what. Name the mechanism and the sentence becomes checkable: "without
the splitter, a pier stays straight while the sea under it curves".

The shapes to avoid are a metaphor from another field ("papers over", "baked
in"), an unnamed standard ("earns its keep", "worth the complexity"),
anthropomorphism ("the shader wants a `vec3`") and a vogue phrase ("low-hanging
fruit", "moves the needle").

Software's own vocabulary is not the fault, however it began: pass, span, walk,
visitor, hook, sweep, gate, guard and fixture are terms rather than figures, and
so is a dead metaphor that is simply the word for the thing, as when a buffer
*holds* vertices.

Do not use an em dash to join two clauses. It hides loose phrasing that a
rewrite would expose. Restructure the sentence so that each clause stands on
its own rather than swapping the dash for another mark.

### Repeat the word; do not vary it

A synonym signals a distinction, so where there is none it sends the reader
looking for one. The same thing is called the same thing every time it comes
up, in a doc comment, in a code comment and in a test name alike.

Spell a value the way the code spells it. The state calls the camera's position
along the slider `b`, so the prose calls it `b` rather than the blend, the mix
or the parameter.

### Every passage must read on its own

A sentence that takes its meaning from a neighbouring one breaks when anything
is inserted between them, and nothing fails when it does. The reader arrives
from a search hit or a diff hunk, not in writing order.

- **A positional reference** such as "the function above" points at the wrong
  thing once an item moves. Name it instead, since a name survives reordering
  and can be searched for.
- **A dangling comparative** such as a bare "likewise" or "the same", whose
  antecedent is in another passage, costs less to restate than to chase.

A back-reference inside the same passage is not the fault, and neither is prose
introducing what immediately follows, nor a threshold such as "one above the
limit".

### Shipped docs address the consumer, not the contributor

A doc is shipped if somebody reads it without cloning: `README.md`, and the
text the page itself shows. It may name only what that reader can reach: the
page, its controls, a browser, a published dataset.

Everything else is contributor-only and may say whatever is useful: this guide,
the module docs, the comments, the tests.

The page's own text is the strictest case. It is plain, exact, in sentence
case, and several sentences in it carry numbers that must match the physics,
such as an angle, a height or a time. If one of those constants changes, search
the page's text for it.

### Re-read new prose before committing

Prose that breaks these conventions passes every check in `just all`. You are
the only check it has, and writing a passage is a separate pass from checking
one. Before committing, re-read every doc comment, comment and markdown
paragraph the diff touches against the conventions that govern it. The
[`review-prose`](.claude/skills/review-prose/SKILL.md) skill is that pass.

## Commit messages

Every commit follows
[Conventional Commits](https://www.conventionalcommits.org/): a
`type(scope): subject` header, the scope optional, and a `!` after the type or
scope for a breaking change. The `commit-msg` hook rejects anything else.

The subject is one line of at most 72 characters. GitHub truncates a longer one
in its web UI and folds the overflow into the body, so the commit reads as a
mangled title and body. Move what does not fit into the body, after a blank
line. `INFINITE_PLANE_ALLOW_LONG_SUBJECT=true` skips the length check for one
commit where a longer subject is genuinely warranted; the other checks still
apply.

Never write a bare `#NNN`. A reference is bare when a `#` followed by digits is
not immediately preceded by an ASCII word character, which is the form GitHub
autolinks against this repository. Write
`KSXGitHub/infinite-plane-visualization#123` for this repository,
`owner/repo#123` for another, or the absolute URL. To enumerate list items,
number them without `#`, since "`#1`" otherwise autolinks as issue 1.

Never write a bare `@handle`. Outside backticks GitHub autolinks it as a user
or team mention, which pings that account again on every commit, comment and
rebase that carries the message. Wrap it in backticks. A genuinely intended
mention belongs in the pull request or issue body.

Install the hooks on a fresh checkout with `just install-git-hooks`.

## Markdown links

Prefer relative links. Every markdown file here is rendered by GitHub, local
editors and agent tooling, all of which resolve them, and a relative link
survives a repository rename without hard-coding a hosting URL.

## Skills

Each skill under `.claude/skills/` says in the `description` of its `SKILL.md`
when it runs. Run it at that point.
