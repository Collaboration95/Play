// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/cap-toss/game.js. Do not edit.
// Cap Toss: a crowd walks by in coloured shirts. Flick the cap that matches someone's shirt onto their head.
PG.start({
  meta: { title: 'Cap Toss', howTo: 'Flick the cap onto the matching shirt!', target: 300, music: 'bouncy' },

  init(api) {
    const P = api.product;
    this.colors = (P.variants && P.variants.length ? P.variants.map(v => v.color) : [P.color, '#ff8fab', '#3ec1d3']).slice(0, 4);
    this.lanes = [{ y: 250, s: 0.72 }, { y: 345, s: 0.84 }, { y: 445, s: 0.96 }];
    this.people = [];
    this.caps = [];
    this.spawnT = 0;
    this.combo = 0;
    for (let i = 0; i < 5; i++) this.spawn(api, api.rand(40, 320));
    this.nextColor = this.pickColor(api);
    this.hold = null; // {x,y} while dragging the cap
  },

  spawn(api, x) {
    const lane = api.pick(this.lanes);
    const dir = Math.random() < 0.5 ? 1 : -1;
    this.people.push({
      x: x ?? (dir > 0 ? -30 : 390), y: lane.y, s: lane.s, dir,
      speed: api.rand(35, 55), color: api.pick(this.colors), hat: null, mood: 'neutral', moodT: 0, off: api.rand(10),
    });
    this.people.sort((a, b) => a.y - b.y);
  },

  pickColor(api) {
    const bare = this.people.filter(p => !p.hat && p.x > 20 && p.x < 340);
    return bare.length ? api.pick(bare).color : api.pick(this.colors);
  },

  update(dt, api) {
    const speedUp = 1 + api.stage * 0.45;
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.people.length < 6 + api.stage * 2) { this.spawn(api); this.spawnT = 1.4 - api.stage * 0.35; }

    for (const p of this.people) {
      p.x += p.dir * p.speed * speedUp * (p.hat ? 1.6 : 1) * dt;
      if (p.moodT > 0) { p.moodT -= dt; if (p.moodT <= 0 && !p.hat) p.mood = 'neutral'; }
    }
    this.people = this.people.filter(p => p.x > -60 && p.x < 420);

    for (const c of this.caps) {
      c.vy += 900 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.spin * dt;
      c.s = Math.max(0.55, 1 - (580 - c.y) / 900);
      if (c.done) continue;
      // hit test against heads, front lane first
      for (let i = this.people.length - 1; i >= 0; i--) {
        const p = this.people[i];
        if (p.hat) continue;
        const hx = p.x, hy = p.y - 76 * p.s;
        if (c.vy > -200 && Math.abs(c.x - hx) < 30 * p.s + 8 && Math.abs(c.y - hy) < 26 * p.s + 8) {
          c.done = true;
          if (c.color === p.color) {
            p.hat = c.color; p.mood = 'happy'; this.combo++;
            const pts = 40 + Math.min(this.combo, 5) * 10;
            api.addScore(pts, hx, hy - 30); api.sfx('good'); api.fx.burst(hx, hy, c.color); c.dead = true;
            if (this.combo >= 3) api.fx.pop(hx, hy - 64, `COMBO x${this.combo}`, '#ff4d6d');
          } else {
            p.mood = 'shock'; p.moodT = 0.8; this.combo = 0;
            api.addScore(-10, hx, hy - 30); api.sfx('boing'); api.fx.shake(5);
            c.vy = -200; c.vx = -c.vx * 0.4;
          }
          break;
        }
      }
      if (!c.done && c.y > 700) { c.done = true; this.combo = 0; }
    }
    this.caps = this.caps.filter(c => !c.dead && c.y < 760);
  },

  onDown(x, y, api) { if (y > 470) { this.hold = { x, y }; api.sfx('tap'); } },
  onMove(x, y) { if (this.hold) { this.hold.x = x; this.hold.y = Math.max(470, y); } },
  onUp(x, y, f, api) {
    if (!this.hold) return;
    this.hold = null;
    let vx = f.vx, vy = f.vy;
    if (vy > -250) { vx = (x - 180) * 2; vy = -900; } // tap = gentle lob towards the finger
    vy = api.clamp(vy, -1500, -650); vx = api.clamp(vx, -700, 700);
    this.caps.push({ x: 180, y: 570, vx, vy, rot: 0, spin: vx / 200, color: this.nextColor, s: 1 });
    api.sfx('whoosh');
    this.nextColor = this.pickColor(api);
  },

  draw(g, api) {
    const D = api.draw, P = api.product;
    D.bg(g, '#9be7ff', '#fff3d6');
    D.sun(g, 300, 110, 0.8, api.t);
    D.cloud(g, 70, 120, 0.9);
    // street
    g.fillStyle = '#ffd6a5'; g.fillRect(0, 200, 360, 290);
    g.fillStyle = '#ffc78a'; for (const l of this.lanes) g.fillRect(0, l.y + 2, 360, 4);
    // people, back to front
    for (const p of this.people) {
      D.bean(g, p.x, p.y, {
        color: p.color, s: p.s, t: api.t + p.off, walk: 1, facing: p.dir, mood: p.mood,
        hat: p.hat ? (gg, hx, hy, s) => D.cap(gg, hx, hy + 6 * s, { color: p.hat, logo: P.accent, logoText: P.logoText, s: s * 1.1, facing: p.dir }) : null,
      });
    }
    // launcher pad
    g.fillStyle = '#fff'; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(180, 580, 80, 26, 0, 0, 7); g.fill(); g.globalAlpha = 1;
    D.text(g, 'FLICK UP', 180, 620, { size: 16, color: '#fff' });
    const hx = this.hold ? this.hold.x : 180, hy = this.hold ? this.hold.y : 566 + Math.sin(api.t * 5) * 3;
    D.cap(g, hx, hy, { color: this.nextColor, logo: P.accent, logoText: P.logoText, s: 1.5 });
    // flying caps
    for (const c of this.caps) D.cap(g, c.x, c.y, { color: c.color, logo: P.accent, logoText: P.logoText, s: 1.3 * c.s, rot: c.rot });
  },
});
