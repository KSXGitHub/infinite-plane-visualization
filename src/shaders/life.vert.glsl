#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec3 aP; // the vertex, in the mesh's own coordinates
layout(location = 1) in vec3 aN; // its normal
layout(location = 2) in vec3 aC; // its colour
layout(location = 3) in float aW; // whatever the kind bends by: how far out along a wing, how far up a stem

layout(location = 4) in vec4 i0; // where this one stands, and how big it is
layout(location = 5) in vec4 i1; // how it is turned, and its colour
layout(location = 6) in vec4 i2; // a second colour, and how much of it to take
layout(location = 7) in vec4 i3; // whatever else the kind needs

uniform vec3 uf, ur, uu, uF, uS;
uniform float uHalf, uK, uG, uL, uAsp, uTime, uSpan, uSway;
uniform int uBall, uKind, uPass;
uniform vec2 uPosW;

out vec3 vC, vN;
out float vT, vH, vS, vA, vR;
out vec2 vQ;

//#common

// Where a point in the world lands on the frame, along whichever light path
// the sandbox is set to.
vec4 proj(vec3 P) {
  vS = uS.y;
  vH = P.y;

  // On a ball, a point is carried round the curve by its distance along it.
  if (uBall == 1) {
    float r = length(P.xz);
    if (r > 1.0) {
      float a = r / R, s = sin(0.5 * a), y = P.y;
      P.xz *= (R + y) * sin(a) / r;
      P.y = y * cos(a) - 2.0 * R * s * s;
    }
  }

  // Falling light under a perspective camera: the point is moved to where
  // straight light would have to start to arrive along the curve it does.
  if (uL > 0.0 && uG == 0.0) {
    float h = uS.y, r = length(P.xz);
    vT = vR = r;
    P.y = h + (r * r / uL + P.y * (2.0 + P.y / uL) - h * (2.0 + h / uL)) / (2.0 * (1.0 + h / uL));
  } else if (uL > 0.0 && length(uf.xz) > 1e-4) {
    // Falling light under a camera that is not purely perspective: the light
    // path is solved for rather than inverted, since there is no inverse.
    vec3 q = P - uS;
    float L = uL, m0 = length(uf.xz);
    vec2 w = uf.xz / m0;
    float Pr = dot(q.xz, ur.xz), Pw = dot(q.xz, w), uw = dot(uu.xz, w);
    float e = uS.y / L, Y = P.y / L * (P.y / L + 2.0), qx = Pr, qy;

    if (uK == 0.0) {
      // Parallel: the path is a quadratic in the height on the frame, so it is
      // solved rather than searched for. The root is written as c over the sum
      // rather than the difference of two nearly equal numbers.
      float a0 = 1.0 + e, T = uf.y / m0, x = Pw / L;
      float c = e * (e + 2.0) + 2.0 * T * a0 * x - x * x - Y;
      float B = a0 / m0, s = B * B - c;
      if (s < 0.0 || a0 <= 0.0) {
        return vec4(9.0, 9.0, 0.0, 1.0);
      }
      qy = -c / (B + sqrt(s)) * L;
      vT = Pw - qy * uw;
    } else {
      // Between perspective and parallel: the height on the frame is found by
      // halving the span it lies in, since nothing solves it.
      float den = uG * m0 + uK * Pw, lo = -1.7 * uHalf, hi = 1.7 * uHalf, X = 0.0;
      if (den <= 0.0) {
        return vec4(9.0, 9.0, 0.0, 1.0);
      }
      for (int i = 0; i < 22; i++) {
        qy = 0.5 * (lo + hi);
        float mw = max(m0 + uK * qy * uw, 1e-5);
        qx = Pr * mw / den;
        float dr = uK * qx, m = length(vec2(mw, dr));
        float b = (uS.y + uG * qy * uu.y) / L, T = (uf.y + uK * qy * uu.y) / m;
        X = ((Pw - uG * qy * uw) * mw + (Pr - uG * qx) * dr) / m / L;
        if (b * (b + 2.0) + 2.0 * (1.0 + b) * T * X - X * X - Y > 0.0) {
          hi = qy;
        } else {
          lo = qy;
        }
      }
      vT = X * L;
    }

    vR = abs(vT);
    vS = uS.y + uG * qy * uu.y;
    return vec4(qx / uHalf / uAsp, qy / uHalf, 0.0, 1.0);
  } else {
    vT = dot(P - uS, uf);
    vR = length(P - uS);
  }

  vec3 q = P - uF;
  float w = 1.0 + uK * dot(q, uf);
  return vec4(dot(q, ur) / (uHalf * uAsp), dot(q, uu) / uHalf, uK > 0.0 ? w - 0.24 * uK : 0.0, w);
}

