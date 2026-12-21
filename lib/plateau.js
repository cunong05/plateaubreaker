// PlateauBreaker engine, per Angle B model.
// Input: normalized sessions [{date, exerciseId, exerciseName, sets:[{weightKg,reps,type}]}]
//        bodyMeasurements [{date, weightKg}], templates {id:{primary,secondary[]}}
'use strict';

const MUSCLE_ALIASES = [
  [/bench|chest press|pec deck|chest fly|push.?up|dips? \(chest/i, ['chest', ['triceps', 'shoulders']]],
  [/incline|decline/i, ['chest', ['triceps', 'shoulders']]],
  [/overhead press|shoulder press|military|lateral raise|front raise|arnold/i, ['shoulders', ['triceps']]],
  [/tricep|skull|pushdown|close.?grip/i, ['triceps', []]],
  [/bicep|curl/i, ['biceps', ['forearms']]],
  [/deadlift|romanian|rdl|good morning/i, ['hamstrings', ['glutes', 'back']]],
  [/squat|leg press|hack squat|lunge|leg extension/i, ['quadriceps', ['glutes']]],
  [/leg curl|hamstring/i, ['hamstrings', []]],
  [/hip thrust|glute/i, ['glutes', ['hamstrings']]],
  [/calf|calves/i, ['calves', []]],
  [/row|pull.?up|chin|lat pulldown|pulldown/i, ['back', ['biceps']]],
  [/crunch|plank|ab |core|sit.?up/i, ['core', []]],
  [/wrist|forearm|farmer/i, ['forearms', []]],
];

function mapMuscles(name, template) {
  if (template && template.primary) {
    return { primary: String(template.primary).toLowerCase(), secondary: (template.secondary || []).map(s => String(s).toLowerCase()) };
  }
  for (const [re, [p, s]] of MUSCLE_ALIASES) if (re.test(name || '')) return { primary: p, secondary: s };
  return { primary: 'unknown', secondary: [] };
}

const e1rm = (w, r) => (w > 0 && r >= 1 && r <= 12) ? w * (1 + r / 30) : null;

function sessionMetrics(s) {
  const sets = (s.sets || []).filter(x => x && x.reps > 0 && x.type !== 'warmup');
  let best = null, topW = 0, topR = 0, vol = 0;
  for (const x of sets) {
    const e = e1rm(x.weightKg || 0, x.reps);
    if (e && (!best || e > best)) best = e;
    if ((x.weightKg || 0) > topW) { topW = x.weightKg; topR = x.reps; }
    vol += (x.weightKg || 0) * x.reps;
  }
  const hard = sets.filter(x => topW > 0 && (x.weightKg || 0) >= 0.7 * topW).length;
  return { date: s.date, bestE1rm: best, topWeight: topW, topReps: topR, volumeLoad: vol, hardSets: hard, totalReps: sets.reduce((a, x) => a + x.reps, 0) };
}

function linTrendPctPerWeek(points) { // [{tDays, y}]
  const n = points.length; if (n < 2) return 0;
  const mx = points.reduce((a, p) => a + p.tDays, 0) / n;
  const my = points.reduce((a, p) => a + p.y, 0) / n;
  let num = 0, den = 0;
  for (const p of points) { num += (p.tDays - mx) * (p.y - my); den += (p.tDays - mx) ** 2; }
  if (!den || !my) return 0;
  return (num / den) * 7 / my * 100;
}

function classify(trend, halfGainPct) {
  if (trend > 0.25) return 'progressing';
  if (trend >= 0.10) return 'slowing';
  if (trend >= -0.10) return halfGainPct < 1 ? 'plateau' : 'slowing';
  if (trend >= -0.25) return 'slowing';
  return 'regressing';
}

const DAY = 86400000;
const daysBetween = (a, b) => (new Date(b) - new Date(a)) / DAY;

function analyzeExercise(name, sessions, now) {
  const ms = sessions.map(sessionMetrics).filter(m => m.bestE1rm).sort((a, b) => new Date(a.date) - new Date(b.date));
  const base = { exerciseName: name, sessionsAnalyzed: ms.length, series: ms.map(m => ({ date: m.date, e1rm: +m.bestE1rm.toFixed(1), topWeight: m.topWeight, topReps: m.topReps, hardSets: m.hardSets })) };
  if (ms.length < 6) return { ...base, status: 'insufficient_data', reason: `Needs at least 6 weighted sessions, found ${ms.length}.` };
  const spanDays = daysBetween(ms[0].date, ms[ms.length - 1].date);
  if (spanDays < 42) return { ...base, status: 'insufficient_data', reason: `Needs at least 6 weeks of history, found ${(spanDays / 7).toFixed(1)} weeks.` };
  if (daysBetween(ms[ms.length - 1].date, now) > 21) return { ...base, status: 'insufficient_data', reason: 'Last session is over 21 days ago, data is stale.' };
  const t0 = new Date(ms[0].date).getTime();
  const trend = linTrendPctPerWeek(ms.map(m => ({ tDays: (new Date(m.date) - t0) / DAY, y: m.bestE1rm })));
  const half = Math.floor(ms.length / 2);
  const bestEarly = Math.max(...ms.slice(0, half).map(m => m.bestE1rm));
  const bestLate = Math.max(...ms.slice(half).map(m => m.bestE1rm));
  const halfGain = (bestLate - bestEarly) / bestEarly * 100;
  const gaps = ms.slice(1).map((m, i) => daysBetween(ms[i].date, m.date));
  const regular = gaps.every(g => g <= 14);
  const confidence = (ms.length >= 10 && spanDays >= 56 && regular) ? 'high' : (ms.length >= 6 && spanDays >= 42) ? 'medium' : 'low';
  return {
    ...base, status: classify(trend, halfGain), confidence,
    weeksAnalyzed: +(spanDays / 7).toFixed(1), lastSessionDate: ms[ms.length - 1].date,
    trendPctPerWeek: +trend.toFixed(2), bestE1rmStart: +bestEarly.toFixed(1), bestE1rmEnd: +bestLate.toFixed(1),
    sessionsPerWeek: +(ms.length / (spanDays / 7)).toFixed(2),
    recentTop: ms.slice(-4).map(m => `${m.topWeight}x${m.topReps}`),
  };
}

function consistencyScore(workoutDates, exerciseDates, now) {
  const cutoff = new Date(now).getTime() - 56 * DAY;
  const dates = [...new Set(workoutDates.map(d => String(d).slice(0, 10)))].filter(d => new Date(d) >= cutoff).sort();
  if (!dates.length) return 0;
  const perWeek = Array(8).fill(0);
  for (const d of dates) { const w = Math.min(7, Math.floor((new Date(d) - cutoff) / (7 * DAY))); perWeek[w]++; }
  const sorted = [...perWeek].sort((a, b) => a - b);
  const median = (sorted[3] + sorted[4]) / 2 || 1;
  const regularity = Math.min(1, (dates.length / 8) / median) * 40;
  let maxGap = 0;
  for (let i = 1; i < dates.length; i++) maxGap = Math.max(maxGap, daysBetween(dates[i - 1], dates[i]));
  const gapScore = (maxGap <= 3 ? 1 : maxGap >= 14 ? 0 : 1 - (maxGap - 3) / 11) * 30;
  const exWeeks = new Set((exerciseDates || []).filter(d => new Date(d) >= cutoff).map(d => Math.floor((new Date(d) - cutoff) / (7 * DAY))));
  return Math.round(regularity + gapScore + (exWeeks.size / 8) * 30);
}

function muscleBalance(sessions, templates, now) {
  const cutoff = new Date(now).getTime() - 28 * DAY;
  const totals = {}; let mapped = 0, all = 0;
  for (const s of sessions) {
    if (new Date(s.date) < cutoff) continue;
    const m = sessionMetrics(s); if (!m.hardSets) continue;
    all += m.hardSets;
    const { primary, secondary } = mapMuscles(s.exerciseName, templates && templates[s.exerciseId]);
    if (primary === 'unknown') continue;
    mapped += m.hardSets;
    totals[primary] = (totals[primary] || 0) + m.hardSets;
    for (const sec of secondary.slice(0, 1)) totals[sec] = (totals[sec] || 0) + m.hardSets * 0.5;
  }
  const sum = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
  return {
    balance: Object.entries(totals).map(([muscleGroup, v]) => ({ muscleGroup, hardSets4w: +v.toFixed(1), sharePct: +(v / sum * 100).toFixed(1) })).sort((a, b) => b.hardSets4w - a.hardSets4w),
    mappingCoveragePct: all ? Math.round(mapped / all * 100) : 0,
  };
}

function rankCauses(lift, ctx) {
  const causes = [];
  const add = (cause, score, evidence, action) => { if (score > 0) causes.push({ cause, score: Math.round(Math.min(100, score)), evidence, nextAction: action }); };
  if (lift.sessionsPerWeek < 1) add('Frequency too low', 90 - lift.sessionsPerWeek * 40,
    `${lift.exerciseName} was trained ${lift.sessionsPerWeek}x per week over ${lift.weeksAnalyzed} weeks.`,
    'Add one lighter session per week for 3 weeks, keep everything else the same, then compare best e1RM.');
  if (ctx.consistency < 50) add('Consistency is low', 100 - ctx.consistency,
    `Consistency score is ${ctx.consistency}/100 over the last 8 weeks.`,
    'Fix two training days per week for the next 3 weeks before changing volume or load.');
  const tops = lift.recentTop || [];
  if (tops.length === 4 && new Set(tops).size === 1) add('Intensity has gone monotonous', 85,
    `Top set was ${tops[0]} in each of the last 4 sessions.`,
    'Next session, try the smallest load increase available, or one extra rep at the same load, for 2 weeks.');
  const bal = Object.fromEntries(ctx.balance.map(b => [b.muscleGroup, b.hardSets4w]));
  const support = { chest: ['triceps', 'shoulders'], quadriceps: ['hamstrings', 'glutes'], back: ['biceps'], shoulders: ['triceps'] }[ctx.primary] || [];
  for (const sup of support) {
    if ((bal[ctx.primary] || 0) > 0 && (bal[sup] || 0) < 0.35 * bal[ctx.primary]) {
      add('Supporting muscle is lagging', 75,
        `${sup} volume is ${bal[sup] || 0} hard sets in 4 weeks vs ${bal[ctx.primary]} for ${ctx.primary}.`,
        `Add 2 sets of a ${sup} exercise twice a week for 3 weeks, change nothing else.`);
      break;
    }
  }
  if (ctx.bodyTrendKg != null && ctx.bodyTrendKg < -1) add('Body weight is moving against strength', 65,
    `Body weight changed ${ctx.bodyTrendKg.toFixed(1)} kg over the measured period (correlation, not proof of cause).`,
    'If strength is the goal, hold body weight steady for 3 weeks and re-check the lift.');
  if (ctx.volumeChangePct != null && ctx.volumeChangePct > 30 && lift.status === 'regressing') add('Volume jumped, fatigue is likely', 80,
    `Training volume rose ${Math.round(ctx.volumeChangePct)}% versus the previous block while performance fell.`,
    'Cut volume by 15% for 2 weeks, keep loads, then compare best e1RM.');
  if (!causes.length) add('Progression has simply slowed', 50,
    `Trend is ${lift.trendPctPerWeek}% per week across ${lift.sessionsAnalyzed} sessions with no single clear factor.`,
    'Run a 3-week experiment: add one back-off set after the top set, then compare best e1RM.');
  return causes.sort((a, b) => b.score - a.score).slice(0, 3)
    .map(c => ({ ...c, confidence: c.score >= 75 ? 'high' : c.score >= 55 ? 'medium' : 'low' }));
}

function analyze({ sessions, bodyMeasurements = [], templates = {}, now = new Date() }) {
  const byExercise = {};
  for (const s of sessions) (byExercise[s.exerciseName] = byExercise[s.exerciseName] || []).push(s);
  const lifts = Object.entries(byExercise).map(([name, ss]) => ({ ...analyzeExercise(name, ss, now), exerciseId: ss[0].exerciseId }))
    .sort((a, b) => (a.status === 'plateau' ? 0 : a.status === 'regressing' ? 1 : 2) - (b.status === 'plateau' ? 0 : b.status === 'regressing' ? 1 : 2) || (a.trendPctPerWeek ?? 9) - (b.trendPctPerWeek ?? 9));
  const workoutDates = sessions.map(s => s.date);
  const main = lifts.find(l => ['plateau', 'regressing', 'slowing'].includes(l.status)) || lifts[0] || null;
  const { balance, mappingCoveragePct } = muscleBalance(sessions, templates, now);
  let result = { lifts, muscleBalance: balance, mappingCoveragePct, mainLift: main, topCauses: [], consistencyScore: 0 };
  if (main && main.status !== 'insufficient_data') {
    result.consistencyScore = consistencyScore(workoutDates, byExercise[main.exerciseName].map(s => s.date), now);
    const bm = bodyMeasurements.filter(b => b.weightKg > 0).sort((a, b) => new Date(a.date) - new Date(b.date));
    const bodyTrendKg = bm.length >= 3 ? bm[bm.length - 1].weightKg - bm[0].weightKg : null;
    const primary = mapMuscles(main.exerciseName, templates[main.exerciseId]).primary;
    result.topCauses = rankCauses(main, { consistency: result.consistencyScore, balance, primary, bodyTrendKg });
    result.shareCard = {
      headline: main.status === 'plateau' ? `${main.exerciseName} has been flat for ${main.weeksAnalyzed} weeks`
        : `${main.exerciseName}: ${main.status}`,
      statusLabel: main.status, consistencyScore: result.consistencyScore,
      mainCause: result.topCauses[0] ? result.topCauses[0].cause : '',
      nextAction: result.topCauses[0] ? result.topCauses[0].nextAction : '',
    };
  }
  return result;
}

module.exports = { analyze, analyzeExercise, classify, consistencyScore, e1rm, linTrendPctPerWeek, mapMuscles, muscleBalance, rankCauses };
