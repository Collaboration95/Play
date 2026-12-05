// Play shopper app: Home (grid), Play (game feed + end card), Product page, cart sheet.
// Routes: '' home · #play · #play/<slug> · #p/<productId>
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const frame = $('#app');
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('pl:' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('pl:' + k, JSON.stringify(v)); } catch {} },
};
const ADJ = ['happy', 'speedy', 'lucky', 'sunny', 'brave', 'comfy', 'zippy'];
const ANI = ['otter', 'kancil', 'hornbill', 'tapir', 'panda', 'gecko', 'mango'];
let me = store.get('me', null);
if (!me || typeof me !== 'object') { me = { name: `${ADJ[Math.random() * 7 | 0]}_${ANI[Math.random() * 7 | 0]}`, coins: 0, vouchers: {} }; }
me.vouchers ||= {}; me.coins ||= 0; store.set('me', me);
let cart = store.get('cart', []); if (!Array.isArray(cart)) cart = [];
let products = [], feed = [];
const rm = n => 'RM' + Number(n).toFixed(2);
const rmv = n => 'RM' + (Number(n) % 1 ? Number(n).toFixed(2) : Number(n)); // short form for whole-ringgit vouchers
const voucherFor = p => Math.min(5, Math.max(1, Math.round(p.price * 0.2)));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const productById = id => products.find(p => p.id === id);
const gameFor = id => feed.find(f => f.product?.id === id);
const ICON = {
  arrow: '<svg class="arrow" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
};

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2400);
}
function saveMe() { store.set('me', me); }

// ---------- routing ----------
let route = { name: 'home' };
let depth = 0; // in-app history entries we pushed, so Back knows whether history.back() stays in the app
function nav(hash) { depth++; location.hash = hash; }
function back() { if (depth > 0) { depth--; history.back(); } else location.hash = ''; }
function parseHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith('p/')) return { name: 'product', id: h.slice(2) };
  if (h === 'play' || h.startsWith('play/')) return { name: 'play', slug: h.split('/')[1] };
  if (h === 'mall' || h === 'inbox' || h === 'me') return { name: h };
  return { name: 'home' };
}
function render() {
  const prev = route.name;
  route = parseHash();
  closeSheet();
  for (const n of ['home', 'mall', 'play', 'inbox', 'me', 'product']) $('#s-' + n).hidden = route.name !== n;
  if (route.name === 'me') renderMe();
  frame.classList.toggle('in-play', route.name === 'play');
  frame.classList.toggle('no-tabs', route.name === 'product');
  $$('.tabbar [data-tab]').forEach(a => a.classList.toggle('on', a.dataset.tab === route.name));
  if (route.name === 'play') {
    let i = route.slug ? feed.findIndex(f => f.slug === route.slug) : current;
    if (i < 0) i = current;
    if (unseen && !route.slug) { i = 0; unseen = false; $('#new-pill').hidden = true; }
    const feedEl = $('#feed');
    setFeedTop(i * feedEl.clientHeight);
    if (prev !== 'play' || i !== current) activate(i, true);
  } else {
    if (prev === 'play') { closeEnd(); pauseAll(); }
  }
  if (route.name === 'product') renderProduct(route.id);
}
addEventListener('hashchange', render);
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (a) { e.preventDefault(); const h = a.getAttribute('href').slice(1); if (h !== location.hash.slice(1)) nav(h); return; }
  if (e.target.closest('[data-back]')) return back();
  if (e.target.closest('[data-cart]')) return openCart();
  if (e.target.closest('[data-soon]')) return toast('Not part of this demo');
  const t = e.target.closest('[data-product]'); if (t) return nav('p/' + t.dataset.product);
});

