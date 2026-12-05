// Bottle Pass: thirsty marathon runners jog by under a scorching sun. Flick the matching insulated bottle to refresh them!
PG.start({
  meta: { title: 'Bottle Pass', howTo: 'Flick the right bottle to thirsty runners!', target: 380, music: 'bouncy' },

  init(api) {
    const P = api.product;
    this.colors = (P.variants && P.variants.length ? P.variants.map(v => v.color) : [P.color, '#ff6f59', '#222222']).slice(0, 3);
    this.bodyColors = ['#ffb703', '#ff8fab', '#a66cff', '#7bd389', '#fb8500'];
    this.lanes = [{ y: 262, s: 0.72 }, { y: 350, s: 0.84 }, { y: 442, s: 0.96 }];
    this.runners = [];
    this.bottles = [];
    this.frost = [];
    this.spawnT = 0.2;
    this.combo = 0;
    this.hold = null;
    for (let i = 0; i < 4; i++) this.spawn(api, api.rand(55, 305), i % 3);
    this.nextColor = this.pickColor(api);
  },

  spawn(api, x, laneIdx) {
    const lane = laneIdx !== undefined ? this.lanes[laneIdx] : api.pick(this.lanes);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const color = api.pick(this.colors);
    this.runners.push({
      x: x ?? (dir > 0 ? -36 : 396), y: lane.y, s: lane.s, dir,
      speed: api.rand(36, 52), want: color, body: api.pick(this.bodyColors),
      thirst: 1, served: false, ko: false, koT: 0,
      mood: 'neutral', moodT: 0, off: api.rand(10), bib: Math.floor(api.rand(10, 99)),
    });
    this.runners.sort((a, b) => a.y - b.y);
  },

  pickColor(api) {
    const need = this.runners.filter(r => !r.served && !r.ko && r.x > 24 && r.x < 336);
    if (need.length) {
      need.sort((a, b) => a.thirst - b.thirst);
      return Math.random() < 0.7 ? need[0].want : api.pick(need).want;
    }
    return api.pick(this.colors);
  },

  addFrost(x, y, n, api) {
    for (let i = 0; i < n; i++) {
      const a = api.rand(Math.PI * 2), sp = api.rand(45, 165);
      this.frost.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, r: api.rand(4, 8), life: api.rand(0.45, 0.85), rot: api.rand(6) });
    }
  },

  update(dt, api) {
    const speedUp = 1 + api.stage * 0.35 + api.pace * 0.2;
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.runners.length < 5 + api.stage * 2) {
      this.spawn(api);
      this.spawnT = Math.max(0.55, 1.45 - api.stage * 0.38);
    }

    const drain = 0.095 + api.stage * 0.03;
    for (const r of this.runners) {
      if (r.ko) {
        r.koT -= dt;
        continue;
      }
      r.x += r.dir * r.speed * speedUp * (r.served ? 1.65 : 1) * dt;
      if (r.moodT > 0) {
        r.moodT -= dt;
        if (r.moodT <= 0 && !r.served) r.mood = r.thirst < 0.35 ? 'wet' : 'neutral';
      }
      if (!r.served && r.x > 18 && r.x < 342) {
        r.thirst = Math.max(0, r.thirst - drain * dt);
        if (r.thirst < 0.35 && r.moodT <= 0) r.mood = 'wet';
        if (r.thirst <= 0) {
          r.ko = true; r.koT = 1.05; r.mood = 'ko'; this.combo = 0;
          api.addScore(-15, r.x, r.y - 50 * r.s);
          api.sfx('miss'); api.fx.shake(5);
        }
      }
    }
    this.runners = this.runners.filter(r => (!r.ko || r.koT > 0) && r.x > -70 && r.x < 430);

    for (const b of this.bottles) {
      b.vy += 940 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.spin * dt;
      b.s = Math.max(0.56, 1 - (570 - b.y) / 860);
      if (b.done) continue;
      for (let i = this.runners.length - 1; i >= 0; i--) {
        const r = this.runners[i];
        if (r.served || r.ko) continue;
        const cx = r.x, cy = r.y - 44 * r.s;
        if (b.vy > -320 && Math.abs(b.x - cx) < 34 * r.s + 12 && Math.abs(b.y - cy) < 42 * r.s + 12) {
          b.done = true;
          if (b.color === r.want) {
            r.served = true; r.mood = 'happy'; r.thirst = 1; this.combo++;
            const pts = 45 + Math.min(this.combo, 5) * 10;
            api.addScore(pts, cx, cy - 34);
            api.sfx('good'); api.fx.burst(cx, cy, '#a8f9ff', 14); api.fx.burst(cx, cy, b.color, 8);
            this.addFrost(cx, cy - 10, 10, api);
            b.dead = true;
            if (this.combo >= 3) api.fx.pop(cx, cy - 66, `ICE x${this.combo}!`, '#2ab7a9');
          } else {
            r.mood = 'shock'; r.moodT = 0.85; this.combo = 0;
            api.addScore(-10, cx, cy - 30); api.sfx('boing'); api.fx.shake(5);
            b.vy = -240; b.vx = -b.vx * 0.45; b.spin = -b.spin * 1.6;
          }
          break;
        }
      }
      if (!b.done && b.y > 700) { b.done = true; this.combo = 0; }
    }
    this.bottles = this.bottles.filter(b => !b.dead && b.y < 760);

    for (let i = this.frost.length - 1; i >= 0; i--) {
      const f = this.frost[i];
      f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 120 * dt; f.rot += 3 * dt;
      if (f.life <= 0) this.frost.splice(i, 1);
    }
  },

  onDown(x, y, api) {
    this.hold = { x, y, direct: y <= 455 };
    api.sfx('tap');
  },

  onMove(x, y) {
    if (!this.hold) return;
    this.hold.x = x;
    this.hold.y = this.hold.direct ? y : Math.max(455, y);
  },

  onUp(x, y, f, api) {
    if (!this.hold) return;
    const direct = this.hold.direct;
    this.hold = null;
    let vx = f.vx, vy = f.vy;
    if (direct || vy > -240) {
      // Tap or gentle toss: lob cleanly toward the target point
      const ty = Math.min(430, Math.max(190, y));
      const tFlight = 0.42 + (555 - ty) / 950;
      vx = (x - 180) / tFlight;
      vy = (ty - 555 - 0.5 * 940 * tFlight * tFlight) / tFlight;
    }
    vy = api.clamp(vy, -1450, -640);
    vx = api.clamp(vx, -680, 680);
    this.bottles.push({ x: 180, y: 558, vx, vy, rot: 0, spin: vx / 170, color: this.nextColor, s: 1 });
    api.sfx('whoosh');
    this.nextColor = this.pickColor(api);
  },

  drawBottle(g, x, y, { color, accent = '#ffffff', s = 1, rot = 0, frost = false, t = 0 }, D) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.scale(s, s);
    // carrying loop on cap
    g.lineWidth = 3.5; g.strokeStyle = D.INK;
    g.beginPath(); g.arc(0, -30, 6.5, Math.PI, Math.PI * 2); g.stroke();
    // insulated bottle body
    D.roundRect(g, -13, -15, 26, 42, 9, color, 3.5);
    // matte shade on right side
    g.fillStyle = D.shade(color, -0.18);
    g.beginPath(); g.roundRect(4, -13, 7, 38, [0, 7, 7, 0]); g.fill();
    // glossy highlight on left side
    g.fillStyle = 'rgba(255,255,255,0.42)';
    g.beginPath(); g.roundRect(-9, -10, 5, 30, 3); g.fill();
    // neck collar + white accent cap
    D.roundRect(g, -10, -20, 20, 6, 2, '#d9f2f7', 2.8);
    D.roundRect(g, -11, -30, 22, 11, 4, accent, 3.2);
    // ice-cold wave emblem on body
    g.strokeStyle = accent; g.lineWidth = 2.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-6, 6); g.quadraticCurveTo(-2, 2, 2, 6); g.quadraticCurveTo(6, 10, 8, 6); g.stroke();
    // frosty sparkles
    if (frost) {
      const sp = 0.75 + Math.sin(t * 7) * 0.25;
      g.fillStyle = '#e0fbff'; g.strokeStyle = '#3ec1d3'; g.lineWidth = 1.5;
      for (const [sx, sy, sr] of [[-20, -14, 5 * sp], [20, 2, 4.5 * sp], [-17, 16, 3.5 * sp]]) {
        g.beginPath();
        g.moveTo(sx, sy - sr); g.lineTo(sx + sr * 0.35, sy - sr * 0.35);
        g.lineTo(sx + sr, sy); g.lineTo(sx + sr * 0.35, sy + sr * 0.35);
        g.lineTo(sx, sy + sr); g.lineTo(sx - sr * 0.35, sy + sr * 0.35);
        g.lineTo(sx - sr, sy); g.lineTo(sx - sr * 0.35, sy - sr * 0.35);
        g.closePath(); g.fill(); g.stroke();
      }
    }
    g.restore();
  },

  drawCooler(g, D, t) {
    // cooler shadow
    g.fillStyle = 'rgba(27,27,47,0.22)';
    g.beginPath(); g.ellipse(180, 622, 108, 16, 0, 0, Math.PI * 2); g.fill();
    // open cooler lid behind
    D.roundRect(g, 92, 526, 176, 26, 10, '#f4f8fb', 3.5);
    // ice cubes peeking out
    for (const [ix, iy, r] of [[118, 546, -0.2], [142, 542, 0.15], [218, 543, -0.15], [242, 547, 0.22]]) {
      g.save(); g.translate(ix, iy); g.rotate(r);
      D.roundRect(g, -11, -10, 22, 18, 4, '#c8f5ff', 2.5);
      g.restore();
    }
    // cooler main body
    D.roundRect(g, 84, 554, 192, 66, 14, '#219ebc', 4);
    D.roundRect(g, 84, 554, 192, 14, [12, 12, 4, 4], '#ffffff', 3.5);
    // side handles
    D.roundRect(g, 72, 570, 14, 22, 5, '#e0fbff', 3);
    D.roundRect(g, 274, 570, 14, 22, 5, '#e0fbff', 3);
    // front label badge
    D.roundRect(g, 132, 586, 96, 24, 8, '#023047', 2.5);
    D.text(g, 'ICE COLD', 180, 599, { size: 13, color: '#a8f9ff', stroke: null });
    // faint frost wisp rising
    g.fillStyle = 'rgba(224,251,255,0.45)';
    for (let i = 0; i < 3; i++) {
      const wx = 135 + i * 45 + Math.sin(t * 2.5 + i) * 6;
      const wy = 538 - ((t * 18 + i * 14) % 24);
      g.beginPath(); g.arc(wx, wy, 5, 0, Math.PI * 2); g.fill();
    }
  },

  drawScene(g, api, D) {
    // scorching sunny sky
    D.bg(g, '#5cc8ff', '#ffe599');
    // heat glow around sun
    g.fillStyle = 'rgba(255,210,63,0.22)';
    g.beginPath(); g.arc(304, 108, 56 + Math.sin(api.t * 4) * 4, 0, Math.PI * 2); g.fill();
    D.sun(g, 304, 108, 0.92, api.t);
    D.cloud(g, 72 + Math.sin(api.t * 0.4) * 8, 104, 0.78, '#fffaf0');

    // distant mountains & hiking hills
    g.fillStyle = '#74c69d'; g.strokeStyle = D.INK; g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(-10, 210); g.quadraticCurveTo(80, 128, 178, 196); g.quadraticCurveTo(265, 142, 370, 206); g.lineTo(370, 230); g.lineTo(-10, 230); g.closePath(); g.fill(); g.stroke();
    // pine trees along ridge
    for (const [tx, ty, ts] of [[34, 186, 0.9], [66, 178, 0.75], [228, 184, 0.85], [326, 186, 0.95]]) {
      g.fillStyle = '#40916c'; g.beginPath();
      g.moveTo(tx, ty - 28 * ts); g.lineTo(tx - 13 * ts, ty); g.lineTo(tx + 13 * ts, ty); g.closePath();
      g.fill(); g.lineWidth = 2.5; g.stroke();
    }

    // marathon trail / hiking route
    g.fillStyle = '#95d5b2'; g.fillRect(0, 198, 360, 442);
    g.fillStyle = '#f4c095'; g.fillRect(0, 212, 360, 266);
    g.strokeStyle = D.INK; g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(0, 212); g.lineTo(360, 212); g.moveTo(0, 478); g.lineTo(360, 478); g.stroke();
    // lane dividers & dashed marathon markings
    g.fillStyle = '#e6aa7c';
    for (const l of this.lanes) g.fillRect(0, l.y + 4, 360, 5);
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (let x = 14; x < 360; x += 48) {
      g.fillRect(x, 304, 24, 4);
      g.fillRect(x, 396, 24, 4);
    }
    // marathon km marker post
    D.roundRect(g, 16, 174, 46, 24, 6, '#ffffff', 3);
    D.text(g, '10KM', 39, 187, { size: 12, color: '#ee4d2d', stroke: null });
    g.fillStyle = '#8d5524'; g.fillRect(36, 198, 6, 16);
    // bunting flags along trail top
    const flags = ['#2ab7a9', '#ff6f59', '#ffd23f', '#ffffff'];
    for (let i = 0; i < 8; i++) {
      const fx = 80 + i * 34;
      g.fillStyle = flags[i % flags.length]; g.strokeStyle = D.INK; g.lineWidth = 2;
      g.beginPath(); g.moveTo(fx, 196); g.lineTo(fx + 18, 196); g.lineTo(fx + 9, 210); g.closePath(); g.fill(); g.stroke();
    }
  },

  drawRunner(g, r, api, D, P) {
    g.save();
    if (r.ko) {
      // dramatic collapse onto the trail
      g.translate(r.x, r.y);
      g.rotate(r.dir * 1.35);
      D.bean(g, 0, 0, { color: r.body, s: r.s, t: api.t + r.off, walk: 0, facing: r.dir, mood: 'ko', squash: 0.35 });
      g.restore();
      // dizzy stars above collapsed runner
      for (let i = 0; i < 3; i++) {
        const a = api.t * 6 + i * 2.1;
        D.blob(g, r.x + Math.cos(a) * 16 * r.s, r.y - 26 * r.s + Math.sin(a) * 5 * r.s, 4, 4, '#ffd23f', { lw: 2 });
      }
      return;
    }

    D.bean(g, r.x, r.y, {
      color: r.body, s: r.s, t: api.t * (r.served ? 1.5 : 1) + r.off,
      walk: 1, facing: r.dir, mood: r.mood,
      hat: (gg, hx, hy, s) => {
        // sporty sweatband
        D.roundRect(gg, hx - 16 * s, hy + 8 * s, 32 * s, 7 * s, 3 * s, '#ffffff', 2.5 * s);
      },
    });
    // runner bib number
    D.roundRect(g, r.x - 10 * r.s, r.y - 31 * r.s, 20 * r.s, 14 * r.s, 3 * r.s, '#ffffff', 2 * r.s);
    D.text(g, String(r.bib), r.x, r.y - 24 * r.s, { size: 9 * r.s, color: D.INK, stroke: null });

    if (r.served) {
      // holding their refreshed bottle!
      this.drawBottle(g, r.x + r.dir * 20 * r.s, r.y - 36 * r.s, { color: r.want, accent: P.accent, s: 0.45 * r.s, rot: r.dir * 0.35 }, D);
    } else {
      // thought bubble with desired bottle colour + draining thirst bar
      const bx = r.x + r.dir * 12 * r.s, by = r.y - 109 * r.s;
      D.blob(g, r.x + r.dir * 5 * r.s, r.y - 86 * r.s, 3.2 * r.s, 3.2 * r.s, '#ffffff', { lw: 2 });
      D.blob(g, bx, by, 20 * r.s, 19 * r.s, '#ffffff', { lw: 3 * r.s });
      this.drawBottle(g, bx, by + 1 * r.s, { color: r.want, accent: P.accent, s: 0.42 * r.s }, D);
      // thirst bar
      const bw = 38 * r.s, bh = 7 * r.s;
      const tx = r.x - bw / 2, ty = r.y - 82 * r.s;
      D.roundRect(g, tx, ty, bw, bh, 3.5 * r.s, '#1b1b2f', 0);
      const fillCol = r.thirst > 0.5 ? '#3ec1d3' : r.thirst > 0.25 ? '#ffd23f' : '#ff4d6d';
      if (r.thirst > 0.02) D.roundRect(g, tx + 1.5, ty + 1.5, (bw - 3) * r.thirst, bh - 3, 2.5 * r.s, fillCol, 0);
    }
    g.restore();
  },

  draw(g, api) {
    const D = api.draw, P = api.product;
    this.drawScene(g, api, D);

    // runners back to front
    for (const r of this.runners) this.drawRunner(g, r, api, D, P);

    // cooler + ready bottle
    this.drawCooler(g, D, api.t);
    const bx = this.hold && !this.hold.direct ? api.clamp(this.hold.x, 85, 275) : 180;
    const by = this.hold && !this.hold.direct ? api.clamp(this.hold.y, 490, 565) : 534 + Math.sin(api.t * 5) * 3.5;
    this.drawBottle(g, bx, by, { color: this.nextColor, accent: P.accent, s: 1.48, frost: true, t: api.t }, D);
    D.text(g, 'FLICK UP!', 180, 628, { size: 15, color: '#ffffff' });

    // flying bottles
    for (const b of this.bottles) {
      this.drawBottle(g, b.x, b.y, { color: b.color, accent: P.accent, s: 1.25 * b.s, rot: b.rot, frost: true, t: api.t }, D);
    }

    // frost crystal particles
    for (const f of this.frost) {
      g.save();
      g.globalAlpha = api.clamp(f.life * 1.8, 0, 1);
      g.translate(f.x, f.y); g.rotate(f.rot);
      g.strokeStyle = '#ffffff'; g.lineWidth = 2.5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-f.r, 0); g.lineTo(f.r, 0); g.moveTo(0, -f.r); g.lineTo(0, f.r); g.stroke();
      g.restore();
    }
    g.globalAlpha = 1;
  },
});
