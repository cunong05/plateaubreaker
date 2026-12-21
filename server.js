// PlateauBreaker server. Plain Node, no dependencies. Secrets only from env.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { analyze } = require('./lib/plateau');
const { demoData } = require('./lib/demo-data');
const { fetchAll, exchangeCode } = require('./lib/hevy');

const PORT = process.env.PORT || 3000;
const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const APP_URL = (process.env.APP_URL || (vercelHost ? `https://${vercelHost}` : `http://localhost:${PORT}`)).replace(/\/$/, '');
const SECRET = process.env.SESSION_SECRET || 'dev-only-change-me';
// Never run OAuth in production with the built-in dev secret.
const oauthReady = () => Boolean(process.env.HEVY_CLIENT_ID && process.env.HEVY_CLIENT_SECRET
  && (!APP_URL.startsWith('https') || process.env.SESSION_SECRET));

const sign = v => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
function setCookie(res, name, value, maxAge = 3600) {
  res.setHeader('Set-Cookie', `${name}=${value}; HttpOnly; Path=/; Max-Age=${maxAge}; SameSite=Lax${APP_URL.startsWith('https') ? '; Secure' : ''}`);
}
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map(s => s.trim().split('=').map(decodeURIComponent)).filter(p => p[0]));
}
function session(req) {
  const raw = cookies(req).pb_session; if (!raw) return null;
  const [v, sig] = raw.split('.');
  if (!v || sign(v) !== sig) return null;
  try { return JSON.parse(Buffer.from(v, 'base64url').toString()); } catch { return null; }
}
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, APP_URL);
  try {
    if (url.pathname === '/api/status') return json(res, 200, { oauthReady: oauthReady() });
    if (url.pathname === '/api/demo') return json(res, 200, { demo: true, label: 'Sample data', ...analyze(demoData()) });
    if (url.pathname === '/auth/hevy') {
      if (!oauthReady()) { res.writeHead(302, { Location: '/?error=oauth_not_configured' }); return res.end(); }
      const state = crypto.randomBytes(16).toString('hex');
      setCookie(res, 'pb_state', state, 600);
      const q = new URLSearchParams({ client_id: process.env.HEVY_CLIENT_ID, redirect_uri: `${APP_URL}/oauth/callback`, state });
      res.writeHead(302, { Location: `https://hevy.com/oauth/authorize?${q}` }); return res.end();
    }
    if (url.pathname === '/oauth/callback') {
      if (url.searchParams.get('error')) { res.writeHead(302, { Location: '/?error=access_denied' }); return res.end(); }
      if (!url.searchParams.get('state') || url.searchParams.get('state') !== cookies(req).pb_state) {
        res.writeHead(302, { Location: '/?error=bad_state' }); return res.end();
      }
      const tok = await exchangeCode(url.searchParams.get('code'));
      const v = Buffer.from(JSON.stringify({ accessToken: tok.access_token, username: tok.username })).toString('base64url');
      setCookie(res, 'pb_session', `${v}.${sign(v)}`, tok.expires_in || 3600);
      res.writeHead(302, { Location: '/?connected=1' }); return res.end();
    }
    if (url.pathname === '/api/analyze') {
      const s = session(req);
      if (!s) return json(res, 401, { error: 'not_connected' });
      const data = await fetchAll(s.accessToken);
      return json(res, 200, { demo: false, username: s.username, ...analyze(data) });
    }
    if (url.pathname === '/auth/logout') { setCookie(res, 'pb_session', '', 0); res.writeHead(302, { Location: '/' }); return res.end(); }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const full = path.join(__dirname, 'public', path.normalize(file));
    if (!full.startsWith(path.join(__dirname, 'public')) || !fs.existsSync(full)) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
    return res.end(fs.readFileSync(full));
  } catch (e) { return json(res, 500, { error: String(e.message || e) }); }
});
if (require.main === module) server.listen(PORT, () => console.log(`PlateauBreaker on ${APP_URL} oauthReady=${oauthReady()}`));
module.exports = server;
