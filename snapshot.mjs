// Captures real ESPN data through the same data layer the site uses, for the offline preview.
import fs from 'node:fs';
globalThis.RECORD = {};
await import('./src/data.js');
const HM = globalThis.HM;

async function pmap(list, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < list.length) { const k = i++; try { out[k] = await fn(list[k]); } catch (e) { console.error('fail', list[k], e.message); } }
  }));
  return out;
}

const teams = await HM.teams();
const now = await HM.scoreboard();
const reg = now.cal.find(c => c.type === 2);
const weeks = reg.weeks.map(w => w.value).filter(w => now.type !== 2 || w <= now.week + 1);
await pmap(weeks, 6, w => HM.scoreboard(2, w));
await HM.standings();
for (const c of Object.keys(HM.CATS)) await HM.leaders(c);
const pool = await HM.pool();

// box scores for the current week and the three before it
const recent = weeks.filter(w => w <= now.week && w >= now.week - 3);
const games = recent.flatMap(w => RECORD[`sb:2:${w}`].games.filter(g => g.state !== 'pre').map(g => g.id));
const sums = await pmap(games, 6, id => HM.summary(id));

const hotIds = new Set();
for (const s of sums.filter(Boolean)) HM.boxPlayers(s).sort((a, b) => b.fp - a.fp).slice(0, 6).forEach(p => hotIds.add(p.id));
const players = [...new Set([...pool.map(p => p.id), ...hotIds])];
await pmap(players, 8, id => HM.athlete(id));
await pmap(players, 8, id => HM.gamelog(id));
await pmap(teams.map(t => t.id), 6, id => HM.team(id));

RECORD.__meta = { at: new Date().toISOString(), pool: pool.length, players: players.length, games: games.length };
fs.writeFileSync('snap.json', JSON.stringify(RECORD));
console.log(RECORD.__meta, (fs.statSync('snap.json').size / 1e6).toFixed(2) + ' MB');