// ---------- home ----------
function renderHome() {
  const q = $('#q').value.trim().toLowerCase();
  const list = products.filter(p => !q || p.title.toLowerCase().includes(q) || p.shop.toLowerCase().includes(q));
  $('#grid').innerHTML = list.map(tileHtml).join('');
  $('#mall-grid').innerHTML = [...products].sort((a, b) => b.price - a.price).map(p => tileHtml(p, true)).join('');
  $('#empty-q').hidden = list.length > 0;
  $('#flash').innerHTML = products.slice(0, 8).map((p, k) => { const pct = [40, 25, 50, 30, 45, 35, 20, 55][k]; const left = [82, 64, 91, 47, 73, 58, 88, 39][k];
    return `<button class="fl" data-product="${esc(p.id)}"><div class="ph"><img src="${esc(p.photo)}" alt="" loading="lazy"><span class="off">-${pct}%</span></div>
      <div class="fp">${rm(p.price * (1 - pct / 100))}</div><div class="fbar"><i style="width:${left}%"></i><span>${left > 80 ? 'SELLING FAST' : left + '% SOLD'}</span></div></button>`; }).join('');
  $('#w-coins').textContent = `${me.coins} Coins`;
  const nv = Object.keys(me.vouchers).length; $('#w-vouchers').textContent = nv ? `${nv} Voucher${nv > 1 ? 's' : ''}` : 'Vouchers';
}
$('#q').addEventListener('input', renderHome);
function tileHtml(p, mall) {
  return `<button class="tile" data-product="${esc(p.id)}">
    <div class="ph"><img src="${esc(p.photo)}" alt="" loading="lazy">${mall || p.price > 30 ? '<span class="mall">Mall</span>' : ''}</div>
    <div class="tb"><div class="tt">${esc(p.title)}</div><div class="tags"><span>Free shipping</span>${p.price < 20 ? '<span>COD</span>' : ''}</div>
    <div class="row"><span class="tp num"><small>RM</small>${Number(p.price).toFixed(2)}</span><span class="ts">${esc(p.sold)} sold</span></div></div></button>`;
}
const CATS = [['Free Shipping', '#26aa99', '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.6"/><circle cx="17" cy="17.5" r="1.6"/>'],
  ['Vouchers', '#ee4d2d', '<path d="M4 8a2 2 0 002-2h12a2 2 0 002 2v2a2 2 0 000 4v2a2 2 0 00-2 2H6a2 2 0 00-2-2v-2a2 2 0 000-4z"/>'],
  ['Coins Rewards', '#f5a300', '<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10.5h5"/>'],
  ['Mall', '#d0011b', '<path d="M4 9l1.5-5h13L20 9M4 9h16v11H4z"/>'],
  ['Flash Deals', '#ee4d2d', '<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>'],
  ['Food', '#ff7337', '<path d="M5 3v8a3 3 0 006 0V3M8 3v18M17 3c-2 2-2 6 0 8v10"/>'],
  ['Top Up', '#2673dd', '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'],
  ['Fashion', '#c13584', '<path d="M8 3l4 3 4-3 4 4-3 3v11H7V10L4 7z"/>'],
  ['Home & Living', '#26aa99', '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>'],
  ['Beauty', '#e64980', '<path d="M9 21h6V11H9zM10 11V6l4-3v8"/>']];
