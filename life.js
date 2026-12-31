/* Everything that stands, drives, flies or swims on the plane.
   Meshes are drawn as instances. The vertex shader bends each vertex along the same light paths that the ground uses, so
   all of this also works on Earth, in falling light and in parallel projection. Units are metres and seconds.
   Model space: +z forward, +x right, +y up. World: x east, y up, z north. All motion is a pure function of the time T. */
self.Life = (gl, common) => {
'use strict';
const {sin, cos, sqrt, abs, min, max, PI, hypot, atan2, floor, ceil, round, exp} = Math;
const R3 = [1, 0, 0], clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
// same integer hash as in the shaders, so the CPU and the GPU agree
const h21 = (x, y) => { let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0; n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0; return ((n ^ (n >>> 16)) >>> 0) * 2.3283064e-10; };

/* ---------- shaders ---------- */
const VS = `#version 300 es
precision highp float;precision highp int;
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec3 aC;layout(location=3) in float aW;
layout(location=4) in vec4 i0;layout(location=5) in vec4 i1;layout(location=6) in vec4 i2;layout(location=7) in vec4 i3;
uniform vec3 uf,ur,uu,uF,uS;uniform float uHalf,uK,uG,uL,uAsp,uTime,uSpan,uSway;
uniform int uBall,uKind,uPass;uniform vec2 uPosW;
out vec3 vC,vN;out float vT,vH,vS,vA,vR;out vec2 vQ;
${common}
vec4 proj(vec3 P){
  vS=uS.y;vH=P.y;
  if(uBall==1){float r=length(P.xz);if(r>1.){float a=r/R,s=sin(.5*a),y=P.y;P.xz*=(R+y)*sin(a)/r;P.y=y*cos(a)-2.*R*s*s;}}
  if(uL>0.&&uG==0.){float h=uS.y,r=length(P.xz);vT=vR=r;P.y=h+(r*r/uL+P.y*(2.+P.y/uL)-h*(2.+h/uL))/(2.*(1.+h/uL));} // where straight light would put it
  else if(uL>0.&&length(uf.xz)>1e-4){
    vec3 q=P-uS;float L=uL,m0=length(uf.xz);vec2 w=uf.xz/m0;
    float Pr=dot(q.xz,ur.xz),Pw=dot(q.xz,w),uw=dot(uu.xz,w),e=uS.y/L,Y=P.y/L*(P.y/L+2.),qx=Pr,qy;
    if(uK==0.){float a0=1.+e,T=uf.y/m0,x=Pw/L,c=e*(e+2.)+2.*T*a0*x-x*x-Y,B=a0/m0,s=B*B-c;if(s<0.||a0<=0.)return vec4(9,9,0,1);
      qy=-c/(B+sqrt(s))*L;vT=Pw-qy*uw;}
    else{float den=uG*m0+uK*Pw,lo=-1.7*uHalf,hi=1.7*uHalf,X=0.;if(den<=0.)return vec4(9,9,0,1);
      for(int i=0;i<22;i++){qy=.5*(lo+hi);float mw=max(m0+uK*qy*uw,1e-5);qx=Pr*mw/den;float dr=uK*qx,m=length(vec2(mw,dr)),b=(uS.y+uG*qy*uu.y)/L,T=(uf.y+uK*qy*uu.y)/m;
        X=((Pw-uG*qy*uw)*mw+(Pr-uG*qx)*dr)/m/L;if(b*(b+2.)+2.*(1.+b)*T*X-X*X-Y>0.)hi=qy;else lo=qy;}
      vT=X*L;}
    vR=abs(vT);vS=uS.y+uG*qy*uu.y;return vec4(qx/uHalf/uAsp,qy/uHalf,0,1);}
  else{vT=dot(P-uS,uf);vR=length(P-uS);}
  vec3 q=P-uF;float w=1.+uK*dot(q,uf);
  return vec4(dot(q,ur)/(uHalf*uAsp),dot(q,uu)/uHalf,uK>0.?w-.24*uK:0.,w);
}
void turn(inout vec3 p,float yaw,float pitch,float roll){
  float a=sin(yaw),b=cos(yaw),c=sin(pitch),d=cos(pitch),e=sin(roll),f=cos(roll);
  vec3 Fw=vec3(d*a,c,d*b),Rt=vec3(b,0,-a),Up=vec3(-c*a,d,-c*b),R2=Rt*f-Up*e;Up=Up*f+Rt*e;p=p.x*R2+p.y*Up+p.z*Fw;}
void main(){
  vec3 p=aP,n=aN,c=aC,O;vA=1.;vQ=vec2(0);
  if(uKind==3){ // plants: i0 = world x, z, size, heading; i1.x = a random number for the colour
    vec2 w=i0.xy;float s=i0.z,y=i0.w;vec4 h=vec4(fract(y*7.31),0,i1.x,0);
    p=vec3(p.x*cos(y)+p.z*sin(y),p.y,p.z*cos(y)-p.x*sin(y));n=vec3(n.x*cos(y)+n.z*sin(y),n.y,n.z*cos(y)-n.x*sin(y));
    float gust=sin(uTime*1.7+w.x*.11+w.y*.07)+.5*sin(uTime*3.9+w.x*.9+h.x*6.);
    p*=s;p.xz+=aW*uSway*s*gust*vec2(.8,.45);
    if(c.r>1.5)c=h.z<.14?vec3(.98,.80,.36):h.z<.28?vec3(.98,.96,.94):h.z<.42?vec3(.72,.44,.86):vec3(.96,.40,.52);
    else c*=vec3(.84,.88,.80)+vec3(.30,.22,.20)*h.z;
    O=vec3(w.x-uPosW.x,0,w.y-uPosW.y);
  }else{
    float s=i0.w;O=i0.xyz;vA=i3.w;
    if(uKind==1){ // birds: inner and outer wing beat with a lag; fold tucks the wings back for a dive
      if(aW!=0.){float q=abs(aW),g=sign(aW),h=.44*uSpan,a1=i3.x*sin(i1.w)+.10,a2=i3.x*1.15*sin(i1.w-.95)-.13,i=min(q,h),o=max(q-h,0.),x=i*cos(a1)+o*cos(a1+a2),y=i*sin(a1)+o*sin(a1+a2);
        p.x=g*x*mix(1.,.20,i3.y);p.y+=y*(1.-.8*i3.y);p.z-=q*.72*i3.y;float a=q<h?a1:a1+a2;n=vec3(-g*sin(a),cos(a),0);}
    }else if(uKind==2){ // swimmers: the back arches, the tail beats up and down
      float z=p.z,k=i3.x,tail=pow(clamp((uSpan-z)/(2.*uSpan),0.,1.),2.);p.y+=i3.y*tail*sin(i1.w+z*.8);
      if(abs(k)>1e-4){float a=k*z,y=p.y;p.y=(cos(a)-1.)/k+y*cos(a);p.z=sin(a)/k+y*sin(a);n=vec3(n.x,n.y*cos(a)-n.z*sin(a),n.z*cos(a)+n.y*sin(a));}
    }else{p*=i3.xyz;c=mix(c,i2.rgb,aW*i2.a);if(uPass==2)vA*=aW;}
    p*=s;turn(p,i1.x,i1.y,i1.z);turn(n,i1.x,i1.y,i1.z);
  }
  p+=O;
  if(uPass==1){p.xz-=SUN.xz/SUN.y*max(p.y,0.);p.y=0.;}
  vC=c;vN=n;gl_Position=proj(p);
}`;
const FS = `#version 300 es
precision highp float;precision highp int;
in vec3 vC,vN;in float vT,vH,vS,vA,vR;in vec2 vQ;out vec4 o;
uniform vec3 uf,uS;uniform float uL,uAir,uShift,uK,uFlat;uniform int uPass,uThin;
${common}
void main(){
  gl_FragDepth=zm(vT-abs(vT)*uFlat);
  float q=max(uS.y,0.)/HA,av=q<1e-3?1.:(1.-exp(-q))/q,T=uK==0.&&uL==0.?HA/max(abs(uf.y),1e-3):vR*av,fog=uAir>0.?exp(-uAir*T):1.;
  if(uPass==1){float a=.36*fog;o=vec4(vec3(.14,.07,.22)*a,a);return;}
  vec3 n=normalize(vN),c=vC;
  if(uPass==3){float r=length(vQ);if(r>1.)discard;float a=vA*(1.-r*r)*fog;o=vec4(c*a,a);return;}
  float l=uThin==1?.30+.55*abs(dot(n,SUN)):max(dot(n,SUN),0.);
  c*=.58+.62*l+.10*max(n.y,0.);
  if(uShift>0.&&uL>0.)c=shifted(c,(1.+vH/uL)/(1.+vS/uL));
  if(uPass==2){float a=vA*fog;o=vec4(c*a,a);return;}
  o=vec4(mix(airc(0.),c,fog),1.);
}`;
const PV = VS.replace('void main(){', 'void main0(){').replace(/\}$/, `}
void main(){ // droplets, spray and mist: a round dot that always faces the camera
  vQ=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vC=i1.rgb;vA=i1.a;vN=vec3(0,1,0);gl_Position=proj(i0.xyz);gl_Position.xy+=vQ*i0.w/uHalf*vec2(1./uAsp,1.);}`);
const compile = (v, f) => {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error('life.js shader', gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('life.js link', gl.getProgramInfoLog(p)); return null; }
  const u = {}; return { p, u: new Proxy(u, { get: (o, k) => k in o ? o[k] : o[k] = gl.getUniformLocation(p, k) }) };
};
const P0 = compile(VS, FS), P1 = compile(PV, FS);
if (!P0 || !P1) return null;

