// "Give a crew a job": a small form that opens the Claude app with the job typed in. Nothing here starts Claude; the person does that by pressing send there.
import { $ } from './ui.js'; import { title } from './plain.js';
const post = async b => { try { const r = await fetch('api/job', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return await r.json(); } catch { return { error: 'Night Shift’s own window seems to be closed. Start it again and try once more.' }; } };
const copy = async t => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } };
const STATE = { waiting: 'Waiting for you to press send in the Claude app', working: 'Your crew is working', asking: 'Claude has a question for you in the Claude app', done: 'Your crew is finished. Read the answer in the Claude app', stopped: 'Stopped in the Claude app' };
export class Job {
  constructor(a) {
    this.a = a; this.list = []; this.go = link => { const e = document.createElement('a'); e.href = link; document.body.append(e); e.click(); e.remove(); };
    const t = $('#jText'); $('#bJob').onclick = () => this.open(); t.oninput = () => this.check(); $('#jSend').onclick = () => this.send();
    $('#jobs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x) { this.hear(this.list.filter(j => j.id !== b.dataset.x)); post({ forget: b.dataset.x }); } else a.live.visit(b.dataset.p); });
  }
  open() { const t = $('#jText'); this.note(''); this.check(); $('#dJob').showModal(); t.focus(); }
  note(s, bad) { $('#jNote').textContent = s; $('#jNote').classList.toggle('bad', !!bad); }
  check() { const ok = !!$('#jText').value.trim(); $('#jSend').disabled = !ok; }
  async send() {
    const t = $('#jText'), text = t.value, b = $('#jSend'); b.disabled = true; const r = await post({ text }); b.disabled = false; if (r.error) return this.note(r.error, true);
    if (r.paste) { if (!await copy(text)) { t.select(); return this.note('This job is too long to type in for you, and it could not be copied. Copy the selected text yourself, then paste it into a new chat in the Claude app.', true); } this.pasted = r.id; }
    this.go(r.link); t.value = ''; $('#dJob').close(); this.hear([...this.list.filter(j => j.state !== 'waiting'), { id: r.id, project: r.project, state: 'waiting', crew: null }]); if (this.a.mode !== 'live') await this.a.setMode('live');
  }
  // the server's word on where each job stands
  hear(list) {
    const was = new Map(this.list.map(j => [j.id, j.state])); this.list = list; const a = this.a; a.live.mine = new Set(list.map(j => j.crew).filter(Boolean));
    for (const j of list) if (j.state !== 'waiting' && was.get(j.id) === 'waiting') a.live.visit(j.project);
    const box = $('#jobs'), want = JSON.stringify([list, this.pasted]); if (box.dataset.w === want) return; box.dataset.w = want; box.innerHTML = '';
    for (const j of [...list].reverse()) {
      const li = document.createElement('li'), b = document.createElement('button'), h = document.createElement('b'), s = document.createElement('small'), x = document.createElement('button'); li.className = j.state; b.dataset.p = j.project; h.textContent = `Your job: ${title(j.project).replace(/^Crew job /, 'number ')}`; s.textContent = j.state === 'waiting' && this.pasted === j.id ? 'Paste the job into the new chat, then press send. It is already copied' : STATE[j.state]; b.append(h, s); x.className = 'x'; x.dataset.x = j.id; x.textContent = 'Hide'; x.setAttribute('aria-label', `Hide this job for ${title(j.project)}`); li.append(b, x); box.append(li);
    } box.hidden = !list.length;
  }
}
