import test from 'node:test';
import assert from 'node:assert/strict';
import D from '../teaching/structural-dynamics/interactive-lab/dynamics-math.js';

const close = (actual, expected, tolerance, label = '') => assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} ≉ ${expected}`);
const relative = (actual, expected, share, label) => close(actual, expected, share * Math.abs(expected), label);

/* An independent fine-step Runge–Kutta solution of mü + cu̇ + ku = p(t). */
function rungeKutta({ m, k, c }, load, [u0, v0], duration, steps) {
  const h = duration / steps, f = (u, v, t) => (load(t) - c * v - k * u) / m, out = [[u0, v0]];
  let u = u0, v = v0;
  for (let i = 0; i < steps; i++) {
    const t = i * h, a1 = f(u, v, t), v2 = v + h / 2 * a1, a2 = f(u + h / 2 * v, v2, t + h / 2), v3 = v + h / 2 * a2;
    const a3 = f(u + h / 2 * v2, v3, t + h / 2), v4 = v + h * a3, a4 = f(u + h * v3, v4, t + h);
    u += h / 6 * (v + 2 * v2 + 2 * v3 + v4); v += h / 6 * (a1 + 2 * a2 + 2 * a3 + a4); out.push([u, v]);
  }
  return out;
}

test('free vibration matches direct integration for every damping class', () => {
  for (const c of [0, 20, 200, 400]) {
    const path = rungeKutta({ m: 10, k: 1000, c }, () => 0, [.1, .5], 3, 3000);
    for (let i = 0; i <= 3000; i += 150) close(D.freeCalc({ m: 10, k: 1000, c, x0: .1, v0: .5 }, i / 1000).x, path[i][0], 1e-8, `c=${c}`);
  }
});

test('forced vibration matches direct integration below, at and above resonance', () => {
  for (const r of [.5, 1, 2.2]) {
    const v = { m: 10, k: 1000, z: .05, F: 50, r }, path = rungeKutta({ m: 10, k: 1000, c: 10 }, t => 50 * Math.sin(r * 10 * t), [0, 0], 6, 6000);
    for (let i = 0; i <= 6000; i += 200) close(D.forcedTime(v, i / 1000).total, path[i][0], 1e-8, `β=${r}`);
  }
  close(D.forcedCalc({ m: 1, k: 1, F: 1, z: .005, r: 1 }).M, 100, 1e-9);
});

test('half-power bandwidth recovers light damping, and isolation starts at β = √2', () => {
  const q = D.hpCalc(.02, 3); relative((q.f2 - q.f1) / 6, .02, .02);
  for (const z of [.01, .1, .3]) close(D.tr(z, Math.SQRT2), 1, 1e-9);
});

test('pulse, impulse and Fourier results match closed forms', () => {
  const base = { m: 10, k: 1000, z: 0, P: 100, horizon: 4 };
  close(D.nonPeriodicData({ ...base, duration: .25 }, 'pulse').max.value, 2 * Math.sin(Math.PI * .25), 3e-3); // R = 2 sin(π td/T)
  close(D.nonPeriodicData({ ...base, duration: 1.25 }, 'pulse').max.value, 2, 3e-3);
  close(D.nonPeriodicData({ ...base, duration: 1.5 }, 'ramp').max.value, 1 + 1 / (1.5 * Math.PI), 3e-3);      // 1 + |sin(π tr/T)|/(π tr/T)
  const square = D.fourierCoeffs('square', 5); close(square.b[1], 4 / Math.PI, 1e-4); close(square.b[3], 4 / (3 * Math.PI), 1e-4); close(square.b[2], 0, 1e-9);
});

test('direct integration converges at second order and central difference has its stability limit', () => {
  const v = { m: 10, k: 1000, z: .05, P: 100, duration: .4 }, error = (dtRatio, method) => D.numericalData({ ...v, dtRatio }, 'step', 'left', method).errI;
  for (const method of ['linear', 'average', 'central']) { const order = Math.log2(error(.05, method) / error(.025, method)); assert.ok(order > 1.8 && order < 2.2, `${method}: order ${order}`); }
  for (const dtRatio of [.013, .3, .325]) { const q = D.numericalData({ ...v, dtRatio }, 'step', 'left'); close(q.dt / q.T, dtRatio, 1e-12, 'the step is used as entered'); assert.ok(q.t[q.n] <= 4 * q.T * (1 + 1e-9)); }
  assert.equal(D.numericalData({ ...v, dtRatio: .31 }, 'step', 'left', 'central').diverged, false);
  assert.equal(D.numericalData({ ...v, dtRatio: .325 }, 'step', 'left', 'central').diverged, true);
});

test('the yielding structure conserves energy, and its permanent offset is zero while elastic', () => {
  const v = { m: 10, k: 1000, z: .03, P: 180, fy: 100, alpha: .02, duration: .8, dtRatio: .001 }, q = D.nonlinearResponse(v, 'blast');
  let work = 0, damped = 0;
  for (let i = 0; i < q.n; i++) { work += (q.p[i] + q.p[i + 1]) / 2 * (q.u[i + 1] - q.u[i]); damped += q.c * (q.vel[i] ** 2 + q.vel[i + 1] ** 2) / 2 * q.dt; }
  const H = v.alpha * v.k / (1 - v.alpha), stored = .5 * v.m * q.vel[q.n] ** 2 + .5 * q.fs[q.n] ** 2 / v.k + .5 * H * q.up[q.n] ** 2;
  relative(damped + stored + q.Eh, work, 1e-3); assert.ok(q.up[q.n] > .1);
  const elastic = D.nonlinearResponse({ ...v, fy: 1000, dtRatio: .02 }, 'blast'); assert.equal(elastic.up[elastic.n], 0);
  elastic.u.forEach((u, i) => close(u, elastic.elastic.u[i], 1e-9));
});

test('spectral ordinates match direct integration, and the broadband record is broadband', () => {
  const record = D.builtInMotion('broadband'), dt = record.t[1], duration = record.t.at(-1);
  const ground = t => { const i = Math.min(record.t.length - 2, Math.floor(t / dt)), f = t / dt - i; return record.a[i] + f * (record.a[i + 1] - record.a[i]); };
  for (const T of [.1, .5, 2]) {
    const w = 2 * Math.PI / T, path = rungeKutta({ m: 1, k: w * w, c: 2 * .05 * w }, t => -ground(t), [0, 0], duration, 24000);
    relative(D.groundResponse(record, T, .05).D, D.peakOf(path.map(x => x[0])), .01, `T=${T}`);
  }
  close(D.peakOf(record.a) / 9.81, .35, 1e-9);
  const share = (f1, f2) => { let sum = 0; for (let f = f1; f < f2; f += .1) { let a = 0, b = 0; record.a.forEach((x, i) => { a += x * Math.cos(2 * Math.PI * f * record.t[i]); b += x * Math.sin(2 * Math.PI * f * record.t[i]); }); sum += a * a + b * b; } return sum; };
  const total = share(.1, 12), bands = [[.3, 1.5], [1.5, 3], [3, 5], [5, 10]].map(([a, b]) => share(a, b) / total); bands.forEach((x, i) => assert.ok(x > .05 && x < .7, `band ${i}: ${x}`));
});

test('building modes match the closed form for a uniform shear building', () => {
  const M = D.mdofModel({ N: 5, m: 50, k: 40, taper: 1 });
  M.modes.forEach((mode, i) => relative(mode.w, 2 * Math.sqrt(40e6 / 50e3) * Math.sin((2 * i + 1) * Math.PI / 22), 1e-9));
  close(M.modes.reduce((sum, mode) => sum + mode.share, 0), 1, 1e-9);
  const one = D.mdofModel({ N: 2, m: 50, k: 40, taper: 1 }), two = D.modesCalc({ m1: 5e4, m2: 5e4, k1: 4e7, k2: 4e7 }); one.modes.forEach((mode, i) => relative(mode.w, two.w[i], 1e-9));
  const record = D.builtInMotion('shock'), response = D.mdofResponse(M, record, .05); assert.ok(response.floorComb[4].srss > 0); relative(response.floorComb[4].srss, response.env[4], .15);
});

test('Den Hartog tuning gives the textbook peak for an undamped structure', () => {
  const mu = .05, best = D.denHartog(mu); let peak = 0;
  for (let r = .7; r < 1.3; r += .0005) peak = Math.max(peak, D.tmdCalc({ mp: 1000, kp: 1000, zp: 1e-9, mt: 1000 * mu, tune: best.tune, zt: best.zeta }, r).with * 1e6);
  relative(peak, Math.sqrt(1 + 2 / mu), .02);
});

test('axis labels are exact, evenly spaced and inside the axis', () => {
  for (const max of [.0043, .31, 1, 1.15, 2.7, 4, 10.8, 25, 108, 573, 62000, 3.5e6, 2e-5]) for (const target of [1.6, 2.6, 5.5]) {
    const ticks = D.axisTicks(max, target); assert.ok(ticks.length >= 2 && ticks.length <= 8, `${max}: ${ticks.length}`);
    ticks.forEach((tick, i) => { close(Number(tick.label), tick.value, 1e-9 * max, `label at ${max}`); close(tick.value, i * ticks[1].value, 1e-9 * max); assert.ok(tick.value <= max * (1 + 1e-9)); });
  }
});

test('a frequency sweep reaches the true resonance peak at very light damping', () => {
  for (const z of [.001, .005, .02]) { const peak = 1 / (2 * z * Math.sqrt(1 - z * z)), top = Math.max(...D.sweepPoints(3, [Math.sqrt(1 - 2 * z * z)], z).map(r => D.forcedCalc({ k: 1, F: 1, z }, r).M)); relative(top, peak, 1e-3); }
});

const wave = Array.from({ length: 200 }, (_, i) => .3 * Math.sin(i / 7));
const peer = header => `PEER NGA STRONG MOTION DATABASE RECORD\nTEST EVENT, STATION, 000\nACCELERATION TIME SERIES IN UNITS OF G\n${header}\n` + Array.from({ length: 40 }, (_, i) => '  ' + wave.slice(5 * i, 5 * i + 5).map(x => x.toExponential(7)).join('  ')).join('\n');

test('PEER records are read in order with the time step from the header', () => {
  for (const header of ['NPTS=   200, DT=   .0050 SEC', '  200   0.0050    NPTS, DT']) {
    const record = D.parseMotion(peer(header)); assert.equal(record.error, undefined); assert.equal(record.unit, 'g'); assert.equal(record.note, '');
    assert.equal(record.a.length, 200); close(record.t[199], .995, 1e-12); wave.forEach((x, i) => close(record.a[i], x, 1e-7));
  }
  assert.match(D.parseMotion(peer('NPTS= 4000, DT= .005 SEC')).note, /promises 4000 values, but the file has 200/);
  assert.match(D.parseMotion(peer('NPTS= 200, DT= .005 SEC').replace('ACCELERATION', 'VELOCITY')).error, /velocity/);
});

test('two-column records work, and anything ambiguous is refused with a reason', () => {
  for (const separator of [',', ', ', '\t', ';', '  ']) {
    const record = D.parseMotion('time' + separator + 'acc\r\n' + wave.map((x, i) => (i * .02).toFixed(2) + separator + x).join('\r\n')); assert.equal(record.error, undefined, separator); close(record.a[50], wave[50], 1e-12); close(record.t[50], 1, 1e-9);
  }
  const values = peer('').split('\n').slice(5).join('\n');
  assert.match(D.parseMotion(values).error, /must be time and must increase/);           // PEER values without their header
  assert.match(D.parseMotion(wave.join('\n')).error, /Only one column/);
  assert.match(D.parseMotion('0 0\n0.1 1\n0.2 abc\n0.3 2').error, /not a row of numbers/);
  assert.match(D.parseMotion('hello').error, /At least three rows/);
  const even = D.resampleMotion({ t: [2, 2.1, 2.2], a: [0, 1, 0] }, 9.81); close(even.a[1], 9.81, 1e-6); close(even.t[2], .2, 1e-12);
});

test('phase angle and force balance follow the lecture relations', () => {
  for (const z of [.01, .05, .2, .5, .99]) {
    close(D.forcedCalc({ m: 1, k: 1, F: 1, z, r: 1 }).phi, Math.PI / 2, 1e-12, 'θ = 90° at β = 1');
    assert.ok(D.forcedCalc({ m: 1, k: 1, F: 1, z, r: .5 }).phi < Math.PI / 2 && D.forcedCalc({ m: 1, k: 1, F: 1, z, r: 2 }).phi > Math.PI / 2);
    for (const r of [.3, .9, 1.7, 3]) relative(Math.hypot(1 - r * r, 2 * z * r), 1 / D.forcedCalc({ m: 1, k: 1, F: 1, z, r }).M, 1e-12, 'the three forces balance the load');
  }
});

test('maximum response against pulse duration and rise time matches the undamped closed forms', () => {
  for (const x of [.02, .125, .25, .4]) { const q = D.shockMaximum('pulse', x, 0); close(q.value, 2 * Math.sin(Math.PI * x), 1e-4, `pulse ${x}`); close(q.time, .25 + x / 2, 5e-3, 'time of maximum'); }
  for (const x of [.5, .8, 1.5, 4]) { const q = D.shockMaximum('pulse', x, 0); close(q.value, 2, 1e-4); close(q.time, .5, 5e-3); }
  for (const x of [.01, .5, 1, 1.5, 2, 3.4]) close(D.shockMaximum('ramp', x, 0).value, 1 + Math.abs(Math.sin(Math.PI * x)) / (Math.PI * x), 1e-4, `ramp ${x}`);
  close(D.shockMaximum('step', 1, .05).value, 1 + Math.exp(-.05 * Math.PI / Math.sqrt(1 - .05 ** 2)), 1e-4, 'damped step');
});

test('the maximum-response curve agrees with the time history it summarises', () => {
  for (const type of ['step', 'pulse', 'ramp', 'impulse', 'arbitrary']) for (const duration of [.1, .6, 1.7]) for (const z of [0, .05, .3]) {
    const history = D.nonPeriodicData({ m: 10, k: 1000, z, P: 100, duration, horizon: 6 }, type).max.value;
    relative(D.shockMaximum(type, duration, z).value, Math.abs(history), .006, `${type}, ${duration} Tₙ, ξ = ${z}`);
  }
});

test('the El Centro record is complete and gives NOAA’s own published spectrum', () => {
  const motion = D.builtInMotion('elcentro'), peak = motion.a.findIndex(x => Math.abs(x) === D.peakOf(motion.a));
  assert.equal(motion.a.length, 2688); close(D.peakOf(motion.a), 3.4169531, 1e-3, 'peak acceleration in the record header'); close(motion.t[peak], 2.12, 1e-9, 'time of the peak');
  close(D.integrateGround(motion.a.map(x => x), .02).endV - .0466421, -.0201, 2e-3, 'the ground was already moving when the recorder started');
  /* Spectral deformation D in inches from NOAA file USACA09, record 1, for ξ = 2, 5, 10 and 20%. */
  const published = { .05: [.0139, .0114, .00983, .0086], .1: [.0782, .0544, .0469, .0401], .2: [.358, .254, .206, .172], .5: [2.48, 2.02, 1.69, 1.3], 1: [6.62, 5.04, 3.43, 2.26], 2: [8.84, 6.96, 5.79, 4.72], 3: [14.8, 10.1, 8.03, 5.68], 4: [7.79, 7.13, 6.23, 4.91] };
  for (const [T, row] of Object.entries(published)) row.forEach((inches, i) => relative(D.groundResponse(motion, +T, [.02, .05, .1, .2][i]).D, inches * .0254, .03, `Tₙ = ${T} s`));
});

test('short periods find the true peak, and the spectrum and the time history agree', () => {
  const t = Array.from({ length: 151 }, (_, i) => i * .02), a = t.map(x => 3 * Math.sin(2 * Math.PI * x / .5)), wn = 2 * Math.PI / .06;
  const path = rungeKutta({ m: 1, k: wn * wn, c: 2 * .02 * wn }, x => { const i = Math.min(149, Math.floor(x / .02 + 1e-9)); return -(a[i] + (a[i + 1] - a[i]) * (x / .02 - i)); }, [0, 0], 3, 60000);
  relative(D.groundResponse({ t, a }, .06, .02).D, D.peakOf(path.map(p => p[0])), .006, 'Tₙ = 0.06 s with a 0.02 s record');
  const motion = D.builtInMotion('elcentro'), q = D.groundResponse(motion, .07, .05); assert.equal(q.u.length, motion.t.length);
  for (const T of [.03, .07, .4, 2]) relative(D.peakDeformation(motion, T, .05), D.groundResponse(motion, T, .05).D, 1e-9);
});

test('the combined spectrum meets the ground peaks at both ends', () => {
  for (const kind of ['broadband', 'resonant']) {
    const motion = D.builtInMotion(kind), peaks = D.groundPeaks(motion), curve = D.spectrumFromRecord(motion, .05, .02, peaks.longestPeriod, 60);
    assert.equal(peaks.longestPeriod, 50); relative(curve[0].A, peaks.A, .02, `${kind}: A → PGA`); relative(curve.at(-1).D, peaks.D, .1, `${kind}: D → PGD`);
    for (const p of curve) { relative(p.V, 2 * Math.PI / p.T * p.D, 1e-9); relative(p.A, 2 * Math.PI / p.T * p.V, 1e-9); }
  }
  const recorded = D.groundPeaks(D.builtInMotion('elcentro')); close(recorded.V, .3345, 1e-3); close(recorded.D, .1087, 1e-3); assert.equal(recorded.longestPeriod, 10);
  const drifting = D.groundPeaks(D.builtInMotion('shock')); assert.ok(Number.isNaN(drifting.D)); assert.equal(drifting.longestPeriod, 10);
});
