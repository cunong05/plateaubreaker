'use strict';
// Vercel serverless entry: reuse the same plain-Node server handler.
// The rewrite in vercel.json passes the original path as ?__path=/... because
// a plain rewrite would make req.url read /api/index.js for every route.
const server = require('../server');
module.exports = (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    const p = u.searchParams.get('__path');
    if (p) {
      u.searchParams.delete('__path');
      const qs = u.searchParams.toString();
      req.url = p + (qs ? '?' + qs : '');
    }
  } catch (_) { /* keep req.url as-is */ }
  server.emit('request', req, res);
};
