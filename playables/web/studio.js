// Seller Studio: 1 Dashboard -> (⋯ Create a game) -> 2 Game chat (text or voice, Publish to Play on the card) -> 3 Live screen (stats + QR).
const $ = s => document.querySelector(s);
const rm = n => 'RM' + Number(n).toFixed(2);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SPARK = '<svg viewBox="0 0 10 10"><path d="M5 .8 6 4l3.2 1L6 6 5 9.2 4 6 .8 5 4 4z"/></svg>';
const IDEAS = {
  'cap-white': ['A gust of wind blows everyone\'s caps off. Catch them before they hit the ground.', 'It\'s so sunny everyone is squinting. Save them with caps.'],
  'raincoat-yellow': ['You\'re a rain cloud chasing the one guy without a raincoat.', 'Delivery riders ride into a storm. Toss them raincoats.'],
  'sponge-green': ['Greasy pans keep coming. Scrub them sparkling.'],
  'bottle-teal': ['Catch ice cubes in the bottle before the sun melts them.'],
  'socks-stripe': ['The laundry exploded. Match the sock pairs.'],
};
let products = [], feed = [], product = null, draft = null, draftMeta = null, job = null, published = null, deleted = new Set();
let stats = { plays: 0, best: 0, v: 0 };

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2400); }

// ---------- navigation ----------
function show(id) {
  for (const s of ['s-dash', 's-chat', 's-pub']) $('#' + s).hidden = s !== id;
  closeSheet();
  document.querySelectorAll('iframe').forEach(f => f.contentWindow?.postMessage({ source: 'pg-host', type: f.closest('section')?.id === id ? 'resume' : 'pause' }, '*'));
}
addEventListener('message', e => { if (e.data?.source === 'pg' && e.data.type === 'tap') e.source?.postMessage({ source: 'pg-host', type: 'reset' }, '*'); });
document.addEventListener('click', e => {
  if (!e.target.closest('[data-back]')) return;
  if (!$('#s-pub').hidden) { show('s-chat'); $('#device').innerHTML = ''; } else { show('s-dash'); renderDash(); }
});

// ---------- 1. dashboard ----------
const sold = p => parseFloat(p.sold) * (String(p.sold).includes('k') ? 1000 : 1);
function renderDash() {
  const live = new Set(feed.filter(f => f.generated).map(f => f.product?.id));
  const list = products.filter(p => !deleted.has(p.id));
  const top = list.find(p => p.id === 'cap-white') || list[0];
  $('#top').innerHTML = `<img src="${top.photo}" alt=""><div class="grow"><div class="t-name">${esc(top.title)}</div>
    <div class="t-meta"><div><b class="num">${top.sold}</b><span>sold</span></div><div><b class="num">RM${Math.round(top.price * sold(top) / 10).toLocaleString()}</b><span>this month</span></div><div><b class="num">4.9</b><span>rating</span></div></div></div>
    <button class="icon-btn dots" data-menu="${top.id}" aria-label="More"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>
    <button class="btn btn-primary btn-block top-cta" data-act="game" data-id="${top.id}">✦ Create a game for this product</button>`;
  $('#count').textContent = list.length;
  $('#plist').innerHTML = list.map(p => `<li data-row="${p.id}"><img src="${p.photo}" alt="" loading="lazy"><div class="p-main"><div class="p-name">${esc(p.title)}</div>
    <div class="p-meta"><span class="num">${rm(p.price)}</span><span>·</span><span>${p.sold} sold</span>${live.has(p.id) ? '<span class="tag good">Game live</span>' : ''}</div></div>
    <button class="icon-btn dots" data-menu="${p.id}" aria-label="More"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button></li>`).join('');
}
function openSheet(id) {
  const p = products.find(x => x.id === id);
  $('#overlay').innerHTML = `<div class="scrim" data-close></div><div class="sheet"><div class="grab"></div>
    <div class="sheet-head"><img src="${p.photo}" alt=""><div><div style="font-weight:700">${esc(p.title)}</div><div class="muted small">${rm(p.price)} · ${p.sold} sold</div></div></div>
    <button class="menu-item hero" data-act="game" data-id="${id}"><svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg><span>Create a game<small>Turn it into a 20-second mini-game</small></span></button>
    <button class="menu-item" data-act="page" data-id="${id}"><svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/></svg><span>Go to product page</span></button>
    <button class="menu-item" data-act="edit" data-id="${id}"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg><span>Edit listing</span></button>
    <button class="menu-item danger" data-act="delete" data-id="${id}"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg><span>Delete product</span></button></div>`;
}
function closeSheet() { $('#overlay').innerHTML = ''; }
document.addEventListener('click', e => {
  const m = e.target.closest('[data-menu]'); if (m) return openSheet(m.dataset.menu);
  if (e.target.closest('[data-close]')) return closeSheet();
  const a = e.target.closest('[data-act]'); if (!a) return;
  const id = a.dataset.id;
  if (a.dataset.act === 'game') openChat(id);
  if (a.dataset.act === 'page') { closeSheet(); window.open(`/#p/${id}`, '_blank'); }
  if (a.dataset.act === 'edit') { closeSheet(); toast('Listing editor is not part of this demo'); }
  if (a.dataset.act === 'delete') { closeSheet(); deleted.add(id); renderDash(); toast('Product removed (demo, nothing deleted)'); }
});

