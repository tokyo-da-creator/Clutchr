/* CLUTCH'R data layer — ESPN public JSON, normalized into small shapes.
   Shared by the browser app and the Node snapshot builder. */
(function (G) {
  const SITE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
  const V2 = 'https://site.api.espn.com/apis/v2/sports/football/nfl';
  const WEB = 'https://site.web.api.espn.com/apis/common/v3/sports/football/nfl';

  const num = v => {
    if (v == null || v === '-' || v === '--' || v === '') return 0;
    if (typeof v === 'number') return v;
    const n = parseFloat(String(v).replace(/,/g, ''));
    return isNaN(n) ? 0 : n;
  };

  /* ---------- cache / snapshot plumbing ---------- */
  const mem = new Map();
  const TTL = { live: 25e3, short: 120e3, long: 600e3 };
  class NotInPreview extends Error {}

  // Direct first; if ESPN blocks a cross-site request, fall back to the site's own /api/espn relay.
  const RELAY_FIRST = /^https:\/\/site\.api\.espn\.com\//; // this host often omits CORS headers for browsers
  const onWeb = () => typeof location !== 'undefined' && /^https?:$/.test(location.protocol);
  async function viaRelay(url) {
    const r = await fetch('/api/espn?u=' + encodeURIComponent(url));
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }
  async function getJSON(url) {
    if (onWeb() && RELAY_FIRST.test(url)) return viaRelay(url);
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      if (!onWeb()) throw e;
      return viaRelay(url);
    }
  }
  // Team identities and colours rarely change; bundled so the site never waits on them.
  const TEAMS_STATIC = [["22","ARI","Arizona Cardinals","Cardinals","Arizona","#a40227","#ffffff"],["1","ATL","Atlanta Falcons","Falcons","Atlanta","#a71930","#000000"],["33","BAL","Baltimore Ravens","Ravens","Baltimore","#29126f","#000000"],["2","BUF","Buffalo Bills","Bills","Buffalo","#00338d","#d50a0a"],["29","CAR","Carolina Panthers","Panthers","Carolina","#0085ca","#000000"],["3","CHI","Chicago Bears","Bears","Chicago","#0b1c3a","#e64100"],["4","CIN","Cincinnati Bengals","Bengals","Cincinnati","#fb4f14","#000000"],["5","CLE","Cleveland Browns","Browns","Cleveland","#472a08","#ff3c00"],["6","DAL","Dallas Cowboys","Cowboys","Dallas","#002a5c","#b0b7bc"],["7","DEN","Denver Broncos","Broncos","Denver","#0a2343","#fc4c02"],["8","DET","Detroit Lions","Lions","Detroit","#0076b6","#bbbbbb"],["9","GB","Green Bay Packers","Packers","Green Bay","#204e32","#ffb612"],["34","HOU","Houston Texans","Texans","Houston","#021018","#eb0028"],["11","IND","Indianapolis Colts","Colts","Indianapolis","#003b75","#ffffff"],["30","JAX","Jacksonville Jaguars","Jaguars","Jacksonville","#007487","#d7a22a"],["12","KC","Kansas City Chiefs","Chiefs","Kansas City","#e31837","#ffb612"],["13","LV","Las Vegas Raiders","Raiders","Las Vegas","#000000","#a5acaf"],["24","LAC","Los Angeles Chargers","Chargers","Los Angeles","#0080c6","#ffc20e"],["14","LAR","Los Angeles Rams","Rams","Los Angeles","#003594","#ffd100"],["15","MIA","Miami Dolphins","Dolphins","Miami","#008e97","#fc4c02"],["16","MIN","Minnesota Vikings","Vikings","Minnesota","#4f2683","#ffc62f"],["17","NE","New England Patriots","Patriots","New England","#002a5c","#c60c30"],["18","NO","New Orleans Saints","Saints","New Orleans","#d3bc8d","#000000"],["19","NYG","New York Giants","Giants","New York","#003c7f","#c9243f"],["20","NYJ","New York Jets","Jets","New York","#115740","#ffffff"],["21","PHI","Philadelphia Eagles","Eagles","Philadelphia","#06424d","#000000"],["23","PIT","Pittsburgh Steelers","Steelers","Pittsburgh","#000000","#ffb612"],["25","SF","San Francisco 49ers","49ers","San Francisco","#aa0000","#b3995d"],["26","SEA","Seattle Seahawks","Seahawks","Seattle","#002a5c","#69be28"],["27","TB","Tampa Bay Buccaneers","Buccaneers","Tampa Bay","#bd1c36","#3e3a35"],["10","TEN","Tennessee Titans","Titans","Tennessee","#4495d2","#001532"],["28","WSH","Washington Commanders","Commanders","Washington","#5a1414","#ffb612"]].map(([id, abbr, name, nick, loc, color, alt]) => ({ id, abbr, name, nick, loc, color, alt }));

  async function load(key, ttl, fn) {
    if (G.SNAP) {
      if (key in G.SNAP) return G.SNAP[key];
      throw new NotInPreview(key);
    }
    const hit = mem.get(key);
    if (hit && Date.now() - hit.t < ttl) return hit.v;
    if (hit && hit.p) return hit.p;
    const p = fn().then(v => {
      mem.set(key, { t: Date.now(), v });
      if (G.RECORD) G.RECORD[key] = v;
      return v;
    }, e => { mem.delete(key); throw e; });
    mem.set(key, { t: 0, p });
    return p;
  }

  /* ---------- normalizers ---------- */
  const teamOf = t => ({
    id: t.id, abbr: t.abbreviation, name: t.displayName, nick: t.name || t.shortDisplayName,
    loc: t.location, color: '#' + (t.color || '333333'), alt: '#' + (t.alternateColor || 'ffffff')
  });

  function scoreVal(s) {
    if (s == null) return '';
    if (typeof s === 'object') return s.displayValue ?? (s.value != null ? String(s.value) : '');
    return String(s);
  }

  function normGame(e) {
    const c = e.competitions[0];
    const st = e.status || c.status;
    const side = t => ({
      id: t.team.id, abbr: t.team.abbreviation,
      name: t.team.shortDisplayName || t.team.name || t.team.abbreviation,
      score: scoreVal(t.score),
      rec: ((t.records || t.record || []).find(r => r.type === 'total' || r.name === 'overall') || {}).summary || '',
      win: !!t.winner,
      lines: (t.linescores || []).map(l => l.displayValue ?? String(l.value ?? ''))
    });
    const h = c.competitors.find(x => x.homeAway === 'home');
    const a = c.competitors.find(x => x.homeAway === 'away');
    const s = c.situation || {};
    return {
      id: e.id, date: e.date, week: e.week?.number ?? null,
      state: st.type.state, done: !!st.type.completed,
      detail: st.type.detail, short: st.type.shortDetail,
      clock: st.displayClock, period: st.period,
      home: side(h), away: side(a),
      venue: c.venue?.fullName || '',
      tv: (c.broadcasts || []).flatMap(b => b.names || (b.media ? [b.media.shortName] : [])).filter(Boolean).join(', '),
      poss: s.possession || '', down: s.shortDownDistanceText || s.downDistanceText || '',
      redzone: !!s.isRedZone,
      line: (() => { const o = (c.odds || [])[0]; if (!o || !o.details) return ''; const m = /^(\S+)\s+-?([\d.]+)$/.exec(o.details); const sp = m ? `${m[1]} by ${m[2]}` : o.details; return o.overUnder ? `${sp} · O/U ${o.overUnder}` : sp; })(), lastPlay: s.lastPlay?.text || '',
      leaders: (c.leaders || []).map(L => {
        const x = L.leaders?.[0];
        return x && x.athlete ? { cat: L.shortDisplayName || L.abbreviation, name: x.athlete.shortName || x.athlete.displayName, id: x.athlete.id, val: x.displayValue, team: x.team?.id } : null;
      }).filter(Boolean)
    };
  }

  const TYPE_OF = { 'Preseason': 1, 'Regular Season': 2, 'Postseason': 3 };

  function normScoreboard(d) {
    const cal = (d.leagues?.[0]?.calendar || []).filter(c => TYPE_OF[c.label]).map(c => ({
      type: TYPE_OF[c.label], label: c.label,
      weeks: (c.entries || []).map(w => ({ value: +w.value, label: w.label, detail: w.detail, start: w.startDate, end: w.endDate }))
    }));
    return {
      year: d.season?.year, type: d.season?.type, week: d.week?.number,
      cal, byes: (d.week?.teamsOnBye || []).map(t => t.abbreviation),
      games: (d.events || []).map(normGame).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0)
    };
  }

  function normSummary(d) {
    const comp = d.header.competitions[0];
    const st = comp.status;
    const box = d.boxscore || {};
    const teams = comp.competitors.map(c => {
      const bt = (box.teams || []).find(t => t.team.id === c.team.id) || {};
      return {
        id: c.team.id, abbr: c.team.abbreviation, name: c.team.displayName, home: c.homeAway === 'home',
        score: scoreVal(c.score), win: !!c.winner,
        rec: ((c.record || []).find(r => r.type === 'total') || {}).summary || '',
        lines: (c.linescores || []).map(l => l.displayValue ?? String(l.value ?? '')),
        stats: (bt.statistics || []).map(s => [s.label, s.displayValue])
      };
    }).sort((a, b) => a.home - b.home);
    const players = (box.players || []).map(p => ({
      teamId: p.team.id, abbr: p.team.abbreviation,
      groups: (p.statistics || []).map(g => ({
        name: g.name, labels: g.labels || [], keys: g.keys || [], totals: g.totals || [],
        rows: (g.athletes || []).map(a => ({ id: a.athlete.id, name: a.athlete.displayName, short: a.athlete.shortName || a.athlete.displayName, jersey: a.athlete.jersey || '', stats: a.stats || [] }))
      })).filter(g => g.rows.length)
    }));
    return {
      id: comp.id, date: comp.date, state: st.type.state, done: !!st.type.completed,
      detail: st.type.detail, short: st.type.shortDetail,
      week: d.header.week ?? null,
      venue: d.gameInfo?.venue?.fullName || '', att: d.gameInfo?.attendance || 0,
      teams, players,
      wp: (() => {
        const raw = d.winprobability || []; if (raw.length < 2) return null;
        const per = {}; ((d.drives && d.drives.previous) || []).forEach(dr => (dr.plays || []).forEach(pl => { per[pl.id] = pl.period && pl.period.number; }));
        const step = Math.max(1, Math.ceil(raw.length / 220)), pts = [], qs = [];
        let lastQ = null;
        raw.forEach((w, i) => {
          const q = per[w.playId];
          if (q && q !== lastQ) { qs.push({ i: Math.floor(i / step), q }); lastQ = q; }
          if (i % step === 0 || i === raw.length - 1) pts.push(Math.round(w.homeWinPercentage * 1000) / 10);
        });
        return { pts, qs };
      })(),
      scoring: (d.scoringPlays || []).map(p => ({
        q: p.period?.number, clock: p.clock?.displayValue, team: p.team?.id, abbr: p.team?.abbreviation,
        text: p.text, away: p.awayScore, home: p.homeScore, type: p.scoringType?.abbreviation || ''
      }))
    };
  }

  function normStandings(d) {
    const out = [];
    (d.children || []).forEach(conf => (conf.children || []).forEach(div => {
      out.push({
        conf: conf.abbreviation || conf.name, name: div.name,
        teams: (div.standings?.entries || []).map(e => {
          const m = {};
          (e.stats || []).forEach(s => { m[s.name] = s.displayValue ?? s.summary; if (s.type) m['t:' + s.type] = s.summary || s.displayValue; });
          return {
            id: e.team.id, abbr: e.team.abbreviation, name: e.team.displayName, nick: e.team.name || e.team.shortDisplayName,
            w: num(m.wins), l: num(m.losses), t: num(m.ties), pct: m.winPercent, pf: num(m.pointsFor), pa: num(m.pointsAgainst),
            diff: m.differential || m.pointDifferential, strk: m.streak || '', seed: num(m.playoffSeed),
            home: m.Home || m['t:home'] || '', road: m.Road || m['t:road'] || '',
            div: m['vs. Div.'] || m.divisionRecord || '', confRec: m['vs. Conf.'] || ''
          };
        }).sort((a, b) => num(b.pct) - num(a.pct) || (a.seed || 99) - (b.seed || 99))
      });
    }));
    return out;
  }

  const CATS = {
    passing: { label: 'Passing', unit: 'Pass yards', q: 'offense:passing', sort: 'passing.passingYards:desc', main: 'passing.passingYards',
      cols: [['passing.passingYards', 'YDS'], ['passing.passingTouchdowns', 'TD'], ['passing.interceptions', 'INT'], ['passing.completionPct', 'CMP%'], ['passing.QBRating', 'RTG']] },
    rushing: { label: 'Rushing', unit: 'Rush yards', q: 'offense:rushing', sort: 'rushing.rushingYards:desc', main: 'rushing.rushingYards',
      cols: [['rushing.rushingYards', 'YDS'], ['rushing.rushingTouchdowns', 'TD'], ['rushing.rushingAttempts', 'CAR'], ['rushing.yardsPerRushAttempt', 'AVG']] },
    receiving: { label: 'Receiving', unit: 'Rec yards', q: 'offense:receiving', sort: 'receiving.receivingYards:desc', main: 'receiving.receivingYards',
      cols: [['receiving.receivingYards', 'YDS'], ['receiving.receptions', 'REC'], ['receiving.receivingTouchdowns', 'TD'], ['receiving.receivingTargets', 'TGT']] },
    sacks: { label: 'Sacks', unit: 'Sacks', q: 'defense:defensive', sort: 'defensive.sacks:desc', main: 'defensive.sacks',
      cols: [['defensive.sacks', 'SACK'], ['defensive.tacklesForLoss', 'TFL'], ['defensive.totalTackles', 'TKL'], ['general.fumblesForced', 'FF']] },
    tackles: { label: 'Tackles', unit: 'Tackles', q: 'defense:defensive', sort: 'defensive.totalTackles:desc', main: 'defensive.totalTackles',
      cols: [['defensive.totalTackles', 'TKL'], ['defensive.soloTackles', 'SOLO'], ['defensive.tacklesForLoss', 'TFL'], ['defensive.sacks', 'SACK']] },
    ints: { label: 'Interceptions', unit: 'INTs', q: 'defense:defensiveInterceptions', sort: 'defensiveInterceptions.interceptions:desc', main: 'defensiveinterceptions.interceptions',
      cols: [['defensiveinterceptions.interceptions', 'INT'], ['defensiveinterceptions.interceptionYards', 'YDS'], ['defensiveinterceptions.interceptionTouchdowns', 'TD'], ['defensive.passesDefended', 'PD']] }
  };

  function normLeaders(d, cat) {
    const C = CATS[cat];
    const names = {};
    (d.categories || []).forEach(c => { names[c.name] = c.names; });
    let rows = (d.athletes || []).map(a => {
      const v = {};
      (a.categories || []).forEach(c => (names[c.name] || c.names || []).forEach((n, i) => { v[c.name + '.' + n] = c.totals?.[i] ?? '-'; }));
      const ath = a.athlete;
      return {
        id: ath.id, name: ath.displayName, short: ath.shortName, pos: ath.position?.abbreviation || '',
        teamId: ath.teamId || ath.teams?.[0]?.id, team: ath.teamShortName || '',
        gp: v['general.gamesPlayed'] || '', vals: C.cols.map(([k]) => v[k] ?? '-'), main: num(v[C.main])
      };
    });
    rows.sort((a, b) => b.main - a.main);
    let rank = 0;
    rows.forEach((r, i) => { if (i === 0 || r.main !== rows[i - 1].main) rank = i + 1; r.rank = rank; r.tie = false; });
    rows.forEach((r, i) => { r.tie = (rows[i - 1]?.rank === r.rank) || (rows[i + 1]?.rank === r.rank); });
    return { cat, label: C.label, cols: C.cols.map(c => c[1]), rows };
  }

  function normAthlete(d) {
    const a = d.athlete;
    return {
      id: a.id, name: a.displayName, first: a.firstName, last: a.lastName, jersey: a.jersey || '',
      pos: a.position?.abbreviation || '', posName: a.position?.displayName || '',
      teamId: a.team?.id || '', team: a.team?.abbreviation || '', teamName: a.team?.displayName || '',
      age: a.age || '', ht: a.displayHeight || '', wt: a.displayWeight || '',
      college: a.college?.name || '', exp: a.displayExperience || '', status: a.status?.name || '',
      summary: (a.statsSummary?.statistics || []).map(s => ({ label: s.displayName, abbr: s.abbreviation, val: s.displayValue, rank: s.rankDisplayValue || '' })),
      summaryTitle: a.statsSummary?.displayName || ''
    };
  }

  function normGamelog(d) {
    const names = d.names || [];
    const labels = d.labels || [];
    const games = [];
    (d.seasonTypes || []).forEach(st => (st.categories || []).forEach(cat => (cat.events || []).forEach(ev => {
      const meta = d.events?.[ev.eventId] || {};
      const s = {};
      names.forEach((n, i) => { s[n] = num(ev.stats?.[i]); });
      games.push({
        eid: ev.eventId, date: meta.gameDate, week: meta.week, season: st.displayName,
        at: meta.atVs || '', opp: meta.opponent?.abbreviation || '', oppId: meta.opponent?.id || '',
        res: meta.gameResult || '', score: meta.score || '', raw: ev.stats || [], s
      });
    })));
    const seen = new Set();
    const uniq = games.filter(g => !seen.has(g.eid) && seen.add(g.eid));
    uniq.sort((a, b) => (a.date < b.date ? -1 : 1));
    return { names, labels, games: uniq, isDef: names.includes('totalTackles') && !names.includes('passingYards') && !names.includes('receptions') };
  }

  function normTeam(sched, roster) {
    const t = sched.team;
    return {
      id: t.id, abbr: t.abbreviation, name: t.displayName, rec: t.recordSummary || '', standing: t.standingSummary || '',
      bye: sched.byeWeek || null,
      games: (sched.events || []).map(normGame),
      roster: (roster.athletes || []).filter(g => ['offense', 'defense', 'specialTeam'].includes(g.position)).map(g => ({
        group: g.position === 'specialTeam' ? 'Special teams' : g.position[0].toUpperCase() + g.position.slice(1),
        players: (g.items || []).map(p => ({ id: p.id, name: p.displayName, jersey: p.jersey || '', pos: p.position?.abbreviation || '', age: p.age || '', exp: p.experience?.years ?? '' }))
      }))
    };
  }

  /* ---------- fantasy scoring (PPR) — drives card XP ---------- */
  const SCORING = [
    ['Pass yard', '0.04'], ['Pass TD', '4'], ['INT thrown', '−2'], ['Rush/rec yard', '0.1'], ['Rush/rec TD', '6'],
    ['Reception', '1'], ['Tackle', '1'], ['Sack', '4'], ['Interception (def)', '6'],
    ['Pass defended', '1.5'], ['Pick-six', '6']
  ];
  function fpOffense(s) {
    return (s.passingYards || 0) * 0.04 + (s.passingTouchdowns || 0) * 4 - (s.intThrown || 0) * 2
      + (s.rushingYards || 0) * 0.1 + (s.rushingTouchdowns || 0) * 6
      + (s.receptions || 0) + (s.receivingYards || 0) * 0.1 + (s.receivingTouchdowns || 0) * 6;
  }
  function fpDefense(s) {
    return (s.totalTackles || 0) + (s.sacks || 0) * 4 + (s.defInt || 0) * 6 + (s.passesDefended || 0) * 1.5 + (s.defTD || 0) * 6;
  }
  const r1 = x => Math.round(x * 10) / 10;

  // per-game points from a normalized gamelog row
  function gameFP(log, g) {
    const s = g.s;
    if (log.isDef) return r1(fpDefense({ ...s, defInt: s.interceptions, defTD: s.interceptionTouchdowns }));
    return r1(fpOffense({ ...s, intThrown: s.interceptions }));
  }

  // per-player points from a normalized summary (box score)
  function boxPlayers(sum) {
    const P = new Map();
    sum.players.forEach(tp => tp.groups.forEach(g => g.rows.forEach(r => {
      let p = P.get(r.id);
      if (!p) { p = { id: r.id, name: r.name, short: r.short, teamId: tp.teamId, abbr: tp.abbr, s: {}, def: false, parts: [] }; P.set(r.id, p); }
      const v = {};
      g.keys.forEach((k, i) => {
        const raw = r.stats[i];
        if (k.includes('/')) { const [a, b] = k.split('/'); const [x, y] = String(raw).split('/'); v[a] = num(x); v[b] = num(y); }
        else if (k.includes('-')) { const [a] = k.split('-'); v[a] = num(String(raw).split('-')[0]); }
        else v[k] = num(raw);
      });
      const s = p.s;
      if (g.name === 'passing') { s.passingYards = v.passingYards; s.passingTouchdowns = v.passingTouchdowns; s.intThrown = v.interceptions; p.parts.push(`${r.stats[0]}, ${r.stats[1]} yds, ${v.passingTouchdowns} TD${v.interceptions ? ', ' + v.interceptions + ' INT' : ''}`); }
      if (g.name === 'rushing') { s.rushingYards = v.rushingYards; s.rushingTouchdowns = v.rushingTouchdowns; if (v.rushingAttempts) p.parts.push(`${v.rushingAttempts} car, ${v.rushingYards} yds${v.rushingTouchdowns ? ', ' + v.rushingTouchdowns + ' TD' : ''}`); }
      if (g.name === 'receiving') { s.receptions = v.receptions; s.receivingYards = v.receivingYards; s.receivingTouchdowns = v.receivingTouchdowns; p.parts.push(`${v.receptions} rec, ${v.receivingYards} yds${v.receivingTouchdowns ? ', ' + v.receivingTouchdowns + ' TD' : ''}`); }
      if (g.name === 'fumbles') { s.fumblesLost = v.fumblesLost; s.fumblesRecovered = v.fumblesRecovered; }
      if (g.name === 'defensive') { p.def = true; s.totalTackles = v.totalTackles; s.sacks = v.sacks; s.passesDefended = v.passesDefended; p.parts.push(`${v.totalTackles} tkl${v.sacks ? ', ' + v.sacks + ' sack' + (v.sacks === 1 ? '' : 's') : ''}`); }
      if (g.name === 'interceptions') { p.def = true; s.defInt = v.interceptions; s.defTD = v.interceptionTouchdowns || 0; if (v.interceptions) p.parts.push(`${v.interceptions} INT`); }
    })));
    return [...P.values()].map(p => ({ ...p, fp: r1(fpOffense(p.s) + (p.def ? fpDefense(p.s) : 0)) }));
  }

  /* ---------- images (ESPN CDN; bundled as data URIs in the offline preview) ---------- */
  const IMG = {
    player: id => !id ? '' : G.SNAP ? ((G.SNAP.__img && G.SNAP.__img.p[id]) || '') : `https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/${id}.png&w=350&h=254`,
    team: abbr => !abbr ? '' : G.SNAP ? ((G.SNAP.__img && G.SNAP.__img.t[String(abbr).toLowerCase()]) || '') : `https://a.espncdn.com/combiner/i?img=/i/teamlogos/nfl/500/${String(abbr).toLowerCase()}.png&w=120&h=120`
  };

  /* ---------- public API ---------- */
  const API = {
    IMG,
    num, CATS, SCORING, NotInPreview, gameFP, boxPlayers, r1,
    teams: async () => {
      if (G.SNAP && G.SNAP.teams) return G.SNAP.teams;
      try { return await load('teams', TTL.long, async () => (await getJSON(`${SITE}/teams`)).sports[0].leagues[0].teams.map(x => teamOf(x.team))); }
      catch (e) { if (e instanceof NotInPreview) throw e; return TEAMS_STATIC; }
    },
    scoreboard: (type, week) => {
      const key = type && week ? `sb:${type}:${week}` : 'sb:now';
      return load(key, TTL.live, async () => normScoreboard(await getJSON(type && week ? `${SITE}/scoreboard?seasontype=${type}&week=${week}` : `${SITE}/scoreboard`)));
    },
    summary: id => load('sum:' + id, TTL.live, async () => normSummary(await getJSON(`${SITE}/summary?event=${id}`))),
    standings: year => load('standings', TTL.short, async () => normStandings(await getJSON(`${V2}/standings?level=3${year ? '&season=' + year : ''}`))),
    // deeper, unqualified list sorted by the same stat: lets the set include every team's top players
    depth: (cat, limit) => load('depth:' + cat, TTL.long, async () => {
      const C = CATS[cat];
      const u = `${WEB}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=false&page=1&limit=${limit}&category=${encodeURIComponent(C.q)}&sort=${encodeURIComponent(C.sort)}`;
      return normLeaders(await getJSON(u), cat);
    }),
    leaders: (cat, limit = 25) => load('lead:' + cat, TTL.short, async () => {
      const C = CATS[cat];
      const u = `${WEB}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=true&page=1&limit=${limit}&category=${encodeURIComponent(C.q)}&sort=${encodeURIComponent(C.sort)}`;
      return normLeaders(await getJSON(u), cat);
    }),
    athlete: id => load('ath:' + id, TTL.long, async () => normAthlete(await getJSON(`${WEB}/athletes/${id}`))),
    gamelog: id => load('gl:' + id, TTL.short, async () => normGamelog(await getJSON(`${WEB}/athletes/${id}/gamelog`))),
    team: id => load('team:' + id, TTL.short, async () => {
      const [s, r] = await Promise.all([getJSON(`${SITE}/teams/${id}/schedule`), getJSON(`${SITE}/teams/${id}/roster`)]);
      return normTeam(s, r);
    }),
    // the card set: the league's stars (live leaders) plus every team's own top players
    POOL_TAKE: { passing: 12, rushing: 12, receiving: 18, sacks: 10, ints: 5, tackles: 3 },
    // per team: QB1, top rusher, top two pass catchers, top pass rusher, top tackler (by this season's totals)
    TEAM_TAKE: [['passing', 1, 64, ['QB']], ['rushing', 1, 160, ['RB', 'FB']], ['receiving', 2, 220, ['WR', 'TE']], ['sacks', 1, 160, null], ['tackles', 1, 160, null]],
    // phones get the finished set from /api/pool (small, edge-cached); building it needs ~12 MB of leader lists
    async pool() {
      return load('pool:v2', TTL.long, async () => {
        if (G.location && /^https?:$/.test(G.location.protocol)) {
          try { const r = await fetch('/api/pool'); if (r.ok) { const j = await r.json(); if (Array.isArray(j) && j.length > 60) return j; } } catch (e) {}
        }
        return API.buildPool();
      });
    },
    async buildPool() {
      {
        const out = new Map();
        for (const [cat, n] of Object.entries(API.POOL_TAKE)) {
          const L = await API.leaders(cat);
          L.rows.slice(0, n).forEach(r => { if (!out.has(r.id)) out.set(r.id, { id: r.id, name: r.name, pos: r.pos, teamId: r.teamId, team: r.team, cat, star: true }); });
        }
        const lists = await Promise.all(API.TEAM_TAKE.map(([cat, , lim]) => API.depth(cat, lim).catch(() => null)));
        const OFF = ['QB', 'RB', 'FB', 'WR', 'TE', 'OL', 'C', 'G', 'OT', 'K', 'P', 'LS'];
        const taken = {}; // team -> ids already filling a defensive slot, so one player can't fill two
        API.TEAM_TAKE.forEach(([cat, n, , pos], i) => {
          const L = lists[i]; if (!L) return;
          const got = {};
          L.rows.forEach(r => {
            if (!r.teamId || !(r.main > 0)) return;
            if (pos ? !pos.includes(r.pos) : OFF.includes(r.pos)) return;
            if ((got[r.teamId] || 0) >= n) return;
            if (!pos) { const t = (taken[r.teamId] ||= new Set()); if (t.has(r.id)) return; t.add(r.id); }
            got[r.teamId] = (got[r.teamId] || 0) + 1;
            if (out.has(r.id)) return;
            out.set(r.id, { id: r.id, name: r.name, pos: r.pos, teamId: r.teamId, team: r.team, cat, star: false });
          });
        });
        return [...out.values()];
      }
    }
  };
  G.HM = API;
})(typeof window !== 'undefined' ? window : globalThis);
