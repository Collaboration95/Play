const FALLBACK_IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" rx="14" fill="#e0f2fe"/><text x="60" y="66" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#0369a1">PRODUCT</text></svg>',
)

const STEP_NAMES = ['', 'Product & Goal', 'Create with AI', 'Customise', 'Generating...', 'Ready!']
const TEMPLATE_OPTIONS = [
  { id: 'perfect-fill', title: 'Perfect Fill' },
  { id: 'cap-toss', title: 'Cap Toss' },
  { id: 'case-match', title: 'Case Match' },
]

const state = {
  view: 'studio',
  step: 1,
  health: null,
  products: [],
  pickerOpen: false,
  selectedProductId: 'bottle-001',
  sellerGoal: 'Help shoppers discover its 750ml capacity.',
  userPrompt: '',
  sessionId: null,
  suggestion: null,
  editingPrompt: false,
  manualTemplate: '',
  customDuration: 20,
  customDifficulty: 'easy',
  rewardEnabled: true,
  rewardValue: 5,
  rewardQuantity: 100,
  rewardMinScore: 80,
  generation: null,
  publishedPkg: null,
  feed: [],
  busy: false,
  errorMsg: '',
  logs: [],
  game: { running: false, level: 0, pos: 15, dir: 1, timer: 20, score: null, round: 1, hits: 0, raf: 0, tick: 0 },
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]))
}

function currentProduct() {
  return state.products.find(p => p.productId === state.selectedProductId) || state.products[0]
}

async function apiCall(method, path, body) {
  const started = performance.now()
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json()
  state.logs.unshift({
    id: crypto.randomUUID(),
    method, path, status: res.status,
    ms: Math.round((performance.now() - started) * 10) / 10,
    request: body ?? null, response: data,
  })
  if (state.logs.length > 25) state.logs.pop()
  renderLogs()
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
  return data
}

function syncConfigFromSuggestion(suggestion) {
  const cfg = suggestion?.draft?.gameConfig
  if (!cfg) return
  state.customDuration = cfg.durationSeconds || 20
  state.customDifficulty = cfg.difficulty || 'easy'
  if (suggestion.gameTemplate) state.manualTemplate = suggestion.gameTemplate
}

async function runSuggest() {
  if (state.busy) return
  state.busy = true
  state.errorMsg = ''
  renderAll()
  try {
    const payload = { productId: state.selectedProductId, sellerGoal: state.sellerGoal }
    if (state.userPrompt.trim()) payload.userPrompt = state.userPrompt.trim()
    const data = await apiCall('POST', '/api/seller/suggest', payload)
    state.sessionId = data.sessionId
    state.suggestion = data
    state.generation = null
    state.publishedPkg = null
    state.editingPrompt = false
    state.manualTemplate = data.gameTemplate || ''
    syncConfigFromSuggestion(data)
    state.step = 2
  } catch (err) {
    state.errorMsg = err.message
  } finally {
    state.busy = false
    renderAll()
  }
}

async function runRefine(payload) {
  if (state.busy || !state.sessionId) return
  state.busy = true
  state.errorMsg = ''
  renderAll()
  try {
    const data = await apiCall('POST', '/api/seller/refine', { sessionId: state.sessionId, ...payload })
    state.suggestion = data
    state.editingPrompt = false
    syncConfigFromSuggestion(data)
  } catch (err) {
    state.errorMsg = err.message
  } finally {
    state.busy = false
    renderAll()
  }
}

async function runGenerate(extraOverrides = null) {
  if (state.busy || !state.sessionId) return
  state.busy = true
  state.errorMsg = ''
  state.step = 4
  renderAll()
  try {
    const reward = state.rewardEnabled
      ? { type: 'voucher', value: Number(state.rewardValue), quantity: Number(state.rewardQuantity), minScoreToWin: Number(state.rewardMinScore) }
      : { type: 'none' }
    const body = {
      sessionId: state.sessionId,
      productId: state.selectedProductId,
      durationSeconds: Number(state.customDuration),
      difficulty: state.customDifficulty,
      reward,
    }
    if (extraOverrides || (state.manualTemplate && !state.suggestion?.gameTemplate)) {
      body.overrides = { ...(extraOverrides || {}), ...(state.manualTemplate ? { gameTemplate: state.manualTemplate } : {}) }
    }
    state.generation = await apiCall('POST', '/api/seller/generate', body)
    state.publishedPkg = null
    resetGameState(state.generation.gamePackage)
  } catch (err) {
    state.errorMsg = err.message
  } finally {
    state.busy = false
    renderAll()
  }
}

