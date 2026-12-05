// Prompt -> playable game. Design (structured) -> write code (streamed) -> headless test -> repair (max 2) -> fallback template.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkGame } from '../scripts/check-game.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const MODEL = process.env.GAME_MODEL || 'gpt-6.2-sol';
const EFFORT = process.env.GAME_EFFORT || 'low';
const MAX_REPAIRS = 2;

const contract = await readFile(join(root, 'GAME-CONTRACT.md'), 'utf8');
const reference = await readFile(join(root, 'games/cap-toss/game.js'), 'utf8');

async function responses(body, onDelta) {
  const r = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(120000),
    body: JSON.stringify({ model: MODEL, reasoning: { effort: EFFORT }, service_tier: process.env.GAME_TIER || 'priority', stream: !!onDelta, ...body }),
  });
  if (!r.ok) throw new Error(`OpenAI ${r.status}: ${(await r.text()).slice(0, 300)}`);
  if (!onDelta) {
    const j = await r.json();
    return j.output.filter(o => o.type === 'message').flatMap(o => o.content).filter(c => c.type === 'output_text').map(c => c.text).join('');
  }
  let text = '', buf = '';
  const dec = new TextDecoder();
  for await (const chunk of r.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const ev = buf.slice(0, i); buf = buf.slice(i + 2);
      const data = ev.split('\n').find(l => l.startsWith('data: '));
      if (!data) continue;
      try {
        const m = JSON.parse(data.slice(6));
        if (m.type === 'response.output_text.delta') { text += m.delta; onDelta(text); }
        if (m.type === 'response.failed' || m.type === 'error') throw new Error(JSON.stringify(m).slice(0, 300));
      } catch (e) { if (String(e.message).startsWith('{')) throw e; }
    }
  }
  return text;
}

const designSchema = {
  type: 'object', additionalProperties: false,
  required: ['reply', 'title', 'howTo', 'mechanic', 'verb', 'benefitLink', 'target', 'music', 'scene', 'plan'],
  properties: {
    reply: { type: 'string', description: 'one or two warm sentences to the seller in chat: what you kept from their idea and the one twist you added. No jargon, max 30 words.' },
    title: { type: 'string', description: '2-3 word punchy game title' },
    howTo: { type: 'string', description: 'max 6 words, imperative, e.g. "Flick the cap onto matching shirts!"' },
    mechanic: { type: 'string', enum: ['flick', 'drag', 'tap', 'hold', 'swipe', 'catch', 'dodge', 'match', 'timing', 'follow'] },
    verb: { type: 'string', description: 'the one thing the player does' },
    benefitLink: { type: 'string', description: 'how the product benefit becomes the mechanic, one sentence' },
    target: { type: 'integer', description: 'score a first-timer just beats, 150-500' },
    music: { type: 'string', enum: ['bouncy', 'chill', 'tense', 'silly'] },
    scene: { type: 'string', description: 'background, characters, what moves, character reactions' },
    plan: { type: 'string', description: 'scoring, stage ramp (0/1/2), hit areas, what happens on success/fail' },
  },
};

function productBrief(p) {
  return `Product: ${p.title} (RM${p.price}) by ${p.shop}. ${p.blurb}\nColours: main ${p.color}, accent ${p.accent}${p.logoText ? `, logo text "${p.logoText}"` : ''}.${p.variants?.length ? ` Variants: ${p.variants.map(v => `${v.name} ${v.color}`).join(', ')}.` : ''}`;
}

const DIRECTOR = `You are the game director inside a seller tool. A small online seller describes, in their own words, a game for ONE of their products. Sellers are not game designers: their idea may be vague, too complex, off-topic or bad. Your job is to turn it into a 20-second hyper-casual mobile game that is genuinely fun AND still feels like THEIR idea.

How to translate the seller's idea:
1. Keep their theme, setting, characters, jokes and words wherever possible. That is what makes them feel heard.
2. Choose exactly ONE proven verb: flick, drag, tap-timing, hold, swipe, catch, dodge, match, follow. If their idea needs several verbs, keep the most fun one.
3. Make the product's real benefit the mechanic (a cap shades or matches, a raincoat keeps people dry, a bottle keeps ice cold). The product must appear as itself in the game, in its real colours and logo.
4. There must be a moving target, instant feedback on every action, a visible ramp-up across 3 stages (0-7 s easy, 7-15 s busy, 15-20 s rush), and characters that react.
5. If the idea is unsafe, mean, or about another brand, keep it light and family-friendly and swap that element out.
6. If they give no idea, pick the most delightful one for this product.
7. It must be codeable in under 300 lines of canvas JS with simple shapes in a bold flat cartoon style (round bean characters, chunky outlines).`;

