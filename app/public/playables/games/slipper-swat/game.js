// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/slipper-swat/game.js. Do not edit.
// Slipper Swat: midnight kitchen! Flick or tap to lob the blue slipper at zigzagging (and flying!) cockroaches.
PG.start({
  meta: { title: 'Slipper Swat', howTo: 'Flick the slipper at the cockroaches!', target: 320, music: 'silly' },

  init(api) {
    this.roaches = []; this.splats = [];
    this.spawnT = 0; this.combo = 0; this.cheerT = 0; this.hold = null;
    this.slip = { state: 'ready', x: 180, y: 564, sx: 180, sy: 564, tx: 180, ty: 360, z: 0, rot: 0, t: 0, dur: 0.34, vx: 0, vy: 0 };
    for (let i = 0; i < 4; i++) this.spawn(api, api.rand(55, 305), api.rand(245, 455));
  },

  spawn(api, x, y, forceFly) {
    const fromLeft = Math.random() < 0.5;
    const fly = forceFly !== undefined ? forceFly : (api.stage >= 2 ? Math.random() < 0.42 : api.stage === 1 && api.t > 11 ? Math.random() < 0.18 : false);
    this.roaches.push({
      x: x !== undefined ? x : (fromLeft ? -18 : 378),
      y: y !== undefined ? y : api.rand(240, 475),
      ang: fromLeft ? api.rand(-0.45, 0.45) : Math.PI + api.rand(-0.45, 0.45),
      speed: fly ? api.rand(95, 130) : api.rand(65, 105),
      zigT: api.rand(0.35, 0.85), pauseT: 0, laughT: 0,
      fly, z: fly ? 26 : 0, ko: false, koT: 0, off: api.rand(10),
    });
  },

  launchTo(tx, ty, api) {
    const s = this.slip;
    s.state = 'fly'; s.sx = s.x; s.sy = s.y;
    s.tx = api.clamp(tx, 34, 326); s.ty = api.clamp(ty, 215, 492);
    s.t = 0; s.dur = 0.34; s.rot = 0;
    api.sfx('whoosh');
  },

  onDown(x, y, api) {
    this.hold = { x, y };
    if (this.slip.state === 'ready' && y >= 500) api.sfx('tap');
  },
  onMove(x, y) { if (this.hold) { this.hold.x = x; this.hold.y = y; } },
  onUp(x, y, f, api) {
    if (!this.hold) return;
    this.hold = null;
    if (this.slip.state !== 'ready') return;
    if (Math.hypot(f.dx, f.dy) > 26 && f.dy < -18) {
      this.launchTo(180 + f.dx * 1.45 + f.vx * 0.12, 520 + f.dy * 1.55 + f.vy * 0.1, api);
    } else if (y < 515) {
      this.launchTo(x, y, api);
    } else {
      const target = this.roaches.find(r => !r.ko && r.x > 30 && r.x < 330);
      this.launchTo(target ? target.x : 180, target ? target.y : 350, api);
    }
  },

  update(dt, api) {
    const st = api.stage, speedUp = 1 + st * 0.3 + api.pace * 0.25;
    if (this.cheerT > 0) this.cheerT = Math.max(0, this.cheerT - dt);

    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.roaches.filter(r => !r.ko).length < 5 + st * 2) {
      this.spawn(api); this.spawnT = 1.25 - st * 0.32;
    }

    for (const r of this.roaches) {
      if (r.ko) { r.koT -= dt; continue; }
      if (r.laughT > 0) r.laughT = Math.max(0, r.laughT - dt);
      if (r.pauseT > 0) { r.pauseT -= dt; continue; }
      r.zigT -= dt;
      if (r.zigT <= 0) {
        if (!r.fly && Math.random() < 0.28 - st * 0.06) { r.pauseT = api.rand(0.22, 0.5); r.zigT = api.rand(0.45, 0.9); }
        else { r.ang += api.rand(-1.25, 1.25); r.zigT = api.rand(0.35, 0.85); }
      }
      r.x += Math.cos(r.ang) * r.speed * speedUp * dt;
      r.y += Math.sin(r.ang) * r.speed * speedUp * dt;
      if (r.fly) r.z = 22 + Math.sin(api.t * 14 + r.off) * 7;
      if (r.x < 24) { r.x = 24; r.ang = Math.PI - r.ang; }
      if (r.x > 336) { r.x = 336; r.ang = Math.PI - r.ang; }
      if (r.y < 228) { r.y = 228; r.ang = -r.ang; }
      if (r.y > 488) { r.y = 488; r.ang = -r.ang; }
    }
    this.roaches = this.roaches.filter(r => !r.ko || r.koT > 0);

    const s = this.slip;
    if (s.state === 'fly') {
      s.t += dt;
      const u = Math.min(1, s.t / s.dur);
      s.x = api.lerp(s.sx, s.tx, u); s.y = api.lerp(s.sy, s.ty, u);
      s.z = Math.sin(u * Math.PI) * 115; s.rot += 15 * dt;
      if (u >= 1) { s.z = 0; this.onLand(api); }
    } else if (s.state === 'land') {
      s.t -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= Math.pow(0.01, dt); s.vy *= Math.pow(0.01, dt);
      if (s.t <= 0) { s.state = 'return'; s.sx = s.x; s.sy = s.y; s.t = 0; s.dur = 0.18; }
    } else if (s.state === 'return') {
      s.t += dt;
      const u = Math.min(1, s.t / s.dur);
      s.x = api.lerp(s.sx, 180, u); s.y = api.lerp(s.sy, 564, u);
      s.z = Math.sin(u * Math.PI) * 28; s.rot = api.lerp(s.rot, 0, u);
      if (u >= 1) { s.state = 'ready'; s.x = 180; s.y = 564; s.z = 0; s.rot = 0; }
    }

    for (let i = this.splats.length - 1; i >= 0; i--) {
      this.splats[i].life -= dt;
      if (this.splats[i].life <= 0) this.splats.splice(i, 1);
    }
  },

  onLand(api) {
    const s = this.slip;
    let hits = 0, ptsTotal = 0;
    for (const r of this.roaches) {
      if (!r.ko && api.dist(s.x, s.y, r.x, r.y) < 52) {
        r.ko = true; r.koT = 0.75; r.z = 0; hits++; this.combo++;
        ptsTotal += (r.fly ? 75 : 40) + Math.min(this.combo - 1, 5) * 10;
      }
    }
    if (hits > 0) {
      api.addScore(ptsTotal, s.x, s.y - 26); api.sfx('hit'); api.sfx('good'); api.fx.shake(7);
      api.fx.burst(s.x, s.y, '#ffd23f', 16); api.fx.burst(s.x, s.y, api.product.color, 8);
      this.splats.push({ x: s.x, y: s.y, life: 0.42, big: hits > 1 });
      if (hits >= 2) api.fx.pop(s.x, s.y - 56, hits === 2 ? 'DOUBLE SMACK!' : 'MEGA SMACK!', '#3ec1d3');
      else if (this.combo >= 3) api.fx.pop(s.x, s.y - 56, `COMBO x${this.combo}`, '#ff4d6d');
      this.cheerT = 0.9; s.state = 'land'; s.t = 0.16; s.vx = 0; s.vy = 0;
    } else {
      this.combo = 0; api.addScore(-5, s.x, s.y - 20); api.sfx('boing'); api.fx.burst(s.x, s.y, '#dce8f2', 7);
      s.state = 'land'; s.t = 0.24; s.vx = (s.tx - s.sx) * 0.45; s.vy = (s.ty - s.sy) * 0.45;
      let near = null, bd = 999;
      for (const r of this.roaches) if (!r.ko) { const d = api.dist(s.x, s.y, r.x, r.y); if (d < bd) { bd = d; near = r; } }
      if (near) { near.laughT = 0.65; api.fx.pop(near.x, near.y - 28, 'HEHE!', '#ffd23f'); }
    }
  },

  drawSlipper(g, x, y, sc, rot, D, P) {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(sc, sc);
    // Rounded comfy blue slide sole
    g.beginPath();
    g.moveTo(0, -37);
    g.bezierCurveTo(21, -37, 23, -12, 18, 16);
    g.bezierCurveTo(16, 33, 10, 38, 0, 38);
    g.bezierCurveTo(-10, 38, -16, 33, -18, 16);
    g.bezierCurveTo(-23, -12, -21, -37, 0, -37);
    g.closePath();
    g.fillStyle = P.color; g.fill(); g.lineWidth = 4; g.strokeStyle = D.INK; g.lineJoin = 'round'; g.stroke();
    g.beginPath(); g.ellipse(0, 2, 12, 27, 0, 0, 7); g.fillStyle = D.shade(P.color, -0.15); g.fill();
    // White accent strap
    g.beginPath();
    g.moveTo(-21, -13); g.quadraticCurveTo(0, -23, 21, -13);
    g.lineTo(19, 8); g.quadraticCurveTo(0, -2, -19, 8); g.closePath();
    g.fillStyle = P.accent; g.fill(); g.lineWidth = 3.5; g.strokeStyle = D.INK; g.stroke();
    g.strokeStyle = D.shade(P.color, 0.25); g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(-13, -5); g.quadraticCurveTo(0, -12, 13, -5); g.stroke();
    g.restore();
  },

  drawRoach(g, r, api, D) {
    g.save();
    g.fillStyle = 'rgba(20,25,45,0.28)';
    g.beginPath(); g.ellipse(r.x, r.y + 4, r.fly ? 13 : 16, r.fly ? 6 : 8, 0, 0, 7); g.fill();
    const bounce = r.laughT > 0 ? Math.abs(Math.sin(api.t * 28)) * 7 : 0;
    g.translate(r.x, r.y - r.z - bounce); g.rotate(r.ang + Math.PI / 2);
    if (r.ko) { g.globalAlpha = Math.min(1, r.koT * 2); g.scale(1.25, 0.72); }

    const wig = r.ko ? 0 : Math.sin(api.t * 26 + r.off) * 4;
    g.strokeStyle = D.INK; g.lineWidth = 2.6; g.lineCap = 'round';
    for (const side of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        g.beginPath(); g.moveTo(side * 9, i * 6); g.lineTo(side * 18, i * 8 + (i % 2 === 0 ? wig : -wig) * side); g.stroke();
      }
    }
    if (r.fly && !r.ko) {
      const flap = Math.sin(api.t * 48 + r.off) * 0.45;
      for (const side of [-1, 1]) {
        g.save(); g.translate(side * 5, -2); g.rotate(side * (0.65 + flap));
        g.fillStyle = 'rgba(220,240,255,0.75)'; g.strokeStyle = D.INK; g.lineWidth = 2;
        g.beginPath(); g.ellipse(side * 10, 4, 12, 5, 0, 0, 7); g.fill(); g.stroke(); g.restore();
      }
    }
    D.blob(g, 0, 2, 12, 17, '#6e3b23', { lw: 3 });
    g.fillStyle = '#8f5132'; g.beginPath(); g.ellipse(-3, 0, 4, 10, 0, 0, 7); g.fill();
    const ant = r.ko ? 0 : Math.sin(api.t * 18 + r.off) * 5;
    g.strokeStyle = D.INK; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(-4, -14); g.quadraticCurveTo(-11, -24, -15 + ant, -29);
    g.moveTo(4, -14); g.quadraticCurveTo(11, -24, 15 - ant, -29); g.stroke();
    D.eyes(g, 0, -10, 0.56, r.ko ? 'ko' : (r.laughT > 0 ? 'happy' : 'neutral'));
    g.restore();
  },

  drawStar(g, x, y, r, color, D) {
    g.save(); g.translate(x, y); g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, rad = i % 2 === 0 ? r : r * 0.48;
      if (i === 0) g.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); else g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    g.closePath(); g.fillStyle = color; g.fill(); g.lineWidth = 3; g.strokeStyle = D.INK; g.stroke(); g.restore();
  },

  draw(g, api) {
    const D = api.draw, P = api.product;
    D.bg(g, '#1f2544', '#2e375e');

    // Window with moon, stars & wooden sill
    D.roundRect(g, 16, 70, 78, 72, 8, '#4f5d85', 3.5);
    D.roundRect(g, 22, 76, 66, 60, 4, '#11162b', 2.5);
    g.fillStyle = '#ffe66d'; g.beginPath(); g.arc(46, 98, 11, 0, 7); g.fill();
    g.fillStyle = '#11162b'; g.beginPath(); g.arc(52, 95, 9, 0, 7); g.fill();
    g.fillStyle = '#fff5b8'; g.fillRect(72, 86, 3, 3); g.fillRect(66, 118, 3, 3); g.fillRect(32, 120, 2, 2);
    g.strokeStyle = '#4f5d85'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(55, 76); g.lineTo(55, 136); g.moveTo(22, 106); g.lineTo(88, 106); g.stroke();

    // Fridge
    D.roundRect(g, 248, 66, 96, 134, 10, '#dce8f2', 4);
    g.strokeStyle = D.INK; g.lineWidth = 3; g.beginPath(); g.moveTo(248, 114); g.lineTo(344, 114); g.stroke();
    D.roundRect(g, 258, 84, 7, 20, 3, '#9bb1c9', 2); D.roundRect(g, 258, 126, 7, 30, 3, '#9bb1c9', 2);
    D.blob(g, 316, 86, 6, 6, '#ff4d6d', { lw: 2 }); D.roundRect(g, 294, 128, 22, 18, 3, '#ffd23f', 2);

    // Baseboard + checkered kitchen floor
    g.fillStyle = '#4a5578'; g.fillRect(0, 184, 360, 14);
    g.strokeStyle = D.INK; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 184); g.lineTo(360, 184); g.stroke();
    for (let row = 0; row < 10; row++) for (let col = 0; col < 8; col++) {
      g.fillStyle = (row + col) % 2 === 0 ? '#cdd8e8' : '#b2c2d9';
      g.fillRect(col * 45, 198 + row * 45, 45, 45);
    }
    g.fillStyle = 'rgba(255,248,200,0.14)'; g.beginPath(); g.ellipse(155, 340, 135, 115, -0.2, 0, 7); g.fill();

    // Scared bean standing on wooden kitchen chair
    const cx = 148, cy = 198;
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(cx, cy + 16, 26, 7, 0, 0, 7); g.fill();
    D.roundRect(g, cx - 22, cy - 42, 44, 30, 5, '#b07448', 3); // chair backrest
    g.strokeStyle = D.INK; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - 16, cy - 4); g.lineTo(cx - 20, cy + 16); g.moveTo(cx + 16, cy - 4); g.lineTo(cx + 20, cy + 16); g.stroke();
    D.roundRect(g, cx - 23, cy - 12, 46, 11, 4, '#c98a5b', 3);
    D.bean(g, cx + (this.cheerT > 0 ? 0 : Math.sin(api.t * 32) * 1.5), cy - 12, {
      color: '#ff8fab', s: 0.72, t: api.t, mood: this.cheerT > 0 ? 'happy' : 'shock', look: { x: 0, y: 1 },
    });

    for (const sp of this.splats) {
      g.save(); g.globalAlpha = Math.min(1, sp.life * 3);
      this.drawStar(g, sp.x, sp.y, sp.big ? 44 : 34, '#ffd23f', D);
      D.text(g, 'SMACK!', sp.x, sp.y, { size: 16, color: '#ff4d6d' }); g.restore();
    }
    for (const r of this.roaches.slice().sort((a, b) => a.y - b.y)) this.drawRoach(g, r, api, D);

    g.fillStyle = 'rgba(255,255,255,0.26)'; g.beginPath(); g.ellipse(180, 574, 58, 20, 0, 0, 7); g.fill();
    const s = this.slip;
    if (s.state === 'fly') {
      g.save(); g.strokeStyle = 'rgba(62,193,211,0.85)'; g.lineWidth = 3; g.setLineDash([6, 4]);
      g.beginPath(); g.arc(s.tx, s.ty, 26, 0, 7); g.stroke(); g.restore();
    }
    const shScale = Math.max(0.45, 1 - s.z / 220);
    g.fillStyle = 'rgba(20,25,45,0.32)'; g.beginPath(); g.ellipse(s.x, s.y + 8, 22 * shScale, 10 * shScale, 0, 0, 7); g.fill();
    this.drawSlipper(g, s.x, s.y - s.z + (s.state === 'ready' ? Math.sin(api.t * 5) * 3 : 0), 1.2 + (s.z / 115) * 0.42, s.rot, D, P);
    D.text(g, 'FLICK OR TAP TO SWAT!', 180, 624, { size: 15, color: '#fff' });
  },
});
