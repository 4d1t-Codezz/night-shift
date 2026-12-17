// Everything around the 3D view: timeline, numbers, labels, the card for a building or crew, and the project list.
import * as THREE from 'three'; import { describe, base, title, dur, doing, job } from './plain.js'; import { floors } from './rules.js'; import { stateAt, isBuild } from './timeline.js'; import { boxes } from './shots.js';
export const $ = s => document.querySelector(s);
const num = v => Math.round(v).toLocaleString('en-US'), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), s1 = (n, w) => `${num(n)} ${w}${Math.round(n) === 1 ? '' : 's'}`, times = n => n === 1 ? 'Once' : n === 2 ? 'Twice' : num(n) + ' times', V = new THREE.Vector3();
const PLAY = 'M5 3l12 7-12 7z', PAUSE = 'M5 3h3.6v14H5zM11.4 3H15v14h-3.6z';
const IMPORTANCE = { commit: 9, fail: 8, new: 5, agent: 4.5, add: 4, cut: 3, redo: 3, test: 2.6, look: 2, run: 2, web: 1.5, gone: 1.4, read: 1, search: 0.8 };
const linesAt = (f, t) => { const s = f.steps.findLast(s => s.p0 <= t); return s ? s.n0 + (s.n1 - s.n0) * Math.min(1, (t - s.p0) / Math.max(0.01, s.p1 - s.p0)) : 0; };
export class UI {
  constructor(app) {
    this.a = app; this.pool = []; this.acc = 0; this.sel = null;
    $('#bPlay').onclick = () => app.play(!app.playing);
    $('#bSpeed').onclick = () => { const S = [1, 2, 4, 0.5]; app.speed = S[(S.indexOf(app.speed) + 1) % 4]; $('#bSpeed').textContent = app.speed === 0.5 ? '½×' : app.speed + '×'; };
    $('#bFollow').onclick = () => app.dir.follow();
    const k = $('#seek'); k.oninput = () => { app.drag = true; app.seek(k.value / 1000 * app.T); }; k.onchange = () => { app.drag = false; };
    $('#cX').onclick = () => this.close();
    $('#bReal').onclick = () => { $('#realBody').innerHTML = this.real(); $('#dReal').showModal(); $('#dReal').scrollTop = 0; };
    $('#bPick').onclick = () => { this.list(); $('#dPick').showModal(); };
    for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => { if (e.target === d) d.close(); });
    app.dir.onfree = auto => { $('#bFollow').hidden = auto || app.tour.on; };
    new ResizeObserver(() => this.hist()).observe($('#track'));
  }
  project() { const d = this.a.city.cur; $('#pName').textContent = title(d.name); this.close(); this.hist(); }
  // the strip under the picture: how much changed when, with breakdowns and saves marked
  hist() {
    const c = $('#hist'), w = c.clientWidth, h = c.clientHeight, d = this.a.city.cur; if (!w || !d) return;
    const r = Math.min(2, devicePixelRatio), g = c.getContext('2d'), tl = d.tl; c.width = w * r; c.height = h * r; g.scale(r, r);
    const n = Math.max(40, Math.floor(w / 5)), bin = new Float32Array(n);
    for (const k of tl.tasks) bin[Math.min(n - 1, Math.floor(k.p / tl.T * n))] += isBuild(k.k) ? 5 + Math.abs(k.n - k.n0) : k.k === 'run' || k.k === 'test' ? 3 : 0.7;
    const m = Math.max(...bin.map(Math.sqrt)); g.fillStyle = '#69727a';
    for (let i = 0; i < n; i++) { const y = Math.sqrt(bin[i]) / m * (h - 10); g.fillRect(i / n * w, h - y - 2, w / n - 1.5, y + 1); }
    for (const x of tl.commits) { g.fillStyle = '#d8e64a'; g.fillRect(x / tl.T * w - 1, 2, 2, h - 4); }
    for (const k of tl.tasks) if (k.k === 'fail') { g.fillStyle = '#ff5b45'; g.beginPath(); g.arc(k.p / tl.T * w, 5, 3, 0, 7); g.fill(); }
  }
  list() {
    const a = this.a; $('#pickSay').textContent = a.local ? 'Read from the session logs on this computer. Nothing here leaves it.' : 'Replays of public projects.';
    $('#pickList').innerHTML = a.city.d.map((d, i) => {
      const n = 50, b = new Float32Array(n); for (const k of d.tl.tasks) if (isBuild(k.k) && k.p < d.tl.T) b[Math.floor(k.p / d.tl.T * n)] += 4 + Math.abs(k.n - k.n0);
      const m = Math.max(1, ...b.map(Math.sqrt)), bars = [...b].map((v, x) => `<rect x="${x * 3}" width="2" y="${(26 - Math.sqrt(v) / m * 25).toFixed(1)}" height="${(Math.sqrt(v) / m * 25 + 1).toFixed(1)}" fill="#8b949b"/>`).join('');
      return `<button data-i="${i}"${d === a.city.cur ? ' class="on"' : ''}><b>${esc(title(d.name))}</b><svg viewBox="0 0 150 26" aria-hidden="true">${bars}</svg><small>${s1(d.tl.files.length, 'file')}, ${dur(d.tl.span)}</small></button>`;
    }).join('');
    for (const b of $('#pickList').children) b.onclick = () => { $('#dPick').close(); a.open(+b.dataset.i); };
  }
  close() { this.sel = null; $('#card').hidden = true; this.a.pick(-1); }
  building(d, i) { this.sel = { d, i }; this.a.pick(d.ids[i]); $('#end').hidden = true; this.card(); }
  crew(d, c) { this.sel = { d, c }; this.a.pick(-1); $('#end').hidden = true; this.card(); }
  card() {
    const s = this.sel; if (!s) return; const t = this.a.timeOf(s.d), h = s.i !== undefined ? this.aboutFile(s.d, s.i, t) : this.aboutCrew(s.d, s.c, t);
    if (this.html !== h) { this.html = h; $('#cBody').innerHTML = h; } $('#card').hidden = false;
  }
  aboutFile(d, i, t) {
    const tl = d.tl, f = tl.files[i], o = stateAt(f, t, {}), st = f.steps.filter(x => x.p0 <= t), z = st.at(-1), al = f.alarms.filter(x => x.p0 <= t), mine = tl.tasks.filter(k => k.f === i && k.p <= t), built = mine.filter(k => isBuild(k.k)), reads = mine.filter(k => k.k === 'read').length, who = [...new Set(built.map(k => k.c + 1))];
    const top = Math.max(1, ...f.steps.map(x => floors(x.n1))) * 3.6 + 1.2, T = Math.max(tl.T, t); let path = ''; for (let k = 0; k <= 70; k++) path += `${k ? 'L' : 'M'}${k * 4} ${(62 - stateAt(f, k / 70 * T, {}).h / top * 56).toFixed(1)}`;
    const size = t > f.gone ? 'Removed' : !z ? 'Not started' : z.n1 ? `${s1(z.n1, 'line')}, ${s1(floors(z.n1), 'floor')}` : 'Not a text file';
    return `<h2>${esc(describe(d.name, f.name, f.kind))}</h2><p class="file">${esc(f.name)}</p>
<svg viewBox="0 0 280 64" preserveAspectRatio="none" role="img" aria-label="Its height over time"><path d="${path}L280 64L0 64Z" fill="#2c343a"/><path d="${path}" fill="none" stroke="#d8e64a" stroke-width="1.8" vector-effect="non-scaling-stroke"/><path d="M${(t / T * 280).toFixed(1)} 0V64" stroke="#f1efe8" vector-effect="non-scaling-stroke"/></svg>
<ul><li><span>Size</span><b>${size}</b></li><li><span>Changed after that</span><b>${st.length > 1 ? times(st.length - 1) : 'Never'}</b></li><li><span>Read</span><b>${reads ? times(reads) : 'Never'}</b></li><li><span>Went wrong</span><b${o.alarm ? ' class="bad"' : ''}>${al.length ? times(al.length) + (o.alarm ? ', alarm on' : '') : 'Never'}</b></li>${who.length ? `<li><span>Built by</span><b>${who.map(x => 'Crew ' + x).join(', ')}</b></li>` : ''}</ul>${built.some(k => k.inf) ? '<p class="note">Some steps here are worked out, not recorded. See “How real is this?”</p>' : ''}`;
  }
  aboutCrew(d, c, t) {
    const tl = d.tl, w = tl.crews[c] || {}, mine = tl.tasks.filter(k => k.c === c && k.p <= t), now = (d.doing || []).filter(k => k.c === c).sort((a, b) => b.p - a.p)[0], n = new Set(mine.filter(k => isBuild(k.k)).map(k => k.f)).size;
    const say = now ? doing(now, tl.files, 'It').replace(/^It is /, '').replace(/^./, x => x.toUpperCase()) : 'Waiting for the next job';
    return `<h2>${w.helper ? 'Helper' : this.a.mode === 'live' && this.a.live.mine?.has(w.id) ? 'Your crew' : 'Crew ' + (c + 1)}</h2><p class="file">${w.helper ? `A helper AI sent out by crew ${(w.boss ?? 0) + 1}` : 'One chat with Claude'}</p><ul><li><span>Right now</span><b>${esc(say)}</b></li><li><span>Built or changed</span><b>${s1(n, 'file')}</b></li><li><span>Commands run</span><b>${num(mine.filter(k => k.k === 'run' || k.k === 'test').length)}</b></li><li><span>Went wrong</span><b>${num(mine.filter(k => k.k === 'fail').length)}</b></li></ul><p class="note">Every worker and van in this crew stands for the same chat. How many there are is for show.</p>`;
  }
  tick(dt) {
    const a = this.a, d = a.city.cur, tl = d.tl, t = a.t; this.labels(); if ((this.acc -= dt) > 0) return; this.acc = 0.12;
    if (a.mode === 'replay') {
      $('#head').style.left = t / tl.T * 100 + '%'; if (!a.drag) $('#seek').value = t / tl.T * 1000; const r = tl.real(t), say = r < 30e3 ? 'Start' : dur(r); $('#clock').innerHTML = `${say}<small>of ${dur(tl.span)}</small>`; $('#seek').setAttribute('aria-valuetext', say);
      $('#iPlay').setAttribute('d', a.playing ? PAUSE : PLAY); $('#bPlay').setAttribute('aria-label', a.playing ? 'Pause' : 'Play');
      let b = 0, f = 0, c = 0, x = 0; for (const q of tl.files) if (t >= q.born && t <= q.gone) { b++; f += linesAt(q, t); } for (const k of tl.tasks) { if (k.p > t) break; if (k.k === 'run' || k.k === 'test') c++; if (k.k === 'fail') x++; }
      $('#nB').textContent = num(b); $('#nF').textContent = num(f); $('#nC').textContent = num(c); $('#nX').textContent = num(x); $('#nX').classList.toggle('bad', tl.files.some(f => f.alarms.some(z => z.p0 <= t && z.p1 > t)));
    }
    this.say(d, t); if (this.sel && (this.n = (this.n || 0) + 1) % 3 === 0) this.card();
  }
  // One plain sentence about the most important thing going on. While the camera follows by itself, a building is only named when it can be seen.
  say(d, t) {
    if (this.a.mode === 'live' && !this.a.live.ready) { this.saidK = null; $('#say').textContent = 'Finding out what Claude is working on right now'; return; }
    const a = this.a, dir = a.dir, own = dir.auto, g = own ? dir.goal : null, wide = String(g?.key).startsWith('wide'), now = performance.now(), held = now - (this.sat || 0), old = this.saidK, gone = own && old && old.f >= 0 && d.D.lots[old.f] && !this.seen(d, old.f); let k = null, b = 0;
    for (const x of d.doing || []) {
      let p = (x.k === 'commit' && own && !wide ? 2.5 : IMPORTANCE[x.k]) + (x.fix ? 3.5 : 0) + Math.min(2, Math.abs((x.n || 0) - (x.n0 || 0)) / 50); if (own && x.k !== 'commit') { if (x.f >= 0 && d.D.lots[x.f]) { if (!this.seen(d, x.f)) continue; if (x.f === g?.f) p += 3; } else if (x.f >= 0) p *= 0.1; else p *= 0.4; }
      if (p > b) { b = p; k = x; }
    }
    if (!k) { if (held > 3500 || gone || a.t < 1) { if (this.saidK !== null) this.mute = now; this.saidK = null; $('#say').textContent = a.mode !== 'replay' ? '' : t < 5 ? 'An empty lot. The crews are setting out.' : now - (this.mute || 0) > 500 && t < d.tl.T - 1 ? 'On the way to the next job' : ''; } return; }
    if (old === k || (held < 1300 && !gone && IMPORTANCE[k.k] < 8)) return; this.saidK = k; this.sat = now; const F = d.tl.files[k.f], s = esc(doing(k, d.tl.files, a.mode === 'live' && a.live.mine?.has(d.tl.crews[k.c]?.id) ? 'Your crew' : undefined)), more = k.k === 'fail' ? 'A command ended in an error, so the alarm goes off.' : k.k === 'commit' ? 'Everything built so far is now kept for good.' : !F ? '' : d.D.lots[k.f] ? job(d.name, F.name, F.kind) : 'This project is too big to draw every file, so this one has no building.'; $('#say').innerHTML = (k.k === 'fail' ? `<em>${s}</em>` : s) + (more ? `<small>${esc(more)}</small>` : '');
  }
  // can this building be made out on the screen? Asked a few times a second, and a little slower to say no than yes, so nothing flickers.
  seen(d, i) { const n = performance.now(); if (!(n - this.lookT < 110) || this.lookD !== d) { this.lookT = n; this.lookD = d; this.B = boxes(d, this.a.timeOf(d)); this.was = this.vis || new Map(); this.vis = new Map(); } let v = this.vis.get(i); if (v === undefined) { v = this.a.dir.sees(d, i, 0, this.B) > (this.was.get(i) ? 0.55 : 0.75); this.vis.set(i, v); } return v; }
  labels() {
    const a = this.a, cam = a.city.cam, W = innerWidth, H = innerHeight, d = a.city.cur, f = a.tour.on ? a.tour.mark ?? -1 : !a.dir.auto ? -1 : this.saidK?.f ?? -1, T = (a.city.tags || []).filter(l => l.d !== d || l.i !== f), L = T.filter(l => Math.hypot(l.x - cam.position.x, l.y - cam.position.y, l.z - cam.position.z) < 620).sort((x, y) => y.w - x.w).slice(0, 10).filter(l => l.d !== d || this.seen(d, l.i)); let n = 0;
    // the building in the caption always carries its name
    if (f >= 0 && d.D.lots[f] && this.seen(d, f)) { const l = d.D.lots[f]; L.unshift({ d, i: f, x: l.x, y: a.city.hOf(d, f) + 6, z: l.z, al: stateAt(d.tl.files[f], a.t, {}).alarm, now: 1 }); } L.length = Math.min(L.length, W < 720 ? 2 : 4);
    if (a.hover) L.push({ ...a.hover, hv: 1 });
    for (const l of L) {
      V.set(l.x, l.y, l.z).project(cam); if (l.now) V.y = Math.min(V.y, W < 720 ? 0.58 : 0.82); if (V.z > 1 || Math.abs(V.x) > 0.97 || V.y < -0.97 || V.y > (W < 720 && !a.tour.on ? 0.7 : 0.97)) continue;
      let e = this.pool[n]; if (!e) { e = document.createElement('span'); $('#tags').append(e); this.pool.push(e); } n++;
      const t = base(l.d.tl.files[l.i].name); if (e.textContent !== t) e.textContent = t; e.className = l.hv ? 'hv' : l.al > 0.2 ? 'al' : l.now ? 'now' : ''; e.hidden = false; e.style.transform = `translate(${((V.x * 0.5 + 0.5) * W).toFixed(1)}px,${((0.5 - V.y * 0.5) * H).toFixed(1)}px) translate(-50%,-100%)`;
    }
    for (; n < this.pool.length; n++) this.pool[n].hidden = true;
  }
  real() {
    const a = this.a, d = a.city.cur, tl = d.tl, B = tl.tasks.filter(k => isBuild(k.k)), q = B.filter(k => k.inf).length, ck = d.s.check;
    return `<p>Every building is a real file and every crew is a real chat with Claude. The story is not invented, but not all of it was written down, so part of it had to be worked out.</p>
<h3>Recorded</h3><ul><li>Which chat did what, in what order, and when.</li><li>Which commands were run, and which went wrong. That is all an alarm means: the command ended with an error, or its output showed a crash. It does not mean the finished project is broken.</li><li>${tl.commits.length ? 'When work was saved (a “commit”), and the exact size of every file at that moment, from the project’s own history.' : 'The size of files that were written out in full.'}</li></ul>
<h3>Worked out</h3><ul><li>Most code here was written by typed commands, not by a “save file” step. What a command did to which file is read out of the command. Growth in between saves is an estimate${tl.commits.length ? ', corrected to the recorded size at the next save' : ''}.</li><li>In ${esc(title(d.name))}, ${num(q)} of ${num(B.length)} building steps have a size or a time that was worked out this way.${ck?.git ? ` Before correcting, the estimated sizes were off by ${(100 * ck.est / Math.max(1, ck.real)).toFixed(1)}% in total, and ${num(ck.seen)} of the ${num(ck.git)} files in the last save could be seen being made.` : ''}</li><li>When one command wrote several files, their order is real but the exact second of each is not.</li><li>An alarm rings at the file named in the error. If none was named, it rings at the last file that crew touched.</li></ul>
<h3>For show</h3><ul><li>How many workers, vans and cranes there are, the routes they take, the weather, and what each building looks like. One crew is one chat, however many people you see.</li>${(m => m ? `<li>This project is too big to draw in full: ${num(m)} of its ${num(tl.files.length)} files have no building. They are still counted in the numbers.</li>` : '')(tl.files.filter((f, i) => !d.D.lots[i]).length)}<li>One floor is 8 lines, and a very long line counts as several. Past 30 floors the scale is squeezed, so a few giant files do not hide the rest.</li><li>Hours are squeezed into a minute or two, and quiet stretches are cut short.</li><li>${tl.commits.length ? 'Buildings are dark until the work is saved. Changing one switches it off until the next save.' : 'This project has no saved history, so its buildings light up when first finished, and their sizes could not be checked.'}</li></ul>
<h3>Privacy</h3><p>${a.local ? 'The logs are read on this computer and stay here. This app keeps file names, sizes, times and kinds of work. It does not keep anything that was said, the commands, or their output. If you give a crew a job, your words go straight to the Claude app and are not kept here.' : 'This copy holds only file names, line counts, kinds of step, and how long after the start each one happened.'}</p>`;
  }
}
