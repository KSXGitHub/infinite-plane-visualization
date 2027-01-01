#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec3 aVertex; // the vertex, in the mesh's own coordinates
layout(location = 1) in vec3 aNormal; // its normal
layout(location = 2) in vec3 aColour; // its colour
layout(location = 3) in float aBend; // whatever the kind bends by: how far out along a wing, how far up a stem

layout(location = 4) in vec4 iPlace; // where this one stands, and how big it is
layout(location = 5) in vec4 iTurn; // how it is turned, and its colour
layout(location = 6) in vec4 iTint; // a second colour, and how much of it to take
layout(location = 7) in vec4 iKind; // whatever else the kind needs

uniform vec3 uForward, uRight, uUp, uFocus, uStart, uEye;
uniform float uHalfFrame, uOverDist, uSpread, uFallRadius, uAsp, uTime, uSpan, uSway;
uniform int uBall, uKind, uPass;
uniform vec2 uPosW;

out vec3 vColour, vNormal;
out float vAlong, vHeight, vStart, vAlpha, vAway;
out vec2 vSquare;

//#common

// Where a point in the world lands on the frame, along whichever light path
// the sandbox is set to.
vec4 proj(vec3 at) {
  vStart = uStart.y;
  vHeight = at.y;
  // Written here so that they are written on every way out. A vertex no sight
  // line reaches leaves with a position off the frame, and a triangle with one
  // such vertex is clipped rather than dropped, so the part of it that
  // survives reads whatever these two were left holding.
  vAlong = vAway = 0.0;

  // On a ball, a point is carried round the curve by its distance along it.
  if (uBall == 1) {
    float run = length(at.xz);
    if (run > 1.0) {
      float angle = run / EARTH_RADIUS, halfAngle = sin(0.5 * angle), height = at.y;
      at.xz *= (EARTH_RADIUS + height) * sin(angle) / run;
      at.y = height * cos(angle) - 2.0 * EARTH_RADIUS * halfAngle * halfAngle;
    }
  }

  // Falling light under a perspective camera: the point is moved to where
  // straight light would have to start to arrive along the curve it does.
  if (uFallRadius > 0.0 && uSpread == 0.0) {
    float eye = uStart.y, run = length(at.xz);
    vAlong = vAway = run;
    // The two heights are subtracted before anything is multiplied out. A
    // creature standing near eye height then has its difference taken exactly,
    // where multiplying out first takes it between two large numbers that
    // nearly cancel.
    at.y = eye
      + (run * run / uFallRadius + (at.y - eye) * (2.0 + (at.y + eye) / uFallRadius))
        / (2.0 * (1.0 + eye / uFallRadius));
  } else if (uFallRadius > 0.0 && length(uForward.xz) > 1e-30) {
    // Falling light under a camera that is not purely perspective: the light
    // path is solved for rather than inverted, since there is no inverse.
    //
    // A centre line pointing straight up or down is solved like any other,
    // because the frame's own sight lines still lean away from it along the
    // ground. Giving up on it instead would hand the vertex to the straight
    // light, which measures depth along the view axis while the ground shader
    // measures it by horizontal distance. The test is against a length of
    // zero, which would leave `ahead` undefined, and which no pitch the panel
    // reaches gives.
    vec3 fromStart = at - uStart;
    float fallRadius = uFallRadius, centreRun = length(uForward.xz);
    vec2 ahead = uForward.xz / centreRun;
    float sideways = dot(fromStart.xz, uRight.xz);
    float forwards = dot(fromStart.xz, ahead);
    float upAhead = dot(uUp.xz, ahead);
    float above = uStart.y / fallRadius;
    float rise = at.y / fallRadius * (at.y / fallRadius + 2.0);
    float onFrameX = sideways, onFrameY = 0.0;

    if (uOverDist == 0.0) {
      // Parallel: the path is a quadratic in the height on the frame, so it is
      // solved rather than searched for. The root is written as c over the sum
      // rather than the difference of two nearly equal numbers.
      float start = 1.0 + above, slope = uForward.y / centreRun, reach = forwards / fallRadius;
      float constant = above * (above + 2.0) + 2.0 * slope * start * reach - reach * reach - rise;
      float linear = start / centreRun, root = linear * linear - constant;
      if (root < 0.0 || start <= 0.0) {
        return vec4(9.0, 9.0, 0.0, 1.0);
      }
      onFrameY = -constant / (linear + sqrt(root)) * fallRadius;
      vAlong = forwards - onFrameY * upAhead;
    } else {
      // Between perspective and parallel: the height on the frame is found by
      // halving the span it lies in, since nothing solves it.
      float spread = uSpread * centreRun + uOverDist * forwards;
      float low = -1.7 * uHalfFrame, high = 1.7 * uHalfFrame, reach = 0.0;
      if (spread <= 0.0) {
        return vec4(9.0, 9.0, 0.0, 1.0);
      }
      for (int halving = 0; halving < 22; halving++) {
        onFrameY = 0.5 * (low + high);
        float run = max(centreRun + uOverDist * onFrameY * upAhead, 1e-5);
        onFrameX = sideways * run / spread;
        float sideRun = uOverDist * onFrameX, wholeRun = length(vec2(run, sideRun));
        float start = (uStart.y + uSpread * onFrameY * uUp.y) / fallRadius;
        float slope = (uForward.y + uOverDist * onFrameY * uUp.y) / wholeRun;
        reach = ((forwards - uSpread * onFrameY * upAhead) * run
          + (sideways - uSpread * onFrameX) * sideRun) / wholeRun / fallRadius;
        if (start * (start + 2.0) + 2.0 * (1.0 + start) * slope * reach - reach * reach - rise > 0.0) {
          high = onFrameY;
        } else {
          low = onFrameY;
        }
      }
      vAlong = reach * fallRadius;
    }

    vAway = abs(vAlong);
    vStart = uStart.y + uSpread * onFrameY * uUp.y;
    return vec4(onFrameX / uHalfFrame / uAsp, onFrameY / uHalfFrame, 0.0, 1.0);
  } else {
    vAlong = dot(at - uStart, uForward);
    // How far the light came, which is measured from the eye rather than from
    // where the sight lines start, because the air is what the eye looks
    // through. The ground shader measures it from the same point.
    vAway = length(at - uEye);
  }

  vec3 fromFocus = at - uFocus;
  float depth = 1.0 + uOverDist * dot(fromFocus, uForward);
  return vec4(
    dot(fromFocus, uRight) / (uHalfFrame * uAsp),
    dot(fromFocus, uUp) / uHalfFrame,
    uOverDist > 0.0 ? depth - 0.24 * uOverDist : 0.0,
    depth
  );
}

