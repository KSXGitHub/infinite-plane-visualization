---
name: verify-rendering
description: Check that a change to the page still draws what it drew before, by screenshotting the tour stops in a headless browser and comparing them with the stored reference values. Run before pushing a change that touches a shader, the camera, the light paths, the overlay or anything the page draws.
argument-hint: "[stop numbers]"
---

# Verify rendering

`just all` checks the types, the lints and the unit tests. None of them draws a
pixel, so a change to a shader or to the camera can pass every check and still
change the picture. This skill is the check that does look.

## 1. Build and serve

```bash
just build
just preview
```

`just preview` serves `dist/` on a local port. Open the page from that server
rather than from disk: the two sky catalogues are fetched, and a browser blocks
that for a `file:` page.

## 2. Make the picture repeatable

Three things otherwise differ between two runs of the same view:

- **Life moves.** Emulate `prefers-reduced-motion: reduce`, which pauses
  everything that moves and makes a tour stop jump to its end rather than
  animate into it.
- **The clock runs.** Set it to a fixed value through the development hook the
  build exposes, so that the same clock always draws the same animals.
- **The page draws when it chooses.** It stops drawing when nothing moves, and
  the last frame it draws at rest takes four samples per pixel. Wait for that
  frame before the screenshot, or the picture is the coarse one.

## 3. Shoot the stops

Write a throwaway Playwright script that loads the page at 1100 by 700, steps
through the tour stops the change could touch, and screenshots each one. Keep
it out of the repository, under `tmp/` or a name matching `tmp.*`.

Chromium is what this environment has, so launch it headless and let it fall
back to software rendering. Given stop numbers as an argument, shoot those;
otherwise shoot all of them.

Besides the tour stops, shoot whatever the change is about. Among the views
worth a look are an isometric one over the harbour, falling light at its
strongest over the harbour, underground on Earth looking down, the split screen
at 20,000 km, haze from 30 m, and halfway between perspective and parallel with
strong gravity.

## 4. Compare

Compare each screenshot with the one taken before the change, and read the
readouts under the view as well: the crosshair's line, the horizon's line and
the shape of the painted square each turn a whole view into one sentence, and a
sentence is easier to diff than a picture.

A difference is a finding, not a failure. Settle each one as either the change
the work intended or a defect, and say which in the report. Where it is
intended, the stored reference values move with it.

## 5. Chromium is not the target

The targets are Firefox 136 on a desktop, Safari 17 on iOS and Chrome 120 on
Android, each with WebGL2 and no WebGPU. A screenshot from Chromium does not
show what any of them does with a recent CSS or GLSL feature, so pair it with
a check of what each supports before relying on anything recent. Emulating a
phone draws the page at that size without running that browser's engine, so it
shows the layout and nothing about the engine.

Besides the desktop size, a change to the layout is shot at handheld sizes: a
phone at 414 by 897 in both orientations and a tablet, with the controls open
and shut. A phone turned on its side is about 414 CSS pixels tall, and a
control built for a desktop column does not fit across it.

## 6. Report

List each view shot, whether it matches, and for each difference what it was
and what was decided.
