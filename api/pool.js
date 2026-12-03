// Builds the CLUTCH'R card set (league stars + every team's top players) server-side.
// The leader lists behind it are ~12 MB; this returns ~20 KB and is edge-cached for an hour.
import '../src/data.js';
export default async function handler(req, res) {
  try {
    const pool = await globalThis.HM.buildPool();
    if (!Array.isArray(pool) || pool.length < 60) throw new Error('short set');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    res.status(200).send(JSON.stringify(pool.map(({ id, name, pos, teamId, team, cat, star }) => ({ id, name, pos, teamId, team, cat, star }))));
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'could not build the card set' });
  }
}
