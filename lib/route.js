'use strict';
// Vercel filesystem-routing helper: each route file (api/status.js,
// auth/hevy.js, oauth/callback.js, ...) delegates to the plain-Node server
// in ../server.js with req.url set to its canonical path, preserving query.
const server = require('../server');
module.exports = (canonicalPath) => (req, res) => {
  const q = req.url && req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  req.url = canonicalPath + q;
  server.emit('request', req, res);
};
