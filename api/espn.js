// Same-origin relay for ESPN's public JSON feeds (Vercel serverless function).
// Only ESPN's two API hosts are allowed through; responses are edge-cached for 20s.
const ALLOWED = new Set(['site.api.espn.com', 'site.web.api.espn.com']);
export default async function handler(req, res) {
  let u;
  try { u = new URL(String(req.query.u || '')); } catch { return res.status(400).json({ error: 'bad url' }); }
  if (u.protocol !== 'https:' || !ALLOWED.has(u.hostname)) return res.status(400).json({ error: 'host not allowed' });
  const r = await fetch(u, { headers: { accept: 'application/json' } });
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=20, stale-while-revalidate=60');
  res.status(r.status).send(await r.text());
}