/* ---------- mesh building ---------- */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = hypot(...a) || 1; return a.map(x => x / l); };
const C = { white: [.98, .96, .94], cream: [1, .92, .80], dark: [.22, .15, .36], ink: [.17, .13, .24], red: [.86, .22, .20], coral: [.98, .55, .42], gold: [.98, .80, .36], navy: [.17, .20, .42], teal: [.10, .46, .52], grey: [.62, .60, .66], steel: [.45, .44, .52], glass: [.20, .28, .42], wood: [.50, .34, .30], leaf: [.27, .50, .28], leaf2: [.36, .60, .30], silver: [.80, .86, .90] };
class Mesh {
  constructor() { this.d = []; }
  v(p, n, c, w) { this.d.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], w); }
  tri(a, b, c, col, o, w = 0) { // o: a point inside, so that the normal faces away from it
    const m = [0, 1, 2].map(i => (a[i] + b[i] + c[i]) / 3); let n = unit(cross(sub(b, a), sub(c, a))); if (o && dot(n, sub(m, o)) < 0) n = n.map(x => -x);
    const k = typeof col === 'function' ? col(m, n) : col; for (const p of [a, b, c]) this.v(p, n, k, typeof w === 'function' ? w(p) : w); return this;
  }
  quad(a, b, c, d, col, o, w) { // one colour per quad
    if (typeof col === 'function') { const m = [0, 1, 2].map(i => (a[i] + b[i] + c[i] + d[i]) / 4); let n = unit(cross(sub(c, a), sub(d, b))); if (o && dot(n, sub(m, o)) < 0) n = n.map(x => -x); col = col(m, n); }
    return this.tri(a, b, c, col, o, w).tri(a, c, d, col, o, w);
  }
  box(c, h, col, w) {
    const p = (x, y, z) => [c[0] + x * h[0], c[1] + y * h[1], c[2] + z * h[2]];
    for (const s of [-1, 1]) this.quad(p(s, -1, -1), p(s, 1, -1), p(s, 1, 1), p(s, -1, 1), col, c, w).quad(p(-1, s, -1), p(1, s, -1), p(1, s, 1), p(-1, s, 1), col, c, w).quad(p(-1, -1, s), p(1, -1, s), p(1, 1, s), p(-1, 1, s), col, c, w);
    return this;
  }
  loft(rings, col, { w, ends = true, smooth = false } = {}) { // skin over a row of rings
    const mid = r => [0, 1, 2].map(i => r.reduce((s, p) => s + p[i], 0) / r.length), cs = rings.map(mid);
    for (let i = 0; i + 1 < rings.length; i++) { const A = rings[i], B = rings[i + 1], n = A.length, o = [0, 1, 2].map(k => (cs[i][k] + cs[i + 1][k]) / 2);
      for (let j = 0; j < n; j++) { const k = (j + 1) % n, q = [[A[j], cs[i]], [A[k], cs[i]], [B[k], cs[i + 1]], [B[j], cs[i + 1]]];
        if (smooth) for (const t of [0, 1, 2, 0, 2, 3]) { const [p, c] = q[t], N = unit(sub(p, c)); this.v(p, N, typeof col === 'function' ? col(p, N) : col, typeof w === 'function' ? w(p) : w || 0); }
        else this.quad(A[j], A[k], B[k], B[j], col, o, w); } }
    if (ends) for (const [r, c, o] of [[rings[0], cs[0], cs[1]], [rings.at(-1), cs.at(-1), cs.at(-2)]]) for (let j = 0; j < r.length; j++) this.tri(c, r[j], r[(j + 1) % r.length], col, o, w);
    return this;
  }
  tube(a, b, ra, rb, n, col, w) {
    const f = unit(sub(b, a)), s = unit(cross(f, abs(f[1]) > .9 ? R3 : [0, 1, 0])), t = cross(f, s), ring = (c, r) => [...Array(n)].map((_, i) => { const q = i / n * 2 * PI; return [0, 1, 2].map(k => c[k] + r * (cos(q) * s[k] + sin(q) * t[k])); });
    return this.loft([ring(a, ra), ring(b, rb)], col, { w });
  }
  blob(c, r, col, seed = 1, more = 0, w = 0, rough = .16) { // a lumpy ball, for leaves
    const g = (1 + sqrt(5)) / 2, vs = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(unit);
    let fs = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map(f => f.map(i => vs[i]));
    if (more) fs = fs.flatMap(([a, b, c]) => { const m = (p, q) => unit(p.map((x, i) => x + q[i])), x = m(a, b), y = m(b, c), z = m(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; });
    const R = Array.isArray(r) ? r : [r, r, r], at = p => { const k = 1 - rough + 2 * rough * h21(round(p[0] * 50) + seed * 7, round(p[1] * 50) * 31 + round(p[2] * 50)); return p.map((x, i) => c[i] + x * R[i] * k); };
    for (const f of fs) this.tri(...f.map(at), col, c, w); return this;
  }
  oval(c, r, col, n = 8, m = 5, w) { const rs = []; for (let i = 0; i <= m; i++) { const a = -PI / 2 + PI * i / m, k = max(.02, cos(a)); rs.push([...Array(n)].map((_, j) => { const q = j / n * 2 * PI; return [c[0] + r[0] * k * cos(q), c[1] + r[1] * k * sin(q), c[2] + r[2] * sin(a)]; })); } return this.loft(rs, col, { smooth: true, w }); }
  split(len) { // Only corners are bent along the light, and edges between them are drawn straight. So no edge may be long.
    // Every long edge is halved until it is short, which gives neighbouring triangles the same new corners and leaves no gaps.
    const d = this.d, out = [], todo = []; for (let i = 0; i < d.length; i += 30) todo.push([d.slice(i, i + 10), d.slice(i + 10, i + 20), d.slice(i + 20, i + 30)]);
    while (todo.length) { const t = todo.pop(), e = [0, 1, 2].map(i => { const a = t[i], b = t[(i + 1) % 3]; return hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }), l = max(...e); if (l <= len) { for (const v of t) for (const x of v) out.push(x); continue; }
      const i = e.indexOf(l), a = t[i], b = t[(i + 1) % 3], c = t[(i + 2) % 3], m = a.map((x, k) => (x + b[k]) / 2); todo.push([a, m, c], [m, b, c]); }
    this.d = out; return this;
  }
  add(m, dx = 0, dy = 0, dz = 0, yaw = 0, s = 1) { const a = sin(yaw), b = cos(yaw), d = m.d; for (let i = 0; i < d.length; i += 10) this.d.push((d[i] * b + d[i + 2] * a) * s + dx, d[i + 1] * s + dy, (d[i + 2] * b - d[i] * a) * s + dz, d[i + 3] * b + d[i + 5] * a, d[i + 4], d[i + 5] * b - d[i + 3] * a, d[i + 6], d[i + 7], d[i + 8], d[i + 9]); return this; }
}
const M = () => new Mesh, meshes = {}, def = (k, m, o = {}) => { m.split(o.max || 13); meshes[k] = { ...o, m, n: m.d.length / 10 }; };
const lerp3 = (a, b, t) => a.map((x, i) => mix(x, b[i], t));

/* ---------- the scene's first inhabitants ---------- */
def('person', M().box([0, .4, 0], [.25, .4, .15], C.dark).box([0, 1.08, 0], [.25, .28, .15], C.gold).box([0, 1.53, 0], [.15, .17, .15], [.55, .30, .24]), { shadow: 1 });
def('pole', M().box([0, 4, 0], [.12, 4, .12], [.36, .22, .33]).box([0, 7.3, 0], [1.1, .09, .09], [.36, .22, .33]), { shadow: 1 });
{ const t = M(); for (let i = 0; i < 6; i++) t.box([0, 5 + 10 * i, 0], [3, 5, 3], i % 2 ? [.80, .20, .24] : C.white); def('tower', t.box([0, 63, 0], [4, 3, 4], C.dark), { shadow: 1 }); }

/* ---------- ships ---------- */
const hull = (m, L, B, H, o = {}) => { // o: col, boot, deck, bow (rise), stern (width)
  const { col = C.navy, boot = C.red, deck = C.wood, bow = 1.3, stern = .82, draft = 1.2 } = o, lv = [-draft, H * .30, H * .37, H], N = 11, rings = [];
  for (let i = 0; i <= N; i++) { const u = i / N, w = B / 2 * (u < .12 ? mix(stern, 1, u / .12) : u < .66 ? 1 : max(.015, sqrt(max(0, 1 - ((u - .66) / .34) ** 2)))), rise = 1 + (bow - 1) * max(0, (u - .55) / .45) ** 2, z = -L / 2 + L * u;
    const pt = (s, y, k) => [s * w * (.80 + .20 * k / 3), k === 3 ? y * rise : y, z + (u > .8 ? (u - .8) * L * .16 * (k / 3 - .5) : 0)];
    rings.push([...lv.map((y, k) => pt(-1, y, k)).reverse(), ...lv.map((y, k) => pt(1, y, k))]); }
  return m.loft(rings, (p, n) => n[1] > .75 ? deck : p[1] < H * .30 ? boot : p[1] < H * .37 ? C.white : col);
};
const boxes = (m, z0, z1, hw, y, rows, seed) => { // stacked containers
  const cs = [C.gold, [.93, .44, .38], C.teal, C.white, C.navy, [.80, .30, .40], [.45, .60, .66]], nx = max(1, floor(hw * 2 / 2.6)); let k = seed;
  for (let z = z0; z + 12.2 <= z1; z += 12.9) for (let i = 0; i < nx; i++) { const hgt = 1 + floor(h21(k++, seed) * rows), x = (i - (nx - 1) / 2) * 2.55; for (let j = 0; j < hgt; j++) m.box([x, y + 1.3 + j * 2.6, z + 6.1], [1.2, 1.28, 6.05], cs[floor(h21(k++, 9) * cs.length)]); }
  return m;
};
const house = (m, z, w, d, y, floors, fh = 2.9) => { for (let i = 0; i < floors; i++) { const k = 1 - i * .06; m.box([0, y + fh * (i + .5), z], [w * k, fh * .47, d * k], C.white).box([0, y + fh * (i + .58), z], [w * k + .06, fh * .13, d * k + .06], C.glass); } return m; };
{ // 120 m feeder container ship (also the ships that stand at fixed distances)
  const m = hull(M(), 120, 18, 10, { bow: 1.35 }); boxes(m, -20, 44, 8, 10, 3, 5); house(m, -36, 8, 8, 10, 5).box([0, 25.7, -35], [9.3, 1.1, 4], C.white).box([0, 25.9, -35], [9.4, .5, 4.1], C.glass)
    .box([0, 21, -49], [2.6, 8, 3], C.coral).box([0, 28.2, -49], [2.7, 1, 3.1], C.navy).box([0, 29, -35], [.25, 3, .25], C.white).box([0, 19, 53], [.3, 7, .3], C.white); def('ship', m, { shadow: 1 });
}
{ const m = hull(M(), 300, 42, 20, { col: [.12, .36, .40], bow: 1.25, draft: 2 }); boxes(m, -90, 118, 20, 20, 6, 21); boxes(m, -140, -112, 20, 20, 4, 77); house(m, -101, 18, 7, 20, 11).box([0, 53, -101], [21, 1.4, 5], C.white).box([0, 53.2, -101], [21.1, .7, 5.1], C.glass).box([0, 34, -114], [4, 13, 4], C.coral); def('boxship', m); }
{ const m = hull(M(), 240, 40, 13, { col: [.46, .16, .20], deck: [.52, .30, .30], bow: 1.3, draft: 2 }).box([0, 14, 20], [1.2, 1, 85], C.grey); for (let z = -50; z < 100; z += 25) m.box([0, 13.8, z], [15, .3, .5], C.grey); m.box([-6, 19, 25], [.5, 6, .5], C.gold).box([6, 19, 25], [.5, 6, .5], C.gold); house(m, -96, 16, 9, 13, 7).box([0, 27, -110], [3, 9, 3], C.coral); def('tanker', m); }
{ const m = hull(M(), 72, 15, 6, { col: C.white, boot: C.navy, bow: 1.2, draft: 1 }); for (let i = 0; i < 3; i++) { const l = 28 - i * 4; m.box([0, 7.3 + i * 2.7, -3 - i], [7 - i * .4, 1.3, l], C.white).box([0, 7.6 + i * 2.7, -3 - i], [7.05 - i * .4, .55, l - 1], C.glass); } m.box([0, 15.2, 14], [6.4, 1.2, 4], C.white).box([0, 15.4, 14], [6.5, .6, 4.1], C.glass).box([0, 17, -14], [2, 2.6, 2.6], C.coral); def('ferry', m, { max: 9 }); }
{ const m = hull(M(), 14, 4.4, 1.7, { col: [.16, .48, .62], boot: [.80, .24, .22], bow: 1.75, draft: .5 }).box([0, 2.9, -2.6], [1.3, 1.25, 1.7], C.white).box([0, 3.35, -2.6], [1.33, .4, 1.73], C.glass).box([0, 4.25, -2.6], [1.5, .1, 1.95], C.coral).tube([0, 1.6, 1], [0, 7.6, .6], .09, .05, 4, C.wood).tube([0, 2.4, 1], [0, 6.2, -5.8], .06, .04, 4, C.wood).tube([-.1, 2.2, 1.2], [3.6, 6.4, 1.6], .05, .03, 4, C.wood).tube([.1, 2.2, 1.2], [-3.6, 6.4, 1.6], .05, .03, 4, C.wood).box([.5, 1.95, 2.8], [.7, .3, .6], C.gold); def('fisher', m, { shadow: 1 }); }
{ const m = hull(M(), 11, 3.4, 1.1, { col: C.white, boot: C.navy, deck: C.cream, bow: 1.25, stern: .7, draft: .4 }).box([0, 1.45, -.6], [.9, .35, 1.8], C.white).tube([0, 1, .8], [0, 14, .5], .09, .05, 4, C.grey).tube([0, 2.1, .7], [0, 2, -4.2], .06, .05, 4, C.grey), s = (a, b, c, k) => m.tri(a, b, c, k); s([0.02, 13.6, .45], [.02, 2.3, .6], [.55, 2.2, -4.1], C.white); s([-.02, 12.4, .75], [-.02, 1.5, 5.6], [-.5, 1.9, 1.2], C.coral); def('sail', m, { thin: 1 }); }

