#version 300 es
precision highp float;
precision highp int;

// Every pixel is one line of sight, solved analytically rather than marched.
//
// A straight sight line runs from uFocus + offset along uForward +
// uOverDist * offset, where offset is where the pixel sits on the frame and
// uOverDist is one over the camera distance. So uOverDist = 0 is parallel
// projection itself rather than a stand-in for it.
//
// A falling sight line starts at uStart + uSpread * offset, runs the same way,
// and then follows a circle of radius uFallRadius whose centre is that far
// below the ground. uSpread is 0 at the eye, where every line starts in one
// point, and 1 in parallel projection, where they start side by side.

uniform vec4 uPane; // x offset, y offset, width, height, in pixels
uniform vec3 uForward, uRight, uUp, uFocus, uEye, uStart;
uniform float uHalfFrame, uOverDist, uFallRadius, uAir, uSpread, uNearLimit;
uniform int uBall, uMode, uSamples, uFarFrame;
uniform ivec2 uBack; // the painted backdrop: stars, Sun
uniform float uShift; // 1 where gravity's colour shift is shown
uniform float uNight; // 1 where the real sky is on
uniform vec3 uSunAt; // where the real Sun is, in AU
uniform float uDist, uClock; // the camera distance in perspective, and the clock
uniform ivec2 uShow; // plants, traffic
uniform vec2 uGrid; // how strongly the grid's lines and its squares are drawn
uniform vec2 uSolid; // how far trains and cars are drawn as solid objects; beyond that they are painted
uniform float uTrainPhase[2], uCarPhase[4]; // the phase of the timetable and of the two lanes, for both pattern origins
uniform vec2 uGridOffset[68], uWorldAt[2]; // the pattern offsets, and the world position of: 0 the viewer, 1 where the centre sight line lands
uniform float uNorthPhase[2];

// The depth of this pixel, and whether it shows the ground.
float depthHere;
bool hitGround;

out vec4 outColour;

//#common

// The powers of ten, as literals, because pow(10., k) is not exact.
const float POWERS_OF_TEN[34] = float[34](
  1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16,
  1e17, 1e18, 1e19, 1e20, 1e21, 1e22, 1e23, 1e24, 1e25, 1e26, 1e27, 1e28, 1e29, 1e30, 1e31, 1e32, 1e33
);

// How far a direction goes along the ground, never quite nothing.
float alongGround(vec3 way) {
  return max(length(way.xz), 1e-4);
}

// The further of a pair from zero.
float furthest(vec2 pair) {
  return max(abs(pair.x), abs(pair.y));
}

// The circle a falling sight line follows, as the four numbers the two
// crossings are built from: how high it starts in units of the fall radius,
// how steeply it leaves, the root of the two, and the start height again in
// the form the crossings need. False where the line never meets the ground.
bool arcOf(vec3 from, vec3 way, float fallRadius, out vec4 arc) {
  float above = from.y / fallRadius, start = 1.0 + above;
  float slope = way.y / alongGround(way);
  arc = vec4(0.0);
  if (start <= 0.0) {
    return false;
  }
  float reach = above > 1e6 ? 1.0 : above * (above + 2.0) / (start * start);
  float root = slope * slope + reach;
  if (root < 0.0) {
    return false;
  }
  arc = vec4(start, slope, sqrt(root), reach);
  return true;
}

// The two crossings, each written so that the subtraction of two nearly equal
// numbers never happens.
float risesAt(vec4 arc) {
  return arc.x * (arc.y > 0.0 ? -arc.w / (arc.y + arc.z) : arc.y - arc.z);
}

float fallsAt(vec4 arc) {
  return arc.x * (arc.y > 0.0 ? arc.y + arc.z : arc.w / max(arc.z - arc.y, 1e-30));
}

