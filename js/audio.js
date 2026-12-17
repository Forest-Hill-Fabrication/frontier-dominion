'use strict';
// ===== Procedural music and sound effects (Web Audio, no files needed) =====
const SND = {
  ctx: null, master: null, music: null, sfx: null, verb: null, mood: null, nextBar: 0, bar: 0, timer: null, last: {},
  vol: { master: 0.8, music: 0.5, sfx: 0.7 },
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(this.master);
    this.music = c.createGain(); this.music.connect(comp);
    this.sfx = c.createGain(); this.sfx.connect(comp);
    // reverb
    const len = c.sampleRate * 2.6, buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4); }
    this.verb = c.createConvolver(); this.verb.buffer = buf;
    const vg = c.createGain(); vg.gain.value = 0.55; this.verb.connect(vg); vg.connect(this.music);
    this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.applyVol();
    this.timer = setInterval(() => this.schedule(), 90);
  },
  applyVol() { if (!this.ctx) return; this.master.gain.value = this.vol.master; this.music.gain.value = this.vol.music * 0.55; this.sfx.gain.value = this.vol.sfx * 0.6; },
  setMood(m) { if (this.mood === m) return; this.mood = m; this.bar = 0; if (this.ctx) this.nextBar = this.ctx.currentTime + 0.15; },
  // ---- instruments
  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
  tone(type, f, t, a, d, peak, dest, verb, detune) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; if (detune) o.detune.value = detune;
    this.env(g, t, a, peak, d); o.connect(g); g.connect(dest); if (verb) { const s = c.createGain(); s.gain.value = verb; g.connect(s); s.connect(this.verb); }
    o.start(t); o.stop(t + a + d + 0.05); return o;
  },
  pad(f, t, dur, peak = 0.05) {
    const c = this.ctx, lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(1400, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(600, t + dur);
    lp.connect(this.music); const s = c.createGain(); s.gain.value = 0.6; lp.connect(s); s.connect(this.verb);
    for (const dt of [-7, 7]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(lp); o.start(t); o.stop(t + dur + 0.1); }
  },
  noise(t, dur, peak, freq, type, dest, q) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; f.type = type || 'bandpass'; f.frequency.value = freq; if (q) f.Q.value = q;
    this.env(g, t, 0.003, peak, dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + 0.05); return f;
  },
  kick(t) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); this.env(g, t, 0.002, 0.5, 0.25); o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.3); },
  // ---- music
  schedule() {
    if (!this.ctx || !this.mood || this.vol.music <= 0) return;
    const c = this.ctx; if (this.nextBar < c.currentTime) this.nextBar = c.currentTime + 0.05;
    while (this.nextBar < c.currentTime + 0.6) { this.playBar(this.nextBar, this.bar++); }
  },
  playBar(t, n) {
    const mood = this.mood; const m2f = m => 440 * Math.pow(2, (m - 69) / 12);
    if (mood === 'menu') {
      const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; const bl = 4.2; const ch = prog[n % 4];
      ch.forEach(m => this.pad(m2f(m), t, bl + 0.6, 0.035));
      this.tone('sine', m2f(ch[0] - 24), t, 0.4, bl, 0.12, this.music, 0.2);
      const mel = [76, 74, 72, 71, 72, 69, 67, 69]; if (n % 2 === 1) for (let i = 0; i < 3; i++) this.tone('triangle', m2f(mel[(n * 3 + i) % 8]), t + i * 1.2 + 0.4, 0.05, 1.3, 0.04, this.music, 0.7);
      this.nextBar = t + bl;
    } else if (mood === 'galaxy') {
      const prog = [[50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64], [45, 52, 57, 61]]; const bl = 3.6; const ch = prog[n % 4];
      ch.slice(1).forEach(m => this.pad(m2f(m), t, bl + 0.4, 0.025));
      this.tone('sine', m2f(ch[0] - 12), t, 0.2, bl * 0.9, 0.1, this.music, 0.1);
      const arp = [ch[1] + 12, ch[2] + 12, ch[3] + 12, ch[2] + 12, ch[1] + 24, ch[3] + 12, ch[2] + 12, ch[3]];
      for (let i = 0; i < 8; i++) this.tone('triangle', m2f(arp[i]), t + i * bl / 8, 0.005, 0.35, 0.03 + (i === 0 ? 0.015 : 0), this.music, 0.5);
      this.nextBar = t + bl;
    } else if (mood === 'battle') {
      const prog = [45, 45, 41, 43]; const root = prog[n % 4]; const beat = 0.21; const bl = beat * 16;
      for (let i = 0; i < 16; i++) {
        const tt = t + i * beat;
        if (i % 4 === 0 || i === 10) this.kick(tt);
        if (i % 8 === 4) this.noise(tt, 0.16, 0.22, 1800, 'bandpass', this.music, 0.8);
        if (i % 2 === 1) this.noise(tt, 0.04, 0.06, 8000, 'highpass', this.music);
        const bn = [0, 0, 12, 0, 0, 7, 0, 10][i % 8]; this.tone('sawtooth', m2f(root - 12 + bn), tt, 0.005, beat * 0.8, 0.05, this.music, 0);
      }
      [root + 12, root + 15, root + 19].forEach(m => this.pad(m2f(m), t, bl, 0.022));
      if (n % 2 === 0) { const mel = [root + 24, root + 27, root + 26, root + 22]; mel.forEach((m, i) => this.tone('square', m2f(m), t + i * beat * 4, 0.01, beat * 3.5, 0.018, this.music, 0.4)); }
      this.nextBar = t + bl;
    } else if (mood === 'victory') {
      const seq = [60, 64, 67, 72, 67, 72, 76]; seq.forEach((m, i) => this.tone('triangle', m2f(m), t + i * 0.18, 0.01, 0.6, 0.07, this.music, 0.5));
      [60, 64, 67].forEach(m => this.pad(m2f(m), t + 1.2, 3, 0.04)); this.nextBar = t + 5; this.mood = null;
    } else if (mood === 'defeat') {
      const seq = [64, 62, 60, 59, 57]; seq.forEach((m, i) => this.tone('triangle', m2f(m), t + i * 0.45, 0.02, 0.9, 0.06, this.music, 0.6));
      [45, 48, 52].forEach(m => this.pad(m2f(m), t + 1.8, 3.5, 0.04)); this.nextBar = t + 6; this.mood = null;
    } else this.nextBar = t + 1;
  },
  // ---- sound effects
  play(name, vol = 1) {
    if (!this.ctx || this.vol.sfx <= 0) return; const c = this.ctx, t = c.currentTime, now = performance.now();
    if (this.last[name] && now - this.last[name] < 45) return; this.last[name] = now; const d = this.sfx;
    const sweep = (type, f0, f1, dur, pk) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); this.env(g, t, 0.004, pk * vol, dur); o.connect(g); g.connect(d); o.start(t); o.stop(t + dur + 0.05); };
    switch (name) {
      case 'click': sweep('square', 900, 600, 0.05, 0.05); break;
      case 'hover': sweep('sine', 1400, 1300, 0.03, 0.02); break;
      case 'select': sweep('triangle', 600, 900, 0.08, 0.08); break;
      case 'move': sweep('triangle', 500, 380, 0.1, 0.08); break;
      case 'laser': sweep('sawtooth', 1800 + Math.random() * 400, 300, 0.12, 0.035); break;
      case 'plasma': sweep('square', 700 + Math.random() * 200, 120, 0.16, 0.04); this.noise(t, 0.08, 0.03 * vol, 3000, 'highpass', d); break;
      case 'heavy': sweep('sawtooth', 300, 60, 0.3, 0.07); this.noise(t, 0.2, 0.06 * vol, 900, 'lowpass', d); break;
      case 'rifle': sweep('square', 1200 + Math.random() * 300, 200, 0.07, 0.03); break;
      case 'rocket': this.noise(t, 0.35, 0.06 * vol, 1200, 'bandpass', d, 2); sweep('sine', 200, 700, 0.3, 0.03); break;
      case 'boom': { const f = this.noise(t, 0.7, 0.3 * vol, 600, 'lowpass', d); f.frequency.setValueAtTime(1200, t); f.frequency.exponentialRampToValueAtTime(80, t + 0.6); sweep('sine', 120, 30, 0.5, 0.25); break; }
      case 'smallboom': { const f = this.noise(t, 0.3, 0.12 * vol, 1500, 'lowpass', d); f.frequency.exponentialRampToValueAtTime(200, t + 0.3); break; }
      case 'hit': this.noise(t, 0.05, 0.05 * vol, 2500, 'bandpass', d, 3); break;
      case 'bite': this.noise(t, 0.1, 0.1 * vol, 500, 'bandpass', d, 2); sweep('sawtooth', 200, 90, 0.1, 0.05); break;
      case 'roar': { const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(90, t); o.frequency.linearRampToValueAtTime(60, t + 1.2); this.env(g, t, 0.15, 0.2 * vol, 1.1); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; o.connect(f); f.connect(g); g.connect(d); o.start(t); o.stop(t + 1.4); this.noise(t, 1.2, 0.1 * vol, 300, 'bandpass', d); break; }
      case 'heal': [880, 1108, 1318].forEach((f, i) => this.tone('sine', f, t + i * 0.06, 0.01, 0.25, 0.04 * vol, d, 0)); break;
      case 'build': [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, t + i * 0.07, 0.01, 0.3, 0.06 * vol, d, 0)); break;
      case 'alert': [880, 660, 880, 660].forEach((f, i) => this.tone('square', f, t + i * 0.14, 0.01, 0.12, 0.05 * vol, d, 0)); break;
      case 'warp': sweep('sine', 120, 1400, 0.6, 0.08); this.noise(t, 0.6, 0.05 * vol, 2000, 'bandpass', d); break;
      case 'research': [659, 880, 1318].forEach((f, i) => this.tone('sine', f, t + i * 0.1, 0.01, 0.5, 0.05 * vol, d, 0)); break;
      case 'capture': [392, 523, 659, 784].forEach((f, i) => this.tone('triangle', f, t + i * 0.12, 0.01, 0.6, 0.07 * vol, d, 0)); break;
      case 'lose': [440, 392, 330].forEach((f, i) => this.tone('triangle', f, t + i * 0.18, 0.01, 0.5, 0.07 * vol, d, 0)); break;
      case 'promote': [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone('square', f, t + i * 0.11, 0.01, 0.35, 0.04 * vol, d, 0)); break;
      case 'grenade': this.noise(t, 0.08, 0.04 * vol, 3000, 'highpass', d); break;
      case 'smoke': this.noise(t, 0.8, 0.06 * vol, 700, 'lowpass', d); break;
      case 'zap': sweep('sawtooth', 2400, 200, 0.25, 0.06); this.noise(t, 0.25, 0.08 * vol, 4000, 'highpass', d); break;
      case 'launch': sweep('sawtooth', 200, 900, 0.4, 0.05); break;
    }
  },
};
