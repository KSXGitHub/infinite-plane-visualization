#version 300 es
precision highp float;
precision highp int;

// Every pixel is one line of sight, solved analytically rather than marched.
//
// A straight sight line is p + t*d with d = f + k*Q, where k is one over the
// camera distance, so k = 0 is parallel projection itself rather than a
// stand-in for it. A falling sight line starts at uS + uG*Q with the same d
// and then follows a circle centred L = c^2/g below the ground. uG = 1 - k*D
// is 0 at the eye, where every line starts in one point, and 1 in parallel
// projection, where they start side by side.

uniform vec4 uPane; // x offset, y offset, width, height, in pixels
uniform vec3 uf, ur, uu, uF, uEye, uS;
uniform float uHalf, uK, uL, uAir, uG, uLm;
uniform int uBall, uMode, uAA, uRef;
uniform ivec2 uBack; // the painted backdrop: stars, Sun
uniform float uShift; // 1 where gravity's colour shift is shown
uniform float uNight; // 1 where the real sky is on
uniform vec3 uSunP; // where the real Sun is, in AU
uniform float uD, uT; // one over k in perspective, and the clock
uniform ivec2 uShow; // plants, traffic
uniform vec2 uGrid; // how strongly the grid's lines and its squares are drawn
uniform vec2 uRg; // how far trains and cars are drawn as solid objects; beyond that they are painted
uniform float uTr[2], uCa[4]; // the phase of the timetable and of the two lanes, for both pattern origins
uniform vec2 uOff[68], uPos[2]; // the pattern offsets, and the world position of: 0 the viewer, 1 where the centre sight line lands
uniform float uSl[2];

// The depth of this pixel, and whether it shows the ground.
float gz;
bool gh;

out vec4 outc;

//#common

// The powers of ten, as literals, because pow(10., k) is not exact.
const float P10[34] = float[34](
  1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16,
  1e17, 1e18, 1e19, 1e20, 1e21, 1e22, 1e23, 1e24, 1e25, 1e26, 1e27, 1e28, 1e29, 1e30, 1e31, 1e32, 1e33
);

// How far a direction goes along the ground, never quite nothing.
float hm(vec3 d) {
  return max(length(d.xz), 1e-4);
}

// The further of a pair from zero.
float mx(vec2 v) {
  return max(abs(v.x), abs(v.y));
}

// Falling light: a is the start height plus L in units of L and T is the
// slope, which together give the two places where the circle crosses the
// ground.
bool arcs(vec3 p, vec3 d, float L, out vec4 A) {
  float e = p.y / L, a = 1.0 + e, T = d.y / hm(d);
  A = vec4(0.0);
  if (a <= 0.0) {
    return false;
  }
  float w = e > 1e6 ? 1.0 : e * (e + 2.0) / (a * a), s = T * T + w;
  if (s < 0.0) {
    return false;
  }
  A = vec4(a, T, sqrt(s), w);
  return true;
}

// The two crossings, each written so that the subtraction of two nearly equal
// numbers never happens.
float up(vec4 A) {
  return A.x * (A.y > 0.0 ? -A.w / (A.y + A.z) : A.y - A.z);
}

float dn(vec4 A) {
  return A.x * (A.y > 0.0 ? A.y + A.z : A.w / max(A.z - A.y, 1e-30));
}