// ---------- 2. chat ----------
function aiMsg(html) {
  const d = document.createElement('div'); d.className = 'msg ai';
  d.innerHTML = `<div class="who"><i>${SPARK}</i><span class="label">Studio</span></div>${html}`;
  $('#msgs').appendChild(d); scrollChat(); return d;
}
function meMsg(text) { const d = document.createElement('div'); d.className = 'msg me'; d.textContent = text; $('#msgs').appendChild(d); scrollChat(); }
function scrollChat() { const m = $('#msgs'); requestAnimationFrame(() => m.scrollTo({ top: m.scrollHeight, behavior: 'smooth' })); }

function openChat(id) {
  if (building && product?.id === id) return show('s-chat');
  job = null; building = false; $('#send').disabled = false;
  product = products.find(x => x.id === id); draft = null; draftMeta = null; published = null;
  $('#chat-thumb').src = product.photo; $('#chat-title').textContent = product.title;
  $('#msgs').innerHTML = ''; $('#input').placeholder = 'Describe your game idea…';
  show('s-chat');
  const ideas = IDEAS[id] || [`A quick game that shows why people love the ${product.title.split(',')[0].toLowerCase()}.`];
  aiMsg(`<p>Let's turn <b>${esc(product.title)}</b> into a 20-second game.</p>
    <p class="muted">Describe a scene or a vibe, or tap the mic and say it.</p>
    <div class="chips">${ideas.map(i => `<button type="button" data-idea="${esc(i)}">${esc(i)}</button>`).join('')}</div>`);
  setTimeout(() => $('#input').focus(), 300);
}
document.addEventListener('click', e => { const c = e.target.closest('[data-idea]'); if (c && !job && !building) { $('#input').value = c.dataset.idea; autosize(); $('#composer').requestSubmit(); } });
const autosize = () => { const t = $('#input'); t.style.height = 'auto'; t.style.height = Math.min(120, t.scrollHeight) + 'px'; };
$('#input').addEventListener('input', autosize);
$('#input').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#composer').requestSubmit(); } });
$('#composer').addEventListener('submit', e => {
  e.preventDefault();
  if (voice.on) stopVoice();
  const text = $('#input').value.trim();
  if (!text || job || building) return;
  building = true;
  $('#input').value = ''; autosize();
  meMsg(text);
  build(text, draft);
});