async function design(product, prompt) {
  const text = await responses({
    instructions: DIRECTOR,
    input: `${productBrief(product)}\n\nSeller's idea: ${prompt || '(none, pick the best idea for this product)'}`,
    text: { format: { type: 'json_schema', name: 'game_design', schema: designSchema, strict: true } },
  });
  return JSON.parse(text);
}

function codePrompt(product, d) {
  return `Write games/<slug>/game.js for this design. Output ONLY JavaScript (no markdown fences, no commentary).

${productBrief(product)}

DESIGN
${JSON.stringify(d, null, 2)}

CONTRACT
${contract}

REFERENCE GAME (house style and quality bar; follow its structure: state in init, ramp with api.stage, juice on every action, product colours from api.product):
${reference}`;
}

function stripFences(s) {
  return s.replace(/^\s*```(?:js|javascript)?\s*/i, '').replace(/```\s*$/i, '').trim();
}

async function writeCode(product, d, onStep) {
  let lastLines = 0;
  const code = await responses({
    instructions: 'You are an expert canvas game programmer. You write one complete, working, juicy game file that follows the contract exactly. Never use external assets, DOM, fetch, or new AudioContext.',
    input: codePrompt(product, d),
  }, text => {
    const lines = text.split('\n').length;
    if (lines - lastLines >= 25) { lastLines = lines; onStep({ kind: 'progress', stage: 'write', text: `Writing game code… ${lines} lines` }); }
  });
  return stripFences(code);
}

async function repair(product, d, code, errors, onStep) {
  onStep({ kind: 'step', stage: 'fix', text: `Fixing: ${errors[0].split('\n')[0].slice(0, 90)}` });
  const fixed = await responses({
    instructions: 'You fix broken canvas mini-games. Return the COMPLETE corrected game.js only, no markdown.',
    input: `${productBrief(product)}\nDESIGN: ${JSON.stringify(d)}\n\nCONTRACT:\n${contract}\n\nThe headless test failed with:\n${errors.slice(0, 5).join('\n')}\n\nCURRENT game.js:\n${code}`,
  });
  return stripFences(fixed);
}

async function tweak(product, meta, code, instruction, onStep) {
  onStep({ kind: 'step', stage: 'write', text: `Applying: “${instruction}”` });
  const out = await responses({
    instructions: 'You edit canvas mini-games following the contract. Apply the requested change, keep everything else working. Return the COMPLETE game.js only, no markdown.',
    input: `${productBrief(product)}\n\nCONTRACT:\n${contract}\n\nCURRENT game.js:\n${code}\n\nCHANGE REQUEST: ${instruction}`,
  }, (() => { let last = 0; return t => { const n = t.split('\n').length; if (n - last >= 25) { last = n; onStep({ kind: 'progress', stage: 'write', text: `Rewriting… ${n} lines` }); } }; })());
  return stripFences(out);
}

async function fallbackFor(product) {
  // a handmade game for the same product, else cap-toss
  const dirs = await readdir(join(root, 'games'), { withFileTypes: true });
  for (const d of dirs) {
    if (!d.isDirectory()) continue;
    const m = JSON.parse(await readFile(join(root, 'games', d.name, 'meta.json'), 'utf8').catch(() => '{}'));
    if (m.productId === product.id && !m.generated && !m.hidden) return { code: await readFile(join(root, 'games', d.name, 'game.js'), 'utf8'), meta: m };
  }
  return { code: reference, meta: JSON.parse(await readFile(join(root, 'games/cap-toss/meta.json'), 'utf8')) };
}