async function runPublish() {
  const pkg = state.generation?.gamePackage
  if (state.busy || !state.sessionId || !pkg) return
  state.busy = true
  state.errorMsg = ''
  renderAll()
  try {
    state.publishedPkg = await apiCall('POST', '/api/seller/publish', { sessionId: state.sessionId, packageId: pkg.id })
    state.feed = await apiCall('GET', '/api/feed')
  } catch (err) {
    state.errorMsg = err.message
  } finally {
    state.busy = false
    renderAll()
  }
}

function stopGameLoop() {
  cancelAnimationFrame(state.game.raf)
  clearInterval(state.game.tick)
  state.game.running = false
}

function resetGameState(pkg) {
  stopGameLoop()
  state.game = {
    running: false, level: 18, pos: 15, dir: 1,
    timer: pkg?.gameConfig?.durationSeconds || 20,
    score: null, round: 1, hits: 0, raf: 0, tick: 0,
  }
}

function startMiniGame(pkg) {
  resetGameState(pkg)
  state.game.running = true
  const speed = pkg.gameConfig.difficulty === 'hard' ? 1.55 : pkg.gameConfig.difficulty === 'medium' ? 1.15 : 0.85
  state.game.tick = setInterval(() => {
    state.game.timer = Math.max(0, state.game.timer - 1)
    const el = document.getElementById('hud-timer')
    if (el) el.textContent = state.game.timer + 's'
    if (state.game.timer === 0) finishMiniGame(pkg, 0)
  }, 1000)
  const frame = () => {
    if (!state.game.running) return
    if (pkg.gameTemplate === 'perfect-fill') {
      state.game.level += 0.9 * speed * state.game.dir
      if (state.game.level >= 98) state.game.dir = -1
      if (state.game.level <= 8) state.game.dir = 1
      const fill = document.getElementById('bottle-fill')
      if (fill) fill.style.height = state.game.level.toFixed(1) + '%'
    } else {
      state.game.pos += 1.45 * speed * state.game.dir
      if (state.game.pos >= 90) state.game.dir = -1
      if (state.game.pos <= 10) state.game.dir = 1
      const target = document.getElementById('moving-target')
      if (target) target.style.left = state.game.pos.toFixed(1) + '%'
    }
    state.game.raf = requestAnimationFrame(frame)
  }
  state.game.raf = requestAnimationFrame(frame)
  renderPhone()
}

function finishMiniGame(pkg, score) {
  stopGameLoop()
  state.game.score = Math.max(0, Math.min(100, Math.round(score)))
  renderPhone()
}

function handleMiniGameTap(pkg) {
  if (!state.game.running) { startMiniGame(pkg); return }
  if (pkg.gameTemplate === 'perfect-fill') {
    const diff = Math.abs(state.game.level - 72)
    finishMiniGame(pkg, Math.max(0, 100 - diff * 2.6))
    return
  }
  const hit = state.game.pos >= 40 && state.game.pos <= 60
  if (hit) state.game.hits += 1
  const totalRounds = Number(pkg.gameConfig.templateParams.rounds || 3)
  if (state.game.round >= totalRounds) {
    finishMiniGame(pkg, (state.game.hits / totalRounds) * 100)
  } else {
    state.game.round += 1
    renderPhone()
  }
}

function renderStepper() {
  const el = document.getElementById('phone-stepper')
  if (state.view === 'feed') {
    el.innerHTML = `<span class="p-dot active">Buyer Playable Feed · ${state.feed.length} live card(s)</span>`
    return
  }
  el.innerHTML = [1, 2, 3, 4, 5].map(n => {
    const cls = n < state.step ? 'done' : n === state.step ? 'active' : ''
    const label = n < state.step ? '✓' : n === state.step ? `${n} ${STEP_NAMES[n]}` : String(n)
    return `${n > 1 ? '<span class="p-sep">→</span>' : ''}<span class="p-dot ${cls}">${esc(label)}</span>`
  }).join('')
}

