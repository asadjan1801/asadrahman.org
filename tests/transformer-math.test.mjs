import test from 'node:test';
import assert from 'node:assert/strict';
import T from '../teaching/ai-built-environment/interactive-lab/transformer-math.js';

test('position encoding follows the sine and cosine formula', () => {
  const pe = T.tfPositionEncoding(4, 6);
  assert.deepEqual(pe[0], [0, 1, 0, 1, 0, 1]);
  assert.equal(pe[3][0], Math.sin(3));
  assert.equal(pe[3][5], Math.cos(3 / 10000 ** (4 / 6)));
});

test('parameter counts match published models', () => {
  assert.equal(T.tfParameters({ d: 768, layers: 12, vocab: 50257, context: 1024 }).total, 124_439_808); // GPT-2 small
  assert.equal(T.tfParameters({ d: 768, layers: 12, patch: 16, context: 196, classes: 1000 }).total, 86_567_656); // ViT-B/16
  const gpt3 = T.tfParameters({ d: 12288, layers: 96, vocab: 50257, context: 2048 }).total;
  assert.ok(Math.abs(gpt3 / 175e9 - 1) < 0.01, String(gpt3));
});

test('backpropagation matches finite differences for every parameter group', () => {
  for (const options of [{}, { causal: true }, { position: false }]) {
    const model = T.tfCreate({ vocab: 5, length: 4, d: 6, hidden: 7, seed: 4 });
    const batch = T.tfBatch('reverse', 3, T.tfRandom(9), { vocab: 5, length: 4 });
    const { gradients } = T.tfLossAndGradients(model, batch, options), h = 1e-5;
    for (const [key, values] of Object.entries(model.parameters)) for (const index of [0, Math.floor(values.length / 2), values.length - 1]) {
      const original = values[index];
      values[index] = original + h; const up = T.tfLossAndGradients(model, batch, options).loss;
      values[index] = original - h; const down = T.tfLossAndGradients(model, batch, options).loss;
      values[index] = original;
      const numeric = (up - down) / (2 * h);
      assert.ok(Math.abs(numeric - gradients[key][index]) < 1e-6, `${key}[${index}] ${numeric} vs ${gradients[key][index]}`);
    }
  }
});

const train = (task, options, steps = 120) => {
  const model = T.tfCreate({ seed: 1 }), random = T.tfRandom(7);
  for (let i = 0; i < steps; i++) T.tfTrainStep(model, T.tfBatch(task, 24, random), options);
  return T.tfLossAndGradients(model, T.tfBatch(task, 60, T.tfRandom(99)), options).accuracy;
};

test('the tiny transformer learns to reverse, but not without positions or with a causal mask', () => {
  assert.ok(train('reverse', {}) > 0.95);
  assert.ok(train('reverse', { position: false }) < 0.4);
  const masked = train('reverse', { causal: true });
  assert.ok(masked > 0.4 && masked < 0.7, String(masked));
});
