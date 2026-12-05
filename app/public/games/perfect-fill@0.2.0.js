// Perfect Fill 0.2.0: reference external GameModule for the game MCP (contracts/game-context.ts).
// Dependency-free ESM, plain canvas. The browser host imports this file from /games/perfect-fill@0.2.0.js;
// the server imports the same file and registers `replay` (pure, no DOM) to verify claimed scores.
//
// Mechanic: water rises and falls in the bottle (triangle wave). One tap stops it.
// Score: 100 - 2.5 x percent error between the stopped volume and the target volume, clamped 0-100.
// The score depends only on (templateParams, difficulty, inputs). The seed drives cosmetics (bubbles,
// surface wobble) so the server can replay with any seed and validate_package agrees with real plays.

export const descriptor = {
  id: 'perfect-fill',
  version: '0.2.0',
  mechanic: 'Tap to stop the water at the target line',
  inputs: ['tap'],
  scoring: '100 - 2.5 x percent error between the stopped volume and the target volume',
  deterministic: true,
}

const TAG = `${descriptor.id}@${descriptor.version}`
const RISE_MS = { easy: 6000, medium: 5000, hard: 4000 } // empty -> full
const PROGRESS_EVERY_MS = 500 // 2 per second, contract max is 4

// ---------- Pure game rules (shared by mount and replay) ----------

export function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const clampScore = (n) => Math.max(0, Math.min(100, Math.round(Number.isFinite(n) ? n : 0)))

/** Rules derived from gameConfig. Pure. */
export function rules(gameConfig) {
  const p = (gameConfig && gameConfig.templateParams) || {}
  const label = String(p.targetLabel || '')
  const parsed = /([\d.]+)/.exec(label)
  const targetValue = num(p.targetValue, parsed ? Number(parsed[1]) : 500)
  const unitMatch = /[\d.]+\s*([a-zA-Z]+)/.exec(label)
  return {
    riseMs: RISE_MS[gameConfig && gameConfig.difficulty] || RISE_MS.medium,
    targetPct: Math.max(20, Math.min(90, num(p.targetPct, 75))),
    targetValue,
    unit: typeof p.unit === 'string' ? p.unit : unitMatch ? unitMatch[1] : 'ml',
  }
}

/** Fill level 0-100 (% of bottle) at t ms after game.started. */
export function fillAt(t, r) {
  const x = Math.max(0, t) / (2 * r.riseMs)
  const p = x - Math.floor(x)
  return (p < 0.5 ? p * 2 : 2 - p * 2) * 100
}

/** Score a stop at t ms. */
export function scoreAt(t, r) {
  const pct = fillAt(t, r)
  const stopValue = Math.round((pct / r.targetPct) * r.targetValue)
  const errorPct = (Math.abs(stopValue - r.targetValue) / r.targetValue) * 100
  return {
    score: clampScore(100 - errorPct * 2.5),
    metrics: { stopValue, targetValue: r.targetValue, errorPct: Math.round(errorPct * 100) / 100 },
  }
}

/** Helper for tests and scripts: ms after start at which the first rise reaches `pct` (default: the target). */
export function tapTimeForPct(gameConfig, pct) {
  const r = rules(gameConfig)
  return Math.round(((pct == null ? r.targetPct : pct) / 100) * r.riseMs)
}

/**
 * Pure server replay: no DOM, no timers, no Math.random.
 * session: { seed, pkg }   ended: { inputs, durationMs }
 */
export function replay(session, ended) {
  const r = rules(session && session.pkg && session.pkg.gameConfig)
  const limit = num(ended && ended.durationMs, Infinity)
  const inputs = (ended && Array.isArray(ended.inputs) ? ended.inputs : [])
  const stop = inputs.find((i) => i && (i.kind === 'tap' || i.kind === 'down') && Number.isFinite(i.t) && i.t >= 0 && i.t <= limit + 50)
  if (!stop) return { score: 0 }
  return { score: scoreAt(stop.t, r).score }
}

// ---------- Browser module ----------