/* ---------- railway ---------- */
{ const sec = (z, k = 1, top = 1) => [[-1.42, 1.0], [-1.45, 2.4], [-1.40, 3.2], [-.95, 3.85], [0, 4.02], [.95, 3.85], [1.40, 3.2], [1.45, 2.4], [1.42, 1.0]].map(([x, y]) => [x * k, 1 + (y - 1) * top, z]), livery = (p, n) => n[1] > .55 ? [.74, .74, .80] : p[1] < 1.5 ? C.dark : p[1] < 2.2 ? [.88, .27, .25] : C.cream;
  const bogie = (m, z) => { m.box([0, .72, z], [1.1, .22, 1.5], C.ink); for (const s of [-1, 1]) for (const d of [-1.1, 1.1]) m.tube([s * .72, .46, z + d], [s * .84, .46, z + d], .46, .46, 10, C.steel); return m; };
  const c = M(); c.loft([sec(-10.9), sec(-3.6), sec(3.6), sec(10.9)], livery); for (const s of [-1, 1]) { for (let i = 0; i < 8; i++) c.box([s * 1.43, 2.72, -7.6 + i * 2.17], [.035, .42, .78], C.glass); for (const z of [-9.7, 9.7]) c.box([s * 1.43, 2.25, z], [.04, 1.0, .5], [.70, .20, .22]); } bogie(c, -7.6); bogie(c, 7.6).box([0, .85, 0], [1.1, .28, 3.6], C.ink).box([0, 2.1, 11.15], [.55, 1, .28], C.ink); def('car', c, { shadow: 1 });
  const l = M(); l.loft([sec(-10.8), sec(-3), sec(5.5), sec(8.4, .98, .97), sec(10, .86, .74), sec(10.9, .66, .42)], livery); for (const s of [-1, 1]) { l.box([s * 1.44, 2.75, 6.2], [.035, .40, .9], C.glass).box([s * .62, 1.55, 10.75], [.17, .13, .14], [1, 1, .85]); for (let i = 0; i < 5; i++) l.box([s * 1.43, 2.6, -8 + i * 2.3], [.035, .5, .8], C.steel); } l.quad([-.9, 3.62, 9.15], [.9, 3.62, 9.15], [.82, 2.95, 10.08], [-.82, 2.95, 10.08], C.glass, [0, 2, 5]).box([0, 4.05, -3], [.7, .16, 3], C.steel); bogie(l, -7.2); bogie(l, 6.6); def('loco', l, { shadow: 1 }); }

/* ---------- road ---------- */
{ const wheels = (m, x, zs, r) => { for (const s of [-1, 1]) for (const z of zs) m.tube([s * (x - .2), r, z], [s * x, r, z], r, r, 9, C.ink); return m; }, T1 = [1, 1, 1];
  const body = (len, w, h0, h1, h2, cab) => { const m = M(), r = (z, k, a, b) => [[-w * k, a, z], [-w * k, b, z], [w * k, b, z], [w * k, a, z]]; m.loft([r(-len / 2, .90, .42, h1 * .92), r(-len / 2 + .35, 1, h0, h1), r(len / 2 - .7, 1, h0, h1 * .96), r(len / 2, .86, .40, h1 * .74)], T1, { w: 1 }); const [a, b, c, d] = cab, k = .86, u = (z, y, q) => [[-w * q, h1 * .95, z], [-w * q * k, y, z], [w * q * k, y, z], [w * q, h1 * .95, z]];
    m.quad([-w * .96, h1 * .95, a], [w * .96, h1 * .95, a], [w * .80, h2, b], [-w * .80, h2, b], C.glass, [0, 0, 0]).quad([-w * .96, h1 * .93, d], [w * .96, h1 * .93, d], [w * .80, h2, c], [-w * .80, h2, c], C.glass, [0, 0, 0]).quad([-w * .80, h2, b], [w * .80, h2, b], [w * .80, h2, c], [-w * .80, h2, c], T1, [0, 0, 0], 1);
    for (const s of [-1, 1]) m.quad([s * w * .96, h1 * .95, a], [s * w * .80, h2, b], [s * w * .80, h2, c], [s * w * .96, h1 * .93, d], C.glass, [0, h1, 0]).box([s * w * .62, h1 * .70, len / 2 - .06], [.18, .09, .07], [1, 1, .85]).box([s * w * .68, h1 * .78, -len / 2 + .02], [.17, .09, .06], C.red); return m; };
  def('auto0', wheels(body(4.4, .90, .30, .92, 1.44, [-1.75, -.95, .45, 1.15]), .91, [-1.35, 1.35], .33), { shadow: 1 });
  def('auto1', wheels(body(4.5, .94, .36, 1.06, 1.72, [-2.1, -1.75, .30, 1.05]), .95, [-1.38, 1.38], .37), { shadow: 1 });
  def('auto2', wheels(M().box([0, 1.95, -.9], [1.12, 1.25, 2.35], C.white).box([0, 1.45, 2.3], [1.05, .85, .75], T1, 1).box([0, 1.75, 2.42], [1.0, .36, .70], C.glass).box([0, .62, 0], [.95, .14, 3.0], C.ink), 1.08, [-1.9, 2.1], .44), { shadow: 1 });
  const bus = M().box([0, 1.75, 0], [1.25, 1.3, 5.6], T1, 1).box([0, 2.15, 0], [1.27, .48, 5.35], C.glass).box([0, 2.05, 5.58], [1.1, .75, .06], C.glass).box([0, 3.1, 0], [1.15, .08, 5.4], C.white); def('auto3', wheels(bus, 1.27, [-3.4, 3.6], .5), { shadow: 1 }); }

/* ---------- aircraft ---------- */
const panel = (m, a, b, ca, cb, t, col) => { const s = (p, c, k) => [[p[0], p[1], p[2] + c * .5], [p[0], p[1] + k, p[2] + c * .12], [p[0], p[1], p[2] - c * .5], [p[0], p[1] - k * .4, p[2] + c * .12]]; return m.loft([s(a, ca, t), s(b, cb, t * .4)], col); };
{ const m = M(), rs = [[-18.8, .15, 2.0], [-15, .85, 1.3], [-10, 1.65, .4], [-6, 1.97, 0], [10, 1.97, 0], [14, 1.85, -.05], [16.6, 1.35, -.25], [18.2, .65, -.45], [18.8, .1, -.55]].map(([z, r, y]) => [...Array(12)].map((_, i) => { const a = i / 12 * 2 * PI; return [r * cos(a), y + r * sin(a), z]; })); m.loft(rs, (p, n) => abs(p[1] - .45) < .32 && abs(n[0]) > .6 && p[2] > -11 && p[2] < 14.5 ? C.glass : C.white, { smooth: false });
  for (const s of [-1, 1]) { panel(m, [s * 1.6, -1, .8], [s * 17.9, .9, -5.6], 6.6, 1.6, .5, C.silver); panel(m, [s * .6, 1.2, -15.6], [s * 6.2, 1.6, -18], 3.4, 1.3, .2, C.silver); m.tube([s * 5.75, -2.1, .3], [s * 5.75, -2.1, 4.4], .8, 1.08, 10, C.coral); } const fin = (a, b) => [[-.18, a, b + 2.4], [.18, a, b + 2.4], [.18, a, b - 2.4], [-.18, a, b - 2.4]]; m.loft([fin(1.6, -14.6), [[-.08, 7.6, -16.9], [.08, 7.6, -16.9], [.08, 7.6, -19], [-.08, 7.6, -19]]], C.coral); def('jet', m); }
{ const m = M(), r = (z, w, a, b) => [[-w, a, z], [-w, b, z], [w, b, z], [w, a, z]]; m.loft([r(-4.6, .08, .75, 1.05), r(-1.4, .52, .30, 1.25), r(-.6, .56, .20, 1.72), r(.9, .56, .20, 1.72), r(1.5, .50, .25, 1.15), r(3.2, .40, .35, 1.0)], (p, n) => p[1] > 1.2 && n[1] < .6 ? C.glass : C.white); for (const s of [-1, 1]) { panel(m, [s * .1, 1.80, .4], [s * 5.5, 1.95, .35], 1.6, 1.15, .16, C.white); m.tube([s * .52, .35, .4], [s * 2.6, 1.8, .4], .04, .04, 4, C.grey); panel(m, [s * .05, .9, -4.1], [s * 1.7, .9, -4.2], 1.1, .75, .06, C.white); m.tube([s * .3, .3, 0], [s * 1.15, -.55, 0], .05, .04, 4, C.grey).tube([s * 1.08, -.6, 0], [s * 1.22, -.6, 0], .2, .2, 8, C.ink); } m.loft([[[-.05, 1, -3.4], [.05, 1, -3.4], [.05, 1, -4.6], [-.05, 1, -4.6]], [[-.03, 2.3, -4.1], [.03, 2.3, -4.1], [.03, 2.3, -4.9], [-.03, 2.3, -4.9]]], C.coral).box([0, .68, 3.28], [1.0, .06, .02], C.ink).tube([0, .68, 3.2], [0, .68, 3.5], .14, .02, 6, C.coral); def('cessna', m); }
{ const m = M(), N = 60, L = 14000; for (const x0 of [-5.75, 5.75]) for (let i = 0; i < N; i++) { const st = u => { const z = -45 - L * u * u, w = 1.2 + 44 * u ** 1.1, a = .85 * (1 - u) ** 1.4 * min(1, u * N * .9); return [z, w, a]; }, [z0, w0, a0] = st(i / N), [z1, w1, a1] = st((i + 1) / N), W = [1, .98, .97]; for (const [ux, uy] of [[1, 0], [0, 1]]) { const p = (z, w, s) => [x0 + s * w * ux, -2 + s * w * uy, z], q = [[p(z0, w0, -1), 0], [p(z0, w0, 0), a0], [p(z1, w1, 0), a1], [p(z1, w1, -1), 0], [p(z0, w0, 1), 0], [p(z1, w1, 1), 0]]; for (const t of [0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2]) m.v(q[t][0], [0, 1, 0], W, q[t][1]); } } def('trail', m, { thin: 1, max: 1e9 }); }

