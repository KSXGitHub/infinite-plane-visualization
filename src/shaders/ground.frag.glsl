#version 300 es
precision highp float;precision highp int;
// Every pixel is one line of sight, solved analytically (no marching).
// Straight sight lines are  p + t*d  with  d = f + k*Q.  k = 1/(camera distance), so k = 0 IS parallel projection.
// Falling sight lines start at  uS + uG*Q  with the same d, then follow circles centred L = c^2/g below the ground.
// uG = 1 - k*D: 0 at the eye (all start in one point), 1 in parallel projection (all start side by side).
uniform vec4 uPane;            // x offset, y offset, width, height (px)
uniform vec3 uf,ur,uu,uF,uEye,uS;
uniform float uHalf,uK,uL,uAir,uG,uLm;
uniform int uBall,uMode,uAA,uRef;
uniform ivec2 uBack;          // painted backdrop: stars, Sun
uniform float uShift;           // 1: show gravity's colour shift
uniform float uNight;uniform vec3 uSunP; // real sky on, and where the real Sun is (AU)
float gz;bool gh;             // depth of this pixel, and whether it shows the ground
uniform float uD,uT;          // D = 1/k in perspective, and the clock
uniform ivec2 uShow;          // plants, traffic
uniform vec2 uGrid;           // how strongly the grid's lines and its squares are drawn
uniform vec2 uRg;             // how far trains and cars are drawn as solid objects; beyond that they are painted
uniform float uTr[2],uCa[4];  // phase of the timetable and of the two lanes, for both pattern origins
uniform vec2 uOff[68],uPos[2]; // pattern offsets and world position of: 0 the viewer, 1 where the centre sight line lands
uniform float uSl[2];
out vec4 outc;
//#common
const float P10[34]=float[34](1e0,1e1,1e2,1e3,1e4,1e5,1e6,1e7,1e8,1e9,1e10,1e11,1e12,1e13,1e14,1e15,1e16,1e17,1e18,1e19,1e20,1e21,1e22,1e23,1e24,1e25,1e26,1e27,1e28,1e29,1e30,1e31,1e32,1e33);
float hm(vec3 d){return max(length(d.xz),1e-4);}
float mx(vec2 v){return max(abs(v.x),abs(v.y));}
// falling light: a = start height + L in units of L, T = slope, then the two places where the circle crosses the ground
bool arcs(vec3 p,vec3 d,float L,out vec4 A){
  float e=p.y/L,a=1.+e,T=d.y/hm(d);A=vec4(0);if(a<=0.)return false;
  float w=e>1e6?1.:e*(e+2.)/(a*a),s=T*T+w;if(s<0.)return false;A=vec4(a,T,sqrt(s),w);return true;}
