// Shared shader code. Everything in the city is lit by the same few rules, so the street, the walls and the cranes agree with each other.
import * as THREE from 'three';
export const NL = 14; // moving lights: work lamps, alarms, machines
const v4 = n => Array.from({ length: n }, () => new THREE.Vector4());
export const U = {
  uT: { value: 0 }, uState: { value: null }, uCells: { value: null }, uPL: { value: v4(NL) }, uPC: { value: v4(NL) }, uMirror: { value: 0 }, uMoon: { value: new THREE.Vector3(-0.45, 0.62, -0.5).normalize() },
  uFog: { value: new THREE.Color(0.030, 0.041, 0.058) }, uFogK: { value: 0.00115 }, uGlow: { value: 0 }, uPick: { value: -1 }, uDim: { value: 0 },
};
export const COMMON = /* glsl */`
precision highp float; precision highp int;
uniform float uT, uMirror, uFogK, uGlow, uDim; uniform vec4 uPL[${NL}]; uniform vec4 uPC[${NL}]; uniform vec3 uMoon, uFog; uniform sampler2D uCells; uniform highp sampler2D uState;
float h1(float n){return fract(sin(n)*43758.5453);} float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);} float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.03+7.1)*.25+vn(p*4.01+3.3)*.125+vn(p*8.1+1.7)*.0625;}
vec4 cellAt(vec2 c){return texelFetch(uCells,ivec2(clamp(c+64.,0.,127.)),0);} // r: paved, g: lamps on, a: through road
vec2 cellOf(vec2 p){return floor(p/72.+.5);}
vec3 sky(vec3 d){float y=max(d.y,0.);vec3 c=mix(vec3(.036,.055,.088),vec3(.007,.012,.027),pow(y,.45));c+=vec3(.070,.044,.022)*(.22+.5*uGlow)*exp(-y*11.);float m=max(dot(d,uMoon),0.);c+=vec3(.42,.5,.62)*(pow(m,90.)*.11+pow(m,9.)*.016);return c;}
// street lamps stand 14 m either side of the middle of each block edge; by symmetry one corner of the block is enough
const vec3 LAMP=vec3(1.,.74,.45);
float pool(vec2 q,vec2 l,float y){float h=7.6-y,d=dot(q-l,q-l);return 1150./pow(h*h+d+9.,1.5);}
vec3 lamps(vec3 p){vec2 c=cellOf(p.xz),q=p.xz-c*72.,s=sign(q+1e-4);vec4 a=cellAt(c);q=abs(q);bool sw=q.y>q.x;if(sw)q=q.yx;vec4 b=cellAt(c+(sw?vec2(0,s.y):vec2(s.x,0)));float y=min(p.y,7.);float k=(pool(q,vec2(28.4,14.),y)+pool(q.yx,vec2(28.4,14.),y))*a.g*a.r+pool(q,vec2(43.6,14.),y)*b.g*b.r;return LAMP*k*(p.y>7.?exp(-(p.y-7.)*.16):1.);}
vec3 moving(vec3 p,vec3 n){vec3 c=vec3(0);for(int i=0;i<${NL};i++){vec4 l=uPL[i];if(l.w<=0.)continue;vec3 d=l.xyz-p;float r2=dot(d,d),k=l.w*l.w;if(r2>k)continue;float f=1.-r2/k;f*=f;d/=sqrt(r2+.01);float w=max(dot(n,d)*.75+.25,0.);if(uPC[i].w!=0.){float a=uPC[i].w+uT*5.4;vec2 b=vec2(cos(a),sin(a));w*=pow(abs(dot(normalize(d.xz+1e-4),b)),10.)*2.6+.12;}c+=uPC[i].rgb*f*w*90./(r2+90.);}return c;}
vec3 ambient(vec3 n){return mix(vec3(.016,.018,.021)+vec3(.028,.021,.014)*uGlow,vec3(.034,.044,.062),n.y*.5+.5)+vec3(.15,.185,.245)*max(dot(n,uMoon),0.);}
vec3 fog(vec3 c,vec3 p){vec3 d=p-cameraPosition;float l=length(d);d/=l;float f=1.-exp(-pow(l*uFogK,1.35)-l*.00022*exp(-max(p.y,0.)*.03));return mix(c,sky(normalize(vec3(d.x,max(d.y,.012),d.z)))*.95,f);}
`;
export const CLIP = 'if(uMirror>.5&&vW.y<0.02)discard;';
export const mat = (vs, fs, o = {}) => { const { uniforms = {}, ...rest } = o; const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: COMMON + vs, fragmentShader: COMMON + 'layout(location=0) out highp vec4 oC;\n' + fs, uniforms: { ...U, ...uniforms }, ...rest }); for (const k in U) m.uniforms[k] = U[k]; return m; };
// One plain material for everything that is not a facade or the ground: painted, lit by the city, with parts that glow.
export const solid = (o = {}) => mat(`
in vec3 color; in float glow; ${o.vsHead || ''} out vec3 vW,vN,vC; out float vG;
void main(){vec3 p=position,n=normal;vC=color;vG=glow;mat4 m=mat4(1.);
#ifdef USE_INSTANCING
m=instanceMatrix;
#endif
${o.vs || ''}
vec4 w=modelMatrix*m*vec4(p,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*mat3(m)*n);${o.vsEnd || ''}gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`, `
in vec3 vW,vN,vC; in float vG;
void main(){${CLIP}vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 l=ambient(n)+lamps(vW)*(.35+.4*max(n.y,0.)+.25*abs(n.x+n.z))*.8+moving(vW,n);vec3 v=normalize(cameraPosition-vW),r=reflect(-v,n);float f=.04+.5*pow(1.-max(dot(n,v),0.),4.);vec3 c=vC*l+sky(r)*f*${(o.gloss ?? 0.5).toFixed(2)};c+=vC*vG;oC=vec4(fog(c,vW),1.);}`, o.m || {});
// Collects boxes, rods and drums into one geometry with colours and glow.
export class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; this.x = []; this.extra = 0; }
  add(geo, color, glow = 0) { const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(color), n = g.attributes.position.count; this.p.push(...g.attributes.position.array); this.n.push(...g.attributes.normal.array); for (let i = 0; i < n; i++) { this.c.push(c.r, c.g, c.b); this.g.push(glow); this.x.push(this.extra); } return this; }
  box(x, y, z, w, h, d, color, glow = 0, rx = 0, ry = 0, rz = 0) { const g = new THREE.BoxGeometry(w, h, d); if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); return this.add(g.translate(x, y, z), color, glow); }
  rod(a, b, t, color, glow = 0) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(), g = new THREE.BoxGeometry(t, l, t); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(...A.add(B).multiplyScalar(0.5).toArray()); return this.add(g, color, glow); }
  drum(x, y, z, r0, r1, h, color, glow = 0, axis = 'y', seg = 14) { const g = new THREE.CylinderGeometry(r1, r0, h, seg); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return this.add(g.translate(x, y, z), color, glow); }
  build() { const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('glow', this.g, 1); if (this.x.some(Boolean)) f('part', this.x, 1); return g; }
}