const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'game';

export async function run({ product, prompt, fromDraft, draftsRoot, port, onStep }) {
  const t0 = Date.now();
  const draftId = Math.random().toString(36).slice(2, 8);
  const dir = join(draftsRoot, draftId);
  await mkdir(dir, { recursive: true });
  let meta, code, d, prevCode;

  if (fromDraft) {
    const src = join(draftsRoot, String(fromDraft).replace(/[^a-z0-9]/gi, ''));
    meta = JSON.parse(await readFile(join(src, 'meta.json'), 'utf8'));
    d = meta.design || {};
    prevCode = await readFile(join(src, 'game.js'), 'utf8');
    try { code = await tweak(product, meta, prevCode, prompt, onStep); }
    catch (e) { onStep({ kind: 'step', stage: 'fix', text: 'The AI call failed, so keeping your last version' }); code = prevCode; }
  } else {
    onStep({ kind: 'step', stage: 'design', text: 'Designing the game from your listing…' });
    try { d = await design(product, prompt); }
    catch (e) { onStep({ kind: 'step', stage: 'design', text: 'Design call failed, so using a simple plan' }); d = { reply: 'I kept it simple and fun for your product.', title: product.title.split(',')[0] + ' Dash', howTo: 'Tap to play!', mechanic: 'tap', verb: 'tap', benefitLink: '', target: 300, music: 'bouncy', scene: '', plan: '' }; }
    onStep({ kind: 'step', stage: 'design', text: `Idea: ${d.title}. ${d.benefitLink}`, design: d, reply: d.reply });
    meta = { slug: slugify(d.title), productId: product.id, title: d.title, howTo: d.howTo, mechanic: d.mechanic, target: d.target, music: d.music, design: d, prompt };
    onStep({ kind: 'step', stage: 'write', text: 'Writing game code…' });
    try { code = await writeCode(product, d, onStep); }
    catch (e) { onStep({ kind: 'step', stage: 'test', text: 'Code call failed: ' + String(e.message || e).slice(0, 80), ok: false }); code = 'PG.start({});'; }
  }

  const base = `http://localhost:${port}`;
  let attempt = 0, report;
  while (true) {
    await writeFile(join(dir, 'game.js'), code);
    await writeFile(join(dir, 'meta.json'), JSON.stringify(meta, null, 2));
    onStep({ kind: 'step', stage: 'test', text: attempt ? `Re-testing (try ${attempt + 1})…` : 'Testing in a headless phone: errors, frames, touch, scoring…' });
    report = await checkGame(`${base}/play/draft/${draftId}`, { seconds: 4 });
    if (report.ok) { onStep({ kind: 'step', stage: 'test', text: `Test passed: ${report.frames} frames, scored ${report.maxScore}, 0 errors`, ok: true }); break; }
    onStep({ kind: 'step', stage: 'test', text: `Test failed: ${report.errors[0]?.split('\n')[0].slice(0, 100)}`, ok: false });
    if (attempt >= MAX_REPAIRS && prevCode) {
      await writeFile(join(dir, 'game.js'), prevCode);
      onStep({ kind: 'step', stage: 'fallback', text: "Couldn't make that change safely, so keeping your last version" });
      break;
    }
    if (attempt >= MAX_REPAIRS) {
      onStep({ kind: 'step', stage: 'fallback', text: 'Still failing, so using a tested template for this product' });
      const fb = await fallbackFor(product);
      code = fb.code; meta = { ...fb.meta, slug: meta.slug, title: meta.title || fb.meta.title, productId: product.id, design: d, prompt, fallback: true };
      await writeFile(join(dir, 'game.js'), code);
      await writeFile(join(dir, 'meta.json'), JSON.stringify(meta, null, 2));
      break;
    }
    attempt++;
    try { code = await repair(product, d, code, report.errors, onStep); } catch (e) { attempt = MAX_REPAIRS; }
  }
  onStep({ kind: 'step', stage: 'ready', text: `Ready in ${Math.round((Date.now() - t0) / 1000)} s`, ok: true });
  return { draftId, meta };
}