$('#cats').innerHTML = CATS.map(([n, c, d]) => `<button class="cat" data-soon><i><svg viewBox="0 0 24 24" style="stroke:${c}">${d}</svg></i>${n}</button>`).join('');
// banner carousel
let heroI = 0; setInterval(() => { if (route.name !== 'home') return; heroI = (heroI + 1) % 4; $('#hero-track').style.transform = `translateX(-${heroI * 100}%)`; $$('#dots i').forEach((d, k) => d.classList.toggle('on', k === heroI)); }, 3500);
// flash deal countdown
let flEnd = Date.now() + 2 * 3600e3 + 14 * 60e3 + 9e3;
setInterval(() => { const s = Math.max(0, Math.round((flEnd - Date.now()) / 1000)); $('#fl-clock').textContent = [s / 3600 | 0, s / 60 % 60 | 0, s % 60].map(n => String(n).padStart(2, '0')).join(':'); }, 1000);
function renderMe() {
  $('#me-name').textContent = me.name; $('#me-coins').textContent = me.coins;
  $('#me-vouchers').textContent = Object.keys(me.vouchers).length; $('#me-cart').textContent = cart.reduce((a, c) => a + c.qty, 0);
}
$('#inbox').innerHTML = [['🚚', 'Your order is on the way', 'Striped Ankle Socks, 5 pairs will arrive tomorrow.', '2h ago'],
  ['🎉', '12.12 Birthday Sale starts at midnight', 'Up to 90% off and free shipping on everything.', '5h ago'],
  ['🪙', 'Coins credited', 'You earned coins from your last purchase.', 'Yesterday'],
  ['🎮', 'New in Play', 'Swipe through mini-games and win vouchers.', '2 days ago']]
  .map(([i, b, s, t]) => `<div class="note"><i>${i}</i><div><b>${b}</b><span>${s}</span><small>${t}</small></div></div>`).join('');

// ---------- product page ----------
function renderProduct(id) {
  const p = productById(id);
  const pp = $('#pp');
  if (!p) { pp.innerHTML = '<p class="muted" style="padding:24px 16px">Product not found.</p>'; $('#pp-add').hidden = true; return; }
  const v = me.vouchers[id] || 0;
  pp.scrollTop = 0;
  pp.innerHTML = `
    <div class="pp-photo"><img src="${esc(p.photo)}" alt=""></div>
    <div class="pp-info">
      <div class="pp-price num">${v
        ? `<span class="now">${rm(p.price - v)}</span><s>${rm(p.price)}</s><span class="vtag">${rmv(v)} voucher applied</span>`
        : `<span class="now">${rm(p.price)}</span>`}</div>
      <h1 class="pp-title">${esc(p.title)}</h1>
      <div class="pp-meta"><span class="stars">★★★★★</span><span>4.9</span><span>${esc(p.sold)} sold</span></div>
    </div>
    ${v ? `<div class="pp-won"><i>Voucher</i><span>You won ${rmv(v)} off in Play. It's applied at checkout.</span></div>` : ''}
    <div class="pp-shop"><span class="av">KA</span><div><b>${esc(p.shop)}</b><span>Active 3 minutes ago · Kuala Lumpur</span></div><span class="view">View shop</span></div>
    <div class="pp-desc"><b>Product description</b>${esc(p.blurb)}</div>`;
  const add = $('#pp-add'); add.hidden = false;
  add.onclick = () => addToCart(p.id);
  $('#pp-buy').onclick = () => { addToCart(p.id, true); openCart(); };
}

// ---------- cart ----------
function addToCart(id, quiet) {
  const line = cart.find(c => c.id === id);
  if (line) line.qty++; else cart.push({ id, qty: 1 });
  store.set('cart', cart); renderBadge();
  if (!quiet) toast(me.vouchers[id] ? `Added with your ${rmv(me.vouchers[id])} voucher` : 'Added to cart');
}
function renderBadge() {
  const n = cart.reduce((a, c) => a + c.qty, 0);
  $$('.bag .badge').forEach(b => { b.hidden = !n; b.textContent = n; });
}
function openCart() {
  const sheet = $('#cart');
  let sub = 0, save = 0;
  const count = cart.reduce((a, c) => a + c.qty, 0);
  const rows = cart.map(c => {
    const p = productById(c.id); if (!p) return '';
    const v = me.vouchers[c.id] || 0; sub += p.price * c.qty; save += v;
    return `<button class="cart-row" data-product="${esc(p.id)}"><img src="${esc(p.photo)}" alt="">
      <div class="rt"><div class="rn">${esc(p.title)}</div>${v ? `<span class="tag accent rv">${rmv(v)} voucher</span>` : `<div class="muted" style="font-size:13px;margin-top:2px">Qty ${c.qty}</div>`}</div>
      <div class="rp num"><b>${rm(p.price * c.qty - v)}</b>${v ? `<s>${rm(p.price * c.qty)}</s>` : ''}${v && c.qty > 1 ? `<small> ×${c.qty}</small>` : ''}</div></button>`;
  }).join('');
  sheet.innerHTML = `<div class="grab"></div>
    <div class="head"><span class="h2">Cart</span><span class="label grow" style="margin-left:10px">${count} item${count === 1 ? '' : 's'}</span><button class="icon-btn" data-close-cart aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    ${cart.length ? `<div class="rows">${rows}</div>
    <div class="cart-sum num">
      <div class="r"><span>Subtotal</span><span>${rm(sub)}</span></div>
      ${save ? `<div class="r save"><span>Game vouchers</span><span>−${rm(save)}</span></div>` : ''}
      <div class="r tot"><span>Total</span><span>${rm(Math.max(0, sub - save))}</span></div>
      <button class="btn btn-primary btn-block" id="checkout">Checkout</button>
    </div>` : `<div class="cart-empty"><p>Your cart is empty.</p><a class="btn btn-primary" href="#">Continue shopping</a></div>`}`;
  sheet.hidden = false; $('#scrim').hidden = false;
  const co = $('#checkout'); if (co) co.onclick = () => toast('Demo: no payment');
}
function closeSheet() { $('#cart').hidden = true; $('#scrim').hidden = true; }
$('#scrim').onclick = closeSheet;
document.addEventListener('click', e => { if (e.target.closest('[data-close-cart]')) closeSheet(); });

// ---------- feed ----------
let slides = []; let current = 0; let io;
const lastScore = {};
const liked = store.get('liked', {});
const likeBase = slug => 300 + [...slug].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7) % 2400;
const kfmt = n => n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
function slideHtml(item) {
  const p = item.product || {};
  const n = likeBase(item.slug) + (liked[item.slug] ? 1 : 0);
  return `<div class="slide" data-slug="${esc(item.slug)}">
    <div class="loading"></div>
    ${item.isNew || item.generated ? '<span class="tag new">New</span>' : ''}
    <div class="sl-ui">
      <button class="like${liked[item.slug] ? ' on' : ''}" data-like="${esc(item.slug)}" aria-label="Like"><svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/></svg><span>${kfmt(n)}</span></button>
      <button class="strip" data-product="${esc(p.id)}">
        <div class="st"><b>${esc(p.title)}</b><span class="num">${rm(p.price)}</span></div>
        <span class="win">Win ${rmv(voucherFor(p))} off</span>
      </button>
    </div>
  </div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-like]'); if (!b) return;
  const s = b.dataset.like; liked[s] = !liked[s]; store.set('liked', liked);
  b.classList.toggle('on', liked[s]); b.querySelector('span').textContent = kfmt(likeBase(s) + (liked[s] ? 1 : 0));
});