// Where a sight line meets the ground.
//
// under says the camera is below the ground and fromBelow says the meeting is
// on the underside. relative gives a falling meeting as an offset from where
// the centre sight line lands, which keeps metres exact at light-years.
//
// under and relative are never both true: the renderer leaves uFarFrame at 0
// whenever the eye is below the ground. Nothing here enforces it, and the
// relative offset this function builds is taken from the centre sight line's
// falling crossing, which is not the crossing an eye below the ground is
// shown.
bool land(
  vec3 from, vec3 way, vec3 offset, float near, bool ball, float fallRadius, bool under, bool relative,
  out vec2 ground, out float along, out bool fromBelow
) {
  ground = vec2(0.0);
  along = 0.0;
  fromBelow = false;

  if (fallRadius > 0.0) {
    fromBelow = under;
    float run = alongGround(way);
    vec4 arc;
    if (!arcOf(from, way, fallRadius, arc)) {
      return false;
    }
    along = fallRadius * (under ? risesAt(arc) : fallsAt(arc));
    if (along < near * run) {
      return false;
    }
    if (!relative) {
      ground = from.xz + way.xz / run * along;
      return true;
    }
    // The same crossing for the centre sight line, and then this one as a
    // difference from it: every term below is the change in one of the
    // centre's own, so no two nearly equal lengths are ever subtracted.
    vec4 centre;
    if (!arcOf(uStart, uForward, fallRadius, centre)) {
      return false;
    }
    float centreRun = alongGround(uForward);
    float slope = arc.y, centreSlope = centre.y, centreStart = centre.x;
    float roots = max(arc.x * arc.z + centre.x * centre.z, 1e-30);
    vec2 sideways = uOverDist * offset.xz;
    float runBy = (2.0 * dot(uForward.xz, sideways) + dot(sideways, sideways)) / (run + centreRun);
    float slopeBy = (uOverDist * offset.y * centreRun - uForward.y * runBy) / (run * centreRun);
    float startBy = uSpread * offset.y / fallRadius;
    float alongBy = fallRadius * (startBy * slope + centreStart * slopeBy
      + startBy * ((centreStart + centreStart + startBy) / roots) * (slope * slope + 1.0)
      + centreStart * (centreStart / roots) * slopeBy * (slope + centreSlope));
    float centreAlong = fallRadius * fallsAt(centre);
    ground = uSpread * offset.xz + way.xz / run * alongBy
      + (sideways * centreRun - uForward.xz * runBy) / (run * centreRun) * centreAlong;
    return true;
  }

  if (ball) {
    if (abs(from.x) + abs(from.y) + abs(from.z) > 1e18) {
      return false;
    }
    // Where the line meets a sphere of the Earth's radius whose top is the
    // origin, solved so that the root is never subtracted from a number it
    // nearly equals.
    float square = dot(way, way);
    float middle = dot(from, way) + EARTH_RADIUS * way.y;
    float reach = dot(from, from) + 2.0 * EARTH_RADIUS * from.y;
    float root = middle * middle - square * reach;
    if (root < 0.0) {
      return false;
    }
    root = sqrt(root);
    along = middle < 0.0 ? reach / (root - middle) : (-middle - root) / square;
    if (along < near) {
      along = middle < 0.0 ? (root - middle) / square : reach / min(-middle - root, -1e-30);
      fromBelow = true;
    }
    if (along < near) {
      return false;
    }
    vec3 met = from + along * way;
    float run = length(met.xz);
    ground = run > 0.0 ? met.xz / run * EARTH_RADIUS * atan(run, EARTH_RADIUS + met.y) : vec2(0.0);
    return true;
  }

  if (way.y == 0.0) {
    return false;
  }
  along = -from.y / way.y;
  fromBelow = way.y > 0.0;
  if (along < near) {
    return false;
  }
  ground = from.xz + along * way.xz;
  return true;
}

// How much of a pixel falls between from and to, which is how a painted edge
// is kept from jagging. overPixel is one over the size of a pixel there, which
// is the same for every edge one call to paint draws.
float strip(float at, float overPixel, float from, float to) {
  return clamp((at - from) * overPixel + 0.5, 0.0, 1.0) - clamp((at - to) * overPixel + 0.5, 0.0, 1.0);
}

