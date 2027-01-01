#version 300 es
precision highp float;
precision highp int;

in vec3 vColour, vNormal;
in float vAlong, vHeight, vStart, vAlpha, vAway;
in vec2 vSquare;
out vec4 outColour;

uniform vec3 uForward, uStart;
uniform float uFallRadius, uAir, uShift, uOverDist, uFlat;
uniform int uPass, uThin;

//#common

void main() {
  gl_FragDepth = depthOf(vAlong - abs(vAlong) * uFlat);

  // How far the light travelled through air on its way here, which is the
  // distance itself where the air is even and less where it thins with height.
  float up = max(uStart.y, 0.0) / SCALE_HEIGHT;
  float thinner = up < 1e-3 ? 1.0 : (1.0 - exp(-up)) / up;
  float thickness = uOverDist == 0.0 && uFallRadius == 0.0
    ? SCALE_HEIGHT / max(abs(uForward.y), 1e-3)
    : vAway * thinner;
  float through = uAir > 0.0 ? exp(-uAir * thickness) : 1.0;

  // The shadow pass lays a flat patch on the ground rather than lighting anything.
  if (uPass == 1) {
    float alpha = 0.36 * through;
    outColour = vec4(vec3(0.14, 0.07, 0.22) * alpha, alpha);
    return;
  }

  vec3 normal = normalize(vNormal), colour = vColour;

  // A dot is round, so the corners of its square are thrown away.
  if (uPass == 3) {
    float outFromMiddle = length(vSquare);
    if (outFromMiddle > 1.0) {
      discard;
    }
    float alpha = vAlpha * (1.0 - outFromMiddle * outFromMiddle) * through;
    outColour = vec4(colour * alpha, alpha);
    return;
  }

  // A blade or a leaf is lit from both faces, since light reaches it through the other side.
  float lit = uThin == 1 ? 0.30 + 0.55 * abs(dot(normal, SUN)) : max(dot(normal, SUN), 0.0);
  colour *= 0.58 + 0.62 * lit + 0.10 * max(normal.y, 0.0);

  if (uShift > 0.0 && uFallRadius > 0.0) {
    colour = shifted(colour, (1.0 + vHeight / uFallRadius) / (1.0 + vStart / uFallRadius));
  }

  if (uPass == 2) {
    float alpha = vAlpha * through;
    outColour = vec4(colour * alpha, alpha);
    return;
  }

  outColour = vec4(mix(airColour(0.0), colour, through), 1.0);
}