function indexSlides() { slides = $$('#feed .slide'); slides.forEach((s, i) => { s.dataset.i = i; }); }
function renderFeed() {
  const el = $('#feed');
  el.innerHTML = feed.map(slideHtml).join('');
  indexSlides();
  io?.disconnect();
  io = new IntersectionObserver(entries => {
    for (const en of entries) if (en.isIntersecting && en.intersectionRatio > 0.6) activate(Number(en.target.dataset.i));
  }, { root: el, threshold: [0.6] });
  slides.forEach(s => io.observe(s));
}
function frameFor(i) {
  const s = slides[i]; if (!s) return null;
  let f = s.querySelector('iframe');
  if (!f) {
    f = document.createElement('iframe');
    f.src = `/play/${encodeURIComponent(feed[i].slug)}`;
    f.setAttribute('sandbox', 'allow-scripts');
    f.setAttribute('allow', 'autoplay');
    f.title = feed[i].title;
    s.prepend(f);
  }
  return f;
}
function send(i, type) { slides[i]?.querySelector('iframe')?.contentWindow?.postMessage({ source: 'pg-host', type }, '*'); }
function activate(i, force) {
  if (i < 0 || i >= slides.length) return;
  if (i === current && !force && slides[i]?.querySelector('iframe')) return;
  closeEnd(); frame.classList.remove('playing-round');
  current = i;
  if (route.name !== 'play') return;
  history.replaceState(null, '', '#play/' + feed[i].slug);
  slides.forEach((s, k) => {
    const f = s.querySelector('iframe');
    if (Math.abs(k - i) > 1 && f) f.remove();
    else if (k !== i && f) send(k, 'pause');
  });
  frameFor(i - 1); frameFor(i); frameFor(i + 1);
  slides[i].classList.remove('hide-chrome');
  activatedAt = Date.now();
  send(i, 'resume'); send(i, 'reset'); scheduleAuto(i, AUTO_MS);
}
// Give the shopper a beat to read the product strip before the round starts.
const AUTO_MS = 300; // the strip stays up through the 3-2-1, so no long wait (avoids a lingering TAP TO PLAY)
let autoT, chromeT, activatedAt = 0;
function scheduleAuto(i, ms) {
  clearTimeout(autoT); clearTimeout(chromeT);
  autoT = setTimeout(() => { if (i === current && route.name === 'play' && $('#endcard').hidden) send(i, 'autostart'); }, Math.max(0, ms));
}
function pauseAll() { slides.forEach((s, k) => send(k, 'pause')); }
// Desktop (mouse/trackpad): any native scroll, e.g. a wheel over a game iframe, steps exactly one slide.
const finePointer = matchMedia('(pointer: fine)').matches;
let progUntil = 0;
function setFeedTop(top) { progUntil = Date.now() + 300; $('#feed').scrollTop = top; }
$('#feed').addEventListener('scroll', () => {
  if (!finePointer || Date.now() < progUntil || route.name !== 'play') return;
  const el = $('#feed'); const d = el.scrollTop - current * el.clientHeight;
  if (Math.abs(d) > 2) scrollToIndex(current + Math.sign(d));
}, { passive: true });
function scrollToIndex(i) {
  const el = $('#feed'); i = Math.max(0, Math.min(slides.length - 1, i));
  progUntil = Date.now() + 800;
  el.scrollTo({ top: i * el.clientHeight, behavior: 'smooth' });
}
addEventListener('keydown', e => {
  if (route.name !== 'play' || e.target.closest?.('input')) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); scrollToIndex(current + 1); }
  if (e.key === 'ArrowUp') { e.preventDefault(); scrollToIndex(current - 1); }
});
let wheelLock = 0;
$('#s-play').addEventListener('wheel', e => {
  if (!$('#endcard').hidden) return;
  e.preventDefault();
  if (Math.abs(e.deltaY) < 12 || Date.now() < wheelLock) return;
  wheelLock = Date.now() + 650;
  scrollToIndex(current + (e.deltaY > 0 ? 1 : -1));
}, { passive: false });
$('#new-pill').onclick = () => { $('#new-pill').hidden = true; scrollToIndex(0); };

