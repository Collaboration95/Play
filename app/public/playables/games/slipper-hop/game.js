// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/slipper-hop/game.js. Do not edit.
// Slipper Hop: run along a rainy pasar path in anti-slip blue slippers! Tap to hop over soap & banana peels, grip puddles, collect stars.
PG.start({
  meta: { title: 'Slipper Hop', howTo: 'Tap to hop over the slippery stuff!', target: 350, music: 'silly' },

  init(api) {
    this.groundY = 516;
    this.px = 92; this.py = this.groundY; this.vy = 0;
    this.onGround = true; this.holding = false; this.holdT = 0;
    this.jumpBuf = 0; this.coyoteT = 0; this.stunT = 0;
    this.mood = 'happy'; this.moodT = 0; this.squash = 0;
    this.scroll = 0; this.distAcc = 0; this.spawnT = 0.55;
    this.obs = []; this.coins = []; this.drops = [];
    for (let i = 0; i < 24; i++) this.drops.push({ x: api.rand(360), y: api.rand(520), len: api.rand(10, 18), sp: api.rand(320, 440) });
    this.spawnPattern(api, 340, 'puddle');
  },

  spawnPattern(api, startX, forceKind) {
    const x = startX ?? 410, r = Math.random();
    const kind = forceKind || (r < 0.34 ? 'puddle' : r < 0.68 ? 'soap' : 'banana');
    if (kind === 'puddle') {
      this.obs.push({ kind: 'puddle', x, w: api.rand(64, 86), gripped: false, bob: api.rand(6) });
      this.coins.push({ x: x - 16, y: this.groundY - 78, taken: false, phase: api.rand(6) }, { x: x + 18, y: this.groundY - 98, taken: false, phase: api.rand(6) });
    } else if (kind === 'soap') {
      this.obs.push({ kind: 'soap', x, w: 42, hit: false, bob: api.rand(6) });
      this.coins.push({ x: x - 28, y: this.groundY - 94, taken: false, phase: api.rand(6) }, { x, y: this.groundY - 130, taken: false, phase: api.rand(6) }, { x: x + 28, y: this.groundY - 94, taken: false, phase: api.rand(6) });
    } else {
      this.obs.push({ kind: 'banana', x, w: 44, hit: false, bob: api.rand(6) });
      this.coins.push({ x: x - 18, y: this.groundY - 112, taken: false, phase: api.rand(6) }, { x: x + 18, y: this.groundY - 112, taken: false, phase: api.rand(6) });
    }
  },

  doJump(api) {
    this.vy = -515; this.onGround = false; this.coyoteT = 0; this.jumpBuf = 0;
    this.holding = true; this.holdT = 0; this.squash = -0.55;
    this.mood = 'happy'; this.moodT = 0.35;
    api.sfx('boing'); api.fx.burst(this.px, this.groundY, '#a8f9ff', 6);
  },

  onDown(x, y, api) {
    if (this.stunT > 0.25) return;
    if (this.onGround || this.coyoteT > 0) this.doJump(api);
    else this.jumpBuf = 0.16;
  },

  onUp() { this.holding = false; },

  update(dt, api) {
    const speed = (195 + api.stage * 55 + api.pace * 55) * (this.stunT > 0 ? 0.42 : 1);
    this.scroll += speed * dt;
    this.squash *= Math.pow(0.001, dt);

    if (this.stunT <= 0) {
      this.distAcc += speed * dt;
      if (this.distAcc >= 145) { this.distAcc -= 145; api.addScore(5); }
    } else {
      this.stunT -= dt;
      if (this.stunT <= 0) this.mood = 'happy';
    }
    if (this.moodT > 0) { this.moodT -= dt; if (this.moodT <= 0 && this.stunT <= 0) this.mood = 'neutral'; }

    for (const d of this.drops) {
      d.x -= (speed * 0.22 + 55) * dt; d.y += d.sp * dt;
      if (d.y > this.groundY) { d.y = api.rand(-30, 0); d.x = api.rand(420); }
      if (d.x < -10) d.x += 390;
    }

    if (this.jumpBuf > 0) this.jumpBuf -= dt;
    if (this.onGround) {
      this.coyoteT = 0.08;
    } else {
      this.coyoteT = Math.max(0, this.coyoteT - dt);
      if (this.holding && this.vy < 0 && this.holdT < 0.24) { this.holdT += dt; this.vy -= 860 * dt; }
      this.vy += 1720 * dt; this.py += this.vy * dt;
      if (this.py >= this.groundY) {
        const landed = this.vy > 120;
        this.py = this.groundY; this.vy = 0; this.onGround = true; this.holding = false; this.squash = 0.5;
        if (landed && this.stunT <= 0) {
          for (const o of this.obs) {
            if (o.kind === 'puddle' && !o.gripped && Math.abs(this.px - o.x) < o.w * 0.56) {
              o.gripped = true; this.mood = 'happy'; this.moodT = 0.55;
              api.addScore(20, this.px + 12, this.py - 84); api.fx.pop(this.px, this.py - 114, 'GRIP!', '#3ec1d3');
              api.sfx('splash'); api.fx.burst(this.px, this.groundY, '#72efdd', 10);
              break;
            }
          }
        }
        if (this.jumpBuf > 0 && this.stunT <= 0) this.doJump(api);
      }
    }

    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnPattern(api);
      this.spawnT = (api.stage === 0 ? 1.4 : api.stage === 1 ? 1.06 : 0.82) * api.rand(0.88, 1.15);
    }

    for (const o of this.obs) {
      o.x -= speed * dt;
      if (o.kind === 'puddle') {
        if (!o.gripped && this.onGround && this.stunT <= 0 && Math.abs(this.px - o.x) < o.w * 0.35) {
          o.gripped = true; this.mood = 'happy'; this.moodT = 0.4;
          api.addScore(10, this.px + 10, this.py - 78); api.fx.pop(this.px, this.py - 106, 'GRIP!', '#3ec1d3');
          api.sfx('splash'); api.fx.burst(this.px, this.groundY, '#a8f9ff', 7);
        }
      } else if (!o.hit && this.stunT <= 0 && Math.abs(this.px - o.x) < 25 && (this.groundY - this.py) < 26) {
        o.hit = true; this.stunT = 0.65; this.mood = 'ko'; this.vy = -210; this.onGround = false; this.holding = false;
        api.addScore(-25, this.px, this.py - 70); api.sfx('miss'); api.fx.shake(7);
        api.fx.burst(o.x, this.groundY - 10, o.kind === 'soap' ? '#ff8fab' : '#ffd23f', 12);
        api.fx.pop(this.px, this.py - 102, 'SLIP!', '#ff4d6d');
      }
    }
    this.obs = this.obs.filter(o => o.x > -90 && !o.hit);

    const bodyY = this.py - 44;
    for (const c of this.coins) {
      c.x -= speed * dt;
      if (!c.taken && api.dist(this.px, bodyY, c.x, c.y) < 38) {
        c.taken = true; api.addScore(25, c.x, c.y - 16); api.sfx('coin'); api.fx.burst(c.x, c.y, '#ffd23f', 10);
      }
    }
    this.coins = this.coins.filter(c => !c.taken && c.x > -40);
  },

  drawSlipper(g, x, y, rot, P, D) {
    g.save(); g.translate(x, y); g.rotate(rot);
    // chunky anti-slip blue sole + tread nubs
    D.roundRect(g, -20, -6, 42, 13, 6.5, P.color, 3.2);
    g.fillStyle = D.shade(P.color, -0.3);
    for (let tx = -13; tx <= 13; tx += 8) { g.beginPath(); g.roundRect(tx, 5.5, 5, 3, 1.5); g.fill(); }
    // bold white accent strap
    g.fillStyle = P.accent || '#ffffff'; g.strokeStyle = D.INK; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-7, -5); g.quadraticCurveTo(5, -21, 16, -5); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.roundRect(-14, -4, 13, 3, 1.5); g.fill();
    g.restore();
  },

  drawScene(g, api, D) {
    D.bg(g, '#7cc6e8', '#e3f6ff');
    const cOff = (this.scroll * 0.12) % 420;
    D.cloud(g, 90 - cOff * 0.4, 98, 0.85, '#eef8ff');
    D.cloud(g, 285 - cOff * 0.4, 114, 0.95, '#e2f3ff');
    D.cloud(g, 460 - cOff * 0.4, 102, 0.8, '#eef8ff');

    // distant pasar rooftops silhouette
    const rOff = (this.scroll * 0.16) % 180;
    g.fillStyle = '#a9d8ec';
    for (let i = -1; i < 4; i++) {
      const rx = i * 180 - rOff;
      g.fillRect(rx + 6, 226, 84, 90);
      g.fillRect(rx + 96, 246, 78, 70);
    }

    // parallax rainy pasar stalls (soft contrast so foreground stars & hazards pop!)
    const stallW = 152, sOff = (this.scroll * 0.35) % stallW;
    const awnings = ['#f28482', '#f6bd60', '#48bfe3'];
    for (let i = -1; i < 4; i++) {
      const sx = i * stallW - sOff;
      const col = awnings[((Math.floor(this.scroll * 0.35 / stallW) + i) % 3 + 3) % 3];
      g.fillStyle = '#f8f2e4'; g.strokeStyle = '#6c7a89'; g.lineWidth = 2.2;
      g.beginPath(); g.roundRect(sx + 10, 316, 128, 152, 8); g.fill(); g.stroke();
      // soft background counter & baskets
      g.fillStyle = '#e5d4b7'; g.beginPath(); g.roundRect(sx + 22, 418, 104, 18, 5); g.fill();
      for (const [ox, c] of [[44, '#95d5b2'], [74, '#f4acb7'], [104, '#ffd166']]) {
        g.fillStyle = c; g.beginPath(); g.ellipse(sx + ox, 414, 11, 8, 0, 0, Math.PI * 2); g.fill();
      }
      // striped awning
      g.fillStyle = col; g.beginPath(); g.roundRect(sx + 2, 294, 144, 34, 8); g.fill();
      g.fillStyle = '#ffffff';
      for (let st = 0; st < 3; st++) g.fillRect(sx + 20 + st * 44, 296, 18, 30);
      g.strokeStyle = '#3d4a5c'; g.lineWidth = 2.8;
      g.beginPath(); g.roundRect(sx + 2, 294, 144, 34, 8); g.stroke();
    }

    // wet tiled pasar walkway
    g.fillStyle = '#cfe8f3'; g.fillRect(0, 468, 360, 172);
    g.fillStyle = '#9ecae1'; g.fillRect(0, 544, 360, 96);
    g.strokeStyle = D.INK; g.lineWidth = 4;
    g.beginPath(); g.moveTo(0, 468); g.lineTo(360, 468); g.moveTo(0, 544); g.lineTo(360, 544); g.stroke();
    const tileStep = 48, tOff = this.scroll % tileStep;
    g.strokeStyle = 'rgba(27,27,47,0.16)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 506); g.lineTo(360, 506); g.stroke();
    for (let x = -tOff; x < 390; x += tileStep) { g.beginPath(); g.moveTo(x, 468); g.lineTo(x - 16, 544); g.stroke(); }

    // diagonal rain streaks
    g.strokeStyle = 'rgba(255,255,255,0.52)'; g.lineWidth = 2; g.lineCap = 'round';
    for (const d of this.drops) { g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x - 4, d.y + d.len); g.stroke(); }
  },

  drawObstacle(g, o, api, D) {
    const gy = this.groundY;
    if (o.kind === 'puddle') {
      const rx = o.w * 0.5, ry = 13;
      D.blob(g, o.x, gy + 2, rx, ry, o.gripped ? '#72efdd' : '#48bfe3', { lw: 3 });
      g.strokeStyle = 'rgba(255,255,255,0.78)'; g.lineWidth = 2.5;
      const p = 0.6 + Math.sin(api.t * 6 + o.bob) * 0.12;
      g.beginPath(); g.ellipse(o.x - 6, gy, rx * 0.45 * p, ry * 0.35 * p, 0, 0, Math.PI * 2); g.stroke();
    } else if (o.kind === 'soap') {
      const sy = gy - 8 + Math.sin(api.t * 7 + o.bob) * 1.5;
      D.blob(g, o.x, gy + 4, 22, 6, 'rgba(27,27,47,0.18)', { lw: 0 });
      D.roundRect(g, o.x - 21, sy - 11, 42, 22, 10, '#ff8fab', 3.5);
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.roundRect(o.x - 14, sy - 7, 16, 5, 3); g.fill();
      const b1 = (api.t * 18 + o.bob * 10) % 18;
      D.blob(g, o.x - 14, sy - 14 - b1, 4.5, 4.5, '#e0fbff', { lw: 2 });
      D.blob(g, o.x + 12, sy - 10 - b1 * 0.7, 3.5, 3.5, '#ffffff', { lw: 2 });
    } else {
      D.blob(g, o.x, gy + 4, 22, 6, 'rgba(27,27,47,0.18)', { lw: 0 });
      g.save(); g.translate(o.x, gy - 2);
      g.fillStyle = '#ffd23f'; g.strokeStyle = D.INK; g.lineWidth = 3.2; g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(0, -18); g.quadraticCurveTo(-16, -6, -22, 6); g.quadraticCurveTo(-8, 6, 0, -4);
      g.quadraticCurveTo(8, 6, 22, 6); g.quadraticCurveTo(16, -6, 0, -18); g.closePath(); g.fill(); g.stroke();
      g.beginPath();
      g.moveTo(-4, -14); g.quadraticCurveTo(2, -2, 6, 9); g.quadraticCurveTo(-4, 7, -6, -6); g.closePath(); g.fill(); g.stroke();
      D.roundRect(g, -3, -23, 6, 6, 2, '#6f4e37', 2.5);
      g.restore();
    }
  },

  drawStarCoin(g, c, t, D) {
    g.save(); g.translate(c.x, c.y + Math.sin(t * 6 + c.phase) * 4);
    g.rotate(Math.sin(t * 4 + c.phase) * 0.18);
    g.fillStyle = '#ffd23f'; g.strokeStyle = D.INK; g.lineWidth = 3; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 === 0 ? 14 : 6.5;
      i === 0 ? g.moveTo(Math.cos(a) * rad, Math.sin(a) * rad) : g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff5b8'; g.beginPath(); g.arc(-3, -3, 3, 0, Math.PI * 2); g.fill();
    g.restore();
  },

  draw(g, api) {
    const D = api.draw, P = api.product;
    this.drawScene(g, api, D);
    for (const o of this.obs) this.drawObstacle(g, o, api, D);
    for (const c of this.coins) this.drawStarCoin(g, c, api.t, D);

    const air = api.clamp((this.groundY - this.py) / 140, 0, 1);
    g.fillStyle = 'rgba(27,27,47,0.22)';
    g.beginPath(); g.ellipse(this.px, this.groundY + 5, 25 * (1 - air * 0.45), 6 * (1 - air * 0.45), 0, 0, Math.PI * 2); g.fill();

    // bean character wearing big blue anti-slip slippers
    g.save(); g.translate(this.px, this.py);
    if (this.stunT > 0) g.rotate(-0.45 + Math.sin(api.t * 28) * 0.12);
    const stride = this.onGround && this.stunT <= 0 ? Math.sin(api.t * 14) : 0.65;
    this.drawSlipper(g, -11 - stride * 10, -2 + Math.max(0, stride) * -5, this.onGround ? -stride * 0.25 : 0.35, P, D);
    D.bean(g, 0, -10, {
      color: '#ffb703', s: 1.0, t: api.t, walk: this.onGround && this.stunT <= 0 ? 1 : 0,
      facing: 1, mood: this.mood, squash: this.squash, look: { x: 0.7, y: this.vy < -60 ? -0.5 : 0.2 },
    });
    this.drawSlipper(g, 11 + stride * 10, -1 + Math.max(0, -stride) * -5, this.onGround ? stride * 0.25 : -0.25, P, D);
    g.restore();

    if (this.stunT > 0) {
      for (let i = 0; i < 3; i++) {
        const a = api.t * 9 + i * 2.1;
        D.blob(g, this.px + Math.cos(a) * 24, this.py - 88 + Math.sin(a) * 7, 5, 5, '#ffd23f', { lw: 2.5 });
      }
    }
    D.text(g, 'TAP / HOLD TO HOP!', 180, 608, { size: 17, color: '#ffffff' });
  },
});