let buildEl = null, buildT0 = 0, building = false;
async function build(prompt, fromDraft) {
  buildT0 = Date.now();
  buildEl = aiMsg(`<p class="reply muted">${fromDraft ? 'Got it, updating the game…' : 'Nice. Shaping that into a game…'}</p><div class="build card"><div class="b-h"><span class="label">Building</span><span class="label num" data-clock>0s</span></div><ol></ol></div>`);
  if (fromDraft) addStep('run', 'Rewriting with your change');
  else { addStep('run', 'Reading your listing'); showListing(); }
  $('#send').disabled = true;
  try {
    const r = await fetch('/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ productId: product.id, prompt, fromDraft }) }).then(r => r.json());
    if (!r.id) throw new Error(r.error || 'failed to start');
    job = r.id;
  } catch (err) { addStep('bad', String(err.message || err)); $('#send').disabled = false; building = false; }
}
setInterval(() => { const c = buildEl?.querySelector('[data-clock]'); if (c && job) c.textContent = Math.round((Date.now() - buildT0) / 1000) + 's'; }, 500);
// Show the listing data the game is built from, so the room sees the real product details being loaded.
function showListing() {
  const p = product;
  const sw = (p.variants?.length ? p.variants : [{ name: 'Main', color: p.color }, { name: 'Accent', color: p.accent }]);
  const box = document.createElement('div'); box.className = 'listing-load';
  box.innerHTML = `<img src="${esc(p.photo)}" alt=""><div class="ll-body">
    <div class="ll-title">${esc(p.title)}</div>
    <div class="ll-rows">
      <div class="ll-row" style="--d:.15s"><span class="k">Price</span><span class="v num">${rm(p.price)} · ${esc(p.sold)} sold</span></div>
      <div class="ll-row" style="--d:.45s"><span class="k">${p.variants?.length ? sw.length + ' colours' : 'Colours'}</span><span class="v">${sw.map(v => `<i class="sw" title="${esc(v.name)}" style="background:${esc(v.color)}"></i>`).join('')}</span></div>
      ${p.logoText ? `<div class="ll-row" style="--d:.75s"><span class="k">Logo</span><span class="v"><b class="logo" style="background:${esc(p.accent)}">${esc(p.logoText)}</b> embroidered, ${esc(p.accent)}</span></div>` : ''}
      <div class="ll-row" style="--d:1.05s"><span class="k">Notes</span><span class="v">${esc(p.blurb)}</span></div>
    </div></div>`;
  buildEl.querySelector('.build').insertBefore(box, buildEl.querySelector('.build ol'));
  scrollChat();
}
function addStep(cls, text) {
  const ol = buildEl.querySelector('ol');
  ol.querySelectorAll('li.run').forEach(li => { li.className = 'ok'; li.querySelector('.ic').textContent = '✓'; });
  const li = document.createElement('li'); li.className = cls;
  li.innerHTML = `<span class="ic">${cls === 'ok' ? '✓' : cls === 'bad' ? '!' : ''}</span><span class="tx">${esc(text)}</span><span class="t">${((Date.now() - buildT0) / 1000).toFixed(0)}s</span>`;
  ol.appendChild(li); scrollChat(); return li;
}
const LABELS = { design: 'Designing the game', write: 'Writing the game code', test: 'Testing on a virtual phone', fix: 'Fixing a bug it found', fallback: 'Using a tested template', ready: 'Ready' };
function onGen({ id, step: s }) {
  if (id !== job || !buildEl) return;
  if (s.kind === 'progress') { const last = buildEl.querySelector('li.run .tx'); if (last) last.textContent = s.text; return; }
  if (s.kind === 'step') {
    if (s.reply) buildEl.querySelector('.reply').outerHTML = `<p class="reply">${esc(s.reply)}</p>`;
    if (s.stage === 'design' && s.design) { addStep('run', `Idea: ${s.design.title}. ${s.design.howTo}`); return; }
    if (s.stage === 'ready') { addStep('ok', s.text); return; }
    addStep(s.ok === false ? 'bad' : s.ok ? 'ok' : 'run', s.ok === undefined ? (LABELS[s.stage] && !/…$/.test(s.text) ? s.text : (s.stage === 'test' ? 'Testing on a virtual phone: errors, touch, scoring' : s.text)) : s.text);
    return;
  }
  if (s.kind === 'done') {
    job = null; building = false; published = null; draft = s.draftId; draftMeta = s.meta; $('#send').disabled = false; $('#input').placeholder = 'Ask for a change…';
    buildEl.querySelector('.b-h .label').textContent = 'Built';
    const card = aiMsg(`<div class="gamecard card"><div class="gc-frame"><iframe src="/play/draft/${draft}" sandbox="allow-scripts" allow="autoplay" title="preview"></iframe></div>
      <div class="gc-foot"><b>${esc(s.meta.title)}</b><button class="btn btn-primary" data-publish>Publish to Play</button></div><p class="pub-err" hidden></p></div>
      <p class="muted small" style="margin-top:8px">Tap to play it. Want changes? Just say so, like "make it faster" or "add more people".</p>`);
    card.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }
  if (s.kind === 'error') { job = null; building = false; $('#send').disabled = false; addStep('bad', 'Something went wrong: ' + s.text); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-publish]'); if (b) publish(b); });

// ---------- voice (GPT Realtime, transcription only) ----------
const voice = { on: false, pc: null, stream: null, base: '' };
async function startVoice() {
  try {
    voice.on = true; $('#mic').classList.add('on'); $('#live-tx').hidden = false; $('#live-text').textContent = 'Connecting…';
    const tok = await fetch('/token').then(r => r.json());
    if (!tok.value) throw new Error(tok.error || 'no token');
    voice.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const pc = voice.pc = new RTCPeerConnection();
    pc.addTrack(voice.stream.getTracks()[0]);
    const dc = pc.createDataChannel('oai-events');
    voice.base = $('#input').value.trim(); let partial = '';
    dc.onopen = () => { $('#live-text').textContent = 'Listening… describe your game'; };
    dc.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.type === 'conversation.item.input_audio_transcription.delta') { partial += m.delta; $('#live-text').textContent = partial; setInput(partial); }
      if (m.type === 'conversation.item.input_audio_transcription.completed') { voice.base = (voice.base + ' ' + m.transcript).trim(); partial = ''; setInput(''); $('#live-text').textContent = 'Listening…'; }
      if (m.type === 'input_audio_buffer.speech_started') $('#live-text').textContent = '…';
    };
    await pc.setLocalDescription(await pc.createOffer());
    const ans = await fetch('https://api.openai.com/v1/realtime/calls', { method: 'POST', body: pc.localDescription.sdp, headers: { Authorization: `Bearer ${tok.value}`, 'Content-Type': 'application/sdp' } });
    if (!ans.ok) throw new Error('realtime ' + ans.status);
    await pc.setRemoteDescription({ type: 'answer', sdp: await ans.text() });
  } catch (err) { stopVoice(); toast('Voice unavailable: ' + (err.message || err)); }
}
function setInput(partial) { $('#input').value = (voice.base + ' ' + partial).trim(); autosize(); }
function stopVoice() {
  voice.on = false; $('#mic').classList.remove('on'); $('#live-tx').hidden = true;
  voice.pc?.close(); voice.stream?.getTracks().forEach(t => t.stop()); voice.pc = null; voice.stream = null;
}
$('#mic').onclick = () => (voice.on ? stopVoice() : startVoice());

