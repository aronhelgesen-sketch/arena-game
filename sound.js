// Lyd i arenaen (Aron 24.12). Alle lydene lages her med kode, det finnes ingen lydfiler.
// Hver lyd er en liste med lag. Et lag er en tone eller sus med volumkurve og filter:
//   w: 'sine' | 'tri' | 'saw' | 'sq' | 'noise'    f: [start-Hz, slutt-Hz]    t: når laget starter    a: hvor lang tid det bruker på å komme inn
//   d: hvor lenge det ringer ut    g: styrke    lp / hp / bp: filter [start-Hz, slutt-Hz]    q: hvor smalt filteret er    am: skjelving [Hz, dybde]    vib: vibrato [Hz, dybde]
// Vil du bytte en lyd med et opptak, legg den inn i FILES: navn -> adresse. Da brukes filen i stedet.
const SND = (() => {
  // SYNTH = false: de kodelagde lydene er skrudd av (Aron 25.12, han legger inn egne lydfiler). Bare lyder som står i FILES spilles da.
  const SR = 32000, FILES = {}, SYNTH = false, ON = SYNTH || Object.keys(FILES).length > 0;
  const clang = (f, g, d) => [1, 1.51, 2.32, 2.98, 4.07].map((m, i) => ({ w: 'sine', f: [f * m, f * m * 0.995], d: d / (1 + i * 0.45), g: g / (1 + i * 0.55) }));
  const chord = (fs, t, step, d, g, w) => fs.map((f, i) => ({ w: w || 'tri', f: [f, f], t: t + i * step, a: 0.008, d, g, lp: [f * 5, f * 2] }));
  const horn = (f, t, len, g) => [{ w: 'saw', f: [f * 0.97, f], t, a: 0.05, h: len, d: 0.25, g, lp: [f * 3, f * 5], vib: [5, 0.004] }, { w: 'saw', f: [f * 1.004, f * 1.006], t, a: 0.06, h: len, d: 0.25, g: g * 0.7, lp: [f * 3, f * 4] }];
  // v = styrke, gap = minste tid mellom to like lyder, max = hvor mange like som kan spilles samtidig
  const S = {
    // menyer og kjøp
    click: { v: 0.22, gap: 0.03, max: 2, L: [{ w: 'sine', f: [900, 600], d: 0.05, g: 0.6 }, { w: 'noise', bp: [2600, 2000], q: 1.5, d: 0.03, g: 0.7 }] },
    place: { v: 0.42, gap: 0.05, max: 2, L: [{ w: 'sine', f: [150, 70], d: 0.2, g: 1 }, { w: 'noise', lp: [1400, 300], d: 0.14, g: 0.8 }, { w: 'noise', bp: [3000, 2400], q: 2, d: 0.05, g: 0.35 }] },
    coin: { v: 0.26, gap: 0.05, max: 2, L: [...clang(1900, 0.5, 0.3), ...clang(2500, 0.5, 0.4).map(l => ({ ...l, t: 0.075 }))] },
    rankup: { v: 0.32, gap: 0.1, max: 1, L: chord([523, 659, 784, 1047], 0, 0.075, 0.55, 0.55) },
    upgrade: { v: 0.36, gap: 0.1, max: 1, L: [...clang(620, 0.6, 0.6), ...clang(830, 0.5, 0.8).map(l => ({ ...l, t: 0.16 })), { w: 'noise', bp: [3500, 2500], q: 1, d: 0.06, g: 0.5 }] },
    warn: { v: 0.3, gap: 1, max: 1, L: chord([660, 660, 880], 0, 0.17, 0.28, 0.7) },
    start: { v: 0.4, gap: 1, max: 1, L: [...horn(147, 0, 0.28, 0.5), ...horn(220, 0.34, 0.6, 0.5), { w: 'sine', f: [95, 45], d: 0.6, g: 0.7 }, { w: 'sine', f: [95, 45], t: 0.34, d: 0.8, g: 0.8 }] },
    won: { v: 0.34, gap: 1, max: 1, L: [...horn(262, 0, 0.12, 0.4), ...horn(330, 0.16, 0.12, 0.4), ...horn(392, 0.32, 0.45, 0.45)] },
    lost: { v: 0.34, gap: 1, max: 1, L: [...horn(220, 0, 0.2, 0.45), ...horn(175, 0.28, 0.6, 0.45)] },
    victory: { v: 0.42, gap: 1, max: 1, L: [...horn(262, 0, 0.14, 0.35), ...horn(330, 0.18, 0.14, 0.35), ...horn(392, 0.36, 0.14, 0.35), ...horn(523, 0.54, 0.9, 0.4), ...horn(392, 0.54, 0.9, 0.25), ...horn(330, 0.54, 0.9, 0.25), { w: 'sine', f: [110, 50], t: 0.54, d: 0.9, g: 0.7 }] },
    defeat: { v: 0.42, gap: 1, max: 1, L: [...horn(196, 0, 0.3, 0.4), ...horn(185, 0.4, 0.3, 0.4), ...horn(147, 0.8, 1, 0.45), { w: 'sine', f: [70, 36], t: 0.8, d: 1.3, g: 0.8 }] },
    strike: { v: 0.3, gap: 0.05, max: 4, L: [{ w: 'sine', f: [190, 70], d: 0.18, g: 1 }, { w: 'noise', bp: [1800, 700], q: 1, d: 0.1, g: 0.8 }] },
    // nærkamp
    sword: { v: 0.2, gap: 0.05, max: 3, L: [...clang(1150, 0.4, 0.22), { w: 'noise', bp: [4200, 2600], q: 0.8, d: 0.07, g: 1 }, { w: 'sine', f: [210, 90], d: 0.08, g: 0.5 }] },
    axe: { v: 0.34, gap: 0.05, max: 3, L: [{ w: 'noise', bp: [900, 2600], q: 1.2, a: 0.05, d: 0.09, g: 0.7 }, { w: 'sine', f: [170, 60], t: 0.06, d: 0.18, g: 1 }, { w: 'noise', lp: [2600, 500], t: 0.06, d: 0.13, g: 0.9 }, ...clang(720, 0.16, 0.2).map(l => ({ ...l, t: 0.06 }))] },
    bite: { v: 0.2, gap: 0.05, max: 3, L: [{ w: 'saw', f: [190, 95], a: 0.02, d: 0.16, g: 0.5, lp: [900, 400], am: [38, 0.7] }, { w: 'noise', bp: [1900, 900], q: 1.4, t: 0.03, d: 0.06, g: 1 }] },
    claw: { v: 0.3, gap: 0.05, max: 3, L: [{ w: 'noise', bp: [2400, 800], q: 1, a: 0.015, d: 0.13, g: 0.9 }, { w: 'sine', f: [130, 55], t: 0.02, d: 0.16, g: 0.9 }] },
    talon: { v: 0.24, gap: 0.05, max: 3, L: [{ w: 'noise', bp: [1200, 4200], q: 1.3, a: 0.04, d: 0.12, g: 1 }, { w: 'noise', lp: [1500, 500], t: 0.05, d: 0.08, g: 0.6 }] },
    slam: { v: 0.5, gap: 0.07, max: 3, L: [{ w: 'sine', f: [120, 34], d: 0.42, g: 1.2 }, { w: 'noise', lp: [1500, 160], d: 0.34, g: 1 }, { w: 'noise', bp: [600, 300], q: 2, t: 0.06, d: 0.3, g: 0.4, am: [27, 0.8] }] },
    // skudd og treff
    bow: { v: 0.17, gap: 0.04, max: 4, L: [{ w: 'tri', f: [310, 170], d: 0.11, g: 0.8, vib: [60, 0.05] }, { w: 'noise', bp: [1500, 3800], q: 1.2, a: 0.01, d: 0.09, g: 0.6 }] },
    xbow: { v: 0.3, gap: 0.05, max: 3, L: [{ w: 'noise', bp: [2800, 1100], q: 1, d: 0.05, g: 1.1 }, { w: 'tri', f: [240, 80], d: 0.13, g: 0.9 }, { w: 'noise', bp: [1800, 5000], q: 1.5, t: 0.02, a: 0.01, d: 0.13, g: 0.5 }] },
    arrowhit: { v: 0.16, gap: 0.04, max: 4, L: [{ w: 'sine', f: [340, 130], d: 0.06, g: 1 }, { w: 'noise', lp: [3200, 700], d: 0.05, g: 0.9 }] },
    mortar: { v: 0.36, gap: 0.05, max: 4, L: [{ w: 'sine', f: [170, 48], d: 0.24, g: 1.2 }, { w: 'noise', lp: [1800, 200], d: 0.16, g: 0.9 }] },
    boom: { v: 0.36, gap: 0.05, max: 4, L: [{ w: 'sine', f: [110, 36], d: 0.42, g: 1 }, { w: 'noise', lp: [2600, 150], d: 0.45, g: 1.1 }, { w: 'noise', hp: [2500, 1800], d: 0.07, g: 0.4 }] },
    sling: { v: 0.36, gap: 0.1, max: 2, L: [{ w: 'saw', f: [95, 62], a: 0.03, d: 0.22, g: 0.4, lp: [700, 300], am: [24, 0.9] }, { w: 'noise', bp: [400, 1300], q: 1.2, t: 0.1, a: 0.1, d: 0.22, g: 0.9 }, { w: 'sine', f: [130, 60], t: 0.12, d: 0.15, g: 0.8 }] },
    boulder: { v: 0.55, gap: 0.08, max: 3, L: [{ w: 'sine', f: [95, 30], d: 0.6, g: 1.2 }, { w: 'noise', lp: [1900, 130], d: 0.5, g: 1.1 }, { w: 'noise', bp: [900, 400], q: 1.6, t: 0.08, d: 0.5, g: 0.55, am: [19, 0.9] }] },
    fire: { v: 0.34, gap: 0.08, max: 3, L: [{ w: 'noise', bp: [350, 1100], q: 0.7, a: 0.1, d: 0.5, g: 1.2, am: [31, 0.35] }, { w: 'noise', lp: [260, 160], a: 0.06, d: 0.45, g: 1.1 }] },
    fireball: { v: 0.3, gap: 0.06, max: 3, L: [{ w: 'noise', bp: [500, 1500], q: 0.8, a: 0.03, d: 0.26, g: 1 }, { w: 'sine', f: [210, 90], a: 0.01, d: 0.2, g: 0.6 }] },
    firehit: { v: 0.32, gap: 0.05, max: 4, L: [{ w: 'noise', lp: [2200, 220], d: 0.36, g: 1.1 }, { w: 'sine', f: [130, 45], d: 0.28, g: 0.9 }, { w: 'noise', bp: [3000, 2200], q: 1, t: 0.05, d: 0.3, g: 0.25, am: [43, 1] }] },
    bigboom: { v: 0.75, gap: 0.15, max: 2, L: [{ w: 'sine', f: [85, 24], d: 1.1, g: 1.3 }, { w: 'noise', lp: [3200, 90], d: 1, g: 1.2 }, { w: 'noise', bp: [800, 300], q: 1.2, t: 0.12, d: 0.8, g: 0.5, am: [17, 0.9] }] },
    fall: { v: 0.3, gap: 0.2, max: 2, L: [{ w: 'noise', bp: [2400, 420], q: 2.2, a: 0.5, d: 0.35, g: 1.1 }, { w: 'sine', f: [620, 150], a: 0.45, d: 0.3, g: 0.25 }] },
    // magi
    zap: { v: 0.16, gap: 0.05, max: 3, L: [{ w: 'tri', f: [980, 520], d: 0.15, g: 0.7 }, { w: 'sine', f: [1960, 1100], d: 0.12, g: 0.35 }, { w: 'noise', bp: [5200, 3400], q: 2, d: 0.08, g: 0.3 }] },
    laser: { v: 0.15, gap: 0.05, max: 3, L: [{ w: 'saw', f: [780, 260], d: 0.17, g: 0.5, lp: [2600, 700] }, { w: 'sine', f: [390, 130], d: 0.18, g: 0.7 }] },
    arcane: { v: 0.26, gap: 0.08, max: 3, L: [{ w: 'sine', f: [300, 760], a: 0.12, d: 0.24, g: 0.6, vib: [13, 0.03] }, { w: 'noise', bp: [900, 2600], q: 1.6, a: 0.15, d: 0.2, g: 0.7 }] },
    arcanehit: { v: 0.34, gap: 0.05, max: 3, L: [{ w: 'sine', f: [420, 70], d: 0.32, g: 1 }, { w: 'noise', lp: [3000, 260], d: 0.28, g: 0.9 }, { w: 'sine', f: [1250, 830], d: 0.3, g: 0.2, vib: [17, 0.02] }] },
    beam: { v: 0.34, gap: 0.1, max: 2, L: [{ w: 'saw', f: [165, 150], a: 0.03, h: 0.12, d: 0.35, g: 0.5, lp: [2600, 600], am: [46, 0.4] }, { w: 'sine', f: [660, 640], a: 0.02, d: 0.42, g: 0.4, vib: [21, 0.03] }, { w: 'noise', bp: [3600, 1500], q: 1.5, d: 0.4, g: 0.5 }] },
    heal: { v: 0.17, gap: 0.12, max: 2, L: [...chord([784, 988, 1175], 0, 0.06, 0.5, 0.45, 'sine'), { w: 'noise', bp: [5200, 6500], q: 3, a: 0.1, d: 0.3, g: 0.12 }] },
    barrier: { v: 0.3, gap: 0.15, max: 2, L: [{ w: 'sine', f: [262, 392], a: 0.12, d: 0.8, g: 0.6, vib: [6, 0.01] }, { w: 'sine', f: [393, 590], a: 0.16, d: 0.8, g: 0.4 }, { w: 'noise', bp: [1200, 3800], q: 2.5, a: 0.2, d: 0.5, g: 0.35 }] },
    poof: { v: 0.24, gap: 0.08, max: 2, L: [{ w: 'noise', bp: [700, 1900], q: 0.8, a: 0.04, d: 0.28, g: 1 }] },
    // brøl, død og ødeleggelse
    roar: { v: 0.5, gap: 0.3, max: 2, L: [{ w: 'saw', f: [125, 68], a: 0.08, h: 0.25, d: 0.5, g: 0.8, bp: [620, 330], q: 1.4, am: [29, 0.6], vib: [7, 0.05] }, { w: 'saw', f: [83, 47], a: 0.08, h: 0.25, d: 0.5, g: 0.8, lp: [520, 260], am: [23, 0.5] }, { w: 'noise', bp: [760, 420], q: 1, a: 0.1, h: 0.2, d: 0.45, g: 0.7, am: [31, 0.6] }] },
    infernal: { v: 0.55, gap: 0.3, max: 1, L: [{ w: 'saw', f: [72, 40], a: 0.1, h: 0.4, d: 0.7, g: 0.8, bp: [420, 220], q: 1.2, am: [19, 0.7] }, { w: 'noise', lp: [700, 200], a: 0.1, h: 0.3, d: 0.6, g: 0.8, am: [22, 0.6] }] },
    down: { v: 0.2, gap: 0.05, max: 3, L: [{ w: 'sine', f: [120, 48], d: 0.2, g: 1 }, { w: 'noise', lp: [900, 200], d: 0.2, g: 0.8 }] },
    stone: { v: 0.32, gap: 0.08, max: 2, L: [{ w: 'noise', bp: [1500, 600], q: 1.5, d: 0.3, g: 1, am: [33, 0.9] }, { w: 'sine', f: [150, 60], d: 0.16, g: 0.7 }] },
    castle: { v: 0.8, gap: 1, max: 1, L: [{ w: 'sine', f: [80, 24], d: 1.4, g: 1.2 }, { w: 'noise', lp: [2200, 90], d: 1.5, g: 1.2 }, { w: 'noise', bp: [800, 260], q: 1.4, t: 0.2, a: 0.1, h: 0.4, d: 1.1, g: 0.8, am: [14, 0.95] }] }
  };
  // ---------- Fra oppskrift til lyd ----------
  function render(name, seed) {
    const L = S[name].L; let rs = seed * 7919 + 17; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647, vary = 1 + (rnd() - 0.5) * 0.1;
    const len = L.reduce((m, l) => Math.max(m, (l.t || 0) + (l.a || 0.002) + (l.h || 0) + l.d), 0) + 0.01, N = Math.ceil(len * SR), out = new Float32Array(N);
    for (const l of L) {
      const n0 = Math.round((l.t || 0) * SR), a = l.a || 0.002, h = l.h || 0, dur = a + h + l.d, n = Math.min(N - n0, Math.round(dur * SR)), flt = l.lp || l.hp || l.bp, f = l.f || [1, 1];
      let ph = l.w === 'noise' ? 0 : rnd() * (l.w === 'sine' ? 0 : 1), s1 = 0, s2 = 0; const amPh = rnd() * 6.28, fl = f[0] * vary, fr = f[1] / f[0], k0 = flt ? flt[0] * vary : 0, kr = flt ? flt[1] / flt[0] : 1, R = 1 / (l.q || 0.75);
      let G = 0;
      for (let i = 0; i < n; i++) {
        const t = i / SR, p = i / n;
        ph += fl * Math.pow(fr, p) * (l.vib ? 1 + l.vib[1] * Math.sin(6.2832 * l.vib[0] * t) : 1) / SR; const q = ph - Math.floor(ph);
        let x = l.w === 'noise' ? rnd() * 2 - 1 : l.w === 'sine' ? Math.sin(6.2832 * ph) : l.w === 'tri' ? 4 * Math.abs(q - 0.5) - 1 : l.w === 'saw' ? 2 * q - 1 : q < 0.5 ? 1 : -1;
        if (flt) {   // filter som kan gli mens lyden spilles
          if (i % 16 === 0) G = Math.tan(Math.PI * Math.min(SR * 0.45, k0 * Math.pow(kr, p)) / SR);
          const hp = (x - (R + G) * s1 - s2) / (1 + G * (G + R)), bp = G * hp + s1, lp = G * bp + s2; s1 = G * hp + bp; s2 = G * bp + lp;
          x = l.lp ? lp : l.hp ? hp : bp * R;
        }
        const env = t < a ? t / a : t < a + h ? 1 : Math.exp(-5.5 * (t - a - h) / l.d) * Math.min(1, (n - i) / 200);
        out[n0 + i] += x * env * l.g * (l.am ? 1 - l.am[1] * (0.5 + 0.5 * Math.sin(6.2832 * l.am[0] * t + amPh)) : 1);
      }
    }
    let top = 0; for (let i = 0; i < N; i++) top = Math.max(top, Math.abs(out[i]));
    for (let i = 0; i < N; i++) out[i] *= 0.95 / top;
    return out;
  }
  // ---------- Avspilling ----------
  const VARS = 3, MAXV = 26, bufs = {}, live = []; let ctx = null, master = null, muted = false, vol = 0.7, todo = [];
  const level = () => muted ? 0 : vol * vol * 1.6;
  function make(name, k) {
    const d = render(name, k + 1), b = ctx.createBuffer(1, d.length, SR); b.getChannelData(0).set(d); (bufs[name] = bufs[name] || [])[k] = b;
  }
  // Nettleseren lar oss ikke lage lyd før spilleren har trykket på noe. Derfor kalles denne ved første klikk eller tast.
  function wake() {
    if (!ON) return;
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ctx = new AC(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.16;
        master = ctx.createGain(); master.gain.value = level(); master.connect(comp); comp.connect(ctx.destination);
        if (SYNTH) for (let k = 0; k < VARS; k++) for (const n in S) todo.push([n, k]);
        for (const n in FILES) fetch(FILES[n]).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(b => { bufs[n] = [b]; todo = todo.filter(q => q[0] !== n); }).catch(() => {});
        const step = () => { const t0 = performance.now(); while (todo.length && performance.now() - t0 < 5) make(...todo.shift()); if (todo.length) setTimeout(step, 12); };   // litt om gangen, så spillet ikke hakker
        step();
      }
      if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
    } catch (e) { ctx = null; }
  }
  // o: { v: styrke, pan: -1 til 1, at: sekunder til lyden skal komme, rate: tonehøyde }
  function play(name, o) {
    const s = S[name]; o = o || {}; if (SNDAPI.log) SNDAPI.log.push([name, o.at || 0, performance.now() / 1000]);
    if (!s || !ctx || muted || !vol || ctx.state !== 'running') return false;
    const now = ctx.currentTime, t = now + (o.at || 0);
    for (let i = live.length - 1; i >= 0; i--) if (live[i].end < now) live.splice(i, 1);
    let same = 0, all = 0;
    for (const q of live) { if (q.t > t + 0.5 || q.end < t) continue; all++; if (q.name === name) { if (Math.abs(q.t - t) < s.gap) return false; same++; } }
    if (same >= s.max || all >= MAXV) return false;
    if (!bufs[name]) { if (!SYNTH) return false; make(name, 0); }
    const L = bufs[name].filter(Boolean), b = L[Math.floor(Math.random() * L.length)], src = ctx.createBufferSource(), g = ctx.createGain(); let end = g;
    src.buffer = b; src.playbackRate.value = (o.rate || 1) * (0.95 + Math.random() * 0.1); g.gain.value = s.v * (o.v === undefined ? 1 : o.v) / (1 + 0.15 * same); src.connect(g);
    if (ctx.createStereoPanner && o.pan) { end = ctx.createStereoPanner(); end.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(end); }
    end.connect(master); src.start(t); src.onended = () => end.disconnect(); live.push({ name, t, end: t + b.duration / src.playbackRate.value });
    return true;
  }
  function set(m, v) { muted = !!m; vol = Math.max(0, Math.min(1, v)); if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.015); }
  const SNDAPI = { on: ON, play, wake, set, render, S, SR, log: null, get muted() { return muted; }, get vol() { return vol; }, get ready() { return !!ctx && !todo.length; }, get state() { return ctx ? ctx.state : 'none'; }, get live() { return live.length; } };
  return SNDAPI;
})();
if (typeof module !== 'undefined') module.exports = SND;
