// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/sock-match/game.js. Do not edit.
// Sock Match: tumbling washing machine spits single striped socks. Tap two matching socks so they hug and fly into the laundry basket!
PG.start({
  meta: { title: 'Sock Match', howTo: 'Tap two socks of the same colour!', target: 320, music: 'silly' },

  init(api) {
    const P = api.product;
    this.palette = (P.variants && P.variants.length)
      ? P.variants.map(v => v.color)
      : ['#ff8fab', '#3ec1d3', '#ffd23f', '#7bd389', '#a66cff'];
    this.socks = []; this.pairs = []; this.basketCount = 0; this.selectedId = null;
    this.nextId = 1; this.combo = 0; this.spawnT = 0.8; this.washerKick = 0; this.basketKick = 0;
    this.bubbles = [];
    for (let i = 0; i < 8; i++) this.bubbles.push({ x: api.rand(30, 330), y: api.rand(100, 480), r: api.rand(5, 11), vy: api.rand(14, 28), off: api.rand(6) });
    const initCols = [this.palette[0], this.palette[0], this.palette[1], this.palette[1], this.palette[0], this.palette[1], this.palette[0], this.palette[1]];
    const spots = [[82, 185], [272, 200], [150, 290], [255, 325], [85, 385], [215, 145], [170, 440], [285, 445]];
    for (let i = 0; i < initCols.length; i++) this.spawnSock(api, initCols[i], spots[i][0], spots[i][1]);
  },

  activeColors(api) {
    if (api.t < 4) return this.palette.slice(0, 2);
    if (api.stage === 0) return this.palette.slice(0, 3);
    if (api.stage === 1) return this.palette.slice(0, 4);
    return this.palette.slice(0, 5);
  },

  pickSmartColor(api) {
    const cols = this.activeColors(api), counts = {};
    for (const s of this.socks) counts[s.color] = (counts[s.color] || 0) + 1;
    const singles = cols.filter(c => counts[c] === 1);
    return (singles.length && Math.random() < 0.72) ? api.pick(singles) : api.pick(cols);
  },

  spawnSock(api, forceColor, fx, fy) {
    const color = forceColor || this.pickSmartColor(api), fromWasher = fx === undefined;
    const speed = (36 + api.stage * 18 + api.pace * 14) * api.rand(0.85, 1.2);
    const angle = fromWasher ? api.rand(-1.25, -0.35) : api.rand(0, Math.PI * 2);
    if (fromWasher) this.washerKick = 1;
    this.socks.push({
      id: this.nextId++, color,
      x: fromWasher ? 92 : fx, y: fromWasher ? 505 : fy,
      vx: Math.cos(angle) * speed * (fromWasher ? 1.5 : 1),
      vy: Math.sin(angle) * speed * (fromWasher ? 1.7 : 1),
      rot: api.rand(-0.35, 0.35), wiggleOff: api.rand(0, 6.28), bounces: 3,
      mood: 'sad', moodT: 0, scale: fromWasher ? 0.3 : 1, facing: Math.random() < 0.5 ? 1 : -1,
    });
  },

  update(dt, api) {
    this.washerKick = Math.max(0, this.washerKick - dt * 5);
    this.basketKick = Math.max(0, this.basketKick - dt * 5);
    for (const b of this.bubbles) {
      b.y -= b.vy * dt; b.x += Math.sin(api.t * 2 + b.off) * 10 * dt;
      if (b.y < 70) { b.y = 500; b.x = api.rand(30, 330); }
    }

    const maxSocks = 8 + api.stage * 2;
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.socks.length < maxSocks) {
      this.spawnSock(api);
      this.spawnT = this.socks.length < 5 ? 0.35 : (1.05 - api.stage * 0.25);
    }

    const maxSpd = 68 * (1 + api.stage * 0.26);
    for (let i = this.socks.length - 1; i >= 0; i--) {
      const s = this.socks[i];
      s.scale = Math.min(1, s.scale + dt * 4.5);
      if (Math.hypot(s.vx, s.vy) > maxSpd) { const f = Math.pow(0.25, dt); s.vx *= f; s.vy *= f; }
      s.x += s.vx * dt;
      s.y += (s.vy + Math.sin(api.t * 4.5 + s.wiggleOff) * 16) * dt;
      s.rot = Math.sin(api.t * 3.5 + s.wiggleOff) * 0.24;
      if (s.y < 104) { s.y = 104; s.vy = Math.abs(s.vy) + 12; }
      if (s.y > 498) { s.y = 498; s.vy = -Math.abs(s.vy) - 12; }
      if (s.bounces > 0) {
        if (s.x < 38) { s.x = 38; s.vx = Math.abs(s.vx) + 10; s.bounces--; }
        if (s.x > 322) { s.x = 322; s.vx = -Math.abs(s.vx) - 10; s.bounces--; }
      } else if (s.x < -38 || s.x > 398) {
        if (this.selectedId === s.id) this.selectedId = null;
        this.combo = 0; api.addScore(-10, api.clamp(s.x, 36, 324), s.y); api.sfx('miss');
        this.socks.splice(i, 1); continue;
      }
      if (s.moodT > 0 && (s.moodT -= dt) <= 0) s.mood = 'sad';
    }

    // Gentle separation so drifting socks stay readable and easy to tap
    for (let i = 0; i < this.socks.length; i++) {
      for (let j = i + 1; j < this.socks.length; j++) {
        const a = this.socks[i], b = this.socks[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d > 0.1 && d < 54) {
          const push = (54 - d) * 1.8 * dt, nx = dx / d, ny = dy / d;
          a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        }
      }
    }

    // Hugging pairs flying into laundry basket
    for (let i = this.pairs.length - 1; i >= 0; i--) {
      const p = this.pairs[i]; p.t += dt;
      if (p.t < 0.24) {
        const k = p.t / 0.24;
        p.ax = api.lerp(p.sax, p.mx - 13, k); p.ay = api.lerp(p.say, p.my, k);
        p.bx = api.lerp(p.sbx, p.mx + 13, k); p.by = api.lerp(p.sby, p.my, k);
      } else if (p.t < 0.68) {
        const k = (p.t - 0.24) / 0.44, cx = api.lerp(p.mx, 286, k), cy = api.lerp(p.my, 540, k) - Math.sin(k * Math.PI) * 65;
        p.ax = cx - 11 * (1 - k * 0.4); p.ay = cy; p.bx = cx + 11 * (1 - k * 0.4); p.by = cy; p.s = 1 - k * 0.35;
      } else {
        this.basketCount++; this.basketKick = 1; api.fx.burst(286, 534, p.color, 10); api.sfx('coin');
        this.pairs.splice(i, 1);
      }
    }
  },

  findSock(x, y, api, excludeId = null) {
    let hit = null, bestD = 44;
    for (let i = this.socks.length - 1; i >= 0; i--) {
      const s = this.socks[i];
      if (s.id === excludeId) continue;
      const d = api.dist(x, y, s.x, s.y);
      if (d < bestD) { bestD = d; hit = s; }
    }
    return hit;
  },

  tryPair(first, hit, api) {
    this.selectedId = null;
    if (first.color === hit.color) {
      this.socks = this.socks.filter(s => s.id !== first.id && s.id !== hit.id);
      const mx = (first.x + hit.x) * 0.5, my = (first.y + hit.y) * 0.5;
      this.combo++;
      api.addScore(40 + Math.min(this.combo, 5) * 10, mx, my - 26);
      api.fx.burst(mx, my, first.color, 14); api.sfx('good');
      if (this.combo >= 3) api.fx.pop(mx, my - 58, `PAIR x${this.combo}!`, '#ff4d6d');
      this.pairs.push({ color: first.color, t: 0, s: 1, sax: first.x, say: first.y, sbx: hit.x, sby: hit.y, ax: first.x, ay: first.y, bx: hit.x, by: hit.y, mx, my });
    } else {
      this.combo = 0; first.mood = 'shock'; first.moodT = 0.7; hit.mood = 'shock'; hit.moodT = 0.7;
      const dx = hit.x - first.x || 1, dy = hit.y - first.y || 0, len = Math.hypot(dx, dy) || 1;
      first.vx = -(dx / len) * 120; first.vy = -(dy / len) * 120;
      hit.vx = (dx / len) * 120; hit.vy = (dy / len) * 120;
      api.addScore(-15, (first.x + hit.x) * 0.5, (first.y + hit.y) * 0.5 - 20);
      api.fx.shake(5); api.sfx('boing');
    }
  },

  onDown(x, y, api) {
    const hit = this.findSock(x, y, api);
    if (!hit) return;
    if (this.selectedId === null) { this.selectedId = hit.id; api.sfx('tap'); return; }
    if (this.selectedId === hit.id) { this.selectedId = null; api.sfx('tap'); return; }
    const first = this.socks.find(s => s.id === this.selectedId);
    if (!first) { this.selectedId = hit.id; api.sfx('tap'); return; }
    this.tryPair(first, hit, api);
  },

  onUp(x, y, f, api) {
    if (this.selectedId === null || Math.hypot(f.dx, f.dy) < 24) return;
    const first = this.socks.find(s => s.id === this.selectedId);
    if (!first) return;
    const hit = this.findSock(x, y, api, first.id);
    if (hit) this.tryPair(first, hit, api);
  },

  drawSock(g, x, y, color, opts, D) {
    const s = opts.s || 1, rot = opts.rot || 0, mood = opts.mood || 'sad', facing = opts.facing || 1;
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s * facing, s);
    if (opts.selected) { g.strokeStyle = '#ffd23f'; g.lineWidth = 4.5; g.beginPath(); g.arc(0, 0, 32, 0, Math.PI * 2); g.stroke(); }
    const path = () => {
      g.beginPath(); g.moveTo(-13, -24); g.lineTo(13, -24); g.lineTo(13, 4);
      g.quadraticCurveTo(25, 10, 22, 20); g.quadraticCurveTo(18, 28, 4, 24);
      g.lineTo(-10, 17); g.quadraticCurveTo(-17, 12, -13, 1); g.closePath();
    };
    g.fillStyle = color; g.strokeStyle = D.INK; g.lineWidth = 3.5; g.lineJoin = 'round';
    path(); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(-11, -18, 22, 5); g.fillRect(-11, -9, 22, 5);
    g.fillStyle = D.shade(color, -0.18);
    g.beginPath(); g.arc(17, 17, 6.5, -0.9, 1.8); g.fill();
    g.beginPath(); g.arc(-11, 10, 5.5, 1.3, 4.3); g.fill();
    path(); g.stroke();
    g.scale(facing, 1); D.eyes(g, 0, 5, 0.65, mood); D.mouth(g, 0, 14, 0.58, mood);
    g.restore();
  },

  draw(g, api) {
    const D = api.draw;
    D.bg(g, '#dff3ff', '#fff7e8');
    g.strokeStyle = 'rgba(130,175,215,.16)'; g.lineWidth = 2;
    for (let x = 0; x < 360; x += 45) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x, 560); g.stroke(); }
    for (let y = 75; y < 560; y += 45) { g.beginPath(); g.moveTo(0, y); g.lineTo(360, y); g.stroke(); }
    // Clothesline + pegs
    g.strokeStyle = D.INK; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 78); g.quadraticCurveTo(180, 96, 360, 78); g.stroke();
    for (let px = 64; px <= 304; px += 76) D.roundRect(g, px - 4, 78, 8, 16, 2, '#f4a261', 2);
    // Floor
    g.fillStyle = '#f6d6ad'; g.fillRect(0, 558, 360, 82);
    g.strokeStyle = D.INK; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 558); g.lineTo(360, 558); g.stroke();
    // Soap bubbles
    for (const b of this.bubbles) {
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.fillStyle = 'rgba(174,244,255,.28)';
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    // Washing machine (bottom-left)
    const wk = this.washerKick;
    g.save(); g.translate(82, 556); g.scale(1 + wk * 0.12, 1 - wk * 0.1);
    D.roundRect(g, -62, -68, 124, 134, 14, '#ffffff', 4);
    g.fillStyle = '#e0f2fe'; g.fillRect(-59, -65, 118, 24);
    g.strokeStyle = D.INK; g.lineWidth = 3; g.beginPath(); g.moveTo(-61, -41); g.lineTo(61, -41); g.stroke();
    D.blob(g, -36, -53, 7, 7, '#ff8fab', { lw: 2.5 }); D.blob(g, -16, -53, 5, 5, '#ffd23f', { lw: 2 });
    D.roundRect(g, 14, -59, 34, 12, 5, '#3ec1d3', 2.5);
    D.blob(g, 0, 12, 42, 42, '#cfd8e3', { lw: 4 }); D.blob(g, 0, 12, 32, 32, '#48bfe3', { lw: 3 });
    g.save(); g.translate(0, 12); g.rotate(api.t * (4 + api.stage * 3)); g.fillStyle = 'rgba(255,255,255,.45)';
    g.beginPath(); g.arc(0, 0, 26, 0, Math.PI * 0.8); g.lineTo(0, 0); g.fill();
    g.beginPath(); g.arc(0, 0, 26, Math.PI, Math.PI * 1.8); g.lineTo(0, 0); g.fill();
    g.restore(); g.restore();
    // Woven laundry basket (bottom-right)
    const bk = this.basketKick;
    g.save(); g.translate(286, 566); g.scale(1 + bk * 0.12, 1 - bk * 0.1);
    for (let i = 0; i < Math.min(5, this.basketCount); i++) D.blob(g, -28 + i * 14, -34 - (i % 2) * 5, 11, 9, this.palette[i % this.palette.length], { lw: 2.5 });
    g.fillStyle = '#f4a261'; g.strokeStyle = D.INK; g.lineWidth = 4; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(-52, -32); g.lineTo(52, -32); g.lineTo(40, 48); g.lineTo(-40, 48); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = '#d47c38'; g.lineWidth = 2.5;
    for (let wy = -12; wy <= 30; wy += 16) { g.beginPath(); g.moveTo(-46, wy); g.lineTo(46, wy); g.stroke(); }
    for (let wx = -24; wx <= 24; wx += 24) { g.beginPath(); g.moveTo(wx, -30); g.lineTo(wx * 0.8, 46); g.stroke(); }
    D.roundRect(g, -56, -40, 112, 14, 7, '#e76f51', 3.5);
    D.text(g, String(this.basketCount), 0, 12, { size: 22, color: '#fff' });
    g.restore();
    // Active socks & hugging pairs
    for (const s of this.socks) {
      const sel = this.selectedId === s.id;
      this.drawSock(g, s.x, s.y, s.color, { s: s.scale * (sel ? 1.15 + Math.sin(api.t * 14) * 0.05 : 1), rot: s.rot, facing: s.facing, mood: sel ? 'neutral' : s.mood, selected: sel }, D);
    }
    for (const p of this.pairs) {
      this.drawSock(g, p.ax, p.ay, p.color, { s: p.s, rot: 0.16, facing: 1, mood: 'happy' }, D);
      this.drawSock(g, p.bx, p.by, p.color, { s: p.s, rot: -0.16, facing: -1, mood: 'happy' }, D);
      if (p.t < 0.35) D.text(g, '♥', (p.ax + p.bx) * 0.5, p.ay - 30, { size: 22, color: '#ff4d6d' });
    }
  },
});
