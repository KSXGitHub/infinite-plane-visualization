// The Earth's radius and the scale height of its atmosphere, in metres.
// `src/constants.ts` carries the same two for the CPU.
const float EARTH_RADIUS = 6371000.0, SCALE_HEIGHT = 8400.0;

// Where the Sun is, which everything lit is lit from.
const vec3 SUN = vec3(-0.72, 0.42, -0.552);

// A hash of a pair of integers, in unsigned 32-bit arithmetic, giving 0 to 1.
// `src/hash.ts` carries the same one for the CPU.
float hash2(ivec2 at) {
  uint mixed = uint(at.x) * 374761393u + uint(at.y) * 668265263u;
  mixed = (mixed ^ (mixed >> 13)) * 1274126177u;
  mixed ^= mixed >> 16;
  return float(mixed) * 2.3283064e-10;
}

// Value noise: the hash at the four corners of a cell, smoothed between them.
// `src/hash.ts` carries the same one for the CPU.
float valueNoise(vec2 at) {
  ivec2 cell = ivec2(floor(at));
  vec2 within = fract(at);
  within = within * within * (3.0 - 2.0 * within);
  return mix(
    mix(hash2(cell), hash2(cell + ivec2(1, 0)), within.x),
    mix(hash2(cell + ivec2(0, 1)), hash2(cell + ivec2(1, 1)), within.x),
    within.y
  );
}

// Metres inside the forest: inland, out of the salt wind.
// `src/terrain.ts` carries the same one for the CPU.
float forest(vec2 ground) {
  vec2 outside = abs(ground - vec2(-540.0, 640.0)) - vec2(320.0, 470.0);
  return 90.0 + (valueNoise(ground * 0.012) - 0.5) * 110.0 + (valueNoise(ground * 0.05) - 0.5) * 26.0
    - length(max(outside, 0.0)) - min(max(outside.x, outside.y), 0.0);
}

// How far inland a point is, which is where anything green can grow.
// `src/terrain.ts` carries the same one for the CPU.
float green(vec2 ground) {
  return smoothstep(73.0, 64.0, ground.x) * smoothstep(-1700.0, -1200.0, ground.x)
    * smoothstep(3000.0, 2300.0, abs(ground.y));
}

// How far into the open grassland that runs up to the tree line a point is.
// It rises away from the wood and falls to nothing inside it, so the grass is
// thickest on the open ground beside the trees rather than under them.
// `src/terrain.ts` carries the same one for the CPU.
float besideTheWood(float intoTheWood) {
  return smoothstep(-320.0, -80.0, intoTheWood) * smoothstep(60.0, -20.0, intoTheWood);
}

// Grassland in patches, kept off the track, the road, the dock and the painted square.
// `src/terrain.ts` carries the same one for the CPU.
float meadow(vec2 ground) {
  float inland = green(ground);
  if (inland <= 0.0) {
    return 0.0;
  }
  float patchiness = valueNoise(ground * 0.017 + 7.0) * 0.64 + valueNoise(ground * 0.063) * 0.26
    + valueNoise(ground * 0.21) * 0.10
    + 0.16 * smoothstep(-130.0, 0.0, forest(ground))
    + 0.12 * besideTheWood(forest(ground));
  vec2 offSquare = abs(ground - vec2(4.0, 18.0)) - 5.0;
  vec2 offDock = abs(ground - vec2(60.0, 142.0)) - vec2(14.0, 32.0);
  return smoothstep(0.49, 0.57, patchiness) * inland
    * smoothstep(0.6, 2.5, max(offSquare.x, offSquare.y))
    * smoothstep(3.1, 4.2, abs(ground.x + 6.0))
    * smoothstep(4.9, 6.0, abs(ground.x - 40.0))
    * smoothstep(0.0, 2.0, max(offDock.x, offDock.y));
}

// The wind, in metres a second east and north. Everything that moves with it
// reads this one value.
uniform vec2 uWind;

// The speed the wind blows at.
float windSpeed() {
  return length(uWind);
}

// The way the wind blows, which is the zero vector where it is still.
vec2 windWay() {
  float speed = windSpeed();
  return speed > 1e-4 ? uWind / speed : vec2(0.0);
}

// How strongly the wind shows against how it shows in a gentle breeze, which
// is 4.4 m/s. It grows with the speed and runs out, because a plant already
// flat cannot bend further and a wave steep enough to break stops growing
// taller. `src/wind.ts` carries the same function for the CPU.
float windShow(float speed) {
  return 2.2 * speed / (speed + 5.5);
}

// The colour of the air at a height up the sky, from the horizon to straight up.
vec3 airColour(float upTheSky) {
  return mix(vec3(1.0, 0.90, 0.83), vec3(0.27, 0.58, 0.80), pow(clamp(upTheSky, 0.0, 1.0), 0.55));
}

// The depth buffer value for a distance in metres, up to 10^27: the bits of a
// float, read as an integer, grow like its logarithm, and unlike log2() they
// never lose the order of two nearby distances. `src/depth.ts` carries the
// same one for the CPU.
float depthOf(float metres) {
  return 0.5 + 0.5 * sign(metres)
    * min(1.0, float(floatBitsToInt(1.0 + abs(metres)) - 1065353216) / 754974720.0);
}

// Gravity's colour shift: light seen at wavelength w left at w*shift, which is
// bluer where shift is above 1 and redder where it is under it.
//
// The paint is lit by sunlight, a 5800 K glow, which a shift turns into a glow
// of 5800 K * shift. Exact per channel; only the overall brightness is
// compressed, as an eye would adapt.
vec3 shifted(vec3 colour, float shift) {
  if (abs(shift - 1.0) < 5e-4) {
    return colour;
  }
  colour = pow(max(colour, 0.0), vec3(2.2));
  // The wavelength each channel stands for, where it came from, and the
  // constant of Wien's displacement law over that wavelength.
  vec3 seenAt = vec3(0.610, 0.545, 0.465), leftAt = seenAt * shift, wien = 2.4807 / seenAt;
  colour = mix(
    mix(colour.bbb, colour.ggg, clamp((leftAt - 0.465) / 0.08, 0.0, 1.0)),
    colour.rrr,
    clamp((leftAt - 0.545) / 0.065, 0.0, 1.0)
  );
  vec3 energy = wien - wien / shift + log((1.0 - exp(-wien)) / (1.0 - exp(-wien / shift)));
  colour *= exp(energy - energy.g + (shift < 1.0 ? 0.3 : 0.05) * energy.g);
  colour /= max(1.0, max(colour.r, max(colour.g, colour.b)));
  return pow(colour, vec3(1.0 / 2.2));
}
