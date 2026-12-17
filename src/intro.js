// The opening: what you are looking at, one idea a step, shown on the real city. A second set of steps, behind a button, tells what was hard to make.
// Every number is read from the running app.
import { base, title, dur, job, doing, ABOUT } from './plain.js'; import { isBuild } from './timeline.js'; import { floors } from './rules.js'; import { $ } from './ui.js';
const num = v => Math.round(v).toLocaleString('en-US'), esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
export class Tour {
  constructor(app) {
    this.a = app; this.i = -1; this.steps = []; this.on = false;
    $('#tNext').onclick = () => this.i === this.steps.length - 1 ? this.end() : this.go(this.i + 1); $('#tBack').onclick = () => this.go(this.i - 1); $('#tSkip').onclick = () => this.end();
    const C = () => app.city.cur, squads = () => C().crews.squads, file = i => C().tl.files[i], now = (f, t) => f.steps.filter(s => s.p0 <= t), lines = i => { const s = now(file(i), app.t).at(-1); return s ? s.n0 + (s.n1 - s.n0) * Math.min(1, (app.t - s.p0) / (s.p1 - s.p0)) : 0; };
    const city = { on: () => { const d = C(); app.seek(d.tl.T - 0.1); app.speed = 0; this.view(d.x, 16, d.z, d.size * 1.5, 0.34, 0.8, 0.06, true); } };
    const grow = () => { this.mark = this.f; const d = C(), f = d.tl.files[this.f], l = d.D.lots[this.f], a = Math.max(0, f.born - 1.6); app.seek(a); app.speed = 0.8; this.loop = [a, Math.min(d.tl.T, f.steps[Math.min(5, f.steps.length - 1)].p1 + 2.5)]; this.view(l.x, 38, l.z, 150, ...this.clear(this.f, ...this.loop, l.x, 38, l.z, 150, 0.24, l.sx > 0 ? 0.5 : 2.6)); };
    // What am I looking at? One idea a step.
    this.what = () => [
      {
        h: 'Watch an AI build something', next: 'Show me', ...city,
        t: () => { const d = C(), about = ABOUT[d.name]; return `<p>Claude is an AI that writes software, and it keeps a log of every step it takes. Night Shift turns that log into a city, so you can <b>watch the work happen</b> without reading any code.</p><p>This city is <b>${title(d.name)}</b>${about ? `, ${about}` : ', one of the projects on this computer'}. It took ${dur(d.tl.span)} to make. These steps really happened.</p>`; },
      },
      {
        h: 'Each building is a file', on: grow,
        t: () => { const f = file(this.f), say = job(C().name, f.name, f.kind); return `<p>Software is made of files full of written instructions. Here every file is a building, and it <b>gets taller as more is written in it</b>.</p><p>This one is <b>${base(f.name)}</b>. Its job: ${say[0].toLowerCase() + say.slice(1)}.</p>`; },
        fig: [['lines written', () => num(lines(this.f))], ['floors', () => num(lines(this.f) ? floors(lines(this.f)) : 0)]],
      },
      {
        h: 'Each crew is a chat with Claude', t: () => { const k = this.k; return `<p>Somebody asks Claude for something, and a crew gets to work. <b>Where the crew is, that is the file Claude is working on.</b></p>${k ? `<p>Right here, ${esc(doing(k, C().tl.files)).replace(/^Crew/, 'crew')}.</p>` : ''}<p>With several chats open at once, several crews build at the same time.</p>`; },
        on: () => { const d = C(), k = this.k; if (!k) return city.on(); const l = d.D.lots[k.f], z = [k.p + 0.1, Math.min(d.tl.T - 0.1, k.p + k.q + 0.6)], y = (floors(Math.max(1, k.n0)) + floors(k.n)) * 1.8 + 2; this.mark = k.f; app.seek(z[0]); app.speed = 0.45; this.loop = z; this.view(l.x, y, l.z, 58, ...this.clear(k.f, ...z, l.x, y, l.z, 58, 0.55, l.sx > 0 ? 0.4 : 2.7)); },
      },
      ...this.x ? [{
        h: 'A red alarm means trouble', t: () => '<p>Claude tries things out as it goes, and sometimes a command ends in an error. Then <b>an alarm goes off</b> at the file it was about.</p><p>That is a normal part of the job. It does not mean the finished project is broken.</p>',
        on: () => { this.mark = this.x.f; const d = C(), l = d.D.lots[this.x.f], z = [Math.max(0, this.x.p - 1), Math.min(d.tl.T - 0.1, this.x.p + 5)]; app.seek(z[0]); app.speed = 0.8; this.loop = z; this.view(l.x, 18, l.z, 120, ...this.clear(this.x.f, ...z, l.x, 18, l.z, 120, 0.26, 0.7)); },
      }] : [],
      {
        h: C().tl.commits.length ? 'Lights on means it’s saved' : 'Lights on means it’s done', next: 'Start the replay', on: () => this.lights(),
        t: () => `<p>${C().tl.commits.length ? 'New buildings stay dark. When the work is saved for good, <b>the power comes on</b>.' : 'A building is dark while it is new. When its first work is done, <b>the lights come on</b>.'}${this.x ? '' : ' If something goes wrong on the way, a red alarm goes off.'}</p><p>That’s all you need. Now watch the whole project go up, from an empty lot to the finished city, in ${Math.round(C().tl.T)} seconds.</p>`,
      },
    ];
    // Behind the scenes: what was hard about making this, for anyone who wants to know.
    this.made = () => [
      {
        h: 'Claude never wrote this story down', t: () => `<p>All it left is messy logs. Mostly it types long commands, and nothing says “I just made this file bigger”. That has to be <b>worked out from each command</b>, then checked against the project’s saved history.</p><p>Watch one file, <b>${base(file(this.f).name)}</b>, go up.</p>`, on: grow,
        fig: [['lines written', () => num(lines(this.f))], ['steps found so far', () => num(now(file(this.f), app.t).length)]],
      },
      {
        h: 'A building may never move', t: () => '<p>New files keep turning up, and nobody knows how many are coming. Each one gets a plot that is <b>never given away again</b>, close to files from the same folder. The city can grow in any direction, and what you already know stays where it was.</p>',
        fig: [['buildings', () => num(C().tl.files.filter(f => f.born <= app.t && f.gone > app.t).length)], ['have moved', () => num(this.moved())]],
        on: () => { const d = C(); app.seek(0); app.speed = 7; this.loop = [0, d.tl.T]; this.was = new Map(); this.view(d.x, 0, d.z, d.size * 1.95, 1.12, 1.57, 0.02); },
      },
      {
        h: 'Everybody has to get there', next: 'Start the replay', t: () => '<p>Many jobs run at once. Every van <b>finds its own way</b> through the streets, keeps its distance and queues at crossings. Nobody walks through a wall. They set off early, because the replay knows what is coming.</p><p>The lines are the routes they are driving right now.</p>',
        fig: [['vans driving', () => num(squads().filter(q => q.van.moving).length)], ['of them waiting', () => num(squads().filter(q => q.van.moving && q.van.v < 1).length)], ['people on foot or at work', () => num(squads().reduce((s, q) => s + q.men.filter(m => m.on).length, 0))]],
        on: () => { const d = C(), at = this.busy(); app.seek(at); app.speed = 0.7; app.city.site.showRoutes = true; this.loop = [at, Math.min(d.tl.T, at + 14)]; this.view(d.x, 4, d.z, 250, 0.95, 0.5); },
      },
    ];
  }
  // points the camera, leaving room for the text on wide screens
  place(x, y, z, r, az) { const tall = this.a.dir.tall; r *= tall ? 1.55 : 1; const o = innerWidth > 900 ? r * 0.17 : 0; return { x: x + Math.sin(az) * o * -1, y: tall ? y - r * 0.12 : y, z: z + Math.cos(az) * o, r }; }
  view(x, y, z, r, el, az, drift = 0.04, snap = false) { const a = this.a; a.dir.auto = true; a.dir.script = { key: 'tour', ...this.place(x, y, z, r, az), el, az, drift, snap, w: 1.4 }; }
  // the same shot, turned so that no other building stands in front of the one the text is about
  clear(f, t0, t1, x, y, z, r, el, az) { const [a, e] = this.a.dir.clearest(this.a.city.cur, f, t0, t1, az, el, q => this.place(x, y, z, r, q)); return [e, a]; }
  lights() { const a = this.a, d = a.city.cur, m = d.tl.commits[0]; if (m === undefined) { a.speed = 1; this.loop = [0, d.tl.T]; return this.view(d.x, 10, d.z, d.size * 1.5, 0.4, 0.9); } a.seek(Math.max(0, m - 1.6)); a.speed = 0.6; this.loop = [m - 1.6, Math.min(d.tl.T, m + 5)]; this.view(d.x, 8, d.z, a.dir.reach(d, m) * 1.7, 0.4, 0.9); }
  busy() { const T = this.a.city.cur.tl.tasks.filter(k => isBuild(k.k) && k.f >= 0); let b = 0, at = 8; for (let t = 8; t < this.a.T - 18; t += 2) { const n = T.filter(k => k.p > t && k.p < t + 12).length; if (n > b) { b = n; at = t; } } return at; }
  moved() { let n = 0; this.a.city.cur.D.lots.forEach((l, i) => { if (!l) return; const k = l.x + ',' + l.z; if (!this.was.has(i)) this.was.set(i, k); else if (this.was.get(i) !== k) n++; }); return n; }
  open(which = 'what') {
    const a = this.a, { tl, D } = a.city.cur; this.on = true; a.ui.close();
    const good = tl.files.map((f, i) => [i, f.steps.length * 10 + Math.min(200, f.steps.at(-1)?.n1 || 0) - (f.born < 3 ? 60 : 0)]).filter(([i]) => D.lots[i] && tl.files[i].kind === 'code' && tl.files[i].steps.length); this.f = (good.sort((x, y) => y[1] - x[1])[0] || [0])[0];
    this.x = tl.tasks.find(k => k.k === 'fail' && k.f >= 0 && D.lots[k.f] && k.p > 2);
    // a good moment to see a crew at work: more being added to a building that already stands, with the crew on the roof
    this.k = tl.tasks.filter(k => (k.k === 'add' || k.k === 'redo') && k.f >= 0 && D.lots[k.f] && k.p > 8 && k.p < tl.T - 6 && !tl.crews[k.c]?.helper).map(k => [k, k.q * 12 - Math.abs(floors(k.n) - 8) * 5 + Math.min(40, k.n - k.n0) * 0.5 - (k.f === this.f ? 15 : 0)]).sort((x, y) => y[1] - x[1])[0]?.[0];
    this.steps = this[which](); document.body.classList.add('touring'); $('#tour').hidden = false; a.play(true); this.go(0);
  }
  go(i) {
    if (i < 0 || i >= this.steps.length) return; this.i = i; const s = this.steps[i]; $('.bar i').style.width = (i + 1) / this.steps.length * 100 + '%'; this.loop = null; this.mark = -1; this.a.city.site.showRoutes = false;
    $('#tBody').innerHTML = `<h2>${s.h}</h2>${s.t()}${s.fig ? '<div class="fig">' + s.fig.map(([k], n) => `<div><b data-n="${n}"></b>${k}</div>`).join('') + '</div>' : ''}`; $('#tBack').hidden = !i; $('#tNext').textContent = s.next || 'Next'; $('#tSkip').hidden = i === this.steps.length - 1; s.on(); this.acc = 0;
  }
  tick(dt) {
    const a = this.a, s = this.steps[this.i]; if (this.loop && a.t >= this.loop[1] - 0.02) a.seek(Math.max(0, this.loop[0]));
    if ((this.acc -= dt) < 0 && s.fig) { this.acc = 0.1; s.fig.forEach(([, f], n) => { const e = $(`#tBody [data-n="${n}"]`); if (e) e.textContent = f(); }); } a.ui.labels();
  }
  end() { const a = this.a; this.on = false; this.loop = null; try { localStorage.seenNightShift = 1; } catch {} a.city.site.showRoutes = false; document.body.classList.remove('touring'); $('#tour').hidden = true; a.dir.script = null; a.start(); }
}
