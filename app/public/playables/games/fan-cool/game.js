// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/fan-cool/game.js. Do not edit.
// Fan Cool: packed hot LRT/bus carriage! Hold the mint mini fan on sweaty commuters to cool them down before they faint.
PG.start({
  meta: { title: 'Fan Cool', howTo: 'Hold the fan on the sweatiest people!', target: 360, music: 'chill' },

  init(api) {
    this.rows = [
      { y: 312, s: 0.82, slots: [66, 144, 222, 298] },
      { y: 454, s: 0.98, slots: [74, 180, 286] },
    ];
    this.shirtColors = ['#64dfdf', '#ffd23f', '#a66cff', '#ff9f68', '#7bd389', '#ff8fab'];
    this.commuters = [];
    this.fan = { x: 180, y: 538, tx: 180, ty: 538, spin: 0, blowT: 0 };
    this.streaks = [];
    for (let i = 0; i < 14; i++) this.streaks.push({ u: api.rand(-1, 1), v: api.rand(0, 1), len: api.rand(18, 36), sp: api.rand(1.4, 2.3) });
    this.scoreTick = 0; this.scroll = 0;
    this.addCommuter(api, 0, 0, 0.52); this.addCommuter(api, 0, 2, 0.34); this.addCommuter(api, 0, 3, 0.60);
    this.addCommuter(api, 1, 0, 0.42); this.addCommuter(api, 1, 2, 0.58);
  },

  addCommuter(api, rowIdx, slotIdx, startHeat) {
    const row = this.rows[rowIdx], baseX = row.slots[slotIdx];
    this.commuters.push({
      rowIdx, slotIdx, baseX, x: baseX, y: row.y, s: row.s, color: api.pick(this.shirtColors),
      heat: startHeat ?? api.rand(0.28, 0.58), heatRate: api.rand(0.065, 0.105),
      wasHot: (startHeat ?? 0.45) >= 0.32, coolShield: 0, koT: 0, inWind: false, lean: 0, off: api.rand(10),
    });
    this.commuters.sort((a, b) => a.y - b.y);
  },

  ensureCrowd(api) {
    if (this.commuters.length >= 5 + api.stage) return;
    const free = [];
    for (let r = 0; r < this.rows.length; r++) {
      for (let s = 0; s < this.rows[r].slots.length; s++) {
        if (!this.commuters.some(c => c.rowIdx === r && c.slotIdx === s)) free.push([r, s]);
      }
    }
    if (free.length) { const [r, s] = api.pick(free); this.addCommuter(api, r, s, api.rand(0.35, 0.62)); }
  },

  inWindCone(cx, cy) {
    const dy = this.fan.y - 12 - cy;
    if (dy < -24 || dy > 250) return false;
    return Math.abs(cx - this.fan.x) <= 38 + Math.max(0, dy / 250) * 62;
  },

  update(dt, api) {
    this.ensureCrowd(api);
    this.scroll = (this.scroll + (75 + api.stage * 28) * dt) % 360;
    const blowing = api.pointer.down || this.fan.blowT > 0;
    if (this.fan.blowT > 0) this.fan.blowT = Math.max(0, this.fan.blowT - dt);
    this.fan.x = api.lerp(this.fan.x, this.fan.tx, Math.min(1, dt * 16));
    this.fan.y = api.lerp(this.fan.y, this.fan.ty, Math.min(1, dt * 16));
    this.fan.spin += (blowing ? 24 : 5) * dt;

    for (const st of this.streaks) {
      st.v += st.sp * (blowing ? 1 : 0.25) * dt;
      if (st.v > 1) { st.v -= 1; st.u = api.rand(-1, 1); }
    }

    const rock = Math.sin(api.t * 2.4) * 5;
    const heatMult = 1 + api.stage * 0.45 + api.pace * 0.22;
    let cooledAny = 0;

    for (const c of this.commuters) {
      c.x = c.baseX + rock * (c.rowIdx === 1 ? 1.15 : 0.85) + Math.sin(api.t * 1.9 + c.off) * 7;
      if (c.koT > 0) {
        c.koT -= dt; c.inWind = false; c.lean = api.lerp(c.lean, 0.55, dt * 6);
        if (c.koT <= 0) {
          c.color = api.pick(this.shirtColors); c.heat = api.rand(0.28, 0.5);
          c.wasHot = true; c.coolShield = 0; c.lean = 0;
        }
        continue;
      }
      c.inWind = blowing && this.inWindCone(c.x, c.y - 38 * c.s);
      if (c.inWind) {
        c.lean = api.lerp(c.lean, (c.x >= this.fan.x ? 1 : -1) * 0.12, dt * 10);
        const prev = c.heat;
        c.heat = Math.max(0, c.heat - 0.52 * dt);
        if (prev > 0.06) cooledAny++;
        if (c.heat <= 0.04 && c.wasHot) {
          c.wasHot = false; c.coolShield = 2.0;
          api.addScore(50, c.x, c.y - 78 * c.s);
          api.fx.pop(c.x, c.y - 112 * c.s, 'AHHH!', '#98f5e1');
          api.fx.burst(c.x, c.y - 44 * c.s, '#98f5e1', 16); api.sfx('coin');
        }
      } else {
        c.lean = api.lerp(c.lean, 0, dt * 6);
        if (c.coolShield > 0) c.coolShield -= dt;
        else { c.heat = Math.min(1, c.heat + c.heatRate * heatMult * dt); if (c.heat >= 0.34) c.wasHot = true; }
      }
      if (c.heat >= 1) {
        c.koT = 1.4; c.inWind = false;
        api.addScore(-25, c.x, c.y - 72 * c.s);
        api.fx.pop(c.x, c.y - 108 * c.s, 'FAINT!', '#ff4d6d');
        api.fx.shake(6); api.sfx('miss');
      }
    }

    if (cooledAny > 0) {
      this.scoreTick += dt * (1 + (cooledAny - 1) * 0.65);
      if (this.scoreTick >= 0.22) {
        this.scoreTick -= 0.22;
        api.addScore(8 * cooledAny, this.fan.x + api.rand(-18, 18), this.fan.y - 78);
        api.sfx('pop');
      }
    } else this.scoreTick = 0;
  },

  aimFan(x, y, api) { this.fan.tx = api.clamp(x, 34, 326); this.fan.ty = api.clamp(y + 42, 295, 582); this.fan.blowT = 0.45; },
  onDown(x, y, api) { this.aimFan(x, y, api); api.sfx('tap'); },
  onMove(x, y, api) { if (api.pointer.down) this.aimFan(x, y, api); },
  onUp() { this.fan.blowT = 0.35; },

  blendHex(a, b, t) {
    const na = parseInt(a.slice(1), 16), nb = parseInt(b.slice(1), 16);
    const r = Math.round(((na >> 16) & 255) + (((nb >> 16) & 255) - ((na >> 16) & 255)) * t);
    const gr = Math.round(((na >> 8) & 255) + (((nb >> 8) & 255) - ((na >> 8) & 255)) * t);
    const bl = Math.round((na & 255) + ((nb & 255) - (na & 255)) * t);
    return '#' + ((1 << 24) + (r << 16) + (gr << 8) + bl).toString(16).slice(1);
  },

  drawThermometer(g, c, api) {
    const D = api.draw, s = c.s, h = 34 * s, w = 9 * s;
    const pulse = c.heat > 0.72 && c.koT <= 0 ? 1 + Math.sin(api.t * 18) * 0.1 : 1;
    g.save();
    g.translate(c.x, c.y - 96 * s);
    g.scale(pulse, pulse);
    D.roundRect(g, -w / 2, -h, w, h, w / 2, '#ffffff', 2.5 * s);
    D.blob(g, 0, 2 * s, 7 * s, 7 * s, '#ffffff', { lw: 2.5 * s });
    g.fillStyle = c.heat < 0.32 ? '#38bdf8' : c.heat < 0.68 ? '#ffb703' : '#ff4d6d';
    const fillH = Math.max(2 * s, (h - 4 * s) * c.heat);
    g.fillRect(-w / 2 + 2 * s, -fillH, w - 4 * s, fillH + 2 * s);
    g.beginPath(); g.arc(0, 2 * s, 4.5 * s, 0, 7); g.fill();
    g.restore();
  },

  drawCommuter(g, c, api) {
    const D = api.draw, s = c.s;
    const heatBlend = c.koT > 0 ? 0.35 : api.clamp((c.heat - 0.3) / 0.7, 0, 1) * 0.72;
    const mood = c.koT > 0 ? 'ko' : c.inWind && c.heat < 0.55 ? 'happy' : c.coolShield > 0 ? 'happy' : c.heat > 0.72 ? 'sad' : c.heat > 0.38 ? 'wet' : 'neutral';
    g.save();
    g.translate(c.x, c.y);
    g.rotate(c.lean);
    D.bean(g, 0, 0, {
      color: this.blendHex(c.color, '#ff3b5c', heatBlend), s, t: api.t + c.off, walk: 0, mood,
      squash: c.inWind ? -0.1 : c.heat > 0.78 ? Math.sin(api.t * 24) * 0.08 : 0,
    });
    if (c.heat > 0.42 && c.koT <= 0) {
      const dropY = ((api.t * 28 + c.off * 10) % 24) * s, windPush = c.inWind ? -16 * s : 0;
      g.fillStyle = '#7cc6ff'; g.strokeStyle = D.INK; g.lineWidth = 1.8 * s;
      g.beginPath(); g.ellipse(15 * s + windPush, -54 * s + (c.inWind ? -dropY * 0.7 : dropY), 3 * s, 5 * s, c.inWind ? -0.5 : 0, 0, 7);
      g.fill(); g.stroke();
    }
    g.restore();
    if (c.koT <= 0) this.drawThermometer(g, c, api);
  },

  drawFan(g, api) {
    const D = api.draw, P = api.product;
    const mint = P.color || '#98f5e1', bladeCol = P.accent || '#ffffff';
    const fx = this.fan.x, fy = this.fan.y, blowing = api.pointer.down || this.fan.blowT > 0;
    if (blowing) {
      g.save();
      const grad = g.createLinearGradient(fx, fy - 24, fx, fy - 245);
      grad.addColorStop(0, 'rgba(152,245,225,0.42)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(fx - 26, fy - 24); g.lineTo(fx - 90, fy - 245); g.lineTo(fx + 90, fy - 245); g.lineTo(fx + 26, fy - 24); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3; g.lineCap = 'round';
      for (const st of this.streaks) {
        const y0 = fy - 32 - st.v * 205, x0 = fx + st.u * (22 + st.v * 60);
        g.globalAlpha = (1 - st.v) * 0.85;
        g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + Math.sin(api.t * 14 + st.u * 5) * 7, y0 - st.len * 0.5, x0 + st.u * 8, y0 - st.len); g.stroke();
      }
      g.restore();
    }
    g.save();
    g.translate(fx, fy);
    D.roundRect(g, -11, 22, 22, 46, 10, mint, 3.5);
    D.blob(g, 0, 39, 4.5, 4.5, blowing ? '#ff4d6d' : '#ffffff', { lw: 2 });
    D.blob(g, 0, 0, 31, 31, mint, { lw: 4 });
    D.blob(g, 0, 0, 24, 24, D.shade(mint, -0.18), { lw: 2.5 });
    g.save();
    g.rotate(this.fan.spin);
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2); g.fillStyle = bladeCol; g.strokeStyle = D.INK; g.lineWidth = 2.2;
      g.beginPath(); g.ellipse(11, -3, 10, 6, -0.3, 0, 7); g.fill(); g.stroke();
    }
    g.restore();
    D.blob(g, 0, 0, 10, 10, mint, { lw: 2.5 });
    g.fillStyle = D.INK; g.beginPath(); g.arc(-3, -1, 1.5, 0, 7); g.arc(3, -1, 1.5, 0, 7); g.fill();
    g.strokeStyle = D.INK; g.lineWidth = 1.8; g.beginPath(); g.arc(0, 1, 3, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    g.restore();
    if (!api.pointer.down && api.t < 4) D.text(g, 'HOLD & DRAG FAN', 180, 622, { size: 15, color: '#fff' });
  },

  draw(g, api) {
    const D = api.draw, rock = Math.sin(api.t * 2.4) * 3.5;
    D.bg(g, '#ffb703', '#ffe5b4');
    D.sun(g, 295, 118, 0.65, api.t);
    g.fillStyle = '#fb923c';
    for (let i = 0; i < 6; i++) {
      const bx = ((i * 78 - this.scroll) % 468 + 468) % 468 - 70, bh = 65 + (i % 3) * 24;
      g.fillRect(bx, 224 - bh, 52, bh);
    }

    g.save();
    g.translate(rock, Math.abs(Math.sin(api.t * 4.8)) * 1.2);
    g.fillStyle = '#f1f5f9'; g.fillRect(-14, -12, 388, 104);
    g.fillStyle = '#e2e8f0';
    g.fillRect(-14, 92, 26, 146); g.fillRect(172, 92, 16, 146); g.fillRect(348, 92, 26, 146);
    g.strokeStyle = D.INK; g.lineWidth = 3.5;
    g.strokeRect(12, 92, 160, 138); g.strokeRect(188, 92, 160, 138);
    g.fillStyle = '#cbd5e1'; g.fillRect(-14, 230, 388, 125);
    g.fillStyle = '#94a3b8'; g.fillRect(-14, 355, 388, 295);
    g.fillStyle = '#8596ab'; g.fillRect(40, 372, 280, 10); g.fillRect(40, 476, 280, 10);
    D.roundRect(g, 18, 296, 324, 26, 8, '#3b82f6', 3);

    g.strokeStyle = '#64748b'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(-10, 84); g.lineTo(370, 84); g.stroke();
    for (const sx of [68, 145, 218, 292]) {
      const sw = Math.sin(api.t * 2.4 + sx * 0.02) * 7;
      g.strokeStyle = D.INK; g.lineWidth = 3;
      g.beginPath(); g.moveTo(sx, 84); g.lineTo(sx + sw, 122); g.stroke();
      g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(sx + sw, 130, 9, 0, 7); g.fill(); g.stroke();
    }

    for (const c of this.commuters) if (c.rowIdx === 0) this.drawCommuter(g, c, api);
    D.roundRect(g, 16, 84, 10, 566, 4, '#e2e8f0', 3);
    D.roundRect(g, 334, 84, 10, 566, 4, '#e2e8f0', 3);
    for (const c of this.commuters) if (c.rowIdx === 1) this.drawCommuter(g, c, api);
    g.restore();

    if (api.stage >= 2) {
      g.fillStyle = `rgba(255,77,109,${0.12 + Math.sin(api.t * 6) * 0.04})`;
      g.fillRect(0, 0, 360, 640);
    }
    this.drawFan(g, api);
  },
});
