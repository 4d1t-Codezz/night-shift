// The ground: one flat sheet whose shader knows the street plan. Wet asphalt mirrors the city through a second, upside-down picture of it.
import * as THREE from 'three'; import { mat, U, CLIP, solid, Shape } from './glsl.js'; import { P } from '../layout.js'; import { hash } from '../rules.js';
export class Ground {
  constructor(scene) {
    this.cells = new Uint8Array(128 * 128 * 4); this.tex = new THREE.DataTexture(this.cells, 128, 128, THREE.RGBAFormat); this.tex.needsUpdate = true; U.uCells.value = this.tex; this.scene = scene;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.mtx = { value: new THREE.Matrix4() }; this.cam = new THREE.PerspectiveCamera();
    const m = mat(`out vec3 vW; out vec4 vR; uniform mat4 uRM; void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vR=uRM*w;gl_Position=projectionMatrix*viewMatrix*w;}`, `
in vec3 vW; in vec4 vR; uniform sampler2D uR; uniform float uRon;
float stripe(float x,float a,float b,float aa){return smoothstep(a-aa,a+aa,x)*(1.-smoothstep(b-aa,b+aa,x));}
void main(){
 vec2 p=vW.xz,c=cellOf(p),l=p-c*72.,s=sign(l+1e-4),q=abs(l);float m=max(q.x,q.y),aa=max(fwidth(p.x),fwidth(p.y))*.8+.005;vec3 V=cameraPosition-vW;float dist=length(V);V/=dist;
 vec4 me=cellAt(c),cx=cellAt(c+vec2(s.x,0)),cz=cellAt(c+vec2(0,s.y)),cd=cellAt(c+s);
 float own=me.r,st=own;if(q.x>29.)st=max(st,cx.r);if(q.y>29.)st=max(st,cz.r);if(q.x>29.&&q.y>29.)st=max(st,cd.r);
 bool inBlock=m<29.;float pave=inBlock?own:st,kind=me.b;
 float n1=fbm(p*.09),n2=vn(p*2.3),n3=vn(p*9.);
 // open land: rough grass and mud
 vec3 wild=mix(vec3(.030,.040,.022),vec3(.062,.052,.038),smoothstep(.35,.7,n1))*(.65+.5*n2);float wet=smoothstep(.60,.72,fbm(p*.045+4.))*.7;vec3 alb=wild;float shine=0.;
 // through road between districts
 if(me.a>.5){float r=min(q.x,q.y);}
 if(pave>.003){
  vec3 a;float w;
  if(inBlock){
   if(m>24.6){vec2 g=abs(fract(p/1.5)-.5);a=vec3(.20,.195,.185)*(.8+.25*n2)*(1.-.35*step(.47,max(g.x,g.y))*(1.-smoothstep(.02,.12,aa)));w=.25+.35*smoothstep(.45,.6,n1);a=mix(a,vec3(.28),smoothstep(28.55,28.7,m));}
   else{a=mix(vec3(.085,.077,.066),vec3(.12,.115,.105),n1)*(.75+.5*n2);w=smoothstep(.52,.64,n1)*.8;if(kind>.5){vec2 g=abs(fract(p/4.)-.5);a=vec3(.13,.13,.128)*(.8+.3*n2)*(1.-.2*step(.485,max(g.x,g.y)));w=.35+.4*smoothstep(.45,.6,n1);}}
  }else{
   a=vec3(.047,.048,.051)*(.75+.4*n2+.25*n3*(1.-smoothstep(20.,90.,dist)));float alongX=q.y>q.x?q.x:q.y,across=abs(m-36.);bool cross_=q.x>29.&&q.y>29.;float mk=0.;
   if(!cross_){float al=q.y>q.x?l.x:l.y;mk=stripe(across,-.1,.09,aa)*step(.5,fract(al/6.))*step(alongX,21.)*.8;mk=max(mk,stripe(alongX,24.4,27.6,aa)*step(.5,fract((m-29.)/1.16+.25))*(1.-smoothstep(.2,.7,aa)*.5));mk=max(mk,stripe(alongX,23.,23.35,aa)*step(0.,(q.y>q.x?l.x*s.y:-l.y*s.x))*step(across,6.));mk=max(mk,stripe(across,3.55,3.65,aa)*step(alongX,21.5)*.45);}
   a=mix(a,vec3(.42,.42,.40),mk*(.55+.4*n2)*(1.-smoothstep(.25,.9,aa)*.5));w=.42+.5*smoothstep(.40,.58,n1);
  }
  alb=mix(alb,a,pave);wet=mix(wet,w,pave);
 }
 float pud=smoothstep(.55,.85,wet);vec3 n=normalize(vec3((vn(p*3.1+uT*.0)-.5)*.10*(1.-pud),1.,(vn(p*3.1+9.)-.5)*.10*(1.-pud)));
 vec3 light=ambient(vec3(0,1,0))+lamps(vW)+moving(vW,vec3(0,1,0));vec3 col=alb*light*(1.-.45*wet);
 float fr=.02+.98*pow(1.-max(dot(n,V),0.),5.);float k=wet*(.30+.9*fr)*(.6+.6*pud)+.02*fr;vec3 refl=sky(reflect(-V,n));
 if(uRon>.5){vec2 uv=vR.xy/vR.w;vec2 j=n.xz*(.28/(1.+dist*.004));float lod=mix(4.2,1.1,pud);vec3 a=vec3(0);float W=0.;for(int i=0;i<5;i++){float f=float(i)-2.;float g=exp(-f*f*.35);a+=min(textureLod(uR,uv+j+vec2(0.,f*mix(.016,.003,pud)),lod).rgb,vec3(14.))*g;W+=g;}refl=a/W;}
 col+=refl*k*1.5;oC=vec4(fog(col,vW),1.);}`, { uniforms: { uR: { value: this.rt.texture }, uRM: this.mtx, uRon: { value: 1 } } });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), m); this.mesh.frustumCulled = false; scene.add(this.mesh);
    // sky
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 20), mat(`out vec3 vD; void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`, `in vec3 vD; void main(){vec3 d=normalize(vD);vec3 c=sky(d);float y=max(d.y,0.);vec2 q=d.xz/(y+.18);float cl=smoothstep(.42,.78,fbm(q*1.1+uT*.003));float m=dot(d,uMoon);vec2 s=floor(d.xz/(d.y+.6)*260.);c+=vec3(.75,.82,1.)*step(.9972,h2(s))*h2(s+3.)*.5*smoothstep(.08,.5,y)*(1.-cl);c+=cl*(vec3(.020,.022,.027)+vec3(.028,.019,.010)*uGlow+vec3(.12,.14,.18)*pow(max(m,0.),14.))*smoothstep(0.,.25,y);c+=vec3(.95,.97,1.)*1.6*smoothstep(.99962,.99972,m)*(.8+.2*vn(d.xy*300.))*(1.-cl*.6);if(d.y<.012)c=sky(normalize(vec3(d.x,.012,d.z)))*.95;oC=vec4(c,1.);}`, { side: THREE.BackSide, depthWrite: false })); this.dome.frustumCulled = false; this.dome.renderOrder = -5; scene.add(this.dome);
    this.props(scene);
  }
  // lamps and trees know their block; the block map decides whether they are there and lit
  props(scene) {
    const head = 'in vec4 iQ; in float part;', pos = `vec4 cm=cellAt(cellOf(iQ.xy));`, end = `float ca=cos(iQ.z),sa=sin(iQ.z);vW=vec3(p.x*ca+p.z*sa+iQ.x,p.y,-p.x*sa+p.z*ca+iQ.y);vN=normalize(vec3(n.x*ca+n.z*sa,n.y,-n.x*sa+n.z*ca));`;
    const lamp = new Shape(); lamp.extra = 1; lamp.rod([0, 0, 0], [0, 7.6, 0], 0.16, '#24282a').rod([0, 7.5, 0], [1.9, 7.9, 0], 0.11, '#24282a').box(0, 0.35, 0, 0.36, 0.7, 0.36, '#1c1f20'); lamp.extra = 2; lamp.box(1.9, 7.82, 0, 0.95, 0.1, 0.34, '#ffc98a', 1);
    const tree = new Shape(); tree.extra = 1; tree.rod([0, 0, 0], [0.1, 2.4, 0], 0.22, '#2c221a'); for (const [x, y, z, r] of [[0, 3.6, 0, 1.7], [0.9, 3.1, 0.5, 1.15], [-0.8, 3.2, -0.6, 1.2], [0.2, 4.7, -0.2, 1.1]]) { const g = new THREE.IcosahedronGeometry(r, 1), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const k = 0.8 + 0.4 * hash(`${a.getX(i).toFixed(2)},${a.getY(i).toFixed(2)},${a.getZ(i).toFixed(2)}`); a.setXYZ(i, a.getX(i) * k, a.getY(i) * k, a.getZ(i) * k); } g.computeVertexNormals(); tree.add(g.translate(x, y, z), '#3d5230'); }
    const make = (shape, vs) => { const g = new THREE.InstancedBufferGeometry(), b = shape.build(); for (const k in b.attributes) g.setAttribute(k, b.attributes[k]); g.instanceCount = 0; const m = new THREE.Mesh(g, solid({ vsHead: head, vs: pos + vs, vsEnd: end, gloss: 0.12 })); m.frustumCulled = false; scene.add(m); return m; };
    this.lamps = make(lamp, `p*=step(.4,cm.r);if(part>1.5)vG=.06+cm.g*7.;`); this.trees = make(tree, `float wildT=step(iQ.w,0.);float sc=abs(iQ.w);p*=sc*(wildT>.5?1.-smoothstep(.0,.35,cm.r):smoothstep(.5,1.,cm.r));p.x+=sin(uT*.7+iQ.x)*.02*p.y;`);
  }
  // Which blocks can ever be used: gives every one lamps and trees in advance.
  plant(blocks, wildAround) {
    const L = [], T = []; let k = 0; const r = () => hash('t' + k++); for (const [i, j] of blocks) { const x = i * P, z = j * P; for (const a of [-1, 1]) for (const b of [-1, 1]) { L.push(x + a * 28.3, z + b * 14, a > 0 ? 0 : Math.PI, 1, x + b * 14, z + a * 28.3, a > 0 ? -Math.PI / 2 : Math.PI / 2, 1); for (const o of [5, 21.5]) { T.push(x + a * 27.8, z + b * o, r() * 6, 0.75 + r() * 0.35, x + b * o, z + a * 27.8, r() * 6, 0.75 + r() * 0.35); } } }
    for (const [i, j, dense] of wildAround) { const n = Math.round(dense * 2.4 * Math.max(0, fb(i, j) * fb(j * 0.7 + 3, i * 0.6) * 2 - 0.28)); for (let q = 0; q < n; q++) { const x = (i + r() - 0.5) * P, z = (j + r() - 0.5) * P; T.push(x, z, r() * 6, -(1.1 + r() * 1.5)); } }
    for (const [m, A] of [[this.lamps, L], [this.trees, T]]) { m.geometry.setAttribute('iQ', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); m.geometry.instanceCount = A.length / 4; }
  }
  cell(i, j, paved, lit, kind = 0, road = 0) { const a = ((j + 64) * 128 + i + 64) * 4, D = this.cells, v = [paved * 255, lit * 255, kind * 255, road * 255]; let ch = false; for (let k = 0; k < 4; k++) { const z = Math.round(v[k]); if (D[a + k] !== z) { D[a + k] = z; ch = true; } } if (ch) this.tex.needsUpdate = true; }
  mirror(renderer, scene, cam, on) {
    const u = this.mesh.material.uniforms.uRon; u.value = on ? 1 : 0; if (!on) return; const c = this.cam; c.copy(cam, false); cam.updateMatrixWorld(); const e = cam.matrixWorld.elements, pos = new THREE.Vector3(e[12], -e[13], e[14]), f = new THREE.Vector3(-e[8], e[9], -e[10]), up = new THREE.Vector3(e[4], -e[5], e[6]);
    c.position.copy(pos); c.up.copy(up); c.lookAt(pos.clone().add(f)); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    this.mtx.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); U.uMirror.value = 1; this.mesh.visible = false; renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c); this.mesh.visible = true; U.uMirror.value = 0; renderer.setRenderTarget(null);
  }
}
const fb = (i, j) => 0.5 + 0.5 * Math.sin(i * 1.7 + j * 0.6) * Math.cos(j * 1.3 - i * 0.4);
