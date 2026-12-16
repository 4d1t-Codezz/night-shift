# Headless pictures. usage: shot.py prefix WxH "query" "name|js|waitMs" ...   names starting with _ take no picture
import sys,json,os
from playwright.sync_api import sync_playwright
pre,size,query=sys.argv[1:4]; w,h=map(int,size.split('x')); port=os.environ.get('PORT','5201')
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True,args=['--mute-audio','--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist'])
    c=b.new_context(viewport=dict(width=w,height=h),has_touch=w<700,is_mobile=w<700,device_scale_factor=2 if w<700 else 1); g=c.new_page(); seen=set()
    def log(m):
        if m.type in('error','warning') and m.text[:200] not in seen: seen.add(m.text[:200]); print('>',m.type,m.text[:1800])
    g.on('console',log); g.on('pageerror',lambda e:print('ERR',str(e)[:1500])); g.goto(f'http://127.0.0.1:{port}/'+query); g.wait_for_function('window.A',timeout=40000)
    for s in sys.argv[4:]:
        n,js,ms=(s.split('|')+['','0'])[:3] if s.count('|')<2 else (s[:s.index('|')],s[s.index('|')+1:s.rindex('|')],s[s.rindex('|')+1:])
        if js:
            r=g.evaluate(js)
            if r is not None: print(n,json.dumps(r)[:1500])
        g.wait_for_timeout(int(ms or 0))
        if not n.startswith('_'): g.screenshot(path=f'shots/{pre}{n}.png')
    b.close()
