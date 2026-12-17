import '@fontsource-variable/archivo/wdth.css'; import './style.css'; import * as THREE from 'three';
import { City } from './world/city.js'; import { Director } from './director.js'; import { UI, $ } from './ui.js'; import { Tour } from './intro.js'; import { Sound } from './sound.js'; import { Live } from './live.js'; import { Job } from './job.js'; import { title, dur, ABOUT } from './plain.js';
const q = new URLSearchParams(location.search), FINISHED = { hoverslam: ['Play the finished game', 'https://4d1t-codezz.github.io/hoverslam/'], 'harvey-flood': ['Open the finished flood replay', 'https://4d1t-codezz.github.io/harvey-3d/'] };

// On this computer the local server has every project. A copy without the server falls back to the exported replays, which hold only allow-listed facts.
async function stories() {
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) try { const r = await fetch('api/city'); if (r.ok && /json/.test(r.headers.get('content-type'))) return [(await r.json()).projects, true]; } catch {}
  const ix = await (await fetch('replays/index.json')).json(); return [await Promise.all(ix.map(async n => (await fetch(`replays/${n}.json`)).json())), false];
}
let [list, local] = await stories();
const canvas = $('#view'), city = new City(canvas), dir = new Director(city, canvas); let last = performance.now(), slow = 0, tier = 0, since = 0;

const A = window.A = {
  city, dir, local, mode: 'replay', t: 0, T: 60, speed: 1, playing: true, drag: false, hover: null, hold: false,
  open(i) { city.focus(i, 0); A.T = city.cur.tl.T; A.ui.project(); dir.goal = null; A.start(); },
  start() { A.speed = 1; $('#bSpeed').textContent = '1×'; $('#end').hidden = true; $('#deck').hidden = $('#stats').hidden = false; dir.auto = true; dir.hold = 0; dir.onfree(true); A.seek(0); A.play(true); },
  seek(t) { A.t = Math.max(0, Math.min(A.T, t)); city.update(A.t, -1, dir.look); dir.hold = Math.min(dir.hold, 0.2); if (A.t < A.T - 0.2) { A.ended = false; $('#end').hidden = true; } },
  play(p) { if (p && A.mode === 'replay' && A.t >= A.T - 0.05 && !A.tour.on) A.seek(0); A.playing = p; },
  pick(id) { city.b.mat.uniforms.uPick.value = id; },
  timeOf: d => d === city.cur ? A.t : d.t,
  async setMode(m) {
    if (m === A.mode) return; A.mode = m; document.body.classList.toggle('live', m === 'live'); for (const b of $('#mode').children) b.classList.toggle('on', b.dataset.m === m);
    $('#crews').hidden = m !== 'live'; $('#end').hidden = true; A.ui.close(); $('#say').textContent = ''; if (m === 'live') { $('#deck').hidden = false; await A.live.start(); } else { A.live.stop(); A.load(A.live.fresh || list, city.cur.name); A.start(); }
  },
  load(l, name) { list = l; city.load(l); const i = l.findIndex(p => p.name === name); city.focus(Math.max(0, i), 0); A.T = city.cur.tl.T; A.ui.project(); },
  run(s, dt = 1 / 30) { for (let i = 0; i < s / dt; i++) frame(dt); A.ui.acc = 0; A.ui.tick(0.2); }, // for tests: move on by hand
};
A.ui = new UI(A); A.tour = new Tour(A); A.sound = new Sound(); A.live = new Live(A); A.job = new Job(A); A.load(list, q.get('p') || 'hoverslam'); $('#mode').hidden = !local;
for (const b of $('#mode').children) { b.classList.toggle('on', b.dataset.m === 'replay'); b.onclick = () => A.setMode(b.dataset.m); }
$('#bHow').onclick = async () => { await A.setMode('replay'); A.tour.open(); }; $('#bMade').onclick = async () => { $('#dReal').close(); await A.setMode('replay'); A.tour.open('made'); };
const key = $('#key'); try { key.open = localStorage.keyShut !== '1'; } catch {} key.addEventListener('toggle', () => { try { localStorage.keyShut = key.open ? '0' : '1'; } catch {} });
$('#bSound').onclick = () => { const on = A.sound.toggle(); $('#bSound').textContent = on ? 'Sound on' : 'Sound off'; $('#bSound').setAttribute('aria-pressed', on); };

