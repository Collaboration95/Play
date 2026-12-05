// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/sunscreen-shield/game.js. Do not edit.
// Sunscreen Shield: sweep of a grinning sun roasts beachgoers. Squirt SPF50 lotion to shield them before they turn crispy!
PG.start({
  meta: { title: 'Sunscreen Shield', howTo: 'Squirt sunscreen before they burn!', target: 420, music: 'bouncy' },

  init(api) {
    this.lanes = [{ y: 292, s: 0.74 }, { y: 374, s: 0.86 }, { y: 458, s: 0.98 }];
    this.towels = [
      { x: 68, y: 370, c: '#ff6b6b', stripe: '#fff' },
      { x: 292, y: 452, c: '#4ecdc4', stripe: '#ffe66d' },
      { x: 264, y: 294, c: '#a66cff', stripe: '#fff' },
    ];
    this.people = []; this.squirts = []; this.splashes = [];
    this.sunPhase = 0.4; this.sunX = 180; this.beamX = 180; this.beamR = 54;
    this.spawnT = 0; this.combo = 0; this.tubeAngle = 0; this.squeeze = 0; this.hold = null;
    for (let i = 0; i < 4; i++) this.spawn(api, 65 + i * 76, i % 3);
  },

  spawn(api, x, laneIdx) {
    const lane = this.lanes[laneIdx !== undefined ? laneIdx : Math.floor(api.rand(3))];
    const walker = Math.random() < 0.7, dir = Math.random() < 0.5 ? 1 : -1;
    const skins = [[255, 214, 186], [244, 196, 156], [226, 174, 134]];
    const suits = ['#ff595e', '#1982c4', '#ffca3a', '#8ac926', '#6a4c93', '#ff8fab'];
    this.people.push({
      x: x !== undefined ? x : (walker ? (dir > 0 ? -24 : 384) : api.rand(55, 305)),
      y: lane.y, s: lane.s, dir, walker, speed: walker ? api.rand(24, 44) : 0,
      skin: api.pick(skins), suit: api.pick(suits), burn: api.rand(0.05, 0.22),
      shield: 0, fleeing: false, mood: 'neutral', popT: 0, off: api.rand(10),
    });
    this.people.sort((a, b) => a.y - b.y);
  },

  squirtAt(tx, ty, api) {
    tx = api.clamp(tx, 24, 336); ty = api.clamp(ty, 210, 485);
    const sx = 180, sy = 546, d = api.dist(sx, sy, tx, ty);
    this.tubeAngle = api.clamp(Math.atan2(tx - sx, -(ty - sy)), -0.95, 0.95);
    this.squeeze = 1;
    this.squirts.push({ sx, sy, tx, ty, x: sx, y: sy, t: 0, dur: api.clamp(d / 980, 0.16, 0.3), arc: 65 + d * 0.18, trail: [] });
    api.sfx('pop');
  },

  onDown(x, y, api) {
    if (y < 505) this.squirtAt(x, y, api);
    else { this.hold = { x, y }; api.sfx('tap'); }
  },
  onMove(x, y, api) {
    if (this.hold) { this.hold.x = x; this.hold.y = y; this.tubeAngle = api.clamp((x - 180) / 140, -0.9, 0.9); }
  },
  onUp(x, y, f, api) {
    if (!this.hold) return;
    this.hold = null;
    if (f.dy < -20 || f.vy < -150) {
      this.squirtAt(180 + api.clamp(f.dx * 1.4 + f.vx * 0.14, -155, 155), api.clamp(470 + f.dy * 1.3 + f.vy * 0.1, 240, 470), api);
    } else {
      let worst = null;
      for (const p of this.people) if (!p.fleeing && p.shield <= 0 && (!worst || p.burn > worst.burn)) worst = p;
      this.squirtAt(worst ? worst.x : 180, worst ? worst.y - 30 * worst.s : 360, api);
    }
  },

  update(dt, api) {
    const st = api.stage;
    this.sunPhase += dt * (1.05 + st * 0.55 + api.pace * 0.35);
    this.sunX = 180 + Math.sin(this.sunPhase) * 112;
    this.beamX = 180 + Math.sin(this.sunPhase) * 135;
    this.beamR = 54 + st * 8;
    this.squeeze = Math.max(0, this.squeeze - dt * 5);

    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.people.filter(p => !p.fleeing).length < 5 + st * 2) {
      this.spawn(api); this.spawnT = 1.75 - st * 0.42;
    }

    const burnMult = 1 + st * 0.32 + api.pace * 0.2;
    for (const p of this.people) {
      if (p.popT > 0) p.popT = Math.max(0, p.popT - dt * 3.5);
      if (p.fleeing) {
        p.y -= 175 * dt; p.x += Math.sin(api.t * 25 + p.off) * 35 * dt;
        if (p.y < 215 && !p.splashed) {
          p.splashed = true; api.sfx('splash');
          api.fx.burst(p.x, 215, '#fff', 12); api.fx.burst(p.x, 215, '#4cc9f0', 8);
        }
        continue;
      }
      if (p.walker) {
        p.x += p.dir * p.speed * (1 + st * 0.28) * dt;
        if (p.x < 34) { p.x = 34; p.dir = 1; }
        if (p.x > 326) { p.x = 326; p.dir = -1; }
      }
      if (p.shield > 0) {
        p.shield -= dt; p.burn = Math.max(0, p.burn - dt * 1.4);
        p.mood = p.shield > 0 ? 'happy' : 'neutral';
      } else {
        const inBeam = Math.abs(p.x - this.beamX) < this.beamR + 18 * p.s;
        p.burn = Math.min(1, p.burn + (inBeam ? 0.34 : 0.045) * burnMult * dt);
        p.mood = p.burn > 0.72 ? 'shock' : p.burn > 0.48 ? 'sad' : 'neutral';
        if (p.burn >= 1) {
          p.fleeing = true; p.mood = 'ko'; this.combo = 0;
          api.addScore(-20, p.x, p.y - 52 * p.s);
          api.fx.pop(p.x, p.y - 78 * p.s, 'CRISPY!', '#ff4d6d');
          api.sfx('miss'); api.fx.shake(6); api.fx.burst(p.x, p.y - 36 * p.s, '#ff4d6d', 12);
        }
      }
    }
    this.people = this.people.filter(p => !p.fleeing || p.y > 192).sort((a, b) => a.y - b.y);

    for (let i = this.squirts.length - 1; i >= 0; i--) {
      const q = this.squirts[i]; q.t += dt;
      const u = Math.min(1, q.t / q.dur);
      q.x = api.lerp(q.sx, q.tx, u);
      q.y = api.lerp(q.sy, q.ty, u) - Math.sin(u * Math.PI) * q.arc;
      q.trail.push({ x: q.x, y: q.y, r: 7 * (1 - u * 0.35) });
      if (q.trail.length > 6) q.trail.shift();

      let hit = null, bestD = 999;
      if (u >= 0.65) {
        for (const p of this.people) {
          if (p.fleeing) continue;
          const d = api.dist(q.x, q.y, p.x, p.y - 34 * p.s);
          if (d < 36 * p.s + 16 && d < bestD) { bestD = d; hit = p; }
        }
      }
      if (hit) {
        const wasRed = hit.burn, already = hit.shield > 0.6;
        hit.shield = Math.max(hit.shield, 4.6 - st * 0.45);
        hit.burn = 0; hit.mood = 'happy'; hit.popT = 1;
        this.splashes.push({ x: hit.x, y: hit.y - 34 * hit.s, r: 14, life: 0.35 });
        api.fx.burst(hit.x, hit.y - 34 * hit.s, '#fff', 14);
        if (!already) {
          this.combo++;
          const pts = (wasRed >= 0.7 ? 75 : wasRed >= 0.35 ? 45 : 25) + Math.min(this.combo - 1, 4) * 5;
          api.addScore(pts, hit.x, hit.y - 68 * hit.s);
          if (wasRed >= 0.7) { api.sfx('coin'); api.fx.pop(hit.x, hit.y - 94 * hit.s, 'CLUTCH!', '#4cc9f0'); }
          else api.sfx('good');
        } else { api.addScore(10, hit.x, hit.y - 68 * hit.s); api.sfx('tap'); }
        this.squirts.splice(i, 1);
      } else if (u >= 1) {
        this.splashes.push({ x: q.tx, y: q.ty, r: 10, life: 0.3 });
        api.fx.burst(q.tx, q.ty, '#fff', 6);
        this.squirts.splice(i, 1);
      }
    }
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      this.splashes[i].life -= dt; this.splashes[i].r += 60 * dt;
      if (this.splashes[i].life <= 0) this.splashes.splice(i, 1);
    }
  },

  burnColor(skin, burn) {
    const t = Math.min(1, Math.max(0, burn));
    return `rgb(${Math.round(skin[0] + (235 - skin[0]) * t)},${Math.round(skin[1] + (36 - skin[1]) * t)},${Math.round(skin[2] + (48 - skin[2]) * t)})`;
  },

  drawUmbrella(g, x, y, s, c1, c2, D) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = 'rgba(0,0,0,0.14)'; g.beginPath(); g.ellipse(6, 26, 28, 8, 0, 0, 7); g.fill();
    g.strokeStyle = D.INK; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 26); g.lineTo(-4, -18); g.stroke();
    g.beginPath(); g.arc(-4, -14, 30, Math.PI, 0); g.closePath(); g.fillStyle = c1; g.fill();
    g.beginPath(); g.moveTo(-4, -44); g.lineTo(-16, -14); g.lineTo(8, -14); g.closePath(); g.fillStyle = c2; g.fill();
    g.beginPath(); g.arc(-4, -14, 30, Math.PI, 0); g.closePath(); g.lineWidth = 3.5; g.strokeStyle = D.INK; g.stroke();
    g.restore();
  },

  drawTube(g, D, P) {
    g.save();
    g.translate(180, 578); g.rotate(this.tubeAngle * 0.55);
    g.scale(1 + this.squeeze * 0.16, 1 - this.squeeze * 0.14);
    g.fillStyle = 'rgba(27,27,47,0.2)'; g.beginPath(); g.ellipse(0, 34, 46, 12, 0, 0, 7); g.fill();
    D.roundRect(g, -11, -56, 22, 16, 6, P.accent, 3.5);
    D.roundRect(g, -6, -64, 12, 10, 4, '#fff', 3);

    const bodyPath = () => {
      g.beginPath(); g.moveTo(-26, -42); g.lineTo(26, -42);
      g.quadraticCurveTo(36, 4, 32, 32); g.quadraticCurveTo(0, 38, -32, 32);
      g.quadraticCurveTo(-36, 4, -26, -42); g.closePath();
    };
    bodyPath(); g.fillStyle = P.color; g.fill();
    g.save(); g.clip();
    g.fillStyle = P.accent; g.fillRect(-40, -10, 80, 38);
    g.fillStyle = 'rgba(255,255,255,0.26)'; g.fillRect(-30, -44, 12, 84);
    g.restore();
    bodyPath(); g.lineWidth = 4; g.strokeStyle = D.INK; g.lineJoin = 'round'; g.stroke();
    D.roundRect(g, -31, 26, 62, 10, 4, D.shade(P.color, -0.08), 3);

    // Cute face on white top, SPF 50 on orange band
    D.eyes(g, 0, -31, 0.52, this.squeeze > 0.2 ? 'happy' : 'neutral');
    D.mouth(g, 0, -21, 0.45, this.squeeze > 0.2 ? 'happy' : 'neutral');
    D.text(g, 'SPF', 0, -2, { size: 9, color: '#fff', stroke: null, weight: 900 });
    D.text(g, P.logoText || '50', 0, 12, { size: 21, color: '#fff', stroke: D.INK, weight: 900 });
    g.restore();
  },

  draw(g, api) {
    const D = api.draw, P = api.product;
    D.bg(g, '#5cc8ff', '#d6f5ff');
    D.cloud(g, (60 + api.t * 8) % 420 - 30, 92, 0.72);
    D.cloud(g, (250 + api.t * 5) % 420 - 30, 114, 0.58);

    // Sea + waves + foam
    g.fillStyle = '#00a8e8'; g.fillRect(0, 174, 360, 74);
    g.fillStyle = '#48cae4';
    for (let i = 0; i < 6; i++) {
      g.beginPath(); g.ellipse(((i * 75 + api.t * 22) % 400) - 20, 194 + (i % 2) * 16, 26, 4, 0, 0, 7); g.fill();
    }
    g.fillStyle = '#e0fbfc'; g.beginPath(); g.moveTo(0, 238);
    for (let x = 0; x <= 360; x += 30) g.quadraticCurveTo(x + 15, 232 + Math.sin(api.t * 3 + x * 0.05) * 4, x + 30, 238);
    g.lineTo(360, 254); g.lineTo(0, 254); g.closePath(); g.fill();

    // Sand + towels + umbrellas
    const sandGr = g.createLinearGradient(0, 244, 0, 640);
    sandGr.addColorStop(0, '#ffe3a3'); sandGr.addColorStop(1, '#f7c873');
    g.fillStyle = sandGr; g.fillRect(0, 244, 360, 396);
    for (const tw of this.towels) {
      D.roundRect(g, tw.x - 24, tw.y - 8, 48, 22, 5, tw.c, 2.5);
      g.fillStyle = tw.stripe; g.fillRect(tw.x - 18, tw.y - 6, 8, 18); g.fillRect(tw.x + 10, tw.y - 6, 8, 18);
    }
    this.drawUmbrella(g, 36, 272, 0.78, '#ff595e', '#ffffff', D);
    this.drawUmbrella(g, 326, 338, 0.85, '#1982c4', '#ffd23f', D);

    // Sweeping sun spotlight cone
    g.save();
    const beamGr = g.createLinearGradient(this.sunX, 110, this.beamX, 490);
    beamGr.addColorStop(0, 'rgba(255,224,102,0.42)'); beamGr.addColorStop(0.7, 'rgba(255,190,50,0.24)'); beamGr.addColorStop(1, 'rgba(255,150,30,0.08)');
    g.fillStyle = beamGr; g.beginPath();
    g.moveTo(this.sunX - 18, 116); g.lineTo(this.sunX + 18, 116);
    g.lineTo(this.beamX + this.beamR + 14, 490); g.lineTo(this.beamX - this.beamR - 14, 490);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,166,0,0.22)'; g.beginPath(); g.ellipse(this.beamX, 380, this.beamR + 8, 110, 0, 0, 7); g.fill();
    g.restore();

    D.sun(g, this.sunX, 106, 0.92 + (api.stage === 2 ? Math.sin(api.t * 10) * 0.05 : 0), api.t * (1 + api.stage * 0.6));

    // Beachgoers
    for (const p of this.people) {
      D.bean(g, p.x, p.y, {
        color: this.burnColor(p.skin, p.burn), s: p.s, t: api.t + p.off,
        walk: p.walker || p.fleeing ? 1 : 0, facing: p.dir, mood: p.mood, squash: p.popT * 0.5,
      });
      g.fillStyle = p.suit; g.beginPath(); g.ellipse(p.x, p.y - 20 * p.s, 17 * p.s, 8 * p.s, 0, 0, Math.PI); g.fill();
      if (!p.fleeing && p.shield <= 0 && p.burn > 0.35) {
        const bw = 34 * p.s, bx = p.x - bw / 2, by = p.y - 88 * p.s;
        D.roundRect(g, bx, by, bw, 7, 3.5, 'rgba(27,27,47,0.72)', 1.5);
        D.roundRect(g, bx + 1, by + 1, (bw - 2) * p.burn, 5, 2.5, p.burn > 0.7 ? '#ff2a2a' : '#ff9f1c', 0);
      }
      if (p.shield > 0) {
        const pulse = 1 + Math.sin(api.t * 10 + p.off) * 0.06;
        g.save(); g.globalAlpha = Math.min(0.85, p.shield * 0.5);
        g.strokeStyle = '#fff'; g.lineWidth = 4; g.fillStyle = 'rgba(224,251,252,0.32)';
        g.beginPath(); g.ellipse(p.x, p.y - 38 * p.s, 27 * p.s * pulse, 40 * p.s * pulse, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x - 14 * p.s, p.y - 62 * p.s, 4 * p.s, 0, 7); g.fill();
        g.restore();
      }
    }

    for (const sp of this.splashes) {
      g.save(); g.globalAlpha = sp.life * 2.5; g.strokeStyle = '#fff'; g.lineWidth = 4;
      g.beginPath(); g.arc(sp.x, sp.y, sp.r, 0, 7); g.stroke(); g.restore();
    }
    for (const q of this.squirts) {
      for (let i = 0; i < q.trail.length; i++) {
        const tr = q.trail[i]; g.fillStyle = 'rgba(255,255,255,0.7)';
        g.beginPath(); g.arc(tr.x, tr.y, tr.r * (i + 1) / q.trail.length, 0, 7); g.fill();
      }
      D.blob(g, q.x, q.y, 11, 9, '#fff', { lw: 3 });
    }

    this.drawTube(g, D, P);
    D.text(g, 'TAP TO SQUIRT!', 180, 624, { size: 15, color: '#fff' });
  },
});
