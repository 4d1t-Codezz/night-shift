// Made on the spot, no recordings: damp city hum, hammer taps, an alarm, and a low swell when the lights come on. Silent until the button is pressed.
export class Sound {
  constructor() { this.on = false; }
  toggle() { this.on = !this.on; if (this.on && !this.x) this.make(); if (this.x) { this.x.resume(); this.g.gain.linearRampToValueAtTime(this.on ? 0.5 : 0, this.x.currentTime + 0.3); } return this.on; }
  make() { const x = this.x = new AudioContext(), g = this.g = x.createGain(); g.gain.value = 0; g.connect(x.destination); const b = x.createBuffer(1, x.sampleRate * 3, x.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.985 + (Math.random() * 2 - 1) * 0.03; d[i] = l; } this.noise = b; const s = x.createBufferSource(); s.buffer = b; s.loop = true; const f = x.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; const h = x.createGain(); h.gain.value = 0.9; s.connect(f).connect(h).connect(g); s.start(); }
  ping(fr, v, len, type = 'triangle') { if (!this.on) return; const x = this.x, o = x.createOscillator(), g = x.createGain(), t = x.currentTime; o.type = type; o.frequency.value = fr; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(1e-4, t + len); o.connect(g).connect(this.g); o.start(); o.stop(t + len); }
  tap() { this.ping(900 + Math.random() * 1400, 0.035, 0.09); this.ping(240 + Math.random() * 80, 0.05, 0.06, 'square'); }
  alarm() { for (let i = 0; i < 3; i++) setTimeout(() => this.ping(i % 2 ? 520 : 660, 0.07, 0.26, 'sawtooth'), i * 260); }
  lights() { [98, 147, 196, 294].forEach((f, i) => setTimeout(() => this.ping(f, 0.11, 2.6, 'sine'), i * 90)); }
}
