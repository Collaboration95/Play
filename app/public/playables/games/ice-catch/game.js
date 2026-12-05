// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/ice-catch/game.js. Do not edit.
// Ice Catch: drag the insulated bottle to catch falling ice cubes before they melt, dodge hot chillies, and fill the bottle for the sweaty customer!
PG.start({
  meta: { title: 'Ice Catch', howTo: 'Catch the ice before it melts!', target: 380, music: 'chill' },

  init(api) {
    const P = api.product;
    this.variants = (P.variants && P.variants.length)
      ? P.variants
      : [{ name: 'Teal', color: P.color || '#2ab7a9' }, { name: 'Coral', color: '#ff6f59' }, { name: 'Black', color: '#222222' }];
    this.vIdx = 0; this.bx = 180; this.by = 532; this.targetX = 180; this.targetY = 532;
    this.dragging = false; this.ice = 0; this.maxIce = 5; this.combo = 0;
    this.bMood = 'neutral'; this.bMoodT = 0; this.bSquash = 0;
    this.beanMood = 'wet'; this.beanHappyT = 0; this.beanDrinkColor = null;
    this.cubes = []; this.drips = []; this.puddles = []; this.chuteKick = [0, 0, 0];
    this.spawnT = 0.25; this.rainAnnounced = false; this.lastWasHot = false;
    this.spawnCube(api, 180, false);
  },

  spawnCube(api, forceX, forceHot) {
    const chutes = [88, 180, 272];
    const ci = forceX !== undefined ? 1 : Math.floor(Math.random() * 3);
    let x = forceX !== undefined ? forceX : api.clamp(chutes[ci] + api.rand(-34, 34), 48, 312);
    // skill: most cubes drop away from where the bottle is parked, so you have to move
    if (forceX === undefined && this.bx !== undefined && Math.abs(x - this.bx) < 70 && Math.random() < 0.75) x = api.clamp(this.bx + (this.bx > 180 ? -1 : 1) * api.rand(90, 150), 48, 312);
    const hotChance = api.stage === 0 ? 0.14 : api.stage === 1 ? 0.22 : 0.24;
    const isHot = forceHot !== undefined ? forceHot : (!this.lastWasHot && api.t > 1.8 && Math.random() < hotChance);
    this.lastWasHot = isHot;
    const baseVy = 128 + api.stage * 42 + api.pace * 35;
    this.chuteKick[ci] = 1;
    this.cubes.push({
      x, y: 106, vx: api.rand(-18, 18), vy: baseVy * api.rand(0.9, 1.16),
      size: 1.0, meltRate: isHot ? 0 : api.rand(0.15, 0.21) + api.stage * 0.025,
      rot: api.rand(-0.4, 0.4), spin: api.rand(-1.8, 1.8), hot: isHot, dripT: api.rand(0.1, 0.25),
    });
  },

  update(dt, api) {
    if (api.stage >= 2 && !this.rainAnnounced) {
      this.rainAnnounced = true; api.fx.pop(180, 210, 'ICE RAIN!', '#7ce8ff'); api.sfx('go');
    }
    const follow = Math.min(1, dt * 18);
    this.bx = api.lerp(this.bx, this.targetX, follow);
    this.by = api.lerp(this.by, this.targetY, follow);
    this.bSquash *= Math.pow(0.002, dt);
    if (this.bMoodT > 0 && (this.bMoodT -= dt) <= 0) this.bMood = 'neutral';
    if (this.beanHappyT > 0 && (this.beanHappyT -= dt) <= 0) { this.beanMood = 'wet'; this.beanDrinkColor = null; }
    for (let i = 0; i < 3; i++) this.chuteKick[i] = Math.max(0, this.chuteKick[i] - dt * 5);

    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnCube(api);
      this.spawnT = api.stage === 0 ? api.rand(0.72, 0.95) : api.stage === 1 ? api.rand(0.48, 0.68) : api.rand(0.28, 0.44);
    }

    const mouthY = this.by - 48;
    for (let i = this.cubes.length - 1; i >= 0; i--) {
      const c = this.cubes[i];
      c.x += c.vx * dt;
      if (c.x < 34) { c.x = 34; c.vx = Math.abs(c.vx); }
      if (c.x > 326) { c.x = 326; c.vx = -Math.abs(c.vx); }
      c.y += c.vy * dt; c.rot += c.spin * dt;

      if (!c.hot) {
        c.size -= c.meltRate * dt; c.dripT -= dt;
        if (c.dripT <= 0 && c.size > 0.25) {
          c.dripT = 0.22;
          this.drips.push({ x: c.x + api.rand(-8, 8), y: c.y + 10 * c.size, vy: c.vy + 75, life: 0.45 });
        }
        if (c.size <= 0.22) {
          this.puddles.push({ x: c.x, y: Math.min(594, c.y + 40), r: 14, life: 1.0 });
          this.combo = 0; api.sfx('splash'); this.cubes.splice(i, 1); continue;
        }
      } else if ((c.dripT -= dt) <= 0) {
        c.dripT = 0.14;
        this.drips.push({ x: c.x + api.rand(-6, 6), y: c.y - 12, vy: -35, life: 0.35, smoke: true });
      }

      if (Math.abs(c.x - this.bx) < 36 + 10 * c.size && Math.abs(c.y - mouthY) < 24 + 8 * c.size) {
        if (c.hot) {
          this.combo = 0; this.ice = Math.max(0, this.ice - 1);
          this.bMood = 'shock'; this.bMoodT = 0.7; this.bSquash = -0.7;
          api.addScore(-25, this.bx, mouthY - 26); api.fx.pop(this.bx, mouthY - 56, 'HOT!', '#ff4d6d');
          api.fx.burst(this.bx, mouthY, '#ff6b35', 14); api.fx.shake(7); api.sfx('miss');
        } else {
          this.combo++; this.ice++;
          const pts = Math.round(18 + c.size * 34 + Math.min(this.combo, 4) * 4);
          this.bMood = 'happy'; this.bMoodT = 0.5; this.bSquash = 0.85;
          api.addScore(pts, this.bx, mouthY - 22); api.fx.burst(this.bx, mouthY, '#aef4ff', 10);
          api.sfx(c.size > 0.72 ? 'good' : 'pop');
          if (c.size > 0.78) api.fx.pop(this.bx, mouthY - 52, 'BIG ICE!', '#7ce8ff');
          if (this.ice >= this.maxIce) {
            this.beanDrinkColor = this.variants[this.vIdx].color;
            this.beanMood = 'happy'; this.beanHappyT = 1.6; this.ice = 0;
            this.vIdx = (this.vIdx + 1) % this.variants.length;
            api.addScore(75, 58, 468); api.fx.pop(180, 320, 'ICE COLD! +75', '#ffd23f');
            api.fx.burst(58, 510, this.beanDrinkColor, 18); api.sfx('coin');
          }
        }
        this.cubes.splice(i, 1); continue;
      }

      if (c.y >= 590) {
        if (!c.hot) { this.puddles.push({ x: c.x, y: 594, r: 14 + c.size * 12, life: 1.2 }); this.combo = 0; api.sfx('splash'); }
        else api.fx.burst(c.x, 588, '#ff9f1c', 6);
        this.cubes.splice(i, 1);
      }
    }

    for (let i = this.drips.length - 1; i >= 0; i--) { const d = this.drips[i]; d.y += d.vy * dt; if ((d.life -= dt) <= 0) this.drips.splice(i, 1); }
    for (let i = this.puddles.length - 1; i >= 0; i--) { if ((this.puddles[i].life -= dt) <= 0) this.puddles.splice(i, 1); }
  },

  onDown(x, y, api) { this.dragging = true; this.targetX = api.clamp(x, 52, 308); this.targetY = api.clamp(y, 430, 548); },
  onMove(x, y, api) { if (this.dragging) { this.targetX = api.clamp(x, 52, 308); this.targetY = api.clamp(y, 430, 548); } },
  onUp() { this.dragging = false; this.targetY = 532; },

  drawCube(g, c, D) {
    const r = 18 * c.size;
    g.save(); g.translate(c.x, c.y); g.rotate(c.rot);
    if (c.hot) {
      g.fillStyle = 'rgba(255,90,30,.28)'; g.beginPath(); g.arc(0, 0, 22, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e63946'; g.strokeStyle = D.INK; g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(-4, -14); g.bezierCurveTo(14, -14, 16, 8, -8, 17);
      g.bezierCurveTo(-14, 19, -15, 12, -10, 6); g.bezierCurveTo(-3, 0, -10, -10, -4, -14); g.closePath();
      g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(4, -3, 3, 6, 0.3, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#2ec46d'; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-2, -14); g.quadraticCurveTo(0, -21, 5, -22); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(1, -2, 3.2, 0, 7); g.arc(7, -1, 3.2, 0, 7); g.fill();
      g.fillStyle = D.INK; g.beginPath(); g.arc(1.5, -2, 1.5, 0, 7); g.arc(7.5, -1, 1.5, 0, 7); g.fill();
    } else {
      D.roundRect(g, -r, -r, r * 2, r * 2, Math.max(4, 6 * c.size), '#aef4ff', Math.max(2.5, 3.5 * c.size));
      g.fillStyle = '#e6fbff'; g.beginPath(); g.roundRect(-r * 0.65, -r * 0.65, r * 0.85, r * 0.85, 3); g.fill();
      g.fillStyle = 'rgba(62,193,211,.35)'; g.beginPath(); g.roundRect(-r * 0.1, r * 0.1, r * 0.72, r * 0.55, 2); g.fill();
      if (c.size < 0.88) { g.fillStyle = '#7ce8ff'; g.beginPath(); g.ellipse(0, r + 3, 3.5 * c.size, 5 * c.size, 0, 0, Math.PI * 2); g.fill(); }
    }
    g.restore();
  },

  drawBottle(g, x, y, color, accent, D, api) {
    const sq = this.bSquash;
    g.save(); g.translate(x, y); g.scale(1 + sq * 0.14, 1 - sq * 0.12);
    g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(0, 52, 34, 9, 0, 0, Math.PI * 2); g.fill();
    // Flip-open cap
    g.save(); g.translate(22, -46); g.rotate(0.55); D.roundRect(g, -6, -16, 22, 14, 6, accent, 3.5); g.restore();
    // Insulated body & white accent band
    D.roundRect(g, -30, -36, 60, 84, 18, color, 4);
    g.fillStyle = accent; g.fillRect(-28, -22, 56, 13);
    g.strokeStyle = D.INK; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-29, -22); g.lineTo(29, -22); g.moveTo(-29, -9); g.lineTo(29, -9); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.roundRect(-22, -4, 9, 44, 4); g.fill();
    // Wide open mouth rim + ice peeking inside
    D.roundRect(g, -24, -52, 48, 18, 7, accent, 4);
    g.fillStyle = '#143242'; g.beginPath(); g.ellipse(0, -49, 19, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#aef4ff';
    for (let k = 0; k < Math.min(3, this.ice); k++) { g.beginPath(); g.roundRect(-12 + k * 8, -51, 9, 6, 2); g.fill(); }
    // Ice-inside meter
    D.roundRect(g, 13, -3, 10, 42, 5, 'rgba(27,27,47,.45)', 2);
    if (this.ice > 0) { const fh = Math.max(6, 38 * (this.ice / this.maxIce)); D.roundRect(g, 15, 37 - fh, 6, fh, 3, '#7ce8ff', 0); }
    // Cute face looking toward nearest cube
    let lx = 0, ly = -0.6;
    if (this.cubes.length) { lx = api.clamp((this.cubes[0].x - x) / 140, -1, 1); ly = api.clamp((this.cubes[0].y - y) / 220, -1, 0.3); }
    D.eyes(g, -4, 12, 0.88, this.bMood, lx, ly); D.mouth(g, -4, 24, 0.82, this.bMood);
    g.restore();
  },

  draw(g, api) {
    const D = api.draw, P = api.product;
    D.bg(g, '#ffb74d', '#fff3c4');
    // Sunbeam glow + blazing sun (clear of the ice cooler)
    g.save(); g.translate(310, 154); g.rotate(api.t * 0.25); g.fillStyle = 'rgba(255,235,140,.22)';
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(0, 0); g.lineTo(-18, -140); g.lineTo(18, -140); g.closePath(); g.fill(); }
    g.restore();
    D.sun(g, 310, 154, 0.86, api.t);

    // Heat shimmer waves
    g.strokeStyle = 'rgba(255,255,255,.38)'; g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const wy = 210 + i * 78 - ((api.t * 18 + i * 24) % 40), wx = 50 + (i % 2) * 145;
      g.beginPath();
      for (let k = 0; k <= 6; k++) { const px = wx + k * 16, py = wy + Math.sin(api.t * 5 + k + i) * 4; if (k === 0) g.moveTo(px, py); else g.lineTo(px, py); }
      g.stroke();
    }

    // Sea, sandy beach & boardwalk floor
    g.fillStyle = '#56cfe1'; g.fillRect(0, 448, 360, 44);
    g.fillStyle = '#ffe599'; g.beginPath(); g.moveTo(0, 488); g.quadraticCurveTo(110, 466, 220, 484); g.quadraticCurveTo(300, 495, 360, 476); g.lineTo(360, 565); g.lineTo(0, 565); g.closePath(); g.fill();
    g.fillStyle = '#e09f5a'; g.fillRect(0, 558, 360, 82);
    g.strokeStyle = D.INK; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 558); g.lineTo(360, 558); g.stroke();
    g.strokeStyle = '#c47f3b'; g.lineWidth = 2;
    for (let x = 24; x < 360; x += 48) { g.beginPath(); g.moveTo(x, 558); g.lineTo(x - 14, 640); g.stroke(); }

    // Sweaty bean customer
    const beanY = 568 - (this.beanHappyT > 0 ? Math.abs(Math.sin(api.t * 14)) * 14 : 0);
    D.bean(g, 48, beanY, { color: '#ff8fab', s: 0.92, mood: this.beanMood, t: api.t, facing: 1, squash: this.beanHappyT > 0 ? 0.25 : 0, look: { x: 0.7, y: -0.2 } });
    if (this.beanMood === 'wet') {
      const sy = (api.t * 36) % 18; g.fillStyle = '#7ce8ff';
      g.beginPath(); g.ellipse(26, 514 + sy, 3, 5, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(68, 504 + ((sy + 9) % 18), 2.5, 4, 0, 0, 7); g.fill();
    } else if (this.beanDrinkColor) {
      g.save(); g.translate(72, beanY - 38); g.rotate(-0.45);
      D.roundRect(g, -9, -16, 18, 30, 5, this.beanDrinkColor, 3); D.roundRect(g, -7, -21, 14, 6, 3, '#fff', 2.5); g.restore();
    }

    // Puddles
    for (const p of this.puddles) {
      g.save(); g.globalAlpha = api.clamp(p.life, 0, 0.85); g.fillStyle = '#7ce8ff';
      g.beginPath(); g.ellipse(p.x, p.y, p.r, p.r * 0.34, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }

    // Top Ice Cooler (below 60px HUD)
    D.roundRect(g, 28, 66, 304, 34, 12, '#d8f3ff', 3.5);
    g.fillStyle = '#7ce8ff'; g.fillRect(36, 70, 288, 10);
    const chutes = [88, 180, 272];
    for (let i = 0; i < 3; i++) D.roundRect(g, chutes[i] - 20, 92 + this.chuteKick[i] * 5, 40, 14, 5, '#48bfe3', 3);
    D.text(g, 'ICE COOLER', 180, 83, { size: 13, color: D.INK, stroke: null });

    // Drips, falling cubes & insulated bottle
    for (const d of this.drips) {
      g.save(); g.globalAlpha = api.clamp(d.life * 2, 0, 0.85); g.fillStyle = d.smoke ? '#ffe0b5' : '#aef4ff';
      g.beginPath(); g.arc(d.x, d.y, d.smoke ? 5 : 3.2, 0, Math.PI * 2); g.fill(); g.restore();
    }
    for (const c of this.cubes) this.drawCube(g, c, D);
    this.drawBottle(g, this.bx, this.by, this.variants[this.vIdx].color, P.accent || '#ffffff', D, api);

    if (api.t < 2.5) {
      g.save(); g.globalAlpha = api.clamp(1 - api.t / 2.5, 0, 1);
      D.text(g, '◀  DRAG BOTTLE  ▶', 180, 616, { size: 15, color: '#fff' }); g.restore();
    }
  },
});
