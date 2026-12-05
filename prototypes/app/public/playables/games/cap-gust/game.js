// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/cap-gust/game.js. Do not edit.
// Cap Gust: windy seaside promenade! Gusts blow caps off bean people's heads—tap or drag through flying caps to return them.
PG.start({
  meta: { title: 'Cap Gust', howTo: 'Catch the caps before the wind takes them!', target: 350, music: 'bouncy' },

  init(api) {
    const P = api.product;
    this.capColors = (P.variants && P.variants.length ? P.variants.map(v => v.color) : [P.color, '#e63946', '#22336b', '#222222']).slice(0, 4);
    this.bodyColors = ['#ff8fab', '#ffd23f', '#7bd389', '#3ec1d3', '#a66cff', '#ff9f68'];
    this.lanes = [{ y: 468, s: 0.82 }, { y: 536, s: 0.92 }, { y: 604, s: 1.02 }];
    this.people = []; this.caps = []; this.swirls = []; this.trail = [];
    this.gustDir = 1; this.gustT = 0.55; this.gustWarn = 0; this.gustActive = 0;
    this.spawnT = 0.4; this.combo = 0; this.nextId = 1;
    for (let i = 0; i < 6; i++) this.spawnPerson(api, 40 + i * 56, i % 3);
  },

  spawnPerson(api, x, forcedLane) {
    let lane = forcedLane !== undefined ? this.lanes[forcedLane] : this.lanes[0];
    if (forcedLane === undefined) {
      let bestCount = 99;
      for (const l of this.lanes) {
        const c = this.people.filter(p => p.y === l.y).length;
        if (c < bestCount) { bestCount = c; lane = l; }
      }
    }
    const dir = Math.random() < 0.5 ? 1 : -1;
    this.people.push({
      id: this.nextId++, x: x ?? (dir > 0 ? -28 : 388), y: lane.y, s: lane.s, dir,
      speed: api.rand(28, 46), color: api.pick(this.bodyColors), capColor: api.pick(this.capColors),
      capState: 'on', mood: 'neutral', moodT: 0, squash: 0, off: api.rand(10),
    });
    this.people.sort((a, b) => a.y - b.y);
  },

  triggerGust(api) {
    this.gustDir = Math.random() < 0.5 ? 1 : -1;
    this.gustActive = 0.95;
    api.sfx('whoosh');
    for (let i = 0; i < 5 + api.stage * 2; i++) {
      this.swirls.push({
        x: this.gustDir > 0 ? api.rand(-90, 80) : api.rand(280, 450), y: api.rand(95, 390),
        vx: this.gustDir * api.rand(240, 380) * (1 + api.stage * 0.2), len: api.rand(44, 78), life: 0.95, phase: api.rand(6),
      });
    }
    const candidates = this.people.filter(p => p.capState === 'on' && p.x > 42 && p.x < 318);
    const count = api.stage === 2 ? Math.min(3, Math.max(2, candidates.length)) : (api.stage === 1 && Math.random() < 0.55 ? 2 : 1);
    for (let k = 0; k < count && candidates.length; k++) {
      const p = candidates.splice(Math.floor(Math.random() * candidates.length), 1)[0];
      p.capState = 'flying'; p.mood = 'shock';
      const hx = p.x, hy = p.y - 72 * p.s;
      const windSpeed = (58 + api.stage * 28 + api.pace * 22) * this.gustDir;
      this.caps.push({
        ownerId: p.id, color: p.capColor, x: hx, y: hy,
        vx: windSpeed + api.rand(-14, 14), vy: api.rand(-360, -300),
        rot: 0, spin: this.gustDir * api.rand(3.2, 5.5), s: p.s * 1.15,
        age: 0, bobOff: api.rand(6), state: 'flying', retT: 0, sx: hx, sy: hy, trail: [],
      });
    }
  },

  catchAt(x, y, api) {
    let caught = false;
    for (const c of this.caps) {
      if (c.state !== 'flying' || api.dist(x, y, c.x, c.y) > 60) continue;
      c.state = 'returning'; c.retT = 0; c.sx = c.x; c.sy = c.y;
      this.combo++;
      const quick = c.age <= 0.5;
      const pts = 45 + (quick ? 25 : 0) + Math.min(this.combo - 1, 5) * 5;
      api.addScore(pts, c.x, c.y - 18);
      api.sfx(quick ? 'coin' : 'good');
      api.fx.burst(c.x, c.y, c.color === '#222222' ? '#ffd23f' : c.color, 14);
      if (quick) api.fx.pop(c.x, c.y - 46, 'QUICK +25!', '#ffd23f');
      else if (this.combo >= 3) api.fx.pop(c.x, c.y - 46, `STREAK x${this.combo}`, '#3ec1d3');
      const owner = this.people.find(p => p.id === c.ownerId);
      if (owner) owner.capState = 'returning';
      caught = true;
    }
    return caught;
  },

  update(dt, api) {
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.people.length < 7 + api.stage) { this.spawnPerson(api); this.spawnT = 1.2 - api.stage * 0.25; }

    this.gustT -= dt;
    if (this.gustT <= 0.32 && this.gustWarn <= 0 && this.gustT > 0) { this.gustWarn = 0.32; api.sfx('whoosh'); }
    if (this.gustWarn > 0) this.gustWarn = Math.max(0, this.gustWarn - dt);
    if (this.gustActive > 0) this.gustActive = Math.max(0, this.gustActive - dt);
    if (this.gustT <= 0) { this.triggerGust(api); this.gustT = api.stage === 2 ? 1.15 : api.stage === 1 ? 1.5 : 1.95; }

    for (const p of this.people) {
      p.x += p.dir * p.speed * (p.capState === 'flying' ? 0.35 : 1) * dt;
      if (p.moodT > 0 && (p.moodT -= dt) <= 0 && p.capState === 'on') p.mood = 'neutral';
      if (p.squash > 0) p.squash = Math.max(0, p.squash - dt * 4);
    }
    this.people = this.people.filter(p => p.x > -55 && p.x < 415);

    for (let i = this.swirls.length - 1; i >= 0; i--) {
      const w = this.swirls[i]; w.x += w.vx * dt; w.y += Math.sin(api.t * 8 + w.phase) * 38 * dt;
      if ((w.life -= dt) <= 0) this.swirls.splice(i, 1);
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      if ((this.trail[i].life -= dt * 4) <= 0) this.trail.splice(i, 1);
    }

    for (let i = this.caps.length - 1; i >= 0; i--) {
      const c = this.caps[i], owner = this.people.find(p => p.id === c.ownerId);
      if (c.state === 'flying') {
        c.age += dt;
        c.vy += 240 * dt;
        if (c.y > 260 && c.vy > 0) c.vy *= 0.9;
        const targetVy = (c.y > 260 ? -55 : 0) + Math.sin(api.t * 4.5 + c.bobOff) * 52;
        c.vy = api.lerp(c.vy, targetVy, dt * 1.6);
        c.x += c.vx * dt; c.y = api.clamp(c.y + c.vy * dt, 78, 340); c.rot += c.spin * dt;
        c.trail.push({ x: c.x, y: c.y }); if (c.trail.length > 8) c.trail.shift();

        if (c.x < -26 || c.x > 386) {
          this.combo = 0;
          if (owner) { owner.capState = 'lost'; owner.mood = 'sad'; api.addScore(-20, api.clamp(owner.x, 55, 305), owner.y - 78 * owner.s); }
          else api.addScore(-20, c.x < 0 ? 50 : 310, c.y);
          api.sfx('miss'); api.fx.shake(4); this.caps.splice(i, 1);
        }
      } else {
        c.retT += dt / 0.28;
        const tx = owner ? owner.x : c.sx, ty = owner ? owner.y - 72 * owner.s : 480;
        const p = api.clamp(c.retT, 0, 1);
        c.x = api.lerp(c.sx, tx, p); c.y = api.lerp(c.sy, ty, p) - Math.sin(p * Math.PI) * 55;
        c.rot *= (1 - p);
        if (p >= 1) {
          if (owner) { owner.capState = 'on'; owner.mood = 'happy'; owner.moodT = 1.2; owner.squash = 1; api.fx.burst(tx, ty, '#ffd23f', 8); }
          api.sfx('pop'); this.caps.splice(i, 1);
        }
      }
    }
  },

  onDown(x, y, api) { this.trail.push({ x, y, life: 1 }); if (!this.catchAt(x, y, api)) api.sfx('tap'); },
  onMove(x, y, api) { if (!api.pointer.down) return; this.trail.push({ x, y, life: 1 }); this.catchAt(x, y, api); },

  drawMessyHair(g, x, y, s, t) {
    g.save(); g.strokeStyle = '#1b1b2f'; g.lineWidth = 3 * s; g.lineCap = 'round';
    const sway = Math.sin(t * 14) * 4 * s;
    for (const a of [-10, -3, 4, 11]) {
      g.beginPath(); g.moveTo(x + a * s, y + 3 * s);
      g.quadraticCurveTo(x + (a + 3) * s + sway, y - 9 * s, x + (a - 2) * s + sway * 1.4, y - 13 * s); g.stroke();
    }
    g.restore();
  },

  draw(g, api) {
    const D = api.draw, P = api.product, INK = D.INK;
    D.bg(g, '#72c8ff', '#fff2d1');
    D.sun(g, 304, 102, 0.78, api.t);
    const cShift = (api.t * 18) % 440;
    D.cloud(g, (80 + cShift) % 440 - 40, 118, 0.85);
    D.cloud(g, (250 + cShift * 0.7) % 440 - 40, 152, 0.65);

    // Ocean, waves & sailboat
    g.fillStyle = '#38a3d1'; g.fillRect(0, 224, 360, 112);
    g.fillStyle = '#56bce6'; g.fillRect(0, 224, 360, 28);
    g.strokeStyle = '#d9f4ff'; g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const wx = ((i * 75 + api.t * 24) % 400) - 20, wy = 248 + (i % 3) * 26;
      g.beginPath(); g.moveTo(wx, wy); g.quadraticCurveTo(wx + 14, wy - 6, wx + 28, wy); g.stroke();
    }
    const bx = 68 + Math.sin(api.t * 0.9) * 10, by = 242 + Math.sin(api.t * 2.5) * 2;
    g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(bx, by - 24); g.lineTo(bx + 18, by - 4); g.lineTo(bx, by - 4); g.closePath(); g.fill(); g.stroke();
    D.roundRect(g, bx - 12, by - 4, 34, 9, 4, '#ff6b6b', 2.5);

    // Promenade railing, boardwalk & swaying umbrella
    g.fillStyle = '#f4d9b5'; g.fillRect(0, 336, 360, 28);
    D.roundRect(g, -4, 330, 368, 10, 4, '#fff', 3);
    for (let x = 18; x < 360; x += 46) D.roundRect(g, x, 338, 10, 28, 3, '#fff', 3);
    g.fillStyle = '#ffd6a5'; g.fillRect(0, 364, 360, 276);
    g.fillStyle = '#f4c087'; for (const l of this.lanes) g.fillRect(0, l.y + 3, 360, 3);
    const sway = (this.gustActive > 0 ? this.gustDir * 0.16 : 0) + Math.sin(api.t * 4) * 0.04;
    g.save(); g.translate(22, 410); g.rotate(sway);
    g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -64); g.stroke();
    g.beginPath(); g.arc(0, -62, 34, Math.PI, 0); g.closePath(); g.fillStyle = '#ff5a5f'; g.fill(); g.lineWidth = 3.5; g.stroke();
    g.restore();

    for (const w of this.swirls) {
      g.save(); g.globalAlpha = api.clamp(w.life, 0, 0.85);
      g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(w.x - w.len * 0.5, w.y); g.quadraticCurveTo(w.x, w.y - 12, w.x + w.len * 0.5, w.y);
      g.arc(w.x + w.len * 0.5, w.y - 6, 6, Math.PI * 0.5, -Math.PI * 0.8, true); g.stroke(); g.restore();
    }

    for (const p of this.people) {
      const flyingCap = p.capState === 'flying' ? this.caps.find(c => c.ownerId === p.id) : null;
      const look = flyingCap ? { x: api.clamp((flyingCap.x - p.x) / 100, -1, 1), y: -0.9 } : { x: p.dir * 0.5, y: 0 };
      D.bean(g, p.x, p.y, {
        color: p.color, s: p.s, t: api.t + p.off, walk: 1, facing: p.dir, mood: p.mood, look, squash: p.squash,
        hat: (gg, hx, hy, s) => p.capState === 'on'
          ? D.cap(gg, hx, hy + 6 * s, { color: p.capColor, logo: P.accent, logoText: P.logoText, s: s * 1.15, facing: p.dir })
          : this.drawMessyHair(gg, hx, hy + 2 * s, s, api.t + p.off),
      });
    }

    for (const c of this.caps) {
      const owner = this.people.find(p => p.id === c.ownerId);
      if (c.state === 'returning' && owner) {
        g.save(); g.setLineDash([7, 6]); g.strokeStyle = '#ffd23f'; g.lineWidth = 3.5;
        g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(owner.x, owner.y - 72 * owner.s); g.stroke(); g.restore();
      } else if (c.state === 'flying') {
        if (c.trail.length > 1) {
          g.save(); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 4; g.lineCap = 'round';
          g.beginPath(); g.moveTo(c.trail[0].x, c.trail[0].y); for (const pt of c.trail) g.lineTo(pt.x, pt.y); g.stroke(); g.restore();
        }
        if (c.age <= 0.5) {
          g.save(); g.strokeStyle = '#ffd23f'; g.lineWidth = 3.5; g.globalAlpha = 0.8;
          g.beginPath(); g.arc(c.x, c.y, 32 + Math.sin(api.t * 20) * 3, 0, Math.PI * 2); g.stroke(); g.restore();
        }
      }
      D.cap(g, c.x, c.y, { color: c.color, logo: P.accent, logoText: P.logoText, s: c.s * 1.18, rot: c.rot });
    }

    if (this.trail.length > 1) {
      g.save(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round';
      for (let i = 1; i < this.trail.length; i++) {
        g.globalAlpha = this.trail[i].life * 0.7;
        g.beginPath(); g.moveTo(this.trail[i - 1].x, this.trail[i - 1].y); g.lineTo(this.trail[i].x, this.trail[i].y); g.stroke();
      }
      g.restore();
    }
    if (this.gustWarn > 0) D.text(g, this.gustDir > 0 ? 'GUST >>>' : '<<< GUST', 180, 84, { size: 22, color: '#fff' });
  },
});