// A box-filtered line at every integer.
float line(float at, float pixel, float width) {
  if (pixel > 3.0) {
    return width;
  }
  pixel = max(pixel, 0.001);
  at = fract(at + 0.5 * width) + 4.0;
  float from = at - 0.5 * pixel, to = at + 0.5 * pixel;
  return (floor(to) * width + min(fract(to), width)
    - floor(from) * width - min(fract(from), width)) / pixel;
}

// A box-filtered square wave of period 2, which is what a checkerboard is made
// of. It is 0 once a pixel covers a whole period: the average over a whole
// period is 0, and over more than one it is what the part period past it
// leaves, which lands half a period out of step and so carries the wave's sign
// turned round.
float wave(float at, float pixel) {
  if (pixel > 2.0) {
    return 0.0;
  }
  pixel = max(pixel, 0.004);
  at += 4.0;
  return (abs(mod(at + 0.5 * pixel, 2.0) - 1.0) - abs(mod(at - 0.5 * pixel, 2.0) - 1.0)) / pixel;
}

// What the ground looks like at a point, with pixel the size of a pixel there.
vec3 paint(vec2 ground, vec2 pixel, int origin) {
  vec2 world = ground + uWorldAt[origin];
  pixel = max(pixel, vec2(1e-5));
  vec2 over = 1.0 / pixel;
  float sea = strip(world.x, over.x, 80.0, 1e37);
  vec3 colour = mix(vec3(0.92, 0.48, 0.42), vec3(0.06, 0.42, 0.47), sea);
  vec3 ink = mix(vec3(1.0, 0.93, 0.87), vec3(0.62, 0.88, 0.86), sea);

  if (uGrid.x > 0.0 || uGrid.y > 0.0) { // the decades of the grid, skipped whole where none is drawn
    int firstDecade = int(clamp(floor(log(min(pixel.x, pixel.y)) / 2.302585), 0.0, 32.0));
    for (int step = 0; step < 9; step++) {
      int decade = firstDecade + step;
      if (decade > 33) {
        break;
      }
      float spacing = POWERS_OF_TEN[decade];
      vec2 within = mod((ground + uGridOffset[34 * origin + decade]) / spacing, 2.0);
      vec2 across = pixel / spacing;
      colour *= 1.0 + 0.035 * uGrid.y * wave(within.x, across.x) * wave(within.y, across.y);
      float lines = max(line(within.x, across.x, 0.012), line(within.y, across.y, 0.012));
      colour = mix(
        colour,
        ink,
        min(1.0, uGrid.x * lines * (decade == 0 ? 0.3 : decade == 1 ? 0.55 : 0.8))
      );
    }
  }

  float widest = max(pixel.x, pixel.y);
  if (furthest(world) < 6e4) {
    if (uShow.x == 1 && world.x < 90.0) {
      // Meadow and forest, each fading into a flat colour once a pixel covers
      // more ground than one plant.
      float grass = mix(meadow(world), 0.36 * green(world), smoothstep(12.0, 90.0, widest));
      float trees = forest(world), inside = smoothstep(-5.0 - widest, 5.0 + widest, trees);
      colour = mix(colour, colour * vec3(0.45, 1.16, 0.70), grass * 0.94);
      colour = mix(
        colour,
        mix(vec3(0.33, 0.42, 0.26), vec3(0.18, 0.38, 0.25), smoothstep(0.8, 6.0, widest))
          * (0.78 + 0.44 * valueNoise(world * 0.085)),
        inside * 0.96
      );
    }

    if (sea > 0.0 && widest < 3.0) {
      float near = 1.0 - smoothstep(0.6, 3.0, widest);
      float swell = valueNoise(world * 0.13 + uClock * 0.11);
      // Two trains of wind waves, each a few tens of degrees off the way the
      // wind goes, because the sea answers a wind with a spread of directions
      // rather than one. Each runs at sqrt(gravity / wavenumber), the speed a
      // deep-water wave of that size travels at, so a longer wave overtakes a
      // shorter one.
      vec2 way = windWay(), side = vec2(-way.y, way.x);
      float speed = windSpeed(), show = windShow(speed);
      vec2 firstTrain = 0.901 * normalize(way * 0.94 + side * 0.34 + 1e-9);
      vec2 secondTrain = 1.154 * normalize(way * 0.82 - side * 0.57 + 1e-9);
      colour *= 1.0 + near * show * (
        0.045 * sin(dot(world, firstTrain) - sqrt(9.80665 * 0.901) * uClock + 5.0 * swell)
          + 0.035 * sin(dot(world, secondTrain) - sqrt(9.80665 * 1.154) * uClock + 4.0 * swell)
      );
      // The whitecaps drift with the wind, and a stronger wind leaves more of them.
      colour += near * 0.10 * sea * show
        * smoothstep(0.93 - 0.26 * show, 0.93, valueNoise(world * vec2(0.55, 1.7) - uWind * vec2(0.55, 1.7) * uClock));
    }
  }

  // The beach, and the line of surf along it, which wanders with the swell.
  colour = mix(colour, vec3(1.0, 0.86, 0.72), strip(world.x, over.x, 74.0, 80.0));
  if (furthest(world) < 6e4 && widest < 30.0) {
    colour = mix(
      colour,
      vec3(0.93, 0.98, 0.98),
      0.8 * strip(world.x, over.x, 80.0, 81.0 + 2.2 * valueNoise(vec2(world.y * 0.09, uClock * 0.22)) + 0.9 * sin(uClock * 0.55 + world.y * 0.021))
    );
  }

  if (uShow.y == 1) { // the coast road and the way to the dock
    float apron = strip(world.x, over.x, 46.0, 74.0) * strip(world.y, over.y, 110.0, 174.0);
    colour = mix(colour, vec3(0.80, 0.74, 0.74), apron);
    colour = mix(
      colour,
      vec3(0.37, 0.32, 0.43),
      max(strip(world.x, over.x, 35.8, 44.2), strip(world.x, over.x, 44.0, 72.0) * strip(world.y, over.y, 136.6, 143.4))
    );
    colour = mix(colour, vec3(0.96, 0.93, 0.90), max(strip(world.x, over.x, 36.1, 36.25), strip(world.x, over.x, 43.75, 43.9)));
    colour = mix(colour, vec3(0.98, 0.86, 0.45), strip(world.x, over.x, 39.92, 40.08) * line((ground.y + uNorthPhase[origin]) / 8.4, pixel.y / 8.4, 0.45));
  }

  // The railway: its bed, its sleepers and its two rails.
  colour = mix(colour, vec3(0.52, 0.32, 0.38), strip(world.x, over.x, -7.7, -4.3));
  float bed = strip(world.x, over.x, -7.25, -4.75);
  colour = mix(colour, vec3(0.31, 0.18, 0.27), bed * line((ground.y + uNorthPhase[origin]) / 0.7, pixel.y / 0.7, 0.36));
  colour = mix(colour, vec3(0.97, 0.93, 0.93), max(strip(world.x, over.x, -6.79, -6.71), strip(world.x, over.x, -5.29, -5.21)));

  // The painted square: 10 m on a side, 13 m in front of where the viewer
  // starts, and what the frame makes of it is the claim the whole sandbox is
  // about. Inside it is a second square, and round its edge a painted line.
  // The line is paint on the ground rather than a shape drawn over the frame,
  // so it follows whatever the light does, fades away where a pixel covers
  // more ground than it does, and stands behind whatever stands on it. EDGE
  // is how wide it is painted, as a line marked on a pitch is.
  const float EDGE = 0.12;
  float square = strip(world.x, over.x, -1.0, 9.0) * strip(world.y, over.y, 13.0, 23.0);
  float inner = strip(world.x, over.x, 0.0, 8.0) * strip(world.y, over.y, 14.0, 22.0);
  float within = strip(world.x, over.x, -1.0 + EDGE, 9.0 - EDGE) * strip(world.y, over.y, 13.0 + EDGE, 23.0 - EDGE);
  colour = mix(colour, vec3(1.0, 0.97, 0.93), square);
  colour = mix(colour, vec3(0.98, 0.80, 0.36), inner);
  colour = mix(colour, vec3(0.165, 0.086, 0.212), square - within);

  if (uShow.y == 1 && abs(world.x) < 1e4) { // every train and car too far to model: endless rows, painted from above
    // How far north of the viewer this pixel is, which is what decides whether
    // a modelled vehicle already stands here. A falling sight line is measured
    // from where the centre one lands rather than from the viewer, so the two
    // frames are one offset apart; adding that offset keeps the test in the
    // viewer's frame without subtracting two world positions, which at this
    // range are large and nearly equal.
    float fromViewer = ground.y + (uWorldAt[origin].y - uWorldAt[0].y);
    // The trains: one every 900 m, the nearest of them skipped where the
    // modelled one stands in its place.
    float trains = (ground.y + uTrainPhase[origin]) / 900.0;
    float nearestTrain = fromViewer - (trains - floor(trains + 0.5)) * 900.0;
    if (abs(nearestTrain) > uSolid.x) {
      colour = mix(
        colour,
        mix(vec3(0.74, 0.74, 0.80), vec3(0.88, 0.27, 0.25), 0.35),
        strip(world.x, over.x, -7.45, -4.55) * line(trains, pixel.y / 900.0, 182.0 / 900.0)
      );
    }
    // The cars: one 70 m cell per lane, each holding at most one car, placed
    // and coloured by the hash of the cell.
    for (int lane = 0; lane < 2; lane++) {
      float cars = (ground.y + uCarPhase[2 * origin + lane]) / 70.0;
      float cell = floor(cars), alongCell = (cars - cell) * 70.0;
      if (abs(fromViewer - alongCell) < uSolid.y) {
        continue;
      }
      // The cell number is taken modulo the 4,096 the road repeats over before
      // it becomes an integer, because far along the road it runs past what an
      // int holds and int() of that is undefined. `src/life/motion.ts` takes
      // the same 4,096 for the cars near enough to be modelled.
      int which = int(mod(cell, 4096.0)) & 4095, seed = lane == 0 ? 3 : 4;
      float occupied = hash2(ivec2(which, seed));
      float at = 8.0 + 46.0 * hash2(ivec2(which, seed + 20));
      // Further off than a cell is wide, the lane is a single faded line
      // rather than cars a pixel could fall between.
      float here = pixel.y > 70.0
        ? 0.72 * 4.4 / 70.0
        : step(0.28, occupied) * strip(alongCell, over.y, at - 2.2, at + 2.2);
      float paintwork = hash2(ivec2(which, seed + 40));
      colour = mix(
        colour,
        paintwork < 0.3
          ? vec3(0.88, 0.27, 0.25)
          : paintwork < 0.6 ? vec3(0.96, 0.95, 0.95) : vec3(0.24, 0.30, 0.52),
        here * strip(world.x, over.x, lane == 0 ? 41.2 : 37.0, lane == 0 ? 43.0 : 38.8)
      );
    }
  }

  return colour;
}