export function mount(el, emit) {
  const root = document.createElement('div')
  root.style.cssText = 'position:absolute;inset:0;overflow:hidden;touch-action:manipulation;user-select:none'
  root.dataset.gameModule = TAG
  root.dataset.phase = 'idle'
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'display:block;width:100%;height:100%;cursor:pointer'
  root.appendChild(canvas)
  el.appendChild(root)
  const g = canvas.getContext('2d')
  console.info(`[${TAG}] external module mounted`)

  let session = null, r = null, bubbles = []
  let seq = 0, started = false, paused = false, ended = false, destroyed = false
  let startAt = 0, pausedAt = 0, pausedTotal = 0, lastProgress = -Infinity
  let inputs = [], level = 0, hint = null, hintTimer = 0, raf = 0, result = null
  const mountedAt = performance.now()

  const elapsed = () => (started ? Math.max(0, (paused ? pausedAt : performance.now()) - startAt - pausedTotal) : 0)
  const durationMs = () => ((session && session.pkg.gameConfig.durationSeconds) || 20) * 1000
  const volume = (pct) => Math.round((pct / r.targetPct) * r.targetValue)

  function fire(type, payload) {
    if (!session || destroyed) return
    emit({ v: 1, type, playId: session.playId, seq: seq++, t: Math.round(elapsed()), payload })
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.max(1, root.clientWidth), h = Math.max(1, root.clientHeight)
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    draw()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(root)

  function draw() {
    if (!g || !session) return
    const w = root.clientWidth || 1, h = root.clientHeight || 1
    const pkg = session.pkg, cfg = pkg.gameConfig
    const accent = (cfg.theme && cfg.theme.accentColor) || '#ee4d2d'
    const bg = g.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, '#0f172a')
    bg.addColorStop(1, '#1e3a8a')
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)

    // Header
    g.fillStyle = '#fff'
    g.textAlign = 'center'
    g.font = `800 ${Math.round(w * 0.075)}px system-ui, sans-serif`
    g.fillText(cfg.cueText || `Stop at ${cfg.templateParams.targetLabel}`, w / 2, h * 0.12)
    g.font = `600 ${Math.round(w * 0.04)}px system-ui, sans-serif`
    g.fillStyle = 'rgba(255,255,255,0.7)'
    g.fillText(pkg.productName || 'Perfect Fill', w / 2, h * 0.17)

    // Bottle
    const bw = w * 0.42, bh = h * 0.55, bx = (w - bw) / 2, by = h * 0.24
    g.save()
    roundRect(bx, by, bw, bh, bw * 0.18)
    g.clip()
    g.fillStyle = 'rgba(255,255,255,0.08)'
    g.fillRect(bx, by, bw, bh)
    const surface = by + bh * (1 - level / 100)
    const wobble = started && !ended && !paused ? 3 : 1
    const now = performance.now() / 1000
    g.fillStyle = accent
    g.beginPath()
    g.moveTo(bx, by + bh)
    for (let i = 0; i <= 20; i++) {
      const x = bx + (bw * i) / 20
      g.lineTo(x, surface + Math.sin(now * 4 + i * 0.7 + bubbles.phase) * wobble)
    }
    g.lineTo(bx + bw, by + bh)
    g.closePath()
    g.fill()
    g.fillStyle = 'rgba(255,255,255,0.35)'
    for (const b of bubbles) {
      const y = by + bh - ((now * b.speed + b.off) % 1) * (by + bh - surface)
      if (y > surface) { g.beginPath(); g.arc(bx + b.x * bw, y, b.r, 0, Math.PI * 2); g.fill() }
    }
    g.restore()
    g.strokeStyle = 'rgba(255,255,255,0.85)'
    g.lineWidth = 3
    roundRect(bx, by, bw, bh, bw * 0.18)
    g.stroke()

    // Target line
    const ty = by + bh * (1 - r.targetPct / 100)
    g.setLineDash([8, 6])
    g.strokeStyle = '#facc15'
    g.lineWidth = 2
    g.beginPath(); g.moveTo(bx - 14, ty); g.lineTo(bx + bw + 14, ty); g.stroke()
    g.setLineDash([])
    g.fillStyle = '#facc15'
    g.textAlign = 'left'
    g.font = `700 ${Math.round(w * 0.04)}px system-ui, sans-serif`
    g.fillText(cfg.templateParams.targetLabel || `${r.targetValue}${r.unit}`, bx + bw + 4, ty - 6)

    // Footer
    g.textAlign = 'center'
    g.fillStyle = '#fff'
    g.font = `800 ${Math.round(w * 0.065)}px system-ui, sans-serif`
    const vol = `${volume(level)}${r.unit}`
    let foot = 'Get ready'
    if (started && !ended) foot = paused ? 'Paused' : vol
    if (ended) foot = result ? `Stopped at ${result.metrics.stopValue}${r.unit}` : "Time's up"
    g.fillText(foot, w / 2, h * 0.86)
    g.font = `600 ${Math.round(w * 0.04)}px system-ui, sans-serif`
    g.fillStyle = 'rgba(255,255,255,0.7)'
    if (started && !ended) g.fillText(`Tap to stop  |  ${Math.ceil((durationMs() - elapsed()) / 1000)}s`, w / 2, h * 0.91)
    if (hint) {
      g.fillStyle = 'rgba(0,0,0,0.6)'
      g.fillRect(w * 0.1, h * 0.195, w * 0.8, h * 0.04)
      g.fillStyle = '#fff'
      g.fillText(hint, w / 2, h * 0.222)
    }
  }

  function roundRect(x, y, w, h, rad) {
    g.beginPath()
    g.moveTo(x + rad, y)
    g.arcTo(x + w, y, x + w, y + h, rad)
    g.arcTo(x + w, y + h, x, y + h, rad)
    g.arcTo(x, y + h, x, y, rad)
    g.arcTo(x, y, x + w, y, rad)
    g.closePath()
  }

  function finish(outcome, t) {
    if (ended) return
    ended = true
    cancelAnimationFrame(raf)
    root.dataset.phase = 'ended'
    result = t == null ? null : scoreAt(t, r)
    if (result) level = fillAt(t, r)
    draw()
    fire('game.ended', {
      outcome,
      score: result ? result.score : 0,
      metrics: result ? result.metrics : { errorPct: 100 },
      inputs: inputs.slice(),
      durationMs: Math.round(Math.min(t == null ? elapsed() : t, durationMs())),
    })
  }

  function onPointer(ev) {
    if (!started || paused || ended || !session) return
    ev.preventDefault()
    const rect = canvas.getBoundingClientRect()
    const t = Math.round(elapsed())
    inputs.push({ t, kind: 'tap', x: Math.round(((ev.clientX - rect.left) / rect.width) * 1000) / 1000, y: Math.round(((ev.clientY - rect.top) / rect.height) * 1000) / 1000 })
    finish('completed', t) // score from the logged t, exactly what replay() sees
  }
  canvas.addEventListener('pointerdown', onPointer)

  function frame() {
    if (destroyed || ended || paused || !session) return
    if (started) {
      const ms = elapsed()
      level = fillAt(ms, r)
      root.dataset.fill = String(Math.round(level))
      if (ms - lastProgress >= PROGRESS_EVERY_MS) {
        lastProgress = ms
        fire('game.progress', { checkpoint: 'fill', value: volume(level), label: `${volume(level)}${r.unit}` })
      }
      if (ms >= durationMs()) return finish('timeout', null)
    } else {
      level = fillAt((performance.now() - mountedAt) / 2, r) * 0.6 // attract loop, cosmetic only
    }
    draw()
    raf = requestAnimationFrame(frame)
  }

  function init(s) {
    cancelAnimationFrame(raf)
    session = s
    r = rules(s.pkg.gameConfig)
    const rand = mulberry32(s.seed)
    bubbles = Array.from({ length: 14 }, () => ({ x: 0.1 + rand() * 0.8, r: 2 + rand() * 4, speed: 0.15 + rand() * 0.3, off: rand() }))
    bubbles.phase = rand() * Math.PI * 2
    seq = 0
    started = paused = ended = false
    pausedTotal = 0
    lastProgress = -Infinity
    inputs = []
    result = null
    hint = null
    level = 0
    root.dataset.phase = 'ready'
    root.dataset.playId = s.playId
    fire('game.ready', { template: descriptor.id, templateVersion: descriptor.version })
    resize()
    raf = requestAnimationFrame(frame)
  }

  function send(cmd) {
    if (destroyed || !cmd || cmd.v !== 1) return
    switch (cmd.type) {
      case 'host.init':
      case 'host.reset':
        return init(cmd.session)
      case 'host.start':
        if (!session || started || ended) return
        started = true
        paused = false
        startAt = performance.now()
        pausedTotal = 0
        root.dataset.phase = 'playing'
        fire('game.started', {})
        cancelAnimationFrame(raf)
        raf = requestAnimationFrame(frame)
        return
      case 'host.pause':
        if (paused || ended) return
        paused = true
        pausedAt = performance.now()
        cancelAnimationFrame(raf)
        if (started) fire('game.paused', { reason: 'host' })
        draw()
        return
      case 'host.resume':
        if (!paused || ended) return
        paused = false
        if (started) {
          pausedTotal += performance.now() - pausedAt
          fire('game.resumed', {})
        }
        raf = requestAnimationFrame(frame)
        return
      case 'host.hint':
        hint = cmd.hint && cmd.hint.label
        clearTimeout(hintTimer)
        hintTimer = setTimeout(() => { hint = null; draw() }, 3000)
        draw()
        return
      case 'host.destroy':
        destroyed = true
        cancelAnimationFrame(raf)
        clearTimeout(hintTimer)
        ro.disconnect()
        canvas.removeEventListener('pointerdown', onPointer)
        root.remove()
        return
    }
  }

  return { send }
}

export const gameModule = { descriptor, mount, replay }
export default gameModule