// pointing and clicking
const ray = new THREE.Raycaster(), P = new THREE.Vector2(), V = new THREE.Vector3(); let down = null;
const under = e => { P.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(P, city.cam); return city.pick(ray.ray.origin, ray.ray.direction); };
function crewAt(e) {
  let best = null, bd = 17; for (const d of city.active) {
    const see = (x, y, z, c) => { V.set(x, y, z).project(city.cam); if (V.z > 1) return; const r = Math.hypot((V.x * 0.5 + 0.5) * innerWidth - e.clientX, (0.5 - V.y * 0.5) * innerHeight - e.clientY); if (r < bd) { bd = r; best = [d, c]; } };
    for (const s of d.crews.squads) { if (s.van.moving || s.mode !== 'home') see(s.van.x, 1.4, s.van.z, s.c); for (const m of s.men) if (m.on) see(m.x, m.y + 1, m.z, s.c); } for (const o of d.crews.drones) see(o.x, o.y, o.z, o.c);
  } return best;
}
canvas.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons || A.tour.on) return; const h = under(e), c = crewAt(e); canvas.classList.toggle('hit', !!(h || c)); A.hover = h && !c ? { d: h[0], i: h[1], x: h[0].D.lots[h[1]].x, y: city.hOf(...h) + 5, z: h[0].D.lots[h[1]].z } : null; });
canvas.addEventListener('pointerleave', () => { A.hover = null; }); canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || A.tour.on) return; const c = crewAt(e), h = c ? null : under(e); if (c) A.ui.crew(...c); else if (h) A.ui.building(...h); else A.ui.close(); });
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (A.tour.on) A.tour.end(); else A.ui.close(); return; } if (A.tour.on || A.mode === 'live' || e.target.closest?.('dialog,input,button,textarea,select')) return;
  if (e.key === ' ') { e.preventDefault(); A.play(!A.playing); } if (e.key === 'ArrowRight') A.seek(A.t + 3); if (e.key === 'ArrowLeft') A.seek(A.t - 3);
});

// picture quality steps down by itself if the computer cannot keep up
const TIERS = [[1.5, 0.5, true], [1, 0.5, true], [0.85, 0.35, true], [0.7, 0.3, false], [0.55, 0, false]];
const fit = () => { dir.tall = innerHeight > innerWidth * 1.05; const [pr, rf, ao] = TIERS[tier]; city.refl = rf; city.ao = ao; city.size(innerWidth, innerHeight, Math.min(devicePixelRatio, pr)); };
addEventListener('resize', fit); fit();
function frame(rdt) {
  city.rdt = rdt; let dt = 0; if (A.mode === 'live') { if (A.live.ready) { dt = rdt; A.t += dt; } A.live.tick(rdt); } else if (A.playing && !A.drag) { dt = Math.min(rdt * A.speed, A.T - A.t); A.t += dt; }
  city.update(A.t, dt, dir.look); dir.rate = A.mode === 'live' || !A.playing ? 1 : A.speed || 1; dir.live = A.mode === 'live'; dir.step(rdt, A.t); if (A.tour.on) A.tour.tick(rdt); else A.ui.tick(rdt); hear(dt);
  if (A.mode === 'replay' && !A.tour.on && A.t >= A.T - 0.02 && !A.ended) { A.ended = true; A.playing = false; finish(); }
}
let heard = null; function hear(dt) { if (!A.sound.on) return; for (const k of city.cur.doing || []) if ((k.k === 'fail' || k.k === 'commit') && k !== heard && A.t - k.p < 0.3 && A.t >= k.p) { heard = k; k.k === 'fail' ? A.sound.alarm() : A.sound.lights(); } if (dt > 0 && Math.random() < dt * 2.2 * Math.min(4, city.jobs.length + 0.3)) A.sound.tap(); }
function finish() {
  const d = city.cur, tl = d.tl, n = tl.files.filter(f => f.gone > 1e8 && f.born < 1e8).length, p = FINISHED[d.name], E = $('#end'), act = E.querySelector('.act'); E.querySelector('h2').textContent = `${title(d.name)} is finished`; act.innerHTML = '';
  E.querySelector('p').textContent = (ABOUT[d.name] ? `You just watched Claude make ${ABOUT[d.name]}. ` : '') + `${n} files, made over ${dur(tl.span)}, shown in ${Math.round(tl.T)} seconds.` + (p ? ' You can open the finished thing:' : '');
  if (p) { const a = document.createElement('a'); a.className = 'main'; a.href = p[1]; a.target = '_blank'; a.rel = 'noopener'; a.textContent = p[0]; act.append(a); }
  for (const [t, f] of [['Watch again', () => A.start()], ...(list.length > 1 ? [['Pick another project', () => $('#bPick').click()]] : [])]) { const b = document.createElement('button'); b.textContent = t; b.onclick = f; act.append(b); } E.hidden = false; A.ui.close(); E.hidden = false;
}
function loop(now) {
  const ms = now - last; last = now; if (!A.hold) frame(Math.min(0.1, ms / 1000)); city.render(); A.ms = (A.ms || ms) * 0.95 + ms * 0.05;
  if (document.visibilityState === 'visible' && ++since > 90) { slow = slow * 0.97 + (ms > 21 ? 0.03 : 0); if (slow > 0.5 && tier < TIERS.length - 1) { tier++; slow = since = 0; fit(); } } A.tier = tier; requestAnimationFrame(loop);
}
let seen = false; try { seen = !!localStorage.seenNightShift; } catch {} if (seen) $('#tSkip').textContent = 'Skip';
if (q.has('live') && local) A.setMode('live'); else if (q.has('skip')) A.start(); else A.tour.open();
requestAnimationFrame(loop); setTimeout(() => $('#boot').classList.add('off'), 150);
