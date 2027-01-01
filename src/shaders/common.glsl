// The Earth's radius and the scale height of its atmosphere, in metres.
const float R = 6371000.0, HA = 8400.0;

// Where the Sun is, which everything lit is lit from.
const vec3 SUN = vec3(-0.72, 0.42, -0.552);

// A hash of a pair of integers, in unsigned 32-bit arithmetic, giving 0 to 1.
// `src/noise.ts` carries the same one for the CPU.
float h21(ivec2 p) {
  uint n = uint(p.x) * 374761393u + uint(p.y) * 668265263u;
  n = (n ^ (n >> 13)) * 1274126177u;
  n ^= n >> 16;
  return float(n) * 2.3283064e-10;
}

// Value noise: the hash at the four corners of a cell, smoothed between them.
float vn(vec2 x) {
  ivec2 i = ivec2(floor(x));
  vec2 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(h21(i), h21(i + ivec2(1, 0)), f.x),
    mix(h21(i + ivec2(0, 1)), h21(i + ivec2(1, 1)), f.x),
    f.y
  );
}

// Metres inside the forest: inland, out of the salt wind.
float forest(vec2 w) {
  vec2 q = abs(w - vec2(-540.0, 640.0)) - vec2(320.0, 470.0);
  return 90.0 + (vn(w * 0.012) - 0.5) * 110.0 + (vn(w * 0.05) - 0.5) * 26.0
    - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
}

// How far inland a point is, which is where anything green can grow.
float green(vec2 w) {
  return smoothstep(73.0, 64.0, w.x) * smoothstep(-1700.0, -1200.0, w.x)
    * smoothstep(3000.0, 2300.0, abs(w.y));
}

// Grassland in patches, kept off the track, the road, the dock and the painted square.
float meadow(vec2 w) {
  float n = vn(w * 0.017 + 7.0) * 0.64 + vn(w * 0.063) * 0.26 + vn(w * 0.21) * 0.10
    + 0.16 * smoothstep(-130.0, 0.0, forest(w));
  vec2 q = abs(w - vec2(4.0, 18.0)) - 5.0;
  vec2 a = abs(w - vec2(60.0, 142.0)) - vec2(14.0, 32.0);
  return smoothstep(0.49, 0.57, n) * green(w)
    * smoothstep(0.6, 2.5, max(q.x, q.y))
    * smoothstep(3.1, 4.2, abs(w.x + 6.0))
    * smoothstep(4.9, 6.0, abs(w.x - 40.0))
    * smoothstep(0.0, 2.0, max(a.x, a.y));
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
  float s = windSpeed();
  return s > 1e-4 ? uWind / s : vec2(0.0);
}

// How strongly the wind shows against how it shows in a gentle breeze, which
// is 4.4 m/s. It grows with the speed and runs out, because a plant already
// flat cannot bend further and a wave steep enough to break stops growing
// taller. `src/wind.ts` carries the same function for the CPU.
float windShow(float s) {
  return 2.2 * s / (s + 5.5);
}

// The colour of the air at a height up the sky, from the horizon to straight up.
vec3 airc(float y) {
  return mix(vec3(1.0, 0.90, 0.83), vec3(0.27, 0.58, 0.80), pow(clamp(y, 0.0, 1.0), 0.55));
}

// The depth buffer value for a distance in metres, up to 10^27: the bits of a
// float, read as an integer, grow like its logarithm, and unlike log2() they
// never lose the order of two nearby distances.
float zm(float t) {
  return 0.5 + 0.5 * sign(t)
    * min(1.0, float(floatBitsToInt(1.0 + abs(t)) - 1065353216) / 754974720.0);
}

// Gravity's colour shift: light seen at wavelength w left at w*k, which is
// bluer where k is above 1 and redder where it is under it.
//
// The paint is lit by sunlight, a 5800 K glow, which a shift turns into a glow
// of 5800 K * k. Exact per channel; only the overall brightness is compressed,
// as an eye would adapt.
vec3 shifted(vec3 c, float k) {
  if (abs(k - 1.0) < 5e-4) {
    return c;
  }
  c = pow(max(c, 0.0), vec3(2.2));
  // The wavelength each channel stands for, where it came from, and the
  // constant of Wien's displacement law over that wavelength.
  vec3 w = vec3(0.610, 0.545, 0.465), v = w * k, x = 2.4807 / w;
  c = mix(
    mix(c.bbb, c.ggg, clamp((v - 0.465) / 0.08, 0.0, 1.0)),
    c.rrr,
    clamp((v - 0.545) / 0.065, 0.0, 1.0)
  );
  vec3 e = x - x / k + log((1.0 - exp(-x)) / (1.0 - exp(-x / k)));
  c *= exp(e - e.g + (k < 1.0 ? 0.3 : 0.05) * e.g);
  c /= max(1.0, max(c.r, max(c.g, c.b)));
  return pow(c, vec3(1.0 / 2.2));
}
