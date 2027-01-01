# Infinite plane sandbox

**<https://ksxgithub.github.io/infinite-plane-visualization/>**

A 3D sandbox for the question *if one stands on an infinite 2D plane, would one
see a horizon?* It answers yes, at exactly eye level, at any height, and then
lets one walk around in the answer.

Everything in it is a claim the camera can check:

| Claim                                                                     | Where to see it             |
|---------------------------------------------------------------------------|-----------------------------|
| An infinite plane has a horizon at eye level, at any height               | Tour stops 1 and 2          |
| On Earth the horizon drops with height, and ships sink behind it          | Stops 2 and 3, side by side |
| Parallel lines share one endpoint on the horizon                          | Stop 4                      |
| Haze blurs the horizon, but only visibly from a height                    | Stop 5                      |
| In uniform gravity light falls back, so the ground closes overhead        | Stop 6                      |
| Perspective turns continuously into parallel projection                   | Stops 7 and 8               |
| Seen edge-on in parallel projection, the plane is one line                | Stop 9                      |
| From below, the ground is a ceiling and the horizon is still at eye level | Stop 10                     |
| Starlight falls too, so distant stars crowd overhead                      | Stop 11                     |
| Sizes and distances of real planets, stars and galaxies                   | Stop 12                     |
| Climbing light reddens, falling light turns bluer                         | Stop 13                     |
| There can be one train for every whole number                             | Stop 14                     |
| Living scenery follows the same light as the ground                       | Stop 15                     |

Being correct matters more here than looking good. The ground is solved
analytically for every pixel rather than marched, the grid stays exact from a
centimetre to 10³³ metres, and every train, bird and whale is a pure function
of the clock, so the same time always draws the same picture.

Drag to look, scroll to zoom, <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd>
<kbd>D</kbd> to walk, <kbd>Q</kbd> and <kbd>E</kbd> to climb and sink. On a
phone or a tablet, drag to look, pinch to zoom, and push the stick in the
corner to walk. The panel sets the ground, the camera, gravity, the air and
what lives on the plane. It reads in English or Vietnamese, and follows the
browser's own preference until one is picked.

It needs WebGL2 and nothing else: no server, no account, no network beyond the
page itself. It runs on a desktop, a phone and a tablet.

## The sky

`stars.csv` holds 8,801 stars from the
[HYG database](https://github.com/astronexus/HYG-Database), to magnitude 6.5
plus everything within 20 light-years. `galaxies.csv` holds 6,382 galaxies
based on [OpenNGC](https://github.com/mattiaverga/OpenNGC), to magnitude 14.2.
Both are derived from data under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) and are
redistributed here under that licence. Positions are already rotated into the
sandbox's axes, so the whole sky turns with the scene's light. The planets are
as they stood on 30 December 2026.

## Contributing

[`CONTRIBUTING.md`](CONTRIBUTING.md) says what to install, what to run and what
a reviewer looks for.

## Licence

The code is [MIT](LICENSE.md). The two sky catalogues are CC BY-SA 4.0, as
above.
