#version 300 es
precision highp float;
precision highp int;

in vec3 vC, vN;
in float vT, vH, vS, vA, vR;
in vec2 vQ;
out vec4 o;

uniform vec3 uf, uS;
uniform float uL, uAir, uShift, uK, uFlat;
uniform int uPass, uThin;

//#common

void main() {
  gl_FragDepth = zm(vT - abs(vT) * uFlat);

  // How far the light travelled through air on its way here, which is the
  // distance itself where the air is even and less where it thins with height.
  float q = max(uS.y, 0.0) / HA;
  float av = q < 1e-3 ? 1.0 : (1.0 - exp(-q)) / q;
  float T = uK == 0.0 && uL == 0.0 ? HA / max(abs(uf.y), 1e-3) : vR * av;
  float fog = uAir > 0.0 ? exp(-uAir * T) : 1.0;

  // The shadow pass lays a flat patch on the ground rather than lighting anything.
  if (uPass == 1) {
    float a = 0.36 * fog;
    o = vec4(vec3(0.14, 0.07, 0.22) * a, a);
    return;
  }

  vec3 n = normalize(vN), c = vC;

  // A dot is round, so the corners of its square are thrown away.
  if (uPass == 3) {
    float r = length(vQ);
    if (r > 1.0) {
      discard;
    }
    float a = vA * (1.0 - r * r) * fog;
    o = vec4(c * a, a);
    return;
  }

  // A blade or a leaf is lit from both faces, since light reaches it through the other side.
  float l = uThin == 1 ? 0.30 + 0.55 * abs(dot(n, SUN)) : max(dot(n, SUN), 0.0);
  c *= 0.58 + 0.62 * l + 0.10 * max(n.y, 0.0);

  if (uShift > 0.0 && uL > 0.0) {
    c = shifted(c, (1.0 + vH / uL) / (1.0 + vS / uL));
  }

  if (uPass == 2) {
    float a = vA * fog;
    o = vec4(c * a, a);
    return;
  }

  o = vec4(mix(airc(0.0), c, fog), 1.0);
}
