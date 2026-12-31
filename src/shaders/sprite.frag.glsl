#version 300 es
precision highp float;in vec2 q;flat in vec4 col,ex;flat in float rad;flat in int kind;out vec4 o;
void main(){
  float r=length(q),e=1.5/rad,a;vec3 c=col.rgb;
  if(kind==0){a=smoothstep(1.,.15,r);a*=a;c=mix(c,vec3(1),smoothstep(.35,0.,r)*.6);}                 // star
  else if(kind==1){vec2 w=vec2(q.x*ex.x+q.y*ex.y,(q.y*ex.x-q.x*ex.y)/ex.z);r=length(w);a=exp(-r*3.2)*smoothstep(1.,.6,r)*1.4;c=mix(c,vec3(1.,.93,.82),exp(-r*7.));} // galaxy
  else if(kind==2){a=smoothstep(1.,1.-e,r);c*=.05+.95*smoothstep(-.06,.35,dot(vec3(q,sqrt(max(0.,1.-r*r))),ex.xyz));}   // lit ball
  else if(kind==3){float d=ex.x;c=mix(c,vec3(1),.65);a=max(smoothstep(d+e,d-e,r),.75*pow(max(0.,1.-r),2.5));}             // Sun with glare
  else{vec2 w=vec2(q.x*ex.x+q.y*ex.y,q.y*ex.x-q.x*ex.y)*2.4;float b=length(w),h=length(vec2(w.x,w.y/max(ex.z,.02))),k=e*2.4; // Saturn: rings 1.24 to 2.27 radii
    float ball=smoothstep(1.,1.-k,b),ring=smoothstep(1.24-k,1.24+k,h)*smoothstep(2.27+k,2.27-k,h)*(1.-.75*smoothstep(.05+k,.0,abs(h-1.99)));
    if(b<1.&&w.y*ex.w>0.)ring=0.;a=max(ball,ring*.85);c*=ring>0.?.82+.18*sin(h*9.):1.-.12*sin(w.y*9.);}
  a=clamp(a,0.,1.)*col.a;if(a<.004)discard;o=vec4(c*a,a);
}
