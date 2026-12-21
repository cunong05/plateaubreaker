'use strict';
const $ = id => document.getElementById(id);
let current = null;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const badge = s => `<span class="badge b-${esc(s)}">${esc(String(s).replace('_', ' '))}</span>`;

async function load(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
  render(await r.json());
}
function render(d) {
  current = d;
  $('report').hidden = false;
  $('demoBanner').hidden = !d.demo;
  const m = d.mainLift;
  $('verdict').innerHTML = m ? `<h2>${esc(m.exerciseName)} ${badge(m.status)}</h2>
    <p>${m.status === 'insufficient_data' ? esc(m.reason) :
      `Trend <b>${m.trendPctPerWeek}% per week</b> over ${m.weeksAnalyzed} weeks, ${m.sessionsAnalyzed} sessions. Best e1RM ${m.bestE1rmStart} → ${m.bestE1rmEnd} kg. Confidence: <b>${esc(m.confidence)}</b>.`}</p>`
    : '<h2>No weighted lifts found yet</h2><p>Log a few weighted sessions in Hevy, then come back.</p>';
  $('causes').innerHTML = (d.topCauses || []).map((c, i) => `<div class="card cause">
    <div class="score">#${i + 1}</div><h3>${esc(c.cause)}</h3>
    <p>${esc(c.evidence)}</p><p>Confidence: <b>${esc(c.confidence)}</b></p>
    <p class="next"><b>Next experiment:</b> ${esc(c.nextAction)}</p></div>`).join('') ||
    '<div class="card">Not enough data to rank causes yet. That is an honest answer, not a missing feature.</div>';
  $('consistency').innerHTML = `<h3>Consistency</h3><div class="big">${d.consistencyScore}/100</div><p>Against your own pattern over the last 8 weeks.</p>`;
  $('balance').innerHTML = `<h3>Muscle volume, last 4 weeks</h3>` +
    (d.muscleBalance || []).slice(0, 8).map(b => `<div class="bar-row"><span>${esc(b.muscleGroup)}</span><span class="bar"><i style="width:${b.sharePct}%"></i></span><span>${b.hardSets4w} sets</span></div>`).join('') +
    `<p class="privacy">${d.mappingCoveragePct}% of sets mapped to a muscle group.</p>`;
  $('lifts').innerHTML = `<h3>All lifts checked</h3><table><tr><th>Lift</th><th>Status</th><th>Trend/wk</th></tr>` +
    (d.lifts || []).map(l => `<tr><td>${esc(l.exerciseName)}</td><td>${badge(l.status)}</td><td>${l.trendPctPerWeek ?? '—'}%</td></tr>`).join('') + '</table>';
  drawCard();
  $('report').scrollIntoView({ behavior: 'smooth' });
}
function wrap(ctx, text, x, y, maxW, lh) {
  const words = String(text).split(' '); let line = '';
  for (const w of words) { if (ctx.measureText(line + w).width > maxW) { ctx.fillText(line, x, y); y += lh; line = ''; } line += w + ' '; }
  ctx.fillText(line, x, y); return y + lh;
}
function drawCard() {
  const c = $('shareCanvas'), ctx = c.getContext('2d'), d = current;
  ctx.fillStyle = '#2e1a33'; ctx.fillRect(0, 0, 640, 800);
  ctx.fillStyle = '#e4572e'; ctx.fillRect(0, 0, 640, 18);
  ctx.fillStyle = '#fff8f0'; ctx.font = '800 34px system-ui';
  let y = wrap(ctx, 'My PlateauBreaker result', 48, 90, 540, 42);
  if (d && d.demo) { ctx.fillStyle = '#ffe3b3'; ctx.font = '800 24px system-ui'; y = wrap(ctx, 'SAMPLE DATA', 48, y + 8, 540, 32); }
  const sc = d && d.shareCard;
  ctx.fillStyle = '#fff'; ctx.font = '700 40px system-ui';
  y = wrap(ctx, sc ? sc.headline : 'No plateau verdict yet', 48, y + 30, 540, 50);
  ctx.font = '400 28px system-ui'; ctx.fillStyle = '#e8ddf2';
  if (sc) {
    y = wrap(ctx, `Likely cause: ${sc.mainCause}`, 48, y + 26, 540, 38);
    y = wrap(ctx, `Next: ${sc.nextAction}`, 48, y + 16, 540, 38);
    ctx.font = '800 30px system-ui'; ctx.fillStyle = '#d8f3c5';
    y = wrap(ctx, `Consistency ${sc.consistencyScore}/100`, 48, y + 26, 540, 40);
  }
  ctx.font = '700 26px system-ui'; ctx.fillStyle = '#ffb59d';
  wrap(ctx, 'Check your plateau with PlateauBreaker', 48, 730, 540, 34);
}
$('demoBtn').onclick = () => load('/api/demo').catch(showErr);
$('downloadBtn').onclick = () => { const a = document.createElement('a'); a.download = 'plateaubreaker-card.png'; a.href = $('shareCanvas').toDataURL('image/png'); a.click(); };
$('copyBtn').onclick = async () => {
  const sc = current && current.shareCard;
  const text = sc ? `${sc.headline}. Likely cause: ${sc.mainCause}. Next: ${sc.nextAction} Check your plateau with PlateauBreaker: ${location.href}` : location.href;
  await navigator.clipboard.writeText(text); $('copyBtn').textContent = 'Copied';
};
$('hideNumbers').onchange = drawCard;
function showErr(e) { $('error').hidden = false; $('error').textContent = 'Something went wrong: ' + e.message; }

(async () => {
  const q = new URLSearchParams(location.search);
  const errs = { access_denied: 'Hevy connection was declined. You can retry any time.', bad_state: 'Connection check failed. Please retry.', oauth_not_configured: 'Hevy connection is not configured yet on this deployment. Try the sample report.' };
  if (q.get('error')) { $('error').hidden = false; $('error').textContent = errs[q.get('error')] || q.get('error'); }
  const st = await fetch('/api/status').then(r => r.json()).catch(() => ({}));
  if (!st.oauthReady) $('connectBtn').textContent = 'Connect Hevy (setup pending)';
  if (q.get('connected')) { $('logout').hidden = false; load('/api/analyze').catch(showErr); }
})();