/* ---------- birds ---------- */
const bird = o => { // sizes in metres; wings carry their distance from the body as the weight that the shader beats
  const m = M(), { span, chord, len, rad, c, neck = 0, legs = 0, point = .8, sweep = .3, tail = .28, beak = .10, hook } = o, h = span / 2, b = (p, n) => n[1] < -.15 ? c.belly : c.back;
  const st = [[-.5, .12, .02], [-.34, .55, .01], [-.08, 1, 0], [.16, .95, 0], [.34, .55, .04], [.42, .42, .07]].map(([z, r, y]) => [...Array(7)].map((_, i) => { const a = i / 7 * 2 * PI; return [rad * r * cos(a), y * len + rad * r * sin(a), z * len]; })); m.loft(st, b, { smooth: true });
  const hz = len * .46 + neck, hy = len * .08 + neck * .12, hr = rad * (o.head || .62); if (neck) m.tube([0, len * .06, len * .38], [0, hy, hz], rad * .42, rad * .34, 6, c.head || c.back);
  m.oval([0, hy, hz], [hr, hr, hr * 1.25], c.head || c.back, 7, 4).tube([0, hy - hr * .1, hz + hr * .9], [0, hy - hr * (hook ? .7 : .3), hz + hr * .9 + beak], hr * .42, hr * .06, 5, c.beak);
  m.tri([0, .01, -len * .36], [-len * tail * .62, .01, -len * (.5 + tail)], [len * tail * .62, .01, -len * (.5 + tail)], c.tail || c.back); if (legs) m.box([0, -rad * .5, -len * .5 - legs * .5], [rad * .16, rad * .08, legs * .5], c.legs || C.ink);
  const S = [.02, .26, .50, .74, .90, 1], ch = s => chord * (s < .3 ? 1 : 1 - point * ((s - .3) / .7) ** 1.5), le = s => chord * .55 + chord * .35 * sin(PI * min(1, s * 1.15)) - sweep * chord * 3 * s * s;
  for (const g of [-1, 1]) for (let i = 0; i < 5; i++) { const [s, t] = [S[i], S[i + 1]], p = (s, k) => [g * s * h, rad * .35, le(s) - k * ch(s)], w = q => q[0] || g * 1e-3, k = i > 3 && c.tip ? c.tip : c.wing, e = c.edge || k; m.quad(p(s, 0), p(t, 0), p(t, .55), p(s, .55), k, null, w).quad(p(s, .55), p(t, .55), p(t, 1), p(s, 1), e, null, w); if (o.fingers && i === 4) for (let j = 0; j < 4; j++) { const a = p(1, j * .28), z = le(1) - j * .28 * ch(1); m.tri(a, [g * h * 1.16, rad * .35, z - .06 - j * .07], p(1, j * .28 + .2), k, null, w); } }
  return m;
};
const W = C.white, sp = {
  gull: { span: 1.35, chord: .21, len: .58, rad: .085, sweep: .35, c: { back: W, belly: W, wing: [.66, .69, .76], tip: C.ink, beak: C.gold, tail: W } },
  booby: { span: 1.5, chord: .18, len: .74, rad: .085, sweep: .42, point: .86, beak: .12, tail: .30, c: { back: [.36, .25, .24], belly: W, wing: [.36, .25, .24], head: [.32, .22, .22], beak: [.90, .84, .62], edge: [.42, .30, .28] } },
  goose: { span: 1.6, chord: .27, len: .80, rad: .13, neck: .30, sweep: .16, point: .62, head: .42, c: { back: [.52, .45, .46], belly: [.82, .78, .76], wing: [.50, .44, .46], tip: C.ink, head: C.ink, beak: C.ink, tail: W } },
  egret: { span: 1.45, chord: .30, len: .56, rad: .08, neck: .10, legs: .28, sweep: .04, point: .45, beak: .14, c: { back: W, belly: W, wing: W, beak: C.gold, legs: C.ink } },
  starling: { span: .38, chord: .085, len: .21, rad: .034, sweep: .22, point: .85, beak: .03, c: { back: [.20, .17, .30], belly: [.24, .20, .34], wing: [.22, .18, .32], beak: C.gold } },
  sparrow: { span: .24, chord: .07, len: .15, rad: .028, sweep: .1, point: .6, beak: .015, c: { back: [.62, .44, .34], belly: [.92, .84, .76], wing: [.55, .38, .30], beak: C.ink } },
  eagle: { span: 2.0, chord: .46, len: .82, rad: .12, sweep: .03, point: .30, tail: .34, fingers: 1, hook: 1, c: { back: [.40, .27, .24], belly: [.46, .32, .28], wing: [.38, .25, .23], head: [.96, .93, .90], beak: C.gold, tail: [.80, .74, .70] } }
};
for (const k in sp) def(k, bird(sp[k]), { kind: 1, thin: 1, span: sp[k].span / 2, shadow: 1 });

/* ---------- sea animals ---------- */
const beast = (st, n, top, low, side = -.1) => M().loft(st.map(([z, w, h, y = 0]) => [...Array(n)].map((_, i) => { const a = i / n * 2 * PI + PI / n; return [w * cos(a), y + h * sin(a), z]; })), (p, N) => N[1] < side ? low : top, { smooth: true });
const fin = (m, a, b, c, d, col, t = .02) => m.quad(a, b, c, d, col).quad(a.map((x, i) => x + (i ? 0 : t)), b, c, d.map((x, i) => x + (i ? 0 : t)), col);
{ const s = [.34, .39, .47], m = beast([[-1.28, .03, .05], [-1.0, .07, .10], [-.6, .17, .20], [-.1, .25, .27], [.35, .25, .26], [.72, .19, .20], [.92, .14, .15], [1.02, .06, .06, -.03], [1.28, .025, .025, -.04]], 10, s, [.80, .82, .86]); fin(m, [0, .24, .15], [0, .52, -.18], [0, .50, -.24], [0, .22, -.22], s); for (const g of [-1, 1]) { fin(m, [g * .2, -.1, .5], [g * .56, -.24, .22], [g * .54, -.24, .16], [g * .2, -.1, .26], s); fin(m, [0, 0, -1.12], [g * .33, 0, -1.40], [g * .30, 0, -1.46], [0, 0, -1.30], s); } def('dolphin', m, { kind: 2, thin: 1, span: 1.3 }); }
{ const s = [.20, .22, .30], b = [.74, .74, .78], m = beast([[-6.9, .12, .2], [-5.6, .35, .5], [-3.6, .9, 1.0], [-1, 1.5, 1.45], [1.6, 1.75, 1.55], [3.8, 1.6, 1.35], [5.6, 1.1, .95], [6.6, .55, .5, -.05], [7.0, .15, .15, -.1]], 12, s, b, -.35); fin(m, [0, 1.35, -1.2], [0, 1.85, -2.0], [0, 1.75, -2.2], [0, 1.1, -2.7], s); for (const g of [-1, 1]) { fin(m, [g * 1.5, -.5, 3.2], [g * 4.4, -1.3, .9], [g * 4.2, -1.35, .4], [g * 1.5, -.5, 2.0], [.62, .62, .68], .1); fin(m, [0, 0, -6.4], [g * 2.3, .05, -7.9], [g * 2.0, .05, -8.3], [0, 0, -7.5], s, .1); } def('whale', m, { kind: 2, thin: 1, span: 7 }); }
{ const m = beast([[-.5, .005, .06], [-.38, .02, .035], [-.1, .06, .10], [.18, .065, .11], [.4, .035, .06], [.5, .01, .015]], 8, [.36, .46, .58], C.silver, .25); fin(m, [0, 0, -.40], [0, .15, -.62], [0, .13, -.64], [0, 0, -.5], C.steel, .005); fin(m, [0, 0, -.40], [0, -.15, -.62], [0, -.13, -.64], [0, 0, -.5], C.steel, .005); fin(m, [0, .1, .1], [0, .17, -.06], [0, .16, -.09], [0, .09, -.12], C.steel, .005); def('fish', m, { kind: 2, thin: 1, span: .5 });
  const f = M().add(m); for (const g of [-1, 1]) f.quad([g * .04, .03, .24], [g * .62, .13, .02], [g * .56, .12, -.10], [g * .04, .03, -.02], [.62, .74, .86]).quad([g * .03, .02, -.2], [g * .2, .05, -.32], [g * .18, .05, -.38], [g * .03, .02, -.3], [.62, .74, .86]); def('flyfish', f, { kind: 2, thin: 1, span: .5 }); }
{ const g0 = [.38, .46, .34], m = M().blob([0, .02, 0], [.40, .20, .50], (p, n) => n[1] < -.2 ? C.cream : [.44, .36, .28], 3, 1, 0, .03).oval([0, .06, .62], [.09, .08, .13], g0, 6, 4); for (const g of [-1, 1]) m.quad([g * .3, 0, .32], [g * .85, -.05, .10], [g * .78, -.05, -.06], [g * .3, 0, .12], g0).quad([g * .25, 0, -.35], [g * .45, -.04, -.62], [g * .34, -.04, -.66], [g * .15, 0, -.45], g0); def('turtle', m, { kind: 2, thin: 1, span: .6 }); }

/* ---------- plants (weight = how much the wind moves it) ---------- */
{ const g = (k, s) => (p, n) => lerp3(k, C.leaf2, clamp(.35 + n[1] * .4 + h21(floor(p[0] * 9), s) * .25)), up = y0 => p => clamp((p[1] - y0) / 8) ** 2;
  def('tree', M().tube([0, 0, 0], [.25, 4.6, .1], .30, .17, 6, C.wood, up(0)).tube([.2, 3.4, .1], [1.7, 5.4, .6], .12, .06, 4, C.wood, up(0)).blob([.2, 7.2, 0], [3.1, 2.7, 3.0], g(C.leaf, 1), 1, 1, up(0)).blob([2.0, 5.9, .8], [1.8, 1.4, 1.7], g(C.leaf, 2), 2, 0, up(0)).blob([-1.7, 6.0, -.9], [1.9, 1.5, 1.8], g(C.leaf, 3), 3, 0, up(0)).blob([-.4, 9.2, .5], [1.8, 1.5, 1.8], g(C.leaf, 4), 4, 0, up(0)), { kind: 3, shadow: 1 });
  const post = (m, h, w) => { for (let i = 0; i < 3; i++) { const a = i * 2.09, b = a + 2.09; m.quad([w * cos(a), 0, w * sin(a)], [w * cos(b), 0, w * sin(b)], [w * .7 * cos(b), h, w * .7 * sin(b)], [w * .7 * cos(a), h, w * .7 * sin(a)], C.wood, [0, h / 2, 0]); } return m; };
  const gem = (m, c, r, col) => { const v = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]].map(p => p.map((x, i) => c[i] + x * r[i])); for (let i = 0; i < 4; i++) for (const y of [1, -1]) m.tri(v[i], v[(i + 1) % 4], [c[0], c[1] + y * r[1], c[2]], col, c); return m; };
  def('tree2', post(M(), 5, .28).blob([0, 7.1, 0], [3.2, 3.5, 3.2], g(C.leaf, 1), 7, 0), { kind: 3 }); def('tree3', gem(M(), [0, 6.6, 0], [3.5, 4.0, 3.5], g(C.leaf, 1)), { kind: 3 });
  const pine = M().tube([0, 0, 0], [0, 12, 0], .26, .05, 5, C.wood, up(0)); for (let i = 0; i < 5; i++) { const y = 2.6 + i * 2.1, r = 2.5 - i * .42, n = 9, ring = [...Array(n)].map((_, j) => { const a = j / n * 2 * PI + i, k = r * (.86 + .28 * h21(j, i)); return [k * cos(a), y - .3 * h21(i, j), k * sin(a)]; }); for (let j = 0; j < n; j++) pine.tri(ring[j], ring[(j + 1) % n], [0, y + 3.2, 0], lerp3([.13, .34, .27], [.24, .46, .32], h21(j, i + 5)), [0, y, 0], up(0)).tri(ring[j], ring[(j + 1) % n], [0, y + .3, 0], [.10, .24, .22], [0, y + 3, 0], up(0)); } def('pine', pine, { kind: 3, shadow: 1 });
  { const cone = (n, y0, r0) => { const m = M(); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI; m.tri([r0 * cos(a), y0, r0 * sin(a)], [r0 * cos(b), y0, r0 * sin(b)], [0, 13.6, 0], lerp3([.13, .34, .27], [.22, .43, .31], h21(i, 5)), [0, y0, 0]); } return m; }; def('pine2', post(cone(6, 2.2, 2.5), 3, .26), { kind: 3 }); def('pine3', cone(4, 1.2, 2.5), { kind: 3 }); }
  const palm = M(), tr = y => [.9 * (y / 8.5) ** 2, y, .25 * (y / 8.5) ** 2]; for (let i = 0; i < 6; i++) palm.tube(tr(i * 1.42), tr(i * 1.42 + 1.42), .24 - i * .02, .23 - i * .02, 5, i % 2 ? [.55, .42, .38] : [.50, .37, .34], up(0)); const T0 = tr(8.5); for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI + .3 * h21(i, 2), l = 3.5 + .7 * h21(i, 3), dr = 1.6 + 1.1 * h21(i, 4), pt = (s, o, d) => [T0[0] + cos(a) * l * s - sin(a) * o, T0[1] + .9 * sin(s * 2.0) - dr * s * s - d, T0[2] + sin(a) * l * s + cos(a) * o]; for (let k = 0; k < 4; k++) { const s = k / 4, t = (k + 1) / 4, w = .5 * sin(PI * (.12 + .86 * s)), v = .5 * sin(PI * (.12 + .86 * t)); for (const g of [-1, 1]) palm.quad(pt(s, 0, 0), pt(t, 0, 0), pt(t, g * v, v * .5), pt(s, g * w, w * .5), k % 2 ? [.33, .58, .32] : [.28, .52, .30], null, q => .5 + .8 * hypot(q[0] - T0[0], q[2] - T0[2]) / 4); } } for (let i = 0; i < 4; i++) palm.blob([T0[0] + .24 * cos(i * 1.6), T0[1] - .25, T0[2] + .24 * sin(i * 1.6)], .16, [.56, .40, .28], i, 0, 1); def('palm', palm, { kind: 3, thin: 1, shadow: 1 });
  def('bush', M().blob([0, .55, 0], [.85, .62, .8], g([.25, .47, .30], 1), 5, 0, .2).blob([.65, .40, .3], [.55, .45, .5], g([.25, .47, .30], 2), 6, 0, .2).blob([-.5, .38, -.35], [.55, .42, .55], g([.25, .47, .30], 3), 7, 0, .2), { kind: 3, shadow: 1 });
  const blade = (m, a, l, w, bend, c0, c1, x = 0, z = 0) => { const d = [cos(a), sin(a)], p = (t, s) => [x + d[0] * bend * t * t - d[1] * s * w * (1 - t), l * t, z + d[1] * bend * t * t + d[0] * s * w * (1 - t)], cm = lerp3(c0, c1, .5); for (const [q, k] of [[[p(0, -1), p(0, 1), p(.55, 1)], c0], [[p(0, -1), p(.55, 1), p(.55, -1)], cm], [[p(.55, -1), p(.55, 1), p(1, 0)], c1]]) for (const v of q) m.v(v, [0, 1, 0], k, (v[1] / l) ** 2); return m; };
  const gr = M(); for (let i = 0; i < 8; i++) blade(gr, i * .82, .24 + .20 * h21(i, 1), .016, .06 + .14 * h21(i, 2), [.20, .42, .24], [.58, .78, .36], .26 * (h21(i, 3) - .5), .26 * (h21(i, 4) - .5)); def('grass', gr, { kind: 3, thin: 1 });
  const du = M(); for (let i = 0; i < 9; i++) blade(du, i * .7, .55 + .4 * h21(i, 1), .018, .2 + .3 * h21(i, 2), [.52, .54, .34], [.86, .80, .50], .2 * (h21(i, 3) - .5), .2 * (h21(i, 4) - .5)); def('dune', du, { kind: 3, thin: 1 });
  const fl = M(); for (let j = 0; j < 4; j++) { const x = .3 * (h21(j, 5) - .5), z = .3 * (h21(j, 6) - .5), l = .22 + .16 * h21(j, 7); blade(fl, j, l, .010, 0, [.22, .42, .25], [.40, .60, .32], x, z); for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI, b = a + .9; for (const v of [[x, l, z], [x + .055 * cos(a), l + .02, z + .055 * sin(a)], [x + .055 * cos(b), l + .02, z + .055 * sin(b)]]) fl.v(v, [0, 1, 0], [2, 2, 2], 1); } } def('flower', fl, { kind: 3, thin: 1 });
  const fe = M(); for (let i = 0; i < 9; i++) blade(fe, i * .72, .42 + .2 * h21(i, 8), .075, .55 + .2 * h21(i, 9), [.14, .36, .24], [.34, .60, .32]); def('fern', fe, { kind: 3, thin: 1 }); }