// Turn a direction by a yaw, a pitch and a roll, in that order.
void turn(inout vec3 p, float yaw, float pitch, float roll) {
  float a = sin(yaw), b = cos(yaw), c = sin(pitch), d = cos(pitch), e = sin(roll), f = cos(roll);
  vec3 Fw = vec3(d * a, c, d * b), Rt = vec3(b, 0.0, -a), Up = vec3(-c * a, d, -c * b);
  vec3 R2 = Rt * f - Up * e;
  Up = Up * f + Rt * e;
  p = p.x * R2 + p.y * Up + p.z * Fw;
}

void main() {
  vec3 p = aP, n = aN, c = aC, O;
  vA = 1.0;
  vQ = vec2(0.0);

  if (uKind == 3) { // plants: i0 = world x, z, size, heading; i1.x = a random number for the colour
    vec2 w = i0.xy;
    float s = i0.z, y = i0.w;
    vec4 h = vec4(fract(y * 7.31), 0.0, i1.x, 0.0);
    p = vec3(p.x * cos(y) + p.z * sin(y), p.y, p.z * cos(y) - p.x * sin(y));
    n = vec3(n.x * cos(y) + n.z * sin(y), n.y, n.z * cos(y) - n.x * sin(y));

    // The gusts travel downwind at the speed the wind blows, so a plant bends
    // after the one upwind of it rather than against it, and the bend is along
    // the way the wind goes.
    vec2 way = windWay();
    float sp = windSpeed(), ph = dot(w, way);
    float gust = sin(0.11 * (ph - sp * uTime)) + 0.5 * sin(0.9 * (ph - sp * uTime) + h.x * 6.0);
    p *= s;
    p.xz += aW * uSway * s * gust * windShow(sp) * way;

    // A flower takes one of four colours; everything else is green, lighter or darker.
    if (c.r > 1.5) {
      c = h.z < 0.14
        ? vec3(0.98, 0.80, 0.36)
        : h.z < 0.28 ? vec3(0.98, 0.96, 0.94) : h.z < 0.42 ? vec3(0.72, 0.44, 0.86) : vec3(0.96, 0.40, 0.52);
    } else {
      c *= vec3(0.84, 0.88, 0.80) + vec3(0.30, 0.22, 0.20) * h.z;
    }

    O = vec3(w.x - uPosW.x, 0.0, w.y - uPosW.y);
  } else {
    float s = i0.w;
    O = i0.xyz;
    vA = i3.w;

    if (uKind == 1) { // birds: the inner and the outer wing beat with a lag, and a fold tucks them back for a dive
      if (aW != 0.0) {
        float q = abs(aW), g = sign(aW), h = 0.44 * uSpan;
        float a1 = i3.x * sin(i1.w) + 0.10, a2 = i3.x * 1.15 * sin(i1.w - 0.95) - 0.13;
        float i = min(q, h), o = max(q - h, 0.0);
        float x = i * cos(a1) + o * cos(a1 + a2), y = i * sin(a1) + o * sin(a1 + a2);
        p.x = g * x * mix(1.0, 0.20, i3.y);
        p.y += y * (1.0 - 0.8 * i3.y);
        p.z -= q * 0.72 * i3.y;
        float a = q < h ? a1 : a1 + a2;
        n = vec3(-g * sin(a), cos(a), 0.0);
      }
    } else if (uKind == 2) { // swimmers: the back arches, the tail beats up and down
      float z = p.z, k = i3.x, tail = pow(clamp((uSpan - z) / (2.0 * uSpan), 0.0, 1.0), 2.0);
      p.y += i3.y * tail * sin(i1.w + z * 0.8);
      if (abs(k) > 1e-4) {
        float a = k * z, y = p.y;
        p.y = (cos(a) - 1.0) / k + y * cos(a);
        p.z = sin(a) / k + y * sin(a);
        n = vec3(n.x, n.y * cos(a) - n.z * sin(a), n.z * cos(a) + n.y * sin(a));
      }
    } else {
      p *= i3.xyz;
      c = mix(c, i2.rgb, aW * i2.a);
      if (uPass == 2) {
        vA *= aW;
      }
    }

    p *= s;
    turn(p, i1.x, i1.y, i1.z);
    turn(n, i1.x, i1.y, i1.z);
  }

  p += O;

  // The shadow pass flattens the mesh onto the ground along the Sun's direction.
  if (uPass == 1) {
    p.xz -= SUN.xz / SUN.y * max(p.y, 0.0);
    p.y = 0.0;
  }

  vC = c;
  vN = n;
  gl_Position = proj(p);
}