// ---------- 3. publish (from the chat card) -> live screen ----------
// QR must work for a phone in the room, so a localhost Studio points it at the public URL instead.
const PUBLIC = 'https://playables.18-139-127-128.sslip.io';
const qrOrigin = () => (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? PUBLIC : location.origin);
function showLive() {
  show('s-pub');
  $('#pub-title').textContent = draftMeta.title;
  $('#pub-label').textContent = product.title;
  $('#device').innerHTML = `<iframe src="/play/${published.slug}" sandbox="allow-scripts" allow="autoplay" title="game"></iframe>`;
}
async function publish(btn) {
  if (!draft || btn.disabled) return;
  if (published) return showLive();
  const err = btn.closest('.gamecard').querySelector('.pub-err');
  btn.disabled = true; btn.textContent = 'Publishing…'; err.hidden = true;
  let item;
  try {
    const r = await fetch('/api/publish', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ draftId: draft }) });
    item = await r.json().catch(() => ({})); if (!r.ok || !item.slug) throw new Error(item.error || 'publish failed (' + r.status + ')');
  } catch (e) { btn.disabled = false; btn.textContent = 'Try again'; err.textContent = 'Couldn\'t publish: ' + (e.message || e) + '. Tap to try again.'; err.hidden = false; return; }
  published = item; stats = { plays: 0, best: 0, v: 0 };
  btn.disabled = false; btn.textContent = 'View live';
  $('#st-plays').textContent = '0'; $('#st-best').textContent = '–'; $('#st-v').textContent = '0';
  $('#feed-log').innerHTML = '<div class="muted small">Plays from shoppers appear here live.</div>';
  const url = `${qrOrigin()}/#play/${item.slug}`;
  try { const q = qrcode(0, 'M'); q.addData(url); q.make(); $('#qr').innerHTML = q.createSvgTag({ cellSize: 3, margin: 0, scalable: true }); } catch {}
  showLive();
  toast('Live: it\'s at the top of the Play feed');
  feed.unshift({ ...item, generated: true });
}
$('#done').onclick = () => { show('s-dash'); renderDash(); const row = document.querySelector(`[data-row="${product.id}"]`); row?.classList.add('flash'); row?.scrollIntoView({ block: 'center' }); };