// Turn a direction by a yaw, a pitch and a roll, in that order.
void turn(inout vec3 way, float yaw, float pitch, float roll) {
  float sinYaw = sin(yaw), cosYaw = cos(yaw);
  float sinPitch = sin(pitch), cosPitch = cos(pitch);
  float sinRoll = sin(roll), cosRoll = cos(roll);
  vec3 forward = vec3(cosPitch * sinYaw, sinPitch, cosPitch * cosYaw);
  vec3 right = vec3(cosYaw, 0.0, -sinYaw);
  vec3 up = vec3(-sinPitch * sinYaw, cosPitch, -sinPitch * cosYaw);
  vec3 rolled = right * cosRoll - up * sinRoll;
  up = up * cosRoll + right * sinRoll;
  way = way.x * rolled + way.y * up + way.z * forward;
}

void main() {
  vec3 vertex = aVertex, normal = aNormal, colour = aColour, stands;
  vAlpha = 1.0;
  vSquare = vec2(0.0);

  if (uKind == 3) { // plants: iPlace = world x, z, size, heading; iTurn.x = a random number for the colour
    vec2 world = iPlace.xy;
    float size = iPlace.z, heading = iPlace.w;
    float sway = fract(heading * 7.31), shade = iTurn.x;
    vertex = vec3(
      vertex.x * cos(heading) + vertex.z * sin(heading),
      vertex.y,
      vertex.z * cos(heading) - vertex.x * sin(heading)
    );
    normal = vec3(
      normal.x * cos(heading) + normal.z * sin(heading),
      normal.y,
      normal.z * cos(heading) - normal.x * sin(heading)
    );

    // The gusts travel downwind at the speed the wind blows, so a plant bends
    // after the one upwind of it rather than against it, and the bend is along
    // the way the wind goes.
    vec2 way = windWay();
    float speed = windSpeed(), phase = dot(world, way);
    float gust = sin(0.11 * (phase - speed * uTime))
      + 0.5 * sin(0.9 * (phase - speed * uTime) + sway * 6.0);
    vertex *= size;
    vertex.xz += aBend * uSway * size * gust * windShow(speed) * way;

    // A flower takes one of four colours; everything else is green, lighter or darker.
    if (colour.r > 1.5) {
      colour = shade < 0.14
        ? vec3(0.98, 0.80, 0.36)
        : shade < 0.28
          ? vec3(0.98, 0.96, 0.94)
          : shade < 0.42 ? vec3(0.72, 0.44, 0.86) : vec3(0.96, 0.40, 0.52);
    } else {
      colour *= vec3(0.84, 0.88, 0.80) + vec3(0.30, 0.22, 0.20) * shade;
    }

    stands = vec3(world.x - uPosW.x, 0.0, world.y - uPosW.y);
  } else {
    float size = iPlace.w;
    stands = iPlace.xyz;
    vAlpha = iKind.w;

    if (uKind == 1) { // birds: the inner and the outer wing beat with a lag, and a fold tucks them back for a dive
      if (aBend != 0.0) {
        float outAlong = abs(aBend), side = sign(aBend), elbow = 0.44 * uSpan;
        float innerAngle = iKind.x * sin(iTurn.w) + 0.10;
        float outerAngle = iKind.x * 1.15 * sin(iTurn.w - 0.95) - 0.13;
        float inner = min(outAlong, elbow), outer = max(outAlong - elbow, 0.0);
        float across = inner * cos(innerAngle) + outer * cos(innerAngle + outerAngle);
        float up = inner * sin(innerAngle) + outer * sin(innerAngle + outerAngle);
        vertex.x = side * across * mix(1.0, 0.20, iKind.y);
        vertex.y += up * (1.0 - 0.8 * iKind.y);
        vertex.z -= outAlong * 0.72 * iKind.y;
        float angle = outAlong < elbow ? innerAngle : innerAngle + outerAngle;
        normal = vec3(-side * sin(angle), cos(angle), 0.0);
      }
    } else if (uKind == 2) { // swimmers: the back arches, the tail beats up and down
      float back = vertex.z, arch = iKind.x;
      float tail = clamp((uSpan - back) / (2.0 * uSpan), 0.0, 1.0);
      tail *= tail;
      vertex.y += iKind.y * tail * sin(iTurn.w + back * 0.8);
      if (abs(arch) > 1e-4) {
        float angle = arch * back, height = vertex.y;
        vertex.y = (cos(angle) - 1.0) / arch + height * cos(angle);
        vertex.z = sin(angle) / arch + height * sin(angle);
        normal = vec3(
          normal.x,
          normal.y * cos(angle) - normal.z * sin(angle),
          normal.z * cos(angle) + normal.y * sin(angle)
        );
      }
    } else {
      vertex *= iKind.xyz;
      // A scale that differs along each axis turns a normal away from the
      // face it stands on unless the normal is divided by that scale rather
      // than multiplied. `life.frag.glsl` makes it a unit vector again.
      normal /= iKind.xyz;
      colour = mix(colour, iTint.rgb, aBend * iTint.a);
      if (uPass == 2) {
        vAlpha *= aBend;
      }
    }

    vertex *= size;
    turn(vertex, iTurn.x, iTurn.y, iTurn.z);
    turn(normal, iTurn.x, iTurn.y, iTurn.z);
  }

  vertex += stands;

  // The shadow pass flattens the mesh onto the ground along the Sun's direction.
  if (uPass == 1) {
    vertex.xz -= SUN.xz / SUN.y * max(vertex.y, 0.0);
    vertex.y = 0.0;
  }

  vColour = colour;
  vNormal = normal;
  gl_Position = proj(vertex);
}