float up(vec4 A){return A.x*(A.y>0.?-A.w/(A.y+A.z):A.y-A.z);}
float dn(vec4 A){return A.x*(A.y>0.?A.y+A.z:A.w/max(A.z-A.y,1e-30));}
// low = the camera is under the ground, un = the hit is on the underside
// rel = give the falling hit relative to where the centre sight line lands, which keeps metres exact at light-years
bool land(vec3 p,vec3 d,vec3 Q,float lm,bool ball,float L,bool low,bool rel,out vec2 g,out float t,out bool un){
  g=vec2(0);t=0.;un=false;
  if(L>0.){
    un=low;float m=hm(d);vec4 A;if(!arcs(p,d,L,A))return false;
    t=L*(low?up(A):dn(A));
    if(t<lm*m)return false;
    if(!rel){g=p.xz+d.xz/m*t;return true;}
    vec4 O;if(!arcs(uS,uf,L,O))return false;
    float m0=hm(uf),T=A.y,T0=O.y,a0=O.x,q=max(A.x*A.z+O.x*O.z,1e-30);vec2 kq=uK*Q.xz;
    float dm=(2.*dot(uf.xz,kq)+dot(kq,kq))/(m+m0),dT=(uK*Q.y*m0-uf.y*dm)/(m*m0),da=uG*Q.y/L;
    float dt=L*(da*T+a0*dT+da*((a0+a0+da)/q)*(T*T+1.)+a0*(a0/q)*dT*(T+T0)),t0=L*dn(O);
    g=uG*Q.xz+d.xz/m*dt+(kq*m0-uf.xz*dm)/(m*m0)*t0;return true;}
  if(ball){
    if(abs(p.x)+abs(p.y)+abs(p.z)>1e18)return false;
    float a=dot(d,d),b=dot(p,d)+R*d.y,c=dot(p,p)+2.*R*p.y,s=b*b-a*c;
    if(s<0.)return false;s=sqrt(s);
    t=b<0.?c/(s-b):(-b-s)/a;
    if(t<lm){t=b<0.?(s-b)/a:c/min(-b-s,-1e-30);un=true;}
    if(t<lm)return false;
    vec3 P=p+t*d;float r=length(P.xz);g=r>0.?P.xz/r*R*atan(r,R+P.y):vec2(0);return true;}
  if(d.y==0.)return false;
  t=-p.y/d.y;un=d.y>0.;if(t<lm)return false;
  g=p.xz+t*d.xz;return true;
}
float strip(float x,float f,float a,float b){return clamp((x-a)/f+.5,0.,1.)-clamp((x-b)/f+.5,0.,1.);}
float line(float x,float f,float w){ // box-filtered line at every integer
  if(f>3.)return w;f=max(f,.001);x=fract(x+.5*w)+4.;float a=x-.5*f,b=x+.5*f;
  return (floor(b)*w+min(fract(b),w)-floor(a)*w-min(fract(a),w))/f;}