// ---------- live events ----------
const es = new EventSource('/api/events');
es.addEventListener('gen', e => onGen(JSON.parse(e.data)));
es.addEventListener('reset', () => location.reload());
// fallback if an SSE 'done' is missed: poll the job
setInterval(async () => {
  const id = job; if (!id) return;
  const r = await fetch('/api/jobs/' + id).catch(() => null); if (!r || id !== job) return;
  if (r.status === 404) return onGen({ id, step: { kind: 'error', text: 'The server restarted. Send it again.' } });
  const j = await r.json().catch(() => null); if (!j || id !== job) return;
  if (j.status === 'done') onGen({ id, step: { kind: 'done', draftId: j.draftId, meta: j.meta } });
  if (j.status === 'error') onGen({ id, step: { kind: 'error', text: 'the build failed' } });
}, 3000);
let weekPlays = 0;
es.addEventListener('play', e => {
  const m = JSON.parse(e.data);
  weekPlays++; $('#wk-plays').textContent = weekPlays.toLocaleString();
  if (!published || m.slug !== published.slug) return;
  stats.plays++; stats.best = Math.max(stats.best, m.score); if (m.score >= (published.target || 300)) stats.v++;
  $('#st-plays').textContent = stats.plays; $('#st-best').textContent = stats.best; $('#st-v').textContent = stats.v;
  const log = $('#feed-log'); log.querySelector('.muted')?.remove();
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = `<span><b>${esc(m.name)}</b> scored ${m.score}</span><span class="muted num">#${m.rank}</span>`;
  log.prepend(row); while (log.children.length > 4) log.lastChild.remove();
});

// ---------- boot ----------
(async () => {
  [products, feed] = await Promise.all([fetch('/api/products').then(r => r.json()), fetch('/api/feed').then(r => r.json())]);
  weekPlays = 1284; $('#wk-plays').textContent = weekPlays.toLocaleString();
  renderDash();
})();
