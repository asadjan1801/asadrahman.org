import test from 'node:test';
import assert from 'node:assert/strict';
import A from '../teaching/ai-built-environment/interactive-lab/attention-math.js';

const close = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≉ ${expected}`);
const strongest = row => row.indexOf(Math.max(...row));

test('attention reproduces a hand calculation with identity projections', () => {
  const identity = [[1, 0], [0, 1]], x = [[1, 0], [0, 2]];
  const out = A.attnForward(x, { wq: identity, wk: identity, wv: identity });
  assert.deepEqual(out.scores, [[1, 0], [0, 4]]);
  const w = Math.exp(1 / Math.SQRT2) / (Math.exp(1 / Math.SQRT2) + 1);
  close(out.weights[0][0], w); close(out.z[0][0], w); close(out.z[0][1], 2 * (1 - w));
});

test('every attention row sums to 1, with and without the causal mask', () => {
  for (const sentence of Object.values(A.ATTN_SENTENCES)) for (const head of Object.values(A.ATTN_HEADS)) for (const causal of [false, true]) {
    const { weights } = A.attnForward(A.attnEmbed(sentence), head, { causal });
    weights.forEach((row, query) => {
      close(row.reduce((a, b) => a + b, 0), 1);
      if (causal) row.forEach((weight, key) => { if (key > query) assert.equal(weight, 0); });
    });
  }
});

test('the prepared heads do the job their names promise', () => {
  const { tokens } = A.ATTN_SENTENCES.beam, x = A.attnEmbed(A.ATTN_SENTENCES.beam);
  const focus = (head, word) => tokens[strongest(A.attnForward(x, A.ATTN_HEADS[head]).weights[tokens.indexOf(word)])];
  assert.equal(focus('object', 'bends'), 'beam');
  assert.equal(focus('load', 'bends'), 'heavy');
  assert.equal(focus('load', 'heavy'), 'bends');
  for (const sentence of Object.values(A.ATTN_SENTENCES)) {
    const { weights } = A.attnForward(A.attnEmbed(sentence), A.ATTN_HEADS.previous);
    weights.slice(1).forEach((row, index) => assert.equal(strongest(row), index));
  }
});

test('raw dot products spread like √d_k; scaling keeps the spread near 1', () => {
  for (const dk of [4, 64, 256]) {
    const trial = A.attnScaleTrial(dk, 8, 400, 3);
    close(trial.std / Math.sqrt(dk), 1, 0.08); close(trial.scaledStd, 1, 0.08);
  }
  const wide = A.attnScaleTrial(256, 8, 400, 3);
  assert.ok(wide.rawMax > 0.9 && wide.scaledMax < 0.5, `${wide.rawMax} ${wide.scaledMax}`);
});