// Where a sight line meets the ground.
//
// low says the camera is under the ground and un says the hit is on the
// underside. rel gives the falling hit relative to where the centre sight line
// lands, which keeps metres exact at light-years.
bool land(
  vec3 p, vec3 d, vec3 Q, float lm, bool ball, float L, bool low, bool rel,
  out vec2 g, out float t, out bool un
) {
  g = vec2(0.0);
  t = 0.0;
  un = false;

  if (L > 0.0) {
    un = low;
    float m = hm(d);
    vec4 A;
    if (!arcs(p, d, L, A)) {
      return false;
    }
    t = L * (low ? up(A) : dn(A));
    if (t < lm * m) {
      return false;
    }
    if (!rel) {
      g = p.xz + d.xz / m * t;
      return true;
    }
    vec4 O;
    if (!arcs(uS, uf, L, O)) {
      return false;
    }
    float m0 = hm(uf), T = A.y, T0 = O.y, a0 = O.x, q = max(A.x * A.z + O.x * O.z, 1e-30);
    vec2 kq = uK * Q.xz;
    float dm = (2.0 * dot(uf.xz, kq) + dot(kq, kq)) / (m + m0);
    float dT = (uK * Q.y * m0 - uf.y * dm) / (m * m0), da = uG * Q.y / L;
    float dt = L * (da * T + a0 * dT + da * ((a0 + a0 + da) / q) * (T * T + 1.0)
      + a0 * (a0 / q) * dT * (T + T0));
    float t0 = L * dn(O);
    g = uG * Q.xz + d.xz / m * dt + (kq * m0 - uf.xz * dm) / (m * m0) * t0;
    return true;
  }

  if (ball) {
    if (abs(p.x) + abs(p.y) + abs(p.z) > 1e18) {
      return false;
    }
    float a = dot(d, d), b = dot(p, d) + R * d.y, c = dot(p, p) + 2.0 * R * p.y, s = b * b - a * c;
    if (s < 0.0) {
      return false;
    }
    s = sqrt(s);
    t = b < 0.0 ? c / (s - b) : (-b - s) / a;
    if (t < lm) {
      t = b < 0.0 ? (s - b) / a : c / min(-b - s, -1e-30);
      un = true;
    }
    if (t < lm) {
      return false;
    }
    vec3 P = p + t * d;
    float r = length(P.xz);
    g = r > 0.0 ? P.xz / r * R * atan(r, R + P.y) : vec2(0.0);
    return true;
  }

  if (d.y == 0.0) {
    return false;
  }
  t = -p.y / d.y;
  un = d.y > 0.0;
  if (t < lm) {
    return false;
  }
  g = p.xz + t * d.xz;
  return true;
}

// How much of a pixel falls between a and b, which is how a painted edge is
// kept from jagging.
float strip(float x, float f, float a, float b) {
  return clamp((x - a) / f + 0.5, 0.0, 1.0) - clamp((x - b) / f + 0.5, 0.0, 1.0);
}

// A box-filtered line at every integer.
float line(float x, float f, float w) {
  if (f > 3.0) {
    return w;
  }
  f = max(f, 0.001);
  x = fract(x + 0.5 * w) + 4.0;
  float a = x - 0.5 * f, b = x + 0.5 * f;
  return (floor(b) * w + min(fract(b), w) - floor(a) * w - min(fract(a), w)) / f;
}

// A box-filtered triangle wave of period 2, which fades out once a pixel
// covers more than a whole period of it.
float wave(float x, float f) {
  if (f > 3.0) {
    return 0.0;
  }
  f = max(f, 0.004);
  x += 4.0;
  return (abs(mod(x + 0.5 * f, 2.0) - 1.0) - abs(mod(x - 0.5 * f, 2.0) - 1.0)) / f;
}

