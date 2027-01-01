#version 300 es

// One square per star, planet or galaxy, already placed by the script.

layout(location = 0) in vec4 aAt; // x, y, radius in pixels, kind
layout(location = 1) in vec4 aColour; // colour
layout(location = 2) in vec4 aExtra; // whatever the kind needs besides a colour
layout(location = 3) in float aDepth; // depth

uniform vec2 uSize;

out vec2 vSquare;
flat out vec4 vColour, vExtra;
flat out float vRadius;
flat out int vKind;

void main() {
  vSquare = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vColour = aColour;
  vExtra = aExtra;
  vRadius = aAt.z;
  vKind = int(aAt.w + 0.5);
  gl_Position = vec4(aAt.xy + vSquare * aAt.z * 2.0 / uSize, aDepth, 1.0);
}