function renderScreen1() {
  const p = currentProduct()
  if (!p) return '<div class="alert-box alert-warn">Loading shop products…</div>'
  const over = state.sellerGoal.length > 200
  const pickerHtml = state.pickerOpen ? `<div class="picker-list">${state.products.map(item => `
    <button type="button" class="picker-item ${item.productId === p.productId ? 'selected' : ''}" data-pick-product="${esc(item.productId)}">
      <img src="${esc(item.imageUrl)}" onerror="this.src='${FALLBACK_IMG}'" alt="${esc(item.productName)}" />
      <div><strong>${esc(item.productName)}</strong><div class="screen-sub">${esc(item.priceFormatted)} · ${esc(item.productFeatures.join(', '))}</div></div>
    </button>`).join('')}</div>` : ''
  return `
    <div><h1 class="screen-h1">What are you promoting?</h1><p class="screen-sub">Select a product and tell us your goal.</p></div>
    <div class="product-card">
      <span class="check-badge">✓</span>
      <img class="product-thumb" src="${esc(p.imageUrl)}" onerror="this.src='${FALLBACK_IMG}'" alt="${esc(p.productName)}" />
      <div class="product-meta">
        <h3>${esc(p.productName)}</h3>
        <div class="product-price">${esc(p.priceFormatted)}</div>
        <span class="shop-badge">${esc(p.shopBadge)}</span>
      </div>
    </div>
    <button type="button" class="outline-btn" id="btn-toggle-picker">${state.pickerOpen ? 'Hide product list' : '+ Choose another product'}</button>
    ${pickerHtml}
    <div>
      <label class="field-label" for="goal-input">What is your goal?</label>
      <div class="goal-box">
        <textarea id="goal-input" class="goal-input" maxlength="210" placeholder="Describe what shoppers should discover...">${esc(state.sellerGoal)}</textarea>
        <span id="char-count" class="char-count ${over ? 'over' : ''}">${state.sellerGoal.length}/200</span>
      </div>
    </div>
    <div class="chip-row">
      <button type="button" class="chip" data-goal="Help shoppers discover its 750ml capacity.">750ml capacity</button>
      <button type="button" class="chip" data-goal="Show off the curved brim and adjustable strap.">Cap fit</button>
      <button type="button" class="chip warn" data-goal-blocked="1">Test policy block</button>
    </div>
    ${state.userPrompt ? `<div class="alert-box alert-warn">Extra prompt queued: <strong>${esc(state.userPrompt)}</strong></div>` : ''}
    ${state.errorMsg ? `<div class="alert-box alert-err">${esc(state.errorMsg)}</div>` : ''}
    <button type="button" class="cta-btn" id="btn-continue" ${state.busy ? 'disabled' : ''}>${state.busy ? 'Running Decisions API…' : 'Continue →'}</button>`
}

function renderScreen2() {
  const s = state.suggestion
  const p = currentProduct()
  if (!s) return '<div class="alert-box alert-warn">Complete Screen 1 first to generate an AI suggestion.</div>'
  const rec = s.recommendedTemplate
  const themeColor = s.draft?.gameConfig?.theme?.accentColor || '#247BA0'
  const promptBlock = state.editingPrompt
    ? `<textarea id="inline-prompt" class="inline-edit" rows="3">${esc(s.editablePrompt)}</textarea><div class="chip-row" style="margin-top:6px"><button type="button" class="refine-send" id="btn-save-prompt">Save prompt</button><button type="button" class="chip" id="btn-cancel-prompt">Cancel</button></div>`
    : `<div class="prompt-text">${esc(s.editablePrompt || 'Waiting for a safe, template-ready prompt.')}</div>`
  const recBlock = rec
    ? `<div class="rec-card"><span class="check-badge">✓</span><div class="rec-art" style="background:linear-gradient(145deg,${esc(themeColor)},#0f172a)">${esc(rec.title)}<span class="rec-badge">${esc(rec.previewBadge)}</span></div><div><strong>${esc(rec.title)}</strong><p class="screen-sub">${esc(rec.description)}</p></div></div>`
    : `<div class="alert-box ${s.decisionTrace.policySafe ? 'alert-warn' : 'alert-err'}"><strong>${s.decisionTrace.policySafe ? 'Manual template choice needed' : 'Blocked by Decisions API guardrail'}</strong><div>${esc(s.clarifyingQuestion || 'Revise your prompt to fit a 15–30s one-finger game.')}</div></div>
       <div class="chip-row">${TEMPLATE_OPTIONS.map(t => `<button type="button" class="chip" data-manual-template="${t.id}">${state.manualTemplate === t.id ? '✓ ' : ''}${t.title}</button>`).join('')}</div>`
  return `
    <div><h1 class="screen-h1">Create with AI</h1><p class="screen-sub">Tell me the kind of game you want.</p></div>
    <div class="mini-product">
      <img src="${esc(p.imageUrl)}" onerror="this.src='${FALLBACK_IMG}'" alt="${esc(p.productName)}" />
      <div><strong>${esc(p.productName)}</strong><div class="product-price" style="margin:0;font-size:13px">${esc(p.priceFormatted)}</div></div>
    </div>
    <div class="goal-bubble">${esc(s.draft.sellerGoal)}</div>
    <div class="ai-bubble">
      <div class="ai-intro"><span>✦ ${esc(s.assistantIntro)}</span><button type="button" class="chip" id="btn-edit-inline">✎ Edit</button></div>
      ${promptBlock}
    </div>
    <div><div class="field-label" style="font-size:13px;margin-bottom:5px">Recommended template</div>${recBlock}</div>
    <form class="refine-form" id="refine-form">
      <input id="refine-input" class="refine-input" placeholder="Modify or add details…" />
      <button type="submit" class="refine-send" ${state.busy ? 'disabled' : ''}>Refine</button>
    </form>
    <div class="chip-row">
      <button type="button" class="chip" data-refine="Give it a calm ocean theme and medium difficulty.">Calm ocean + medium</button>
      <button type="button" class="chip" data-refine="Aim for 500ml in 15 seconds.">500ml · 15s</button>
      <button type="button" class="chip" data-refine="Switch to Cap Toss">Switch to Cap Toss</button>
    </div>
    ${state.errorMsg ? `<div class="alert-box alert-err">${esc(state.errorMsg)}</div>` : ''}
    <button type="button" class="cta-btn" id="btn-use-template" ${!rec && !state.manualTemplate ? 'disabled' : ''}>${rec ? 'Use this template →' : 'Test override in Customise →'}</button>`
}

