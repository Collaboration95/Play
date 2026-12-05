// Vendored read-only copy of origin/feat/playables@ad2a683 playables/games/noodle-timer/game.js. Do not edit.
// Noodle Timer: tap each steaming cup noodle when its circular timer hits the green 3:00 zone!
PG.start({
  meta: {
    title: 'Noodle Timer',
    howTo: 'Tap each cup at exactly 3:00!',
    target: 300,
    music: 'tense',
  },

  init(api) {
    this.TARGET = 0.75; // 3:00 on the circular timer dial
    this.slots = [];
    this.combo = 0;
    this.beanColors = ['#ff8fab', '#7bd389', '#7cc6ff', '#ffd23f', '#a66cff', '#ff9f68'];
    this.steam = [];
    // Start with 3 staggered cups so one reaches 3:00 quickly
    const initP = [0.22, 0.56, 0.38];
    const initSpd = [0.19, 0.23, 0.17];
    for (let i = 0; i < 3; i++) {
      this.slots.push(this.makeSlot(api, i, 3, initP[i], initSpd[i]));
    }
  },

  slotX(i, count) {
    if (count === 3) return [70, 180, 290][i];
    return [50, 137, 223, 310][i];
  },

  makeSlot(api, i, count, pStart, spdOverride) {
    const x = this.slotX(i, count);
    const stage = api.stage;
    const baseSpd = spdOverride || api.rand(0.18, 0.27) * (1 + stage * 0.26);
    return {
      x,
      tx: x,
      enterY: 0,
      p: pStart !== undefined ? pStart : api.rand(0.02, 0.2),
      speed: baseSpd,
      state: 'cook', // 'cook' | 'perfect' | 'good' | 'crunchy' | 'soggy'
      resT: 0,
      lidY: 0,
      lidRot: 0,
      noodleH: 0,
      beanColor: api.pick(this.beanColors),
      beanMood: 'neutral',
      off: api.rand(10),
    };
  },

  zoneHalf(stage) {
    return stage === 0 ? 0.14 : stage === 1 ? 0.11 : 0.085;
  },

  resolveSlot(s, grade, api) {
    s.state = grade;
    s.resT = 0.72;
    const cy = 368, px = api.clamp(s.x, 78, 282);
    if (grade === 'perfect') {
      this.combo++;
      const pts = 80 + Math.min(this.combo, 4) * 15;
      s.beanMood = 'happy';
      api.addScore(pts, px, cy - 34);
      api.sfx('coin');
      api.fx.burst(s.x, cy - 26, '#ffd23f', 18);
      api.fx.pop(px, cy - 66, this.combo >= 3 ? `PERFECT! x${this.combo}` : 'PERFECT!', '#2ec46d');
    } else if (grade === 'good') {
      this.combo++;
      const pts = 45 + Math.min(this.combo, 4) * 10;
      s.beanMood = 'happy';
      api.addScore(pts, px, cy - 34);
      api.sfx('good');
      api.fx.burst(s.x, cy - 26, '#7bd389', 12);
      api.fx.pop(px, cy - 66, 'GOOD!', '#ffd23f');
    } else if (grade === 'crunchy') {
      this.combo = 0;
      s.beanMood = 'shock';
      api.addScore(-15, px, cy - 34);
      api.sfx('boing');
      api.fx.shake(5);
      api.fx.pop(px, cy - 66, 'CRUNCHY!', '#ff8c42');
    } else {
      this.combo = 0;
      s.beanMood = 'sad';
      api.addScore(-20, px, cy - 34);
      api.sfx('miss');
      api.fx.shake(5);
      api.fx.pop(px, cy - 66, 'SOGGY!', '#ff4d6d');
    }
  },

  update(dt, api) {
    // Expand from 3 cups to 4 cups in stage 1+
    if (api.stage >= 1 && this.slots.length < 4) {
      const fresh = this.makeSlot(api, 3, 4, 0.05);
      fresh.enterY = 90;
      this.slots.push(fresh);
      api.fx.pop(180, 165, '4TH CUP!', '#ffd23f');
      api.sfx('pop');
    }

    const count = this.slots.length;
    for (let i = 0; i < count; i++) {
      const s = this.slots[i];
      s.tx = this.slotX(i, count);
      s.x = api.lerp(s.x, s.tx, 0.16);
      s.enterY = api.lerp(s.enterY, 0, 0.18);

      if (s.state === 'cook') {
        s.p += s.speed * dt;
        // Steam wisps
        if (Math.random() < (0.14 + s.p * 0.25)) {
          this.steam.push({
            x: s.x + api.rand(-16, 16),
            y: 320 + s.enterY,
            vy: api.rand(-45, -24),
            r: api.rand(5, 10),
            life: api.rand(0.5, 0.9),
            maxLife: 0.9,
          });
        }
        if (s.p >= 1.0) {
          s.p = 1.0;
          this.resolveSlot(s, 'soggy', api);
        }
      } else {
        s.resT -= dt;
        if (s.state === 'perfect' || s.state === 'good') {
          s.lidY -= 170 * dt;
          s.lidRot += 5 * dt;
          s.noodleH = api.lerp(s.noodleH, 34, 0.24);
        } else if (s.state === 'crunchy') {
          s.lidY -= 70 * dt;
          s.lidRot -= 3 * dt;
          s.noodleH = api.lerp(s.noodleH, 16, 0.22);
        } else {
          s.noodleH = api.lerp(s.noodleH, 26, 0.18);
        }
        if (s.resT <= 0) {
          const next = this.makeSlot(api, i, count);
          next.x = s.x;
          next.enterY = 85;
          this.slots[i] = next;
        }
      }
    }

    for (let i = this.steam.length - 1; i >= 0; i--) {
      const st = this.steam[i];
      st.life -= dt;
      st.y += st.vy * dt;
      st.x += Math.sin(api.t * 6 + i) * 14 * dt;
      if (st.life <= 0) this.steam.splice(i, 1);
    }
  },

  onDown(x, y, api) {
    if (y < 150 || y > 610) return;
    let best = null, bestD = 999;
    const hitW = this.slots.length === 3 ? 58 : 44;
    for (const s of this.slots) {
      if (s.state !== 'cook') continue;
      const d = Math.abs(x - s.x);
      if (d < hitW && d < bestD) { best = s; bestD = d; }
    }
    if (!best) return;
    const half = this.zoneHalf(api.stage);
    const perf = half * 0.45;
    const err = Math.abs(best.p - this.TARGET);
    if (err <= perf) this.resolveSlot(best, 'perfect', api);
    else if (err <= half) this.resolveSlot(best, 'good', api);
    else if (best.p < this.TARGET) this.resolveSlot(best, 'crunchy', api);
    else this.resolveSlot(best, 'soggy', api);
  },

  drawScene(g, api) {
    const D = api.draw;
    // Warm ramen shop wall
    D.bg(g, '#ffe5b4', '#ffd194');
    // Vertical wood slats
    g.strokeStyle = 'rgba(180,120,60,0.22)'; g.lineWidth = 3;
    for (let x = 20; x < 360; x += 32) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x, 280); g.stroke(); }

    // Noren shop banners below HUD
    const banners = [24, 108, 192, 276];
    for (let i = 0; i < banners.length; i++) {
      D.roundRect(g, banners[i], 64, 62, 46, [4, 4, 14, 14], i % 2 === 0 ? '#e63946' : '#f4a261', 3.5);
      D.blob(g, banners[i] + 31, 86, 12, 12, '#fff5e4', { lw: 2.5 });
    }
    // Banner rod
    D.roundRect(g, 8, 60, 344, 10, 5, '#6f4e37', 3);

    // Back counter shelf
    D.roundRect(g, -6, 266, 372, 24, 0, '#c68b59', 4);
    // Main wooden counter
    D.roundRect(g, -6, 286, 372, 360, 0, '#e6b88a', 4);
    // Counter wood plank line
    g.strokeStyle = 'rgba(120,75,35,0.28)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 444); g.lineTo(360, 444); g.moveTo(0, 566); g.lineTo(360, 566); g.stroke();

    // Decorative chopsticks & chili bottle at bottom
    D.roundRect(g, 18, 588, 96, 9, 4, '#8d5524', 2.5);
    D.roundRect(g, 22, 600, 96, 9, 4, '#a4642c', 2.5);
    D.text(g, 'TAP AT 3:00', 210, 600, { size: 17, color: '#fff' });
    // Mini chili bottle on right
    D.roundRect(g, 314, 578, 26, 44, 8, '#e63946', 3);
    D.roundRect(g, 320, 568, 14, 12, 3, '#ffd23f', 2.5);
  },

  drawCupAndDial(g, s, api) {
    const D = api.draw, P = api.product;
    const red = P.color || '#ff4d4d';
    const yellow = P.accent || '#ffd23f';
    const count = this.slots.length;
    const sc = count === 3 ? 1 : 0.86;
    const half = this.zoneHalf(api.stage);
    const inZone = s.state === 'cook' && Math.abs(s.p - this.TARGET) <= half;

    // Hungry bean customer behind counter
    const bounce = inZone ? Math.abs(Math.sin(api.t * 14)) * 7 : 0;
    D.bean(g, s.x, 268 - bounce, {
      color: s.beanColor,
      s: 0.88 * sc,
      mood: s.beanMood,
      t: api.t + s.off,
      look: { x: 0, y: 0.6 },
      squash: s.state === 'perfect' ? 0.25 : 0,
    });

    // Coaster mat
    const cy = 374 + s.enterY;
    D.blob(g, s.x, cy + 44 * sc, 36 * sc, 11 * sc, '#fff3d6', { lw: 3 });

    // Cup noodle body
    g.save();
    g.translate(s.x, cy);
    const wobble = inZone ? Math.sin(api.t * 32) * 0.05 : 0;
    g.rotate(wobble);
    const tw = 34 * sc, bw = 24 * sc, hh = 42 * sc;

    // Noodles springing up (perfect/good) or crunchy block or soggy overflow
    if (s.state === 'perfect' || s.state === 'good') {
      g.strokeStyle = '#ffd23f'; g.lineWidth = 4.5 * sc; g.lineCap = 'round';
      for (let k = -2; k <= 2; k++) {
        g.beginPath();
        g.moveTo(k * 9 * sc, -hh + 4);
        g.bezierCurveTo(k * 12 * sc - 5, -hh - s.noodleH * 0.5, k * 8 * sc + 6, -hh - s.noodleH * 0.8, k * 7 * sc, -hh - s.noodleH);
        g.stroke();
      }
      // Little green onion bits
      D.blob(g, -8 * sc, -hh - s.noodleH * 0.7, 4 * sc, 3 * sc, '#2ec46d', { lw: 2 });
      D.blob(g, 10 * sc, -hh - s.noodleH * 0.85, 4 * sc, 3 * sc, '#ff8fab', { lw: 2 });
    } else if (s.state === 'crunchy') {
      D.roundRect(g, -18 * sc, -hh - s.noodleH, 36 * sc, 20 * sc, 4, '#f4d35e', 3);
    }

    // Cup trapezoid
    g.beginPath();
    g.moveTo(-tw, -hh); g.lineTo(tw, -hh); g.lineTo(bw, hh); g.lineTo(-bw, hh); g.closePath();
    g.fillStyle = red; g.fill(); g.lineWidth = 4; g.strokeStyle = D.INK; g.stroke();

    // Yellow accent band across cup
    g.beginPath();
    g.moveTo(-tw * 0.91, -hh * 0.35); g.lineTo(tw * 0.91, -hh * 0.35);
    g.lineTo(tw * 0.83, hh * 0.25); g.lineTo(-tw * 0.83, hh * 0.25); g.closePath();
    g.fillStyle = yellow; g.fill(); g.lineWidth = 3; g.strokeStyle = D.INK; g.stroke();

    // Cute face on the cup
    const cupMood = s.state === 'soggy' ? 'sad' : s.state === 'crunchy' ? 'shock' : (s.state === 'perfect' || s.state === 'good' || inZone) ? 'happy' : 'neutral';
    D.eyes(g, 0, -4 * sc, 0.62 * sc, cupMood);
    D.mouth(g, 0, 7 * sc, 0.58 * sc, cupMood);

    // Top rim
    D.roundRect(g, -tw - 4, -hh - 5, (tw + 4) * 2, 11 * sc, 5, '#ffffff', 3.5);

    // Soggy noodle overflow drooping over rim
    if (s.state === 'soggy') {
      g.strokeStyle = '#e9d8a6'; g.lineWidth = 5 * sc; g.lineCap = 'round';
      for (let k = -2; k <= 2; k++) {
        g.beginPath();
        g.moveTo(k * 10 * sc, -hh);
        g.quadraticCurveTo(k * 13 * sc, -hh + 14 * sc, k * 11 * sc + 3, -hh + 26 * sc);
        g.stroke();
      }
    }

    // Foil lid (sealed or popping off)
    g.save();
    g.translate(0, -hh - 4 + s.lidY);
    g.rotate(s.lidRot);
    D.roundRect(g, -tw, -6 * sc, tw * 2, 9 * sc, 4, yellow, 3);
    g.restore();
    g.restore();

    // Circular timer dial below cup
    const dy = 502, dr = count === 3 ? 37 : 32;
    const startA = -Math.PI / 2;
    const zoneStart = startA + (this.TARGET - half) * Math.PI * 2;
    const zoneEnd = startA + (this.TARGET + half) * Math.PI * 2;
    const progA = startA + Math.min(1, s.p) * Math.PI * 2;

    // Dial base
    D.blob(g, s.x, dy, dr + 3, dr + 3, '#fff9eb', { lw: 4 });
    // Green 3:00 target wedge
    g.beginPath(); g.moveTo(s.x, dy); g.arc(s.x, dy, dr - 1, zoneStart, zoneEnd); g.closePath();
    g.fillStyle = inZone ? '#2ec46d' : '#7bd389'; g.fill();
    // Red overflow wedge past zone
    g.beginPath(); g.moveTo(s.x, dy); g.arc(s.x, dy, dr - 1, zoneEnd, startA + Math.PI * 2); g.closePath();
    g.fillStyle = 'rgba(255,77,109,0.32)'; g.fill();

    // Progress arc ring
    g.strokeStyle = s.p > this.TARGET + half ? '#ff4d6d' : inZone ? '#1ea858' : '#ff9f1c';
    g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.arc(s.x, dy, dr - 6, startA, progA); g.stroke();

    // Clock hand needle
    g.strokeStyle = D.INK; g.lineWidth = 3.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(s.x, dy);
    g.lineTo(s.x + Math.cos(progA) * (dr - 9), dy + Math.sin(progA) * (dr - 9));
    g.stroke();

    // Inner dial badge with live mm:ss readout (hits 3:00 at TARGET)
    D.blob(g, s.x, dy, dr * 0.56, dr * 0.56, inZone ? '#fff7a8' : '#ffffff', { lw: 2.5 });
    const secs = Math.round((s.p / this.TARGET) * 180);
    const mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, '0');
    D.text(g, `${mm}:${ss}`, s.x, dy + 1, {
      size: count === 3 ? 13 : 11,
      color: s.p > this.TARGET + half ? '#e63946' : inZone ? '#1b8a4b' : D.INK,
      stroke: null,
    });
  },

  draw(g, api) {
    this.drawScene(g, api);
    // Rising steam wisps
    for (const st of this.steam) {
      g.save();
      g.globalAlpha = api.clamp(st.life / st.maxLife, 0, 1) * 0.65;
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(st.x, st.y, st.r, 0, 7); g.fill();
      g.restore();
    }
    for (const s of this.slots) this.drawCupAndDial(g, s, api);
  },
});
