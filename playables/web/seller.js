// Seller Centre: pick product -> describe game -> watch build -> play preview -> tweak -> publish.
const $ = s => document.querySelector(s);
const rm = n => 'RM' + Number(n).toFixed(2);
const IDEAS = {
  'cap-white': ['People in coloured shirts walk by. Flick the matching cap onto their heads.', 'The sun is burning people on the street. Drop caps to shade them.', 'Wind blows caps off heads. Catch them before they hit the ground.'],
  'raincoat-yellow': ['You are a rain cloud. Rain on the one person not wearing the raincoat.', 'Riders get caught in a storm. Throw raincoats to them in time.'],
  'sponge-green': ['Greasy pans slide past. Scrub them clean before they leave the sink.', 'Stack the sponges as high as you can.'],
  'bottle-teal': ['Ice cubes fall from the sky. Catch them in the bottle before the sun melts them.', 'Keep the drink cold: tap away the heat waves.'],
  'socks-stripe': ['A laundry pile explodes. Match the sock pairs by colour.', 'Socks fly out of the washing machine. Catch each one in its matching basket.'],
  'powerbank-black': ['Phones around town are dying. Fling power bolts to keep them alive.'],
  'noodles-cup': ['Stop the timer at exactly 3:00 for perfect noodles.'],
};
let products = [], product = null, draft = null, busy = false, t0 = 0, lastSlug = null;
const qs = new URLSearchParams(location.search);

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }

function pick(id) {
  product = products.find(p => p.id === id) || products[0];
  $('#shop-name').textContent = product.shop;
  document.querySelectorAll('#picker button').forEach(b => b.classList.toggle('on', b.dataset.id === product.id));
  $('#listing').innerHTML = `<img src="${product.photo}" alt=""><div><div class="l-title">${product.title}</div>
    <div class="l-meta"><span class="price">${rm(product.price)}</span> · ${product.sold} sold</div>
    ${product.variants?.length ? `<div class="swatches">${product.variants.map(v => `<i title="${v.name}" style="background:${v.color}"></i>`).join('')}</div>` : ''}</div>`;
  const ideas = IDEAS[product.id] || [`Make a fun 20-second game that shows off why people love the ${product.title}.`];
  $('#ideas').innerHTML = '<span style="font-size:13px;color:#8a8fa3;padding:6px 2px">Ideas:</span>' + ideas.map(i => `<button data-idea="${encodeURIComponent(i)}">${i.length > 46 ? i.slice(0, 44) + '…' : i}</button>`).join('');
  $('#prompt').placeholder = 'e.g. ' + ideas[0];
  $('#step1').classList.add('done');
}

function step(cls, html, tag) {
  const li = document.createElement('li'); li.className = cls;
  li.innerHTML = `<span class="ic">${cls === 'ok' ? '✓' : cls === 'bad' ? '!' : cls === 'fix' ? '🔧' : ''}</span><span class="tx">${tag ? `<span class="stage-tag">${tag}</span>` : ''}${html}</span><span class="t">${((Date.now() - t0) / 1000).toFixed(1)}s</span>`;
  const log = $('#log');
  log.querySelectorAll('li.run').forEach(x => { x.className = 'ok'; x.querySelector('.ic').textContent = '✓'; });
  log.appendChild(li); log.hidden = false;
  return li;
}
function setBuilding(title, sub) {
  let b = $('#screen .building');
  if (!b) { b = document.createElement('div'); b.className = 'building'; b.innerHTML = '<div class="spinner"></div><b></b><span></span>'; $('#screen').appendChild(b); }
  b.querySelector('b').textContent = title; b.querySelector('span').textContent = sub || '';
  $('#empty-prev').hidden = true;
}
function showPreview(draftId) {
  $('#screen .building')?.remove();
  $('#screen iframe')?.remove();
  const f = document.createElement('iframe');
  f.src = `/play/draft/${draftId}`; f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('allow', 'autoplay');
  $('#screen').appendChild(f);
}