/* ---------- the dock ---------- */
{ const m = M(), conc = [.80, .76, .76]; m.box([153, 2.2, 140], [83, .4, 6], conc); for (let x = 84; x < 236; x += 11.5) for (const z of [-5, 0, 5]) m.tube([x, -2, 140 + z], [x, 1.9, 140 + z], .42, .42, 6, C.steel); for (let x = 80; x < 236; x += 14) for (const s of [-1, 1]) m.tube([x, 2.6, 140 + s * 5.4], [x, 3.05, 140 + s * 5.4], .22, .28, 6, C.gold);
  for (let x = 78; x < 236; x += 7) for (const s of [-1, 1]) m.box([x, 1.7, 140 + s * 6.1], [.7, .7, .18], C.ink); for (let x = 88; x < 236; x += 36) m.tube([x, 2.6, 135.2], [x, 9, 135.2], .10, .07, 5, C.steel).box([x, 9, 136], [.12, .08, .9], C.steel).box([x, 8.9, 136.7], [.2, .07, .25], [1, 1, .85]);
  const st = M(); boxes(st, -13, 13, 6, 0, 3, 91); m.add(st, 62, .02, 159); // containers waiting on the apron
  m.box([55, 3.5, 122], [5, 3.5, 9], [.74, .36, .34]); for (const s of [-1, 1]) m.quad([49.6, 6.9, 112.6], [49.6, 6.9, 131.4], [55, 9.2, 131.4], [55, 9.2, 112.6], C.grey, [55, 5, 122]).quad([60.4, 6.9, 112.6], [60.4, 6.9, 131.4], [55, 9.2, 131.4], [55, 9.2, 112.6], C.grey, [55, 5, 122]); m.box([60.05, 2.2, 122], [.06, 2.2, 2.4], C.dark);
  const cr = M(); for (const x of [-7, 7]) { for (const z of [-4.6, 4.6]) cr.box([x, 11, z], [.45, 11, .45], C.gold); cr.box([x, 21.6, 0], [.5, .6, 5], C.gold); } for (const z of [-4.6, 4.6]) cr.box([0, 10, z], [7, .35, .35], C.gold).box([0, 21.6, z], [7, .5, .4], C.gold); for (const x of [-1.6, 1.6]) cr.box([x, 24, 9], [.4, .7, 27], C.gold); cr.box([0, 27, -6], [2.4, 2, 3.4], C.white).tube([0, 34, 0], [0, 24.5, 34], .12, .12, 4, C.steel).tube([0, 34, 0], [0, 24.5, -16], .12, .12, 4, C.steel).box([0, 29.5, 0], [.4, 5, .4], C.gold).box([0, 23, 17], [1.3, .5, 1.6], C.ink).tube([.6, 23, 17], [.6, 16.4, 17], .05, .05, 3, C.ink).tube([-.6, 23, 17], [-.6, 16.4, 17], .05, .05, 3, C.ink).box([0, 15, 17], [6.05, 1.28, 1.2], C.teal); m.add(cr, 168, 2.6, 140).add(cr, 208, 2.6, 140); def('dock', m, { shadow: 1, max: 6 }); }

/* ---------- foam and ripples (weight = opacity) ---------- */
{ const m = M(), W1 = [.93, .98, .98]; for (const g of [-1, 1]) for (let i = 0; i < 20; i++) { const st = u => [g * (.045 + .17 * u), -.46 - 1.6 * u, .025 + .05 * u, .62 * (1 - u) ** 1.5], [x, z, w, a] = st(i / 20), [X, Z, Q, A] = st((i + 1) / 20); for (const v of [[[x - w, 0, z], 0], [[x, 0, z], a], [[X, 0, Z], A], [[x - w, 0, z], 0], [[X, 0, Z], A], [[X - Q, 0, Z], 0], [[x, 0, z], a], [[x + w, 0, z], 0], [[X + Q, 0, Z], 0], [[x, 0, z], a], [[X + Q, 0, Z], 0], [[X, 0, Z], A]]) m.v(v[0], [0, 1, 0], W1, v[1]); } def('wake', m, { thin: 1 });
  const r = M(), N = 22; for (let i = 0; i < N; i++) { const p = (k, q) => [q * cos(k / N * 2 * PI), 0, q * sin(k / N * 2 * PI)]; for (const [q0, q1, a, b] of [[.70, .88, 0, .9], [.88, 1, .9, 0]]) for (const [k, q, al] of [[i, q0, a], [i + 1, q0, a], [i + 1, q1, b], [i, q0, a], [i + 1, q1, b], [i, q1, b]]) r.v(p(k, q), [0, 1, 0], W1, al); } def('ring', r, { thin: 1 }); }

/* ---------- buffers ---------- */
const inst = gl.createBuffer(), finst = gl.createBuffer();
for (const k in meshes) { const q = meshes[k]; q.vao = gl.createVertexArray(); gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q.m.d), gl.STATIC_DRAW); delete q.m;
  [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); });
  for (let i = 4; i < (q.kind === 3 ? 6 : 8); i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } }
const pvao = gl.createVertexArray(); gl.bindVertexArray(pvao); for (let i = 4; i < 6; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);

/* ---------- instance lists, refilled every frame ---------- */
let list = {}, soft = {}, dots = [], items = [], X = 0, Z = 0, total = 0;
const put = (k, x, y, z, s, yaw = 0, pitch = 0, roll = 0, an = 0, tint = null, a = 1, b = 1, c = 1, d = 1) => { (list[k] ||= []).push(x - X, y, z - Z, s, yaw, pitch, roll, an, ...(tint || C.white), tint ? 1 : 0, a, b, c, d); };
const lay = (k, x, y, z, s, yaw, al, sx = 1, sy = 1, sz = 1, pitch = 0) => { (soft[k] ||= []).push(x - X, y, z - Z, s, yaw, pitch, 0, 0, 1, 1, 1, 0, sx, sy, sz, al); };
const dab = (x, y, z, r, al, c = [.95, .99, 1]) => { if (y > -r && al > .01) dots.push(x - X, y, z - Z, r, c[0], c[1], c[2], al); };
const name = (n, x, y, z, r) => items.push([n, x - X, y, z - Z, r]);
function splash(x, z, age, s, seed) { // droplets thrown up, then a spreading ring
  if (age < 0 || age > 2.6) return; const big = s > 2, m = s ** .72; if (age < 1.7) for (let i = 0, N = big ? 90 : 20; i < N; i++) { const a = h21(i, seed) * 6.283, r = (.25 + h21(seed, i)) * .9 * sqrt(s), v = (2.2 + 3.6 * h21(i + 40, seed)) * sqrt(s), y = v * age - 4.9 * age * age; if (y > -.1) dab(x + cos(a) * r * (big ? .9 + 1.6 * age : .2 + age), y, z + sin(a) * r * (big ? .9 + 1.6 * age : .2 + age), min(.30, s * .13) * (.35 + .65 * h21(i, 3)) * (1 + .7 * age), .8 * (1 - age / 1.7)); }
  if (age < .6) for (let i = 0; i < 5; i++) dab(x + .2 * m * (h21(i, seed + 3) - .5), m * (.3 + i * .32) * sin(min(1, age / .3) * PI / 2), z, m * (.24 - i * .028), .34 * (1 - age / .6)); lay('ring', x, .04, z, s * (.4 + 1.5 * age), 0, .6 * (1 - age / 2.6));
}
const along = (T, v, gap, s0, S, R, fn) => { const b = v * T + s0 - S; for (let n = ceil((-R - b) / gap); n <= (R - b) / gap; n++) fn(b + n * gap + S, n); }; // every member of an endless convoy within R of S
const TRAIN = { v: 22, gap: 900, z0: -180, len: 182 }, LANES = [{ x: 42.1, v: 16, yaw: 0, s: 3 }, { x: 37.9, v: -15, yaw: PI, s: 4 }], CELL = 70;
const paintJobs = [[.88, .27, .25], [.96, .95, .95], [.24, .30, .52], [.98, .80, .36], [.62, .62, .70], [.16, .14, .22], [.20, .55, .58]];
const auto = (n, s) => { n &= 4095; const p = h21(n, s); return p < .28 ? null : { at: 8 + 46 * h21(n, s + 20), kind: p < .62 ? 0 : p < .86 ? 1 : p < .95 ? 2 : 3, col: paintJobs[floor(h21(n, s + 40) * 7)] }; };

