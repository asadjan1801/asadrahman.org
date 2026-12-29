import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../teaching/structural-dynamics/interactive-lab/dynamics-content.js';
import D from '../teaching/structural-dynamics/interactive-lab/dynamics-math.js';

/* One worked solution for every challenge, by title. */
const solutions = {
  'Create instantaneous equilibrium': { p: 84 }, 'Control a resonant machine': { r: .85, z: .4 }, 'Create 5% damping': { c: 10 }, 'Isolate the mass': { r: 3, z: .05 },
  'Lower the first mode': { m1: 20, m2: 20 }, 'Hit a target period': { N: 5, k: 86 }, 'Make higher modes matter': { taper: .3 }, 'Tune a light mass damper': { mt: 20, tune: .975, zt: .09 },
  'Estimate light damping': { z: .02, identified: true }, 'Find hidden harmonic resonance': { waveform: 'square', f0: .84 }, 'Make residual vibration govern': { nonLoad: 'pulse', duration: .125 },
  'Apply a load pseudostatically': { nonLoad: 'ramp', duration: 3 }, 'Validate the impulse approximation': { nonLoad: 'impulse', duration: .02, compared: true }, 'Converge two numerical methods': { quadrature: 'simpson', dtRatio: .03 },
  'Break an explicit method': { directMethod: 'central', dtRatio: .325 }, 'Enter the inelastic range': { nlLoad: 'pulse', alpha: .2 }, 'Verify the rigid-system limit': { T: .05 },
  'Build the base-acceleration output model': { ssInput: 'base', ssOutput: 'a' }, 'Limit displacement with damping': { T: .7, z: .15 }
};

test('no challenge is solved before the student starts, and every challenge can be solved', () => {
  assert.equal(C.challenges.length, 19);
  for (const challenge of C.challenges) {
    const start = C.defaultSettings(challenge.m), solution = solutions[challenge.title]; assert.ok(solution, `no solution listed for “${challenge.title}”`);
    for (const key in solution) assert.ok(key in start, `${challenge.title}: unknown setting ${key}`);
    assert.equal(challenge.check(start)[0], false, `“${challenge.title}” passes on the starting values`);
    const [passed, message] = challenge.check({ ...start, ...solution }); assert.ok(passed, `“${challenge.title}”: ${message}`);
  }
});

/* The readout each guided experiment watches, recalculated from the maths. */
const roof = s => D.nonlinearResponse(s, s.nlLoad), measure = {
  formulation: s => D.formulationCalc(s, s.excitation).a, free: s => D.freeCalc(s, 0).wd, forced: s => D.forcedCalc(s).M,
  bandwidth: s => { const q = D.hpCalc(s.z, s.fn); return q.f2 - q.f1; }, base: s => D.tr(s.z, s.r) * s.Y,
  nonperiodic: s => D.nonPeriodicData(s, s.nonLoad).max.value, numerical: s => D.numericalData(s, s.numLoad, s.quadrature, s.directMethod).errI, nonlinear: s => D.peakOf(roof(s).u),
  recordspectrum: s => D.groundResponse(D.builtInMotion(s.gmRecord), s.T, s.z).A, statespace: s => -s.z * Math.sqrt(s.k / s.m), modes: s => D.modesCalc(s).w[0],
  mdof: s => D.mdofModel(s).modes[0].share, tmd: s => C.tmdReduction(s), spectrum: s => D.spectrum(s.T, s.z, s.shape).Sd,
  periodic: s => {
    const c = D.fourierCoeffs(s.waveform, s.N), wn = Math.sqrt(s.k / s.m), response = x => { let u = c.a0; for (let n = 1; n <= s.N; n++) { const b = n * 2 * Math.PI * s.f0 / wn, M = 1 / Math.hypot(1 - b * b, 2 * s.z * b), phase = Math.atan2(2 * s.z * b, 1 - b * b); u += M * (c.a[n] * Math.cos(n * x - phase) + c.b[n] * Math.sin(n * x - phase)); } return u; };
    return D.peakOf(Array.from({ length: 721 }, (_, i) => response(i * Math.PI / 360)));
  }
};

test('every guided experiment changes something and gives the result its explanation claims', () => {
  assert.deepEqual(Object.keys(C.guides).sort(), Object.keys(C.modules).sort());
  for (const [id, guide] of Object.entries(C.guides)) {
    const start = C.guidedStart(id), end = C.guidedEnd(id);
    for (const key of [...Object.keys(guide.start), ...Object.keys(guide.change)]) assert.ok(key in C.defaultSettings(id), `${id}: unknown setting ${key}`);
    for (const key in guide.change) assert.notEqual(start[key], end[key], `${id}: ${key} does not change`);
    const before = measure[id](start), after = measure[id](end), scale = Math.max(Math.abs(before), Math.abs(after));
    const result = Math.abs(after - before) <= .02 * scale ? 'similar' : after > before ? 'increase' : 'decrease'; assert.equal(result, guide.expect, `${id}: ${before} → ${after}`);
    for (const text of [guide.question, guide.why, guide.misconception]) assert.ok(text.length > 40, id);
  }
});

test('starting values, guided values and slider ranges all lie inside the typed limits', () => {
  for (const [id, module] of Object.entries(C.modules)) for (const control of module.controls) {
    const [low, high] = C.typedLimits(id, control); assert.ok(low <= control[3] && high >= control[4], `${id}.${control[0]}`);
    for (const settings of [C.defaultSettings(id), C.guidedStart(id), C.guidedEnd(id)]) assert.ok(settings[control[0]] >= low && settings[control[0]] <= high, `${id}.${control[0]}`);
  }
});
