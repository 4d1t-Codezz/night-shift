# Tries "Give a crew a job" from start to end with a pretend Claude: a made-up home folder, a made-up project and made-up logs, on its own port.
# The real logs, the real Claude app and the Claude allowance are never touched.   usage: job.py 1440x860
import sys, os, json, time, subprocess, tempfile, shutil, uuid
from datetime import datetime, timezone
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
w, h = map(int, (sys.argv[1] if len(sys.argv) > 1 else '1440x860').split('x')); here = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); port = 5209
home = tempfile.mkdtemp(prefix='shift-home-'); proj = os.path.join(home, 'Developer', 'demo-shop'); logs = os.path.join(home, '.claude', 'projects', 'demo'); os.makedirs(os.path.join(proj, 'src')); os.makedirs(logs); os.makedirs(os.path.join(proj, 'test'))
def put(f, **j): open(f, 'a', encoding='utf8').write(json.dumps(dict(parentUuid=None, cwd=proj, timestamp=datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z'), **j), separators=(',', ':')) + '\n')
def user(f, c): put(f, type='user', message=dict(role='user', content=c), origin=dict(kind='human'))
def use(f, i, name, inp): put(f, type='assistant', message=dict(role='assistant', content=[dict(type='tool_use', id=i, name=name, input=inp)], stop_reason='tool_use'))
def back(f, i, c='ok'): put(f, type='user', message=dict(role='user', content=[dict(type='tool_result', tool_use_id=i, content=c)]))
def write(f, i, name, n):
    p = os.path.join(proj, *name.split('/')); text = 'let a = 1;\n' * n; use(f, i, 'Write', dict(file_path=p, content=text)); time.sleep(.05); open(p, 'w').write(text); back(f, i)
old = os.path.join(logs, 'old.jsonl'); user(old, 'make a shop')
for k, (f, n) in enumerate([('index.html', 60), ('src/main.js', 120), ('src/cart.js', 90), ('src/style.css', 70), ('README.md', 20), ('src/list.js', 40), ('src/pay.js', 75), ('test/cart.test.js', 50), ('package.json', 12)]): write(old, f't{k}', f, n)
put(old, type='assistant', message=dict(role='assistant', content=[dict(type='text', text='ready')], stop_reason='end_turn'))
srv = subprocess.Popen(['node', 'open.mjs', '--quiet'], cwd=here, env={**os.environ, 'USERPROFILE': home, 'HOME': home, 'NIGHT_SHIFT_DATA': os.path.join(home, 'data'), 'PORT': str(port)}, stdout=subprocess.DEVNULL)
bad = []
def check(name, ok, more=''):
    print('ok  ' if ok else 'BAD ', name, more)
    if not ok: bad.append(name)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', headless=True, args=['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); c = b.new_context(viewport=dict(width=w, height=h), has_touch=w < 700, is_mobile=w < 700, device_scale_factor=2 if w < 700 else 1); g = c.new_page(); err = []
        g.on('pageerror', lambda e: err.append(str(e)[:300])); g.on('console', lambda m: err.append(m.text[:300]) if m.type == 'error' else None)
        for _ in range(40):
            try: g.goto(f'http://localhost:{port}/?live&p=demo-shop'); break
            except Exception: time.sleep(.25)
        g.wait_for_function('window.A&&A.live.ready', timeout=40000); g.evaluate('A.job.go=l=>{window.LINK=l}'); shot = lambda n: g.screenshot(path=os.path.join(here, 'shots', f'job_{w}_{n}.png'))
        jobs = lambda: g.inner_text('#jobs') if g.is_visible('#jobs') else ''
        def until(words, s=12):
            for _ in range(s * 10):
                if words in jobs(): return True
                g.wait_for_timeout(100)
            return False
        g.click('#bJob'); check('cannot send nothing', g.is_disabled('#jSend')); said = 'Make a shop\'s "spinning" sign & make it bolder'; g.fill('#jText', said); shot('1_form'); check('form fits', g.evaluate("(()=>{const d=document.querySelector('#dJob');return d.scrollWidth<=d.clientWidth&&d.getBoundingClientRect().bottom<=innerHeight})()"))
        g.click('#jSend'); check('waits for the person', until('press send')); q = parse_qs(urlparse(g.evaluate('window.LINK')).query); box = q['folder'][0]; check('link has the words and a new empty folder', q['q'][0] == said and os.path.samefile(os.path.dirname(box), os.path.dirname(proj)) and os.listdir(box) == ['.claude']); g.wait_for_timeout(2500); check('still waiting, nothing started by itself', 'press send' in jobs()); shot('2_waiting')
        me = os.path.join(logs, str(uuid.uuid4()) + '.jsonl'); proj = box; user(me, said); check('found as your crew', until('is working')); g.wait_for_timeout(1500); check('a new neighborhood, still empty', g.evaluate("A.city.cur.name+A.city.cur.tl.files.length") == 'crew-job-10'); shot('2b_lot'); write(me, 'a1', 'index.html', 90); g.wait_for_timeout(2500); write(me, 'a2', 'sign.js', 160); g.wait_for_timeout(6500); say = g.inner_text('#say'); check('caption says your crew', 'Your crew' in say, say.replace('\n', ' / ')); check('the building grew', g.evaluate("A.city.cur.tl.files.find(f=>f.name==='sign.js').steps.at(-1).n1") == 160); shot('3_working')
        use(me, 'a2', 'AskUserQuestion', {}); check('says Claude has a question', until('has a question')); back(me, 'a2'); check('back to work', until('is working')); put(me, type='assistant', message=dict(role='assistant', content=[dict(type='text', text='All done')], stop_reason='end_turn')); check('says it is finished', until('is finished')); shot('4_done')
        raw = open(os.path.join(home, 'data', 'city.json'), encoding='utf8').read(); check('the words are written nowhere', 'bolder' not in raw and not any('bolder' in open(os.path.join(home, 'data', 'raw', f), encoding='utf8').read() for f in os.listdir(os.path.join(home, 'data', 'raw'))))
        g.click('#jobs .x'); g.wait_for_timeout(1500); check('can be hidden', jobs() == ''); g.evaluate("A.ui.building(A.city.cur,1)"); g.wait_for_timeout(300); shot('5_card'); g.evaluate("A.ui.close()")
        g.click('#bJob'); g.fill('#jText', 'do a careful job. ' * 150); g.evaluate("navigator.clipboard.writeText=async t=>{window.CLIP=t}"); g.click('#jSend'); check('a long job is copied instead, and gets its own folder', until('already copied') and len(g.evaluate('window.CLIP')) > 2000 and '&q=' not in g.evaluate('window.LINK') and 'crew-job-2' in g.evaluate('window.LINK')); shot('6_paste'); time.sleep(1); g.reload(); g.wait_for_function('window.A&&A.live.ready', timeout=40000); g.wait_for_timeout(1500); check('the new neighborhood is still there after a reload', g.evaluate("A.city.d.some(d=>d.name==='crew-job-1'&&d.tl.files.length===2)")); g.evaluate("A.setMode('replay').then(()=>A.open(A.city.d.findIndex(d=>d.name==='crew-job-1')))"); g.wait_for_timeout(9000); check('and it can be replayed', g.evaluate('A.mode+A.city.cur.name') == 'replaycrew-job-1'); shot('7_replay'); check('no errors', not err, str(err)); b.close()
finally:
    srv.kill(); srv.wait(); shutil.rmtree(home, ignore_errors=True)
print('\nAll good' if not bad else f'\n{len(bad)} went wrong'); sys.exit(bool(bad))
