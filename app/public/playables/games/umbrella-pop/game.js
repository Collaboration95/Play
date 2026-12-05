// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/umbrella-pop/game.js. Do not edit.
// Umbrella Pop: tap walkers to pop open their navy auto-umbrella right when a rain burst hits!
PG.start({
  meta: { title: 'Umbrella Pop', howTo: 'Tap to pop the umbrella when rain hits!', target: 320, music: 'bouncy' },

  init(api) {
    this.lanes = [{ y: 345, s: 0.78 }, { y: 452, s: 0.88 }, { y: 562, s: 0.98 }];
    this.shirts = ['#ff8fab', '#ffd23f', '#7bd389', '#ff9f68', '#a66cff', '#3ec1d3'];
    this.cols = [58, 140, 220, 302];
    this.walkers = [];
    this.bursts = [];
    this.clouds = this.cols.map((x, i) => ({ x, y: 112 + (i % 2) * 14, off: i * 1.7, rumble: 0 }));
    this.spawnWalkerT = 0;
    this.spawnBurstT = 0.45;
    this.combo = 0;
    this.nextBurstId = 1;
    for (let i = 0; i < 5; i++) this.spawnWalker(api, api.rand(45, 315));
    this.spawnBurst(api);
  },

  spawnWalker(api, x) {
    const lane = api.pick(this.lanes), dir = Math.random() < 0.5 ? 1 : -1;
    this.walkers.push({
      x: x ?? (dir > 0 ? -32 : 392), y: lane.y, s: lane.s, dir, speed: api.rand(42, 62),
      color: api.pick(this.shirts), mood: 'neutral', moodT: 0, openT: 0, popAnim: 0, cdT: 0,
      squash: 0, savedBurstId: 0, wetBurstId: 0, dryMiss: false, off: api.rand(10),
    });
    this.walkers.sort((a, b) => a.y - b.y);
  },

  spawnBurst(api) {
    const busy = new Set(this.bursts.map(b => b.colIdx));
    const free = [0, 1, 2, 3].filter(i => !busy.has(i));
    if (!free.length) return;
    let colIdx = api.pick(free);
    const near = free.filter(ci => this.walkers.some(w => Math.abs(w.x - this.cols[ci]) < 68));
    if (near.length && Math.random() < 0.78) colIdx = api.pick(near);
    this.bursts.push({ id: this.nextBurstId++, colIdx, x: this.cols[colIdx], w: 78, phase: 'warn', t: 0.8, dur: 1.25 });
  },

  onDown(x, y, api) {
    let best = null, bestDist = 66;
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const w = this.walkers[i], d = api.dist(x, y, w.x, w.y - 36 * w.s);
      if (d < bestDist) { bestDist = d; best = w; }
    }
    if (!best) return;
    if (best.openT > 0 || best.cdT > 0) { api.sfx('tap'); best.squash = 0.25; return; }

    const active = this.bursts.find(b => {
      const dx = b.x - best.x;
      return Math.abs(dx) < b.w * 0.64 || (Math.sign(dx) === best.dir && Math.abs(dx) < b.w * 0.96);
    });
    best.popAnim = 0.01; best.squash = -0.55; api.sfx('pop');
    if (active) {
      best.openT = 1.5; best.dryMiss = false;
      if (active.phase === 'rain' && Math.abs(best.x - active.x) < active.w * 0.54 && best.savedBurstId !== active.id) {
        this.awardBlock(best, active, api);
      }
    } else {
      best.openT = 0.42; best.dryMiss = true; best.mood = 'shock'; best.moodT = 0.55; this.combo = 0;
      api.fx.pop(best.x, best.y - 84 * best.s, 'NO RAIN', '#cbd5e1');
    }
  },

  awardBlock(w, burst, api) {
    w.savedBurstId = burst.id; w.mood = 'happy'; w.moodT = 1.4; w.squash = 0.65; this.combo++;
    const pts = 50 + Math.min(this.combo - 1, 4) * 10;
    api.addScore(pts, w.x, w.y - 96 * w.s);
    api.sfx('good'); api.fx.burst(w.x, w.y - 86 * w.s, api.product.accent || '#ffffff', 12);
    if (this.combo >= 3) api.fx.pop(w.x, w.y - 124 * w.s, `DRY x${this.combo}!`, '#ffd23f');
  },

  update(dt, api) {
    const speedUp = 1 + api.stage * 0.34;
    this.spawnWalkerT -= dt;
    if (this.spawnWalkerT <= 0 && this.walkers.length < 5 + api.stage * 2) {
      this.spawnWalker(api); this.spawnWalkerT = 1.25 - api.stage * 0.32;
    }
    this.spawnBurstT -= dt;
    if (this.spawnBurstT <= 0 && this.bursts.length < 2 + api.stage) {
      this.spawnBurst(api); this.spawnBurstT = 1.45 - api.stage * 0.36;
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]; b.t -= dt;
      if (b.phase === 'warn' && b.t <= 0) { b.phase = 'rain'; b.t = b.dur; api.sfx('whoosh'); }
      else if (b.phase === 'rain' && b.t <= 0) this.bursts.splice(i, 1);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const b = this.bursts.find(x => x.colIdx === i);
      this.clouds[i].rumble = b ? (b.phase === 'rain' ? 1 : 0.65) : 0;
    }

    for (const w of this.walkers) {
      w.x += w.dir * w.speed * speedUp * (w.mood === 'wet' ? 1.45 : 1) * dt;
      w.squash *= Math.pow(0.002, dt);
      if (w.openT > 0) {
        w.openT -= dt; w.popAnim = Math.min(1, w.popAnim + dt * 9);
        if (w.openT <= 0) { w.openT = 0; w.popAnim = 0; if (w.dryMiss) { w.cdT = 0.85; w.dryMiss = false; } }
      }
      if (w.cdT > 0) w.cdT = Math.max(0, w.cdT - dt);
      if (w.moodT > 0) { w.moodT -= dt; if (w.moodT <= 0) w.mood = 'neutral'; }

      for (const b of this.bursts) {
        if (b.phase !== 'rain' || Math.abs(w.x - b.x) >= b.w * 0.46) continue;
        if (w.openT > 0) {
          if (w.savedBurstId !== b.id) this.awardBlock(w, b, api);
        } else if (w.wetBurstId !== b.id && b.t < b.dur - 0.12) {
          w.wetBurstId = b.id; w.mood = 'wet'; w.moodT = 1.2; w.squash = 0.5; this.combo = 0;
          api.addScore(-15, w.x, w.y - 76 * w.s);
          api.sfx('splash'); api.fx.burst(w.x, w.y - 54 * w.s, '#6ec6ff', 10); api.fx.shake(4);
        }
      }
    }
    this.walkers = this.walkers.filter(w => w.x > -60 && w.x < 420);
  },

  drawUmbrella(g, x, y, s, anim, P, D) {
    const spring = anim < 1 ? 1 + Math.sin(anim * Math.PI) * 0.25 : 1;
    const openW = Math.max(0.2, Math.min(1.18, anim * 1.15)) * spring;
    const navy = P.color || '#22336b', trim = P.accent || '#ffffff';
    g.save(); g.translate(x, y); g.scale(openW, 0.85 + 0.15 * spring);

    g.strokeStyle = D.INK; g.lineWidth = 4 * s; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, -16 * s); g.lineTo(0, 34 * s); g.arc(5 * s, 34 * s, 5 * s, Math.PI, 0, true); g.stroke();

    const canopy = () => {
      g.beginPath(); g.moveTo(-36 * s, 0); g.bezierCurveTo(-34 * s, -34 * s, 34 * s, -34 * s, 36 * s, 0);
      g.quadraticCurveTo(24 * s, -6 * s, 12 * s, 0); g.quadraticCurveTo(0, -6 * s, -12 * s, 0);
      g.quadraticCurveTo(-24 * s, -6 * s, -36 * s, 0); g.closePath();
    };
    canopy(); g.fillStyle = navy; g.fill();
    g.fillStyle = 'rgba(255,255,255,.16)';
    g.beginPath(); g.moveTo(-18 * s, -3 * s); g.bezierCurveTo(-16 * s, -24 * s, 4 * s, -24 * s, 6 * s, -3 * s); g.closePath(); g.fill();

    g.strokeStyle = trim; g.lineWidth = 3 * s;
    g.beginPath(); g.moveTo(-33 * s, -2 * s); g.quadraticCurveTo(-22 * s, -7 * s, -12 * s, -2 * s);
    g.quadraticCurveTo(0, -7 * s, 12 * s, -2 * s); g.quadraticCurveTo(22 * s, -7 * s, 33 * s, -2 * s); g.stroke();

    canopy(); g.strokeStyle = D.INK; g.lineWidth = 3.5 * s; g.stroke();
    g.lineWidth = 2 * s;
    g.beginPath(); g.moveTo(0, -25 * s); g.quadraticCurveTo(-10 * s, -14 * s, -12 * s, 0);
    g.moveTo(0, -25 * s); g.quadraticCurveTo(10 * s, -14 * s, 12 * s, 0); g.stroke();
    D.blob(g, 0, -27 * s, 3 * s, 4 * s, trim, { lw: 2.5 * s });
    g.restore();
  },

  drawClosedUmbrella(g, w, P, D) {
    const s = w.s;
    g.save(); g.translate(w.x + w.dir * 23 * s, w.y - 22 * s); g.rotate(w.dir * 0.28);
    g.strokeStyle = D.INK; g.lineWidth = 3 * s; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, -16 * s); g.arc(3.5 * s, -16 * s, 3.5 * s, Math.PI, 0, false); g.stroke();
    g.fillStyle = P.color || '#22336b'; g.lineWidth = 2.5 * s;
    g.beginPath(); g.moveTo(-4.5 * s, -12 * s); g.lineTo(4.5 * s, -12 * s); g.lineTo(1.5 * s, 16 * s); g.lineTo(-1.5 * s, 16 * s); g.closePath();
    g.fill(); g.stroke();
    g.fillStyle = P.accent || '#ffffff'; g.fillRect(-4 * s, -4 * s, 8 * s, 3.5 * s);
    g.restore();
  },

  drawStormCloud(g, x, y, rumble, D) {
    const col = rumble > 0.8 ? '#3e4e63' : rumble > 0 ? '#50637a' : '#6b7f96';
    const puffs = [{ x: -24, y: 4, r: 16 }, { x: -6, y: -9, r: 20 }, { x: 16, y: -5, r: 17 }, { x: 29, y: 5, r: 13 }];
    g.save(); g.translate(x, y);
    g.fillStyle = D.INK;
    for (const pf of puffs) { g.beginPath(); g.arc(pf.x, pf.y, pf.r + 3.5, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.roundRect(-30, 3, 64, 19, 9); g.fill();
    g.fillStyle = col;
    for (const pf of puffs) { g.beginPath(); g.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.roundRect(-27, 5, 58, 14, 7); g.fill();
    D.eyes(g, 0, 1, 0.72, rumble > 0.8 ? 'shock' : 'neutral', 0, 0.65);
    g.restore();
  },

  draw(g, api) {
    const D = api.draw, P = api.product;
    D.bg(g, '#6a89b0', '#c7d9ea');

    const bldgs = [
      { x: -6, w: 68, h: 120, c: '#7d93b0' }, { x: 58, w: 76, h: 148, c: '#6e83a1' },
      { x: 130, w: 84, h: 112, c: '#869bb8' }, { x: 210, w: 74, h: 152, c: '#6a7f9e' }, { x: 280, w: 86, h: 126, c: '#7d93b0' },
    ];
    for (const b of bldgs) {
      D.roundRect(g, b.x, 265 - b.h, b.w, b.h, 4, b.c, 3);
      g.fillStyle = '#ffe599';
      for (let wy = 265 - b.h + 16; wy < 236; wy += 24)
        for (let wx = b.x + 12; wx < b.x + b.w - 16; wx += 22) g.fillRect(wx, wy, 10, 14);
    }

    g.fillStyle = '#b8c4d4'; g.fillRect(0, 260, 360, 380);
    g.fillStyle = '#9aa9bd'; g.fillRect(0, 258, 360, 8);
    for (const l of this.lanes) { g.fillStyle = '#a4b3c7'; g.fillRect(0, l.y + 4, 360, 5); }
    g.fillStyle = 'rgba(255,255,255,.32)';
    for (let cx = 24; cx < 340; cx += 62) g.fillRect(cx, 586, 34, 42);

    for (const b of this.bursts) {
      if (b.phase === 'warn') {
        const pulse = 0.55 + Math.sin(api.t * 20) * 0.35;
        g.fillStyle = `rgba(34, 51, 107, ${0.14 * pulse})`; g.fillRect(b.x - b.w / 2, 128, b.w, 465);
        g.strokeStyle = `rgba(124, 198, 255, ${0.8 * pulse})`; g.lineWidth = 2.5; g.setLineDash([7, 7]);
        g.beginPath(); g.moveTo(b.x - b.w / 2, 134); g.lineTo(b.x - b.w / 2, 585);
        g.moveTo(b.x + b.w / 2, 134); g.lineTo(b.x + b.w / 2, 585); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#7cc6ff';
        for (let d = 0; d < 4; d++) {
          g.beginPath(); g.ellipse(b.x - 22 + d * 15, 148 + ((api.t * 240 + d * 110) % 420), 3.5, 6, 0, 0, 7); g.fill();
        }
        for (const l of this.lanes) {
          g.fillStyle = `rgba(34, 51, 107, ${0.22 * pulse})`;
          g.beginPath(); g.ellipse(b.x, l.y + 2, b.w * 0.45, 9, 0, 0, 7); g.fill();
        }
      } else {
        g.fillStyle = 'rgba(78, 168, 222, 0.22)'; g.fillRect(b.x - b.w / 2, 126, b.w, 468);
        g.strokeStyle = '#6ec6ff'; g.lineWidth = 3; g.lineCap = 'round';
        for (let r = 0; r < 18; r++) {
          const rx = b.x - b.w / 2 + 6 + ((r * 19 + Math.floor(api.t * 40)) % (b.w - 12));
          const ry = 132 + ((api.t * 620 + r * 67) % 445);
          g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx - 2, ry + 18); g.stroke();
        }
      }
    }

    for (const w of this.walkers) {
      if (w.cdT > 0) g.globalAlpha = 0.72;
      D.bean(g, w.x, w.y, {
        color: w.color, s: w.s, mood: w.mood, t: api.t + w.off, walk: 1, facing: w.dir, squash: w.squash,
        look: { x: w.dir * 0.4, y: -0.4 },
      });
      if (w.openT > 0) this.drawUmbrella(g, w.x, w.y - 78 * w.s, w.s * 1.08, w.popAnim, P, D);
      else this.drawClosedUmbrella(g, w, P, D);
      g.globalAlpha = 1;
    }

    for (const c of this.clouds) {
      const shake = c.rumble > 0 ? Math.sin(api.t * 42 + c.off) * 2.5 * c.rumble : 0;
      this.drawStormCloud(g, c.x + shake, c.y, c.rumble, D);
    }

    D.roundRect(g, 74, 588, 212, 40, 20, 'rgba(27,27,47,.72)', 3);
    this.drawUmbrella(g, 108, 608, 0.44, 1, P, D);
    D.text(g, 'TAP WALKERS!', 196, 609, { size: 17, color: '#fff' });
  },
});