// What the ground looks like at a point, with f the size of a pixel there.
vec3 paint(vec2 g, vec2 f, int r) {
  vec2 w = g + uPos[r];
  f = max(f, vec2(1e-5));
  float sea = strip(w.x, f.x, 80.0, 1e37);
  vec3 c = mix(vec3(0.92, 0.48, 0.42), vec3(0.06, 0.42, 0.47), sea);
  vec3 ln = mix(vec3(1.0, 0.93, 0.87), vec3(0.62, 0.88, 0.86), sea);

  if (uGrid.x > 0.0 || uGrid.y > 0.0) { // the decades of the grid, skipped whole where none is drawn
    int k0 = int(clamp(floor(log(min(f.x, f.y)) / 2.302585), 0.0, 32.0));
    for (int i = 0; i < 9; i++) {
      int k = k0 + i;
      if (k > 33) {
        break;
      }
      float P = P10[k];
      vec2 u = mod((g + uOff[34 * r + k]) / P, 2.0), q = f / P;
      c *= 1.0 + 0.035 * uGrid.y * wave(u.x, q.x) * wave(u.y, q.y);
      float l = max(line(u.x, q.x, 0.012), line(u.y, q.y, 0.012));
      c = mix(c, ln, min(1.0, uGrid.x * l * (k == 0 ? 0.3 : k == 1 ? 0.55 : 0.8)));
    }
  }

  float f0 = max(f.x, f.y);
  if (mx(w) < 6e4) {
    if (uShow.x == 1 && w.x < 90.0) {
      // Meadow and forest, each fading into a flat colour once a pixel covers
      // more ground than one plant.
      float md = mix(meadow(w), 0.36 * green(w), smoothstep(12.0, 90.0, f0));
      float fo = forest(w), k = smoothstep(-5.0 - f0, 5.0 + f0, fo);
      c = mix(c, c * vec3(0.45, 1.16, 0.70), md * 0.94);
      c = mix(
        c,
        mix(vec3(0.33, 0.42, 0.26), vec3(0.18, 0.38, 0.25), smoothstep(0.8, 6.0, f0))
          * (0.78 + 0.44 * vn(w * 0.085)),
        k * 0.96
      );
    }

    if (sea > 0.0 && f0 < 3.0) {
      float a = 1.0 - smoothstep(0.6, 3.0, f0), b = vn(w * 0.13 + uT * 0.11);
      // Two trains of wind waves, each a few tens of degrees off the way the
      // wind goes, because the sea answers a wind with a spread of directions
      // rather than one. Each runs at sqrt(g/k), the speed a deep-water wave
      // of that size travels at, so a longer wave overtakes a shorter one.
      vec2 way = windWay(), side = vec2(-way.y, way.x);
      float sp = windSpeed(), sh = windShow(sp);
      vec2 k1 = 0.901 * normalize(way * 0.94 + side * 0.34 + 1e-9);
      vec2 k2 = 1.154 * normalize(way * 0.82 - side * 0.57 + 1e-9);
      c *= 1.0 + a * sh * (
        0.045 * sin(dot(w, k1) - sqrt(9.80665 * 0.901) * uT + 5.0 * b)
          + 0.035 * sin(dot(w, k2) - sqrt(9.80665 * 1.154) * uT + 4.0 * b)
      );
      // The whitecaps drift with the wind, and a stronger wind leaves more of them.
      c += a * 0.10 * sea * sh
        * smoothstep(0.93 - 0.26 * sh, 0.93, vn(w * vec2(0.55, 1.7) - uWind * vec2(0.55, 1.7) * uT));
    }
  }

  // The beach, and the line of surf along it, which wanders with the swell.
  c = mix(c, vec3(1.0, 0.86, 0.72), strip(w.x, f.x, 74.0, 80.0));
  if (mx(w) < 6e4 && f0 < 30.0) {
    c = mix(
      c,
      vec3(0.93, 0.98, 0.98),
      0.8 * strip(w.x, f.x, 80.0, 81.0 + 2.2 * vn(vec2(w.y * 0.09, uT * 0.22)) + 0.9 * sin(uT * 0.55 + w.y * 0.021))
    );
  }

  if (uShow.y == 1) { // the coast road and the way to the dock
    float ap = strip(w.x, f.x, 46.0, 74.0) * strip(w.y, f.y, 110.0, 174.0);
    c = mix(c, vec3(0.80, 0.74, 0.74), ap);
    c = mix(
      c,
      vec3(0.37, 0.32, 0.43),
      max(strip(w.x, f.x, 35.8, 44.2), strip(w.x, f.x, 44.0, 72.0) * strip(w.y, f.y, 136.6, 143.4))
    );
    c = mix(c, vec3(0.96, 0.93, 0.90), max(strip(w.x, f.x, 36.1, 36.25), strip(w.x, f.x, 43.75, 43.9)));
    c = mix(c, vec3(0.98, 0.86, 0.45), strip(w.x, f.x, 39.92, 40.08) * line((g.y + uSl[r]) / 8.4, f.y / 8.4, 0.45));
  }

  // The railway: its bed, its sleepers and its two rails.
  c = mix(c, vec3(0.52, 0.32, 0.38), strip(w.x, f.x, -7.7, -4.3));
  float bed = strip(w.x, f.x, -7.25, -4.75);
  c = mix(c, vec3(0.31, 0.18, 0.27), bed * line((g.y + uSl[r]) / 0.7, f.y / 0.7, 0.36));
  c = mix(c, vec3(0.97, 0.93, 0.93), max(strip(w.x, f.x, -6.79, -6.71), strip(w.x, f.x, -5.29, -5.21)));

  // The painted square, and the inner square inside it.
  float sq = strip(w.x, f.x, -1.0, 9.0) * strip(w.y, f.y, 13.0, 23.0);
  float in2 = strip(w.x, f.x, 0.0, 8.0) * strip(w.y, f.y, 14.0, 22.0);
  c = mix(c, vec3(1.0, 0.97, 0.93), sq);
  c = mix(c, vec3(0.98, 0.80, 0.36), in2);

  if (uShow.y == 1 && abs(w.x) < 1e4) { // every train and car too far to model: endless rows, painted from above
    float x = (g.y + uTr[r]) / 900.0, z = g.y - (x - floor(x + 0.5)) * 900.0;
    if (r == 1 || abs(z) > uRg.x) {
      c = mix(
        c,
        mix(vec3(0.74, 0.74, 0.80), vec3(0.88, 0.27, 0.25), 0.35),
        strip(w.x, f.x, -7.45, -4.55) * line(x, f.y / 900.0, 182.0 / 900.0)
      );
    }
    for (int i = 0; i < 2; i++) {
      float y = (g.y + uCa[2 * r + i]) / 70.0, b = floor(y), q = (y - b) * 70.0;
      if (r == 0 && abs(g.y - q) < uRg.y) {
        continue;
      }
      int n = (int(b) + 32768) & 4095, s = i == 0 ? 3 : 4;
      float o = h21(ivec2(n, s)), at = 8.0 + 46.0 * h21(ivec2(n, s + 20));
      float v = f.y > 70.0 ? 0.72 * 4.4 / 70.0 : step(0.28, o) * strip(q, f.y, at - 2.2, at + 2.2);
      float h = h21(ivec2(n, s + 40));
      c = mix(
        c,
        h < 0.3 ? vec3(0.88, 0.27, 0.25) : h < 0.6 ? vec3(0.96, 0.95, 0.95) : vec3(0.24, 0.30, 0.52),
        v * strip(w.x, f.x, i == 0 ? 41.2 : 37.0, i == 0 ? 43.0 : 38.8)
      );
    }
  }

  return c;
}

