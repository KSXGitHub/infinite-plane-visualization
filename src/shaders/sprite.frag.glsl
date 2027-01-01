#version 300 es
precision highp float;

in vec2 q;
flat in vec4 col, ex;
flat in float rad;
flat in int kind;
out vec4 o;

void main() {
  float r = length(q);
  // How wide a pixel is in the square's own coordinates, which is how wide an
  // edge has to be drawn for it to look sharp rather than jagged.
  float e = 1.5 / rad;
  float a;
  vec3 c = col.rgb;

  if (kind == 0) { // a star
    a = smoothstep(1.0, 0.15, r);
    a *= a;
    c = mix(c, vec3(1.0), smoothstep(0.35, 0.0, r) * 0.6);
  } else if (kind == 1) { // a galaxy, an ellipse turned to its own angle
    vec2 w = vec2(q.x * ex.x + q.y * ex.y, (q.y * ex.x - q.x * ex.y) / ex.z);
    r = length(w);
    a = exp(-r * 3.2) * smoothstep(1.0, 0.6, r) * 1.4;
    c = mix(c, vec3(1.0, 0.93, 0.82), exp(-r * 7.0));
  } else if (kind == 2) { // a ball lit from wherever the Sun is
    a = smoothstep(1.0, 1.0 - e, r);
    c *= 0.05 + 0.95 * smoothstep(-0.06, 0.35, dot(vec3(q, sqrt(max(0.0, 1.0 - r * r))), ex.xyz));
  } else if (kind == 3) { // the Sun, whose glare reaches past its edge
    float d = ex.x;
    c = mix(c, vec3(1.0), 0.65);
    a = max(smoothstep(d + e, d - e, r), 0.75 * pow(max(0.0, 1.0 - r), 2.5));
  } else { // Saturn, whose rings run from 1.24 to 2.27 radii
    vec2 w = vec2(q.x * ex.x + q.y * ex.y, q.y * ex.x - q.x * ex.y) * 2.4;
    float b = length(w);
    // The rings are a circle seen at an angle, so a point is on them by its
    // distance from the middle with the squashed axis stretched back out.
    float h = length(vec2(w.x, w.y / max(ex.z, 0.02)));
    float k = e * 2.4;
    float ball = smoothstep(1.0, 1.0 - k, b);
    float ring = smoothstep(1.24 - k, 1.24 + k, h)
      * smoothstep(2.27 + k, 2.27 - k, h)
      * (1.0 - 0.75 * smoothstep(0.05 + k, 0.0, abs(h - 1.99)));
    // The half of the rings behind the ball is hidden by it.
    if (b < 1.0 && w.y * ex.w > 0.0) {
      ring = 0.0;
    }
    a = max(ball, ring * 0.85);
    c *= ring > 0.0 ? 0.82 + 0.18 * sin(h * 9.0) : 1.0 - 0.12 * sin(w.y * 9.0);
  }

  a = clamp(a, 0.0, 1.0) * col.a;
  if (a < 0.004) {
    discard;
  }
  o = vec4(c * a, a);
}
