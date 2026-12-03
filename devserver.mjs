// Local stand-in for the hosted site: serves dist/ and runs api/espn.js the way Vercel would.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const handler = (await import('./api/espn.js')).default;
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/espn') {
    const r2 = { status(c) { res.statusCode = c; return this; }, setHeader: (k, v) => res.setHeader(k, v), send: b => res.end(b), json(o) { res.end(JSON.stringify(o)); } };
    return handler({ query: Object.fromEntries(u.searchParams) }, r2);
  }
  const f = path.join('dist', u.pathname === '/' ? 'index.html' : u.pathname);
  if (!fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/plain'); res.end(fs.readFileSync(f));
}).listen(8766);
