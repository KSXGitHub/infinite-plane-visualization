#version 300 es
precision highp float;

in vec2 vSquare;
flat in vec4 vColour, vExtra;
flat in float vRadius;
flat in int vKind;
out vec4 outColour;

void main() {
  float outFromMiddle = length(vSquare);
  // How wide a pixel is in the square's own coordinates, which is how wide an
  // edge has to be drawn for it to look sharp rather than jagged.
  float edge = 1.5 / vRadius;
  float alpha;
  vec3 colour = vColour.rgb;

  if (vKind == 0) { // a star
    alpha = smoothstep(1.0, 0.15, outFromMiddle);
    alpha *= alpha;
    colour = mix(colour, vec3(1.0), smoothstep(0.35, 0.0, outFromMiddle) * 0.6);
  } else if (vKind == 1) { // a galaxy, an ellipse turned to its own angle
    vec2 turned = vec2(
      vSquare.x * vExtra.x + vSquare.y * vExtra.y,
      (vSquare.y * vExtra.x - vSquare.x * vExtra.y) / vExtra.z
    );
    outFromMiddle = length(turned);
    alpha = exp(-outFromMiddle * 3.2) * smoothstep(1.0, 0.6, outFromMiddle) * 1.4;
    colour = mix(colour, vec3(1.0, 0.93, 0.82), exp(-outFromMiddle * 7.0));
  } else if (vKind == 2) { // a ball lit from wherever the Sun is
    alpha = smoothstep(1.0, 1.0 - edge, outFromMiddle);
    colour *= 0.05 + 0.95 * smoothstep(
      -0.06,
      0.35,
      dot(vec3(vSquare, sqrt(max(0.0, 1.0 - outFromMiddle * outFromMiddle))), vExtra.xyz)
    );
  } else if (vKind == 3) { // the Sun, whose glare reaches past its edge
    float disc = vExtra.x;
    colour = mix(colour, vec3(1.0), 0.65);
    alpha = max(
      smoothstep(disc + edge, disc - edge, outFromMiddle),
      0.75 * pow(max(0.0, 1.0 - outFromMiddle), 2.5)
    );
  } else { // Saturn, whose rings run from 1.24 to 2.27 radii
    vec2 turned = vec2(
      vSquare.x * vExtra.x + vSquare.y * vExtra.y,
      vSquare.y * vExtra.x - vSquare.x * vExtra.y
    ) * 2.4;
    float fromMiddle = length(turned);
    // The rings are a circle seen at an angle, so a point is on them by its
    // distance from the middle with the squashed axis stretched back out.
    float inRings = length(vec2(turned.x, turned.y / max(vExtra.z, 0.02)));
    float ringEdge = edge * 2.4;
    float ball = smoothstep(1.0, 1.0 - ringEdge, fromMiddle);
    float ring = smoothstep(1.24 - ringEdge, 1.24 + ringEdge, inRings)
      * smoothstep(2.27 + ringEdge, 2.27 - ringEdge, inRings)
      * (1.0 - 0.75 * smoothstep(0.05 + ringEdge, 0.0, abs(inRings - 1.99)));
    // The half of the rings behind the ball is hidden by it.
    if (fromMiddle < 1.0 && turned.y * vExtra.w > 0.0) {
      ring = 0.0;
    }
    alpha = max(ball, ring * 0.85);
    colour *= ring > 0.0 ? 0.82 + 0.18 * sin(inRings * 9.0) : 1.0 - 0.12 * sin(turned.y * 9.0);
  }

  alpha = clamp(alpha, 0.0, 1.0) * vColour.a;
  if (alpha < 0.004) {
    discard;
  }
  outColour = vec4(colour * alpha, alpha);
}
