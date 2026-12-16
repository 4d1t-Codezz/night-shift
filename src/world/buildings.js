// Every building in one draw call. Heights and lights come from a small state texture, so growing a tower costs four numbers a frame.
import * as THREE from 'three'; import { mat, U, CLIP, solid, Shape } from './glsl.js'; import { hash } from '../rules.js';
export const MAX = 4096, TW = 256;
// A plan outline with corner points: plain or with cut corners. Each wall knows both its ends, so windows are laid out in real metres.
function prism(cut) {
  const o = cut ? [[0.5, -0.5 + cut], [0.5, 0.5 - cut], [0.5 - cut, 0.5], [-0.5 + cut, 0.5], [-0.5, 0.5 - cut], [-0.5, -0.5 + cut], [-0.5 + cut, -0.5], [0.5 - cut, -0.5]] : [[0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [-0.5, -0.5]], p = [], a = [], b = [], u = [];
  for (let i = 0; i < o.length; i++) { const A = o[i], B = o[(i + 1) % o.length]; for (const [e, y] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { const q = e ? B : A; p.push(q[0], y, q[1]); a.push(...A); b.push(...B); u.push(e); } }
  for (let i = 1; i < o.length - 1; i++) for (const q of [o[0], o[i + 1], o[i]]) { p.push(q[0], 1, q[1]); a.push(0, 0); b.push(0, 0); u.push(-1); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('e0', new THREE.Float32BufferAttribute(a, 2)); g.setAttribute('e1', new THREE.Float32BufferAttribute(b, 2)); g.setAttribute('e', new THREE.Float32BufferAttribute(u, 1)); return g;
}
const VS = `
in vec2 e0,e1; in float e; in vec4 iA,iB; in vec3 iC; out vec3 vW,vN; flat out vec4 vS,vS2,vM; out vec2 vU; flat out int vId;
void main(){int id=int(iB.x);ivec2 t=ivec2(id%${TW},(id/${TW})*2);vS=texelFetch(uState,t,0);vS2=texelFetch(uState,t+ivec2(0,1),0);vId=id;
float y0=iC.x,y1=min(vS.x,iC.y);vec3 p=vec3(position.x*iA.z,y0+position.y*max(y1-y0,0.),position.z*iA.w);if(vS.x<=y0+.01)p=vec3(0,-5,0);
vec2 a=e0*iA.zw,b=e1*iA.zw;float L=length(b-a);vU=vec2(e*L,L);vN=e<0.?vec3(0,1,0):normalize(vec3(b.y-a.y,0.,a.x-b.x));vM=vec4(iB.yzw,iC.z);
p.x+=iA.x;p.z+=iA.y;vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const FS = `
in vec3 vW,vN; flat in vec4 vS,vS2,vM; in vec2 vU; flat in int vId; uniform float uPick;
// looks through a window into a small box room: which wall does the eye ray hit, and how is it lit?
vec3 room(vec2 q,vec2 sz,float dep,vec3 d,float s,vec3 tint){vec3 o=vec3(q,0.),inv=1./(abs(d)+1e-4);vec3 t=vec3((d.x>0.?sz.x-o.x:o.x)*inv.x,(d.y>0.?sz.y-o.y:o.y)*inv.y,dep*inv.z);float m=min(t.x,min(t.y,t.z));vec3 h=o+d*m;float k=1.-h.z/dep*.55;vec3 c;
if(m==t.y&&d.y>0.){vec2 g=abs(fract(vec2(h.x/sz.x*2.,h.z/2.5))-.5);c=tint*(.5+2.2*step(g.x,.2)*step(g.y,.34));}else if(m==t.y)c=tint*vec3(.24,.2,.17)*k;else if(m==t.z){float sh=step(.45,h1(floor(h.x*1.1)+s*91.))*step(h.y,1.2+1.1*h1(floor(h.x*1.1)+s*17.));c=tint*mix(.62,.16,sh)*(.7+.4*h.y/sz.y);}else c=tint*(.44*k+.1)*(.6+.4*h.y/sz.y);return c;}
void main(){${CLIP}
float H=vS.x,lit=vS.z,alarm=vS.w,busy=vS2.x,seed=vM.x,style=vM.y;vec3 n=normalize(vN),V=cameraPosition-vW;float dist=length(V);V/=dist;vec3 R=reflect(-V,n);
vec3 base,c=vec3(0);float gl=0.;vec3 em=vec3(0);float y=vW.y;
vec3 light=ambient(n)+lamps(vW+n*.5)*(.5+.3*abs(n.z))*.85+moving(vW,n);
if(n.y>.5){ // roof
 vec2 q=vW.xz;base=vec3(.10,.10,.105)*(.7+.5*vn(q*.8+seed*40.));if(busy>.02){vec2 g=abs(fract(q*.8)-.5);base=mix(base,vec3(.20,.17,.15)+.14*step(.43,max(g.x,g.y)),busy);}
 c=base*light+sky(R)*(.03+.22*pow(1.-max(V.y,0.),4.))*(1.-busy);
}else{
 float fl=floor(y/3.6),fy=y-fl*3.6,bw=style<.5?1.55:style<1.5?3.1:style<2.5?3.3:style<3.5?1.15:style<4.5?3.6:6.2,nb=max(1.,floor(vU.y/bw)),pad=(vU.y-nb*bw)*.5,u=vU.x-pad,bay=floor(u/bw),bx=u-bay*bw;bool off=bay<0.||bay>=nb;
 vec4 w;vec3 wall;float per=1.; // window: left,right,bottom,top. per: bays that share a room
 if(style<.5){w=vec4(.05,bw-.05,.55,3.5);wall=mix(vec3(.075,.085,.095),vec3(.10,.095,.085),seed);per=3.;}
 else if(style<1.5){w=vec4(.75,2.35,.95,2.95);vec3 a=seed<.35?vec3(.27,.12,.085):seed<.7?vec3(.30,.25,.19):vec3(.21,.20,.195);float br=.86+.14*step(.12,fract(y*4.))*step(.06,fract(u*2.+.5*floor(y*4.)));br=mix(br,.95,smoothstep(50.,110.,dist));wall=a*br*(.85+.25*vn(vec2(u,y)*.35+seed*9.));}
 else if(style<2.5){w=vec4(-.01,bw+.01,1.05,2.85);wall=mix(vec3(.30,.295,.28),vec3(.24,.25,.26),seed)*(.82+.25*vn(vec2(u*.5,y*.12)+seed*30.));}
 else if(style<3.5){w=vec4(.24,bw,.3,3.35);wall=mix(vec3(.20,.17,.13),vec3(.16,.17,.18),seed);per=4.;}
 else if(style<4.5){w=vec4(.5,3.1,1.5,2.7);wall=mix(vec3(.30,.31,.30),vec3(.16,.21,.22),step(.5,seed))*(.8+.2*abs(fract(u*2.)-.5)*2.);}
 else{w=vec4(.8,5.4,2.5,3.2);wall=mix(vec3(.22,.24,.25),vec3(.26,.24,.21),seed)*(.78+.3*abs(fract(u*1.6)-.5)*2.);if(fl<2.)w=vec4(9.,9.,9.,9.);}
 bool shop=fl<1.&&style<4.;if(shop){w=vec4(.18,bw-.18,.35,3.05);}
 float aa=fwidth(u)+.002,ay=fwidth(y)+.002,inx=smoothstep(w.x-aa,w.x+aa,bx)*(1.-smoothstep(w.y-aa,w.y+aa,bx)),iny=smoothstep(w.z-ay,w.z+ay,fy)*(1.-smoothstep(w.w-ay,w.w+ay,fy)),win=off?0.:inx*iny;
 float cover=clamp((w.y-w.x)/bw,0.,1.)*clamp((w.w-w.z)/3.6,0.,1.),far=smoothstep(.28,.75,max(aa/bw*2.,ay/3.6*2.));win=mix(win,off?0.:cover,far);
 if(y>H-1.2&&busy<.02)win=0.; // parapet
 float rm=floor(bay/per),face=floor(dot(n.xz,vec2(3.1,7.7))+20.5),r=h3(vec3(rm+face*31.,fl,float(vId)*.37)),r2=h3(vec3(rm+7.,fl*3.+face,seed*77.));
 float fs=h3(vec3(fl,face*0.,seed*50.)),want=(style>4.5?.5:.18+.5*fs*fs)+(shop?.5:0.);float on=step(r,want)*smoothstep(r2*.8,r2*.8+.2,lit);
 on=mix(on,min(want,.9)*lit*.9,far*.8);
 vec3 warm=mix(mix(vec3(1.,.66,.36),vec3(1.,.82,.6),r2),vec3(.82,.92,1.),step(.82,h1(r*97.)));if(shop)warm=mix(vec3(1.,.8,.55),vec3(1.,.93,.82),r2);
 vec3 T=normalize(cross(vec3(0,1,0),n)),d=vec3(-dot(V,T),-V.y,dot(V,n));vec3 in3=warm*.5;
 if(uMirror<.5&&dist<420.&&far<.98)in3=mix(room(vec2(mod(bay,per)*bw+bx,fy),vec2(bw*per,3.6),shop?7.:4.5,vec3(d.x,d.y,max(d.z,.05)),r2,warm),warm*.5,smoothstep(220.,420.,dist));
 float blind=step(.72,h1(r*31.+2.));in3*=mix(1.,step(fy,w.z+(w.w-w.z)*(1.-.7*h1(r*7.))),blind*(1.-far)*.8);
 // site bulbs: before the first commit a building has no power, only the crew's own lamps
 float bulb=(1.-lit)*busy*step(.7,h3(vec3(bay,fl,seed*9.)))*exp(-dot(vec2(bx-bw*.5,fy-2.7),vec2(bx-bw*.5,fy-2.7))*9.);
 // someone inside with a torch
 float tor=vS2.z*exp(-pow((y-vS2.y)*.42,2.))*(.35+.65*pow(max(0.,sin(u*.33+uT*1.9+seed*9.)),3.));
 float fr=.05+.95*pow(1.-max(dot(n,V),0.),5.);vec3 gR=sky(R)*1.5+vec3(.02,.014,.008)*uGlow*(1.-smoothstep(0.,.25,R.y));
 vec3 glass=vec3(.010,.013,.016)*light*3.+gR*(fr*.9+.12)+in3*on*(shop?1.0:1.25)+vec3(1.,.86,.62)*tor*1.7+vec3(1.,.72,.4)*bulb*2.2;
 float edge=style>.4&&style<2.6&&!shop?smoothstep(.0,.22,fy-w.w+.22)*inx*iny*.55:0.;glass*=1.-edge;
 float slab=(1.-smoothstep(.10,.16,abs(fy-.12)));if(style<.5||style>2.5&&style<3.5)wall*=1.+.5*slab;
 float grime=.72+.28*smoothstep(0.,10.,y);c=mix(wall*light*grime+sky(R)*.02,glass,win);
 if(shop&&lit>.01){c+=warm*.22*lit*win*step(r,want);c+=LAMP*.10*lit*(1.-smoothstep(0.,.5,abs(fy-3.3)))*(1.-win);}
 // fresh concrete on the newest floors
 float nw=busy*smoothstep(H-11.,H-3.,y);vec3 raw=vec3(.27,.26,.245)*(.8+.3*vn(vec2(u,y)*1.3));c=mix(c,raw*light+vec3(1.,.7,.4)*bulb*1.6,nw*(.55+.45*(1.-win)));
 c+=vec3(.5,.02,.01)*alarm*(.10+.12*win)*(.6+.4*sin(uT*9.));
}
if(uPick>-.5){float p=abs(float(vId)-uPick)<.5?1.:0.;if(n.y<.5)c+=vec3(.75,.85,.25)*p*(.035+.5*(1.-smoothstep(0.,.5,min(min(vU.x,vU.y-vU.x),H-y))));}
c*=1.-uDim*(vS2.w);oC=vec4(fog(c,vW),1.);}`;
export class Buildings {
  constructor(scene) {
    this.data = new Float32Array(TW * 32 * 4); this.tex = new THREE.DataTexture(this.data, TW, 32, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; U.uState.value = this.tex; this.n = 0; this.mat = mat(VS, FS, { uniforms: { uPick: U.uPick } });
    this.sets = [prism(0), prism(0.16)].map(g => { const cap = MAX * 3, a = {}; for (const [k, s] of [['iA', 4], ['iB', 4], ['iC', 3]]) { a[k] = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); g.setAttribute(k, a[k]); } g.instanceCount = 0; const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; scene.add(m); return { g, a, n: 0 }; });
    // roof gear rides on the state texture too
    const vs = { vsHead: 'in vec4 iP; in float iT;', vs: `int id=int(iP.w);ivec2 t=ivec2(id%${TW},(id/${TW})*2);vec4 s=texelFetch(uState,t,0);vec4 s2=texelFetch(uState,t+ivec2(0,1),0);float k=s.x>iT?1.-clamp(s2.x*3.,0.,1.):0.;p*=k;`, vsEnd: 'vW+=vec3(iP.x,iP.y+s.x,iP.z);' };
    const ac = new Shape().box(0, 0.8, 0, 2.6, 1.6, 2, '#7b8083').box(0, 1.65, 0, 1.7, 0.12, 1.7, '#2b2e30').build(), core = new Shape().box(0, 1.7, 0, 4.6, 3.4, 4, '#57595b').box(0, 3.5, 0, 5, 0.2, 4.4, '#3d3f40').box(2.35, 1.1, 0, 0.08, 2, 1, '#ffd9a0', 0.9).build(), tank = new Shape().drum(0, 3.4, 0, 1.5, 1.5, 2.6, '#5d4430').drum(0, 5.1, 0, 1.6, 0.1, 0.9, '#3a2c22').rod([-1, 0, -1], [-1, 2.2, -1], 0.16, '#333').rod([1, 0, -1], [1, 2.2, -1], 0.16, '#333').rod([-1, 0, 1], [-1, 2.2, 1], 0.16, '#333').rod([1, 0, 1], [1, 2.2, 1], 0.16, '#333').build();
    const mast = new Shape(); for (let i = 0; i < 4; i++) { const y = i * 2.6; mast.rod([-0.35, y, 0], [0.35, y + 2.6, 0], 0.07, '#8a8d8f').rod([0.35, y, 0], [-0.35, y + 2.6, 0], 0.07, '#8a8d8f'); } mast.rod([-0.35, 0, 0], [-0.35, 10.4, 0], 0.12, '#9a9d9f').rod([0.35, 0, 0], [0.35, 10.4, 0], 0.12, '#9a9d9f').box(0, 10.7, 0, 0.45, 0.45, 0.45, '#ff2a1c', 5);
    this.gear = [ac, core, tank, mast.build()].map(g => { const G = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) G.setAttribute(k, g.attributes[k]); const iP = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3 * 4), 4), iT = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 1); G.setAttribute('iP', iP); G.setAttribute('iT', iT); G.instanceCount = 0; const m = new THREE.Mesh(G, solid(vs)); m.frustumCulled = false; scene.add(m); return { G, iP, iT, n: 0 }; });
  }
  clear() { this.n = 0; for (const s of this.sets) { s.n = 0; s.g.instanceCount = 0; } for (const g of this.gear) { g.n = 0; g.G.instanceCount = 0; } this.data.fill(0); }
  add(l) { // l: a plot from the layout
    const id = this.n++; if (id >= MAX) return -1; const big = l.w > 13.5 && l.style < 3.9, S = this.sets[big && hash(l.seed + 'c') < 0.3 ? 1 : 0], box = (w, d, y0, y1, ox = 0, oz = 0) => { const i = S.n++; S.a.iA.setXYZW(i, l.x + ox, l.z + oz, w, d); S.a.iB.setXYZW(i, id, l.seed, l.style, 0); S.a.iC.setXYZ(i, y0, y1, 0); };
    l.tiers.forEach(([y, k], i) => box(l.w * k, l.d * k, y, l.tiers[i + 1]?.[0] ?? 999));
    for (const k in S.a) S.a[k].needsUpdate = true; S.g.instanceCount = S.n;
    const G = (g, x, z, t) => { const s = this.gear[g], i = s.n++; s.iP.setXYZW(i, l.x + x, 0, l.z + z, id); s.iT.setX(i, t); s.iP.needsUpdate = s.iT.needsUpdate = true; s.G.instanceCount = s.n; }, r = n => hash(l.seed + '.' + n) - 0.5;
    if (l.w > 12) { G(0, r(1) * 6, r(2) * 6, 3); if (big) { G(1, r(3) * 3, r(4) * 3, 15); if (l.style === 1) G(2, r(5) * 7, r(6) * 7, 9); } else G(0, r(5) * 7, r(6) * 7, 3); if (l.seed > 0.55) G(3, r(7) * 4, r(8) * 4, 62); } return id;
  }
  set(id, h, up, lit, alarm, busy, ty, ti, dim = 0) { const x = id % TW, y = (id / TW | 0) * 2, a = (y * TW + x) * 4, b = ((y + 1) * TW + x) * 4, D = this.data; D[a] = h; D[a + 1] = up; D[a + 2] = lit; D[a + 3] = alarm; D[b] = busy; D[b + 1] = ty; D[b + 2] = ti; D[b + 3] = dim; }
  flush() { this.tex.needsUpdate = true; }
}