// messages from games
addEventListener('message', e => {
  const m = e.data || {}; if (m.source !== 'pg') return;
  const i = slides.findIndex(s => s.querySelector('iframe')?.contentWindow === e.source);
  if (i < 0) return;
  const slug = feed[i].slug;
  if (m.type === 'swipe' && i === current) scrollToIndex(current + (m.dir > 0 ? 1 : -1));
  if (m.type === 'ready' && i === current && route.name === 'play' && $('#endcard').hidden) scheduleAuto(i, AUTO_MS - (Date.now() - activatedAt));
  if (m.type === 'start') {
    frame.classList.add('playing-round'); $('#new-pill').hidden = true; if (i === current) closeEnd(true);
    // keep the product strip up through the 3-2-1, then get out of the game's way
    clearTimeout(chromeT); chromeT = setTimeout(() => slides[i]?.classList.add('hide-chrome'), 2600);
  }
  if (m.type === 'end') { frame.classList.remove('playing-round');
    lastScore[slug] = Math.round(Number(m.score) || 0);
    if (i === current && route.name === 'play') { clearTimeout(showTimer); showTimer = setTimeout(() => showEnd(feed.findIndex(f => f.slug === slug), lastScore[slug]), 900); }
  }
  if (m.type === 'tap' && i === current && lastScore[slug] != null) showEnd(i, lastScore[slug]);
});
let showTimer;

