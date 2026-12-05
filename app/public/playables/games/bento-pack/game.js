// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/bento-pack/game.js. Do not edit.
// Bento Pack: cute foods slide along a conveyor belt. Tap or drag them down into the matching bento compartment!
PG.start({
  meta: { title: 'Bento Pack', howTo: 'Drop each food in the right box!', target: 320, music: 'bouncy' },

  init(api) {
    this.FOODS = [
      { id: 'rice', label: 'RICE' },
      { id: 'curry', label: 'CURRY' },
      { id: 'egg', label: 'EGG' },
      { id: 'broccoli', label: 'VEG' },
      { id: 'sausage', label: 'MEAT' },
    ];
    this.beltY = 282; this.beltOff = 0;
    this.boxX = 20; this.boxY = 432; this.boxW = 320; this.boxH = 156;
    this.boxState = 'open'; this.boxAnim = 0; this.boxOffsetX = 0;
    this.lidY = -120; this.lidSquash = 0; this.grabBeanX = 430;
    this.slots = this.makeSlots(api, true);
    this.beltFoods = []; this.falling = []; this.bouncing = [];
    this.grab = null; this.combo = 0; this.spawnT = 0.2;
    this.chefMood = 'neutral'; this.chefMoodT = 0;
    for (let i = 0; i < 3; i++) this.spawnFood(api, 72 + i * 108, this.slots[i].want);
  },

  makeSlots(api, first) {
    const ids = first
      ? ['rice', 'curry', api.pick(['egg', 'broccoli', 'sausage'])]
      : this.FOODS.map(f => f.id).sort(() => Math.random() - 0.5).slice(0, 3);
    return ids.map((want, i) => ({ want, filled: false, squash: 0, cx: 20 + 58 + i * 102, cy: 432 + 78 }));
  },

  spawnFood(api, x, forcedType) {
    const needed = this.slots.filter(s => !s.filled).map(s => s.want);
    const type = forcedType || (needed.length && Math.random() < 0.78 ? api.pick(needed) : api.pick(this.FOODS).id);
    this.beltFoods.push({ type, x: x ?? -38, y: this.beltY - 10, off: api.rand(10) });
  },

  slotAtX(x) { return x < 128 ? 0 : x < 232 ? 1 : 2; },

  update(dt, api) {
    const beltSpeed = 88 + api.stage * 42 + api.pace * 28;
    this.beltOff = (this.beltOff + beltSpeed * dt) % 36;
    if (this.chefMoodT > 0 && (this.chefMoodT -= dt) <= 0) this.chefMood = 'neutral';

    this.spawnT -= dt;
    const minGap = 92 - api.stage * 10;
    const leftmost = this.beltFoods.reduce((m, f) => Math.min(m, f.x), 999);
    if (this.spawnT <= 0 && leftmost > minGap - 38 && this.beltFoods.length < 5 + api.stage) {
      this.spawnFood(api);
      this.spawnT = Math.max(0.55, 1.15 - api.stage * 0.24);
    }

    for (const f of this.beltFoods) f.x += beltSpeed * dt;
    this.beltFoods = this.beltFoods.filter(f => f.x < 410);
    for (const s of this.slots) if (s.squash > 0) s.squash = Math.max(0, s.squash - dt * 4);

    if (this.boxState === 'closing') {
      this.boxAnim += dt;
      const p = api.clamp(this.boxAnim / 0.22, 0, 1);
      this.lidY = api.lerp(-90, 0, p * p);
      this.grabBeanX = api.lerp(430, 315, p);
      if (this.boxAnim >= 0.22 && this.lidSquash === 0) {
        this.lidSquash = 1;
        api.sfx('coin'); api.fx.pop(180, 400, 'LEAKPROOF!', '#7bd389'); api.fx.confetti(28);
        api.addScore(100, 180, 440);
        this.chefMood = 'happy'; this.chefMoodT = 1.0;
      }
      if (this.boxAnim >= 0.52) { this.boxState = 'slideOut'; this.boxAnim = 0; api.sfx('whoosh'); }
    } else if (this.boxState === 'slideOut') {
      this.boxAnim += dt;
      const p = api.clamp(this.boxAnim / 0.28, 0, 1);
      this.boxOffsetX = p * p * 420;
      this.grabBeanX = 315 + this.boxOffsetX;
      if (p >= 1) {
        this.slots = this.makeSlots(api, false);
        this.boxState = 'slideIn'; this.boxAnim = 0; this.boxOffsetX = -380; this.lidY = -120; this.lidSquash = 0;
      }
    } else if (this.boxState === 'slideIn') {
      this.boxAnim += dt;
      const p = api.clamp(this.boxAnim / 0.26, 0, 1);
      this.boxOffsetX = -380 * Math.pow(1 - p, 3);
      if (p >= 1) { this.boxOffsetX = 0; this.boxState = 'open'; }
    }
    if (this.lidSquash > 0) this.lidSquash = Math.max(0, this.lidSquash - dt * 5);

    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.vy += 1550 * dt; f.x = api.clamp(f.x + f.vx * dt, 44, 316); f.y += f.vy * dt; f.rot += f.spin * dt;
      if (f.y >= this.boxY + 52) { this.resolveDrop(f, api); this.falling.splice(i, 1); }
    }
    for (let i = this.bouncing.length - 1; i >= 0; i--) {
      const b = this.bouncing[i];
      b.vy += 1200 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.spin * dt;
      if (b.y > 700) this.bouncing.splice(i, 1);
    }
  },

  resolveDrop(f, api) {
    const slot = this.slots[this.slotAtX(f.x)];
    if (this.boxState !== 'open') {
      api.sfx('boing');
      this.bouncing.push({ ...f, vx: api.rand(-120, 120), vy: -260, spin: 8, mood: 'shock' });
      return;
    }
    if (!slot.filled && slot.want === f.type) {
      slot.filled = true; slot.squash = 1; this.combo++;
      api.addScore(40 + Math.min(this.combo - 1, 4) * 10, slot.cx, this.boxY + 10);
      api.sfx('good'); api.fx.burst(slot.cx, slot.cy, '#7bd389', 14);
      this.chefMood = 'happy'; this.chefMoodT = 0.6;
      if (this.combo >= 3) api.fx.pop(slot.cx, this.boxY - 22, `COMBO x${this.combo}`, '#ffd23f');
      if (this.slots.every(s => s.filled)) { this.boxState = 'closing'; this.boxAnim = 0; this.lidY = -90; this.lidSquash = 0; }
    } else {
      this.combo = 0;
      const curryMess = (f.type === 'curry' && slot.want === 'rice') || (f.type === 'rice' && slot.want === 'curry');
      api.addScore(curryMess ? -20 : -15, slot.cx, this.boxY + 10);
      api.fx.shake(curryMess ? 8 : 5);
      if (curryMess) {
        api.sfx('splash'); api.fx.burst(slot.cx, slot.cy, '#d97706', 22);
        api.fx.pop(slot.cx, this.boxY - 24, 'CURRY SPLASH!', '#ff4d6d');
      } else {
        api.sfx('miss'); api.fx.burst(slot.cx, slot.cy, '#ff4d6d', 12);
      }
      this.chefMood = 'shock'; this.chefMoodT = 0.7;
      this.bouncing.push({ ...f, vx: (f.x < 180 ? -1 : 1) * api.rand(90, 160), vy: -320, spin: api.rand(-10, 10), mood: 'shock' });
    }
  },

  onDown(x, y, api) {
    let best = -1, bestD = 56;
    for (let i = 0; i < this.beltFoods.length; i++) {
      const d = api.dist(x, y, this.beltFoods[i].x, this.beltFoods[i].y);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best >= 0) {
      const f = this.beltFoods.splice(best, 1)[0];
      this.grab = { type: f.type, x: f.x, y: f.y, off: f.off };
      api.sfx('tap');
    }
  },

  onMove(x, y, api) {
    if (!this.grab) return;
    this.grab.x = api.clamp(x, 36, 324);
    this.grab.y = api.clamp(y, 180, this.boxY + 35);
  },

  onUp(x, y, flick, api) {
    if (!this.grab) return;
    const gr = this.grab; this.grab = null;
    const isTap = Math.hypot(flick.dx, flick.dy) < 18 && flick.ms < 220;
    this.falling.push({
      type: gr.type, x: isTap ? gr.x : api.clamp(x, 44, 316), y: Math.max(gr.y, this.beltY - 10),
      vx: isTap ? 0 : api.clamp(flick.vx * 0.12, -90, 90), vy: Math.max(240, flick.vy * 0.35),
      rot: 0, spin: isTap ? 0 : api.clamp(flick.vx / 220, -4, 4), mood: 'neutral', off: gr.off,
    });
    api.sfx('pop');
  },

  drawFood(g, api, type, x, y, s, mood, rot = 0, ghost = false) {
    const D = api.draw, INK = D.INK;
    g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(s, s);
    if (ghost) g.globalAlpha = 0.28;
    g.lineWidth = 3.5; g.strokeStyle = INK; g.lineJoin = 'round';

    if (type === 'rice') {
      g.beginPath(); g.moveTo(0, -24); g.quadraticCurveTo(26, -12, 24, 18); g.quadraticCurveTo(0, 24, -24, 18); g.quadraticCurveTo(-26, -12, 0, -24); g.closePath();
      g.fillStyle = '#fff'; g.fill(); g.stroke();
      D.roundRect(g, -13, 6, 26, 14, 4, '#243b2f', 3);
      if (!ghost) { D.eyes(g, 0, -5, 0.72, mood); D.mouth(g, 0, 3, 0.65, mood); }
    } else if (type === 'curry') {
      g.beginPath(); g.moveTo(-24, 12); g.bezierCurveTo(-28, -8, -14, -22, 0, -20); g.bezierCurveTo(16, -22, 28, -6, 24, 12); g.bezierCurveTo(22, 22, -22, 22, -24, 12); g.closePath();
      g.fillStyle = '#d97706'; g.fill(); g.stroke();
      D.blob(g, -11, 10, 4.5, 3.5, '#ff7b29', { lw: 2 }); D.blob(g, 13, 9, 4, 3.5, '#ffe066', { lw: 2 });
      if (!ghost) { D.eyes(g, 0, -5, 0.72, mood); D.mouth(g, 0, 5, 0.65, mood); }
    } else if (type === 'egg') {
      g.beginPath(); g.ellipse(0, 2, 25, 19, 0.1, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.stroke();
      D.blob(g, 0, 0, 12, 11, '#ffd23f', { lw: 3 });
      if (!ghost) { D.eyes(g, 0, -2, 0.62, mood); D.mouth(g, 0, 6, 0.55, mood); }
    } else if (type === 'broccoli') {
      D.roundRect(g, -8, 2, 16, 18, 5, '#8ce99a', 3.5);
      // Clean cloud silhouette without interior overlapping stroke lines
      g.beginPath();
      g.arc(-11, -4, 12, Math.PI * 0.45, Math.PI * 1.45);
      g.arc(0, -13, 13, Math.PI * 1.05, Math.PI * 1.95);
      g.arc(11, -4, 12, -Math.PI * 0.45, Math.PI * 0.55);
      g.closePath(); g.fillStyle = '#2ec46d'; g.fill(); g.stroke();
      if (!ghost) { D.eyes(g, 0, -6, 0.68, mood); D.mouth(g, 0, 3, 0.6, mood); }
    } else if (type === 'sausage') {
      D.roundRect(g, -24, -13, 48, 26, 13, '#ff5a5f', 3.5);
      g.strokeStyle = '#ff9aa2'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(-14, -7); g.lineTo(-10, -2); g.moveTo(11, -7); g.lineTo(15, -2); g.stroke();
      if (!ghost) { D.eyes(g, 0, -2, 0.68, mood); D.mouth(g, 0, 6, 0.6, mood); }
    }
    g.restore();
  },

  draw(g, api) {
    const D = api.draw, P = api.product, INK = D.INK;
    D.bg(g, '#fff3db', '#ffe0b5');
    g.strokeStyle = 'rgba(210,165,120,0.22)'; g.lineWidth = 2;
    for (let x = 0; x <= 360; x += 36) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x, 265); g.stroke(); }
    for (let y = 64; y <= 265; y += 36) { g.beginPath(); g.moveTo(0, y); g.lineTo(360, y); g.stroke(); }
    D.roundRect(g, 20, 118, 320, 12, 6, '#c68b59', 3.5);
    D.roundRect(g, 42, 84, 24, 34, 6, '#ff6b6b', 3); D.roundRect(g, 74, 92, 22, 26, 5, '#ffd23f', 3);
    D.roundRect(g, 266, 86, 26, 32, 6, '#3ec1d3', 3); D.roundRect(g, 300, 96, 22, 22, 5, P.color, 3);

    const lookX = this.grab ? api.clamp((this.grab.x - 180) / 140, -1, 1) : Math.sin(api.t * 1.5) * 0.6;
    D.bean(g, 180, 236, {
      color: '#ff9f68', s: 0.92, t: api.t, mood: this.chefMood, look: { x: lookX, y: 0.5 },
      hat: (gg, hx, hy, s) => { D.roundRect(gg, hx - 16 * s, hy - 14 * s, 32 * s, 16 * s, 5 * s, '#fff', 3 * s); D.blob(gg, hx, hy - 18 * s, 17 * s, 11 * s, '#fff', { lw: 3 * s }); },
    });

    // Counter & subtle drop arrows
    g.fillStyle = '#e6b88a'; g.fillRect(0, 330, 360, 310);
    g.fillStyle = '#d49a6a'; g.fillRect(0, 330, 360, 12);
    g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 330); g.lineTo(360, 330); g.stroke();
    g.strokeStyle = 'rgba(140,90,45,0.28)'; g.lineWidth = 4; g.lineCap = 'round';
    const arrowBob = Math.sin(api.t * 5) * 3;
    for (const s of this.slots) {
      g.beginPath(); g.moveTo(s.cx - 10, 372 + arrowBob); g.lineTo(s.cx, 384 + arrowBob); g.lineTo(s.cx + 10, 372 + arrowBob); g.stroke();
    }
    D.roundRect(g, 12, 420, 336, 180, 18, '#fff7e8', 3);

    // Conveyor belt
    D.roundRect(g, -6, this.beltY - 22, 372, 56, 8, '#3b4252', 4);
    g.fillStyle = '#4c566a'; g.fillRect(0, this.beltY - 12, 360, 36);
    g.strokeStyle = '#6c7a96'; g.lineWidth = 4; g.lineCap = 'round';
    for (let x = -36 + this.beltOff; x < 396; x += 36) {
      g.beginPath(); g.moveTo(x - 6, this.beltY - 4); g.lineTo(x + 4, this.beltY + 6); g.lineTo(x - 6, this.beltY + 16); g.stroke();
    }
    for (let x = 22; x <= 340; x += 45) D.blob(g, x, this.beltY + 34, 8, 8, '#9aa5b1', { lw: 3 });

    // Green Bento Box (product.color = #7bd389, accent = #ffffff)
    g.save(); g.translate(this.boxOffsetX, 0);
    const bx = this.boxX, by = this.boxY, bw = this.boxW, bh = this.boxH;
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.roundRect(bx + 4, by + 10, bw, bh, 20); g.fill();
    D.roundRect(g, bx - 8, by + 46, 14, 62, 6, P.accent, 3.5);
    D.roundRect(g, bx + bw - 6, by + 46, 14, 62, 6, P.accent, 3.5);
    D.roundRect(g, bx, by, bw, bh, 20, P.color, 4);
    D.roundRect(g, bx + 12, by + 12, bw - 24, bh - 24, 12, P.accent, 3);

    const hoverSlot = this.grab && this.boxState === 'open' ? this.slotAtX(this.grab.x) : -1;
    for (let i = 0; i < 3; i++) {
      const s = this.slots[i], sx = bx + 18 + i * 96, sy = by + 18, sw = 90, sh = bh - 36;
      const hi = hoverSlot === i;
      D.roundRect(g, sx, sy, sw, sh, 10, hi ? '#e3fae6' : '#f4f8f5', hi ? 3.5 : 2.5);
      const info = this.FOODS.find(f => f.id === s.want);
      if (!s.filled) {
        this.drawFood(g, api, s.want, sx + sw / 2, sy + sh / 2 - 10, 0.84, 'neutral', 0, true);
        D.text(g, info.label, sx + sw / 2, sy + sh - 15, { size: 13, color: '#4a5568', stroke: null });
      } else {
        const sq = 1 + s.squash * 0.22;
        g.save(); g.translate(sx + sw / 2, sy + sh / 2 - 2); g.scale(sq, 2 - sq);
        this.drawFood(g, api, s.want, 0, 0, 1.04, 'happy');
        g.restore();
      }
    }

    if (this.boxState === 'closing' || this.boxState === 'slideOut') {
      g.save(); g.translate(bx + bw / 2, by + bh / 2 + this.lidY);
      const sq = 1 + this.lidSquash * 0.08; g.scale(sq, 2 - sq);
      D.roundRect(g, -bw / 2, -bh / 2, bw, bh, 20, P.color, 4);
      D.roundRect(g, -bw / 2 + 12, -bh / 2 + 12, bw - 24, bh - 24, 12, D.shade(P.color, 0.22), 3);
      D.roundRect(g, -54, -14, 108, 28, 12, P.accent, 3);
      D.text(g, 'BENTO', 0, 1, { size: 16, color: D.shade(P.color, -0.35), stroke: null });
      g.restore();
    }
    g.restore();

    if (this.boxState === 'closing' || this.boxState === 'slideOut') {
      D.bean(g, this.grabBeanX, 610, { color: '#ff8fab', s: 1.05, t: api.t, walk: 1, facing: -1, mood: 'happy' });
    }
    for (const f of this.beltFoods) this.drawFood(g, api, f.type, f.x, f.y + Math.sin(api.t * 6 + f.off) * 2.5, 1.0, 'neutral');
    for (const f of this.falling) this.drawFood(g, api, f.type, f.x, f.y, 1.05, 'happy', f.rot);
    for (const b of this.bouncing) this.drawFood(g, api, b.type, b.x, b.y, 1.0, b.mood, b.rot);
    if (this.grab) {
      g.save(); g.setLineDash([7, 6]); g.strokeStyle = '#ff4d6d'; g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(this.grab.x, this.grab.y + 24); g.lineTo(this.grab.x, this.boxY + 14); g.stroke(); g.restore();
      this.drawFood(g, api, this.grab.type, this.grab.x, this.grab.y, 1.18, 'happy');
    }
  },
});
