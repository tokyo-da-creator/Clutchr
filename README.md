# CLUTCH'R

NFL stats (live scores, box scores, leaders, standings, teams, players) plus free collectible player cards that level up from real games.

- `src/` — `data.js` (ESPN feeds → small shapes, PPR scoring), `app.js` (views, packs, draft, collection), `style.css`, `shell.html`
- `node build.mjs` → `dist/index.html` (the site) and `dist/preview.html` (offline preview with a data snapshot)
- `NODE_USE_ENV_PROXY=1 node snapshot.mjs` refreshes `snap.json` for the preview
- `dist/api/espn.js` — relay for ESPN's main feed, which often blocks direct browser requests. Deploy `dist/` to Vercel as-is.
- `node devserver.mjs` → local copy of the hosted site on :8766
- Drop the tuxedo icon in as `src/icon.svg` (use `currentColor` for the fill) and rebuild; it becomes the header mark and favicon.
