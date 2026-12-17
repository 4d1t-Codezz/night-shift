# Pictures for the README. Serves the finished build without the log server, so only the replays that are safe to share can appear.
# usage: npm run build, then readme.py
import functools,http.server,os,threading
from io import BytesIO
from PIL import Image
from playwright.sync_api import sync_playwright
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',5209),functools.partial(Quiet,directory='dist')); threading.Thread(target=s.serve_forever,daemon=True).start(); os.makedirs('docs',exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True,args=['--mute-audio','--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']); g=b.new_page(viewport=dict(width=1600,height=900)); errs=[]
    g.on('pageerror',lambda e:errs.append(str(e)[:300])); g.goto('http://127.0.0.1:5209/?skip&p=hoverslam'); g.wait_for_function('window.A&&A.T>1',timeout=60000); g.wait_for_timeout(1500)
    print('only shareable projects:',g.evaluate('[A.local,A.city.d.map(d=>d.name)]'))
    shot=lambda:Image.open(BytesIO(g.screenshot())).convert('RGB')
    g.evaluate('A.start()'); at=0
    for n,t in (('work',14),('lights',62)):
        g.evaluate(f'A.run({t-at})'); g.wait_for_timeout(250); at=t; shot().save(f'docs/{n}.jpg',quality=86,optimize=True)
    # the same view of the whole neighborhood from empty lot to finished, as a small moving picture
    view=g.evaluate('[A.city.cam.position.toArray(),A.dir.look.toArray()]'); g.reload(); g.wait_for_function('window.A&&A.T>1',timeout=60000); g.wait_for_timeout(1500)
    g.evaluate("(([c,l])=>{A.start();A.play(false);A.dir.free();window.still=()=>{A.city.cam.position.fromArray(c);A.dir.o.target.fromArray(l);A.run(1/30)};for(const e of document.body.children)if(e.tagName!=='SCRIPT'&&!e.contains(document.querySelector('#view')))e.style.visibility='hidden'})",view)
    T=g.evaluate('A.T'); F=[]; N=72
    for i in range(N+1):
        g.evaluate(f'A.play(true);for(let k=0;A.t<{T*i/N}-.02&&k<90;k++)still();A.play(false);still()'); g.wait_for_timeout(60); F.append(shot().resize((880,495),Image.LANCZOS))
    F[0].save('docs/build.webp',save_all=True,append_images=F[1:],duration=[110]*N+[2600],loop=0,quality=58,method=6)
    for k in (0,24,48,72): F[k].save(f'shots/rd_f{k}.png')
    print('errors',errs); b.close()
