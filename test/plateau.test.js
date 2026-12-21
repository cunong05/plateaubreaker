'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { analyze, classify, e1rm, mapMuscles } = require('../lib/plateau');
const { demoData } = require('../lib/demo-data');

test('e1rm Epley, reps capped at 12', () => {
  assert.ok(Math.abs(e1rm(100, 5) - 116.67) < 0.1);
  assert.strictEqual(e1rm(100, 13), null);
  assert.strictEqual(e1rm(0, 5), null);
});
test('classification bands per Angle B', () => {
  assert.strictEqual(classify(0.5, 5), 'progressing');
  assert.strictEqual(classify(0.15, 2), 'slowing');
  assert.strictEqual(classify(0.0, 0.5), 'plateau');
  assert.strictEqual(classify(-0.15, 0), 'slowing');
  assert.strictEqual(classify(-0.5, 0), 'regressing');
});
test('muscle mapping curated + template priority + unknown', () => {
  assert.strictEqual(mapMuscles('Bench Press').primary, 'chest');
  assert.strictEqual(mapMuscles('Custom Thing', { primary: 'back', secondary: [] }).primary, 'back');
  assert.strictEqual(mapMuscles('Mystery Move').primary, 'unknown');
});
test('demo data: bench plateau, squat progressing, causes ranked', () => {
  const r = analyze(demoData());
  const bench = r.lifts.find(l => l.exerciseName === 'Bench Press');
  const squat = r.lifts.find(l => l.exerciseName === 'Squat');
  assert.strictEqual(bench.status, 'plateau');
  assert.strictEqual(squat.status, 'progressing');
  assert.strictEqual(r.mainLift.exerciseName, 'Bench Press');
  assert.ok(r.topCauses.length >= 1 && r.topCauses.length <= 3);
  assert.ok(r.topCauses.every(c => c.evidence && c.nextAction));
  assert.ok(r.shareCard.headline.includes('Bench Press'));
  assert.ok(r.mappingCoveragePct > 70);
});
test('insufficient data is honest', () => {
  const r = analyze({ sessions: [{ date: new Date().toISOString(), exerciseId: 'x', exerciseName: 'Bench Press', sets: [{ weightKg: 80, reps: 5 }] }] });
  assert.strictEqual(r.lifts[0].status, 'insufficient_data');
  assert.deepStrictEqual(r.topCauses, []);
});