async function generate(prompt, fromDraft) {
  if (busy) return;
  busy = true; t0 = Date.now(); lastSlug = null;
  $('#create').disabled = true; $('#apply').disabled = true; $('#publish').disabled = true; $('#live').hidden = true;
  if (!fromDraft) $('#log').innerHTML = '';
  setBuilding(fromDraft ? 'Updating your game…' : 'Building your game…', fromDraft ? prompt : product.title);
  step('run', fromDraft ? `Tweak: “${prompt}”` : 'Reading your listing: photo, colours, variants', fromDraft ? 'tweak' : 'listing');
  const r = await fetch('/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ productId: product.id, prompt, fromDraft }) }).then(r => r.json());
  current = r.id;
}
let current = null;

function onGen({ id, step: s }) {
  if (id !== current) return;
  if (s.kind === 'progress') {
    const last = $('#log li:last-child .tx');
    if (last && last.closest('li').classList.contains('run')) last.innerHTML = `<span class="stage-tag">${s.stage}</span>${s.text}`;
    setBuilding('Writing code…', s.text);
    return;
  }
  if (s.kind === 'step') {
    const cls = s.ok === false ? 'bad' : s.stage === 'fix' ? 'fix' : s.ok ? 'ok' : 'run';
    step(cls, s.text, s.stage);
    const titles = { design: 'Designing…', write: 'Writing code…', test: 'Testing on a virtual phone…', fix: 'Fixing a bug…', fallback: 'Using a safe template…' };
    if (titles[s.stage]) setBuilding(titles[s.stage], s.design ? s.design.title : s.text);
    return;
  }
  if (s.kind === 'done') {
    draft = s.draftId; busy = false;
    showPreview(draft);
    $('#create').disabled = false; $('#apply').disabled = false; $('#tweak').disabled = false; $('#publish').disabled = false;
    $('#step2').classList.add('done');
    toast(`“${s.meta.title}” is ready. Play it on the phone →`);
  }
  if (s.kind === 'error') {
    busy = false; step('bad', 'Error: ' + s.text, 'error');
    $('#create').disabled = false; $('#screen .building')?.remove(); $('#empty-prev').hidden = false;
  }
}

async function publish() {
  if (!draft) return;
  $('#publish').disabled = true; $('#publish').textContent = 'Publishing…';
  const item = await fetch('/api/publish', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ draftId: draft }) }).then(r => r.json());
  lastSlug = item.slug;
  $('#publish').textContent = '✓ Published';
  $('#step3').classList.add('done');
  const url = `${location.origin}/#play/${item.slug}`;
  let qr = '';
  try { const q = qrcode(0, 'M'); q.addData(url); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); } catch {}
  $('#live').innerHTML = `<div class="qr">${qr}</div><div><b>Live in the Play feed ✓</b><p>“${item.title}” is now at the top of every shopper's feed. Scan to play on your phone.</p><p><a href="${url}" target="_blank">${url.replace(/^https?:\/\//, '')}</a></p></div>`;
  $('#live').hidden = false;
  setTimeout(() => { $('#publish').textContent = '🚀 Publish to feed'; }, 4000);
}

// events
document.addEventListener('click', e => {
  const p = e.target.closest('#picker button'); if (p) pick(p.dataset.id);
  const i = e.target.closest('[data-idea]'); if (i) { $('#prompt').value = decodeURIComponent(i.dataset.idea); $('#prompt').focus(); }
  const t = e.target.closest('[data-tw]'); if (t && !$('#tweak').disabled) { $('#tweak').value = t.dataset.tw; }
});
$('#create').onclick = () => generate($('#prompt').value.trim() || $('#prompt').placeholder.replace(/^e\.g\. /, ''));
$('#apply').onclick = () => { const v = $('#tweak').value.trim(); if (v && draft) { generate(v, draft); $('#tweak').value = ''; } };
$('#tweak').addEventListener('keydown', e => { if (e.key === 'Enter') $('#apply').click(); });
$('#prompt').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('#create').click(); });
$('#publish').onclick = publish;

const es = new EventSource('/api/events');
es.addEventListener('gen', e => onGen(JSON.parse(e.data)));
es.addEventListener('play', e => {
  const m = JSON.parse(e.data);
  const list = $('#act-list'); list.querySelector('.act-empty')?.remove();
  const g = m.slug === lastSlug ? ' (your new game)' : '';
  const row = document.createElement('div'); row.className = 'act';
  row.innerHTML = `<span>🎮 <b>${m.name}</b> scored ${m.score}${g}</span><span>#${m.rank}</span>`;
  list.prepend(row); while (list.children.length > 6) list.lastChild.remove();
});

(async () => {
  products = await fetch('/api/products').then(r => r.json());
  $('#picker').innerHTML = products.map(p => `<button data-id="${p.id}" title="${p.title}"><img src="${p.photo}" alt=""></button>`).join('');
  pick(qs.get('product') || 'cap-white');
})();