// ---------- end card ----------
let endTimers = [];
function later(ms, fn) { endTimers.push(setTimeout(fn, ms)); }
function closeEnd(keepChrome) {
  clearTimeout(showTimer); if (!keepChrome) clearTimeout(chromeT);
  endTimers.forEach(clearTimeout); endTimers = [];
  const ec = $('#endcard'); ec.hidden = true; ec.innerHTML = '';
  if (!keepChrome) slides[current]?.classList.remove('hide-chrome');
}
function showEnd(i, score) {
  if (i !== current || route.name !== 'play') return;
  closeEnd(true);
  const item = feed[i], p = item.product;
  const coins = Math.max(1, Math.round(score / 10));
  const target = Number(item.target) || 0;
  const won = score >= target;
  const v = voucherFor(p);
  const ec = $('#endcard');
  ec.innerHTML = `<div class="ec-in">
    <div class="ec-score seq"><div class="label">Score</div><b id="ec-n">0</b></div>
    <div class="ec-coins seq"><i></i>+${coins} coins</div>
    <div class="ec-stage" id="ec-stage">
      <div class="ec-glow"></div><div class="ec-rays"></div><div class="ec-flash"></div>
      <div class="mbox" id="mbox"><div class="lid"></div><div class="body"></div><div class="q">?</div></div>
      <div class="ec-reveal"><img src="${esc(p.photo)}" alt=""></div>
    </div>
    <div class="ticket seq ${won ? '' : 'locked'}">
      <div class="amt">${won ? rmv(v) : ICON.lock}</div>
      <div class="tx"><div class="label">${won ? 'Voucher unlocked' : `${target - score} pts to go`}</div>
        <b>${won ? esc(p.title) : `Beat ${target} for ${rmv(v)} off`}</b></div>
    </div>
    <div class="ec-rank seq" id="ec-rank">${won ? '&nbsp;' : score >= target / 2 ? 'So close!' : 'Give it another go'}</div>
    <div class="ec-actions seq">${won
      ? `<button class="btn btn-primary btn-block" id="ec-see">See product</button>
      <div class="row"><button class="btn" id="ec-again">Play again</button><button class="btn" id="ec-next">Next ↓</button></div>`
      : `<button class="btn btn-primary btn-block" id="ec-again">Play again</button>
      <div class="row"><button class="btn" id="ec-see">See product</button><button class="btn" id="ec-next">Next ↓</button></div>`}
    </div></div>`;
  ec.hidden = false;
  me.coins += coins;
  if (won) me.vouchers[p.id] = Math.max(me.vouchers[p.id] || 0, v);
  saveMe();
  const rankP = fetch('/api/plays', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slug: item.slug, score, name: me.name }) })
    .then(r => r.json()).catch(() => null);
  const seq = ec.querySelectorAll('.seq');
  const box = $('#mbox'), stage = $('#ec-stage');
  // 0.0 score counts up · 0.45 coins · 0.8 box drops · 1.1 shakes · 2.0 opens + reveal · 2.7 voucher · 3.1 rank · 3.5 actions
  seq[0].classList.add('in'); countUp($('#ec-n'), score, 600);
  later(450, () => seq[1].classList.add('in'));
  later(800, () => box.classList.add('in'));
  later(1150, () => { box.classList.remove('in'); box.classList.add('shake'); });
  later(2000, () => { box.classList.remove('shake'); box.classList.add('opened'); stage.classList.add('open'); sparks(stage); confetti(ec); });
  later(2700, () => seq[2].classList.add('in'));
  later(3100, async () => {
    const r = await rankP; const el = $('#ec-rank'); if (!el) return;
    if (!won) { el.classList.add('in'); return; } // a last-place rank after a loss reads badly on stage
    el.innerHTML = r?.rank ? `You're <b>#${r.rank}</b> of ${r.total}` : `${me.coins} coins total`;
    el.classList.add('in');
  });
  later(3500, () => seq[4].classList.add('in'));
  $('#ec-see').onclick = () => nav('p/' + p.id);
  $('#ec-again').onclick = () => { closeEnd(); send(current, 'reset'); };
  $('#ec-next').onclick = () => { closeEnd(); scrollToIndex(current + 1); };
}
function countUp(el, to, ms) {
  const t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / ms); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1 && el.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function sparks(stage) {
  for (let k = 0; k < 12; k++) {
    const s = document.createElement('i'); s.className = 'spark';
    const a = (k / 12) * Math.PI * 2, d = 140 + Math.random() * 60;
    s.style.setProperty('--dx', `calc(-50% + ${Math.cos(a) * d}px)`); s.style.setProperty('--dy', `calc(-50% + ${Math.sin(a) * d}px)`);
    s.style.animationDelay = Math.random() * 0.12 + 's';
    stage.appendChild(s); setTimeout(() => s.remove(), 1200);
  }
}
function confetti(ec) {
  const colors = ['#ff5a1f', '#ffd23f', '#fffdf8', '#18a957', '#3ec1d3'];
  for (let k = 0; k < 48; k++) {
    const c = document.createElement('i'); c.className = 'confetti';
    c.style.left = Math.random() * 100 + '%'; c.style.background = colors[k % colors.length];
    c.style.animationDuration = 1.8 + Math.random() * 1.6 + 's'; c.style.animationDelay = Math.random() * 0.3 + 's';
    ec.appendChild(c); setTimeout(() => c.remove(), 4000);
  }
}

