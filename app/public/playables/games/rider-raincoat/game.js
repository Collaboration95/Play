// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/rider-raincoat/game.js. Do not edit.
// Rider Raincoat: Malaysian monsoon road. Flick or tap yellow raincoats onto delivery riders before they hit the storm!
PG.start({
  meta: { title: 'Rider Raincoat', howTo: 'Throw raincoats on riders before the storm!', target: 380, music: 'tense' },

  init(api) {
    this.lanes = [{ y: 342, s: 0.78 }, { y: 438, s: 0.94 }];
    this.bikeColors = ['#ee4d2d', '#2ec46d', '#3ec1d3', '#ff8c42'];
    this.riders = []; this.coats = []; this.drops = []; this.splashes = [];
    this.puddles = [{ x: 235, y: 346, rx: 24 }, { x: 305, y: 444, rx: 30 }, { x: 205, y: 442, rx: 22 }];
    this.pad = { x: 78, y: 562 };
    this.hold = null; this.cooldown = 0; this.spawnT = 0.2; this.combo = 0;
    this.cloudEdge = 215; this.flashT = 0;
    for (let i = 0; i < 42; i++) this.drops.push({ x: api.rand(140, 365), y: api.rand(115, 480), l: api.rand(10, 18), v: api.rand(360, 480) });
    this.spawn(api, 35, 1); this.spawn(api, -40, 0);
  },

  spawn(api, x, laneIdx) {
    const idx = laneIdx !== undefined ? laneIdx : (Math.random() < 0.5 ? 0 : 1);
    const lane = this.lanes[idx];
    this.riders.push({
      x: x !== undefined ? x : -48, y: lane.y, s: lane.s, lane: idx,
      speed: 68 + api.stage * 24 + api.rand(0, 22), bike: api.pick(this.bikeColors),
      shirt: api.pick(['#ff8fab', '#7bd389', '#a66cff', '#56cfe1']),
      coated: false, soaked: false, scoredDry: false, mood: 'neutral', squash: 0, wobble: 0, off: api.rand(10),
    });
    this.riders.sort((a, b) => a.y - b.y);
  },

  throwCoat(vx, vy, api) {
    if (this.cooldown > 0) return;
    this.cooldown = 0.14;
    this.coats.push({ x: this.pad.x, y: this.pad.y - 12, vx, vy, rot: 0, spin: vx / 140, s: 1.05, done: false });
    api.sfx('whoosh');
  },

  aimAt(tx, ty, api) {
    const sx = this.pad.x, sy = this.pad.y - 12;
    const tFlight = api.clamp(api.dist(sx, sy, tx, ty) / 480, 0.28, 0.55);
    const vx = api.clamp((tx - sx) / tFlight, -180, 720);
    const vy = api.clamp((ty - sy - 0.5 * 980 * tFlight * tFlight) / tFlight, -1080, -360);
    this.throwCoat(vx, vy, api);
  },

  onDown(x, y, api) {
    this.hold = { x, y, startX: x, startY: y, onPad: api.dist(x, y, this.pad.x, this.pad.y) < 76 };
    api.sfx('tap');
  },
  onMove(x, y) { if (this.hold) { this.hold.x = x; this.hold.y = y; } },
  onUp(x, y, f, api) {
    if (!this.hold) return;
    const h = this.hold; this.hold = null;
    const moved = Math.hypot(f.dx, f.dy);
    if (moved > 28 && (f.vy < -140 || f.vx > 140)) {
      this.throwCoat(api.clamp(f.vx * 0.9, -150, 760), api.clamp(f.vy * 0.95, -1120, -420), api);
      return;
    }
    if (h.onPad && moved < 28) {
      const cand = this.riders.filter(r => !r.coated && !r.soaked && r.x > -10 && r.x < this.cloudEdge + 10).sort((a, b) => b.x - a.x)[0];
      if (cand) { this.aimAt(cand.x + cand.speed * 0.32, cand.y - 46 * cand.s, api); return; }
      this.aimAt(150, 360, api); return;
    }
    let target = null, bestD = 68;
    for (const r of this.riders) {
      if (r.coated || r.soaked) continue;
      const d = api.dist(x, y, r.x, r.y - 42 * r.s);
      if (d < bestD) { bestD = d; target = r; }
    }
    if (target) this.aimAt(target.x + target.speed * 0.3, target.y - 46 * target.s, api);
    else this.aimAt(x, Math.min(y, 440), api);
  },

  update(dt, api) {
    if (this.cooldown > 0) this.cooldown -= dt;
    this.cloudEdge = api.lerp(215, 146, api.pace);
    if (api.stage >= 1 && Math.random() < dt * (0.35 + api.stage * 0.3)) this.flashT = 0.14;
    if (this.flashT > 0) this.flashT -= dt;

    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.riders.length < 4 + api.stage * 2) {
      this.spawn(api);
      this.spawnT = Math.max(0.65, 1.55 - api.stage * 0.42 - api.pace * 0.18);
    }

    for (const r of this.riders) {
      r.x += r.speed * (r.coated ? 1.25 : r.soaked ? 0.85 : 1) * dt;
      if (r.squash > 0) r.squash = Math.max(0, r.squash - dt * 2.5);
      if (r.wobble > 0) r.wobble = Math.max(0, r.wobble - dt * 1.1);
      if (r.x >= this.cloudEdge + 6) {
        if (r.coated && !r.scoredDry) {
          r.scoredDry = true; this.combo++;
          api.addScore(35 + Math.min(this.combo, 5) * 10, r.x, r.y - 78 * r.s);
          api.sfx(this.combo >= 3 ? 'coin' : 'good');
          api.fx.burst(r.x, r.y - 52 * r.s, api.product.color, 12);
          if (this.combo >= 3) api.fx.pop(r.x, r.y - 108 * r.s, `DRY x${this.combo}!`, '#7bd389');
        } else if (!r.coated && !r.soaked) {
          r.soaked = true; r.mood = 'wet'; r.wobble = 1; this.combo = 0;
          api.addScore(-15, r.x, r.y - 78 * r.s); api.sfx('splash'); api.fx.shake(5);
          api.fx.burst(r.x, r.y - 40 * r.s, '#7cc6ff', 14);
        }
      }
      for (const pd of this.puddles) {
        if (Math.abs(r.x - pd.x) < 10 && Math.abs(r.y - pd.y) < 14 && Math.random() < dt * 18) {
          this.splashes.push({ x: r.x - 10, y: r.y + 2, vx: api.rand(-50, -10), vy: api.rand(-110, -55), r: api.rand(2.5, 4.5), life: 0.35 });
        }
      }
    }
    this.riders = this.riders.filter(r => r.x < 430);

    for (const c of this.coats) {
      c.vy += 980 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.spin * dt;
      c.s = Math.max(0.7, 1.05 - (560 - c.y) / 1400);
      if (c.done) continue;
      for (let i = this.riders.length - 1; i >= 0; i--) {
        const r = this.riders[i];
        if (r.coated || r.soaked) continue;
        const rx = r.x, ry = r.y - 46 * r.s;
        if (Math.abs(c.x - rx) < 34 * r.s + 12 && Math.abs(c.y - ry) < 36 * r.s + 12) {
          c.done = true; c.dead = true; r.coated = true; r.mood = 'happy'; r.squash = 0.75;
          api.addScore(15, rx, ry - 24); api.sfx('pop'); api.fx.burst(rx, ry, api.product.color, 10);
          break;
        }
      }
      if (!c.done && (c.y > 670 || c.x > 400 || c.x < -40)) { c.done = true; c.dead = true; }
    }
    this.coats = this.coats.filter(c => !c.dead);

    while (this.drops.length < 34 + api.stage * 14) this.drops.push({ x: api.rand(this.cloudEdge, 375), y: 120, l: api.rand(10, 18), v: api.rand(380, 500) });
    for (const d of this.drops) {
      d.x -= d.v * 0.24 * dt; d.y += d.v * dt;
      if (d.y > 476 || d.x < this.cloudEdge - 14) { d.x = api.rand(this.cloudEdge + 6, 395); d.y = api.rand(110, 155); }
    }
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const s = this.splashes[i]; s.life -= dt; s.vy += 320 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.life <= 0) this.splashes.splice(i, 1);
    }
  },

  drawCoat(g, x, y, s, rot, P) {
    const INK = '#1b1b2f';
    g.save(); g.translate(x, y); g.rotate(rot || 0); g.scale(s, s);
    g.lineWidth = 3.5; g.strokeStyle = INK; g.lineJoin = 'round'; g.fillStyle = P.color;
    g.beginPath();
    g.moveTo(-11, -10); g.lineTo(-24, 4); g.lineTo(-17, 11); g.lineTo(-12, 4);
    g.lineTo(-15, 22); g.lineTo(15, 22); g.lineTo(12, 4); g.lineTo(17, 11);
    g.lineTo(24, 4); g.lineTo(11, -10); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.arc(0, -14, 11, Math.PI * 0.95, Math.PI * 2.05); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-6, 5, 3.5, 9, -0.15, 0, 7); g.fill();
    g.fillStyle = P.accent || INK;
    g.beginPath(); g.arc(0, -1, 2.3, 0, 7); g.arc(0, 7, 2.3, 0, 7); g.arc(0, 15, 2.3, 0, 7); g.fill();
    g.restore();
  },

  drawRider(g, r, api) {
    const D = api.draw, P = api.product, s = r.s, INK = D.INK;
    const wob = r.wobble > 0 ? Math.sin(api.t * 36) * 0.14 * r.wobble : 0;
    g.save(); g.translate(r.x, r.y + Math.sin(api.t * 18 + r.off) * 1.5 * s); g.rotate(wob);
    g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(0, 6 * s, 32 * s, 7 * s, 0, 0, 7); g.fill();
    D.roundRect(g, -34 * s, -44 * s, 22 * s, 20 * s, 4 * s, r.bike, 3 * s);
    g.fillStyle = '#fff'; g.fillRect(-30 * s, -36 * s, 14 * s, 4 * s);
    D.bean(g, -2 * s, -16 * s, {
      color: r.coated ? P.color : r.shirt, s: s * (r.coated ? 0.88 : 0.78),
      mood: r.mood, t: api.t + r.off, facing: 1, squash: r.squash, look: { x: 1, y: r.coated ? 0 : -0.3 },
      hat: (gg, hx, hy, hs) => {
        gg.lineWidth = 3 * hs; gg.strokeStyle = INK; gg.fillStyle = r.coated ? P.color : '#f5f5f2';
        gg.beginPath(); gg.arc(hx, hy + 10 * hs, 20 * hs, Math.PI, 0); gg.closePath(); gg.fill(); gg.stroke();
        gg.fillStyle = '#2b2d42'; gg.beginPath(); gg.roundRect(hx + 4 * hs, hy + 1 * hs, 16 * hs, 8 * hs, 3 * hs); gg.fill(); gg.stroke();
        if (r.coated) {
          gg.strokeStyle = D.shade(P.color, -0.2); gg.lineWidth = 3 * hs;
          gg.beginPath(); gg.arc(hx - 1 * hs, hy + 10 * hs, 22 * hs, Math.PI * 0.92, Math.PI * 1.92); gg.stroke();
        }
      },
    });
    if (r.coated) {
      g.fillStyle = P.accent || INK;
      for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(6 * s, (-42 + i * 7) * s, 2.2 * s, 0, 7); g.fill(); }
      D.blob(g, 20 * s, -62 * s, 9 * s, 9 * s, '#fff', { lw: 2.5 * s });
      D.text(g, '👍', 20 * s, -61 * s, { size: 11 * s, stroke: null });
    }
    g.lineWidth = 3.5 * s; g.strokeStyle = INK; g.fillStyle = r.bike;
    g.beginPath();
    g.moveTo(-24 * s, -8 * s); g.lineTo(14 * s, -8 * s); g.lineTo(24 * s, -28 * s);
    g.lineTo(16 * s, -28 * s); g.lineTo(8 * s, -15 * s); g.lineTo(-22 * s, -15 * s); g.closePath();
    g.fill(); g.stroke();
    D.blob(g, 24 * s, -25 * s, 4.5 * s, 4 * s, '#fff3b0', { lw: 2.5 * s });
    for (const wx of [-17 * s, 18 * s]) {
      D.blob(g, wx, -3 * s, 10 * s, 10 * s, '#2b2d42', { lw: 3 * s });
      D.blob(g, wx, -3 * s, 4 * s, 4 * s, '#d9d9d9', { lw: 2 * s });
    }
    g.restore();
  },

  draw(g, api) {
    const D = api.draw, P = api.product, INK = D.INK;
    const sky = g.createLinearGradient(0, 0, 360, 0);
    sky.addColorStop(0, '#9bd3f5'); sky.addColorStop(0.55, '#7c9eb8'); sky.addColorStop(1, '#3c4966');
    g.fillStyle = sky; g.fillRect(0, 0, 360, 300);
    if (this.flashT > 0) { g.fillStyle = 'rgba(255,255,220,.38)'; g.fillRect(this.cloudEdge - 20, 60, 380, 240); }

    g.fillStyle = '#5c728a';
    for (const [bx, by, bw, bh] of [[14, 210, 26, 70], [44, 192, 22, 88], [72, 222, 30, 58], [116, 174, 14, 106], [134, 174, 14, 106], [160, 215, 28, 65], [210, 204, 34, 76], [268, 198, 28, 82], [312, 212, 36, 68]]) g.fillRect(bx, by, bw, bh);
    g.fillRect(126, 206, 12, 5);
    g.beginPath(); g.moveTo(123, 174); g.lineTo(123, 156); g.moveTo(141, 174); g.lineTo(141, 156); g.strokeStyle = '#5c728a'; g.lineWidth = 3; g.stroke();
    for (const px of [34, 96]) {
      const sway = Math.sin(api.t * 4 + px) * 5;
      g.strokeStyle = '#6c584c'; g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(px, 268); g.quadraticCurveTo(px + sway * 0.5, 240, px + sway, 218); g.stroke();
      g.strokeStyle = '#388e50'; g.lineWidth = 4;
      for (const a of [-2.4, -1.7, -0.8, -0.2, 0.4]) {
        g.beginPath(); g.moveTo(px + sway, 218);
        g.quadraticCurveTo(px + sway + Math.cos(a) * 14, 212 + Math.sin(a) * 10, px + sway + Math.cos(a) * 22, 222 + Math.sin(a) * 14); g.stroke();
      }
    }

    g.fillStyle = '#4ea864'; g.fillRect(0, 266, 360, 26);
    g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 266); g.lineTo(360, 266); g.stroke();
    for (let x = 0; x < 360; x += 36) { g.fillStyle = (x / 36) % 2 ? '#fff' : '#ee4d2d'; g.fillRect(x, 286, 36, 8); }

    g.fillStyle = '#464a63'; g.fillRect(0, 294, 360, 186);
    g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 294); g.lineTo(360, 294); g.moveTo(0, 480); g.lineTo(360, 480); g.stroke();
    g.fillStyle = '#ffd23f'; for (let x = 10; x < 360; x += 48) g.fillRect(x, 384, 26, 6);

    g.fillStyle = 'rgba(20,28,48,.22)'; g.fillRect(this.cloudEdge, 294, 360 - this.cloudEdge, 186);
    for (const pd of this.puddles) {
      D.blob(g, pd.x, pd.y + 8, pd.rx, 7, '#6ba8d8', { lw: 2.5 });
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(pd.x - 5, pd.y + 6, pd.rx * 0.4, 2.5, 0, 0, 7); g.fill();
      const rip = (api.t * 2 + pd.x) % 1;
      g.strokeStyle = `rgba(255,255,255,${(1 - rip) * 0.55})`; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(pd.x + 4, pd.y + 8, 4 + rip * 12, 1.5 + rip * 3.5, 0, 0, 7); g.stroke();
    }

    g.fillStyle = '#d8cbb8'; g.fillRect(0, 480, 360, 160);
    g.fillStyle = '#c8b8a2'; g.fillRect(0, 480, 360, 10);
    g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(304, 592); g.lineTo(304, 540); g.stroke();
    g.save(); g.translate(304, 534); g.rotate(Math.PI / 4); D.roundRect(g, -20, -20, 40, 40, 6, '#ffd23f', 3.5); g.restore();
    D.text(g, '⚡', 304, 534, { size: 22, color: INK, stroke: null });
    D.text(g, 'MONSOON', 304, 606, { size: 11, color: '#5c5346', stroke: null });

    g.save(); g.setLineDash([7, 7]); g.strokeStyle = 'rgba(255,210,63,.55)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(this.cloudEdge, 296); g.lineTo(this.cloudEdge, 478); g.stroke(); g.restore();

    for (const r of this.riders) this.drawRider(g, r, api);

    g.strokeStyle = 'rgba(180,224,255,.8)'; g.lineWidth = 2.5; g.lineCap = 'round';
    for (const d of this.drops) {
      if (d.x < this.cloudEdge - 8) continue;
      g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x - d.l * 0.28, d.y + d.l); g.stroke();
    }
    g.fillStyle = '#a8dcff'; for (const sp of this.splashes) { g.beginPath(); g.arc(sp.x, sp.y, sp.r, 0, 7); g.fill(); }

    const cx = this.cloudEdge;
    g.save(); g.fillStyle = '#333b57'; g.strokeStyle = INK; g.lineWidth = 4.5; g.lineJoin = 'round';
    g.beginPath();
    g.arc(cx + 16, 134, 24, Math.PI * 0.5, Math.PI * 1.45);
    g.arc(cx + 50, 108, 32, Math.PI * 1.05, Math.PI * 1.9);
    g.arc(cx + 104, 98, 36, Math.PI * 1.1, Math.PI * 1.92);
    g.arc(cx + 156, 114, 34, Math.PI * 1.15, Math.PI * 0.45);
    g.lineTo(cx + 16, 158); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#262c44'; g.beginPath(); g.roundRect(cx + 10, 136, 168, 18, 9); g.fill();
    const fx = Math.min(308, cx + 82);
    D.eyes(g, fx, 118, 0.95, 'shock', -0.6, 0.5); D.mouth(g, fx, 135, 0.9, 'sad');
    g.strokeStyle = INK; g.lineWidth = 3.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(fx - 15, 106); g.lineTo(fx - 3, 111); g.moveTo(fx + 15, 106); g.lineTo(fx + 3, 111); g.stroke();
    g.restore();

    D.blob(g, this.pad.x, this.pad.y + 20, 56, 18, '#fff', { lw: 3 });
    D.text(g, 'FLICK / TAP', this.pad.x, this.pad.y + 52, { size: 14, color: '#fff' });
    const coatX = this.hold && this.hold.onPad ? api.lerp(this.pad.x, this.hold.x, 0.35) : this.pad.x;
    const coatY = this.hold && this.hold.onPad ? api.lerp(this.pad.y - 6, this.hold.y, 0.35) : this.pad.y - 8 + Math.sin(api.t * 6) * 3;
    this.drawCoat(g, coatX, coatY, 1.45, this.hold ? -0.15 : 0, P);
    for (const c of this.coats) this.drawCoat(g, c.x, c.y, 1.15 * c.s, c.rot, P);
  },
});