/* flights: birds that cross the area on straight lines, one group after another, on lanes 1.2 km apart */
const FLIGHTS = [
  { k: 'goose', n: 'Greylag goose', num: 11, form: 'V', dir: 200, h: 320, v: 17, every: 97, s0: 420, hz: 4.3, amp: .50 },
  { k: 'egret', n: 'Egret', num: 7, form: 'line', dir: 332, h: 34, v: 10, every: 61, s0: -40, hz: 2.6, amp: .62 },
  { k: 'starling', n: 'Starling', num: 80, form: 'cloud', dir: 78, h: 55, v: 13, every: 83, s0: -260, hz: 9, amp: .60 },
  { k: 'sparrow', n: 'Sparrow', num: 22, form: 'loose', dir: 24, h: 6, v: 10, every: 47, s0: 60, hz: 13, amp: .8 },
  { k: 'eagle', n: 'White-headed eagle', num: 1, form: 'one', dir: 285, h: 95, v: 12, every: 139, s0: 300, hz: 2.2, amp: .32 },
  { k: 'gull', n: 'Gull', num: 1, form: 'one', dir: 150, h: 22, v: 9, every: 31, s0: 90, hz: 2.7, amp: .45 }];
const AIR = [ // eastbound flights use odd thousands of feet, westbound even ones; light aircraft add 500 ft
  { k: 'jet', dir: 62, h: 11278, v: 240, every: 85, off: 2500, s0: -2000, n: 'Airliner at 37,000 ft (11,278 m)' },
  { k: 'jet', dir: 248, h: 10973, v: 228, every: 120, off: -5200, s0: 9000, n: 'Airliner at 36,000 ft (10,973 m)' },
  { k: 'jet', dir: 165, h: 10668, v: 235, every: 160, off: 9000, s0: 14000, n: 'Airliner at 35,000 ft (10,668 m)' },
  { k: 'cessna', dir: 12, h: 1067, v: 55, every: 105, off: -330, s0: 300, n: 'Light aircraft at 3,500 ft (1,067 m)' },
  { k: 'cessna', dir: 201, h: 1372, v: 58, every: 170, off: 700, s0: 2600, n: 'Light aircraft at 4,500 ft (1,372 m)' }];
const LINES = [ // shipping lanes: distance offshore, speed (minus = southbound), spacing
  { x: 330, v: -3.4, gap: 430, s0: 260, ks: [['fisher', 'Fishing boat', 1, 14], ['sail', 'Sailing boat', 1, 11], ['fisher', 'Fishing boat', 1.3, 18]] },
  { x: 950, v: 9.2, gap: 1500, s0: 420, ks: [['ferry', 'Ferry', 1, 72]] },
  { x: 2150, v: -7.5, gap: 2700, s0: 1700, ks: [['ship', 'Container ship', 1, 120], ['tanker', 'Tanker', .7, 168]] },
  { x: 6800, v: 10.5, gap: 6000, s0: 2300, ks: [['boxship', 'Container ship, 300 m long', 1, 300], ['tanker', 'Tanker, 240 m long', 1, 240]] }];
const SCHOOL = T => [205 + 14 * sin(T * .021), 258 + 15 * sin(T * .013 + 1)]; // the fish that the diving birds follow

function diver(i, T) { // one hunting bird: circle, stoop, plunge, float, climb back. Returns position, attitude and what it is doing
  const h = h21(i, 501), Pd = 33 + 9 * h21(i, 502), at = T + h * Pd, cyc = floor(at / Pd), u = at - cyc * Pd, t0 = T - u, td = 2.25, tu = 2.9, tf = 3.4, tc = 7.5, circ = Pd - td - tu - tf - tc;
  const orb = t => { const r = 19 + 17 * h21(i, 503), w = 9.5 / r * (i % 3 ? 1 : -1), a = w * t + h * 6.283, c = SCHOOL(t); return [c[0] + r * cos(a), 21 + 9 * h21(i, 504) + 1.4 * sin(t * .5 + i), c[1] + r * sin(a)]; }, vel = t => { const a = orb(t - .05), b = orb(t + .05); return b.map((x, k) => (x - a[k]) / .1); };
  if (u < circ) { const a = orb(T), v = vel(T), g = (T * .45 + h * 7) % 1; return { p: a, v, roll: (i % 3 ? -1 : 1) * .38, amp: g < .45 ? .42 : .05, fold: 0, look: -.12, st: 'hunting' }; }
  const a = orb(t0 + circ), va = vel(t0 + circ), hv = hypot(va[0], va[2]), dv = [va[0] / hv, va[2] / hv], q = [a[0] + dv[0] * 8.5, 0, a[2] + dv[1] * 8.5];
  const fallAt = s => [a[0] + dv[0] * 8.5 * (1 - (1 - s) ** 2), a[1] * (1 - s ** 1.95), a[2] + dv[1] * 8.5 * (1 - (1 - s) ** 2)]; let s = u - circ;
  if (s < td) { const p = fallAt(s / td), n = fallAt(min(1, s / td + .02)); return { p, v: n.map((x, k) => (x - p[k]) / (.02 * td)), roll: .9 * sin(PI * min(1, s / 1.1)), amp: .05, fold: ss(.12, .72, s / td), look: 0, st: 'diving' }; }
  s -= td; const hit = { q, age: s }; if (s < tu) return { hidden: 1, hit, p: [q[0], -2, q[2]] };
  s -= tu; const caught = h21(i, cyc + 900) < .62, d = s < tf ? s * .25 : tf * .25, fl = [q[0] + dv[0] * d, .02 + .05 * sin(T * 2.1 + i), q[2] + dv[1] * d];
  if (s < tf) return { p: fl, v: [dv[0], 0, dv[1]], roll: .05 * sin(T * 1.7 + i), amp: 0, fold: 1, look: caught && s < 2.2 ? .35 : 0, fish: caught && s < 2.3, pop: s, hit, st: caught && s < 2.3 ? 'on the water with a fish' : 'on the water' };
  s = (s - tf) / tc; const e = orb(t0 + Pd), ve = vel(t0 + Pd), H = x => { const b = x * x, c = b * x; return [0, 1, 2].map(k => (2 * c - 3 * b + 1) * fl[k] + (c - 2 * b + x) * tc * [dv[0] * 4, .3, dv[1] * 4][k] + (3 * b - 2 * c) * e[k] + (c - b) * tc * ve[k]); }, p = H(s), n = H(s + .01);
  return { p: [p[0], max(.12, p[1]), p[2]], v: n.map((x, k) => (x - p[k]) / (.01 * tc)), roll: 0, amp: .68, fold: 1 - ss(0, .06, s), look: 0, st: 'climbing' };
}

