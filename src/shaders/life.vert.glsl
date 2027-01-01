#version 300 es
precision highp float;precision highp int;
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec3 aC;layout(location=3) in float aW;
layout(location=4) in vec4 i0;layout(location=5) in vec4 i1;layout(location=6) in vec4 i2;layout(location=7) in vec4 i3;
uniform vec3 uf,ur,uu,uF,uS;uniform float uHalf,uK,uG,uL,uAsp,uTime,uSpan,uSway;
uniform int uBall,uKind,uPass;uniform vec2 uPosW;
out vec3 vC,vN;out float vT,vH,vS,vA,vR;out vec2 vQ;
//#common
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
    // The gusts travel downwind at the speed the wind blows, so a plant bends
    // after the one upwind of it rather than against it, and the bend is along
    // the way the wind goes.
    vec2 way=windWay();float sp=windSpeed(),ph=dot(w,way);
    float gust=sin(.11*(ph-sp*uTime))+.5*sin(.9*(ph-sp*uTime)+h.x*6.);
    p*=s;p.xz+=aW*uSway*s*gust*windShow(sp)*way;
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
}