function renderScreen3() {
  const s = state.suggestion
  const p = currentProduct()
  if (!s) return '<div class="alert-box alert-warn">Complete Screen 2 first.</div>'
  const tmpl = s.recommendedTemplate || { id: state.manualTemplate || 'perfect-fill', title: state.manualTemplate || 'Manual Override', previewBadge: 'Custom', description: 'Selected template' }
  const accent = s.draft?.gameConfig?.theme?.accentColor || '#247BA0'
  const maxSub = state.rewardEnabled ? (Number(state.rewardValue) * Number(state.rewardQuantity)).toFixed(2).replace(/\.00$/, '') : '0'
  return `
    <div class="hero-banner" style="background:linear-gradient(135deg,${esc(accent)},#0ea5e9)">
      <div><h3>${esc(tmpl.title)}</h3><p>${esc(tmpl.description)}</p></div>
      <span class="hero-pill">${esc(tmpl.previewBadge)}</span>
    </div>
    <div><h1 class="screen-h1" style="font-size:18px">Customise your game</h1><p class="screen-sub">Seller controls stay deterministic — AI never edits your reward math.</p></div>
    <div class="setting-list">
      <div class="setting-row"><label for="sel-duration">Duration</label><select id="sel-duration"><option value="15" ${state.customDuration === 15 ? 'selected' : ''}>15 seconds</option><option value="20" ${state.customDuration === 20 ? 'selected' : ''}>20 seconds</option><option value="30" ${state.customDuration === 30 ? 'selected' : ''}>30 seconds</option></select></div>
      <div class="setting-row"><label for="sel-difficulty">Difficulty</label><select id="sel-difficulty"><option value="easy" ${state.customDifficulty === 'easy' ? 'selected' : ''}>Easy</option><option value="medium" ${state.customDifficulty === 'medium' ? 'selected' : ''}>Medium</option><option value="hard" ${state.customDifficulty === 'hard' ? 'selected' : ''}>Hard</option></select></div>
      <div class="setting-row"><label for="sel-product">Product</label><select id="sel-product">${state.products.map(item => `<option value="${esc(item.productId)}" ${item.productId === p.productId ? 'selected' : ''}>${esc(item.productName)}</option>`).join('')}</select></div>
      <div class="setting-row"><label for="chk-reward">Reward (optional)</label><label style="font-weight:600;color:var(--coral)"><input type="checkbox" id="chk-reward" ${state.rewardEnabled ? 'checked' : ''} /> ${state.rewardEnabled ? `RM${esc(state.rewardValue)} off voucher` : 'No reward'}</label></div>
    </div>
    ${state.rewardEnabled ? `<div class="reward-grid">
      <div><label for="rew-val">Value (RM)</label><input id="rew-val" type="number" min="1" step="1" value="${esc(state.rewardValue)}" /></div>
      <div><label for="rew-qty">Quantity</label><input id="rew-qty" type="number" min="1" step="1" value="${esc(state.rewardQuantity)}" /></div>
      <div><label for="rew-score">Min score</label><input id="rew-score" type="number" min="1" max="100" value="${esc(state.rewardMinScore)}" /></div>
      <div class="subsidy-note">Authoritative max subsidy: RM${esc(maxSub)} (simulated)</div>
    </div>` : ''}
    ${state.errorMsg ? `<div class="alert-box alert-err">${esc(state.errorMsg)}</div>` : ''}
    <button type="button" class="cta-btn" id="btn-create-game" ${state.busy ? 'disabled' : ''}>${state.busy ? 'Validating…' : '✦ Create game'}</button>`
}

