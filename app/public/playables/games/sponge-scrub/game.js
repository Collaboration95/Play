// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/sponge-scrub/game.js. Do not edit.
// Sponge Scrub: rub grease off sliding pans & plates with the yellow-and-green scrub sponge!
PG.start({
  meta: { title: 'Sponge Scrub', howTo: 'Rub the grease off before the pans slide away!', target: 350, music: 'bouncy' },

  init(api) {
    this.dishes = [];
    this.bubbles = [];
    this.sparkles = [];
    this.combo = 0;
    this.spawnT = 0.2;
    this.beltOff = 0;
    this.sfxCd = 0;
    this.chefMood = 'neutral';
    this.chefMoodT = 0;
    this.sponge = { x: 180, y: 552, held: false, tilt: 0, squash: 0, touched: false };
    this.lastPtr = { x: 180, y: 552 };
    this.spawnDish(api, 130, 0);
    this.spawnDish(api, 275, 1);
  },

  spawnDish(api, xOverride, laneOverride) {
    const stage = api.stage;
    const lane = laneOverride !== undefined ? laneOverride : (this.dishes.length % 2);
    const y = stage >= 1 ? (lane === 0 ? 305 : 428) : 364;
    const kind = api.pick(['pan', 'plate', 'skillet']);
    const r = kind === 'plate' ? 48 : 45;
    const nSpots = stage === 0 ? 3 : stage === 1 ? 4 : (Math.random() < 0.5 ? 4 : 5);
    const spots = [];
    const gooColors = ['#8c4a1c', '#b5541e', '#6f4e1c', '#c94c24'];
    // Place grease around the outer ring so the dish's cute grumpy face peeks through!
    const a0 = api.rand(0, Math.PI * 2);
    for (let i = 0; i < nSpots; i++) {
      const a = a0 + (i / nSpots) * Math.PI * 2 + api.rand(-0.22, 0.22);
      const rad = api.rand(20, r * 0.58);
      spots.push({ ox: Math.cos(a) * rad, oy: Math.sin(a) * rad, r: api.rand(12, 16), hp: 1, color: api.pick(gooColors), rot: api.rand(0, Math.PI) });
    }
    this.dishes.push({
      x: xOverride !== undefined ? xOverride : -75, y, r, kind, lane,
      color: kind === 'plate' ? '#fffaf0' : kind === 'pan' ? '#495057' : '#2a9d8f',
      rim: kind === 'plate' ? '#7cc6ff' : kind === 'pan' ? '#adb5bd' : '#e9c46a',
      spots, clean: false, scrubbed: 0, popT: 0,
    });
  },

  addBubble(x, y, api) {
    if (this.bubbles.length > 70) return;
    this.bubbles.push({
      x: x + api.rand(-18, 18), y: y + api.rand(-14, 14),
      vx: api.rand(-35, 35), vy: api.rand(-75, -25),
      r: api.rand(4, 10), life: api.rand(0.45, 0.9), maxLife: 0.9,
      tint: Math.random() < 0.5 ? '#ffffff' : '#d8f6ff',
    });
  },

  addSparkle(x, y, api) {
    this.sparkles.push({ x: x + api.rand(-38, 38), y: y + api.rand(-38, 38), life: api.rand(0.4, 0.75), maxLife: 0.75, s: api.rand(7, 14) });
  },

  scrubAt(x, y, speed, dt, api) {
    const power = (0.75 + Math.min(speed / 150, 4.5)) * dt;
    let hitAny = false;
    for (const d of this.dishes) {
      if (d.clean || api.dist(x, y, d.x, d.y) > d.r + 48) continue;
      for (let i = d.spots.length - 1; i >= 0; i--) {
        const sp = d.spots[i], sx = d.x + sp.ox, sy = d.y + sp.oy;
        if (api.dist(x, y, sx, sy) < sp.r + 36) {
          hitAny = true; d.scrubbed = 0.25; sp.hp -= power * 1.45;
          if (Math.random() < 0.7) this.addBubble(sx, sy, api);
          if (sp.hp <= 0) {
            d.spots.splice(i, 1);
            api.addScore(15, sx, sy - 10);
            api.fx.burst(sx, sy, '#d8f6ff', 7);
            if (this.sfxCd <= 0) { api.sfx('pop'); this.sfxCd = 0.08; }
          }
        }
      }
      if (d.spots.length === 0 && !d.clean) {
        d.clean = true; d.popT = 0.45; this.combo++;
        const pts = 55 + Math.min(this.combo, 5) * 15;
        api.addScore(pts, api.clamp(d.x, 70, 290), d.y - 26);
        api.sfx(this.combo >= 3 ? 'coin' : 'good');
        api.fx.burst(d.x, d.y, '#ffe14d', 18);
        api.fx.pop(api.clamp(d.x, 86, 274), d.y - 54, this.combo >= 3 ? `SPARKLING! x${this.combo}` : 'SPARKLING!', '#2ec46d');
        for (let k = 0; k < 5; k++) this.addSparkle(d.x, d.y, api);
        this.chefMood = 'happy'; this.chefMoodT = 0.9;
      }
    }
    if (hitAny && this.sfxCd <= 0) { api.sfx('splash'); this.sfxCd = 0.14; }
  },

  update(dt, api) {
    const stage = api.stage;
    const beltSpeed = stage === 0 ? 48 : stage === 1 ? 68 : 92;
    this.beltOff = (this.beltOff + beltSpeed * dt) % 36;
    if (this.sfxCd > 0) this.sfxCd -= dt;
    if (this.chefMoodT > 0) { this.chefMoodT -= dt; if (this.chefMoodT <= 0) this.chefMood = 'neutral'; }

    // Spawn dishes; stage 2 piles pans onto both rails
    this.spawnT -= dt;
    const maxDishes = stage === 0 ? 3 : stage === 1 ? 4 : 6;
    if (this.spawnT <= 0 && this.dishes.length < maxDishes) {
      if (!this.dishes.some(d => d.x < 42) || stage === 2) {
        this.spawnDish(api);
        if (stage === 2 && Math.random() < 0.45 && this.dishes.length < maxDishes) {
          this.spawnDish(api, -125, this.dishes.length % 2);
        }
        this.spawnT = stage === 0 ? 2.2 : stage === 1 ? 1.45 : 0.92;
      }
    }

    for (let i = this.dishes.length - 1; i >= 0; i--) {
      const d = this.dishes[i];
      const ty = stage >= 1 ? (d.lane === 0 ? 305 : 428) : 364;
      d.y = api.lerp(d.y, ty, 0.12);
      d.x += beltSpeed * (d.clean ? 2.4 : 1) * dt;
      if (d.scrubbed > 0) d.scrubbed -= dt;
      if (d.popT > 0) d.popT -= dt;
      if (d.clean && Math.random() < 0.25) this.addSparkle(d.x, d.y, api);
      if (d.x > 415) {
        if (!d.clean) {
          this.combo = 0; this.chefMood = 'sad'; this.chefMoodT = 0.95;
          api.addScore(-15, 314, d.y - 24); api.sfx('miss'); api.fx.shake(4);
        }
        this.dishes.splice(i, 1);
      }
    }

    const sp = this.sponge;
    if (sp.held) {
      const dx = api.pointer.x - this.lastPtr.x, dy = api.pointer.y - this.lastPtr.y;
      const speed = Math.max(Math.hypot(dx, dy) / Math.max(dt, 0.008), Math.hypot(api.pointer.vx, api.pointer.vy));
      sp.x = api.lerp(sp.x, api.pointer.x, 0.65); sp.y = api.lerp(sp.y, api.pointer.y, 0.65);
      sp.tilt = api.lerp(sp.tilt, api.clamp(dx * 0.035, -0.35, 0.35), 0.3);
      sp.squash = api.lerp(sp.squash, Math.min(speed / 900, 0.35), 0.25);
      this.scrubAt(sp.x, sp.y, speed, dt, api);
      this.lastPtr.x = api.pointer.x; this.lastPtr.y = api.pointer.y;
    } else {
      sp.x = api.lerp(sp.x, 180, 0.14);
      sp.y = api.lerp(sp.y, 554 + Math.sin(api.t * 4.5) * 4, 0.14);
      sp.tilt = api.lerp(sp.tilt, 0, 0.2); sp.squash = api.lerp(sp.squash, 0, 0.2);
    }

    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i]; b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.94;
      if (b.life <= 0) this.bubbles.splice(i, 1);
    }
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i]; s.life -= dt; s.y -= 18 * dt;
      if (s.life <= 0) this.sparkles.splice(i, 1);
    }
  },

  onDown(x, y, api) {
    this.sponge.held = true; this.sponge.touched = true;
    this.sponge.x = x; this.sponge.y = y; this.lastPtr = { x, y };
    this.scrubAt(x, y, 220, 0.04, api); api.sfx('tap');
  },

  onMove(x, y, api) {
    if (!this.sponge.held) return;
    const d = Math.hypot(x - this.lastPtr.x, y - this.lastPtr.y);
    if (d > 4) this.scrubAt(x, y, Math.max(260, d * 24), 0.028, api);
  },

  onUp() { this.sponge.held = false; },

  drawScene(g, api) {
    const D = api.draw;
    D.bg(g, '#fff8e7', '#ffe8cc');
    g.strokeStyle = 'rgba(210,180,140,0.35)'; g.lineWidth = 2;
    for (let x = 0; x <= 360; x += 36) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x, 225); g.stroke(); }
    for (let y = 72; y <= 225; y += 36) { g.beginPath(); g.moveTo(0, y); g.lineTo(360, y); g.stroke(); }

    // Kitchen window
    D.roundRect(g, 118, 68, 134, 96, 12, '#8fd3ff', 4);
    D.cloud(g, 165 + Math.sin(api.t * 0.4) * 10, 106, 0.5);
    D.sun(g, 224, 96, 0.36, api.t);
    g.strokeStyle = D.INK; g.lineWidth = 4;
    g.beginPath(); g.moveTo(185, 68); g.lineTo(185, 164); g.moveTo(118, 116); g.lineTo(252, 116); g.stroke();
    D.roundRect(g, 110, 160, 150, 12, 5, '#ffd6a5', 3);

    // Bean chef helper behind counter with tiny chef hat
    D.bean(g, 56, 220, {
      color: '#ff8fab', s: 0.78, mood: this.chefMood, t: api.t, facing: 1,
      hat: (gg, hx, hy, s) => {
        D.blob(gg, hx - 7 * s, hy - 6 * s, 9 * s, 9 * s, '#fff', { lw: 3 * s });
        D.blob(gg, hx + 7 * s, hy - 6 * s, 9 * s, 9 * s, '#fff', { lw: 3 * s });
        D.blob(gg, hx, hy - 10 * s, 10 * s, 10 * s, '#fff', { lw: 3 * s });
        D.roundRect(gg, hx - 13 * s, hy - 2 * s, 26 * s, 9 * s, 3 * s, '#fff', 3 * s);
      },
    });

    // Chrome faucet + dripping water
    g.strokeStyle = D.INK; g.lineWidth = 4; g.fillStyle = '#d9e6f2';
    g.beginPath();
    g.moveTo(298, 220); g.lineTo(298, 164); g.arc(282, 164, 16, 0, Math.PI, true);
    g.lineTo(266, 178); g.lineTo(278, 178); g.lineTo(278, 164);
    g.arc(282, 164, 4, Math.PI, 0, false); g.lineTo(286, 220); g.closePath();
    g.fill(); g.stroke();
    D.blob(g, 272, 186 + ((api.t * 60) % 34), 4, 6, '#7cc6ff', { lw: 2 });

    // Stainless sink basin & drain
    D.roundRect(g, -6, 214, 372, 294, 0, '#c8d9e6', 4);
    D.roundRect(g, 8, 228, 344, 266, 18, '#a7c4d8', 4);
    D.blob(g, 316, 466, 14, 10, '#6c8599', { lw: 3 });

    // Conveyor belt rail(s)
    const rails = api.stage >= 1 ? [305, 428] : [364];
    for (const ry of rails) {
      D.roundRect(g, -8, ry - 36, 376, 72, 8, '#5c6b73', 4);
      g.strokeStyle = '#8d99ae'; g.lineWidth = 3;
      for (let rx = -36 + this.beltOff; rx < 370; rx += 36) { g.beginPath(); g.moveTo(rx, ry - 32); g.lineTo(rx, ry + 32); g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,0.22)';
      for (let cx = 30; cx < 340; cx += 90) { g.beginPath(); g.moveTo(cx, ry - 10); g.lineTo(cx + 12, ry); g.lineTo(cx, ry + 10); g.closePath(); g.fill(); }
    }

    // Bottom countertop, soap bottle & sponge tray
    D.roundRect(g, -6, 504, 372, 144, 0, '#f4c095', 4);
    D.roundRect(g, 22, 526, 34, 62, 10, '#7bd389', 3.5);
    D.roundRect(g, 31, 514, 16, 14, 4, '#ffffff', 3);
    D.roundRect(g, 27, 546, 24, 20, 4, '#ffffff', 2);
    D.blob(g, 180, 566, 66, 20, '#e0f7ff', { lw: 3.5 });
    if (!this.sponge.touched) D.text(g, 'RUB THE GREASE!', 180, 612, { size: 17, color: '#fff' });
  },

  drawDish(g, d, api) {
    const D = api.draw;
    const popS = d.popT > 0 ? 1 + Math.sin((d.popT / 0.45) * Math.PI) * 0.18 : 1;
    const wiggle = d.scrubbed > 0 ? Math.sin(api.t * 48) * 3 : 0;
    g.save(); g.translate(d.x + wiggle, d.y); g.scale(popS, popS);

    g.fillStyle = 'rgba(0,0,0,0.2)'; g.beginPath(); g.ellipse(0, 8, d.r + 2, d.r * 0.88, 0, 0, 7); g.fill();
    if (d.kind !== 'plate') {
      D.roundRect(g, d.r - 8, -9, 36, 18, 8, '#2b2d42', 3.5);
      D.blob(g, d.r + 18, 0, 3.5, 3.5, '#a7c4d8', { lw: 2 });
    }
    D.blob(g, 0, 0, d.r, d.r * 0.92, d.rim, { lw: 4 });
    D.blob(g, 0, 0, d.r - 8, (d.r - 8) * 0.92, d.color, { lw: 3 });

    if (d.clean) {
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath(); g.arc(0, 0, d.r - 17, -2.5, -1.7); g.stroke();
    }

    // Grease blobs (drawn around outer ring so face stays readable)
    for (const sp of d.spots) {
      const sr = Math.max(4, sp.r * (0.35 + 0.65 * sp.hp));
      D.blob(g, sp.ox, sp.oy, sr, sr * 0.82, sp.color, { lw: 3, rot: sp.rot });
      g.fillStyle = 'rgba(255,255,255,0.28)';
      g.beginPath(); g.ellipse(sp.ox - sr * 0.28, sp.oy - sr * 0.25, sr * 0.25, sr * 0.16, -0.4, 0, 7); g.fill();
    }

    // Cute face on dish
    const mood = d.clean ? 'happy' : (d.scrubbed > 0 ? 'shock' : 'sad');
    D.eyes(g, 0, -5, 0.85, mood); D.mouth(g, 0, 10, 0.85, mood);
    if (!d.clean && d.scrubbed <= 0) {
      g.strokeStyle = D.INK; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-13, -15); g.lineTo(-4, -11); g.moveTo(13, -15); g.lineTo(4, -11); g.stroke();
    }
    g.restore();
  },

  drawSponge(g, api) {
    const D = api.draw, P = api.product, sp = this.sponge;
    const yellow = P.color || '#ffe14d', green = P.accent || '#2ec46d';
    g.save(); g.translate(sp.x, sp.y); g.rotate(sp.tilt);
    g.scale(1 + sp.squash * 0.25, 1 - sp.squash * 0.22);

    g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(0, 22, 38, 11, 0, 0, 7); g.fill();
    D.roundRect(g, -40, -14, 80, 38, 12, yellow, 4);
    g.fillStyle = D.shade(yellow, -0.16);
    g.beginPath(); g.roundRect(-37, 13, 74, 9, [0, 0, 9, 9]); g.fill();
    g.fillStyle = D.shade(yellow, -0.22);
    for (const [px, py, pr] of [[-26, 6, 3.2], [25, 8, 2.8], [-20, 15, 2.2], [22, -2, 2.5], [-29, -3, 2.2]]) {
      g.beginPath(); g.arc(px, py, pr, 0, 7); g.fill();
    }
    D.roundRect(g, -40, -28, 80, 18, [11, 11, 4, 4], green, 4);
    g.fillStyle = D.shade(green, -0.2);
    for (let gx = -30; gx <= 30; gx += 12) { g.beginPath(); g.arc(gx, -19, 1.8, 0, 7); g.fill(); }
    D.eyes(g, 0, 1, 0.72, sp.held ? 'happy' : 'neutral');
    D.mouth(g, 0, 11, 0.65, 'happy');
    g.restore();
  },

  draw(g, api) {
    this.drawScene(g, api);
    for (const d of this.dishes) this.drawDish(g, d, api);
    for (const b of this.bubbles) {
      g.save(); g.globalAlpha = api.clamp(b.life / b.maxLife, 0, 1) * 0.92;
      g.fillStyle = b.tint; g.strokeStyle = '#7cc6ff'; g.lineWidth = 2;
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.25, 0, 7); g.fill();
      g.restore();
    }
    for (const s of this.sparkles) {
      const sz = s.s * Math.sin(api.clamp(s.life / s.maxLife, 0, 1) * Math.PI);
      g.save(); g.translate(s.x, s.y); g.fillStyle = '#fff7a8'; g.strokeStyle = api.draw.INK; g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4, rad = i % 2 === 0 ? sz : sz * 0.35;
        if (i === 0) g.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else g.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      g.closePath(); g.fill(); g.stroke(); g.restore();
    }
    this.drawSponge(g, api);
  },
});
