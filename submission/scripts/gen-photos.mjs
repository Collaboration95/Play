// Generates realistic listing photos for data/products.json with gpt-image. node --env-file=../.env scripts/gen-photos.mjs [id...]
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
const products = JSON.parse(await readFile(new URL('../data/products.json', import.meta.url)));
const only = process.argv.slice(2);
const model = process.env.IMAGE_MODEL || 'gpt-image-2.6-flare';
async function one(p) {
  const out = new URL(`../web${p.photo}`, import.meta.url);
  if (existsSync(out) && !only.length) return console.log('skip', p.id);
  const prompt = `Clean e-commerce product photo for an online marketplace listing: ${p.title}. ${p.blurb} Main colour ${p.color}${p.accent ? `, accent ${p.accent}` : ''}${p.logoText ? `, small embroidered logo letter "${p.logoText}" in the accent colour` : ''}. Single product, centred, soft studio light, soft shadow, plain very light warm-grey background, photorealistic, square, no text, no watermark.`;
  const r = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, prompt, size: '1024x1024', quality: 'medium', output_format: 'jpeg', n: 1 }),
  });
  const j = await r.json();
  if (!r.ok) return console.error('fail', p.id, r.status, JSON.stringify(j).slice(0, 300));
  await writeFile(out, Buffer.from(j.data[0].b64_json, 'base64'));
  console.log('ok', p.id);
}
await Promise.all(products.filter(p => !only.length || only.includes(p.id)).map(one));