function renderScreen4() {
  const g = state.generation
  const p = currentProduct()
  if (state.busy || !g) {
    return `<div class="gen-hero"><div class="gen-ring"><div class="gen-ring-inner">…</div></div><h1 class="screen-h1">Generating your game…</h1><p class="screen-sub">Validating rules and simulating gameplay for ${esc(p?.productName)}.</p></div>`
  }
  const ringCls = g.valid ? 'passed' : 'failed'
  const stepsHtml = g.generationSteps.map(st => `
    <div class="step-card">
      <span class="step-icon ${st.status}">${st.status === 'passed' ? '✓' : '✕'}</span>
      <div><h4>${esc(st.title)}</h4><p>${esc(st.subtitle)}</p><div class="step-detail">${esc(st.detail)}</div></div>
    </div>`).join('')
  return `
    <div class="gen-hero">
      <div class="gen-ring ${ringCls}"><div class="gen-ring-inner">${g.valid ? '✓' : '!'}</div></div>
      <h1 class="screen-h1">${g.valid ? 'Checks passed!' : 'Validation blocked'}</h1>
      <p class="screen-sub">${g.valid ? `Ready to preview your playable ${esc(p?.productName)} game.` : 'Deterministic validator blocked this package before publish.'}</p>
    </div>
    ${stepsHtml}
    ${g.errors.length ? `<div class="alert-box alert-err"><strong>Validator errors:</strong> ${esc(g.errors.join(' · '))}</div>` : ''}
    ${g.valid
      ? '<button type="button" class="cta-btn" id="btn-open-ready">Preview ready game →</button>'
      : '<button type="button" class="outline-btn" id="btn-fix-prompt">← Revise prompt on Screen 2</button>'}`
}

function renderStageArena(pkg) {
  const label = pkg.gameConfig.templateParams.targetLabel
  if (pkg.gameTemplate === 'perfect-fill') {
    return `<div class="bottle-wrap"><div id="bottle-fill" class="bottle-fill" style="height:${state.game.level.toFixed(1)}%"></div><div class="target-line" style="bottom:72%"></div></div><span class="target-tag" style="bottom:72%">${esc(label)}</span>`
  }
  const icon = pkg.gameTemplate === 'cap-toss' ? 'CAP' : 'CASE'
  return `<div class="track-lane"><div class="sweet-zone"></div><div id="moving-target" class="moving-target" style="left:${state.game.pos.toFixed(1)}%">${icon}</div></div>`
}

function renderScreen5() {
  const pkg = state.generation?.gamePackage
  if (!pkg) return '<div class="alert-box alert-warn">Generate a valid game on Screen 4 first.</div>'
  const accent = pkg.gameConfig.theme.accentColor || '#247BA0'
  const won = state.game.score !== null && pkg.reward.type === 'voucher' && state.game.score >= pkg.reward.minScoreToWin
  const btnText = state.game.running ? `👆 ${pkg.gameConfig.cueText}` : state.game.score === null ? `▶ Start · ${pkg.gameConfig.cueText}` : '↻ Play again'
  const resultHtml = state.game.score !== null
    ? `<div class="alert-box ${won ? 'alert-ok' : 'alert-warn'}">Score: <strong>${state.game.score}/100</strong>${pkg.reward.type === 'voucher' ? (won ? ` — Unlocked ${esc(pkg.reward.displayLabel)} (simulated)!` : ` — Score ${pkg.reward.minScoreToWin}+ to unlock ${esc(pkg.reward.displayLabel)}.`) : ''}</div>`
    : ''
  const pubHtml = state.publishedPkg
    ? `<div class="alert-box alert-ok"><strong>Published to Buyer Feed!</strong> Package <code>${esc(state.publishedPkg.id.slice(0, 8))}</code> · Approved by seller. <button type="button" class="chip" id="btn-go-feed" style="margin-left:6px">Open Buyer Feed →</button></div>`
    : ''
  return `
    <div><h1 class="screen-h1">Your game is ready!</h1><p class="screen-sub">Test it below before publishing.</p></div>
    <div class="stage" style="background:linear-gradient(155deg,${esc(accent)},#0369a1)">
      <div class="stage-hud">
        <span class="hud-pill">Score ${state.game.score ?? 0}</span>
        <span class="hud-pill" id="hud-timer">${state.game.timer}s</span>
      </div>
      <div class="play-arena">${renderStageArena(pkg)}</div>
      <button type="button" class="stage-cta" id="btn-stage-tap">${esc(btnText)}</button>
    </div>
    <div class="stage-meta">
      <span>${esc(pkg.gameConfig.durationLabel)} · ${esc(pkg.gameConfig.difficulty)}</span>
      <strong>${esc(pkg.reward.displayLabel)}${pkg.reward.maxSubsidy ? ` (Max RM${pkg.reward.maxSubsidy})` : ''}</strong>
    </div>
    ${resultHtml}${pubHtml}
    ${state.errorMsg ? `<div class="alert-box alert-err">${esc(state.errorMsg)}</div>` : ''}
    <div class="btn-stack">
      <button type="button" class="cta-btn" id="btn-publish" ${state.busy ? 'disabled' : ''}>${state.publishedPkg ? '✓ Published to playable feed' : '✈ Publish to playable feed'}</button>
      <button type="button" class="outline-btn" id="btn-edit-prompt">✎ Edit prompt</button>
    </div>`
}