// A hash of a direction, which places the painted stars.
float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

// What the sky looks like along a direction, at a height h.
vec3 sky(vec3 n, float px, float h, bool ball, bool flat1) {
  vec3 c = mix(vec3(0.13, 0.12, 0.29), vec3(0.05, 0.04, 0.14), clamp(abs(n.y) * 1.4, 0.0, 1.0));

  if (!flat1) {
    vec3 q = n * 60.0, i = floor(q);
    float r = hash(i);
    if (uBack.x == 1 && r > 0.86) {
      vec3 s = normalize(i + 0.2 + 0.6 * vec3(hash(i + 3.0), hash(i + 7.0), hash(i + 11.0)));
      c += vec3(0.95, 0.9, 0.85) * (r - 0.8) * 5.0 * smoothstep(px * 1.6 + 2e-4, 0.0, length(n - s));
    }
    if (uBack.y == 1) {
      c = mix(c, vec3(1.0, 0.95, 0.82), smoothstep(0.0002, 0.0, 1.0 - dot(n, normalize(SUN))));
    }
  }

  if (uAir > 0.0 && h >= 0.0) {
    float t;
    if (ball && n.y < 0.0) {
      // Looking below the horizon on a ball, the light grazes the atmosphere
      // rather than leaving it, so the path is the one through a shell.
      float q = (R + h) * sqrt(max(0.0, 1.0 - n.y * n.y)) - R;
      t = uAir * exp(-max(q, 0.0) / HA) * sqrt(6.283 * R * HA);
    } else {
      t = uAir * exp(-h / HA) * HA / max(n.y, ball ? 0.03 : 1e-4);
    }
    c = mix(c, airc(n.y), 1.0 - exp(-t * 5.0));
  }

  return c;
}

