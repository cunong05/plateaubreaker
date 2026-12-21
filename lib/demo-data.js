// Clearly labelled SAMPLE data for demo mode. Not a real user.
'use strict';
function demoData(now = new Date()) {
  const sessions = [], body = [];
  const day = 86400000;
  const iso = d => new Date(now.getTime() - d * day).toISOString();
  // Bench: flat 80kg x5 for 10 weeks, once a week (frequency cause)
  for (let w = 9; w >= 0; w--) sessions.push({ date: iso(w * 7 + 1), exerciseId: 'bench', exerciseName: 'Bench Press',
    sets: [{ weightKg: 60, reps: 8, type: 'warmup' }, { weightKg: 80, reps: 5 }, { weightKg: 80, reps: 5 }, { weightKg: 75, reps: 6 }] });
  // Squat: progressing 100 -> 118 over 10 weeks, twice a week
  for (let w = 9; w >= 0; w--) for (const off of [3, 6]) sessions.push({ date: iso(w * 7 + off), exerciseId: 'squat', exerciseName: 'Squat',
    sets: [{ weightKg: 100 + (9 - w) * 2, reps: 5 }, { weightKg: 100 + (9 - w) * 2, reps: 5 }, { weightKg: 90 + (9 - w) * 2, reps: 6 }] });
  // Rows + lateral raises for balance
  for (let w = 9; w >= 0; w--) sessions.push({ date: iso(w * 7 + 4), exerciseId: 'row', exerciseName: 'Barbell Row',
    sets: [{ weightKg: 70, reps: 8 }, { weightKg: 70, reps: 8 }, { weightKg: 70, reps: 7 }] });
  for (let w = 9; w >= 0; w -= 2) sessions.push({ date: iso(w * 7 + 2), exerciseId: 'lat', exerciseName: 'Lateral Raise',
    sets: [{ weightKg: 10, reps: 12 }, { weightKg: 10, reps: 12 }] });
  for (let w = 8; w >= 0; w -= 2) body.push({ date: iso(w * 7), weightKg: 82 - (8 - w) * 0.3 });
  return { sessions, bodyMeasurements: body, templates: {} };
}
module.exports = { demoData };
