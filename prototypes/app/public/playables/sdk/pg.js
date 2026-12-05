// Vendored read-only copy of origin/feat/playables@ad2a683 playables/web/sdk/pg.js. Do not edit; re-copy when the source changes.
// Playables host SDK. Every game is one script that calls PG.start({...}).
// The host owns: canvas (360x640 logical), tap-to-play, 3-2-1 countdown, 20 s timer,
// pace ramp, score HUD, music + sfx, juice (pops, bursts, shake), end -> postMessage to parent.
// Contract: submission/GAME-CONTRACT.md
(() => {
  const W = 360, H = 640, DURATION = 20;
  const qs = new URLSearchParams(location.search);
  const INK = '#1b1b2f';

  // ---------- canvas ----------
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  document.body.appendChild(canvas);
  let scale = 1, dpr = 1;
  function fit() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    scale = Math.min(innerWidth / W, innerHeight / H);
    canvas.style.width = W * scale + 'px';
    canvas.style.height = H * scale + 'px';
    canvas.width = Math.round(W * scale * dpr);
    canvas.height = Math.round(H * scale * dpr);
  }
  addEventListener('resize', fit); fit();

  // ---------- helpers ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  function shade(hex, amt) { // amt -1..1
    let c = hex.replace('#', ''); if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const n = parseInt(c, 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  // ---------- audio ----------
  let ac = null, master = null, musicGain = null, musicTimer = null, step = 0, nextTime = 0;
  function audioInit() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); if (phase === 'play' && !musicTimer) musicStart(game?.meta?.music); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination);
      musicGain = ac.createGain(); musicGain.gain.value = 0.32; musicGain.connect(master);
    } catch { ac = null; }
    if (ac && phase === 'play') musicStart(game?.meta?.music);
  }
  function tone(freq, dur, { type = 'square', vol = 0.3, slide = 0, at = 0, dest } = {}) {
    if (!ac) return;
    const t0 = (at || ac.currentTime);
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol = 0.2, at = 0, dest) {
    if (!ac) return;
    const t0 = at || ac.currentTime;
    const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; g.gain.value = vol;
    s.connect(g); g.connect(dest || master); s.start(t0);
  }
  const SFX = {
    tap: () => tone(660, 0.06, { type: 'triangle', vol: 0.25 }),
    hit: () => { tone(520, 0.08, { vol: 0.22 }); tone(780, 0.12, { vol: 0.2, at: ac && ac.currentTime + 0.06 }); },
    good: () => { tone(660, 0.07, { vol: 0.2 }); tone(990, 0.14, { vol: 0.2, at: ac && ac.currentTime + 0.07 }); },
    miss: () => tone(220, 0.25, { type: 'sawtooth', vol: 0.18, slide: 0.5 }),
    whoosh: () => noise(0.18, 0.12),
    splash: () => noise(0.3, 0.2),
    coin: () => { tone(988, 0.07, { vol: 0.2 }); tone(1319, 0.2, { vol: 0.2, at: ac && ac.currentTime + 0.07 }); },
    pop: () => tone(400, 0.09, { type: 'triangle', vol: 0.3, slide: 2.2 }),
    boing: () => tone(180, 0.3, { type: 'triangle', vol: 0.3, slide: 3 }),
    count: () => tone(440, 0.12, { type: 'triangle', vol: 0.3 }),
    go: () => tone(880, 0.3, { type: 'triangle', vol: 0.3 }),
    end: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.25, at: ac && ac.currentTime + i * 0.1 })),
  };
  const MOODS = {
    bouncy: { bpm: 128, root: 60, prog: [0, 5, 7, 5], scale: [0, 4, 7, 12, 7, 4, 9, 7] },
    chill: { bpm: 100, root: 57, prog: [0, 3, 5, 3], scale: [0, 3, 7, 10, 12, 10, 7, 3] },
    tense: { bpm: 140, root: 55, prog: [0, 1, 0, 3], scale: [0, 3, 6, 7, 12, 7, 6, 3] },
    silly: { bpm: 120, root: 62, prog: [0, 4, 5, 7], scale: [0, 2, 4, 7, 9, 7, 4, 2] },
  };
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  function musicStart(moodName) {
    if (!ac || musicTimer) return;
    const mood = MOODS[moodName] || MOODS.bouncy;
    step = 0; nextTime = ac.currentTime + 0.05;
    musicTimer = setInterval(() => {
      const bpm = mood.bpm * (1 + 0.12 * api.stage);
      const sixteenth = 60 / bpm / 4;
      while (nextTime < ac.currentTime + 0.12) {
        const bar = Math.floor(step / 16) % mood.prog.length;
        const root = mood.root + mood.prog[bar];
        const s = step % 16;
        if (s % 4 === 0) tone(mtof(root - 24), sixteenth * 3, { type: 'triangle', vol: 0.5, at: nextTime, dest: musicGain });
        if (s % 2 === 0) tone(mtof(root + mood.scale[(s / 2) % 8]), sixteenth * 1.6, { type: 'square', vol: 0.12, at: nextTime, dest: musicGain });
        if (s % 8 === 4) noise(0.05, 0.08, nextTime, musicGain);
        if (api.stage >= 2 && s % 2 === 1) noise(0.02, 0.04, nextTime, musicGain);
        nextTime += sixteenth; step++;
      }
    }, 25);
  }
  function musicStop() { clearInterval(musicTimer); musicTimer = null; }

  // ---------- juice ----------
  const pops = [], parts = [];
  let shakeAmt = 0;
  const fx = {
    pop(x, y, text, color = '#fff') { pops.push({ x, y, text: String(text), color, life: 0.9 }); },
    burst(x, y, color = '#ffd23f', n = 14) {
      for (let i = 0; i < n; i++) { const a = rand(Math.PI * 2), s = rand(80, 260); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, r: rand(3, 7), color, life: rand(0.4, 0.8) }); }
    },
    confetti(n = 40) { for (let i = 0; i < n; i++) parts.push({ x: rand(W), y: rand(-40, 0), vx: rand(-40, 40), vy: rand(60, 200), r: rand(3, 6), color: pick(['#ff4d6d', '#ffd23f', '#3ec1d3', '#7bd389', '#a66cff']), life: rand(1, 2) }); },
    shake(n = 6) { shakeAmt = Math.max(shakeAmt, n); },
  };
  function stepFx(dt) {
    for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.life -= dt; p.y -= 50 * dt; if (p.life <= 0) pops.splice(i, 1); }
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; p.vy += 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.life <= 0) parts.splice(i, 1); }
    shakeAmt *= Math.pow(0.001, dt);
  }
  function drawFx(g) {
    for (const p of parts) { g.globalAlpha = clamp(p.life * 2, 0, 1); g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    for (const p of pops) {
      const s = 1 + Math.max(0, p.life - 0.7) * 3;
      g.save(); g.globalAlpha = clamp(p.life * 2, 0, 1); g.translate(p.x, p.y); g.scale(s, s);
      text(g, p.text, 0, 0, { size: 26, color: p.color });
      g.restore();
    }
    g.globalAlpha = 1;
  }

  // ---------- drawing kit (flat cartoon, chunky outlines) ----------
  function text(g, str, x, y, { size = 24, color = '#fff', stroke = INK, align = 'center', weight = 900 } = {}) {
    g.font = `${weight} ${size}px "Baloo 2", "Arial Rounded MT Bold", system-ui, sans-serif`;
    g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (stroke) { g.lineWidth = size < 22 ? Math.max(1.5, size / 7) : size / 5; g.strokeStyle = stroke; g.strokeText(str, x, y); }
    g.fillStyle = color; g.fillText(str, x, y);
  }
  function blob(g, x, y, rx, ry, color, { lw = 4, rot = 0 } = {}) {
    g.save(); g.translate(x, y); g.rotate(rot);
    g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = color; g.fill(); if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); }
    g.restore();
  }
  function roundRect(g, x, y, w, h, r, color, lw = 4) {
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = color; g.fill();
    if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); }
  }
  function eyes(g, x, y, s, mood, lookX = 0, lookY = 0) {
    const ex = 7 * s, er = 6.5 * s;
    for (const side of [-1, 1]) {
      const cx = x + side * ex;
      if (mood === 'happy') { g.lineWidth = 3 * s; g.strokeStyle = INK; g.beginPath(); g.arc(cx, y + 2 * s, er * 0.8, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); continue; }
      if (mood === 'ko') { g.lineWidth = 3 * s; g.strokeStyle = INK; g.beginPath(); g.moveTo(cx - 4 * s, y - 4 * s); g.lineTo(cx + 4 * s, y + 4 * s); g.moveTo(cx + 4 * s, y - 4 * s); g.lineTo(cx - 4 * s, y + 4 * s); g.stroke(); continue; }
      g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, y, er, 0, 7); g.fill(); g.lineWidth = 2.5 * s; g.strokeStyle = INK; g.stroke();
      const pr = mood === 'shock' ? 2 * s : 3.2 * s;
      g.fillStyle = INK; g.beginPath(); g.arc(cx + lookX * 2.5 * s, y + lookY * 2.5 * s, pr, 0, 7); g.fill();
    }
  }
  function mouth(g, x, y, s, mood) {
    g.lineWidth = 3 * s; g.strokeStyle = INK; g.fillStyle = '#6b1d2a';
    g.beginPath();
    if (mood === 'happy') { g.arc(x, y, 7 * s, 0.1 * Math.PI, 0.9 * Math.PI); g.closePath(); g.fill(); g.stroke(); }
    else if (mood === 'sad' || mood === 'wet') { g.arc(x, y + 6 * s, 6 * s, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke(); }
    else if (mood === 'shock' || mood === 'ko') { g.ellipse(x, y + 2 * s, 4 * s, 6 * s, 0, 0, 7); g.fill(); g.stroke(); }
    else { g.moveTo(x - 5 * s, y + 1 * s); g.quadraticCurveTo(x, y + 5 * s, x + 5 * s, y + 1 * s); g.stroke(); }
  }
  // A round "bean" character. opts: color (body), s (scale, 1 = ~70px tall), mood ('neutral'|'happy'|'sad'|'shock'|'ko'|'wet'),
  // t (time for wobble), walk (0..1 walking bounce), look {x,y} -1..1, facing (-1|1), hat (fn(g, topX, topY, s) to draw on head).
  function bean(g, x, y, o = {}) {
    const s = o.s || 1, color = o.color || '#ff8fab', t = o.t || 0, mood = o.mood || 'neutral';
    const bob = o.walk ? Math.abs(Math.sin(t * 10)) * 4 * s : Math.sin(t * 3) * 1.2 * s;
    const sq = o.squash || 0; // -1..1 squash and stretch
    g.save(); g.translate(x, y - bob);
    // shadow
    g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(0, bob + 2 * s, 18 * s, 5 * s, 0, 0, 7); g.fill();
    // legs
    if (o.walk) { const k = Math.sin(t * 10) * 5 * s; g.lineWidth = 5 * s; g.strokeStyle = INK; g.lineCap = 'round'; g.beginPath(); g.moveTo(-7 * s, -6 * s); g.lineTo(-7 * s + k, 0); g.moveTo(7 * s, -6 * s); g.lineTo(7 * s - k, 0); g.stroke(); }
    // body
    g.scale(1 + sq * 0.15, 1 - sq * 0.15);
    const bodyH = 34 * s, bodyW = 21 * s;
    g.beginPath(); g.ellipse(0, -bodyH - 4 * s, bodyW, bodyH, 0, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 4 * s; g.strokeStyle = INK; g.stroke();
    // belly highlight
    g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.ellipse(-7 * s, -bodyH - 12 * s, 6 * s, 10 * s, -0.3, 0, 7); g.fill();
    // face
    const fx_ = (o.facing || 0) * 4 * s, fy = -bodyH - 14 * s;
    eyes(g, fx_, fy, s, mood, o.look?.x || 0, o.look?.y || 0);
    mouth(g, fx_, fy + 13 * s, s, mood);
    if (mood === 'wet') { g.fillStyle = '#7cc6ff'; g.beginPath(); g.ellipse(fx_ + 14 * s, fy + 2 * s, 3 * s, 5 * s, 0, 0, 7); g.fill(); }
    if (o.hat) o.hat(g, 0, -bodyH * 2 - 4 * s, s);
    g.restore();
  }
  // Baseball cap. o: color, brim (brim colour), logo (logo colour), logoText, facing (-1|1), s.
  function cap(g, x, y, o = {}) {
    const s = o.s || 1, c = o.color || '#ffffff', f = o.facing || 1;
    g.save(); g.translate(x, y); g.scale(f, 1); if (o.rot) g.rotate(o.rot);
    g.lineWidth = 3.5 * s; g.strokeStyle = INK; g.lineJoin = 'round';
    // brim
    g.beginPath(); g.ellipse(14 * s, 2 * s, 18 * s, 5 * s, 0, 0, 7); g.fillStyle = o.brim || shade(c, -0.12); g.fill(); g.stroke();
    // crown
    g.beginPath(); g.moveTo(-20 * s, 3 * s); g.bezierCurveTo(-20 * s, -24 * s, 18 * s, -24 * s, 18 * s, 3 * s); g.closePath();
    g.fillStyle = c; g.fill(); g.stroke();
    // panel seam + button
    g.lineWidth = 2 * s; g.beginPath(); g.moveTo(-1 * s, -15 * s); g.quadraticCurveTo(2 * s, -6 * s, 0, 3 * s); g.stroke();
    blob(g, -1 * s, -16 * s, 2.5 * s, 2 * s, shade(c, -0.2), { lw: 2 * s });
    // logo
    if (o.logo !== false) {
      blob(g, 6 * s, -6 * s, 6.5 * s, 5.5 * s, o.logo || '#e63946', { lw: 0 });
      if (o.logoText) { g.save(); g.scale(f, 1); text(g, o.logoText, f * 6 * s, -6 * s, { size: 7 * s, color: '#fff', stroke: null }); g.restore(); }
    }
    g.restore();
  }
  function bg(g, top = '#8fd3ff', bottom = '#fef6e4') {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, top); gr.addColorStop(1, bottom);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  function cloud(g, x, y, s = 1, color = '#ffffff') {
    g.save(); g.translate(x, y);
    g.fillStyle = color; g.strokeStyle = INK; g.lineWidth = 4 * s;
    g.beginPath();
    g.arc(-22 * s, 4 * s, 16 * s, Math.PI * 0.5, Math.PI * 1.5);
    g.arc(-6 * s, -10 * s, 18 * s, Math.PI * 1.05, Math.PI * 1.95);
    g.arc(16 * s, -4 * s, 16 * s, Math.PI * 1.25, Math.PI * 0.2);
    g.lineTo(-22 * s, 20 * s); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
  function sun(g, x, y, s = 1, t = 0) {
    g.save(); g.translate(x, y); g.rotate(t * 0.5);
    g.strokeStyle = '#ffb703'; g.lineWidth = 6 * s; g.lineCap = 'round';
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 30 * s, Math.sin(a) * 30 * s); g.lineTo(Math.cos(a) * 42 * s, Math.sin(a) * 42 * s); g.stroke(); }
    g.restore(); blob(g, x, y, 24 * s, 24 * s, '#ffd23f'); eyes(g, x, y - 2 * s, s * 0.9, 'neutral'); mouth(g, x, y + 9 * s, s * 0.8, 'happy');
  }
  const draw = { text, blob, roundRect, bean, cap, bg, cloud, sun, eyes, mouth, shade, INK };

  // ---------- product ----------
  const product = Object.assign({ title: 'Product', color: '#ffffff', accent: '#e63946', logoText: '', variants: [] }, window.PG_PRODUCT || {});
  product.image = null;
  if (product.photo) { const im = new Image(); im.src = product.photo; im.onload = () => (product.image = im); }

  // ---------- pointer ----------
  const pointer = { x: W / 2, y: H / 2, down: false, justDown: false, justUp: false, vx: 0, vy: 0, startX: 0, startY: 0, startT: 0 };
  let lastMove = { x: 0, y: 0, t: 0 };
  function toLocal(e) { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale }; }
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault(); audioInit(); canvas.setPointerCapture?.(e.pointerId);
    const p = toLocal(e); pointer.downPhase = phase; Object.assign(pointer, p, { down: true, justDown: true, startX: p.x, startY: p.y, startT: performance.now(), vx: 0, vy: 0 });
    lastMove = { ...p, t: performance.now() };
    if (phase === 'play') game.onDown?.(p.x, p.y, api);
  });
  canvas.addEventListener('pointermove', e => {
    const p = toLocal(e), now = performance.now(), dt = Math.max(1, now - lastMove.t) / 1000;
    pointer.vx = lerp(pointer.vx, (p.x - lastMove.x) / dt, 0.5); pointer.vy = lerp(pointer.vy, (p.y - lastMove.y) / dt, 0.5);
    lastMove = { ...p, t: now }; pointer.x = p.x; pointer.y = p.y;
    if (phase === 'play') game.onMove?.(p.x, p.y, api);
  });
  const up = e => {
    if (!pointer.down) return; const p = toLocal(e); pointer.down = false; pointer.justUp = true; pointer.x = p.x; pointer.y = p.y;
    if (phase === 'count') { const dy = p.y - pointer.startY; if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(p.x - pointer.startX)) post('swipe', { dir: dy < 0 ? 1 : -1 }); return; }
    if (phase === 'ready' || phase === 'over') { // outside a round: vertical swipe scrolls the feed, tap starts
      if (pointer.downPhase !== phase || (phase === 'over' && performance.now() - overAt < 1200)) return;
      const dx = p.x - pointer.startX, dy = p.y - pointer.startY;
      if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) return post('swipe', { dir: dy < 0 ? 1 : -1 });
      if (phase === 'ready') begin(); else if (embedded) post('tap'); else { send('reset'); }
      return;
    }
    if (phase === 'play') game.onUp?.(p.x, p.y, { vx: pointer.vx, vy: pointer.vy, dx: p.x - pointer.startX, dy: p.y - pointer.startY, ms: performance.now() - pointer.startT }, api);
  };
  canvas.addEventListener('pointerup', e => { audioInit(); up(e); });
  canvas.addEventListener('touchend', () => audioInit(), { passive: true }); canvas.addEventListener('pointercancel', up);
  document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  // ---------- loop ----------
  let scoreEvents = 0;
  let game = null, phase = 'boot', countdown = 3, last = 0, paused = false, errors = 0, frames = 0;
  const api = {
    W, H, t: 0, timeLeft: DURATION, stage: 0, pace: 0, score: 0, pointer, product, draw, fx, rand, pick, clamp, lerp, dist,
    sfx: n => { try { SFX[n]?.(); } catch {} },
    addScore(n, x, y) { scoreEvents++; api.score = Math.max(0, api.score + n); if (x !== undefined) fx.pop(x, y, (n > 0 ? '+' : '') + n, n > 0 ? '#ffd23f' : '#ff4d6d'); post('score', { score: api.score }); },
    end() { if (phase === 'play') finish(); },
  };
  const embedded = parent !== window;
  function send(type) { onHost({ data: { source: 'pg-host', type } }); }
  function post(type, data = {}) { try { parent.postMessage({ source: 'pg', type, slug: qs.get('game'), ...data }, '*'); } catch {} }
  function begin() {
    phase = 'count'; countdown = 3; api.sfx('count');
    try { game.init?.(api); } catch (e) { report(e); }
    post('start');
  }
  let overAt = 0;
  function finish() {
    overAt = performance.now();
    phase = 'over'; musicStop(); api.sfx('end'); fx.confetti(50);
    post('end', { score: Math.round(api.score), target: game.meta?.target ?? 0 });
  }
  function report(e) { errors++; console.error(e); post('error', { message: String(e && e.message || e), stack: String(e && e.stack || '') }); }
  addEventListener('error', e => report(e.error || e.message));
  addEventListener('message', e => onHost(e));
  function onHost(e) {
    const m = e.data || {}; if (m.source !== 'pg-host') return;
    if (m.type === 'pause') { paused = true; musicStop(); ac?.suspend?.(); }
    if (m.type === 'resume') { paused = false; ac?.resume?.(); if (phase === 'play') musicStart(game.meta?.music); }
    if (m.type === 'reset') { musicStop(); phase = 'ready'; api.score = 0; api.t = 0; api.timeLeft = DURATION; api.stage = 0; api.pace = 0; pops.length = 0; parts.length = 0; try { game.init?.(api); } catch (er) { report(er); } }
    if (m.type === 'autostart' && phase === 'ready') begin();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (paused) return;
    frames++;
    const g = ctx;
    g.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    if (shakeAmt > 0.3) g.translate(rand(-shakeAmt, shakeAmt), rand(-shakeAmt, shakeAmt));
    try {
      if (phase === 'count') {
        const before = Math.ceil(countdown); countdown -= dt; const after = Math.ceil(countdown);
        if (after !== before && after > 0) api.sfx('count');
        if (countdown <= 0) { phase = 'play'; api.sfx('go'); musicStart(game.meta?.music); }
      } else if (phase === 'play') {
        api.t += dt; api.timeLeft = Math.max(0, DURATION - api.t);
        api.pace = clamp(api.t / DURATION, 0, 1);
        api.stage = api.t < 7 ? 0 : api.t < 15 ? 1 : 2;
        game.update?.(dt, api);
        if (api.timeLeft <= 0) finish();
      }
      if (phase !== 'boot') game.draw?.(g, api);
    } catch (e) { report(e); }
    stepFx(dt); drawFx(g);
    hud(g);
    pointer.justDown = false; pointer.justUp = false;
  }

  function hud(g) {
    g.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    if (phase === 'play' || phase === 'over') {
      roundRect(g, 12, 12, 116, 40, 20, 'rgba(255,255,255,.92)', 3);
      text(g, String(Math.round(api.score)), 70, 33, { size: 24, color: INK, stroke: null });
      const frac = api.timeLeft / DURATION;
      roundRect(g, 140, 22, 208, 20, 10, 'rgba(255,255,255,.92)', 3);
      if (frac > 0) roundRect(g, 143, 25, 202 * frac, 14, 7, api.timeLeft < 5 ? '#ff4d6d' : '#7bd389', 0);
      if (phase === 'play' && api.timeLeft < 5) text(g, String(Math.ceil(api.timeLeft)), W / 2, 90, { size: 44 + 8 * (api.timeLeft % 1), color: '#ff4d6d' });
    }
    if (phase === 'ready') {
      g.fillStyle = 'rgba(27,27,47,.45)'; g.fillRect(0, 0, W, H);
      text(g, game.meta?.title || 'Play', W / 2, H * 0.36, { size: 34 });
      if (game.meta?.howTo) text(g, game.meta.howTo, W / 2, H * 0.36 + 44, { size: 18, weight: 800 });
      const p = 1 + Math.sin(performance.now() / 250) * 0.05;
      g.save(); g.translate(W / 2, H * 0.6); g.scale(p, p);
      roundRect(g, -90, -30, 180, 60, 30, '#ee4d2d', 4); text(g, 'TAP TO PLAY', 0, 1, { size: 24 });
      g.restore();
    }
    if (phase === 'count') {
      const n = Math.ceil(countdown), k = countdown % 1;
      g.fillStyle = 'rgba(27,27,47,.25)'; g.fillRect(0, 0, W, H);
      text(g, n > 0 ? String(n) : 'GO!', W / 2, H / 2, { size: 90 + 40 * k, color: '#ffd23f' });
      if (game.meta?.howTo) text(g, game.meta.howTo, W / 2, H / 2 + 90, { size: 20, weight: 800 });
    }
    if (phase === 'over' && !embedded) text(g, 'tap to replay', W / 2, H * 0.42 + 100, { size: 18, weight: 800 });
    if (phase === 'over') {
      text(g, "TIME'S UP!", W / 2, H * 0.42, { size: 44, color: '#ffd23f' });
      text(g, Math.round(api.score) + ' pts', W / 2, H * 0.42 + 56, { size: 32 });
    }
  }

  window.PG = {
    W, H, DURATION, draw, fx, rand, pick, clamp, lerp, dist, product,
    start(def) {
      game = def; phase = 'ready';
      try { game.init?.(api); } catch (e) { report(e); }
      post('ready', { meta: def.meta || {} });
      if (qs.get('autostart') === '1') begin();
      // test hook for the headless checker
      window.__pg = { api, get phase() { return phase; }, get errors() { return errors; }, get frames() { return frames; }, get scoreEvents() { return scoreEvents; } };
    },
  };
  requestAnimationFrame(frame);
})();