// The colour one sight line brings back, with px and py the sight lines one
// pixel across and one pixel up, which give the size of a pixel on the ground.
vec3 shade(
  vec3 p, vec3 d, vec3 Q, vec3 px, vec3 dx, vec3 Qx, vec3 py, vec3 dy, vec3 Qy,
  float lm, bool ball, float L, bool par, float he, float ang, float pxw, bool far
) {
  vec2 g, ga, a, b;
  float t, s;
  vec3 c;
  float len = length(d);
  bool low = he < 0.0, un, u2, rel = false;

  bool hg = land(p, d, Q, lm, ball, L, low, false, g, t, un);
  ga = g;
  if (hg && far && L > 0.0) {
    land(p, d, Q, lm, ball, L, low, true, a, s, u2);
    if (mx(a) < mx(g)) {
      rel = true;
      g = a;
    }
  }

  float lo = lm;
  if (L > 0.0) { // a falling sight line only counts from where it rises out of the ground
    vec4 A;
    lo = lm * hm(d);
    if (arcs(p, d, L, A)) {
      lo = max(lo, L * up(A));
    }
  }

  gh = hg;
  gz = hg ? zm(L > 0.0 ? t : t + uD) : 1.0;

  if (!hg) {
    if (L > 0.0) {
      return vec3(0.045, 0.03, 0.085);
    }
    if (par && d.y == 0.0 && !ball && abs(p.y) < pxw) {
      return vec3(0.92, 0.48, 0.42);
    }
    return sky(d / len, ang, he, ball, par);
  }

  {
    // A sight line that misses the ground still has to give a pixel size, so
    // it gives one larger than anything the paint draws at.
    vec2 f = vec2(0.0);
    f += land(px, dx, Qx, lm, ball, L, low, rel, a, s, u2) ? abs(a - g) : abs(g) + 1.0;
    f += land(py, dy, Qy, lm, ball, L, low, rel, b, s, u2) ? abs(b - g) : abs(g) + 1.0;
    c = paint(g, f, rel ? 1 : 0);

    if (un) {
      c = c * vec3(0.54, 0.40, 0.62) + vec3(0.02, 0.01, 0.04);
    }
    if (uNight > 0.0 && !ball && !un) { // real sunlight fades with distance, so ground light-years away lies in the dark
      vec3 w = vec3(ga.x, 0.0, ga.y) * 6.6846e-12 - uSunP;
      c *= mix(vec3(0.36, 0.31, 0.48), vec3(1.0), min(1.12, pow(max(dot(w, w), 1e-4), -0.52)));
    }
    if (ball && he > 1e5 && !un) {
      vec3 P = p + t * d;
      float mu = max(0.0, -dot(d / len, normalize(P + vec3(0.0, R, 0.0))));
      c *= mix(1.0, 0.45 + 0.55 * sqrt(mu), smoothstep(1e5, 4e6, he));
    }
  }

  if (uShift > 0.0 && L > 0.0) {
    c = shifted(c, 1.0 / (1.0 + p.y / L));
  }

  if (uAir > 0.0 && !low && !un) {
    float q = he / HA, av = q < 1e-3 ? 1.0 : (1.0 - exp(-q)) / q, T;
    if (L > 0.0) {
      T = min((t - lo) * av, 2.0 * HA / max(abs(d.y / len), 1e-5));
    } else if (par) {
      T = HA / max(abs(d.y / len), 1e-3);
    } else {
      T = (t - lm) * len * av;
    }
    c = mix(airc(0.0), c, exp(-uAir * T));
  }

  return c;
}