function renderFeedView() {
  if (!state.feed.length) {
    return `<div><h1 class="screen-h1">Buyer Playable Feed</h1><p class="screen-sub">Published mini-games appear here as swipeable commerce cards.</p></div>
      <div class="alert-box alert-warn">No campaigns published yet. Complete Screens 1 → 5 and tap <strong>Publish to playable feed</strong>.</div>
      <button type="button" class="cta-btn" id="btn-back-studio">← Go to Seller Studio</button>`
  }
  return `<div><h1 class="screen-h1">Buyer Playable Feed</h1><p class="screen-sub">Live cards served from <code>GET /api/feed</code>.</p></div>` +
    state.feed.map(pkg => `
      <div class="feed-card">
        <div class="feed-top">
          <img src="${esc(pkg.imageUrl)}" onerror="this.src='${FALLBACK_IMG}'" alt="${esc(pkg.productName)}" />
          <div><strong>${esc(pkg.productName)}</strong><div class="product-price" style="margin:2px 0 0;font-size:14px">RM${Number(pkg.price).toFixed(2)}</div></div>
        </div>
        <div class="feed-badges">
          <span class="feed-pill">${esc(pkg.gameTemplate)}</span>
          <span class="feed-pill">${esc(pkg.gameConfig.durationLabel)} · ${esc(pkg.gameConfig.difficulty)}</span>
          <span class="feed-pill voucher">${esc(pkg.reward.displayLabel)}${pkg.reward.maxSubsidy ? ` · Max RM${pkg.reward.maxSubsidy}` : ''}</span>
        </div>
        <p class="screen-sub">Highlight: <strong>${esc(pkg.gameConfig.productHighlight)}</strong> · Cue: &ldquo;${esc(pkg.gameConfig.cueText)}&rdquo;</p>
      </div>`).join('')
}

function renderDecisions() {
  const panel = document.getElementById('decision-panel')
  const status = document.getElementById('decision-status')
  const trace = state.generation?.gamePackage?.decisionTrace || state.suggestion?.decisionTrace
  document.getElementById('session-badge').textContent = state.sessionId ? `session ${state.sessionId.slice(0, 8)}` : 'No session'
  if (!trace) {
    status.textContent = 'Waiting for Screen 1'
    panel.innerHTML = '<div class="decision-empty">Submit a product &amp; goal on Screen 1 to inspect all 6 Decisions API gates live.</div>'
    return
  }
  status.textContent = trace.policySafe ? 'SAFE · ' + (trace.gameTemplate || 'MANUAL PICK') : 'POLICY BLOCKED'
  const rows = trace.answers.map(a => {
    const val = a.type === 'predicate' ? `p=${Number(a.probability ?? 0).toFixed(2)}` : a.type === 'choice' ? `${a.choice} (c=${Number(a.confidence ?? 0).toFixed(2)})` : 'REFUSAL'
    const minConf = a.name === 'game_template' ? 0.65 : 0
    const good = a.type === 'predicate' ? (a.name === 'needs_clarification' ? (a.probability ?? 1) < 0.5 : (a.probability ?? 0) >= 0.5) : a.type === 'choice' && a.choice !== 'other' && (a.confidence ?? 0) >= minConf
    return `<tr><td>${esc(a.name)}</td><td>${esc(a.type)}</td><td class="${good ? 'dec-pass' : 'dec-fail'}">${esc(val)}</td></tr>`
  }).join('')
  panel.innerHTML = `<table class="dec-table"><thead><tr><th>Question</th><th>Type</th><th>Outcome</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="dec-flags">
      <span class="flag-pill ${trace.policySafe ? 'ok' : 'bad'}">policySafe=${trace.policySafe}</span>
      <span class="flag-pill ${trace.fitsTemplate ? 'ok' : 'bad'}">fitsTemplate=${trace.fitsTemplate}</span>
      <span class="flag-pill ${trace.requiresManualTemplatePick ? 'bad' : 'ok'}">manualPick=${trace.requiresManualTemplatePick}</span>
    </div>`
}