function update(T, cam, show) {
  X = cam.x; Z = cam.z; list = {}; soft = {}; dots = []; items = []; const zoom = cam.zoom, near = cam.near;
  if (cam.base) cam.base.forEach(o => put(o[4], o[0], 0, o[1], o[2]));
  if (!near) return;
  /* trains: one for every whole number n */
  if (show.traffic) {
    along(T, TRAIN.v, TRAIN.gap, TRAIN.z0 - TRAIN.len / 2, Z, cam.train, zc => { const lead = zc + TRAIN.len / 2; for (let k = 0; k < 8; k++) put(k ? 'car' : 'loco', -6, .12, lead - 11 - 22.7 * k, 1); name('Train', -6, 2, zc, 3); for (let k = -80; k <= 80; k += 20) items.push(['Train', -6 - X, 2, zc + k - Z, 6]); });
    LANES.forEach(l => along(T, l.v, CELL, 0, Z, cam.cars + CELL, (z, n) => { const c = auto(n, l.s); if (!c) return; put('auto' + c.kind, l.x, .02, z + c.at, 1, l.yaw, 0, 0, 0, c.col); name(['Car', 'Car', 'Delivery truck', 'Bus'][c.kind], l.x, .9, z + c.at, 2); }));
  }
  if (show.ships) {
    put('dock', 0, 0, 0, 1); const bob = (s, a) => sin(T * s + a);
    put('ship', 178, .1 * bob(.5, 0), 155.6, 1, PI / 2, 0, .006 * bob(.45, 1)); name('Moored container ship', 178, 9, 155.6, 14);
    [[98, 'fisher', 1, .2], [118, 'fisher', 1.15, 1.7], [139, 'fisher', .95, 3.1]].forEach(([x, k, s, a]) => { put(k, x, .10 * bob(1.1, a), 131.2, s, -PI / 2, .02 * bob(.9, a), .05 * bob(1.3, a)); name('Moored fishing boat', x, 2, 131.2, 5); });
    put('ferry', 196, .06 * bob(.6, 2), 125.4, 1, PI / 2, 0, .012 * bob(.6, 2)); name('Moored ferry', 196, 8, 125.4, 12);
    LINES.forEach((l, j) => along(T, l.v, l.gap, l.s0, Z, min(60000, max(l.gap * 1.6, 1800) * max(1, zoom)), (z, n) => { const [k, nm, s, len] = l.ks[((n % l.ks.length) + l.ks.length) % l.ks.length], x = l.x + 40 * (h21(n, 60 + j) - .5), yaw = l.v > 0 ? 0 : PI, a = n * 1.7 + j, small = len < 30, sail = k === 'sail';
      put(k, x, (small ? .16 : .15) * bob(small ? 1.2 : .4, a), z, s, yaw, (small ? .035 : .004) * bob(small ? 1.0 : .35, a), (sail ? .20 : 0) + (small ? .06 : .008) * bob(small ? 1.3 : .4, a + 1)); lay('wake', x, .05, z, 1, yaw, sail ? .5 : .9, len * 1.1, 1, len * (small ? 1.2 : 1)); name(nm, x, len * .06, z, len * .12); }));
    AIR.forEach(a => { const d = a.dir * PI / 180, ux = sin(d), uz = cos(d), s = X * ux + Z * uz; along(T, a.v, a.v * a.every, a.s0, s, a.k === 'jet' ? min(4e5, 9e4 * max(1, zoom)) : 9000, p => { const x = ux * p + uz * a.off, z = uz * p - ux * a.off; put(a.k, x, a.h, z, 1, d); name(a.n, x, a.h, z, 15); if (a.k === 'jet') lay('trail', x, a.h, z, 1, d, 1); }); });
  }
  if (show.birds) {
    FLIGHTS.forEach((f, j) => { const d = f.dir * PI / 180, ux = sin(d), uz = cos(d), s = X * ux + Z * uz, l0 = round((X * uz - Z * ux) / 1200);
      for (let m = l0 - 1; m <= l0 + 1; m++) along(T, f.v, f.v * f.every, f.s0 + 311 * m, s, 1500, (p, n) => { const r = h21(n * 7 + m, 80 + j), off = m * 1200 + (r - .5) * (f.form === 'loose' ? 90 : 260), hh = f.h * (.85 + .3 * h21(n, 90 + j + m));
        for (let i = 0; i < f.num; i++) { const a = h21(i, 100 + j), b = h21(i, 200 + j), c = h21(i, 300 + j); let bk = 0, sd = 0, y = 0, ph = T * f.hz * 6.283 + a * 6.283, amp = f.amp, roll = 0, yaw = d;
          if (f.form === 'V') { const k = ceil(i / 2), g = i % 2 ? 1 : -1; bk = k * 1.9 + .3 * sin(T * .5 + i); sd = g * k * 1.75 + .2 * sin(T * .4 + 2 * i); y = .3 * sin(T * .6 + i); ph = T * f.hz * 6.283 - k * .7; }
          else if (f.form === 'line') { bk = i * 2.6; sd = i * .9 + .5 * sin(T * .3 + i); y = .5 * sin(T * .5 - i * .6); ph = T * f.hz * 6.283 - i * .8; if (sin(T * .7 - i * .5) > .55) amp = .06; }
          else if (f.form === 'cloud') { const q = a * 6.283, rr = 15 * sqrt(c), e = T * .35, st = 1 + .55 * sin(e * 1.3), y0 = (b - .5) * 14; bk = rr * cos(q) * st + 5 * sin(e + y0 * .25); sd = rr * sin(q) * (2 - st) + 5 * cos(e * .8 + y0 * .2); y = y0 * (.7 + .4 * cos(e)) + 3 * sin(e + bk * .12); roll = .5 * cos(e + y0 * .2); yaw = d + .25 * cos(e + bk * .08); if (sin(T * 1.9 + a * 40) > .6) amp = .04; }
          else if (f.form === 'loose') { bk = (a - .5) * 16 + 1.2 * sin(T * .9 + b * 9); sd = (b - .5) * 11 + 1.2 * sin(T * .7 + c * 9); const g = (T * 1.1 + c * 5) % 1; y = (c - .5) * 3.4 + .55 * sin(g * 6.283); if (g > .3 && g < .72) amp = 0; } // bounding flight: beat, then fall with closed wings
          else { const g = sin(T * .45 + r * 9); y = 2 * sin(T * .3 + r * 5); amp = g > .1 ? f.amp : .04; roll = .18 * sin(T * .4 + r * 3); }
          const x = ux * (p - bk) + uz * (off + sd), z = uz * (p - bk) - ux * (off + sd); put(f.k, x, max(1.2, hh + y), z, .92 + .16 * b, yaw, 0, roll, ph, null, amp, f.form === 'loose' && amp === 0 ? .85 : 0); if (i % 4 === 0) name(f.n, x, max(1.2, hh + y), z, f.num > 1 ? 1.6 : 1); } }); });
    [[-150, 300, 44, 128, 11], [-420, 860, 60, 170, 12], [-70, -330, 38, 105, 10]].forEach(([x, z, r, h, v], i) => { const a = v / r * T + i * 2, px = x + r * cos(a), pz = z + r * sin(a), y = h + 9 * sin(T * .05 + i); put('eagle', px, y, pz, 1, -a, .02, -atan2(v * v, 9.8 * r), T * 9, null, sin(T * .23 + i) > .93 ? .3 : .02, 0); name('White-headed eagle, soaring', px, y, pz, 1.4); }); // riding warm air over the land
    along(T, 9, 210, 40, Z, 1100, (z, n) => { const a = h21(n, 71), g = sin(T * .5 + a * 20), x = 86 + 22 * a + 3 * sin(T * .21 + n), y = 8 + 12 * h21(n, 72) + 1.6 * sin(T * .37 + n); put('gull', x, y, z, 1, .12 * cos(T * .21 + n), .05 * cos(T * .37 + n), .22 * sin(T * .31 + n), T * 17 + n, null, g > .15 ? .45 : .05, 0); name('Gull', x, y, z, 1.2); });
    for (const [x, z] of [[80, 134.6], [94, 145.4], [122, 134.6], [150, 145.4], [164, 134.6], [234, 134.6]]) { put('gull', x, 3.13, z, 1, 1.2 + x, .12, 0, 0, null, 0, 1); name('Gull, resting', x, 3.1, z, .6); }
    for (let i = 0; i < 15; i++) { const b = diver(i, T); if (b.hit) { splash(b.hit.q[0], b.hit.q[2], b.hit.age, 1.5, i * 13 + 5); } if (b.hidden) continue; const v = b.v, hv = hypot(v[0], v[2]), yaw = atan2(v[0], v[2]), pitch = atan2(v[1], hv) + (b.look || 0) * .5, p = b.p; put('booby', p[0], p[1], p[2], 1, yaw, pitch, b.roll, T * 21 + i, null, b.amp, b.fold); name('Brown booby, ' + b.st, p[0], p[1], p[2], 1.3);
      if (b.fish) put('fish', p[0] + sin(yaw) * .50, p[1] + .13, p[2] + cos(yaw) * .50, .34, yaw + 1.5 + .3 * sin(T * 14), 0, .4, T * 22, null, 0, .10); }
  }
  if (show.sea) {
    const [sx, sz] = SCHOOL(T); for (let i = 0; i < 16; i++) { const pd = 1.7 + 1.5 * h21(i, 601), at = T / pd + h21(i, 602), n = floor(at), u = at - n; if (h21(i, n + 610) > .55) continue; const a = h21(n, i + 620) * 6.283, r = 13 * sqrt(h21(n, i + 640)), d = u * pd, x = sx + r * cos(a) + d * 1.2, z = sz + r * sin(a); if (d < .55) { put('fish', x, 2.6 * d - 4.9 * d * d, z, .30, 1.57, atan2(2.6 - 9.8 * d, 1.2), 0, T * 30, null, 0, .12); } splash(x, z, d - .02, .28, n + i); } name('School of fish', sx, 0, sz, 9);
    along(T, 5.2, 640, 180, Z, 1500 * max(1, min(6, zoom)), (z0, m) => { const pod = (T + h21(m, 700) * 44) % 44; if (pod > 30) return; const deep = 3 * (1 - ss(0, 2, pod) * (1 - ss(28, 30, pod))); // the pod shows for half a minute, then dives
      for (let i = 0; i < 6; i++) { const pd = 2.7 + .5 * h21(i, 701), at = T / pd + h21(i, m + 710), n = floor(at), leap = h21(n, i + 720 + m) < .26, hh = 1.4 + 1.1 * h21(n, i + 740), f = t => { const s = sin(PI * (((t % 1) + 1) % 1)); return (leap ? -1.25 + (hh + 1.25) * s ** 4 : -1.15 + 1.22 * s * s) - deep; }, u = at - n, y = f(u), dy = (f(min(.999, u + .01)) - f(max(0, u - .01))) / (.02 * pd), x = 262 + 14 * sin(m * 2.1) + (h21(i, 705) - .5) * 17, z = z0 - i * 3.1 - 2 * h21(i, 706);
        put('dolphin', x, y, z, .92 + .16 * h21(i, 707), .06 * sin(T * .3 + i), atan2(dy, 5.2), 0, T * 9 + i, null, y > -.5 ? .30 : 0, .10); if (y > -.5) name('Bottlenose dolphin', x, y, z, 1.6); if (deep < .5) { if (leap) { splash(x, z0 - i * 3.1 - 2 * h21(i, 706) - (u - .30) * pd * 5.2, (u - .30) * pd, .45, n + i); splash(x, z - (u - .705) * pd * 5.2, (u - .705) * pd, .95, n + i + 50); } else if (y > -.45) lay('ring', x, .04, z, .9, 0, .35); } } });
    for (let c = floor(Z / 1100) - 2; c <= floor(Z / 1100) + 2; c++) { const pd = 74, at = T / pd + h21(c, 800), n = floor(at), u = (at - n) * pd, x = 415 + 110 * h21(c, n + 801), z = c * 1100 + 200 + 380 * h21(n, c + 802) + 1.6 * u, s = .92 + .2 * h21(c, 803), jump = h21(c, n + 804) < .4; let y = -7, pitch = 0, bend = .04, roll = 0, zz = z; // humpback
      for (const b of [4, 18, 31]) { const d = u - b; if (abs(d) < 5) { const k = cos(d / 5 * PI / 2) ** 2; y = max(y, -4.4 + 4.1 * k); pitch = -.16 * sin(d / 5 * PI) * (d < 0 ? 1.1 : 1); bend = .05 + .05 * k; } const g = u - b + .6; if (g > 0 && g < 4) for (let i = 0; i < 14; i++) { const q = h21(i, c + n), r = g * (.35 + .5 * h21(i, 9)), hgt = 4.6 * (1 - exp(-g * (2 + q))) * (.3 + .7 * i / 14); dab(x + (q - .5) * r * 1.5 + g * .4, 1.1 + hgt - .22 * g * g, z + 4.4 * s + (h21(i, 11) - .5) * r - g * .8, .28 + .55 * g * (.4 + q * .5), .42 * (1 - g / 4) * min(1, g * 5), [.93, .97, 1]); } }
      if (u > 40 && u < 52) { const d = u - 40; if (jump) { const t = d - 1.2, yy = -8.5 + 15.2 * t - 4.9 * t * t; if (d < 5) { y = max(-9, yy); pitch = mix(1.25, .05, ss(.7, 2.7, t)); roll = 1.9 * ss(.6, 2.3, t); bend = -.04; } splash(x, z + 4, u - 41.7, 3, n); splash(x, z + 3, u - 43.75, 8, n + 9); splash(x + 2, z + 7, u - 43.9, 6, n + 19); } else { const k = ss(0, 3.4, d); pitch = -1.15 * k; bend = .05 + .13 * sin(PI * clamp(d / 5)); y = -1.1 - 3.6 * k - 1.9 * max(0, d - 3.6); zz = z + 2 * k; } }
      if (y > -6.9) { put('whale', x, y, zz, s, .05, pitch, roll, T * 1.2, null, bend, .35); if (y > -3.5 || u > 40) name('Humpback whale', x, max(0, y), zz, 6); if (y > -1.6 && u < 40) lay('ring', x, .05, z, 7, 0, .35); } }
    for (let c = floor(Z / 170) - 3; c <= floor(Z / 170) + 3; c++) { const pd = 19, at = T / pd + h21(c, 850), n = floor(at), u = (at - n) * pd, x0 = 118 + 90 * h21(c, n + 851), z0 = c * 170 + 120 * h21(n, c + 852), yaw = 6.283 * h21(n + 3, c); for (let i = 0; i < 9; i++) { const d = u - .9 * h21(i, n + 853), dur = 2.3 + 1.6 * h21(i, 854); if (d < 0 || d > dur + 2) continue; const k = min(1, d / dur), go = 11.5 * d, a = yaw + .3 * (h21(i, 855) - .5), X0 = x0 + 5 * (h21(i, 856) - .5), Z0 = z0 + 5 * (h21(i, 857) - .5), x = X0 + sin(a) * go, z = Z0 + cos(a) * go; if (d < dur && x > 84) { const y = .25 + .85 * sin(PI * k) ** .7 + .06 * sin(d * 9); put('flyfish', x, y, z, .55, a, .10 * cos(PI * k), .1 * sin(d * 3 + i), T * 26, null, 0, k < .12 ? .14 : .02); if (i % 3 === 0) name('Flying fish', x, y, z, 1); } splash(X0, Z0, d, .22, i + n); if (x > 84) splash(X0 + sin(a) * 11.5 * dur, Z0 + cos(a) * 11.5 * dur, d - dur, .3, i + n + 9); } }
    for (let c = floor(Z / 36) - 6; c <= floor(Z / 36) + 6; c++) { const pd = 5 + 6 * h21(c, 870), at = T / pd + h21(c, 871), n = floor(at), u = (at - n) * pd, x = 90 + 36 * h21(n, c + 872) + 1.5 * u, z = c * 36 + 30 * h21(c, n + 873); if (abs(z - 141) < 24 && x > 70) continue; if (u < .86) { put('fish', x, 4.2 * u - 4.9 * u * u, z, .62, 1.57, atan2(4.2 - 9.8 * u, 1.5), 0, T * 24, null, 0, .13); name('Mullet, jumping', x, .5, z, .7); } splash(x - 1.5 * u, z, u, .3, n); splash(x - 1.5 * u + 1.3, z, u - .86, .42, n + 5); }
    for (let c = floor(Z / 310) - 2; c <= floor(Z / 310) + 2; c++) { const at = T / 46 + h21(c, 880), n = floor(at), u = (at - n) * 46, x = 104 + 60 * h21(c, n + 881), z = c * 310 + 240 * h21(n, c + 882) + .5 * u, k = ss(6, 8, u) * (1 - ss(19, 22, u)); if (k > .02 && abs(z - 141) > 26) { put('turtle', x, -.55 + .53 * k + .03 * sin(T * 1.6 + c), z, 1.05, .2 * sin(T * .2 + c), .12 * k, 0, T * 2, null, 0, .02); name('Sea turtle, taking a breath', x, .1, z, .9); lay('ring', x, .04, z, 1.1, 0, .3 * k); } }
  }
}

/* ---------- drawing ---------- */
/* Plants grow in cells of an endless grid. Which cells are taken comes from a hash of the cell number, so the same tree always
   stands in the same place. The noise below is the same as in the ground shader, so meadows and forest line up with the paint. */
