// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/bolt-rescue/game.js. Do not edit.
// Bolt Rescue: commuters on a busy train platform have draining phones. Flick lightning bolts from the power bank to save them!
PG.start({
  meta: { title: 'Bolt Rescue', howTo: 'Flick bolts to save dying phones!', target: 400, music: 'tense' },

  init(api) {
    this.lanes = [{ y: 270, s: 0.78 }, { y: 360, s: 0.89 }, { y: 452, s: 0.99 }];
    this.shirtColors = ['#ff8fab', '#3ec1d3', '#ffd23f', '#a66cff', '#ff9f68', '#64dfdf'];
    this.people = []; this.bolts = []; this.zaps = [];
    this.spawnT = 0; this.combo = 0; this.hold = null; this.bankPop = 0;
    this.trainX = -220; this.trainT = 2.5;
    const startBatts = [0.28, 0.48, 0.68, 0.42], startXs = [70, 155, 245, 305];
    for (let i = 0; i < 4; i++) this.spawn(api, startXs[i], i % this.lanes.length, startBatts[i]);
  },

  spawn(api, x, laneIdx, startBatt) {
    const lane = laneIdx !== undefined ? this.lanes[laneIdx] : api.pick(this.lanes);
    const dir = Math.random() < 0.5 ? 1 : -1;
    this.people.push({
      x: x ?? (dir > 0 ? -28 : 388), y: lane.y, s: lane.s, dir, speed: api.rand(24, 46),
      color: api.pick(this.shirtColors), batt: startBatt ?? api.rand(0.45, 0.88),
      drain: api.rand(0.055, 0.105), mood: 'neutral', savedT: 0, ko: false, leaving: false, squash: 0, off: api.rand(10),
    });
    this.people.sort((a, b) => a.y - b.y);
  },

  update(dt, api) {
    const drainMult = 1 + api.stage * 0.42 + api.pace * 0.25;
    const walkMult = 1 + api.stage * 0.3;
    const maxPeople = 4 + api.stage * 2;
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.people.length < maxPeople) {
      this.spawn(api);
      this.spawnT = Math.max(0.55, 1.35 - api.stage * 0.35);
    }
    this.bankPop = Math.max(0, this.bankPop - dt * 4);

    this.trainT -= dt;
    if (this.trainT <= 0) {
      this.trainX += 460 * dt;
      if (this.trainX > 520) { this.trainX = -320; this.trainT = api.rand(3.5, 6.5); }
    }

    for (const p of this.people) {
      p.squash *= Math.pow(0.01, dt);
      if (p.leaving) { p.x += p.dir * (p.ko ? 75 : 95) * dt; continue; }
      p.x += p.dir * p.speed * walkMult * dt;
      if (p.x < 34) { p.x = 34; p.dir = 1; }
      if (p.x > 326) { p.x = 326; p.dir = -1; }

      if (p.savedT > 0) {
        p.savedT -= dt; p.mood = 'happy';
        if (p.savedT <= 0) { p.leaving = true; p.dir = p.x < 180 ? -1 : 1; }
        continue;
      }
      p.batt = Math.max(0, p.batt - p.drain * drainMult * dt);
      if (p.batt <= 0) {
        p.ko = true; p.leaving = true; p.mood = 'ko'; p.squash = 0.55; p.dir = p.x < 180 ? -1 : 1;
        this.combo = 0;
        api.addScore(-25, p.x, p.y - 66 * p.s);
        api.fx.pop(p.x, p.y - 102 * p.s, '0% DEAD!', '#ff4d6d');
        api.sfx('miss'); api.fx.shake(6);
      } else {
        p.mood = p.batt < 0.22 ? 'shock' : p.batt < 0.42 ? 'sad' : 'neutral';
      }
    }
    this.people = this.people.filter(p => p.x > -70 && p.x < 430);

    for (const b of this.bolts) {
      b.vy += 420 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 7) b.trail.shift();
      if (b.dead) continue;
      for (let i = this.people.length - 1; i >= 0; i--) {
        const p = this.people[i];
        if (p.ko || p.leaving) continue;
        const tx = p.x, ty = p.y - 36 * p.s;
        if (api.dist(b.x, b.y, tx, ty) < 38 * p.s + 12) {
          b.dead = true; p.squash = -0.6;
          this.zaps.push({ x: tx, y: ty, life: 0.35, color: p.batt < 0.65 ? '#7bd389' : '#ffd23f' });
          if (p.batt < 0.32) {
            this.combo++;
            p.batt = 1; p.savedT = 1.1; p.mood = 'happy';
            api.addScore(75 + Math.min(this.combo, 4) * 10, tx, ty - 34);
            api.fx.pop(tx, ty - 62, this.combo >= 3 ? `CLUTCH x${this.combo}!` : 'CLUTCH!', '#7bd389');
            api.fx.burst(tx, ty, '#7bd389', 18); api.sfx('coin');
          } else if (p.batt < 0.68) {
            this.combo++;
            p.batt = 1; p.savedT = 1.0; p.mood = 'happy';
            api.addScore(45 + Math.min(this.combo, 4) * 5, tx, ty - 34);
            api.fx.burst(tx, ty, '#ffd23f', 14); api.sfx('good');
          } else {
            p.batt = 1; p.mood = 'happy';
            api.addScore(10, tx, ty - 34);
            api.fx.pop(tx, ty - 58, 'FULL!', '#cbd5e1');
            api.fx.burst(tx, ty, '#ffffff', 7); api.sfx('pop');
          }
          break;
        }
      }
      if (b.y < -40 || b.y > 700 || b.x < -50 || b.x > 410) b.dead = true;
    }
    this.bolts = this.bolts.filter(b => !b.dead);
    for (let i = this.zaps.length - 1; i >= 0; i--) {
      this.zaps[i].life -= dt;
      if (this.zaps[i].life <= 0) this.zaps.splice(i, 1);
    }
  },

  fireBolt(vx, vy, api) {
    this.bolts.push({ x: 180, y: 522, vx, vy, trail: [{ x: 180, y: 522 }], dead: false });
    this.bankPop = 1;
    api.sfx('whoosh');
    api.fx.burst(180, 518, api.product.accent || '#7bd389', 8);
  },

  onDown(x, y, api) { this.hold = { x, y, sx: x, sy: y }; api.sfx('tap'); },
  onMove(x, y) { if (this.hold) { this.hold.x = x; this.hold.y = y; } },
  onUp(x, y, f, api) {
    if (!this.hold) return;
    this.hold = null;
    let vx = f.vx, vy = f.vy;
    if (vy < -200) {
      vx = api.clamp(vx, -720, 720); vy = api.clamp(vy, -1250, -640);
    } else {
      const dx = x - 180, dy = Math.min(y, 450) - 522;
      const tFlight = api.clamp(Math.hypot(dx, dy) / 760, 0.28, 0.58);
      vx = api.clamp(dx / tFlight, -720, 720);
      vy = api.clamp((dy - 0.5 * 420 * tFlight * tFlight) / tFlight, -1250, -560);
    }
    this.fireBolt(vx, vy, api);
  },

  drawPhoneAndBattery(g, p, api) {
    const D = api.draw, s = p.s;
    const px = p.x + p.dir * 16 * s, py = p.y - 30 * s + Math.sin((api.t + p.off) * 10) * 1.5 * s;
    const pw = 13 * s, ph = 21 * s;
    D.roundRect(g, px - pw / 2, py - ph / 2, pw, ph, 3 * s, '#1e293b', 2.5 * s);
    g.fillStyle = p.ko ? '#111827' : p.batt > 0.55 ? '#7bd389' : p.batt > 0.25 ? '#ffd23f' : '#ff4d6d';
    g.globalAlpha = p.ko ? 1 : (0.35 + p.batt * 0.65);
    g.fillRect(px - pw / 2 + 2.5 * s, py - ph / 2 + 3 * s, pw - 5 * s, ph - 6 * s);
    g.globalAlpha = 1;

    const bw = 34 * s, bh = 16 * s;
    const pulse = !p.ko && p.batt < 0.3 ? 1 + Math.sin(api.t * 18) * 0.12 : 1;
    g.save();
    g.translate(p.x, p.y - 84 * s);
    g.scale(pulse, pulse);
    D.roundRect(g, bw / 2 - 1, -4 * s, 5 * s, 8 * s, 1.5 * s, '#fff', 2.5 * s);
    D.roundRect(g, -bw / 2, -bh / 2, bw, bh, 4 * s, '#ffffff', 3 * s);
    const fillCol = p.ko ? '#334155' : p.batt > 0.55 ? '#2ec46d' : p.batt > 0.28 ? '#ffb703' : '#ff4d6d';
    const fw = Math.max(0, (bw - 6 * s) * p.batt);
    if (fw > 1) { g.fillStyle = fillCol; g.beginPath(); g.roundRect(-bw / 2 + 3 * s, -bh / 2 + 3 * s, fw, bh - 6 * s, 2 * s); g.fill(); }
    if (!p.ko && p.batt < 0.28) D.text(g, '!', 0, -bh - 6 * s, { size: 16 * s, color: '#ff4d6d' });
    else if (p.savedT > 0) D.text(g, '100%', 0, -bh - 6 * s, { size: 12 * s, color: '#7bd389' });
    g.restore();
  },

  drawPowerBank(g, api) {
    const D = api.draw, P = api.product;
    const bodyCol = P.color || '#2b2d42', accCol = P.accent || '#7bd389';
    const cx = 180 + (this.hold ? api.clamp((this.hold.x - 180) * 0.14, -20, 20) : 0);
    const cy = 552 + (this.hold ? 4 : Math.sin(api.t * 4.5) * 2.5);
    const sq = this.bankPop * 0.16 - (this.hold ? 0.08 : 0);

    g.fillStyle = 'rgba(27,27,47,0.22)';
    g.beginPath(); g.ellipse(180, 594, 72, 13, 0, 0, 7); g.fill();
    g.save();
    g.translate(cx, cy);
    g.scale(1 - sq, 1 + sq);
    // Coiled USB cable + green zap tip
    g.strokeStyle = D.INK; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.moveTo(46, 6); g.bezierCurveTo(78, 6, 82, -32, 54, -40); g.stroke();
    g.strokeStyle = D.shade(bodyCol, 0.25); g.lineWidth = 4.5;
    g.beginPath(); g.moveTo(46, 6); g.bezierCurveTo(78, 6, 82, -32, 54, -40); g.stroke();
    D.roundRect(g, 40, -47, 16, 13, 3, accCol, 3);
    // Main chassis + highlight + port nub
    D.roundRect(g, -54, -34, 108, 68, 16, bodyCol, 4);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.beginPath(); g.roundRect(-48, -28, 96, 16, 8); g.fill();
    D.roundRect(g, -14, -42, 28, 10, 4, D.shade(bodyCol, 0.2), 3);
    // 4 green LEDs
    for (let i = 0; i < 4; i++) {
      g.fillStyle = accCol; g.globalAlpha = 0.7 + 0.3 * Math.sin(api.t * 8 + i * 0.9);
      g.beginPath(); g.arc(-27 + i * 18, -20, 4.2, 0, 7); g.fill();
      g.globalAlpha = 1; g.lineWidth = 2; g.strokeStyle = D.INK; g.stroke();
    }
    // Cheeky face
    const lx = this.hold ? api.clamp((this.hold.x - cx) / 100, -1, 1) : Math.sin(api.t * 2) * 0.4;
    D.eyes(g, 0, 1, 0.95, this.bankPop > 0.3 ? 'happy' : 'neutral', lx, this.hold ? -0.6 : -0.2);
    D.mouth(g, 0, 14, 0.85, this.hold ? 'shock' : 'happy');
    g.fillStyle = 'rgba(255,112,150,0.45)';
    g.beginPath(); g.arc(-22, 10, 4.5, 0, 7); g.arc(22, 10, 4.5, 0, 7); g.fill();
    g.restore();

    if (!this.hold) D.text(g, 'FLICK UP!', 180, 620, { size: 15, color: '#fff' });
  },

  drawBolt(g, b, api) {
    const D = api.draw;
    if (b.trail.length > 1) {
      g.strokeStyle = api.product.accent || '#7bd389'; g.lineWidth = 5; g.lineCap = 'round'; g.globalAlpha = 0.55;
      g.beginPath(); g.moveTo(b.trail[0].x, b.trail[0].y);
      for (let i = 1; i < b.trail.length; i++) g.lineTo(b.trail[i].x, b.trail[i].y);
      g.stroke(); g.globalAlpha = 1;
    }
    g.save();
    g.translate(b.x, b.y);
    g.rotate(Math.atan2(b.vy, b.vx) + Math.PI / 2);
    g.beginPath();
    g.moveTo(2, -18); g.lineTo(-10, 2); g.lineTo(-1, 2); g.lineTo(-5, 18); g.lineTo(11, -3); g.lineTo(2, -3);
    g.closePath();
    g.fillStyle = '#ffd23f'; g.fill();
    g.lineWidth = 3; g.strokeStyle = D.INK; g.lineJoin = 'round'; g.stroke();
    g.restore();
  },

  draw(g, api) {
    const D = api.draw;
    D.bg(g, '#7cc6fe', '#e0f2fe');
    // Distant city skyline
    g.fillStyle = '#93c5fd';
    for (const [bx, by, bw, bh] of [[10, 95, 42, 95], [58, 72, 36, 118], [102, 105, 50, 85], [168, 82, 44, 108], [220, 96, 48, 94], [278, 76, 38, 114], [322, 102, 38, 88]]) g.fillRect(bx, by, bw, bh);
    // Passing train silhouette
    if (this.trainT <= 0) {
      D.roundRect(g, this.trainX, 132, 260, 56, 14, '#f8fafc', 3);
      g.fillStyle = '#ee4d2d'; g.fillRect(this.trainX + 4, 166, 252, 8);
      for (let i = 0; i < 5; i++) D.roundRect(g, this.trainX + 18 + i * 48, 142, 34, 18, 4, '#38bdf8', 2);
    }
    // Roof beam, sign & platform wall/pillars
    g.fillStyle = '#334155'; g.fillRect(0, 62, 360, 12);
    D.roundRect(g, 110, 74, 140, 28, 7, '#1e293b', 3);
    D.text(g, 'PLATFORM 2', 180, 89, { size: 13, color: '#7bd389', stroke: null });
    g.fillStyle = '#cbd5e1'; g.fillRect(0, 184, 360, 34);
    g.strokeStyle = D.INK; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 184); g.lineTo(360, 184); g.stroke();
    for (const px of [24, 320]) { g.fillStyle = '#94a3b8'; g.fillRect(px, 74, 16, 144); g.strokeRect(px, 74, 16, 144); }

    // Platform floor with perspective tiles & tactile safety line
    const fl = g.createLinearGradient(0, 218, 0, 640);
    fl.addColorStop(0, '#e2e8f0'); fl.addColorStop(1, '#cbd5e1');
    g.fillStyle = fl; g.fillRect(0, 218, 360, 422);
    g.strokeStyle = 'rgba(148,163,184,0.45)'; g.lineWidth = 2;
    for (let i = -2; i <= 6; i++) { g.beginPath(); g.moveTo(45 * i, 232); g.lineTo(180 + (45 * i - 180) * 1.9, 640); g.stroke(); }
    g.fillStyle = '#ffd23f'; g.fillRect(0, 222, 360, 10);
    g.strokeStyle = D.INK; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(0, 222); g.lineTo(360, 222); g.moveTo(0, 232); g.lineTo(360, 232); g.stroke();
    g.fillStyle = '#cbd5e1';
    for (const l of this.lanes) g.fillRect(0, l.y + 3, 360, 3);

    // Commuters + phones
    for (const p of this.people) {
      D.bean(g, p.x, p.y, { color: p.color, s: p.s, t: api.t + p.off, walk: p.savedT > 0 ? 0 : 1, facing: p.dir, mood: p.mood, squash: p.squash });
      this.drawPhoneAndBattery(g, p, api);
    }
    // Electric zap rings
    for (const z of this.zaps) {
      const k = 1 - z.life / 0.35;
      g.save(); g.globalAlpha = 1 - k; g.strokeStyle = z.color; g.lineWidth = 5 * (1 - k) + 1;
      g.beginPath(); g.arc(z.x, z.y, 16 + k * 34, 0, 7); g.stroke(); g.restore();
    }
    if (this.hold) {
      g.strokeStyle = api.product.accent || '#7bd389'; g.lineWidth = 4; g.setLineDash([7, 7]);
      g.beginPath(); g.moveTo(180, 522); g.lineTo(this.hold.x, Math.min(this.hold.y, 480)); g.stroke(); g.setLineDash([]);
    }
    this.drawPowerBank(g, api);
    for (const b of this.bolts) this.drawBolt(g, b, api);
  },
});