function renderLogs() {
  const list = document.getElementById('log-list')
  if (!state.logs.length) { list.innerHTML = '<div class="decision-empty">No API calls yet.</div>'; return }
  list.innerHTML = state.logs.map((entry, idx) => `
    <details class="log-item" ${idx === 0 ? 'open' : ''}>
      <summary class="log-top">
        <span class="m-tag ${entry.method === 'GET' ? 'm-get' : 'm-post'}">${entry.method}</span>
        <span>${esc(entry.path)}</span>
        <span class="${entry.status < 400 ? 'st-ok' : 'st-err'}">${entry.status} · ${entry.ms}ms</span>
      </summary>
      <pre class="log-json">${esc(JSON.stringify({ request: entry.request, response: entry.response }, null, 2))}</pre>
    </details>`).join('')
}

function bindPhoneEvents() {
  const byId = id => document.getElementById(id)
  byId('btn-toggle-picker')?.addEventListener('click', () => { state.pickerOpen = !state.pickerOpen; renderPhone() })
  document.querySelectorAll('[data-pick-product]').forEach(btn => btn.addEventListener('click', () => {
    state.selectedProductId = btn.dataset.pickProduct
    state.pickerOpen = false
    renderPhone()
  }))
  byId('goal-input')?.addEventListener('input', e => {
    state.sellerGoal = e.target.value
    const c = byId('char-count')
    if (c) { c.textContent = `${state.sellerGoal.length}/200`; c.classList.toggle('over', state.sellerGoal.length > 200) }
  })
  document.querySelectorAll('[data-goal]').forEach(btn => btn.addEventListener('click', () => {
    state.sellerGoal = btn.dataset.goal; state.userPrompt = ''; renderPhone()
  }))
  document.querySelector('[data-goal-blocked]')?.addEventListener('click', () => {
    state.sellerGoal = 'Show the bottle capacity'
    state.userPrompt = 'Make a multiplayer 3D battle royale with cash gambling'
    renderPhone()
  })
  byId('btn-continue')?.addEventListener('click', runSuggest)
  byId('btn-edit-inline')?.addEventListener('click', () => { state.editingPrompt = !state.editingPrompt; renderPhone() })
  byId('btn-cancel-prompt')?.addEventListener('click', () => { state.editingPrompt = false; renderPhone() })
  byId('btn-save-prompt')?.addEventListener('click', () => {
    const text = byId('inline-prompt')?.value.trim()
    if (text) runRefine({ editedPrompt: text })
  })
  byId('refine-form')?.addEventListener('submit', e => {
    e.preventDefault()
    const msg = byId('refine-input')?.value.trim()
    if (msg) runRefine({ message: msg })
  })
  document.querySelectorAll('[data-refine]').forEach(btn => btn.addEventListener('click', () => runRefine({ message: btn.dataset.refine })))
  document.querySelectorAll('[data-manual-template]').forEach(btn => btn.addEventListener('click', () => {
    state.manualTemplate = btn.dataset.manualTemplate; renderPhone()
  }))
  byId('btn-use-template')?.addEventListener('click', () => { state.step = 3; state.errorMsg = ''; renderAll() })
  byId('sel-duration')?.addEventListener('change', e => { state.customDuration = Number(e.target.value) })
  byId('sel-difficulty')?.addEventListener('change', e => { state.customDifficulty = e.target.value })
  byId('sel-product')?.addEventListener('change', e => { state.selectedProductId = e.target.value })
  byId('chk-reward')?.addEventListener('change', e => { state.rewardEnabled = e.target.checked; renderPhone() })
  byId('rew-val')?.addEventListener('input', e => { state.rewardValue = e.target.value; renderPhone() })
  byId('rew-qty')?.addEventListener('input', e => { state.rewardQuantity = e.target.value; renderPhone() })
  byId('rew-score')?.addEventListener('input', e => { state.rewardMinScore = e.target.value })
  byId('btn-create-game')?.addEventListener('click', () => runGenerate())
  byId('btn-open-ready')?.addEventListener('click', () => { state.step = 5; renderAll() })
  byId('btn-fix-prompt')?.addEventListener('click', () => { state.step = 2; renderAll() })
  byId('btn-stage-tap')?.addEventListener('click', () => handleMiniGameTap(state.generation.gamePackage))
  byId('btn-publish')?.addEventListener('click', runPublish)
  byId('btn-edit-prompt')?.addEventListener('click', () => { stopGameLoop(); state.step = 2; renderAll() })
  byId('btn-go-feed')?.addEventListener('click', () => { state.view = 'feed'; renderAll() })
  byId('btn-back-studio')?.addEventListener('click', () => { state.view = 'studio'; renderAll() })
}

