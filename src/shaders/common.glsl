const float R=6371000.,HA=8400.;
const vec3 SUN=vec3(-.72,.42,-.552);
float h21(ivec2 p){uint n=uint(p.x)*374761393u+uint(p.y)*668265263u;n=(n^(n>>13))*1274126177u;n^=n>>16;return float(n)*2.3283064e-10;}
float vn(vec2 x){ivec2 i=ivec2(floor(x));vec2 f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+ivec2(1,0)),f.x),mix(h21(i+ivec2(0,1)),h21(i+ivec2(1,1)),f.x),f.y);}
// metres inside the forest: inland, out of the salt wind
float forest(vec2 w){vec2 q=abs(w-vec2(-540.,640.))-vec2(320.,470.);return 90.+(vn(w*.012)-.5)*110.+(vn(w*.05)-.5)*26.-length(max(q,0.))-min(max(q.x,q.y),0.);}
float green(vec2 w){return smoothstep(73.,64.,w.x)*smoothstep(-1700.,-1200.,w.x)*smoothstep(3000.,2300.,abs(w.y));}
float meadow(vec2 w){ // grassland in patches, kept off the track, the road, the dock and the painted square
  float n=vn(w*.017+7.)*.64+vn(w*.063)*.26+vn(w*.21)*.10+.16*smoothstep(-130.,0.,forest(w));
  vec2 q=abs(w-vec2(4.,18.))-5.,a=abs(w-vec2(60.,142.))-vec2(14.,32.);
  return smoothstep(.49,.57,n)*green(w)*smoothstep(.6,2.5,max(q.x,q.y))*smoothstep(3.1,4.2,abs(w.x+6.))*smoothstep(4.9,6.,abs(w.x-40.))*smoothstep(0.,2.,max(a.x,a.y));}
// The wind, in metres a second east and north. Everything that moves with it reads this one value.
uniform vec2 uWind;
// The speed the wind blows at, and the way it blows, which is the zero vector where it is still.
float windSpeed(){return length(uWind);}
vec2 windWay(){float s=windSpeed();return s>1e-4?uWind/s:vec2(0);}
// How strongly the wind shows against how it shows in a gentle breeze, which is 4.4 m/s.
// It grows with the speed and runs out, because a plant already flat cannot bend further
// and a wave steep enough to break stops growing taller.
float windShow(float s){return 2.2*s/(s+5.5);}
vec3 airc(float y){return mix(vec3(1.,.90,.83),vec3(.27,.58,.80),pow(clamp(y,0.,1.),.55));}
// depth buffer value for a distance in metres, up to 10^27: the bits of a float, read as an integer, grow like its logarithm,
// and unlike log2() they never lose the order of two nearby distances
float zm(float t){return .5+.5*sign(t)*min(1.,float(floatBitsToInt(1.+abs(t))-1065353216)/754974720.);}
// Gravity's colour shift: light seen at wavelength w left at w*k (k > 1 bluer, k < 1 redder).
// The paint is lit by sunlight, a 5800 K glow, which a shift turns into a glow of 5800 K * k. Exact per channel;
// only the overall brightness is compressed, as an eye would adapt.
vec3 shifted(vec3 c,float k){
  if(abs(k-1.)<5e-4)return c;
  c=pow(max(c,0.),vec3(2.2));vec3 w=vec3(.610,.545,.465),v=w*k,x=2.4807/w;
  c=mix(mix(c.bbb,c.ggg,clamp((v-.465)/.08,0.,1.)),c.rrr,clamp((v-.545)/.065,0.,1.));
  vec3 e=x-x/k+log((1.-exp(-x))/(1.-exp(-x/k)));
  c*=exp(e-e.g+(k<1.?.3:.05)*e.g);c/=max(1.,max(c.r,max(c.g,c.b)));
  return pow(c,vec3(1./2.2));}