// A hash of a direction, which places the painted stars.
float hash3(vec3 way) {
  way = fract(way * 0.3183099 + 0.1);
  way *= 17.0;
  return fract(way.x * way.y * way.z * (way.x + way.y + way.z));
}

// What the sky looks like along a direction, seen from a height, with
// pixelWide the angle one pixel covers.
vec3 sky(vec3 way, float pixelWide, float height, bool ball, bool parallel) {
  vec3 colour = mix(vec3(0.13, 0.12, 0.29), vec3(0.05, 0.04, 0.14), clamp(abs(way.y) * 1.4, 0.0, 1.0));

  if (!parallel) {
    vec3 cell = floor(way * 60.0);
    float star = hash3(cell);
    if (uBack.x == 1 && star > 0.86) {
      vec3 at = normalize(cell + 0.2 + 0.6 * vec3(hash3(cell + 3.0), hash3(cell + 7.0), hash3(cell + 11.0)));
      colour += vec3(0.95, 0.9, 0.85) * (star - 0.8) * 5.0
        * smoothstep(pixelWide * 1.6 + 2e-4, 0.0, length(way - at));
    }
    if (uBack.y == 1) {
      colour = mix(colour, vec3(1.0, 0.95, 0.82), smoothstep(0.0002, 0.0, 1.0 - dot(way, normalize(SUN))));
    }
  }

  if (uAir > 0.0 && height >= 0.0) {
    float thickness;
    if (ball && way.y < 0.0) {
      // Looking below the horizon on a ball, the light grazes the atmosphere
      // rather than leaving it, so the path is the one through a shell.
      float lowest = (EARTH_RADIUS + height) * sqrt(max(0.0, 1.0 - way.y * way.y)) - EARTH_RADIUS;
      thickness = uAir * exp(-max(lowest, 0.0) / SCALE_HEIGHT)
        * sqrt(6.283 * EARTH_RADIUS * SCALE_HEIGHT);
    } else {
      thickness = uAir * exp(-height / SCALE_HEIGHT) * SCALE_HEIGHT / max(way.y, ball ? 0.03 : 1e-4);
    }
    colour = mix(colour, airColour(way.y), 1.0 - exp(-thickness * 5.0));
  }

  return colour;
}

