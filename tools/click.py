# Clicks through the finished build like a visitor, in a muted headless browser. usage: click.py prefix WxH [port or web address]
import sys,json
from playwright.sync_api import sync_playwright
pre,size=sys.argv[1:3]; w,h=map(int,size.split('x')); port=sys.argv[3] if len(sys.argv)>3 else '5202'; phone=w<700
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True,args=['--mute-audio','--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist'])
    c=b.new_context(viewport=dict(width=w,height=h),has_touch=phone,is_mobile=phone,device_scale_factor=2 if phone else 1); g=c.new_page(); bad=[]
    g.on('console',lambda m:bad.append(m.text[:300]) if m.type=='error' else None); g.on('pageerror',lambda e:bad.append('ERR '+str(e)[:600]))
    n=[0]
    def shot(name): g.screenshot(path=f'shots/{pre}{n[0]}.png'); print(n[0],name); n[0]+=1
    def hit(sel): (g.tap if phone else g.click)(sel,timeout=6000)
    def at(x,y): (g.touchscreen.tap if phone else g.mouse.click)(x,y)
    g.goto(port if '://' in port else f'http://127.0.0.1:{port}/'); g.wait_for_function('window.A&&A.tour.on',timeout=40000); g.wait_for_timeout(5000); shot('opening step 1')
    for i in range(g.evaluate('A.tour.steps.length')-1): hit('#tNext'); g.wait_for_timeout(6500); shot(f'opening step {i+2}')
    hit('#tNext'); g.wait_for_timeout(14000); shot('replay 14 s'); print('time',g.evaluate('A.t'),'tour',g.evaluate('A.tour.on'))
    # take over the camera by dragging, then hand it back
    if not phone:
        g.mouse.move(w*.6,h*.4); g.mouse.down(); g.mouse.move(w*.45,h*.45,steps=8); g.mouse.up(); g.wait_for_timeout(500); print('camera free',not g.evaluate('A.dir.auto')); shot('camera taken over')
    g.evaluate('A.dir.free()'); g.evaluate('A.play(false)'); g.wait_for_timeout(300)
    # click the building that is being worked on
    q=g.evaluate('''()=>{const c=A.city,d=c.cur;let best=null;for(let i=0;i<d.tl.files.length;i++){const h=c.hOf(d,i),l=d.D.lots[i];if(!l||h<6)continue;const v=new c.cam.position.constructor(l.x,h*.6,l.z).project(c.cam);const x=(v.x+1)/2*innerWidth,y=(1-v.y)/2*innerHeight;if(v.z<1&&x>innerWidth*.3&&x<innerWidth*.72&&y>90&&y<innerHeight*.62){const r=c.cam.position.distanceTo(new c.cam.position.constructor(l.x,h*.6,l.z));if(!best||r<best[2])best=[x,y,r,d.tl.files[i].name]}}return best}''')
    print('building',q)
    if q: at(q[0],q[1]); g.wait_for_timeout(900); shot('building card'); print(g.evaluate("document.querySelector('#card').hidden?'NO CARD':document.querySelector('#card').innerText"))
    q=g.evaluate('''()=>{const c=A.city,V=c.cam.position.constructor;return (c.tags||[]).length+' tags'}'''); print(q)
    g.evaluate('A.ui.close()'); hit('#bReal'); g.wait_for_timeout(600); shot('how real'); g.keyboard.press('Escape'); g.wait_for_timeout(300)
    # the second, optional set of steps
    hit('#bReal'); g.wait_for_timeout(300); hit('#bMade'); g.wait_for_timeout(1500); print('behind the scenes',g.evaluate("[A.tour.on,A.tour.steps.length,document.querySelector('#tBody h2').textContent]")); hit('#tNext'); hit('#tNext'); g.wait_for_timeout(2500); shot('behind the scenes 3'); hit('#tNext'); g.wait_for_timeout(1500); print('back in the replay',not g.evaluate('A.tour.on'))
    g.wait_for_timeout(300)
    hit('#bPick'); g.wait_for_timeout(600); shot('project list'); g.keyboard.press('Escape'); g.wait_for_timeout(300)
    hit('#bSpeed'); g.evaluate('A.dir.follow();A.play(true)'); g.wait_for_timeout(1500); print('speed',g.evaluate('A.speed'))
    # drag the timeline
    r=g.evaluate("(()=>{const r=document.querySelector('#seek').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()"); at(r[0]+r[2]*.93,r[1]+r[3]/2); g.wait_for_timeout(1200); print('after timeline click',g.evaluate('A.t/A.T')); g.wait_for_timeout(9000); shot('the end'); print('end card',not g.evaluate("document.querySelector('#end').hidden"))
    fps=g.evaluate('''()=>new Promise(r=>{let n=0,t=performance.now(),m=0,l=t;const f=x=>{n++;m=Math.max(m,x-l);l=x;x-t>3000?r([n/(x-t)*1000,m]):requestAnimationFrame(f)};requestAnimationFrame(f)})'''); print('frames a second, worst frame ms',fps)
    print('wider than the screen:',g.evaluate('document.documentElement.scrollWidth>innerWidth')); print('errors',json.dumps(bad)[:2000]); b.close()
