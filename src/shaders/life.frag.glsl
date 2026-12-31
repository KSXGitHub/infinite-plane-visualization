#version 300 es
precision highp float;precision highp int;
in vec3 vC,vN;in float vT,vH,vS,vA,vR;in vec2 vQ;out vec4 o;
uniform vec3 uf,uS;uniform float uL,uAir,uShift,uK,uFlat;uniform int uPass,uThin;
//#common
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
}