// The colour one sight line brings back. acrossFrom, acrossWay and acrossOffset
// are the sight line one pixel to the side and upWard the same, each of which
// gives the size of a pixel where it lands.
vec3 shade(
  vec3 from, vec3 way, vec3 offset,
  vec3 acrossFrom, vec3 acrossWay, vec3 acrossOffset,
  vec3 upFrom, vec3 upWay, vec3 upOffset,
  float near, bool ball, float fallRadius, bool parallel,
  float height, float pixelWide, float halfPixel, bool farFrame
) {
  vec2 ground, plain, across, upward;
  float along, spare;
  vec3 colour;
  float reach = length(way);
  bool under = height < 0.0, fromBelow, spareBelow, relative = false;

  bool hit = land(from, way, offset, near, ball, fallRadius, under, false, ground, along, fromBelow);
  plain = ground;
  if (hit && farFrame && fallRadius > 0.0) {
    land(from, way, offset, near, ball, fallRadius, under, true, across, spare, spareBelow);
    if (furthest(across) < furthest(ground)) {
      relative = true;
      ground = across;
    }
  }

  // The air along a falling sight line is counted from where the line starts,
  // which is where the eye is. A line that came up out of the ground after
  // that carries light only from where it did, so the count starts there.
  float leaves = 0.0;
  if (fallRadius > 0.0) {
    vec4 arc;
    if (arcOf(from, way, fallRadius, arc)) {
      leaves = max(leaves, fallRadius * risesAt(arc));
    }
  }

  hitGround = hit;
  depthHere = hit ? depthOf(fallRadius > 0.0 ? along : along + uDist) : 1.0;

  if (!hit) {
    if (fallRadius > 0.0) {
      return vec3(0.045, 0.03, 0.085);
    }
    if (parallel && way.y == 0.0 && !ball && abs(from.y) < halfPixel) {
      return vec3(0.92, 0.48, 0.42);
    }
    return sky(way / reach, pixelWide, height, ball, parallel);
  }

  {
    // A sight line that misses the ground still has to give a pixel size, so
    // it gives one larger than anything the paint draws at.
    vec2 pixel = vec2(0.0);
    pixel += land(acrossFrom, acrossWay, acrossOffset, near, ball, fallRadius, under, relative, across, spare, spareBelow)
      ? abs(across - ground)
      : abs(ground) + 1.0;
    pixel += land(upFrom, upWay, upOffset, near, ball, fallRadius, under, relative, upward, spare, spareBelow)
      ? abs(upward - ground)
      : abs(ground) + 1.0;
    colour = paint(ground, pixel, relative ? 1 : 0);

    if (fromBelow) {
      colour = colour * vec3(0.54, 0.40, 0.62) + vec3(0.02, 0.01, 0.04);
    }
    if (uNight > 0.0 && !ball && !fromBelow) { // real sunlight fades with distance, so ground light-years away lies in the dark
      vec3 fromSun = vec3(plain.x, 0.0, plain.y) * 6.6846e-12 - uSunAt;
      colour *= mix(
        vec3(0.36, 0.31, 0.48),
        vec3(1.0),
        min(1.12, pow(max(dot(fromSun, fromSun), 1e-4), -0.52))
      );
    }
    if (ball && height > 1e5 && !fromBelow) {
      vec3 met = from + along * way;
      float facing = max(0.0, -dot(way / reach, normalize(met + vec3(0.0, EARTH_RADIUS, 0.0))));
      colour *= mix(1.0, 0.45 + 0.55 * sqrt(facing), smoothstep(1e5, 4e6, height));
    }
  }

  if (uShift > 0.0 && fallRadius > 0.0) {
    colour = shifted(colour, 1.0 / (1.0 + from.y / fallRadius));
  }

  if (uAir > 0.0 && !under && !fromBelow) {
    // The air a sight line passes through, as the length of an equally dense
    // path: thinner the higher it runs, and capped where it runs so flat that
    // it would otherwise reach across the whole atmosphere many times over.
    float up = height / SCALE_HEIGHT;
    float thinner = up < 1e-3 ? 1.0 : (1.0 - exp(-up)) / up;
    float thickness;
    if (fallRadius > 0.0) {
      thickness = min((along - leaves) * thinner, 2.0 * SCALE_HEIGHT / max(abs(way.y / reach), 1e-5));
    } else if (parallel) {
      thickness = SCALE_HEIGHT / max(abs(way.y / reach), 1e-3);
    } else {
      thickness = (along - near) * reach * thinner;
    }
    colour = mix(airColour(0.0), colour, exp(-uAir * thickness));
  }

  return colour;
}