const vn = (x, y) => { const i = floor(x), j = floor(y); let f = x - i, g = y - j; f *= f * (3 - 2 * f); g *= g * (3 - 2 * g); return mix(mix(h21(i, j), h21(i + 1, j), f), mix(h21(i, j + 1), h21(i + 1, j + 1), f), g); };
const forest = (x, y) => { const a = abs(x + 540) - 320, b = abs(y - 640) - 470; return 90 + (vn(x * .012, y * .012) - .5) * 110 + (vn(x * .05, y * .05) - .5) * 26 - hypot(max(a, 0), max(b, 0)) - min(max(a, b), 0); };
const meadow = (x, y) => { const g = ss(73, 64, x) * ss(-1700, -1200, x) * ss(3000, 2300, abs(y)); if (!g) return 0; const n = vn(x * .017 + 7, y * .017 + 7) * .64 + vn(x * .063, y * .063) * .26 + vn(x * .21, y * .21) * .10 + .16 * ss(-130, 0, forest(x, y));
  return ss(.49, .57, n) * g * ss(.6, 2.5, max(abs(x - 4), abs(y - 18)) - 5) * ss(3.1, 4.2, abs(x + 6)) * ss(4.9, 6, abs(x - 40)) * ss(0, 2, max(abs(x - 60) - 14, abs(y - 142) - 32)); };
const PLANTS = [ // cell size (m), cells per chunk, levels of detail [mesh, up to distance], wind, optional fixed range of x cells, and size of a plant at x, z (0 = none)
  { cell: .36, n: 16, lod: [['grass', 26]], sway: .16, fade: .7, f: (x, z, a, b) => meadow(x, z) > .5 ? .55 + .75 * a : 0 },
  { cell: .9, n: 8, lod: [['flower', 24]], sway: .12, fade: .8, f: (x, z, a, b) => a < .55 && vn(x * .11 + 31, z * .11 + 31) > .4 && meadow(x, z) > .55 ? .7 + .6 * b : 0 },
  { cell: 7.5, n: 8, lod: [['bush', 230]], sway: .10, name: 'Bush', f: (x, z, a, b) => a < .30 && meadow(x, z) > .35 ? .6 + .9 * b : 0 },
  { cell: 27, n: 6, lod: [['tree', 170], ['tree2', 520], ['tree3', 1500]], sway: .55, name: 'Broadleaved tree', f: (x, z, a, b) => a < .62 && x < 30 && abs(x + 6) > 9 && forest(x, z) < -18 && meadow(x, z) > .3 ? .75 + .5 * b : 0 },
  { cell: 9.5, n: 8, lod: [['tree', 95], ['tree2', 330], ['tree3', 1e5]], sway: .5, name: 'Broadleaved tree', box: [-1040, -20, -10, 1330], f: (x, z, a, b) => { const d = forest(x, z); return d > 0 ? (.72 + .55 * b) * (.72 + .28 * ss(0, 40, d)) : 0; } },
  { cell: 11, n: 7, lod: [['pine', 95], ['pine2', 330], ['pine3', 1e5]], sway: .35, name: 'Pine', box: [-1040, -20, -10, 1330], f: (x, z, a, b) => { const d = forest(x, z); return d > 0 ? (.72 + .55 * b) * (.72 + .28 * ss(0, 40, d)) : 0; } },
  { cell: 8.5, n: 8, lod: [['palm', 900]], sway: .55, name: 'Coconut palm', col: [6, 8], f: (x, z, a, b) => a < .60 && abs(z - 142) > 38 ? .8 + .4 * b : 0 },
  { cell: 1.1, n: 8, lod: [['dune', 60]], sway: .3, fade: .8, col: [60, 67], f: (x, z, a, b) => a < .75 && abs(z - 142) > 36 ? .7 + .6 * b : 0 },
  { cell: 1.7, n: 8, lod: [['fern', 36]], sway: .06, fade: .8, f: (x, z, a, b) => a < .5 && forest(x, z) > 6 ? .7 + .6 * b : 0 }];
PLANTS.forEach((p, i) => { p.seed = i + 1; p.map = new Map; p.size = p.cell * p.n; p.r = p.lod.at(-1)[1]; });
function chunk(p, cx, cz) { // x, z, size, heading, random colour number of every plant in one chunk
  const k = cx + ',' + cz; let c = p.map.get(k); if (c) return c; const o = [], s = p.seed, [x0, x1] = p.col || [cx * p.n, (cx + 1) * p.n];
  for (let j = cz * p.n; j < (cz + 1) * p.n; j++) for (let i = x0; i < x1; i++) { const a = h21(i + 5003, j + s * 71), b = h21(j + s * 53, i + 7001), x = (i + .08 + .84 * h21(i + s * 131, j + s * 17)) * p.cell, z = (j + .08 + .84 * h21(j + s * 37, i + s * 911)) * p.cell, q = p.f(x, z, a, b); if (q > 0) o.push(x, z, q, b * 6.283, a); }
  if (p.map.size > 9000) p.map.clear(); c = new Float32Array(o); p.map.set(k, c); return c;
}
let bins = {}, foffs = {}, fbuf = new Float32Array(8 * 4096), green = [];
function flora(cam) { // refilled only when the camera moves
  for (const k in bins) bins[k].n = 0; green = []; const h = cam.h, up = cam.cull;
  for (const p of PLANTS) { const R = min(p.r, cam.reach), S = p.size; if (h >= p.r || R <= 0 || (p.fade && cam.frame > 90)) continue; const lim = (v, a, b) => p.box ? min(max(v, a), b) : v;
    let x0 = X - R, x1 = X + R, z0 = Z - R, z1 = Z + R; if (p.box) { x0 = max(x0, p.box[0]); z0 = max(z0, p.box[1]); x1 = min(x1, p.box[2]); z1 = min(z1, p.box[3]); } if (p.col) { x0 = x1 = 0; }
    for (let cz = floor(z0 / S); cz <= floor(z1 / S); cz++) for (let cx = floor(x0 / S); cx <= floor(x1 / S); cx++) {
      const mx = p.col ? (p.col[0] + p.col[1]) / 2 * p.cell - X : (cx + .5) * S - X, mz = (cz + .5) * S - Z, d = hypot(mx, mz), rr = S * .75 + 16; if (d - rr > R) continue;
      if (up && d > rr) { const c = (mx * up[0] + mz * up[1]) / d; if (c < -1 || Math.acos(clamp(c, -1, 1)) > up[2] + Math.asin(rr / d)) continue; } // outside the field of view
      const c = chunk(p, cx, cz); for (let i = 0; i < c.length; i += 5) { const dx = c[i] - X, dz = c[i + 1] - Z, e = hypot(dx, dz, h); if (e > R) continue; let l = 0; while (e > p.lod[l][1]) l++; const key = p.lod[l][0], b = bins[key] ||= { a: new Float32Array(8 * 256), n: 0, sway: p.sway }; if (8 * (b.n + 1) > b.a.length) { const t = new Float32Array(b.a.length * 2); t.set(b.a); b.a = t; }
        const o = 8 * b.n++, a = b.a; a[o] = c[i]; a[o + 1] = c[i + 1]; a[o + 2] = c[i + 2] * (p.fade ? ss(R, R * p.fade, e) : 1); a[o + 3] = c[i + 3]; a[o + 4] = c[i + 4]; if (p.name && e < 160) green.push([p.name, dx, p.name === 'Bush' ? .6 : 6 * c[i + 2], dz, p.name === 'Bush' ? 1 : 2.6]); } } }
  let n = 0; for (const k in bins) n += bins[k].n * 8; if (fbuf.length < n) fbuf = new Float32Array(n * 1.5 | 0); let o = 0; foffs = {}; for (const k in bins) { const b = bins[k]; if (!b.n) continue; fbuf.set(b.a.subarray(0, 8 * b.n), o); foffs[k] = [o * 4, b.n, b.sway]; o += 8 * b.n; }
  gl.bindBuffer(gl.ARRAY_BUFFER, finst); gl.bufferData(gl.ARRAY_BUFFER, fbuf.subarray(0, o), gl.DYNAMIC_DRAW);
}
let data = null, offs = {}, softs = {}, dotN = 0, dotO = 0;
function upload() { // all instances of the frame in one buffer
  total = 0; for (const q of [list, soft]) for (const k in q) total += q[k].length; total += dots.length; if (!data || data.length < total) data = new Float32Array(max(total * 2, 4096)); let o = 0; offs = {}; softs = {};
  for (const [q, f] of [[list, offs], [soft, softs]]) for (const k in q) { data.set(q[k], o); f[k] = [o * 4, q[k].length / 16]; o += q[k].length; } data.set(dots, o); dotO = o * 4; dotN = dots.length / 8; o += dots.length;
  gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, o), gl.STREAM_DRAW);
}
function draw(v, o) { // one pane; o: asp, L, ball, air, shift, T, plants, near
  const set = P => { const u = P.u; gl.useProgram(P.p); gl.uniform3fv(u.uf, v.f); gl.uniform3fv(u.ur, v.r); gl.uniform3fv(u.uu, v.u); gl.uniform3fv(u.uF, v.F); gl.uniform3fv(u.uS, v.start); gl.uniform1f(u.uHalf, v.half); gl.uniform1f(u.uK, v.k); gl.uniform1f(u.uG, v.G); gl.uniform1f(u.uL, o.L); gl.uniform1f(u.uAsp, o.asp); gl.uniform1f(u.uTime, o.T); gl.uniform1i(u.uBall, o.ball); gl.uniform1f(u.uAir, o.air); gl.uniform1f(u.uShift, o.shift); gl.uniform2f(u.uPosW, X, Z); return u; };
  const u = set(P0), bindI = (off, n, s) => { gl.bindBuffer(gl.ARRAY_BUFFER, inst); for (let i = 0; i < n; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, s, off + 16 * i); };
  const mob = (src, pass) => { for (const k in src) { const q = meshes[k]; if (pass === 1 && !q.shadow) continue; gl.bindVertexArray(q.vao); bindI(src[k][0], 4, 64); gl.uniform1i(u.uKind, q.kind || 0); gl.uniform1i(u.uThin, q.thin || 0); gl.uniform1f(u.uSpan, q.span || 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, q.n, src[k][1]); } };
  const plants = pass => { if (!o.plants) return; gl.uniform1i(u.uKind, 3); for (const k in foffs) { const q = meshes[k], [off, n, sway] = foffs[k]; if (pass === 1 && !q.shadow) continue; gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, finst); for (let i = 0; i < 2; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 32, off + 16 * i); gl.uniform1i(u.uThin, q.thin || 0); gl.uniform1f(u.uSway, sway); gl.drawArraysInstanced(gl.TRIANGLES, 0, q.n, n); } };
  gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.uniform1i(u.uPass, 0); gl.uniform1f(u.uFlat, 0); mob(offs, 0); plants(0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); // shadows: the stencil keeps overlapping ones from adding up
  gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.uniform1i(u.uPass, 1); gl.uniform1f(u.uFlat, 6e-4); mob(offs, 1); plants(1); gl.disable(gl.STENCIL_TEST);
  return () => { // see-through things go on after the stars
    const u = set(P0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LESS); gl.depthMask(false); gl.uniform1i(u.uPass, 2); gl.uniform1f(u.uFlat, 4e-4);
    for (const k in softs) { const q = meshes[k]; gl.bindVertexArray(q.vao); bindI(softs[k][0], 4, 64); gl.uniform1i(u.uKind, 0); gl.uniform1i(u.uThin, 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, q.n, softs[k][1]); }
    if (dotN) { const w = set(P1); gl.uniform1i(w.uPass, 3); gl.uniform1f(w.uFlat, 0); gl.bindVertexArray(pvao); bindI(dotO, 2, 32); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, dotN); }
    gl.depthMask(true); gl.disable(gl.BLEND);
  };
}
const mod = (a, b) => ((a % b) + b) % b;
return { update: (T, cam, show) => { update(T, cam, show); upload(); if (!cam.same) { if (cam.reach > 0 && show.plants) flora(cam); else { foffs = {}; green = []; } } }, draw, get items() { return items.concat(green); }, count: () => total / 16 + Object.values(foffs).reduce((s, f) => s + f[1], 0),
  phases: (T, z) => [mod(z - (TRAIN.v * T + TRAIN.z0 - TRAIN.len / 2), TRAIN.gap), ...LANES.map(l => mod(z - l.v * T, CELL * 4096))] }; // where the painted far-away trains and cars are
};
