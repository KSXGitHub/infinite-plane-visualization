// Droplets, spray and mist: a round dot that always faces the camera.
void main() {
  vQ = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vC = i1.rgb;
  vA = i1.a;
  vN = vec3(0.0, 1.0, 0.0);
  gl_Position = proj(i0.xyz);
  gl_Position.xy += vQ * i0.w / uHalf * vec2(1.0 / uAsp, 1.0);
}