void main() {
  vec2 fc = gl_FragCoord.xy - uPane.xy;
  vec3 acc = vec3(0.0);
  float zz = 1.0, lm = uK > 0.0 ? -1.0 / uK : -1e30, he = uEye.y, al = 1.0;
  bool ball = uBall == 1, par = uK == 0.0;

  if (uMode == 1) { // the sphere of directions around the eye, seen from behind and above, near half cut away
    vec2 uv = (fc / uPane.w * 2.0 - 1.0) * 1.03;
    float r = length(uv), e = 2.06 / uPane.w;
    if (r > 1.03) {
      discard;
    }
    vec3 F = normalize(vec3(uf.x, 0.0, uf.z) - vec3(uu.x, 0.0, uu.z) * uf.y), Rr = ur;
    vec3 V = normalize(F * 0.9 + vec3(0.0, 0.42 * clamp(uf.y * 3.0 - 0.5, -1.0, 1.0), 0.0));
    vec3 U = normalize(cross(V, Rr));
    if (U.y < 0.0) {
      U = -U;
    }
    #define DIR(q) (Rr * (q).x + U * (q).y + V * sqrt(max(0.0, 1.0 - dot(q, q))))
    vec2 u1 = uv * min(1.0, 0.999 / max(r, 1e-3));
    vec3 d = DIR(u1);
    vec3 c = shade(
      uEye, d, vec3(0.0),
      uEye, DIR(u1 - vec2(sign(uv.x) * e, 0.0)), vec3(0.0),
      uEye, DIR(u1 - vec2(0.0, sign(uv.y) * e)), vec3(0.0),
      0.0, ball, uL, false, he, e, e, false
    );

    // The frame the viewer is actually looking through, drawn onto the sphere.
    float z = dot(d, uf), tx = uHalf * uK * uPane.z, ty = uHalf * uK;
    float m = z > 0.0 ? max(abs(dot(d, ur)) / z - tx, abs(dot(d, uu)) / z - ty) : 1.0;
    c = mix(c * vec3(0.50, 0.44, 0.58), c, smoothstep(e * 0.7, -e * 0.7, m));
    if (z > 0.0) {
      c = mix(c, vec3(1.0), smoothstep(e * 1.6, e * 0.6, abs(m)));
    }
    c = mix(c, vec3(1.0), smoothstep(e * 1.5, e * 0.5, abs(d.y)) * 0.8);
    float dot1 = length(d - uf);
    c = mix(c, vec3(1.0), smoothstep(0.05 + e, 0.05, dot1) * smoothstep(0.08, 0.02, ty));
    c = mix(c, vec3(1.0), smoothstep(1.0 - 2.5 * e, 1.0 - e, r));

    al = smoothstep(1.0 + e, 1.0 - e, r);
    outc = vec4(c * al, al);
    gl_FragDepth = ball && gh ? 0.0 : 1.0;
    return;
  }

  float e = 2.0 / uPane.w, za = 0.0;
  int N = uAA;
  bool every = true;

  if (N == 1) { // one sample is enough except where ground meets sky
    int k = 0;
    for (int i = 0; i < 5; i++) {
      vec2 uv = (fc - 0.5 * uPane.zw
        + vec2(i == 1 ? 1.0 : i == 2 ? -1.0 : 0.0, i == 3 ? 1.0 : i == 4 ? -1.0 : 0.0)) * e;
      vec3 Q = uHalf * (uv.x * ur + uv.y * uu), p = uF + Q, d = uf + uK * Q;
      float l = lm, t;
      vec2 g;
      bool u;
      if (par && uf.y == 0.0) {
        d.y = 0.0;
      }
      if (uL > 0.0) {
        p = uS + uG * Q;
        l = uLm;
      }
      if (land(p, d, Q, l, ball, uL, (uL > 0.0 ? uS.y : he) < 0.0, false, g, t, u)) {
        k++;
      }
    }
    if (k > 0 && k < 5) {
      N = 4;
    }
  }

  for (int i = 0; i < N; i++) {
    vec2 j = N == 1
      ? vec2(0.0)
      : vec2(
        i == 0 ? -0.125 : i == 1 ? 0.375 : i == 2 ? 0.125 : -0.375,
        i == 0 ? -0.375 : i == 1 ? -0.125 : i == 2 ? 0.375 : 0.125
      );
    vec2 uv = (fc + j - 0.5 * uPane.zw) * e;
    vec3 Q = uHalf * (uv.x * ur + uv.y * uu), ax = uHalf * e * ur, ay = uHalf * e * uu;
    vec3 p = uF + Q, d = uf + uK * Q, sx = ax, sy = ay;
    float l = lm;
    if (par && uf.y == 0.0) {
      d.y = 0.0;
    }
    if (uL > 0.0) {
      p = uS + uG * Q;
      sx = uG * ax;
      sy = uG * ay;
      l = uLm;
    }
    acc += shade(
      p, d, Q, p + sx, d + uK * ax, Q + ax, p + sy, d + uK * ay, Q + ay,
      l, ball, uL, par, uL > 0.0 ? uS.y : he, e * uHalf * uK, uHalf * e, uRef == 1
    );
    zz = min(zz, gz);
    za += gz;
    every = every && gh;
  }

  // Where every sample hit the ground the depth is their average, so that
  // anything lying flat on the ground is not hidden by the nearest of them.
  gl_FragDepth = every ? za / float(N) : zz;
  outc = vec4(acc / float(N), 1.0);
}
