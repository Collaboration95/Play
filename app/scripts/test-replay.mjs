// Determinism test for the reference module's pure replay(). Usage: node scripts/test-replay.mjs
import assert from 'node:assert/strict'
import { replay, tapTimeForPct } from '../public/games/perfect-fill@0.2.0.js'

const pkg = (difficulty, params = {}) => ({
  id: 'pkg-test', gameTemplate: 'perfect-fill',
  gameConfig: { difficulty, durationSeconds: 20, templateParams: { targetLabel: '750ml', targetValue: 750, unit: 'ml', ...params } },
})
const run = (seed, p, inputs) => replay({ seed, pkg: p }, { inputs, durationMs: 20000 }).score

let n = 0
const test = (name, fn) => { fn(); n++; console.log(`PASS ${name}`) }

test('same inputs -> same score', () => {
  for (const d of ['easy', 'medium', 'hard']) {
    const inputs = [{ t: 2345, kind: 'tap' }]
    assert.equal(run(7, pkg(d), inputs), run(7, pkg(d), inputs))
  }
})
test('perfect tap scores 100 on every difficulty', () => {
  for (const d of ['easy', 'medium', 'hard']) assert.equal(run(1, pkg(d), [{ t: tapTimeForPct(pkg(d).gameConfig), kind: 'tap' }]), 100)
})
test('seed may differ but score stays valid (score is seed-independent by design)', () => {
  const inputs = [{ t: 3100, kind: 'tap' }]
  assert.equal(run(1, pkg('easy'), inputs), run(987654, pkg('easy'), inputs))
})
test('score is an integer in 0..100 for many inputs', () => {
  for (let t = 0; t <= 20000; t += 37) {
    for (const d of ['easy', 'medium', 'hard']) {
      const s = run(t, pkg(d, { targetPct: 20 + (t % 70) }), [{ t, kind: 'tap' }])
      assert.ok(Number.isInteger(s) && s >= 0 && s <= 100, `t=${t} d=${d} s=${s}`)
    }
  }
})
test('no tap -> 0, only the first tap counts', () => {
  assert.equal(run(1, pkg('easy'), []), 0)
  const perfect = tapTimeForPct(pkg('easy').gameConfig)
  assert.equal(run(1, pkg('easy'), [{ t: perfect, kind: 'tap' }, { t: 100, kind: 'tap' }]), 100)
})
test('difficulty and templateParams change the score', () => {
  const inputs = [{ t: 4500, kind: 'tap' }]
  assert.notEqual(run(1, pkg('easy'), inputs), run(1, pkg('hard'), inputs))
  assert.notEqual(run(1, pkg('easy'), inputs), run(1, pkg('easy', { targetPct: 50 }), inputs))
})
console.log(`\n${n} tests passed`)
