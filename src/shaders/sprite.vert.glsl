#version 300 es
// one square per star, planet or galaxy, already placed by the script
layout(location=0) in vec4 a;layout(location=1) in vec4 b;layout(location=2) in vec4 c;layout(location=3) in float d; // x, y, radius px, kind | colour | extras | depth
uniform vec2 uSize;out vec2 q;flat out vec4 col,ex;flat out float rad;flat out int kind;
void main(){q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;col=b;ex=c;rad=a.z;kind=int(a.w+.5);gl_Position=vec4(a.xy+q*a.z*2./uSize,d,1);}
