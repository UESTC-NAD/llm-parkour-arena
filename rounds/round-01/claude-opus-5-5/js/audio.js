// Procedural music + SFX, 100% WebAudio synthesis. No samples.
'use strict';
const SFX = (() => {
  let ctx = null, master, music, sfx, rev, dly, noiseBuf, pulse25, pulse12;
  let world = 0, step = 0, nextT = 0, timer = null, muted = false, duck = 1;
  const BPM = 118, S16 = 60 / BPM / 4;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  // deterministic RNG so melodies are stable per world
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function impulse(sec, decay) {
    const len = ctx.sampleRate * sec, b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }
  function pulseWave(duty) {
    const n = 64, re = new Float32Array(n), im = new Float32Array(n);
    for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
    return ctx.createPeriodicWave(re, im);
  }

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    master = ctx.createGain(); master.gain.value = 0.85; master.connect(comp); comp.connect(ctx.destination);
    music = ctx.createGain(); music.gain.value = 0.55; music.connect(master);
    sfx = ctx.createGain(); sfx.gain.value = 0.75; sfx.connect(master);
    rev = ctx.createConvolver(); rev.buffer = impulse(2.6, 2.4); const rg = ctx.createGain(); rg.gain.value = 0.32; rev.connect(rg); rg.connect(master);
    dly = ctx.createDelay(1.0); dly.delayTime.value = S16 * 3; const fb = ctx.createGain(); fb.gain.value = 0.38; const dlp = ctx.createBiquadFilter(); dlp.frequency.value = 2600;
    dly.connect(dlp); dlp.connect(fb); fb.connect(dly); const dw = ctx.createGain(); dw.gain.value = 0.3; dlp.connect(dw); dw.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    pulse25 = pulseWave(0.25); pulse12 = pulseWave(0.125);
    nextT = ctx.currentTime + 0.08; step = 0;
    timer = setInterval(schedule, 25);
  }

  function tone(f, t, dur, o = {}) {
    const osc = ctx.createOscillator();
    if (o.wave) osc.setPeriodicWave(o.wave); else osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || dur));
    if (o.detune) osc.detune.value = o.detune;
    if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + dur * 0.5); l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + dur + 0.1); }
    const g = ctx.createGain(), a = o.a || 0.004, pk = o.g || 0.2;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + a);
    if (o.sus) { g.gain.setValueAtTime(pk, t + dur - (o.r || 0.1)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
    else g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    let n = osc;
    if (o.lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = o.q || 1; fl.frequency.setValueAtTime(o.lp, t); if (o.lp2) fl.frequency.exponentialRampToValueAtTime(o.lp2, t + (o.lpT || dur)); osc.connect(fl); n = fl; }
    n.connect(g); g.connect(o.dest || music);
    if (o.send) { const s = ctx.createGain(); s.gain.value = o.send; g.connect(s); s.connect(rev); }
    if (o.dly) { const s = ctx.createGain(); s.gain.value = o.dly; g.connect(s); s.connect(dly); }
    osc.start(t); osc.stop(t + a + dur + 0.1);
  }
  function noise(t, dur, o = {}) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = o.ft || 'highpass'; fl.frequency.setValueAtTime(o.f || 6000, t); fl.Q.value = o.q || 0.8;
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + (o.fT || dur));
    const g = ctx.createGain(), a = o.a || 0.002, pk = o.g || 0.1;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    src.connect(fl); fl.connect(g); g.connect(o.dest || music);
    if (o.send) { const s = ctx.createGain(); s.gain.value = o.send; g.connect(s); s.connect(rev); }
    src.start(t, Math.random() * 1.5); src.stop(t + a + dur + 0.05);
  }
  const kick = (t, g = 0.7, f = 150) => tone(f, t, 0.32, { g, f2: 42, glide: 0.12 });
  const snare = (t, g = 0.25) => { noise(t, 0.16, { ft: 'bandpass', f: 1900, q: 0.7, g, send: 0.25 }); tone(210, t, 0.08, { g: g * 0.6, f2: 140 }); };
  const hat = (t, g = 0.05, d = 0.035) => noise(t, d, { f: 8000, g });
  const clap = (t, g = 0.2) => { for (let i = 0; i < 3; i++) noise(t + i * 0.011, 0.06 + i * 0.03, { ft: 'bandpass', f: 1300, q: 1.2, g, send: 0.3 }); };

  // ---------- seeded patterns ----------
  const R1 = rng(7), R2 = rng(21), R3 = rng(99);
  const toonScale = [0, 2, 4, 7, 9, 12, 14, 16];
  const toonMel = Array.from({ length: 64 }, (_, i) => (i % 2 === 0 && R1() < 0.8) || R1() < 0.2 ? toonScale[Math.floor(R1() * toonScale.length)] : null);
  const insen = [0, 1, 5, 7, 10, 12, 13, 17, 19];
  const kotoPat = Array.from({ length: 64 }, (_, i) => (i % 4 === 0 && R2() < 0.75) || R2() < 0.16 ? insen[Math.floor(R2() * insen.length)] : null);
  const chipMel = Array.from({ length: 64 }, (_, i) => (R3() < 0.72 ? Math.floor(R3() * 4) : null));

  function playStep(s, t) {
    const st = s % 16, bar = Math.floor(s / 16) % 4, i64 = s % 64;
    if (world === 0) { // NEON synthwave: Am F C G
      const roots = [45, 41, 48, 43], q = [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7]][bar], r = roots[bar];
      if (st % 2 === 0) tone(mtof(r + ([0, 0, 12, 0, 0, 12, 0, 12][st / 2])), t, 0.16, { type: 'sawtooth', g: 0.16, lp: 900, lp2: 220, q: 6 });
      const arp = [0, 1, 2, 3, 2, 1, 0, 1][st % 8], nn = arp === 3 ? r + 36 : r + 24 + q[arp];
      tone(mtof(nn), t, 0.11, { wave: pulse25, g: 0.045, lp: 3200, dly: 0.6 });
      if (st === 0) q.forEach((iv, k) => tone(mtof(r + 12 + iv), t, S16 * 16, { type: 'sawtooth', g: 0.028, a: 0.25, sus: 1, r: 0.4, lp: 1400, detune: (k - 1) * 9, send: 0.5 }));
      if (st % 4 === 0) kick(t, 0.75);
      if (st === 4 || st === 12) snare(t, 0.22);
      if (st % 2 === 1) hat(t, 0.05); else hat(t, 0.02);
    } else if (world === 1) { // TOON: C G Am F, marimba
      const roots = [48, 43, 45, 41], r = roots[bar];
      const m = toonMel[i64]; if (m !== null) { const f = mtof(72 + m); tone(f, t, 0.32, { g: 0.13, send: 0.2 }); tone(f * 4, t, 0.06, { g: 0.03 }); }
      if ([0, 6, 8, 14].includes(st)) tone(mtof(r + 12 + (st === 6 ? 7 : 0)), t, 0.22, { type: 'triangle', g: 0.24 });
      hat(t, st % 2 ? 0.035 : 0.015, 0.025);
      if (st === 0 || st === 8) kick(t, 0.5, 120);
      if (st === 4 || st === 12) clap(t, 0.13);
      if (st === 0 && bar === 0) [0, 4, 7, 12].forEach((iv, k) => tone(mtof(84 + iv), t + k * S16 * 0.5, 0.5, { g: 0.03, send: 0.6 }));
    } else if (world === 2) { // INK: in-sen scale, koto, taiko, shakuhachi
      const k = kotoPat[i64];
      if (k !== null) { const f = mtof(57 + k); tone(f, t, 0.9, { type: 'sawtooth', g: 0.07, lp: 3600, lp2: 500, lpT: 0.4 }); tone(f * 2, t, 0.5, { g: 0.03, send: 0.5 }); }
      if (st === 0) tone(110, t, 0.6, { g: 0.85, f2: 52, glide: 0.25, send: 0.3 }), noise(t, 0.12, { ft: 'lowpass', f: 500, g: 0.3 });
      if (st === 10) tone(120, t, 0.45, { g: 0.5, f2: 58, glide: 0.2 });
      if (bar === 3 && st >= 12) tone(140, t, 0.2, { g: 0.35, f2: 70 });
      if (st === 6 || st === 14) noise(t, 0.03, { ft: 'bandpass', f: 1700, q: 6, g: 0.18 });
      if (st === 0 && (bar === 0 || bar === 2)) tone(mtof(69 + [0, 7, 5, 3][bar]), t + S16 * 2, S16 * 14, { g: 0.05, a: 0.35, sus: 1, r: 0.6, vib: 1, send: 0.7 });
    } else { // PIXEL chiptune: Am F G E
      const roots = [57, 53, 55, 52], q = [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7]][bar], r = roots[bar];
      if (st % 2 === 0) tone(mtof(r - 12 + (st % 4 === 2 ? 12 : 0)), t, 0.14, { type: 'triangle', g: 0.26 });
      const m = chipMel[i64]; if (m !== null) tone(mtof(r + 12 + (m === 3 ? 12 : q[m])), t, 0.1, { wave: pulse25, g: 0.05 });
      tone(mtof(r + 24 + q[st % 3]), t, 0.05, { wave: pulse12, g: 0.018 });
      if (st % 4 === 0) tone(160, t, 0.12, { wave: pulse25, g: 0.18, f2: 40 });
      if (st === 4 || st === 12) noise(t, 0.09, { f: 1500, g: 0.13 });
      if (st % 2 === 1) noise(t, 0.02, { f: 9000, g: 0.04 });
    }
  }
  function schedule() {
    if (!ctx) return;
    while (nextT < ctx.currentTime + 0.12) { playStep(step, nextT); nextT += S16; step++; }
  }

  const ok = () => ctx && !muted && ctx.state === 'running';
  return {
    init,
    setWorld(w) { world = w; },
    toggleMute() { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.05); return muted; },
    duck(v) { if (!ctx) return; music.gain.setTargetAtTime(0.55 * v, ctx.currentTime, 0.15); },
    jump() { if (!ok()) return; const t = ctx.currentTime; tone(280 + world * 40, t, 0.13, { wave: pulse25, g: 0.06, f2: 720, lp: 2400, dest: sfx }); noise(t, 0.12, { ft: 'bandpass', f: 900, f2: 3000, g: 0.05, dest: sfx }); },
    slide() { if (!ok()) return; noise(ctx.currentTime, 0.3, { ft: 'bandpass', f: 1400, f2: 350, q: 1.5, g: 0.14, dest: sfx }); },
    lane() { if (!ok()) return; noise(ctx.currentTime, 0.06, { ft: 'bandpass', f: 2500, f2: 5000, g: 0.05, dest: sfx }); },
    land() { if (!ok()) return; tone(95, ctx.currentTime, 0.08, { g: 0.18, f2: 50, dest: sfx }); },
    coin(n) { if (!ok()) return; const t = ctx.currentTime, b = [1046, 1175, 1318, 1568][world] * Math.pow(2, (n % 5) / 12); tone(b, t, 0.07, { g: 0.06, dest: sfx }); tone(b * 1.5, t + 0.055, 0.22, { g: 0.06, dest: sfx, send: 0.4 }); },
    crash() { if (!ok()) return; const t = ctx.currentTime; noise(t, 0.7, { ft: 'lowpass', f: 2400, f2: 200, g: 0.5, dest: sfx, send: 0.4 }); tone(130, t, 0.6, { g: 0.7, f2: 28, dest: sfx }); },
    riser(dur) { if (!ok()) return; const t = ctx.currentTime; noise(t, dur, { ft: 'bandpass', f: 300, f2: 7000, fT: dur, q: 2.5, g: 0.16, a: dur * 0.9, dest: sfx, send: 0.4 }); tone(180, t, dur, { type: 'sawtooth', f2: 900, glide: dur, g: 0.035, a: dur * 0.9, lp: 2500, dest: sfx }); },
    impact() { if (!ok()) return; const t = ctx.currentTime; tone(90, t, 1.4, { g: 1.0, f2: 26, glide: 0.5, dest: sfx }); noise(t, 1.8, { ft: 'highpass', f: 3000, f2: 600, g: 0.3, dest: sfx, send: 1.0 }); tone(mtof(81), t, 1.5, { g: 0.06, dest: sfx, send: 1 }); tone(mtof(88), t, 1.5, { g: 0.05, dest: sfx, send: 1 }); },
    get started() { return !!ctx; }
  };
})();
