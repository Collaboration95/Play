// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/raincloud-chase/game.js. Do not edit.
// Raincloud Chase: drag the grey raincloud over the one person without a yellow raincoat!
PG.start({
  meta: { title: 'Raincloud Chase', howTo: 'Rain on the one without a raincoat!', target: 350, music: 'silly' },

  init(api) {
    this.shirts = ['#ff6f91', '#4ea8de', '#80ed99', '#b388eb', '#ff9f68'];
    this.props = ['icecream', 'cake', 'papers', 'guitar', 'duck'];
    this.cloud = { x: 180, y: 175, aimX: 180, aimY: 175, happyT: 0, bob: 0 };
    this.people = [];
    this.drops = [];
    this.splashes = [];
    this.puddles = [
      { x: 84, y: 318, rx: 32, ry: 9, rip: 0 },
      { x: 274, y: 468, rx: 38, ry: 11, rip: 0 },
      { x: 118, y: 545, rx: 28, ry: 8, rip: 0 },
    ];
    this.bgClouds = [
      { x: 55, y: 92, s: 0.72, spd: 8 },
      { x: 255, y: 112, s: 0.85, spd: 5 },
      { x: 330, y: 80, s: 0.58, spd: 11 },
    ];
    this.tickAcc = 0;
    this.dragging = false;
    for (let i = 0; i < 6; i++) this.spawnPerson(api, true);
    this.pickNewTarget(api, -1);
    for (let i = 0; i < 34; i++) {
      this.drops.push({ ox: api.rand(-38, 38), progress: Math.random(), spd: api.rand(2.1, 3.1), len: api.rand(10, 17) });
    }
  },

  spawnPerson(api, coated = true) {
    const a = api.rand(Math.PI * 2);
    this.people.push({
      id: Math.random(), x: api.rand(50, 310), y: api.rand(275, 550),
      vx: Math.cos(a) * 34, vy: Math.sin(a) * 18, dir: Math.cos(a) >= 0 ? 1 : -1,
      coated, shirt: api.pick(this.shirts), prop: api.pick(this.props), soak: 0,
      mood: coated ? 'happy' : 'neutral', moodT: 0, squash: 0, smugT: 0,
      wanderT: api.rand(0.6, 2.0), off: api.rand(10),
    });
  },

  pickNewTarget(api, excludeId) {
    const pool = this.people.filter(p => p.id !== excludeId);
    const next = pool.length ? api.pick(pool) : this.people[0];
    if (!next) return;
    next.coated = false; next.soak = 0; next.mood = 'shock'; next.moodT = 0.7; next.squash = -0.7;
    next.prop = api.pick(this.props); next.shirt = api.pick(this.shirts);
    api.fx.pop(next.x, next.y - 72, 'NO COAT!', '#ff6f91');
  },

  onDown(x, y, api) { this.dragging = true; this.setAim(x, y, api); api.sfx('tap'); },
  onMove(x, y, api) { if (this.dragging || api.pointer.down) this.setAim(x, y, api); },
  onUp() { this.dragging = false; },
  setAim(x, y, api) {
    this.cloud.aimX = api.clamp(x, 38, 322);
    this.cloud.aimY = api.clamp(y - 90, 96, 480);
  },

  update(dt, api) {
    const P = api.product;
    while (this.people.length < 6 + api.stage) this.spawnPerson(api, true);
    for (const c of this.bgClouds) { c.x += c.spd * dt; if (c.x > 410) c.x = -55; }

    const ease = 1 - Math.exp(-12 * dt);
    this.cloud.x = api.lerp(this.cloud.x, this.cloud.aimX, ease);
    this.cloud.y = api.lerp(this.cloud.y, this.cloud.aimY, ease);
    this.cloud.bob += dt * 4.5;
    if (this.cloud.happyT > 0) this.cloud.happyT -= dt;

    const rainX = this.cloud.x, rainY = this.cloud.y + 96;
    for (const d of this.drops) {
      d.progress += d.spd * dt;
      if (d.progress >= 1) {
        d.progress -= 1; d.ox = api.rand(-38, 38);
        if (Math.random() < 0.45) this.splashes.push({ x: rainX + d.ox + 6, y: rainY + api.rand(-18, 18), r: 2, life: 0.28 });
      }
    }
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const s = this.splashes[i]; s.life -= dt; s.r += 26 * dt;
      if (s.life <= 0) this.splashes.splice(i, 1);
    }
    for (const pd of this.puddles) {
      pd.rip = api.dist(rainX, rainY, pd.x, pd.y) < pd.rx + 36 ? Math.min(1, pd.rip + dt * 3) : Math.max(0, pd.rip - dt * 1.5);
    }

    let rainingOnTarget = false;
    const baseSpd = 38 + api.stage * 18;
    for (const p of this.people) {
      p.squash *= Math.pow(0.002, dt);
      if (p.moodT > 0) { p.moodT -= dt; if (p.moodT <= 0) p.mood = p.coated ? 'happy' : 'neutral'; }
      if (p.smugT > 0) p.smugT -= dt;

      p.wanderT -= dt;
      const dRain = api.dist(p.x, p.y - 24, rainX, rainY);
      if (!p.coated && api.stage >= 1 && dRain < 115 + api.stage * 20) {
        const ax = p.x - rainX, ay = (p.y - 24) - rainY, mag = Math.hypot(ax, ay) || 1;
        const dodgeSpd = baseSpd * (api.stage === 1 ? 1.45 : 1.9);
        p.vx = api.lerp(p.vx, (ax / mag) * dodgeSpd, 6 * dt);
        p.vy = api.lerp(p.vy, (ay / mag) * dodgeSpd * 0.62, 6 * dt);
        if (p.x < 56) p.vx += 130 * dt;
        if (p.x > 304) p.vx -= 130 * dt;
        if (p.y < 285) p.vy += 90 * dt;
        if (p.y > 540) p.vy -= 90 * dt;
      } else if (p.wanderT <= 0) {
        const a = api.rand(Math.PI * 2);
        const spd = baseSpd * (p.coated ? api.rand(0.7, 1.1) : api.rand(0.95, 1.25));
        p.vx = Math.cos(a) * spd; p.vy = Math.sin(a) * spd * 0.52; p.wanderT = api.rand(0.7, 1.9);
      }

      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.x < 34) { p.x = 34; p.vx = Math.abs(p.vx); }
      if (p.x > 326) { p.x = 326; p.vx = -Math.abs(p.vx); }
      if (p.y < 268) { p.y = 268; p.vy = Math.abs(p.vy); }
      if (p.y > 565) { p.y = 565; p.vy = -Math.abs(p.vy); }
      if (Math.abs(p.vx) > 4) p.dir = p.vx >= 0 ? 1 : -1;

      if (Math.abs(p.x - rainX) < 46 && Math.abs((p.y - 24) - rainY) < 46) {
        if (!p.coated) {
          rainingOnTarget = true; this.cloud.happyT = 0.25; p.mood = 'wet'; p.moodT = 0.25;
          p.soak += dt; this.tickAcc += dt;
          if (this.tickAcc >= 0.18) {
            this.tickAcc -= 0.18;
            api.addScore(15, p.x + api.rand(-12, 12), p.y - 78);
            api.sfx('splash'); api.fx.burst(p.x, p.y - 54, '#6ec6ff', 5);
          }
          if (p.soak >= 1.0) {
            p.coated = true; p.soak = 0; p.mood = 'happy'; p.moodT = 1.2; p.squash = 0.9;
            api.addScore(50, p.x, p.y - 86);
            api.fx.pop(p.x, p.y - 112, '+COAT!', P.color);
            api.fx.burst(p.x, p.y - 46, P.color, 18); api.sfx('good'); api.fx.shake(4);
            this.pickNewTarget(api, p.id);
          }
        } else {
          p.mood = 'happy';
          if (p.smugT <= 0) {
            p.smugT = 0.9; p.squash = 0.28;
            api.addScore(2); api.fx.pop(p.x, p.y - 74, 'DRY!', '#ffd23f');
            api.fx.burst(p.x, p.y - 68, '#ffffff', 4);
          }
        }
      } else if (!p.coated && p.soak > 0) {
        p.soak = Math.max(0, p.soak - dt * 0.28);
      }
    }
    if (!rainingOnTarget) this.tickAcc = 0;
    this.people.sort((a, b) => a.y - b.y);
  },

  drawProp(g, p, s, D) {
    g.save(); g.translate(p.x + p.dir * 21 * s, p.y - 30 * s);
    g.lineWidth = 3 * s; g.strokeStyle = D.INK;
    if (p.prop === 'icecream') {
      g.fillStyle = '#f4a261'; g.beginPath(); g.moveTo(-6 * s, 0); g.lineTo(6 * s, 0); g.lineTo(0, 14 * s); g.closePath(); g.fill(); g.stroke();
      D.blob(g, 0, -5 * s, 7.5 * s, 7 * s, '#ff8fab', { lw: 3 * s });
      D.blob(g, 0, -13 * s, 5.5 * s, 5 * s, '#fff1d0', { lw: 2.5 * s });
    } else if (p.prop === 'cake') {
      D.roundRect(g, -10 * s, -6 * s, 20 * s, 12 * s, 3 * s, '#fff1d0', 3 * s);
      g.fillStyle = '#ff6f91'; g.fillRect(-9 * s, -5 * s, 18 * s, 4 * s);
      g.beginPath(); g.moveTo(0, -6 * s); g.lineTo(0, -14 * s); g.stroke();
      D.blob(g, 0, -16 * s, 3 * s, 4 * s, '#ffd23f', { lw: 2 * s });
    } else if (p.prop === 'papers') {
      for (let i = 0; i < 3; i++) D.roundRect(g, -9 * s + i * 1.5 * s, -8 * s - i * 4 * s, 17 * s, 6 * s, 1.5 * s, '#fff', 2.5 * s);
    } else if (p.prop === 'guitar') {
      g.rotate(p.dir * 0.35);
      D.blob(g, 0, 5 * s, 8 * s, 9 * s, '#e76f51', { lw: 3 * s });
      D.roundRect(g, -2.5 * s, -16 * s, 5 * s, 14 * s, 2 * s, '#8d5524', 2.5 * s);
    } else {
      D.blob(g, 0, 0, 9 * s, 7 * s, '#ffd23f', { lw: 3 * s });
      D.blob(g, p.dir * 5 * s, -7 * s, 6 * s, 5.5 * s, '#ffd23f', { lw: 3 * s });
      D.blob(g, p.dir * 11 * s, -6 * s, 3.5 * s, 2 * s, '#ff7b00', { lw: 2 * s });
    }
    g.restore();
  },

  drawRaincoatBean(g, p, s, api, D, P) {
    const t = api.t + p.off, bob = Math.abs(Math.sin(t * 10)) * 4 * s, k = Math.sin(t * 10) * 5 * s;
    const coat = P.color || '#ffd23f', accent = P.accent || '#1b1b2f';
    g.save(); g.translate(p.x, p.y - bob);
    g.fillStyle = 'rgba(20,35,60,.2)'; g.beginPath(); g.ellipse(0, bob + 2 * s, 19 * s, 5.5 * s, 0, 0, 7); g.fill();
    g.lineWidth = 5 * s; g.strokeStyle = D.INK; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-7 * s, -8 * s); g.lineTo(-7 * s + k, 0); g.moveTo(7 * s, -8 * s); g.lineTo(7 * s - k, 0); g.stroke();
    D.blob(g, -7 * s + k + p.dir * 2 * s, 1 * s, 5.5 * s, 3.5 * s, accent, { lw: 2.5 * s });
    D.blob(g, 7 * s - k + p.dir * 2 * s, 1 * s, 5.5 * s, 3.5 * s, accent, { lw: 2.5 * s });
    g.scale(1 + p.squash * 0.16, 1 - p.squash * 0.16);

    g.beginPath();
    g.moveTo(-25 * s, -10 * s); g.quadraticCurveTo(-23 * s, -48 * s, -18 * s, -64 * s);
    g.bezierCurveTo(-15 * s, -80 * s, 15 * s, -80 * s, 18 * s, -64 * s);
    g.quadraticCurveTo(23 * s, -48 * s, 25 * s, -10 * s); g.quadraticCurveTo(0, -4 * s, -25 * s, -10 * s);
    g.closePath(); g.fillStyle = coat; g.fill(); g.lineWidth = 4 * s; g.strokeStyle = D.INK; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-12 * s, -36 * s, 4.5 * s, 13 * s, -0.15, 0, 7); g.fill();

    const fx = p.dir * 3 * s;
    D.blob(g, fx, -53 * s, 15 * s, 14 * s, '#ffe5d9', { lw: 3 * s });
    D.eyes(g, fx, -55 * s, s * 0.88, p.mood, p.dir * 0.3, -0.3);
    D.mouth(g, fx, -44 * s, s * 0.85, p.mood);
    g.lineWidth = 2.5 * s; g.strokeStyle = D.shade(coat, -0.22);
    g.beginPath(); g.moveTo(fx, -37 * s); g.lineTo(fx, -9 * s); g.stroke();
    for (let i = 0; i < 3; i++) D.blob(g, fx, (-31 + i * 9) * s, 2.7 * s, 2.7 * s, accent, { lw: 0 });
    D.roundRect(g, -17 * s, -25 * s, 9 * s, 6 * s, 2 * s, D.shade(coat, -0.08), 2 * s);
    D.roundRect(g, 8 * s, -25 * s, 9 * s, 6 * s, 2 * s, D.shade(coat, -0.08), 2 * s);
    g.restore();
  },

  drawCloud(g, D) {
    const c = this.cloud, cy = c.y + Math.sin(c.bob) * 3;
    g.save(); g.strokeStyle = '#4ea8de'; g.lineWidth = 3; g.lineCap = 'round';
    for (const d of this.drops) {
      const rx = c.x + d.ox + d.progress * 10, ry = cy + 16 + d.progress * 92;
      g.globalAlpha = 0.85 * (1 - d.progress * 0.3);
      g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx + 2, ry + d.len); g.stroke();
    }
    g.restore();

    const puffs = [{ x: -34, y: 7, r: 21 }, { x: -12, y: -11, r: 26 }, { x: 18, y: -6, r: 23 }, { x: 38, y: 8, r: 18 }];
    g.save(); g.translate(c.x, cy);
    g.fillStyle = D.INK;
    for (const pf of puffs) { g.beginPath(); g.arc(pf.x, pf.y, pf.r + 4, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.roundRect(-42, 4, 86, 26, 12); g.fill();
    g.fillStyle = '#6c7a89';
    for (const pf of puffs) { g.beginPath(); g.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.roundRect(-38, 6, 78, 20, 10); g.fill();
    g.fillStyle = '#8392a2'; g.beginPath(); g.arc(-15, -16, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#536170'; g.beginPath(); g.roundRect(-36, 16, 74, 10, 6); g.fill();
    const mood = c.happyT > 0 ? 'happy' : 'neutral';
    D.eyes(g, 0, 1, 1.05, mood, 0, 0.8);
    D.mouth(g, 0, 14, 0.95, mood);
    g.restore();
  },

  draw(g, api) {
    const D = api.draw, P = api.product;
    D.bg(g, '#8cb8d6', '#dcebf2');
    for (const c of this.bgClouds) D.cloud(g, c.x, c.y, c.s, '#edf5fa');

    g.fillStyle = '#7bd389';
    g.beginPath(); g.ellipse(85, 222, 130, 56, 0, 0, 7); g.ellipse(285, 226, 145, 58, 0, 0, 7); g.fill();
    for (const tx of [36, 122, 238, 326]) {
      D.roundRect(g, tx - 5, 174, 10, 32, 3, '#8d5524', 3);
      D.blob(g, tx, 162, 22, 19, '#52b788', { lw: 3.5 });
      D.blob(g, tx - 6, 156, 7, 5, '#74c69d', { lw: 0 });
    }
    D.roundRect(g, 152, 192, 56, 11, 3, '#c97b4b', 3);
    D.roundRect(g, 150, 205, 60, 7, 2, '#a85f36', 3);

    g.fillStyle = '#52b788'; g.fillRect(0, 206, 360, 20);
    g.fillStyle = '#cbd5e1'; g.fillRect(0, 226, 360, 374);
    g.fillStyle = '#94a3b8'; g.fillRect(0, 224, 360, 6); g.fillRect(0, 596, 360, 6);
    g.fillStyle = '#52b788'; g.fillRect(0, 602, 360, 38);
    g.strokeStyle = 'rgba(27,27,47,.08)'; g.lineWidth = 2;
    for (let y = 268; y < 595; y += 54) { g.beginPath(); g.moveTo(0, y); g.lineTo(360, y); g.stroke(); }

    for (const pd of this.puddles) {
      g.fillStyle = '#90ccf4'; g.beginPath(); g.ellipse(pd.x, pd.y, pd.rx, pd.ry, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(27,27,47,.25)'; g.lineWidth = 2; g.stroke();
      if (pd.rip > 0.05) {
        g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2;
        g.beginPath(); g.ellipse(pd.x, pd.y, pd.rx * 0.45 * (1 + (api.t * 2 % 0.8)), pd.ry * 0.55, 0, 0, 7); g.stroke();
      }
    }

    const rainX = this.cloud.x, rainY = this.cloud.y + 96;
    g.fillStyle = 'rgba(62, 130, 195, 0.22)'; g.beginPath(); g.ellipse(rainX, rainY, 44, 17, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(62, 130, 195, 0.5)'; g.lineWidth = 2; g.setLineDash([5, 5]); g.stroke(); g.setLineDash([]);
    for (const sp of this.splashes) {
      g.strokeStyle = `rgba(110, 198, 255, ${sp.life * 3})`; g.lineWidth = 2;
      g.beginPath(); g.ellipse(sp.x, sp.y, sp.r, sp.r * 0.4, 0, 0, 7); g.stroke();
    }

    for (const p of this.people) {
      const s = 0.72 + ((p.y - 268) / 300) * 0.28;
      if (p.coated) {
        this.drawRaincoatBean(g, p, s, api, D, P);
      } else {
        const pulse = 1 + Math.sin(api.t * 8) * 0.1;
        g.strokeStyle = '#ff4d6d'; g.lineWidth = 3;
        g.beginPath(); g.ellipse(p.x, p.y + 2, 24 * s * pulse, 8 * s * pulse, 0, 0, 7); g.stroke();
        D.bean(g, p.x, p.y, {
          color: p.shirt, s, mood: p.mood, t: api.t + p.off, walk: 1, facing: p.dir, squash: p.squash,
          look: { x: Math.sign(this.cloud.x - p.x), y: -0.7 },
        });
        this.drawProp(g, p, s, D);
        const topY = p.y - 84 * s;
        if (p.soak > 0.02) {
          D.roundRect(g, p.x - 24, topY - 12, 48, 12, 6, '#fff', 3);
          D.roundRect(g, p.x - 21, topY - 9, 42 * api.clamp(p.soak, 0, 1), 6, 3, '#38bdf8', 0);
        } else {
          const ay = topY - 10 + Math.sin(api.t * 9) * 5;
          g.fillStyle = '#ff4d6d'; g.strokeStyle = D.INK; g.lineWidth = 3;
          g.beginPath(); g.moveTo(p.x, ay + 10); g.lineTo(p.x - 10, ay - 4); g.lineTo(p.x + 10, ay - 4); g.closePath(); g.fill(); g.stroke();
        }
      }
    }
    this.drawCloud(g, D);
  },
});
