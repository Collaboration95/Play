// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/sock-sort/game.js. Do not edit.
// Sock Sort: striped socks drop from the washing machine. Steer each sock into its matching colour basket!
PG.start({
  meta: { title: 'Sock Sort', howTo: 'Steer each sock into its colour basket!', target: 320, music: 'bouncy' },

  init(api) {
    const P = api.product;
    this.variants = (P.variants && P.variants.length >= 5) ? P.variants.slice(0, 5) : [
      { name: 'Pink', color: '#ff8fab' }, { name: 'Blue', color: '#3ec1d3' },
      { name: 'Yellow', color: '#ffd23f' }, { name: 'Green', color: '#7bd389' },
      { name: 'Purple', color: '#a66cff' },
    ];
    this.baskets = []; this.socks = []; this.sadSocks = [];
    this.combo = 0; this.spawnT = 0.25; this.machineBounce = 0;
    this.fifthAdded = false; this.shuffleMarks = [8.5, 13.0, 16.5]; this.nextShuffle = 0;
    this.dragSock = null;
    this.setupBaskets(4);
    this.spawnSock(api);
  },

  slotX(slot, count) {
    const pad = count === 5 ? 36 : 46;
    return pad + ((360 - pad * 2) / (count - 1)) * slot;
  },

  setupBaskets(count) {
    for (let i = this.baskets.length; i < count; i++) {
      const v = this.variants[i];
      this.baskets.push({ id: i, name: v.name, color: v.color, slot: i, x: this.slotX(i, count), targetX: this.slotX(i, count), hopT: 0, hugT: 0, shakeT: 0 });
    }
    for (const b of this.baskets) b.targetX = this.slotX(b.slot, this.baskets.length);
  },

  shuffleBaskets(api) {
    const n = this.baskets.length, i = Math.floor(Math.random() * n);
    const j = (i + 1 + Math.floor(Math.random() * (n - 1))) % n;
    const a = this.baskets[i], b = this.baskets[j];
    const tmp = a.slot; a.slot = b.slot; b.slot = tmp;
    a.targetX = this.slotX(a.slot, n); b.targetX = this.slotX(b.slot, n);
    a.hopT = 0.5; b.hopT = 0.5;
    api.sfx('whoosh'); api.fx.pop(180, 475, 'SHUFFLE!', '#ffd23f');
  },

  spawnSock(api) {
    const b = api.pick(this.baskets);
    this.machineBounce = 0.35;
    this.socks.push({
      x: 180 + api.rand(-18, 18), y: 158, vx: 0, vy: 132 + api.stage * 34 + api.pace * 22,
      targetX: null, fastDrop: false, color: b.color, variantId: b.id, rot: 0, off: api.rand(10), mood: 'neutral',
    });
    api.sfx('pop');
  },

  pickActiveSock(x, y) {
    if (!this.socks.length) return null;
    let best = null, bestD = 999;
    for (const s of this.socks) { const d = Math.hypot(s.x - x, s.y - y); if (d < bestD) { bestD = d; best = s; } }
    return bestD > 65 ? this.socks.slice().sort((a, b) => b.y - a.y)[0] : best;
  },

  onDown(x, y, api) {
    if (!this.socks.length) return;
    if (y > 470) {
      let near = this.baskets[0], bd = 999;
      for (const b of this.baskets) { const d = Math.abs(b.x - x); if (d < bd) { bd = d; near = b; } }
      const s = this.socks.slice().sort((a, b) => b.y - a.y)[0];
      if (s && near) { s.targetX = near.targetX; s.fastDrop = true; api.sfx('tap'); }
      return;
    }
    const s = this.pickActiveSock(x, y);
    if (s) { this.dragSock = s; s.targetX = api.clamp(x, 28, 332); s.fastDrop = false; api.sfx('tap'); }
  },
  onMove(x, y, api) { if (this.dragSock && this.socks.includes(this.dragSock)) this.dragSock.targetX = api.clamp(x, 28, 332); },
  onUp() { this.dragSock = null; },

  update(dt, api) {
    if (this.machineBounce > 0) this.machineBounce = Math.max(0, this.machineBounce - dt);
    if (api.stage >= 2 && !this.fifthAdded) {
      this.fifthAdded = true; this.setupBaskets(5);
      api.fx.pop(180, 455, '5TH COLOUR!', '#a66cff'); api.sfx('coin');
    }
    if (this.nextShuffle < this.shuffleMarks.length && api.t >= this.shuffleMarks[this.nextShuffle]) {
      this.nextShuffle++; this.shuffleBaskets(api);
    }
    for (const b of this.baskets) {
      b.x = api.lerp(b.x, b.targetX, Math.min(1, dt * 10));
      if (b.hopT > 0) b.hopT = Math.max(0, b.hopT - dt);
      if (b.hugT > 0) b.hugT = Math.max(0, b.hugT - dt);
      if (b.shakeT > 0) b.shakeT = Math.max(0, b.shakeT - dt);
    }

    const maxSocks = api.stage >= 2 ? 2 : 1;
    this.spawnT -= dt;
    if (this.socks.length === 0 && this.spawnT > 0.2) this.spawnT = 0.2;
    if (this.spawnT <= 0 && this.socks.length < maxSocks && this.socks.every(s => s.y > 255)) {
      this.spawnSock(api);
      this.spawnT = api.stage === 0 ? 1.7 : api.stage === 1 ? 1.25 : 0.85;
    }

    for (let i = this.socks.length - 1; i >= 0; i--) {
      const s = this.socks[i], prevX = s.x;
      if (s.targetX !== null) s.x = api.lerp(s.x, s.targetX, Math.min(1, dt * (s.fastDrop ? 16 : 14)));
      else s.x = api.clamp(s.x + Math.sin(api.t * 3 + s.off) * 26 * dt, 30, 330);
      s.rot = api.clamp(((s.x - prevX) / Math.max(0.001, dt)) * 0.0012, -0.42, 0.42);
      s.y += (s.fastDrop ? s.vy * 2.1 : s.vy) * dt;

      if (s.y >= 522) {
        let basket = this.baskets[0], bd = 999;
        for (const b of this.baskets) { const d = Math.abs(b.x - s.x); if (d < bd) { bd = d; basket = b; } }
        if (this.dragSock === s) this.dragSock = null;
        this.socks.splice(i, 1);
        if (basket.id === s.variantId) {
          basket.hugT = 1.1; this.combo++;
          api.addScore(40 + Math.min(this.combo, 5) * 10, basket.x, 488);
          api.sfx(this.combo >= 3 ? 'coin' : 'good');
          api.fx.burst(basket.x, 515, s.color, 14);
          if (this.combo >= 3) api.fx.pop(basket.x, 452, `PAIR x${this.combo}!`, '#ff4d6d');
        } else {
          basket.shakeT = 0.45; this.combo = 0;
          api.addScore(-15, basket.x, 488); api.sfx('boing'); api.fx.shake(5);
          this.sadSocks.push({ x: basket.x, y: 515, vx: basket.x < 180 ? 90 : -90, vy: -190, color: s.color, rot: 0, life: 0.75 });
        }
      }
    }
    for (let i = this.sadSocks.length - 1; i >= 0; i--) {
      const k = this.sadSocks[i]; k.life -= dt; k.vy += 620 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.rot += 5 * dt;
      if (k.life <= 0) this.sadSocks.splice(i, 1);
    }
  },

  drawSock(g, x, y, color, s, rot, mood, api) {
    const D = api.draw, INK = D.INK;
    const sockPath = () => {
      g.beginPath(); g.moveTo(-12, -26); g.lineTo(12, -26); g.lineTo(12, 2);
      g.quadraticCurveTo(14, 10, 22, 12); g.arc(20, 21, 9.5, -Math.PI * 0.5, Math.PI * 0.5);
      g.lineTo(-4, 30); g.quadraticCurveTo(-14, 29, -14, 16); g.lineTo(-12, -26); g.closePath();
    };
    g.save(); g.translate(x, y); g.rotate(rot || 0); g.scale(s, s);
    g.lineWidth = 3.5; g.strokeStyle = INK; g.lineJoin = 'round'; g.fillStyle = color;
    sockPath(); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(-10.5, -21, 21, 4.5); g.fillRect(-10.5, -13, 21, 4.5);
    g.fillStyle = D.shade(color, -0.18);
    g.beginPath(); g.arc(20, 21, 7.5, -Math.PI * 0.45, Math.PI * 0.45); g.fill();
    g.beginPath(); g.arc(-10, 20, 6, -Math.PI * 0.4, Math.PI * 0.6); g.fill();
    sockPath(); g.stroke();
    D.eyes(g, 0, 2, 0.58, mood || 'neutral'); D.mouth(g, 0, 10, 0.55, mood || 'neutral');
    g.restore();
  },

  drawMachine(g, api) {
    const D = api.draw;
    const sq = this.machineBounce > 0 ? Math.sin(this.machineBounce * Math.PI / 0.35) * 0.1 : 0;
    g.save(); g.translate(180, 128); g.scale(1 + sq, 1 - sq);
    D.roundRect(g, -62, -58, 124, 108, 14, '#f8f9fa', 4);
    D.roundRect(g, -56, -52, 112, 22, 7, '#e2e8f0', 2.5);
    D.roundRect(g, -50, -47, 30, 12, 4, '#ffffff', 2);
    D.blob(g, 20, -41, 6, 6, '#3ec1d3', { lw: 2 }); D.blob(g, 38, -41, 5, 5, '#ff8fab', { lw: 2 });
    D.blob(g, 0, 10, 34, 34, '#cbd5e1', { lw: 4 }); D.blob(g, 0, 10, 26, 26, '#7bdff2', { lw: 3 });
    g.save(); g.translate(0, 10); g.rotate(api.t * 3.5);
    g.fillStyle = 'rgba(255,255,255,.6)';
    g.beginPath(); g.arc(9, -6, 6, 0, 7); g.arc(-10, 8, 5, 0, 7); g.arc(-6, -11, 4, 0, 7); g.fill();
    g.restore(); g.restore();
  },

  drawBasket(g, b, count, api) {
    const D = api.draw, INK = D.INK, bw = count === 5 ? 60 : 74;
    const hop = b.hopT > 0 ? Math.sin((b.hopT / 0.5) * Math.PI) * 26 : 0;
    const bx = b.x + (b.shakeT > 0 ? Math.sin(api.t * 50) * 5 : 0), by = 548 - hop;
    if (b.hugT > 0) {
      const pop = Math.sin(Math.min(1, b.hugT) * Math.PI) * 8;
      this.drawSock(g, bx - 12, by - 28 - pop, b.color, 0.64, 0.22, 'happy', api);
      this.drawSock(g, bx + 12, by - 28 - pop, b.color, 0.64, -0.22, 'happy', api);
      D.text(g, '♥', bx, by - 56 - pop, { size: 18, color: '#ff4d6d' });
    } else {
      this.drawSock(g, bx, by - 21, b.color, 0.58, -0.08, 'neutral', api);
    }
    g.save(); g.translate(bx, by);
    g.lineWidth = 3.5; g.strokeStyle = INK; g.fillStyle = b.color;
    g.beginPath(); g.moveTo(-bw / 2, -6); g.lineTo(bw / 2, -6); g.lineTo(bw / 2 - 7, 56); g.lineTo(-bw / 2 + 7, 56); g.closePath();
    g.fill(); g.stroke();
    g.strokeStyle = D.shade(b.color, -0.22); g.lineWidth = 2.5;
    for (const ry of [12, 26, 40]) { g.beginPath(); g.moveTo(-bw / 2 + 6, ry); g.lineTo(bw / 2 - 6, ry); g.stroke(); }
    D.roundRect(g, -bw / 2 - 4, -14, bw + 8, 12, 6, D.shade(b.color, 0.14), 3.5);
    D.roundRect(g, -bw / 2 + 6, 15, bw - 12, 22, 8, '#ffffff', 2.5);
    D.text(g, b.name.toUpperCase(), 0, 27, { size: count === 5 ? 9.5 : 11, color: INK, stroke: null });
    g.restore();
  },

  draw(g, api) {
    const D = api.draw, INK = D.INK;
    D.bg(g, '#fff6e9', '#f6e7d8');
    g.strokeStyle = 'rgba(205,180,155,.32)'; g.lineWidth = 2;
    for (let x = 0; x <= 360; x += 45) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 520); g.stroke(); }
    for (let y = 60; y <= 520; y += 45) { g.beginPath(); g.moveTo(0, y); g.lineTo(360, y); g.stroke(); }

    D.roundRect(g, 16, 134, 72, 10, 4, '#d4a373', 2.5);
    D.roundRect(g, 28, 96, 26, 38, 6, '#3ec1d3', 2.5); D.roundRect(g, 35, 88, 12, 9, 3, '#ffd23f', 2);
    D.roundRect(g, 60, 106, 20, 28, 5, '#ff8fab', 2.5);
    for (const [bx, by, r] of [[275, 112, 8], [295, 92, 5], [312, 124, 6], [262, 146, 5]]) {
      const fy = by + Math.sin(api.t * 3 + bx) * 5;
      g.fillStyle = 'rgba(180,235,255,.55)'; g.strokeStyle = '#3ec1d3'; g.lineWidth = 2;
      g.beginPath(); g.arc(bx, fy, r, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(bx - r * 0.3, fy - r * 0.3, r * 0.25, 0, 7); g.fill();
    }

    g.strokeStyle = '#a88f76'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(0, 205); g.quadraticCurveTo(180, 228, 360, 205); g.stroke();
    g.save(); g.translate(46, 211); g.fillStyle = '#ffd6e0'; g.strokeStyle = INK; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(-10, 0); g.lineTo(10, 0); g.lineTo(18, 9); g.lineTo(12, 14); g.lineTo(9, 10); g.lineTo(9, 26); g.lineTo(-9, 26); g.lineTo(-9, 10); g.lineTo(-12, 14); g.lineTo(-18, 9); g.closePath(); g.fill(); g.stroke();
    D.roundRect(g, -3, -5, 6, 8, 2, '#d4a373', 1.5); g.restore();
    g.save(); g.translate(314, 211); D.roundRect(g, -13, 0, 26, 28, 4, '#c7f0f5', 2.5);
    g.fillStyle = '#fff'; g.fillRect(-11, 18, 22, 4); D.roundRect(g, -3, -5, 6, 8, 2, '#d4a373', 1.5); g.restore();

    g.fillStyle = '#e3c4a4'; g.fillRect(0, 520, 360, 120);
    g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 520); g.lineTo(360, 520); g.stroke();
    D.text(g, 'DRAG SOCK OR TAP BASKET', 180, 624, { size: 12, color: '#7a5c43', stroke: null });

    this.drawMachine(g, api);
    for (const s of this.socks) {
      if (s.targetX !== null) {
        g.save(); g.setLineDash([5, 6]); g.strokeStyle = s.color; g.lineWidth = 3; g.globalAlpha = 0.55;
        g.beginPath(); g.moveTo(s.x, s.y + 24); g.lineTo(s.targetX, 525); g.stroke(); g.restore();
      }
    }
    for (const b of this.baskets) this.drawBasket(g, b, this.baskets.length, api);
    for (const s of this.socks) this.drawSock(g, s.x, s.y, s.color, 1.05, s.rot, s.mood, api);
    for (const k of this.sadSocks) this.drawSock(g, k.x, k.y, k.color, 0.9, k.rot, 'sad', api);
  },
});