// ---------- live updates: a seller publishes a new game ----------
let es, unseen = false;
const skipped = new Set(); // older duplicate-product games left out of the feed at boot; resync must not re-add them
async function resync() {
  const list = await fetch('/api/feed').then(r => r.json()).catch(() => null);
  if (list) [...list].reverse().forEach(onPublished); // onPublished skips known slugs
}
function listen() {
  es?.close(); es = new EventSource('/api/events');
  es.addEventListener('open', resync);
  es.addEventListener('published', e => { try { onPublished(JSON.parse(e.data)); } catch {} });
  es.addEventListener('reset', () => location.reload());
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && es) { if (es.readyState === 2) listen(); else resync(); } });
setInterval(() => { if (es && es.readyState === 2) listen(); }, 3000);
function onPublished(item) {
  if (!item?.product || skipped.has(item.slug) || feed.some(f => f.slug === item.slug)) return;
  item.isNew = true;
  feed.unshift(item);
  const el = $('#feed');
  el.insertAdjacentHTML('afterbegin', slideHtml(item));
  indexSlides(); io?.observe(slides[0]);
  current += 1;
  setFeedTop(current * el.clientHeight); // keep the slide the shopper is on
  renderHome();
  toast(`New game from ${item.product.shop}: ${item.title}`);
  if (route.name === 'play') $('#new-pill').hidden = false; else unseen = true;
}
window.__pasar = { onPublished }; // test hook (scripts/flow-shop.mjs)

// ---------- boot ----------
(async () => {
  try {
    [products, feed] = await Promise.all([fetch('/api/products').then(r => r.json()), fetch('/api/feed').then(r => r.json())]);
  } catch { toast('Connecting…'); setTimeout(() => location.reload(), 2500); return; }
  // one game per product: the newest (server lists newest first) wins, so the feed stays short
  const seen = new Set();
  feed = (feed || []).filter(f => {
    const keep = f.product && !seen.has(f.product.id);
    if (keep) seen.add(f.product.id); else skipped.add(f.slug);
    return keep;
  });
  renderHome(); renderFeed(); renderBadge(); listen();
  render();
})();
