// Hevy API client. OAuth per https://developers.hevy.com/authentication (verified 21 Dec 2026).
'use strict';
const API = 'https://api.hevyapp.com/v1';

async function apiGet(path, token) {
  const r = await fetch(API + path, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Hevy API ${path} -> ${r.status}`);
  return r.json();
}

async function fetchAll(token) {
  const workouts = [];
  for (let page = 1; page <= 20; page++) {
    const d = await apiGet(`/workouts?page=${page}&pageSize=10`, token);
    const list = d.workouts || d.data || [];
    workouts.push(...list);
    if (list.length < 10) break;
    const oldest = list[list.length - 1];
    if (oldest && (Date.now() - new Date(oldest.start_time || oldest.created_at)) > 120 * 86400000) break;
  }
  let templates = {}, body = [];
  try {
    const t = await apiGet('/exercise_templates?page=1&pageSize=100', token);
    for (const x of (t.exercise_templates || t.data || [])) templates[x.id] = {
      primary: x.primary_muscle_group, secondary: x.secondary_muscle_groups || [] };
  } catch { /* mapping falls back to curated dictionary */ }
  try {
    const b = await apiGet('/body_measurements?page=1&pageSize=50', token);
    body = (b.body_measurements || b.data || []).map(x => ({ date: x.date, weightKg: x.weight_kg }));
  } catch { /* body context optional */ }
  const sessions = [];
  for (const w of workouts) for (const ex of (w.exercises || [])) sessions.push({
    date: w.start_time || w.created_at, exerciseId: ex.exercise_template_id, exerciseName: ex.title,
    sets: (ex.sets || []).map(s => ({ weightKg: s.weight_kg, reps: s.reps, type: s.type })),
  });
  return { sessions, bodyMeasurements: body, templates };
}

async function exchangeCode(code) {
  const body = new URLSearchParams({ grant_type: 'authorization_code', code,
    client_id: process.env.HEVY_CLIENT_ID, client_secret: process.env.HEVY_CLIENT_SECRET });
  const r = await fetch('https://hevy.com/api/token', { method: 'POST', body });
  if (!r.ok) throw new Error(`Token exchange -> ${r.status}`);
  return r.json();
}
module.exports = { fetchAll, exchangeCode };