void main() {
  vec2 inPane = gl_FragCoord.xy - uPane.xy;
  vec3 total = vec3(0.0);
  float nearest = 1.0;
  float near = uOverDist > 0.0 ? -1.0 / uOverDist : -1e30;
  float height = uEye.y, opacity = 1.0;
  bool ball = uBall == 1, parallel = uOverDist == 0.0;

  if (uMode == 1) { // the sphere of directions around the eye, seen from behind and above, near half cut away
    vec2 onBall = (inPane / uPane.w * 2.0 - 1.0) * 1.03;
    float outFromMiddle = length(onBall), pixel = 2.06 / uPane.w;
    if (outFromMiddle > 1.03) {
      discard;
    }
    // The sphere is looked at from behind the viewer and a little above, so
    // its own axes are the viewer's right, a level forward, and an up tilted
    // with the pitch.
    vec3 level = normalize(vec3(uForward.x, 0.0, uForward.z) - vec3(uUp.x, 0.0, uUp.z) * uForward.y);
    vec3 right = uRight;
    vec3 into = normalize(level * 0.9 + vec3(0.0, 0.42 * clamp(uForward.y * 3.0 - 0.5, -1.0, 1.0), 0.0));
    vec3 up = normalize(cross(into, right));
    if (up.y < 0.0) {
      up = -up;
    }
    #define DIR(onSphere) (right * (onSphere).x + up * (onSphere).y \
      + into * sqrt(max(0.0, 1.0 - dot(onSphere, onSphere))))
    vec2 inside = onBall * min(1.0, 0.999 / max(outFromMiddle, 1e-3));
    vec3 way = DIR(inside);
    vec3 colour = shade(
      uEye, way, vec3(0.0),
      uEye, DIR(inside - vec2(sign(onBall.x) * pixel, 0.0)), vec3(0.0),
      uEye, DIR(inside - vec2(0.0, sign(onBall.y) * pixel)), vec3(0.0),
      0.0, ball, uFallRadius, false, height, pixel, pixel, false
    );

    // The frame the viewer is actually looking through, drawn onto the sphere.
    float ahead = dot(way, uForward);
    float halfWide = uHalfFrame * uOverDist * uPane.z, halfHigh = uHalfFrame * uOverDist;
    float outside = ahead > 0.0
      ? max(abs(dot(way, uRight)) / ahead - halfWide, abs(dot(way, uUp)) / ahead - halfHigh)
      : 1.0;
    colour = mix(colour * vec3(0.50, 0.44, 0.58), colour, smoothstep(pixel * 0.7, -pixel * 0.7, outside));
    if (ahead > 0.0) {
      colour = mix(colour, vec3(1.0), smoothstep(pixel * 1.6, pixel * 0.6, abs(outside)));
    }
    colour = mix(colour, vec3(1.0), smoothstep(pixel * 1.5, pixel * 0.5, abs(way.y)) * 0.8);
    // Where the frame is too narrow to read, a dot marks the centre sight line.
    float offCentre = length(way - uForward);
    colour = mix(
      colour,
      vec3(1.0),
      smoothstep(0.05 + pixel, 0.05, offCentre) * smoothstep(0.08, 0.02, halfHigh)
    );
    colour = mix(colour, vec3(1.0), smoothstep(1.0 - 2.5 * pixel, 1.0 - pixel, outFromMiddle));

    opacity = smoothstep(1.0 + pixel, 1.0 - pixel, outFromMiddle);
    outColour = vec4(colour * opacity, opacity);
    gl_FragDepth = ball && hitGround ? 0.0 : 1.0;
    return;
  }

  float pixel = 2.0 / uPane.w, depthTotal = 0.0;
  int samples = uSamples;
  bool everySample = true;

  if (samples == 1) { // one sample is enough except where ground meets sky
    int hits = 0;
    for (int probe = 0; probe < 5; probe++) {
      vec2 onFrame = (inPane - 0.5 * uPane.zw + vec2(
        probe == 1 ? 1.0 : probe == 2 ? -1.0 : 0.0,
        probe == 3 ? 1.0 : probe == 4 ? -1.0 : 0.0
      )) * pixel;
      vec3 offset = uHalfFrame * (onFrame.x * uRight + onFrame.y * uUp);
      vec3 from = uFocus + offset, way = uForward + uOverDist * offset;
      float limit = near, along;
      vec2 ground;
      bool fromBelow;
      if (uFallRadius > 0.0) {
        from = uStart + uSpread * offset;
        limit = uNearLimit;
      }
      bool under = (uFallRadius > 0.0 ? uStart.y : height) < 0.0;
      if (land(from, way, offset, limit, ball, uFallRadius, under, false, ground, along, fromBelow)) {
        hits++;
      }
    }
    if (hits > 0 && hits < 5) {
      samples = 4;
    }
  }

  for (int shot = 0; shot < samples; shot++) {
    vec2 jitter = samples == 1
      ? vec2(0.0)
      : vec2(
        shot == 0 ? -0.125 : shot == 1 ? 0.375 : shot == 2 ? 0.125 : -0.375,
        shot == 0 ? -0.375 : shot == 1 ? -0.125 : shot == 2 ? 0.375 : 0.125
      );
    vec2 onFrame = (inPane + jitter - 0.5 * uPane.zw) * pixel;
    vec3 offset = uHalfFrame * (onFrame.x * uRight + onFrame.y * uUp);
    vec3 acrossStep = uHalfFrame * pixel * uRight, upStep = uHalfFrame * pixel * uUp;
    vec3 from = uFocus + offset, way = uForward + uOverDist * offset;
    vec3 acrossFrom = acrossStep, upFrom = upStep;
    float limit = near;
    if (uFallRadius > 0.0) {
      from = uStart + uSpread * offset;
      acrossFrom = uSpread * acrossStep;
      upFrom = uSpread * upStep;
      limit = uNearLimit;
    }
    total += shade(
      from, way, offset,
      from + acrossFrom, way + uOverDist * acrossStep, offset + acrossStep,
      from + upFrom, way + uOverDist * upStep, offset + upStep,
      limit, ball, uFallRadius, parallel,
      uFallRadius > 0.0 ? uStart.y : height,
      pixel * uHalfFrame * uOverDist, uHalfFrame * pixel, uFarFrame == 1
    );
    nearest = min(nearest, depthHere);
    depthTotal += depthHere;
    everySample = everySample && hitGround;
  }

  // Where every sample hit the ground the depth is their average, so that
  // anything lying flat on the ground is not hidden by the nearest of them.
  gl_FragDepth = everySample ? depthTotal / float(samples) : nearest;
  outColour = vec4(total / float(samples), 1.0);
}