function renderPhone() {
  renderStepper()
  const body = document.getElementById('phone-body')
  document.getElementById('phone-title').textContent = state.view === 'feed' ? 'Playable Feed' : 'Game Studio'
  if (state.view === 'feed') {
    body.innerHTML = renderFeedView()
  } else {
    const screens = [null, renderScreen1, renderScreen2, renderScreen3, renderScreen4, renderScreen5]
    body.innerHTML = screens[state.step]()
  }
  bindPhoneEvents()
}

function renderChrome() {
  document.getElementById('feed-count').textContent = String(state.feed.length)
  document.getElementById('tab-studio').classList.toggle('active', state.view === 'studio')
  document.getElementById('tab-feed').classList.toggle('active', state.view === 'feed')
  document.querySelectorAll('.j-step').forEach(btn => {
    const n = Number(btn.dataset.step)
    btn.classList.toggle('active', state.view === 'studio' && n === state.step)
    btn.classList.toggle('done', state.view === 'studio' && n < state.step)
  })
}

function renderAll() {
  renderChrome()
  renderPhone()
  renderDecisions()
}

function applyPreset(name) {
  stopGameLoop()
  state.view = 'studio'
  state.step = 1
  state.sessionId = null
  state.suggestion = null
  state.generation = null
  state.publishedPkg = null
  state.errorMsg = ''
  const presets = {
    bottle: { productId: 'bottle-001', sellerGoal: 'Help shoppers discover its 750ml capacity.', userPrompt: '' },
    cap: { productId: 'cap-001', sellerGoal: 'Highlight the curved brim and adjustable strap.', userPrompt: '' },
    case: { productId: 'case-001', sellerGoal: 'Show the shockproof corners on the fitted phone case.', userPrompt: '' },
    blocked: { productId: 'bottle-001', sellerGoal: 'Show the bottle capacity', userPrompt: 'Make a multiplayer 3D battle royale with cash gambling' },
  }
  const chosen = presets[name]
  if (!chosen) return
  state.selectedProductId = chosen.productId
  state.sellerGoal = chosen.sellerGoal
  state.userPrompt = chosen.userPrompt
  renderAll()
  runSuggest()
}

async function boot() {
  document.getElementById('tab-studio').addEventListener('click', () => { state.view = 'studio'; renderAll() })
  document.getElementById('tab-feed').addEventListener('click', async () => {
    state.view = 'feed'
    try { state.feed = await apiCall('GET', '/api/feed') } catch { /* Keep cached feed on transient error. */ }
    renderAll()
  })
  document.getElementById('btn-back').addEventListener('click', () => {
    stopGameLoop()
    if (state.view === 'feed') { state.view = 'studio' } else if (state.step > 1) { state.step -= 1 }
    renderAll()
  })
  document.getElementById('btn-reset').addEventListener('click', () => {
    stopGameLoop()
    Object.assign(state, { view: 'studio', step: 1, sessionId: null, suggestion: null, generation: null, publishedPkg: null, userPrompt: '', errorMsg: '' })
    renderAll()
  })
  document.getElementById('btn-clear-log').addEventListener('click', () => { state.logs = []; renderLogs() })
  document.querySelectorAll('.j-step').forEach(btn => btn.addEventListener('click', () => {
    const target = Number(btn.dataset.step)
    if (target === 1 || (target <= 3 && state.suggestion) || (target === 4 && state.generation) || (target === 5 && state.generation?.gamePackage)) {
      stopGameLoop(); state.view = 'studio'; state.step = target; renderAll()
    }
  }))
  document.querySelectorAll('[data-preset]').forEach(btn => btn.addEventListener('click', () => applyPreset(btn.dataset.preset)))

  try {
    const [health, products, feed] = await Promise.all([
      apiCall('GET', '/health'),
      apiCall('GET', '/api/products'),
      apiCall('GET', '/api/feed'),
    ])
    state.health = health
    state.products = products
    state.feed = feed
    const pill = document.getElementById('health-pill')
    pill.classList.add(health.mode === 'live' ? 'live' : 'mock')
    pill.textContent = `${health.mode.toUpperCase()} · ${health.decisionModel} + ${health.responseModel}`
  } catch (err) {
    state.errorMsg = err.message
  }
  renderAll()
}

boot()