float wave(float x,float f){if(f>3.)return 0.;f=max(f,.004);x+=4.;return(abs(mod(x+.5*f,2.)-1.)-abs(mod(x-.5*f,2.)-1.))/f;}
vec3 paint(vec2 g,vec2 f,int r){
  vec2 w=g+uPos[r];f=max(f,vec2(1e-5));
  float sea=strip(w.x,f.x,80.,1e37);
  vec3 c=mix(vec3(.92,.48,.42),vec3(.06,.42,.47),sea),ln=mix(vec3(1.,.93,.87),vec3(.62,.88,.86),sea);
  if(uGrid.x>0.||uGrid.y>0.){ // the decades of the grid, skipped whole where none is drawn
    int k0=int(clamp(floor(log(min(f.x,f.y))/2.302585),0.,32.));
    for(int i=0;i<9;i++){
      int k=k0+i;if(k>33)break;float P=P10[k];
      vec2 u=mod((g+uOff[34*r+k])/P,2.),q=f/P;
      c*=1.+.035*uGrid.y*wave(u.x,q.x)*wave(u.y,q.y);
      float l=max(line(u.x,q.x,.012),line(u.y,q.y,.012));
      c=mix(c,ln,min(1.,uGrid.x*l*(k==0?.3:k==1?.55:.8)));}}
  float f0=max(f.x,f.y);
  if(mx(w)<6e4){
    if(uShow.x==1&&w.x<90.){
      float md=mix(meadow(w),.36*green(w),smoothstep(12.,90.,f0)),fo=forest(w),k=smoothstep(-5.-f0,5.+f0,fo);
      c=mix(c,c*vec3(.45,1.16,.70),md*.94);
      c=mix(c,mix(vec3(.33,.42,.26),vec3(.18,.38,.25),smoothstep(.8,6.,f0))*(.78+.44*vn(w*.085)),k*.96);}
    if(sea>0.&&f0<3.){float a=1.-smoothstep(.6,3.,f0),b=vn(w*.13+uT*.11);
      // Two trains of wind waves, each a few tens of degrees off the way the
      // wind goes, because the sea answers a wind with a spread of directions
      // rather than one. Each runs at sqrt(g/k), the speed a deep-water wave
      // of that size travels at, so a longer wave overtakes a shorter one.
      vec2 way=windWay(),side=vec2(-way.y,way.x);float sp=windSpeed(),sh=windShow(sp);
      vec2 k1=.901*normalize(way*.94+side*.34+1e-9),k2=1.154*normalize(way*.82-side*.57+1e-9);
      c*=1.+a*sh*(.045*sin(dot(w,k1)-sqrt(9.80665*.901)*uT+5.*b)+.035*sin(dot(w,k2)-sqrt(9.80665*1.154)*uT+4.*b));
      // The whitecaps drift with the wind, and a stronger wind leaves more of them.
      c+=a*.10*sea*sh*smoothstep(.93-.26*sh,.93,vn(w*vec2(.55,1.7)-uWind*vec2(.55,1.7)*uT));}}
  c=mix(c,vec3(1.,.86,.72),strip(w.x,f.x,74.,80.));
  if(mx(w)<6e4&&f0<30.)c=mix(c,vec3(.93,.98,.98),.8*strip(w.x,f.x,80.,81.+2.2*vn(vec2(w.y*.09,uT*.22))+.9*sin(uT*.55+w.y*.021)));
  if(uShow.y==1){ // coast road and the way to the dock
    float ap=strip(w.x,f.x,46.,74.)*strip(w.y,f.y,110.,174.);c=mix(c,vec3(.80,.74,.74),ap);
    c=mix(c,vec3(.37,.32,.43),max(strip(w.x,f.x,35.8,44.2),strip(w.x,f.x,44.,72.)*strip(w.y,f.y,136.6,143.4)));
    c=mix(c,vec3(.96,.93,.90),max(strip(w.x,f.x,36.1,36.25),strip(w.x,f.x,43.75,43.9)));
    c=mix(c,vec3(.98,.86,.45),strip(w.x,f.x,39.92,40.08)*line((g.y+uSl[r])/8.4,f.y/8.4,.45));}
  c=mix(c,vec3(.52,.32,.38),strip(w.x,f.x,-7.7,-4.3));
  float bed=strip(w.x,f.x,-7.25,-4.75);
  c=mix(c,vec3(.31,.18,.27),bed*line((g.y+uSl[r])/.7,f.y/.7,.36));
  c=mix(c,vec3(.97,.93,.93),max(strip(w.x,f.x,-6.79,-6.71),strip(w.x,f.x,-5.29,-5.21)));
  float sq=strip(w.x,f.x,-1.,9.)*strip(w.y,f.y,13.,23.),in2=strip(w.x,f.x,.0,8.)*strip(w.y,f.y,14.,22.);
  c=mix(c,vec3(1.,.97,.93),sq);c=mix(c,vec3(.98,.80,.36),in2);
  if(uShow.y==1&&abs(w.x)<1e4){ // every train and car too far to model: endless rows, painted from above
    float x=(g.y+uTr[r])/900.,z=g.y-(x-floor(x+.5))*900.;
    if(r==1||abs(z)>uRg.x)c=mix(c,mix(vec3(.74,.74,.80),vec3(.88,.27,.25),.35),strip(w.x,f.x,-7.45,-4.55)*line(x,f.y/900.,182./900.));
    for(int i=0;i<2;i++){float y=(g.y+uCa[2*r+i])/70.,b=floor(y),q=(y-b)*70.;if(r==0&&abs(g.y-q)<uRg.y)continue;
      int n=(int(b)+32768)&4095,s=i==0?3:4;float o=h21(ivec2(n,s)),at=8.+46.*h21(ivec2(n,s+20)),v=f.y>70.?.72*4.4/70.:step(.28,o)*strip(q,f.y,at-2.2,at+2.2);
      float h=h21(ivec2(n,s+40));c=mix(c,h<.3?vec3(.88,.27,.25):h<.6?vec3(.96,.95,.95):vec3(.24,.30,.52),v*strip(w.x,f.x,i==0?41.2:37.,i==0?43.:38.8));}}
  return c;
}
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
vec3 sky(vec3 n,float px,float h,bool ball,bool flat1){
  vec3 c=mix(vec3(.13,.12,.29),vec3(.05,.04,.14),clamp(abs(n.y)*1.4,0.,1.));
  if(!flat1){vec3 q=n*60.,i=floor(q);float r=hash(i);
    if(uBack.x==1&&r>.86){vec3 s=normalize(i+.2+.6*vec3(hash(i+3.),hash(i+7.),hash(i+11.)));c+=vec3(.95,.9,.85)*(r-.8)*5.*smoothstep(px*1.6+2e-4,0.,length(n-s));}
    if(uBack.y==1)c=mix(c,vec3(1.,.95,.82),smoothstep(.0002,0.,1.-dot(n,normalize(SUN)))) ;}
  if(uAir>0.&&h>=0.){float t;
    if(ball&&n.y<0.){float q=(R+h)*sqrt(max(0.,1.-n.y*n.y))-R;t=uAir*exp(-max(q,0.)/HA)*sqrt(6.283*R*HA);}
    else t=uAir*exp(-h/HA)*HA/max(n.y,ball?.03:1e-4);
    c=mix(c,airc(n.y),1.-exp(-t*5.));}
  return c;
}
vec3 shade(vec3 p,vec3 d,vec3 Q,vec3 px,vec3 dx,vec3 Qx,vec3 py,vec3 dy,vec3 Qy,float lm,bool ball,float L,bool par,float he,float ang,float pxw,bool far){
  vec2 g,ga,a,b;float t,s;vec3 c;float len=length(d);
  bool low=he<0.,un,u2,rel=false;
  bool hg=land(p,d,Q,lm,ball,L,low,false,g,t,un);ga=g;
  if(hg&&far&&L>0.){land(p,d,Q,lm,ball,L,low,true,a,s,u2);if(mx(a)<mx(g)){rel=true;g=a;}}
  float lo=lm;
  if(L>0.){ // a falling sight line only counts from where it rises out of the ground
    vec4 A;lo=lm*hm(d);if(arcs(p,d,L,A))lo=max(lo,L*up(A));}
  gh=hg;gz=hg?zm(L>0.?t:t+uD):1.;
  if(!hg){
    if(L>0.)return vec3(.045,.03,.085);
    if(par&&d.y==0.&&!ball&&abs(p.y)<pxw)return vec3(.92,.48,.42);
    return sky(d/len,ang,he,ball,par);}
  {
    vec2 f=vec2(0);
    f+=land(px,dx,Qx,lm,ball,L,low,rel,a,s,u2)?abs(a-g):abs(g)+1.;
    f+=land(py,dy,Qy,lm,ball,L,low,rel,b,s,u2)?abs(b-g):abs(g)+1.;
    c=paint(g,f,rel?1:0);
    if(un)c=c*vec3(.54,.40,.62)+vec3(.02,.01,.04);
    if(uNight>0.&&!ball&&!un){ // real sunlight fades with distance, so ground light-years away lies in the dark
      vec3 w=vec3(ga.x,0,ga.y)*6.6846e-12-uSunP;c*=mix(vec3(.36,.31,.48),vec3(1),min(1.12,pow(max(dot(w,w),1e-4),-.52)));}
    if(ball&&he>1e5&&!un){vec3 P=p+t*d;float mu=max(0.,-dot(d/len,normalize(P+vec3(0,R,0))));c*=mix(1.,.45+.55*sqrt(mu),smoothstep(1e5,4e6,he));}
  }
  if(uShift>0.&&L>0.)c=shifted(c,1./(1.+p.y/L));
  if(uAir>0.&&!low&&!un){
    float q=he/HA,av=q<1e-3?1.:(1.-exp(-q))/q,T;
    if(L>0.)T=min((t-lo)*av,2.*HA/max(abs(d.y/len),1e-5));
    else if(par)T=HA/max(abs(d.y/len),1e-3);
    else T=(t-lm)*len*av;
    c=mix(airc(0.),c,exp(-uAir*T));}
  return c;
}
void main(){
  vec2 fc=gl_FragCoord.xy-uPane.xy;vec3 acc=vec3(0);float zz=1.,lm=uK>0.?-1./uK:-1e30,he=uEye.y,al=1.;
  bool ball=uBall==1,par=uK==0.;
  if(uMode==1){ // the sphere of directions around the eye, seen from behind and above, near half cut away
    vec2 uv=(fc/uPane.w*2.-1.)*1.03;float r=length(uv),e=2.06/uPane.w;
    if(r>1.03)discard;
    vec3 F=normalize(vec3(uf.x,0,uf.z)-vec3(uu.x,0,uu.z)*uf.y),Rr=ur,V=normalize(F*.9+vec3(0,.42*clamp(uf.y*3.-.5,-1.,1.),0)),U=normalize(cross(V,Rr));if(U.y<0.)U=-U;
    #define DIR(q) (Rr*(q).x+U*(q).y+V*sqrt(max(0.,1.-dot(q,q))))
    vec2 u1=uv*min(1.,.999/max(r,1e-3));vec3 d=DIR(u1);
    vec3 c=shade(uEye,d,vec3(0),uEye,DIR(u1-vec2(sign(uv.x)*e,0)),vec3(0),uEye,DIR(u1-vec2(0,sign(uv.y)*e)),vec3(0),0.,ball,uL,false,he,e,e,false);
    float z=dot(d,uf),tx=uHalf*uK*uPane.z,ty=uHalf*uK;
    float m=z>0.?max(abs(dot(d,ur))/z-tx,abs(dot(d,uu))/z-ty):1.;
    c=mix(c*vec3(.50,.44,.58),c,smoothstep(e*.7,-e*.7,m));
    if(z>0.)c=mix(c,vec3(1.),smoothstep(e*1.6,e*.6,abs(m)));
    c=mix(c,vec3(1.),smoothstep(e*1.5,e*.5,abs(d.y))*.8);
    float dot1=length(d-uf);c=mix(c,vec3(1.),smoothstep(.05+e,.05,dot1)*smoothstep(.08,.02,ty));
    c=mix(c,vec3(1.),smoothstep(1.-2.5*e,1.-e,r));
    al=smoothstep(1.+e,1.-e,r);outc=vec4(c*al,al);gl_FragDepth=ball&&gh?0.:1.;return;}
  float e=2./uPane.w,za=0.;int N=uAA;bool every=true;
  if(N==1){ // one sample is enough except where ground meets sky
    int k=0;for(int i=0;i<5;i++){vec2 uv=(fc-.5*uPane.zw+vec2(i==1?1:i==2?-1:0,i==3?1:i==4?-1:0))*e;vec3 Q=uHalf*(uv.x*ur+uv.y*uu),p=uF+Q,d=uf+uK*Q;float l=lm,t;vec2 g;bool u;if(par&&uf.y==0.)d.y=0.;if(uL>0.){p=uS+uG*Q;l=uLm;}
      if(land(p,d,Q,l,ball,uL,(uL>0.?uS.y:he)<0.,false,g,t,u))k++;}
    if(k>0&&k<5)N=4;}
  for(int i=0;i<N;i++){
    vec2 j=N==1?vec2(0):vec2(i==0?-.125:i==1?.375:i==2?.125:-.375,i==0?-.375:i==1?-.125:i==2?.375:.125);
    vec2 uv=(fc+j-.5*uPane.zw)*e;
    vec3 Q=uHalf*(uv.x*ur+uv.y*uu),ax=uHalf*e*ur,ay=uHalf*e*uu;
    vec3 p=uF+Q,d=uf+uK*Q,sx=ax,sy=ay;float l=lm;
    if(par&&uf.y==0.)d.y=0.;
    if(uL>0.){p=uS+uG*Q;sx=uG*ax;sy=uG*ay;l=uLm;}
    acc+=shade(p,d,Q,p+sx,d+uK*ax,Q+ax,p+sy,d+uK*ay,Q+ay,l,ball,uL,par,uL>0.?uS.y:he,e*uHalf*uK,uHalf*e,uRef==1);zz=min(zz,gz);za+=gz;every=every&&gh;}
  gl_FragDepth=every?za/float(N):zz;
  outc=vec4(acc/float(N),1.);
}
