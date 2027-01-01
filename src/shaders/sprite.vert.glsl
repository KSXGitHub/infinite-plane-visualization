#version 300 es

// One square per star, planet or galaxy, already placed by the script.

layout(location = 0) in vec4 a; // x, y, radius in pixels, kind
layout(location = 1) in vec4 b; // colour
layout(location = 2) in vec4 c; // whatever the kind needs besides a colour
layout(location = 3) in float d; // depth

uniform vec2 uSize;

out vec2 q;
flat out vec4 col, ex;
flat out float rad;
flat out int kind;

void main() {
  q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  col = b;
  ex = c;
  rad = a.z;
  kind = int(a.w + 0.5);
  gl_Position = vec4(a.xy + q * a.z * 2.0 / uSize, d, 1.0);
}
