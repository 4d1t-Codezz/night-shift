import './style.css'; import { City } from './world/city.js'; import { Director } from './director.js';
const all = (await (await fetch('/api/city')).json()).projects; const canvas = document.querySelector('#view'); const city = new City(canvas), dir = new Director(city, canvas); city.load(all);
const n = all.findIndex(p => p.name === (new URLSearchParams(location.search).get('p') || 'hoverslam')); city.focus(n, 0); let t = 0, speed = 1, last = performance.now();
const A = window.A = { city, dir, seek(x) { t = x; city.update(t, -1, dir.look); dir.hold = 0; }, set speed(v) { speed = v; }, get t() { return t; }, run(s, dt = 1 / 30) { for (let i = 0; i < s / dt; i++) frame(dt); }, hold: false };
function frame(rdt) { city.rdt = rdt; const dt = Math.min(rdt * speed, city.cur.tl.T - t); t += dt; city.update(t, dt, dir.look); dir.step(rdt, t); }
const fit = () => { dir.tall = innerHeight > innerWidth; city.size(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.5)); }; addEventListener('resize', fit); fit();
function loop(now) { const rdt = Math.min(0.1, (now - last) / 1000); last = now; if (!A.hold) frame(rdt); city.render(); requestAnimationFrame(loop); } requestAnimationFrame(loop);
