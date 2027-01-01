// Droplets, spray and mist: a round dot that always faces the camera.
void main() {
  vSquare = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vColour = iTurn.rgb;
  vAlpha = iTurn.a;
  vNormal = vec3(0.0, 1.0, 0.0);
  gl_Position = proj(iPlace.xyz);
  gl_Position.xy += vSquare * iPlace.w / uHalfFrame * vec2(1.0 / uAsp, 1.0);
}
