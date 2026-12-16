# Watches a whole replay with the camera left alone and measures, from the drawn pixels, how often the building named in the caption can be seen.
# It steps the app by hand at 30 frames a second, so the result is the same on any computer. usage: watch.py WxH project [port] [speed] [shots-prefix every-seconds]
import sys,json
from playwright.sync_api import sync_playwright
size,name=sys.argv[1:3]; w,h=map(int,size.split('x')); port=sys.argv[3] if len(sys.argv)>3 else '5202'; speed=float(sys.argv[4]) if len(sys.argv)>4 else 1; pre=sys.argv[5] if len(sys.argv)>5 else ''; every=float(sys.argv[6]) if len(sys.argv)>6 else 4
JS='''()=>{let vt=0;const real=performance.now;performance.now=()=>vt;const c=A.city,D=c.b.data,m=c.post.main,R=c.r;A.hold=true;c.refl=0;
const grab=()=>{c.b.flush();c.scene.updateMatrixWorld();c.cam.updateMatrixWorld();R.setRenderTarget(m);R.clear();R.render(c.scene,c.cam);const a=new Uint16Array(m.width*m.height*4);R.readRenderTargetPixels(m,0,0,m.width,m.height,a);return a};
const half=h=>{const e=(h>>10)&31,f=h&1023;return e?Math.pow(2,e-15)*(1+f/1024):f*Math.pow(2,-24)};
// pixels of building `id` on the screen, not counting what the bar at the bottom covers
const px=id=>{const u=c.b.mat.uniforms.uPick,was=u.value;u.value=-1;const a=grab();u.value=id;const b=grab();u.value=was;const k=document.querySelector('#deck').getBoundingClientRect(),lo=k.height?Math.ceil((1-k.top/innerHeight)*m.height):0;let n=0;for(let y=lo;y<m.height;y++)for(let x=0;x<m.width;x++){const i=(y*m.width+x)*4+1;if(a[i]!==b[i]&&half(b[i])-half(a[i])>.008)n++}return n/(m.width*m.height)*100};
window.seen=id=>{const all=px(id),keep=D.slice();for(let i=0;i<c.b.n;i++)if(i!==id){const a=(Math.floor(i/256)*2*256+i%256)*4;D[a]=0}const open=px(id);D.set(keep);c.b.flush();return [all,open]};
const p=c.cam.position;let P=null,V=null,yaw=null;window.W={wall:0,T:[],C:[],frames:0,spd:0,acc:0,turn:0,bad:[]};
const ch=A.dir.choose;A.dir.choose=function(t){const a=real.call(performance),r=ch.call(this,t);W.C.push(real.call(performance)-a);return r};window.go=s=>{for(let i=0;i<Math.round(s*30);i++){vt+=1000/30;A.run(1/30);W.frames++;const q=[p.x,p.y,p.z],e=c.cam.matrixWorld.elements;c.cam.updateMatrixWorld();const d=c.cur;for(let j=0;j<d.ids.length;j++){const l=d.D.lots[j];if(l&&d.ids[j]>=0&&Math.abs(p.x-l.x)<l.w/2&&Math.abs(p.z-l.z)<l.d/2&&p.y<c.hOf(d,j)){W.wall++;W.bad.push(+A.t.toFixed(1));break}}
const y=Math.atan2(e[8],e[10]);if(P){const v=q.map((x,n)=>(x-P[n])*30),s=Math.hypot(...v);W.spd=Math.max(W.spd,s);if(V){const z=Math.hypot(...v.map((x,n)=>x-V[n]))*30;if(z>W.acc){W.acc=z;W.at=+A.t.toFixed(1)}};V=v;let t=Math.abs(y-yaw);t=Math.min(t,6.2832-t)*30;if(e[9]<.8)W.turn=Math.max(W.turn,t);W.T.push(e[9]<.8?t:0)}P=q;yaw=y}
const k=A.ui.saidK,say=document.querySelector('#say').textContent,d=c.cur,f=k&&say&&k.f>=0&&d.ids[k.f]>=0?k.f:-1,r={t:+A.t.toFixed(2),say,file:f<0?null:d.tl.files[f].name,tags:[...document.querySelectorAll('#tags span')].filter(x=>!x.hidden).map(x=>x.textContent),shot:String(A.dir.goal&&A.dir.goal.key),hid:!!(k&&say&&k.f>=0&&f<0)};if(f>=0){[r.px,r.open]=seen(d.ids[f]).map(x=>+x.toFixed(2));r.h=+c.hOf(d,f).toFixed(1)}return r}}'''
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True,args=['--mute-audio','--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']); phone=w<700
    g=b.new_context(viewport=dict(width=w,height=h),has_touch=phone,is_mobile=phone).new_page(); g.on('pageerror',lambda e:print('ERR',str(e)[:800]))
    g.goto(f'http://127.0.0.1:{port}/?skip&p={name}'); g.wait_for_function('window.A&&A.T>1',timeout=60000); g.wait_for_timeout(800); g.evaluate(JS); g.evaluate(f'A.start();A.speed={speed}'); T=g.evaluate('A.T'); out=[]; n=0; nxt=every
    while True:
        r=g.evaluate('go(.5)'); out.append(r)
        if pre and r['t']>=nxt: g.evaluate('A.city.refl=.5'); g.wait_for_timeout(120); g.screenshot(path=f'shots/{pre}{n:02d}.png'); g.evaluate('A.city.refl=0'); r['pic']=n; n+=1; nxt+=every
        if r['t']>=T-.1: break
    W=g.evaluate('W'); b.close()
N=[r for r in out if r['file']]; ok=lambda r:r['px']>=.35 and r['px']>=.5*r['open']; good=[r for r in N if ok(r)]; tagged=[r for r in N if r['file'].split('/')[-1] in r['tags']]
run=best=0
for r in out: run=run+1 if r['file'] and not ok(r) else 0; best=max(best,run)
print(json.dumps(dict(project=name,size=size,speed=speed,samples=len(out),names_a_building=len(N),in_view=len(good),percent=round(100*len(good)/max(1,len(N)),1),mostly_hidden_or_off_screen=sum(r['px']<.1 for r in N),longest_miss_seconds=best/2,label_shown=len(tagged),empty_caption=sum(not r['say'] for r in out),names_undrawn_file=sum(r['hid'] for r in out),frames_inside_a_building=f"{W['wall']}/{W['frames']}",top_speed=round(W['spd']),top_accel=round(W['acc']),at=W['at'],wall_seconds=sorted(set(W['bad']))[:12],top_turn=round(W['turn'],2),turning_fast_percent=round(100*sum(x>1 for x in W['T'])/len(W['T']),1),moves=len(W['C']),slowest_choice_ms=round(max(W['C']),1),middle_choice_ms=round(sorted(W['C'])[len(W['C'])//2],1))))
json.dump(out,open(f'shots/watch-{name}-{size}-{port}.json','w'))
