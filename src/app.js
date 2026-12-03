{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view');
const PREVIEW = !!window.SNAP;
let TEAMS = {}, TEAM_LIST = [], POOL = null, LIVE = false, XPC = {}, SEASON = String(new Date().getMonth() < 2 ? new Date().getFullYear() - 1 : new Date().getFullYear());

/* ---------- colours ---------- */
function lum(hex) {
  const h = String(hex).replace('#', ''); if (h.length < 6) return .5;
  const c = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
}
const T = id => TEAMS[id] || { abbr: '', color: '#4a4a4a', alt: '#ffffff', name: '' };
const tc = id => T(id).color;
const tf = id => lum(tc(id)) > .45 ? '#111' : '#fff';
function ta(id) {
  const t = T(id); const a = t.alt, c = t.color;
  return Math.abs(lum(a) - lum(c)) < .12 ? (lum(c) > .45 ? '#111111' : '#ffffff') : a;
}
const logo = (id, cls = 'lg') => { const u = HM.IMG.team(T(id).abbr); return u ? `<img class="${cls}" src="${esc(u)}" alt="" loading="lazy" decoding="async">` : ''; };
const face = (id, cls = 'av') => { const u = HM.IMG.player(id); return u ? `<img class="${cls}" src="${esc(u)}" alt="" loading="lazy" decoding="async">` : ''; };
const avatar = (pid, teamId) => `<span class="avw" style="--tc:${esc(tc(teamId))}">${face(pid)}</span>`;
const tag = (id, txt) => `<span class="tag" style="--tc:${esc(tc(id))}">${logo(id, 'tl16')}${esc(txt ?? T(id).abbr)}</span>`;

/* ---------- collection state (this browser) ---------- */
const KEY = 'hashmark.v1', PACKS = 3, PER = 3;
const RAR = { base: { name: 'Base', odds: 68, mult: 1 }, chrome: { name: 'Chrome', odds: 22, mult: 1.25 }, gold: { name: 'Gold', odds: 8, mult: 1.5 }, ice: { name: 'Black Ice', odds: 2, mult: 2 } };
const RORDER = ['ice', 'gold', 'chrome', 'base'];
const LV = [0, 30, 70, 120, 185, 265, 360, 480, 630, 820];
const tierOf = l => l >= 10 ? 'Hall of Fame' : l >= 7 ? 'All-Pro' : l >= 4 ? 'Pro Bowl' : 'Starter';
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function loadState() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.cards)) return s; } catch (e) {} return { day: today(), opened: 0, cards: [] }; }
let S = loadState();
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch (e) { return false; } }
function dailyLeft() { return S.dailyPack !== today() ? 1 : 0; }
function packsLeft() { return dailyLeft() + (S.bonus || 0); }
let PILLN = null;
function updPill() {
  const n = packsLeft(), el = $('#pp'), c = S.coins || 0;
  el.innerHTML = `${coinSVG}<b class="n">${fmtC(c)}</b>`; el.setAttribute('aria-label', `${fmtC(c)} coins. Open the store`);
  const dn = $('#dkn'); if (dn) { dn.textContent = n; dn.hidden = !n; }
  el.classList.toggle('has', n > 0 || S.claim !== today());
  PILLN = c;
}

function levelOf(xp) { let l = 1; while (l < 10 && xp >= LV[l]) l++; return { lv: l, next: LV[l] ?? null, prev: LV[l - 1] }; }
function cardXP(c, log) {
  const at = new Date(c.at).getTime(), mult = RAR[c.rar].mult;
  const done = log ? log.games.filter(g => g.res) : [];
  const rows = [
    ...done.filter(g => new Date(g.date).getTime() >= at).map(g => ({ g, kind: 'Earned', fp: HM.gameFP(log, g) }))
  ];
  const st = typeof stackRows === 'function' ? stackRows(c) : [];
  const xp = Math.max(0, HM.r1(rows.reduce((a, r) => a + r.fp, 0) * mult + st.reduce((a, r) => a + r.xp, 0)));
  return { xp, rows, st, mult, ...levelOf(xp) };
}

/* ---------- small renderers ---------- */
const kick = d => new Date(d).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const dayName = d => new Date(d).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
function status(g, onTurf) {
  if (g.state === 'in') return `<span class="live">LIVE</span> <span>${esc(g.short)}</span>`;
  if (g.state === 'post') return `<span>${esc(g.short)}</span>`;
  return `<span>${esc(kick(g.date))}</span>`;
}
function gameTile(g) {
  const row = (s, other) => {
    const lose = g.state === 'post' && !s.win && other.win;
    return `<div class="row${lose ? ' lose' : ''}" style="--tc:${esc(tc(s.id))}">${logo(s.id, 'glogo') || '<i class="sw"></i>'}<span class="tm">${esc(s.abbr)}<small>${esc(s.rec)}</small></span><span class="sc">${g.state === 'pre' ? '' : esc(s.score)}</span></div>`;
  };
  return `<a class="gt${g.state === 'in' ? ' is-live' : ''}" href="#game-${esc(g.id)}"><div class="st">${status(g)}<span>${esc(g.tv)}</span></div>${row(g.away, g.home)}${row(g.home, g.away)}${g.state === 'in' && g.down ? `<div class="st" style="margin:8px 0 0">${esc(g.down)}</div>` : g.state === 'pre' && g.line ? `<div class="st" style="margin:8px 0 0"><span>${esc(g.line)}</span></div>` : ''}</a>`;
}
const RICON = {
  base: '<svg viewBox="0 0 24 24"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" fill="currentColor"/></svg>',
  chrome: '<svg viewBox="0 0 24 24"><path d="M12 2 22 12 12 22 2 12z" fill="currentColor"/><path d="M12 6.5 17.5 12 12 17.5 6.5 12z" fill="rgba(0,0,0,.35)"/></svg>',
  gold: '<svg viewBox="0 0 24 24"><path d="m12 2 2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.2 5.8 20.9l1.6-7L2 9.2l7.1-.6z" fill="currentColor"/></svg>',
  ice: '<svg viewBox="0 0 24 24"><path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5z" fill="currentColor"/><rect x="5" y="20" width="14" height="2" rx="1" fill="currentColor"/></svg>'
};
const rocketSVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 3.5c3-1.3 5.6-1 6-.6.4.4.7 3-.6 6l-5.2 6.3-4.4-4.4zM9 12.5 6.2 12 3 15.4l3.8.6zM11.5 15l.5 2.8L8.6 21 8 17.2zM6.5 17.5 3.8 20.2" fill="currentColor"/><circle cx="16" cy="8" r="1.6" fill="#000" opacity=".45"/></svg>';
const stackTag = p => { const q = (p.quad || []).find(([v]) => v > 0) || (p.quad || [])[0]; return q ? q[1] : 'PERF'; };
function cardHTML(c, x) {
  const t = T(c.teamId); const r = RAR[c.rar] || RAR.base;
  const parts = c.name.trim().split(/\s+/);
  const last = c.last || parts.slice(1).join(' ') || c.name;
  const first = last === c.name ? '' : (c.name.slice(0, c.name.length - last.length).trim() || parts[0]);
  const fit = Math.min(15.5, 120 / Math.max(5, last.length + .5)).toFixed(1);
  const pct = x && x.next ? Math.min(100, (x.xp - x.prev) / (x.next - x.prev) * 100) : 100;
  const tier = x ? (x.lv >= 10 ? 4 : x.lv >= 7 ? 3 : x.lv >= 4 ? 2 : 1) : 1;
  const ph = HM.IMG.player(c.pid);
  const sb = typeof stackBoost === 'function' && c.uid ? stackBoost(c) : 0;
  const mult = HM.r1(r.mult * (1 + sb));
  const stk = (c.stack || []).map(u => (S.perfs || []).find(z => z.uid === u)).filter(Boolean);
  const cells = x
    ? [['Level', x.lv], ['Boost', `×${mult}`], ['Coins', fmtC(c.earned || 0)]]
    : [['Pos', c.pos || '—'], ['Team', t.abbr || c.team || '—'], ['Boost', `×${r.mult}`]];
  const photo = ph ? `<img class="ph" src="${esc(ph)}" alt="" loading="lazy" decoding="async">` : '';
  return `<div class="card idle r-${c.rar} t${tier}${ph ? ' has-ph' : ''}" data-uid="${esc(c.uid || '')}" style="--c1:${esc(t.color)};--c2:${esc(ta(c.teamId))}" role="button" tabindex="0" aria-label="${esc(c.name)}, ${r.name} card${x ? ', level ' + x.lv : ''}">
  <i class="aura"></i><div class="fr"><i class="edge"></i><div class="in">
   <div class="bg"><i class="art"></i><b class="bjn">${esc(c.jersey || '')}</b>${logo(c.teamId, 'cwm')}${photo || `<b class="bnum">${esc(c.jersey || '00')}</b>`}</div>
   <div class="ctop"><span class="tpos">${logo(c.teamId, 'tlg')}<b>${esc(c.pos || '')}</b></span><span class="jn"><b>#${esc(c.jersey || '00')}</b></span></div>
   <div class="cbot"><div class="cnm">${first ? `<small>${esc(first)}</small>` : ''}<b style="--fs:${fit}cqi">${esc(last)}</b><em><i></i>${esc(t.name || c.team || '')}<i></i></em></div>
   <div class="cst">${cells.map(([k, v]) => `<div><b>${esc(String(v))}</b><span>${esc(k)}</span></div>`).join('')}</div>
   <div class="cxp"><div class="xp"><i style="width:${pct.toFixed(1)}%"></i></div><span class="xpl">${x ? (x.next ? `<b>${x.xp}/${x.next}</b> to Lv ${x.lv + 1}` : `<b>${x.xp} XP</b> · max level`) : `${esc(r.name)} · ×${r.mult} XP`}</span>
   ${x ? `<span class="sline"><span class="rk8">${rocketSVG}×${mult}</span>${stk.length ? stk.map(p => `<i style="--t:${TIER[p.tier].c1}">${esc(stackTag(p))}</i>`).join('') : '<i class="none">No stacks</i>'}</span>` : ''}</div></div>
   <i class="foil"></i><i class="sheen"></i><i class="glare"></i>
  </div></div><span class="rtab">${RICON[c.rar] || RICON.base}<b>${esc(r.name)}</b>${x ? `<em>${x.lv}</em>` : ''}</span></div>`;
}
const lockHTML = p => `<div class="card lock" data-go-p="${esc(p.id)}"><div class="in"><div><b>${esc(p.name)}</b><br>${esc(p.pos)} · ${esc(p.team)}</div></div></div>`;
const sk = (n = 3) => `<div class="wrap band"><div class="grid3">${'<div class="sk"></div>'.repeat(n)}</div></div>`;

/* ---------- data helpers ---------- */
async function getPool() { if (!POOL) POOL = await HM.pool(); return POOL; }
async function pmap(list, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; try { out[k] = await fn(list[k]); } catch (e) { out[k] = null; } } }));
  return out;
}
async function weekStars(type, week) {
  const sb = await HM.scoreboard(type, week);
  const ids = sb.games.filter(g => g.state !== 'pre').map(g => g.id);
  const sums = await pmap(ids, 6, id => HM.summary(id));
  const all = sums.filter(Boolean).flatMap(s => HM.boxPlayers(s));
  return { sb, players: all.sort((a, b) => b.fp - a.fp), live: sb.games.some(g => g.state === 'in') };
}
function refWeek(now) {
  if (now.games.some(g => g.state !== 'pre')) return { type: now.type, week: now.week };
  if (now.week > 1) return { type: now.type, week: now.week - 1 };
  return now.type === 3 ? { type: 2, week: 18 } : { type: now.type, week: now.week };
}
const weekLabel = (sb, type, week) => {
  const c = sb.cal.find(c => c.type === +type); const w = c && c.weeks.find(w => w.value === +week);
  return w ? w.label : `Week ${week}`;
};


/* ---------- game days, your players, draft ---------- */
let HOME_DAY = null, PTEAM = null;
const dkey = d => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`; };
function gameDays(games) {
  const m = new Map();
  games.forEach(g => { const k = dkey(g.date); if (!m.has(k)) m.set(k, { k, date: g.date, games: [] }); m.get(k).games.push(g); });
  return [...m.values()];
}
function pickDay(days) {
  if (HOME_DAY && days.some(d => d.k === HOME_DAY)) return HOME_DAY;
  const t = dkey(new Date());
  return (days.find(d => d.k === t) || days.find(d => d.games.some(g => g.state === 'in')) || days.find(d => d.games.some(g => g.state === 'pre')) || days[days.length - 1] || {}).k;
}
const gameFor = (sb, teamId) => sb.games.find(g => g.home.id === teamId || g.away.id === teamId);
function pgLine(c, day) {
  const g = day && day.games.find(g => g.home.id === c.teamId || g.away.id === c.teamId);
  if (!g) return '';
  const op = g.home.id === c.teamId ? g.away : g.home, at = g.home.id === c.teamId ? 'vs' : '@';
  return `${at} ${esc(op.abbr)} · ${g.state === 'pre' ? esc(new Date(g.date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) : g.state === 'in' ? '<span class="live">LIVE</span>' : esc(g.short)}`;
}
async function fillXP(cards) {
  const ids = [...new Set(cards.map(c => c.pid))], logs = {};
  await pmap(ids, 6, async id => { logs[id] = await HM.gamelog(id); });
  cards.forEach(c => { XPC[c.uid] = cardXP(c, logs[c.pid]); });
}
const wkKey = sb => `${sb.year}-${sb.type}-${sb.week}`;
function lineup(k) { S.drafts ||= {}; if (!Array.isArray(S.drafts[k])) S.drafts[k] = [null, null, null, null, null]; return S.drafts[k]; }
async function draftScores(sb, uids) {
  const out = {};
  await pmap(uids.filter(Boolean), 5, async uid => {
    const c = S.cards.find(x => x.uid === uid); if (!c) return;
    const g = gameFor(sb, c.teamId); if (!g || g.state === 'pre') return;
    const sum = await HM.summary(g.id);
    const p = HM.boxPlayers(sum).find(p => p.id === c.pid);
    out[uid] = p ? p.fp : 0;
  });
  return out;
}
function slotsHTML(k, sb, sc) {
  return `<div class="slots">${lineup(k).map((uid, i) => {
    const c = uid && S.cards.find(x => x.uid === uid);
    if (!c) return `<button class="slot" data-slot="${i}" data-wk="${esc(k)}"><span class="ring"><svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z"/></svg></span><small>Empty</small></button>`;
    const g = gameFor(sb, c.teamId), locked = g && g.state !== 'pre';
    return `<button class="slot${locked ? ' locked' : ''}" data-slot="${i}" data-wk="${esc(k)}" style="--tc:${esc(tc(c.teamId))};--ta:${esc(ta(c.teamId))}"><span class="ring"><b>${esc(c.jersey || '00')}</b>${face(c.pid, 'rph')}</span><small>${esc(c.last || c.name)}</small><em>${locked ? `${sc[uid] ?? 0} pts` : g ? esc(new Date(g.date).toLocaleDateString([], { weekday: 'short' })) : 'Bye'}</em></button>`;
  }).join('')}</div>`;
}

async function draft() {
  const now = await HM.scoreboard();
  const k = wkKey(now), L = lineup(k);
  const sc = await draftScores(now, L).catch(() => ({}));
  checkAch({ draft: Object.values(sc).reduce((a, b) => a + b, 0) });
  const total = HM.r1(Object.values(sc).reduce((a, b) => a + b, 0));
  const label = weekLabel(now, now.type, now.week);
  const past = Object.entries(S.drafts || {}).filter(([key, v]) => key !== k && v.some(Boolean)).sort((a, b) => b[0].localeCompare(a[0], undefined, { numeric: true }));
  const hist = await Promise.all(past.map(async ([key, v]) => {
    const [, type, week] = key.split('-');
    try { const sb = await HM.scoreboard(type, week); const sc2 = await draftScores(sb, v); return { label: weekLabel(now, type, week), n: v.filter(Boolean).length, pts: HM.r1(Object.values(sc2).reduce((a, b) => a + b, 0)) }; }
    catch (e) { return { label: weekLabel(now, type, week), n: v.filter(Boolean).length, pts: null }; }
  }));
  return `<section class="turf band"><div class="wrap"><div class="weekhead"><div><h1>${esc(label)} draft</h1><p class="sub">Pick five of your cards. Each scores his real PPR points this week, and a pick locks at his kickoff.</p></div><div class="n" style="font-family:var(--disp);font-weight:900;font-size:clamp(44px,8vw,72px);line-height:1">${total}<small style="font-size:18px;font-weight:600"> pts</small></div></div>
   <div class="slots big">${slotsHTML(k, now, sc).replace(/^<div class="slots">|<\/div>$/g, '')}</div></div></section>
  <section class="band"><div class="wrap grid2">
   <div class="panel"><h3>How it works</h3><p>Tap an empty slot to add a card whose game hasn't started. Tap a filled slot to swap or bench him before kickoff. Points come from the same box scores as the rest of the site, so they move live on game day.</p>
   ${S.cards.length ? '' : '<p><a class="btn" href="#packs">Open packs to get cards</a></p>'}</div>
   <div class="panel"><h3>Past lineups</h3>${hist.length ? `<table class="mini"><tbody>${hist.map(h => `<tr><td class="l">${esc(h.label)}</td><td class="muted">${h.n} card${h.n === 1 ? '' : 's'}</td><td><b>${h.pts == null ? '–' : h.pts + ' pts'}</b></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Your weekly scores collect here.</p>'}</div>
  </div></section>`;
}
async function pickSlot(k, i) {
  const now = await HM.scoreboard();
  if (wkKey(now) !== k) return;
  const L = lineup(k), cur = L[i] && S.cards.find(c => c.uid === L[i]);
  if (cur) { const g = gameFor(now, cur.teamId); if (g && g.state !== 'pre') { toast(`${cur.name} is locked — his game has kicked off.`); return; } }
  const inLine = new Set(L.filter(Boolean).map(u => S.cards.find(c => c.uid === u)?.pid));
  const best = {};
  S.cards.forEach(c => { const g = gameFor(now, c.teamId); if (!g || g.state !== 'pre' || inLine.has(c.pid)) return; if (!best[c.pid] || RORDER.indexOf(c.rar) < RORDER.indexOf(best[c.pid].rar)) best[c.pid] = c; });
  const opts = Object.values(best);
  await fillXP(opts);
  const m = $('#modal');
  m.innerHTML = `<div class="mbox" style="grid-template-columns:minmax(0,1fr)" role="dialog" aria-modal="true" aria-label="Pick a card"><button class="x" data-close aria-label="Close">×</button>
   <div><h2>Slot ${i + 1}</h2><p class="sub">${opts.length ? 'Cards whose games haven’t kicked off.' : S.cards.length ? 'None of your cards have a game left to start this week.' : 'You need cards first.'}</p>
   ${cur ? `<p><button class="btn ghost" data-pick="" data-k="${esc(k)}" data-i="${i}">Bench ${esc(cur.name)}</button></p>` : ''}
   ${opts.length ? `<div class="cards" style="margin-top:14px;grid-template-columns:repeat(auto-fill,minmax(130px,1fr))">${opts.map(c => `<div data-pick="${esc(c.uid)}" data-k="${esc(k)}" data-i="${i}">${cardHTML(c, XPC[c.uid])}<div class="pg">${pgLine(c, { games: now.games })}</div></div>`).join('')}</div>` : S.cards.length ? '' : '<a class="btn" href="#packs">Open a pack</a>'}</div></div>`;
  m.hidden = false;
}


/* ---------- profile: photo, banner, colour ---------- */
const ACCENTS = [['Violet', '#7b61ff'], ['Royal', '#3d7bff'], ['Ice', '#4fd8ff'], ['Mint', '#1fd39a'], ['Volt', '#c6f432'], ['Gold', '#f7c600'], ['Blaze', '#ff7a1a'], ['Red', '#ff4d5a'], ['Pink', '#ff5fb0']];
const prof = () => (S.profile ||= { name: '', handle: '', pfp: '', banner: '', acc: '#7b61ff', fav: '', pins: [] });
function applyAccent(c) {
  c = /^#[0-9a-f]{6}$/i.test(c || '') ? c : (prof().acc || '#7b61ff');
  const r = document.documentElement.style;
  r.setProperty('--acc', c); r.setProperty('--on-acc', lum(c) > .42 ? '#0b0b0d' : '#ffffff');
}
const initial = () => esc((prof().name || 'Y').trim().charAt(0).toUpperCase() || 'Y');
function updMe() {
  const P = prof(), inner = P.pfp ? `<img src="${esc(P.pfp)}" alt="">` : initial();
  const me = $('#me'); if (me) me.innerHTML = inner;
  const dk = $('#dkav'); if (dk) dk.innerHTML = inner;
}
function shrink(file, W, H) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d'), k = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
      g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', .84));
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
    im.src = url;
  });
}
async function profile() {
  const P = prof(), pool = await getPool().catch(() => []);
  await fillXP(S.cards);
  checkAch();
  const owned = new Set(S.cards.map(c => c.pid));
  const got = pool.filter(p => owned.has(p.id)).length;
  const best = S.cards.length ? Math.max(...S.cards.map(c => XPC[c.uid].lv)) : 0;
  const total = HM.r1(S.cards.reduce((a, c) => a + XPC[c.uid].xp, 0));
  const pinned = (P.pins || []).map(u => S.cards.find(c => c.uid === u)).filter(Boolean);
  const show = pinned.length ? pinned : [...S.cards].sort((a, b) => XPC[b.uid].xp - XPC[a.uid].xp).slice(0, 4);
  const fav = P.fav && TEAMS[P.fav];
  const banner = P.banner ? `background-image:url('${esc(P.banner)}')` : `background-image:radial-gradient(80% 140% at 20% 0%,color-mix(in srgb,var(--acc) 70%,transparent),transparent 70%),radial-gradient(60% 120% at 100% 100%,${esc(fav ? fav.color : '#222')}cc,transparent 70%),repeating-linear-gradient(90deg,transparent 0 46px,rgba(255,255,255,.05) 46px 48px),#0b0b0e`;
  return `<section class="pro"><div class="pban" style="${banner}"></div>
  <div class="wrap pwrap">
   <div class="pav">${P.pfp ? `<img src="${esc(P.pfp)}" alt="">` : `<span>${initial()}</span>`}${fav ? `<span class="pbadge">${logo(P.fav, 'pbl')}</span>` : ''}</div>
   <div class="pid"><h1 class="pname">${esc(P.name || 'Your profile')}</h1>${P.handle ? `<div class="phandle">@${esc(P.handle)}</div>` : '<div class="phandle muted">Add a name, photo and banner</div>'}
</div>
   <div class="pstats"><div><b class="n" data-count>${S.cards.length}</b><span>Cards</span></div><div><b class="n" data-count>${(S.perfs || []).length}</b><span>Performances</span></div><div><b class="n" data-count>${best}</b><span>Best level</span></div><div><b class="n" data-count>${total}</b><span>Total XP</span></div></div>
   <div class="pbtns"><button class="btn" data-share>Share profile</button><button class="btn" data-edit>Edit profile</button></div>
  </div></section>
  <section class="band"><div class="wrap"><div class="head feath"><h2><span class="fico">${ICO.star}</span>Featured</h2>${S.cards.length ? '<button class="mgbtn" data-manage>Manage <i>›</i></button>' : ''}</div>
   ${show.length ? `<div class="featgrid">${show.map(c => cardHTML(c, XPC[c.uid])).join('')}</div>${pinned.length ? '' : '<p class="muted" style="font-size:14px">Showing your top cards. Tap Manage to choose up to 6.</p>'}` : `<div class="empty"><p style="margin-top:0">No cards yet.</p><a class="btn" href="#packs">Open a pack</a></div>`}
  </div></section>
  <section class="band" style="padding-top:0"><div class="wrap"><div class="head"><h2>Achievements</h2><span class="muted">${Object.keys(S.ach || {}).length} of ${ACH.length}</span></div>
   <div class="strkbar"><span class="strk big">${flameSVG}<b>${streakNow()}</b></span><div><b>${streakNow() ? `${streakNow()}-day check-in streak` : 'No streak yet'}</b><span>Check in on Play every day: each day adds +10 coins, up to +70.</span></div></div>
   <div class="achs">${ACH.map(a => `<div class="ach${S.ach && S.ach[a.id] ? ' on' : ''}"><span class="medal8">${badgeSVG()}</span><div><b>${esc(a.name)}</b><span>${esc(a.desc)}</span>${a.bonus ? `<em>+${fmtC(a.bonus)} coins</em>` : ''}</div></div>`).join('')}</div>
  </div></section>`;
}
async function manageFeatured() {
  await fillXP(S.cards);
  const P = prof(), pins = P.pins || [];
  const list = [...S.cards].sort((a, b) => (pins.includes(b.uid) - pins.includes(a.uid)) || RORDER.indexOf(a.rar) - RORDER.indexOf(b.rar) || XPC[b.uid].xp - XPC[a.uid].xp);
  const m = $('#modal');
  m.innerHTML = `<div class="mbox mgr" role="dialog" aria-modal="true" aria-label="Manage featured cards"><button class="x" data-close aria-label="Close">×</button>
   <h2>Featured cards</h2><p class="sub">${pins.length}/6 featured. Tap a card to add or remove it from your profile.</p>
   <div class="mggrid">${list.map(c => `<button class="mgc${pins.includes(c.uid) ? ' on' : ''}" data-pin="${esc(c.uid)}" aria-pressed="${pins.includes(c.uid)}">${cardHTML(c, XPC[c.uid])}<i class="mgk">${pins.includes(c.uid) ? pins.indexOf(c.uid) + 1 : '+'}</i></button>`).join('')}</div>
   <p style="margin-top:14px"><button class="btn" data-close>Done</button></p></div>`;
  m.hidden = false;
}
let DRAFT = null;
function openEdit() {
  const P = prof(); DRAFT = { ...P };
  const m = $('#modal');
  const swatch = ([n, c]) => `<button type="button" class="sw8${DRAFT.acc.toLowerCase() === c ? ' on' : ''}" data-acc="${c}" style="--s:${c}" aria-label="${n}" title="${n}"></button>`;
  m.innerHTML = `<form class="mbox edit" id="editf" role="dialog" aria-modal="true" aria-label="Edit profile"><button type="button" class="x" data-close aria-label="Close">×</button>
   <div class="eban" id="eban" style="${DRAFT.banner ? `background-image:url('${esc(DRAFT.banner)}')` : ''}"><label class="ebtn">Change banner<input type="file" accept="image/*" id="bannerIn" hidden></label>${DRAFT.banner ? '<button type="button" class="ebtn" data-rm="banner">Remove</button>' : ''}</div>
   <div class="eav"><div class="pav sm" id="epav">${DRAFT.pfp ? `<img src="${esc(DRAFT.pfp)}" alt="">` : `<span>${initial()}</span>`}</div><label class="btn ghost" style="min-height:42px">Change photo<input type="file" accept="image/*" id="pfpIn" hidden></label>${DRAFT.pfp ? '<button type="button" class="chip" data-rm="pfp">Remove</button>' : ''}</div>
   <label class="fld"><span>Display name</span><input id="fName" maxlength="24" value="${esc(DRAFT.name)}" placeholder="Tokyo" autocomplete="off"></label>
   <label class="fld"><span>Handle</span><input id="fHandle" maxlength="20" value="${esc(DRAFT.handle)}" placeholder="yourname" autocomplete="off"></label>
   <label class="fld"><span>Favorite team</span><select id="fFav"><option value="">None</option>${TEAM_LIST.slice().sort((a, b) => a.name.localeCompare(b.name)).map(t => `<option value="${esc(t.id)}"${t.id === DRAFT.fav ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
   <div class="fld"><span>Accent colour</span><div class="sws">${ACCENTS.map(swatch).join('')}<label class="sw8 cust" title="Custom"><input type="color" id="fAcc" value="${esc(DRAFT.acc)}"></label>${DRAFT.fav ? '' : ''}<button type="button" class="chip" data-teamacc>Use team colour</button></div></div>
   <div class="ebtns"><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn">Save</button></div>
  </form>`;
  m.hidden = false;
  const f = $('#editf');
  const pick = c => { DRAFT.acc = c; applyAccent(c); $$('.sw8', f).forEach(b => b.classList.toggle('on', b.dataset.acc === c)); };
  f.addEventListener('click', e => {
    const a = e.target.closest('[data-acc]'); if (a) pick(a.dataset.acc);
    if (e.target.closest('[data-teamacc]')) { const t = TEAMS[$('#fFav').value]; if (t) pick(lum(t.color) < .03 ? t.alt : t.color); else toast('Pick a favorite team first.'); }
    const rm = e.target.closest('[data-rm]'); if (rm) { DRAFT[rm.dataset.rm] = ''; if (rm.dataset.rm === 'pfp') $('#epav').innerHTML = `<span>${initial()}</span>`; else $('#eban').style.backgroundImage = ''; rm.remove(); }
  });
  $('#fAcc').addEventListener('input', e => pick(e.target.value));
  $('#pfpIn').addEventListener('change', async e => { const fl = e.target.files[0]; if (!fl) return; try { DRAFT.pfp = await shrink(fl, 320, 320); $('#epav').innerHTML = `<img src="${esc(DRAFT.pfp)}" alt="">`; } catch (_) { toast('That image couldn’t be read.'); } });
  $('#bannerIn').addEventListener('change', async e => { const fl = e.target.files[0]; if (!fl) return; try { DRAFT.banner = await shrink(fl, 1200, 420); $('#eban').style.backgroundImage = `url('${DRAFT.banner}')`; } catch (_) { toast('That image couldn’t be read.'); } });
  f.addEventListener('submit', e => {
    e.preventDefault();
    DRAFT.name = $('#fName').value.trim().slice(0, 24);
    DRAFT.handle = $('#fHandle').value.trim().replace(/^@/, '').replace(/[^a-z0-9_.]/gi, '').slice(0, 20);
    DRAFT.fav = $('#fFav').value;
    if (DRAFT.fav && DRAFT.fav !== (S.profile && S.profile.fav)) DRAFT.favAt = new Date().toISOString();
    const old = S.profile; S.profile = { ...DRAFT };
    if (!save()) { S.profile = old; applyAccent(); toast('Couldn’t save — try a smaller banner image.'); return; }
    DRAFT = null; $('#modal').hidden = true; updMe(); toast('Profile saved'); route(true);
  });
}
function closeModal() { $('#modal').hidden = true; if (DRAFT) { DRAFT = null; applyAccent(); } }
async function shareProfile() { return openShare('profile'); }


/* ---------- streaks, bonus packs, achievements ---------- */
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function streakNow() { const st = S.streak || { n: 0, last: '' }; const y = new Date(); y.setDate(y.getDate() - 1); return (st.last === today() || st.last === ymd(y)) ? st.n : 0; }
function bumpStreak() {
  const st = S.streak || { n: 0, last: '' };
  if (st.last === today()) return;
  const y = new Date(); y.setDate(y.getDate() - 1);
  st.n = st.last === ymd(y) ? st.n + 1 : 1; st.last = today(); S.streak = st;
}
const ACH = [
  { id: 'first', name: 'Kickoff', desc: 'Pull your first card', bonus: 0 },
  { id: 'shiny', name: 'Shiny', desc: 'Pull a Chrome card or better', bonus: 100 },
  { id: 'gold', name: 'Golden', desc: 'Pull a Gold card', bonus: 250 },
  { id: 'ice', name: 'Black Ice', desc: 'Pull a Black Ice card', bonus: 750 },
  { id: 'lv5', name: 'Pro Bowler', desc: 'Level a card to Lv 5', bonus: 200 },
  { id: 'lv7', name: 'All-Pro', desc: 'Level a card to Lv 7', bonus: 400 },
  { id: 'lv10', name: 'Canton', desc: 'Get a card to Lv 10, Hall of Fame', bonus: 1000 },
  { id: 'qb5', name: 'QB room', desc: 'Own 5 different quarterbacks', bonus: 200 },
  { id: 'set15', name: 'Depth chart', desc: 'Own 15 different players', bonus: 250 },
  { id: 'set40', name: 'Front office', desc: 'Own 40 different players', bonus: 1000 },
  { id: 'line', name: 'Full lineup', desc: 'Draft five cards in one week', bonus: 100 },
  { id: 'd100', name: 'Century', desc: 'Score 100+ points in a weekly draft', bonus: 400 },
  { id: 'str3', name: 'Heating up', desc: 'Check in 3 days in a row', bonus: 100 },
  { id: 'leg', name: 'Instant classic', desc: 'Own a Legendary performance', bonus: 500 },
  { id: 'p10', name: 'Highlight reel', desc: 'Own 10 performance cards', bonus: 200 },
  { id: 'str7', name: 'On fire', desc: 'Check in 7 days in a row', bonus: 300 }
];
function checkAch(extra = {}) {
  S.ach ||= {};
  const has = id => !!S.ach[id];
  const pids = new Set(S.cards.map(c => c.pid));
  const lvMax = Math.max(0, ...S.cards.map(c => XPC[c.uid]?.lv || 0));
  const st = streakNow();
  const cond = {
    first: S.cards.length > 0, shiny: S.cards.some(c => c.rar !== 'base'), gold: S.cards.some(c => c.rar === 'gold'), ice: S.cards.some(c => c.rar === 'ice'),
    lv5: lvMax >= 5, lv7: lvMax >= 7, lv10: lvMax >= 10,
    qb5: new Set(S.cards.filter(c => c.pos === 'QB').map(c => c.pid)).size >= 5, set15: pids.size >= 15, set40: pids.size >= 40,
    line: Object.values(S.drafts || {}).some(v => v.filter(Boolean).length === 5), d100: (extra.draft || 0) >= 100 || has('d100'),
    str3: st >= 3, str7: st >= 7, leg: (S.perfs || []).some(p => p.tier === 'legendary'), p10: (S.perfs || []).length >= 10
  };
  const fresh = ACH.filter(a => cond[a.id] && !has(a.id));
  if (!fresh.length) return [];
  fresh.forEach(a => { S.ach[a.id] = today(); if (a.bonus) earn(a.bonus, `Achievement: ${a.name}`, true); });
  save(); updPill();
  celebrate(fresh);
  return fresh;
}
function celebrate(list) {
  const el = $('#achpop'); if (!el) return;
  const a = list[0], more = list.length - 1;
  el.innerHTML = `<div class="medal8">${badgeSVG()}</div><div><small>Achievement unlocked</small><b>${esc(a.name)}</b><span>${esc(a.desc)}${a.bonus ? ` · +${fmtC(a.bonus)} coins` : ''}${more ? ` · +${more} more` : ''}</span></div>`;
  el.hidden = false; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  clearTimeout(celebrate.t); celebrate.t = setTimeout(() => { el.hidden = true; }, 4200);
}
const badgeSVG = () => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 15.4 6.8 18.1l1-5.8L3.5 8.2l5.9-.9z" fill="currentColor"/></svg>';
const flameSVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2c1 3.5-1.6 5.2-1.6 8 0 1.3.9 2.3 2 2.3 1.4 0 2-1.2 1.6-3 2.7 1.6 4 4.3 4 6.7A6 6 0 0 1 12 22a6 6 0 0 1-6-6c0-4.6 4.6-7.4 6-14z"/></svg>';

/* ---------- search ---------- */
let SIDX = null, SIDX_P = null;
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function buildIndex(onProg) {
  if (SIDX) return Promise.resolve(SIDX);
  if (SIDX_P) return SIDX_P;
  SIDX_P = (async () => {
    const pool = await getPool().catch(() => []), poolIds = new Set(pool.map(p => p.id));
    const players = new Map(); let done = 0;
    await pmap(TEAM_LIST, 6, async t => {
      try {
        const tm = await HM.team(t.id);
        tm.roster.forEach(g => g.players.forEach(p => { if (!players.has(p.id)) players.set(p.id, { k: 'p', id: p.id, name: p.name, pos: p.pos, jersey: p.jersey, teamId: t.id, n: norm(p.name), card: poolIds.has(p.id) }); }));
      } catch (e) {}
      onProg && onProg(++done, TEAM_LIST.length);
    });
    const teams = TEAM_LIST.map(t => ({ k: 't', id: t.id, name: t.name, abbr: t.abbr, n: norm(`${t.name} ${t.abbr} ${t.nick}`) }));
    SIDX = { players: [...players.values()], teams };
    return SIDX;
  })();
  return SIDX_P;
}
function runSearch(q) {
  const nq = norm(q); if (!nq || !SIDX) return [];
  const toks = nq.split(' ');
  const score = (n, extra) => {
    if (!toks.every(t => n.split(' ').some(w => w.startsWith(t)) || n.includes(t))) return -1;
    let s = 0; if (n.startsWith(nq)) s += 50; if (n.split(' ').some(w => w.startsWith(toks[0]))) s += 20; return s + extra;
  };
  const T2 = SIDX.teams.map(t => ({ ...t, s: score(t.n, 40) })).filter(x => x.s >= 0);
  const P2 = SIDX.players.map(p => ({ ...p, s: score(p.n, p.card ? 30 : 0) })).filter(x => x.s >= 0);
  return [...T2, ...P2].sort((a, b) => b.s - a.s || a.name.localeCompare(b.name)).slice(0, 30);
}
let SPICK = null;
function openSearch(onPick, title) {
  SPICK = typeof onPick === 'function' ? onPick : null;
  const sv = $('#sv'); sv.hidden = false; document.body.classList.add('lock');
  sv.innerHTML = `<div class="sbox"><div class="sbar"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16.5 16.5 21 21" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg><input id="sq" type="search" placeholder="${SPICK ? esc(title || 'Pick a player') : 'Players and teams'}" autocomplete="off" enterkeyhint="go" aria-label="Search players and teams"><button class="chip" data-sclose>Cancel</button></div><div id="sres" class="sres"></div></div>`;
  const inp = $('#sq'), res = $('#sres');
  const render = () => {
    const q = inp.value;
    if (!SIDX) { res.innerHTML = `<p class="muted sp">Loading every roster…</p>`; return; }
    if (!q.trim()) { const pool = POOL || []; res.innerHTML = `<p class="sh">${SPICK ? esc(title || 'Pick a player') : 'Cards in the set'}</p>${pool.slice(0, 12).map(p => row({ k: 'p', id: p.id, name: p.name, pos: p.pos, teamId: p.teamId, card: true })).join('')}`; return; }
    const r = runSearch(q).filter(x => !SPICK || x.k === 'p');
    res.innerHTML = r.length ? r.map(row).join('') : `<p class="muted sp">No players or teams match “${esc(q)}”.</p>`;
  };
  const row = x => x.k === 't'
    ? `<a class="srow" href="#team-${esc(x.id)}">${logo(x.id, 'slg')}<span><b>${esc(x.name)}</b><small>Team</small></span></a>`
    : SPICK ? `<button class="srow" data-spick="${esc(x.id)}">${avatar(x.id, x.teamId)}<span><b>${esc(x.name)}</b><small>${esc(x.pos)} · ${esc(T(x.teamId).abbr)}</small></span></button>` : `<a class="srow" href="#player-${esc(x.id)}">${avatar(x.id, x.teamId)}<span><b>${esc(x.name)}</b><small>${esc(x.pos)}${x.jersey ? ' · #' + esc(x.jersey) : ''} · ${esc(T(x.teamId).abbr)}</small></span>${x.card ? '<em class="cardtag">Card</em>' : ''}</a>`;
  inp.addEventListener('input', render);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { const a = $('.srow', res); if (a) a.click(); } });
  render();
  buildIndex((d, n) => { if (!SIDX) res.innerHTML = `<p class="muted sp">Loading every roster… ${d}/${n}</p>`; }).then(render);
  setTimeout(() => inp.focus(), 50);
}
function closeSearch() { const sv = $('#sv'); if (sv && !sv.hidden) { sv.hidden = true; sv.innerHTML = ''; document.body.classList.remove('lock'); } }

/* ---------- share image (1080×1350, whole card in frame) ---------- */
function loadImg(src) { return new Promise(r => { if (!src) return r(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => r(im); im.onerror = () => r(null); im.src = src.startsWith('data:') ? src : src.replace('w=350&h=254', 'w=700&h=508'); }); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
/* ---------- share: designed images in Story / Post / Square, native share, save, X, copy link ---------- */
const RCV = {
  base: { ra: '#d7dce2', ra2: '#ffffff', metal: ['#2f3238', '#c9ced4', '#555960', '#f1f3f5', '#474b52', '#b4b9bf', '#2b2e33'], chrome: ['#ffffff', '#eef0f3', '#9ea4ac', '#f6f7f9', '#c3c8ce'] },
  chrome: { ra: '#4fe3ff', ra2: '#b9f6ff', metal: ['#03263a', '#7af0ff', '#0b4f72', '#e2fcff', '#0a4566', '#58d6f5', '#031c2b'], chrome: ['#ffffff', '#eef0f3', '#9ea4ac', '#f6f7f9', '#c3c8ce'] },
  gold: { ra: '#ffc23d', ra2: '#fff0b8', metal: ['#3d2604', '#ffe08a', '#8a5a0c', '#fff5cf', '#7a4f0a', '#f1c255', '#2e1c02'], chrome: ['#fffbe9', '#ffe9a6', '#c8922a', '#fff3c9', '#e0b252'] },
  ice: { ra: '#a46bff', ra2: '#ff6bd6', metal: ['#0d0619', '#8c5cff', '#23113f', '#e6d6ff', '#1d0d36', '#b07cff', '#08040f'], chrome: ['#ffffff', '#eef0f3', '#9ea4ac', '#f6f7f9', '#c3c8ce'] }
};
const SITE = 'https://clutchr.dev-zero.dev';
const hexA = (hex, a) => { const h = hex.replace('#', ''); return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`; };
const ls = (g, v) => { try { g.letterSpacing = v; } catch (e) {} };
function vgrad(g, x, y, h, cols) { const gr = g.createLinearGradient(x, y, x, y + h); cols.forEach((c, i) => gr.addColorStop(i / (cols.length - 1), c)); return gr; }
function fitFont(g, txt, font, size, maxW) { let s = size; g.font = font.replace('{s}', s); while (g.measureText(txt).width > maxW && s > 10) { s -= 2; g.font = font.replace('{s}', s); } return s; }
// draws one player card exactly like the on-site design, top-left at (X,Y), width cw
async function drawCard(g, c, x, X, Y, cw) {
  const u = cw / 100, H = cw * 1.4, R = RCV[c.rar] || RCV.base, t = T(c.teamId), D = '"Inter Tight", Inter, sans-serif';
  const [ph, lg] = await Promise.all([loadImg(HM.IMG.player(c.pid)), loadImg(HM.IMG.team(t.abbr))]);
  g.save(); g.shadowColor = c.rar === 'base' ? 'rgba(0,0,0,.85)' : hexA(R.ra, .75); g.shadowBlur = c.rar === 'base' ? 10 * u : 12 * u; g.shadowOffsetY = c.rar === 'base' ? 4 * u : 0;
  rr(g, X, Y, cw, H, 6.5 * u); g.fillStyle = '#000'; g.fill(); g.restore();
  let gr = g.createLinearGradient(X, Y, X + cw, Y + H); R.metal.forEach((col, i, A) => gr.addColorStop(i / (A.length - 1), col));
  rr(g, X, Y, cw, H, 6.5 * u); g.fillStyle = gr; g.fill();
  const ix = X + 2.3 * u, iy = Y + 2.3 * u, iw = cw - 4.6 * u, ih = H - 4.6 * u;
  rr(g, ix, iy, iw, ih, 4.8 * u); g.fillStyle = vgrad(g, ix, iy, ih, [R.ra, shade(R.ra, .7), '#000', '#000', shade(R.ra, .7), R.ra]); g.fill();
  const bx = ix + .7 * u, by = iy + .7 * u, bw = iw - 1.4 * u, bh = ih - 1.4 * u;
  g.save(); rr(g, bx, by, bw, bh, 4.2 * u); g.clip();
  g.fillStyle = vgrad(g, bx, by, bh, c.rar === 'ice' ? ['#0b0716', '#030205', '#030205'] : ['#14141b', '#050507', '#050507']); g.fillRect(bx, by, bw, bh);
  const glow = (cx, cy, r, col) => { const q = g.createRadialGradient(cx, cy, 0, cx, cy, r); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(bx, by, bw, bh); };
  if (c.rar === 'ice') { glow(bx + bw * .18, by + bh * .28, bw * .45, 'rgba(255,90,210,.32)'); glow(bx + bw * .86, by + bh * .18, bw * .48, 'rgba(90,220,255,.26)'); glow(bx + bw * .58, by + bh * .52, bw * .6, 'rgba(140,90,255,.34)'); }
  glow(bx + bw / 2, by + bh * .33, bw * .58, hexA(R.ra, .4));
  glow(bx + bw / 2, by + bh * 1.04, bw * .85, hexA(t.color || '#333333', .7));
  // rarity art
  g.save();
  if (c.rar === 'base') {
    g.fillStyle = 'rgba(255,255,255,.14)'; const st = 2.6 * u;
    for (let yy = by; yy < by + bh * .7; yy += st) for (let xx = bx; xx < bx + bw; xx += st) { const k = 1 - ((xx - bx) / bw * .5 + (yy - by) / bh * 1.1); if (k > 0) { g.globalAlpha = Math.min(1, k); g.beginPath(); g.arc(xx, yy, .32 * u, 0, 7); g.fill(); } }
    g.globalAlpha = .6; g.translate(bx + bw * .5, by + bh * .5); g.rotate(28 * Math.PI / 180);
    g.fillStyle = hexA(t.color || '#444444', .75); g.fillRect(bw * .18, -bh, bw * .09, bh * 2); g.fillStyle = hexA(ta(c.teamId), .4); g.fillRect(bw * .3, -bh, bw * .025, bh * 2);
  } else if (c.rar === 'chrome') {
    const cx = bx + bw / 2, cy = by + bh * .3; g.globalAlpha = .9;
    for (let k = 0; k < 72; k++) { const a = k / 72 * Math.PI * 2; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, bw * 1.1, a, a + .035); g.closePath(); const q = g.createRadialGradient(cx, cy, 0, cx, cy, bw * .9); q.addColorStop(0, 'rgba(160,245,255,.22)'); q.addColorStop(1, 'rgba(160,245,255,0)'); g.fillStyle = q; g.fill(); }
    g.globalAlpha = 1; const pg = g.createLinearGradient(bx, by, bx + bw, by + bh * .6); pg.addColorStop(.26, 'rgba(0,0,0,0)'); pg.addColorStop(.42, 'rgba(255,110,220,.12)'); pg.addColorStop(.52, 'rgba(110,240,255,.14)'); pg.addColorStop(.6, 'rgba(255,240,140,.1)'); pg.addColorStop(.72, 'rgba(0,0,0,0)'); g.fillStyle = pg; g.fillRect(bx, by, bw, bh);
  } else if (c.rar === 'gold') {
    g.strokeStyle = 'rgba(255,211,106,.38)'; g.lineWidth = .18 * u; const fw = 12 * u, fh = 6 * u;
    for (let row = 0, yy = by; yy < by + bh * .7; row++, yy += fh) { g.globalAlpha = Math.max(0, 1 - (yy - by) / (bh * .7)); for (let xx = bx - (row % 2 ? fw / 2 : 0); xx < bx + bw + fw; xx += fw) for (const rr2 of [1, .75, .5, .25]) { g.beginPath(); g.arc(xx + fw / 2, yy + fh, fw / 2 * rr2, Math.PI, 0); g.stroke(); } }
    g.globalAlpha = 1; g.fillStyle = '#fff3c4'; [[.18, .22], [.78, .14], [.64, .46], [.3, .58]].forEach(([p, q]) => { g.beginPath(); g.arc(bx + bw * p, by + bh * q, .45 * u, 0, 7); g.fill(); });
  } else {
    let sd = 7; const rnd = () => (sd = (sd * 9301 + 49297) % 233280) / 233280;
    for (let k = 0; k < 26; k++) { g.globalAlpha = .4 + rnd() * .6; g.fillStyle = '#fff'; g.beginPath(); g.arc(bx + bw * rnd(), by + bh * .7 * rnd(), (.25 + rnd() * .4) * u, 0, 7); g.fill(); }
    g.globalAlpha = .28; g.strokeStyle = '#cdb6ff'; g.lineWidth = .12 * u; const hw = 9 * u, hh = hw * 1.71;
    for (let yy = by; yy < by + bh * .75; yy += hh) for (let xx = bx; xx < bx + bw + hw; xx += hw) { g.beginPath(); [[.5, 0], [1, .167], [1, .5], [.5, .667], [0, .5], [0, .167], [.5, 0]].forEach(([p, q], i) => g[i ? 'lineTo' : 'moveTo'](xx + p * hw, yy + q * hh)); g.moveTo(xx + .5 * hw, yy + .667 * hh); g.lineTo(xx + .5 * hw, yy + hh); g.stroke(); }
  }
  g.restore();
  // outlined jersey number
  if (c.jersey) { g.save(); g.font = `italic 900 ${64 * u}px ${D}`; g.textAlign = 'center'; g.textBaseline = 'top'; ls(g, `${-2.5 * u}px`); g.lineWidth = .5 * u; g.strokeStyle = hexA(R.ra, .5); g.globalAlpha = .8; g.strokeText(c.jersey, bx + bw / 2, by + bh * .02); g.restore(); }
  if (lg) { g.save(); g.globalAlpha = .13; g.filter = 'grayscale(1) brightness(1.7)'; const lw = bw * .52; g.translate(bx + bw * 1.12 - lw / 2, by + bh * .34 + lw / 2); g.rotate(-6 * Math.PI / 180); g.drawImage(lg, -lw / 2, -lw / 2, lw, lw); g.restore(); }
  if (ph) {
    const pw = bw * 1.18, phh = pw * ph.height / ph.width, tmp = document.createElement('canvas'); tmp.width = Math.round(pw); tmp.height = Math.round(phh);
    const tg = tmp.getContext('2d'); tg.drawImage(ph, 0, 0, pw, phh);
    const f = tg.createLinearGradient(0, 0, 0, phh); f.addColorStop(0, '#000'); f.addColorStop(.6, '#000'); f.addColorStop(.76, 'rgba(0,0,0,.5)'); f.addColorStop(.9, 'rgba(0,0,0,0)');
    tg.globalCompositeOperation = 'destination-in'; tg.fillStyle = f; tg.fillRect(0, 0, pw, phh);
    g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 2.6 * u; g.shadowOffsetY = 2 * u; g.drawImage(tmp, bx + (bw - pw) / 2, by + bh * .07); g.restore();
  }
  const sh = g.createLinearGradient(bx, by, bx + bw, by + bh); sh.addColorStop(.38, 'rgba(255,255,255,0)'); sh.addColorStop(.47, 'rgba(255,255,255,.1)'); sh.addColorStop(.5, 'rgba(255,255,255,.18)'); sh.addColorStop(.53, 'rgba(255,255,255,.1)'); sh.addColorStop(.62, 'rgba(255,255,255,0)'); g.fillStyle = sh; g.fillRect(bx, by, bw, bh);
  g.restore();
  // top row: team logo + position, jersey
  const L = X + cw * .07, Rt = X + cw * .93, topY = Y + H * .085;
  if (lg) g.drawImage(lg, L, topY - 3.7 * u, 7.4 * u, 7.4 * u);
  g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = `italic 900 ${5.2 * u}px ${D}`; g.fillStyle = R.ra; g.shadowColor = hexA(R.ra, .6); g.shadowBlur = 3 * u; g.fillText(c.pos || '', L + 9 * u, topY); g.shadowBlur = 0;
  g.textAlign = 'right'; g.font = `italic 900 ${9.4 * u}px ${D}`; g.fillStyle = vgrad(g, 0, topY - 5 * u, 10 * u, R.chrome); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowOffsetY = .5 * u; g.fillText('#' + (c.jersey || '00'), Rt, topY); g.shadowColor = 'transparent'; g.shadowOffsetY = 0;
  // name
  const parts = c.name.trim().split(/\s+/), last = (c.last || parts.slice(1).join(' ') || c.name).toUpperCase(), first = last === c.name.toUpperCase() ? '' : parts[0].toUpperCase();
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const mx = X + cw / 2;
  if (first) { g.font = `italic 900 ${6.2 * u}px ${D}`; g.fillStyle = vgrad(g, 0, Y + H * .59, 6 * u, R.chrome); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowOffsetY = .4 * u; g.fillText(first, mx, Y + H * .632); }
  const fs = fitFont(g, last, `italic 900 {s}px ${D}`, Math.min(15.5, 120 / Math.max(5, last.length + .5)) * u, cw * .86);
  g.fillStyle = vgrad(g, 0, Y + H * .655, fs, R.chrome); g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowOffsetY = .7 * u; g.shadowBlur = 2 * u; g.fillText(last, mx, Y + H * .655 + fs * .78); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.font = `700 ${3.3 * u}px Inter, sans-serif`; ls(g, `${.8 * u}px`); g.fillStyle = 'rgba(255,255,255,.72)'; const tn = (t.name || c.team || '').toUpperCase(); g.fillText(tn, mx, Y + H * .772); const tw = g.measureText(tn).width; ls(g, '0px');
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(X + cw * .06, Y + H * .766, (cw * .88 - tw) / 2 - 2 * u, .2 * u); g.fillRect(mx + tw / 2 + 2 * u, Y + H * .766, (cw * .88 - tw) / 2 - 2 * u, .2 * u);
  // stats row
  const sb = stackBoost(c), mult = HM.r1((RAR[c.rar] || RAR.base).mult * (1 + sb)), cy0 = Y + H * .788, ch0 = H * .085;
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(X + cw * .06, cy0, cw * .88, ch0); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(X + cw * .06, cy0, cw * .88, .2 * u); g.fillRect(X + cw * .06, cy0 + ch0, cw * .88, .2 * u);
  [['LEVEL', String(x.lv)], ['BOOST', '×' + mult], ['COINS', fmtC(c.earned || 0)]].forEach(([k, v], i) => {
    const cx = X + cw * .06 + cw * .88 * (i + .5) / 3; if (i) { g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(X + cw * .06 + cw * .88 * i / 3, cy0 + ch0 * .15, .2 * u, ch0 * .7); }
    g.font = `italic 900 ${7 * u}px ${D}`; g.fillStyle = i === 0 && x.lv >= 7 ? '#ffd76a' : '#fff'; g.fillText(v, cx, cy0 + ch0 * .55);
    g.font = `italic 800 ${3.5 * u}px Inter, sans-serif`; ls(g, `${.3 * u}px`); g.fillStyle = R.ra; g.fillText(k, cx, cy0 + ch0 * .9); ls(g, '0px');
  });
  // xp bar + text + stack line
  const pct = x.next ? Math.min(1, (x.xp - x.prev) / (x.next - x.prev)) : 1, byy = Y + H * .905;
  rr(g, X + cw * .06, byy, cw * .88, 1.3 * u, .65 * u); g.fillStyle = 'rgba(255,255,255,.12)'; g.fill();
  rr(g, X + cw * .06, byy, Math.max(1.3 * u, cw * .88 * pct), 1.3 * u, .65 * u); const xg = g.createLinearGradient(X, 0, X + cw, 0); xg.addColorStop(0, shade(R.ra, -.4)); xg.addColorStop(1, R.ra); g.fillStyle = xg; g.fill();
  g.textAlign = 'left'; g.font = `800 ${3.4 * u}px Inter, sans-serif`; g.fillStyle = '#fff'; g.fillText(x.next ? `${x.xp}/${x.next} to Lv ${x.lv + 1}` : `${x.xp} XP · max level`, X + cw * .06, Y + H * .945);
  const stk = (c.stack || []).map(id => (S.perfs || []).find(z => z.uid === id)).filter(Boolean);
  let sx = X + cw * .94; g.textAlign = 'right';
  for (const p of stk.slice().reverse()) { const tg = stackTag(p); g.font = `900 ${3 * u}px Inter, sans-serif`; const w = g.measureText(tg).width + 2.2 * u; rr(g, sx - w, Y + H * .945 - 3.1 * u, w, 4.2 * u, 1 * u); g.fillStyle = hexA(TIER[p.tier].c1, .35); g.fill(); g.fillStyle = '#fff'; g.fillText(tg, sx - 1.1 * u, Y + H * .945); sx -= w + 1 * u; }
  g.font = `900 ${3.4 * u}px Inter, sans-serif`; g.fillStyle = '#fff'; g.fillText(`×${mult}`, sx, Y + H * .945); const mw = g.measureText(`×${mult}`).width; g.fillStyle = R.ra; g.font = `${3.6 * u}px sans-serif`; g.fillText('🚀', sx - mw - .6 * u, Y + H * .945);
  // rarity tab
  const rn = (RAR[c.rar] || RAR.base).name.toUpperCase(); g.font = `italic 900 ${3.9 * u}px ${D}`; ls(g, `${.2 * u}px`); const rw = g.measureText(rn).width + 13 * u, rh = 6 * u, rx = X + cw / 2 - rw / 2, ry = Y - 2.6 * u;
  g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 2.4 * u; g.shadowOffsetY = 1 * u; rr(g, rx, ry, rw, rh, 2 * u);
  if (c.rar === 'ice') { const q = g.createLinearGradient(rx, 0, rx + rw, 0); q.addColorStop(0, '#ff8ad8'); q.addColorStop(.4, '#a46bff'); q.addColorStop(.8, '#6be3ff'); g.fillStyle = q; } else g.fillStyle = vgrad(g, 0, ry, rh, [shade(R.ra, -.45), R.ra, shade(R.ra, .3)]);
  g.fill(); g.restore(); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#0b0b10'; g.fillText(rn, rx + 2.6 * u, ry + rh / 2); ls(g, '0px');
  const lvx = rx + rw - 6.4 * u; rr(g, lvx, ry + 1 * u, 4.6 * u, 4 * u, 1.2 * u); g.fillStyle = '#0b0b10'; g.fill(); g.fillStyle = R.ra; g.textAlign = 'center'; g.font = `900 ${3.6 * u}px Inter, sans-serif`; g.fillText(String(x.lv), lvx + 2.3 * u, ry + rh / 2 + .2 * u);
  g.textBaseline = 'alphabetic';
}
function shareBG(g, W, H, col, cy) {
  g.fillStyle = '#06050a'; g.fillRect(0, 0, W, H);
  let q = g.createRadialGradient(W / 2, cy, 0, W / 2, cy, W * .95); q.addColorStop(0, hexA(col, .55)); q.addColorStop(.55, hexA(col, .12)); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  g.save(); g.translate(W / 2, cy); for (let k = 0; k < 36; k++) { g.rotate(Math.PI * 2 / 36); const r = g.createLinearGradient(0, 0, 0, -H); r.addColorStop(0, hexA(col, .14)); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(0, 0); g.lineTo(-W * .045, -H); g.lineTo(W * .045, -H); g.closePath(); g.fill(); } g.restore();
  g.fillStyle = 'rgba(255,255,255,.035)'; for (let y = 0; y < H; y += 6) for (let x = (y / 6) % 2 ? 3 : 0; x < W; x += 6) if ((x * 7 + y * 13) % 11 < 2) g.fillRect(x, y, 2, 2);
}
function shareBrand(g, x, y, s, align = 'left') {
  const D = '"Inter Tight", Inter, sans-serif'; g.save(); g.textBaseline = 'middle';
  g.font = `italic 900 ${s}px ${D}`; ls(g, `${s * .02}px`); const w = g.measureText('CLUTCH’R').width, hx = align === 'center' ? x - (w + s * 1.25) / 2 : x;
  g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k - Math.PI / 2; g.lineTo(hx + s * .45 + s * .48 * Math.cos(a), y + s * .48 * Math.sin(a)); } g.closePath(); g.fillStyle = '#fff'; g.fill();
  g.fillStyle = '#0b0b10'; g.beginPath(); g.moveTo(hx + s * .2, y - s * .16); g.lineTo(hx + s * .45, y); g.lineTo(hx + s * .2, y + s * .16); g.fill(); g.beginPath(); g.moveTo(hx + s * .7, y - s * .16); g.lineTo(hx + s * .45, y); g.lineTo(hx + s * .7, y + s * .16); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText('CLUTCH’R', hx + s * 1.15, y + s * .04); ls(g, '0px'); g.restore();
}
async function renderCardShare(c, fmt) {
  try { await Promise.all(['italic 900 80px "Inter Tight"', '900 80px "Inter Tight"', '800 40px Inter', '700 40px Inter'].map(f => document.fonts.load(f))); } catch (e) {}
  const x = XPC[c.uid] || cardXP(c, await HM.gamelog(c.pid).catch(() => null));
  const W = 1080, H = fmt === 'story' ? 1920 : fmt === 'square' ? 1080 : 1350;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const R = RCV[c.rar] || RCV.base, P = prof(), D = '"Inter Tight", Inter, sans-serif', rn = (RAR[c.rar] || RAR.base).name;
  const by = (cw, cy) => [cw, cy];
  if (fmt === 'square') {
    shareBG(g, W, H, R.ra, 520); const [cw, cy] = by(500, 210); await drawCard(g, c, x, 70, cy, cw);
    const tx = 640; shareBrand(g, tx, 150, 44);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = R.ra; g.font = `italic 900 30px ${D}`; ls(g, '3px'); g.fillText('PULLED A', tx, 330); ls(g, '0px');
    fitFont(g, rn.toUpperCase(), `italic 900 {s}px ${D}`, 88, 380); g.fillStyle = vgrad(g, 0, 345, 88, R.chrome); g.fillText(rn.toUpperCase(), tx, 420);
    g.fillStyle = '#fff'; fitFont(g, c.name, `800 {s}px Inter`, 44, 380); g.fillText(c.name, tx, 500);
    g.font = '600 30px Inter'; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText(`Lv ${x.lv} · ${tierOf(x.lv)}`, tx, 552); g.fillText(`${(T(c.teamId).name || c.team)}`, tx, 596);
    if (P.handle) { g.fillStyle = R.ra; g.font = '800 32px Inter'; g.fillText('@' + P.handle, tx, 800); }
    g.fillStyle = 'rgba(255,255,255,.45)'; g.font = '600 24px Inter'; g.fillText('clutchr.dev-zero.dev', tx, 850);
  } else if (fmt === 'story') {
    shareBG(g, W, H, R.ra, 1000); shareBrand(g, W / 2, 150, 54, 'center');
    g.textAlign = 'center'; g.fillStyle = R.ra; g.font = `italic 900 38px ${D}`; ls(g, '6px'); g.fillText('PULLED A', W / 2, 290); ls(g, '0px');
    fitFont(g, rn.toUpperCase(), `italic 900 {s}px ${D}`, 150, W - 140); g.fillStyle = vgrad(g, 0, 300, 150, R.chrome); g.shadowColor = hexA(R.ra, .6); g.shadowBlur = 30; g.fillText(rn.toUpperCase(), W / 2, 430); g.shadowBlur = 0;
    await drawCard(g, c, x, (W - 680) / 2, 540, 680);
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `900 56px ${D}`; g.fillText(c.name, W / 2, 1620);
    g.font = '600 34px Inter'; g.fillStyle = 'rgba(255,255,255,.72)'; g.fillText(`Lv ${x.lv} ${tierOf(x.lv)} · ×${HM.r1((RAR[c.rar] || RAR.base).mult * (1 + stackBoost(c)))} boost · ${fmtC(c.earned || 0)} coins earned`, W / 2, 1680, W - 120);
    if (P.handle) { g.fillStyle = R.ra; g.font = '800 38px Inter'; g.fillText('@' + P.handle, W / 2, 1770); }
    g.fillStyle = 'rgba(255,255,255,.45)'; g.font = '600 28px Inter'; g.fillText('clutchr.dev-zero.dev', W / 2, 1840);
  } else {
    shareBG(g, W, H, R.ra, 600); shareBrand(g, 70, 84, 40);
    g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = R.ra; g.font = `italic 900 30px ${D}`; ls(g, '3px'); g.fillText(`${rn.toUpperCase()} PULL`, W - 70, 86); ls(g, '0px'); g.textBaseline = 'alphabetic';
    await drawCard(g, c, x, (W - 640) / 2, 180, 640);
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `900 46px ${D}`; g.fillText(`${c.name} · Lv ${x.lv} ${tierOf(x.lv)}`, W / 2, 1172, W - 120);
    g.font = '700 30px Inter'; g.fillStyle = P.handle ? R.ra : 'rgba(255,255,255,.55)'; g.fillText(P.handle ? `@${P.handle} on CLUTCH’R` : 'clutchr.dev-zero.dev', W / 2, 1228);
    if (P.handle) { g.fillStyle = 'rgba(255,255,255,.45)'; g.font = '600 24px Inter'; g.fillText('clutchr.dev-zero.dev', W / 2, 1280); }
  }
  return cv;
}
async function renderProfileShare(fmt) {
  try { await Promise.all(['italic 900 80px "Inter Tight"', '800 40px Inter'].map(f => document.fonts.load(f))); } catch (e) {}
  await fillXP(S.cards);
  const P = prof(), acc = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#7b61ff', D = '"Inter Tight", Inter, sans-serif';
  const W = 1080, H = fmt === 'story' ? 1920 : fmt === 'square' ? 1080 : 1350;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const pins = (P.pins || []).map(u => S.cards.find(c => c.uid === u)).filter(Boolean);
  const feat = (pins.length ? pins : [...S.cards].sort((a, b) => RORDER.indexOf(a.rar) - RORDER.indexOf(b.rar) || XPC[b.uid].xp - XPC[a.uid].xp)).slice(0, 3);
  shareBG(g, W, H, acc, fmt === 'story' ? 1150 : H * .62);
  const top = fmt === 'story' ? 200 : 110, av = fmt === 'square' ? 120 : 150;
  shareBrand(g, W / 2, top - (fmt === 'story' ? 40 : 50), 34, 'center');
  const pf = P.pfp ? await loadImg(P.pfp) : null; const ax = W / 2, ay = top + 40 + av / 2;
  g.save(); g.beginPath(); g.arc(ax, ay, av / 2 + 6, 0, 7); g.fillStyle = acc; g.fill(); g.beginPath(); g.arc(ax, ay, av / 2, 0, 7); g.clip();
  if (pf) g.drawImage(pf, ax - av / 2, ay - av / 2, av, av); else { g.fillStyle = '#1b1828'; g.fillRect(ax - av / 2, ay - av / 2, av, av); g.fillStyle = '#fff'; g.font = `900 ${av * .45}px ${D}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(initial(), ax, ay); }
  g.restore(); g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  g.fillStyle = '#fff'; g.font = `900 ${fmt === 'square' ? 44 : 54}px ${D}`; g.fillText(P.name || 'My collection', W / 2, ay + av / 2 + 70);
  if (P.handle) { g.fillStyle = acc; g.font = '800 30px Inter'; g.fillText('@' + P.handle, W / 2, ay + av / 2 + 114); }
  const total = HM.r1(S.cards.reduce((a, c) => a + XPC[c.uid].xp, 0)), stY = ay + av / 2 + (fmt === 'square' ? 170 : 200);
  [[S.cards.length, 'CARDS'], [(S.perfs || []).length, 'PERFORMANCES'], [fmtC(total), 'TOTAL XP']].forEach(([v, k], i) => { const cx = W / 2 + (i - 1) * 300; g.fillStyle = '#fff'; g.font = `italic 900 ${fmt === 'square' ? 50 : 60}px ${D}`; g.fillText(String(v), cx, stY); g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '800 22px Inter'; ls(g, '2px'); g.fillText(k, cx, stY + 38); ls(g, '0px'); });
  const cw = fmt === 'story' ? 330 : fmt === 'square' ? 236 : 310, cy = stY + (fmt === 'square' ? 80 : 130), n = feat.length;
  const slots = n === 1 ? [[0, 0]] : n === 2 ? [[-.55, -5], [.55, 5]] : [[-1, -8], [0, 0], [1, 8]];
  const order = n === 3 ? [0, 2, 1] : slots.map((_, i) => i);
  for (const i of order) { const [dx, rot] = slots[i], c = feat[i]; g.save(); const cx = W / 2 + dx * cw * (n === 3 ? 1.02 : .62), ccy = cy + (i === 1 && n === 3 ? 0 : cw * .08) + cw * .7; g.translate(cx, ccy); g.rotate(rot * Math.PI / 180); await drawCard(g, c, XPC[c.uid], -cw / 2, -cw * .7, cw); g.restore(); }
  if (!n) { g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '700 34px Inter'; g.fillText('No cards yet', W / 2, cy + 200); }
  g.fillStyle = 'rgba(255,255,255,.45)'; g.font = '600 26px Inter'; g.fillText('clutchr.dev-zero.dev', W / 2, H - 60);
  return cv;
}
let SHARE = null;
async function openShare(kind, c) {
  SHARE = { kind, c, fmt: 'post', cache: {} };
  const P = prof(), title = kind === 'card' ? `Share ${c.name}` : 'Share your profile';
  const m = $('#modal');
  m.innerHTML = `<div class="mbox shsheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><button class="x" data-close aria-label="Close">×</button>
   <h2>${esc(title)}</h2>
   <div class="shfmt" role="tablist">${[['story', 'Story', '9:16'], ['post', 'Post', '4:5'], ['square', 'Square', '1:1']].map(([k, l, r]) => `<button role="tab" data-shfmt="${k}" class="${k === 'post' ? 'on' : ''}"><b>${l}</b><small>${r}</small></button>`).join('')}</div>
   <div class="shprev" id="shprev"><div class="shsk"></div></div>
   <div class="shacts">
    <button data-sh="native"><i>${ICO.send}</i><span>Share</span></button>
    <button data-sh="save"><i><svg viewBox="0 0 24 24"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></i><span>Save image</span></button>
    <button data-sh="x"><i><svg viewBox="0 0 24 24"><path d="M17.8 3h3.1l-6.8 7.8 8 10.2h-6.3l-4.9-6.4L5.3 21H2.2l7.3-8.3L1.8 3h6.4l4.4 5.9zm-1.1 16.2h1.7L7.4 4.7H5.6z" fill="currentColor"/></svg></i><span>Post on X</span></button>
    <button data-sh="copy"><i><svg viewBox="0 0 24 24"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" stroke="currentColor" stroke-width="2.3" fill="none" stroke-linecap="round"/></svg></i><span>Copy link</span></button>
   </div>${PREVIEW ? '<p class="muted" style="font-size:13px;text-align:center;margin:10px 0 0">In this preview, press and hold the image to save it.</p>' : ''}</div>`;
  m.hidden = false;
  await drawShare();
}
async function shareCanvas() {
  const S2 = SHARE; if (!S2) return null;
  if (!S2.cache[S2.fmt]) S2.cache[S2.fmt] = S2.kind === 'card' ? await renderCardShare(S2.c, S2.fmt) : await renderProfileShare(S2.fmt);
  return S2.cache[S2.fmt];
}
async function drawShare() {
  const box = $('#shprev'); if (!box) return;
  box.dataset.fmt = SHARE.fmt; box.innerHTML = '<div class="shsk"></div>';
  const cv = await shareCanvas(); if (!cv || !$('#shprev')) return;
  let url; try { url = cv.toDataURL('image/png'); } catch (e) { box.innerHTML = '<p class="muted">Couldn’t build the image here.</p>'; return; }
  box.innerHTML = `<img src="${url}" alt="Share image preview">`;
}
const shareText = () => SHARE.kind === 'card' ? `Pulled a ${RAR[SHARE.c.rar].name} ${SHARE.c.name} on CLUTCH’R 🔥` : `My CLUTCH’R collection: ${S.cards.length} cards and counting.`;
const shareURL = () => SHARE.kind === 'card' ? `${SITE}/#player-${SHARE.c.pid}` : SITE;
async function shareAction(k) {
  if (!SHARE) return;
  if (k === 'x') { open(`https://x.com/intent/post?text=${encodeURIComponent(shareText())}&url=${encodeURIComponent(shareURL())}`, '_blank', 'noopener'); return; }
  if (k === 'copy') { try { await navigator.clipboard.writeText(shareURL()); topPill('Link copied'); } catch (e) { toast(shareURL()); } return; }
  const cv = await shareCanvas(); if (!cv) return;
  const name = `clutchr-${SHARE.kind === 'card' ? norm(SHARE.c.name).replace(/ /g, '-') : 'profile'}-${SHARE.fmt}.png`;
  const blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (!blob) { toast('Couldn’t build the image.'); return; }
  const file = new File([blob], name, { type: 'image/png' });
  if (k === 'native' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text: `${shareText()} ${shareURL()}` }); } catch (e) { if (e.name !== 'AbortError') toast('Sharing didn’t go through.'); }
    return;
  }
  if (k === 'native' && navigator.share) { try { await navigator.share({ text: shareText(), url: shareURL() }); } catch (e) {} return; }
  if (PREVIEW) { toast('Press and hold the image to save it.'); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  topPill('Image saved');
}
async function shareImage(c) { return openShare('card', c); }
function shade(hex, k) { const h = hex.replace('#', ''); const n = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); const f = v => Math.max(0, Math.min(255, Math.round(k > 0 ? v * (1 - k) : v + (255 - v) * -k))); return '#' + n.map(v => f(v).toString(16).padStart(2, '0')).join(''); }

/* ---------- win probability chart ---------- */
function drawWP(sum) {
  const box = $('#wpchart'); if (!box || !sum.wp) return;
  const [a, h] = sum.teams, ca = tc(a.id), ch = tc(h.id), P = sum.wp.pts;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); box.appendChild(svg);
  const draw = () => {
    const W = box.clientWidth, H = box.clientHeight; if (W < 40) return;
    const padT = 10, padB = 24, ih = H - padT - padB, x = i => i / (P.length - 1) * W, y = v => padT + ih * (1 - v / 100), mid = y(50);
    const line = P.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<defs><clipPath id="wpt"><rect x="0" y="0" width="${W}" height="${mid}"/></clipPath><clipPath id="wpb"><rect x="0" y="${mid}" width="${W}" height="${H}"/></clipPath></defs>
     <path d="${line}L${W},${mid}L0,${mid}Z" fill="${ch}" opacity=".55" clip-path="url(#wpt)"/><path d="${line}L${W},${mid}L0,${mid}Z" fill="${ca}" opacity=".55" clip-path="url(#wpb)"/>
     <line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="currentColor" opacity=".25" stroke-dasharray="4 4"/>
     <path d="${line}" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" class="wpl"/>
     ${sum.wp.qs.map(q => `<line x1="${x(q.i)}" x2="${x(q.i)}" y1="${padT}" y2="${H - padB}" stroke="currentColor" opacity=".12"/><text x="${x(q.i) + 4}" y="${H - 6}" font-size="12" fill="currentColor" opacity=".6">${q.q > 4 ? 'OT' : 'Q' + q.q}</text>`).join('')}`;
    const pl = svg.querySelector('.wpl'); if (pl && pl.getTotalLength) { const L = pl.getTotalLength(); pl.style.strokeDasharray = L; pl.style.strokeDashoffset = L; pl.getBoundingClientRect(); pl.style.transition = 'stroke-dashoffset 1.4s cubic-bezier(.2,.8,.2,1)'; pl.style.strokeDashoffset = 0; }
  };
  const ro = new ResizeObserver(draw); ro.observe(box);
}


/* ---------- economy: coins are earned, packs cost coins ---------- */
const PACK = {
  daily: { name: 'Daily pack', cards: 4, cost: 0, odds: { base: 82, chrome: 14, gold: 3.6, ice: .4 }, perf: [0, 0, 0, 1], perfOdds: 'base' },
  std: { name: 'Standard pack', cards: 4, cost: 300, odds: { base: 75, chrome: 18, gold: 6, ice: 1 }, perf: [0, 0, 0, 1], perfOdds: 'base' },
  perf: { name: 'Performance pack', cards: 4, cost: 450, odds: { base: 75, chrome: 18, gold: 6, ice: 1 }, perf: [1, 1, 1, 1], perfOdds: 'base', hotLast: true },
  elite: { name: 'Elite pack', cards: 4, cost: 1200, odds: { base: 40, chrome: 38, gold: 18, ice: 4 }, perf: [0, 0, 0, 1], perfOdds: 'hot' },
  // pick a team: up to 3 of its players + its own real games
  team: { name: 'Team pack', cards: 4, cost: 600, odds: { base: 70, chrome: 21, gold: 7.5, ice: 1.5 }, perfOdds: 'base' },
  // pick a player: his card with better odds + 3 of his real games (same-player stacks count double)
  player: { name: 'Player pack', cards: 4, cost: 900, odds: { base: 45, chrome: 35, gold: 16, ice: 4 }, perfOdds: 'hot' }
};
const DUPE = { base: 15, chrome: 45, gold: 140, ice: 450 };
const COIN = { daily: 50, streakStep: 10, streakMax: 70, pick: 40, tie: 20, perfect: 250, draftPerPt: 2, welcome: 150 };
const coinSVG = '<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><circle cx="12" cy="12" r="7.2" fill="none" stroke="rgba(0,0,0,.28)" stroke-width="1.4"/><path d="M10 7.5v9M14 7.5v9M7.5 10h9M7.5 14h9" stroke="rgba(0,0,0,.45)" stroke-width="1.6" stroke-linecap="round"/></svg>';
const fmtC = n => Math.round(n).toLocaleString('en-US');
const coins = () => S.coins || 0;
function ledger(amt, why) { (S.ledger ||= []).unshift({ t: Date.now(), amt: Math.round(amt), why }); if (S.ledger.length > 50) S.ledger.length = 50; }
function earn(amt, why, quiet) {
  amt = Math.round(amt); if (!amt) return;
  S.coins = coins() + amt; ledger(amt, why); save(); updPill();
  if (!quiet) coinFly(amt);
}
function spend(amt, why) { if (coins() < amt) return false; S.coins = coins() - amt; ledger(-amt, why); save(); updPill(); return true; }
function coinFly(amt) {
  const pill = $('#pp'); if (!pill || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = pill.getBoundingClientRect(), el = document.createElement('span');
  el.className = 'cfly'; el.innerHTML = `${coinSVG}+${fmtC(amt)}`;
  el.style.left = (r.left + r.width / 2) + 'px'; el.style.top = (r.bottom + 6) + 'px';
  document.body.appendChild(el); setTimeout(() => el.remove(), 1600);
  pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump');
}
const dailyFree = () => S.dailyPack !== today();
const canClaim = () => S.claim !== today();
const claimAmt = () => { const st = (S.streak && S.claim && streakNow()) || 0; return COIN.daily + Math.min(COIN.streakMax, st * COIN.streakStep); };
function claimDaily() {
  if (!canClaim()) { toast('Already claimed today. Come back tomorrow.'); return; }
  bumpStreak(); S.claim = today();
  const amt = COIN.daily + Math.min(COIN.streakMax, (streakNow() - 1) * COIN.streakStep);
  earn(amt, `Daily check-in · day ${streakNow()}`);
  toast(`+${amt} coins · ${streakNow()}-day streak`);
  checkAch(); route(true);
}
function untilMidnight() { const n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0); const s = Math.max(0, (m - n) / 1000); return `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m`; }

/* picks: choose winners before kickoff */
function setPick(gid, teamId, wk) { (S.picks ||= {})[gid] = { team: teamId, wk }; save(); }
let SETTLING = null, SETTLED_AT = 0;
function settle(force) {
  if (SETTLING) return SETTLING;
  if (!force && Date.now() - SETTLED_AT < 60000) return Promise.resolve();
  SETTLING = (async () => {
    S.paid ||= {}; S.draftPaid ||= {}; S.perfect ||= {};
    await settleCards().catch(() => {});
    const wks = new Set([...Object.entries(S.picks || {}).filter(([id]) => !S.paid[id]).map(([, p]) => p.wk),
      ...Object.entries(S.drafts || {}).filter(([k, v]) => !S.draftPaid[k] && v.some(Boolean)).map(([k]) => k)]);
    for (const wk of wks) {
      const [, type, week] = wk.split('-');
      let sb; try { sb = await HM.scoreboard(type, week); } catch (e) { continue; }
      const label = `Wk ${week}`;
      for (const g of sb.games) {
        const p = S.picks && S.picks[g.id];
        if (!p || S.paid[g.id] || !g.done) continue;
        S.paid[g.id] = true;
        const win = g.home.win ? g.home.id : g.away.win ? g.away.id : null;
        const opp = p.team === g.home.id ? g.away.abbr : g.home.abbr;
        if (!win) earn(COIN.tie, `${label} pick: tie vs ${opp}`);
        else if (win === p.team) earn(COIN.pick, `${label} pick: ${T(p.team).abbr} beat ${opp}`);
        else ledger(0, `${label} pick: ${T(p.team).abbr} lost to ${opp}`);
      }
      const allDone = sb.games.length && sb.games.every(g => g.done);
      if (allDone && !S.perfect[wk] && sb.games.every(g => S.picks && S.picks[g.id] && (g.home.win ? g.home.id : g.away.id) === S.picks[g.id].team)) { S.perfect[wk] = true; earn(COIN.perfect, `${label}: perfect picks week`); }
      if (allDone && S.drafts && S.drafts[wk] && !S.draftPaid[wk] && S.drafts[wk].some(Boolean)) {
        const sc = await draftScores(sb, S.drafts[wk]).catch(() => null);
        if (sc) { S.draftPaid[wk] = true; const tot = Object.values(sc).reduce((a, b) => a + b, 0); checkAch({ draft: tot }); earn(tot * COIN.draftPerPt, `${label} draft: ${HM.r1(tot)} pts`); }
      }
    }
    save(); SETTLED_AT = Date.now();
  })().finally(() => { SETTLING = null; });
  return SETTLING;
}
function packArtK(kind) { return `<span class="pk-k k-${kind}">${packArt(kind)}</span>`; }
function packTile(kind) {
  const P = PACK[kind];
  let btn;
  if (kind === 'daily') btn = dailyFree() ? `<button class="btn" data-open="daily">Open free</button>` : `<button class="btn" disabled>Back in ${untilMidnight()}</button>`;
  else if (kind === 'std' && S.bonus) btn = `<button class="btn" data-open="std">Use ticket (${S.bonus})</button>`;
  else btn = coins() >= P.cost ? `<button class="btn" data-open="${kind}">${coinSVG}${fmtC(P.cost)}</button>` : `<button class="btn" disabled>Need ${fmtC(P.cost - coins())} more</button>`;
  const avail = kind === 'daily' ? dailyFree() : (kind === 'std' && S.bonus) || coins() >= P.cost;
  return `<div class="ptile k-${kind}"><button class="pack" ${avail ? `data-open="${kind}"` : 'disabled'} aria-label="Open ${P.name}">${packArt(kind)}</button>
   <h3>${P.name}</h3><p class="muted">${kind === 'perf' ? '4 performance cards' : '3 player cards + 1 performance'}${kind === 'daily' ? ' · free every day' : ''}</p>
   ${kind === 'perf' ? `<table class="mini odds"><tbody>${TIERS.map(t => `<tr><td class="l"><i class="tdot" style="background:${t.c1}"></i>${t.name}</td><td>${PERF_ODDS.base[t.k]}%</td></tr>`).join('')}</tbody></table><p class="muted" style="font-size:13px;margin:6px 0 0">4 real games. The last slot uses boosted odds.</p>`
     : `<table class="mini odds"><tbody>${RORDER.slice().reverse().map(r => `<tr><td class="l">${RAR[r].name}</td><td>${P.odds[r]}%</td></tr>`).join('')}<tr><td class="l">Performance card</td><td>${kind === 'elite' ? '1 every pack, boosted' : '1 every pack'}</td></tr></tbody></table>`}${btn}</div>`;
}

/* play: picks + draft + coins */
async function play() {
  const now = await HM.scoreboard();
  await settle(true).catch(() => {});
  const wk = wkKey(now), label = weekLabel(now, now.type, now.week);
  const mine = now.games.filter(g => S.picks && S.picks[g.id]);
  const decided = mine.filter(g => g.done), right = decided.filter(g => (g.home.win ? g.home.id : g.away.win ? g.away.id : '') === S.picks[g.id].team).length;
  const days = gameDays(now.games);
  const side = (g, s) => {
    const p = S.picks && S.picks[g.id], mineSide = p && p.team === s.id, locked = g.state !== 'pre';
    const res = g.done ? (s.win ? 'won' : 'lost') : '';
    return `<button class="pside${mineSide ? ' on' : ''}${res ? ' ' + res : ''}" data-pick-g="${esc(g.id)}" data-pick-t="${esc(s.id)}" data-wk="${esc(wk)}" ${locked ? 'disabled' : ''} style="--tc:${esc(tc(s.id))}">${logo(s.id, 'plogo')}<span><b>${esc(s.abbr)}</b><small>${esc(s.rec)}</small></span>${g.state !== 'pre' ? `<em class="n">${esc(s.score)}</em>` : ''}</button>`;
  };
  const verdict = g => {
    const p = S.picks && S.picks[g.id];
    if (!p) return g.state === 'pre' ? `<span class="muted">${esc(new Date(g.date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</span>` : '<span class="muted">No pick</span>';
    if (!g.done) return g.state === 'in' ? '<span class="live">LIVE</span>' : `<span class="pk">Picked ${esc(T(p.team).abbr)}</span>`;
    const w = g.home.win ? g.home.id : g.away.win ? g.away.id : null;
    return !w ? `<span class="pk">Tie · +${COIN.tie}</span>` : w === p.team ? `<span class="pk ok">${coinSVG}+${COIN.pick}</span>` : '<span class="pk bad">Missed</span>';
  };
  const L = lineup(wk), dsc = await draftScores(now, L).catch(() => ({}));
  return `<section class="turf band"><div class="wrap"><div class="weekhead"><div><h1>Play</h1><p class="sub">Every coin here is earned: call winners, draft your cards, check in daily.</p></div>
   <div class="wallet"><span>${coinSVG}<b class="n" data-count>${fmtC(coins())}</b></span><small>coins</small></div></div>
   <div class="claim${canClaim() ? '' : ' done'}"><span class="strk big">${flameSVG}<b>${streakNow()}</b></span><div><b>${canClaim() ? `Daily check-in: +${claimAmt()} coins` : 'Checked in today'}</b><span>${canClaim() ? 'Streaks add +10 a day, up to +70.' : `Next check-in in ${untilMidnight()}. Streak: ${streakNow()} day${streakNow() === 1 ? '' : 's'}.`}</span></div>${canClaim() ? '<button class="btn" data-claim>Claim</button>' : ''}</div>
  </div></section>
  <section class="band"><div class="wrap grid2">
   <div class="panel"><div class="head"><h2>${esc(label)} picks</h2><span class="muted n">${decided.length ? `${right}-${decided.length - right}` : `${mine.length}/${now.games.length} picked`}</span></div>
    <p class="muted" style="margin-top:-6px">+${COIN.pick} coins per correct winner, +${COIN.perfect} for a perfect week. Picks lock at kickoff.</p>
    ${days.map(d => `<h3 class="pday">${esc(dayName(d.date))}</h3>${d.games.map(g => `<div class="pgame">${side(g, g.away)}<span class="pat">@</span>${side(g, g.home)}<div class="pv">${verdict(g)}</div></div>`).join('')}`).join('') || '<div class="empty">No games this week.</div>'}
   </div>
   <div>
    <div class="panel"><div class="head"><h3>${esc(label)} draft</h3><span class="n"><b>${HM.r1(Object.values(dsc).reduce((a, b) => a + b, 0))}</b> pts</span></div>
     ${slotsHTML(wk, now, dsc)}<p class="muted" style="font-size:14px">Pays ${COIN.draftPerPt} coins per point when the week ends.</p><a class="btn ghost" href="#draft" style="width:100%">${L.some(Boolean) ? 'Manage lineup' : 'Draft five cards'}</a></div>
    <div class="panel" style="margin-top:20px"><div class="head"><h3>Game-day earnings</h3><span class="muted">per game</span></div>
    <p class="muted" style="margin-top:-6px">Every card you own pays when its player's game goes final, multiplied by rarity and stacked performances.</p>
    <table class="mini"><tbody>
     <tr><td class="l">Plays in the game</td><td class="n">${EARN.played}</td></tr><tr><td class="l">Rushing or receiving TD</td><td class="n">${EARN.td}</td></tr><tr><td class="l">TD pass</td><td class="n">${EARN.passTD}</td></tr>
     <tr><td class="l">Each catch</td><td class="n">${EARN.rec}</td></tr><tr><td class="l">100+ rush/rec or 300+ pass yds</td><td class="n">${EARN.big}</td></tr>
     <tr><td class="l">Sack · INT · pick-six · tackle</td><td class="n">${EARN.sack} · ${EARN.defInt} · +${EARN.pick6} · ${EARN.tackle}</td></tr><tr><td class="l">His team wins</td><td class="n">${EARN.win}</td></tr>
     <tr><td class="l">Your favorite team wins${S.profile && S.profile.fav ? ` (${esc(T(S.profile.fav).abbr)})` : ''}</td><td class="n">${EARN.favWin}</td></tr></tbody></table>
    ${S.profile && S.profile.fav ? '' : '<a class="btn ghost" href="#profile" style="width:100%;margin-top:12px">Pick a favorite team</a>'}</div>
   <div class="panel" style="margin-top:20px"><div class="head"><h3>Coin history</h3><a class="more" href="#packs">Store</a></div>
     ${(S.ledger || []).length ? `<table class="mini"><tbody>${S.ledger.slice(0, 12).map(l => `<tr><td class="l">${esc(l.why)}</td><td class="${l.amt > 0 ? 'w' : l.amt < 0 ? 'lo' : 'muted'} n">${l.amt > 0 ? '+' : ''}${l.amt ? fmtC(l.amt) : '–'}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nothing yet.</p>'}</div>
   </div>
  </div></section>`;
}


/* ---------- performance cards: real games, pulled at random ---------- */
const TIERS = [
  { k: 'legendary', name: 'Legendary', min: 35, c1: '#7b4dff', c2: '#2a1a7a', glow: '#b9a3ff', dupe: 400 },
  { k: 'epic', name: 'Epic', min: 26, c1: '#e0322b', c2: '#5c0d0b', glow: '#ff8a7a', dupe: 150 },
  { k: 'rare', name: 'Rare', min: 19, c1: '#d9771f', c2: '#5a2a07', glow: '#ffbb6b', dupe: 60 },
  { k: 'uncommon', name: 'Uncommon', min: 12, c1: '#1f9a5c', c2: '#0b3a22', glow: '#7cf0b0', dupe: 25 },
  { k: 'common', name: 'Common', min: -99, c1: '#5b6370', c2: '#1b1f26', glow: '#c9d1dc', dupe: 10 }
];
const TIER = Object.fromEntries(TIERS.map(t => [t.k, t]));
const tierFor = fp => TIERS.find(t => fp >= t.min).k;
const PERF_ODDS = { base: { legendary: 2, epic: 6, rare: 14, uncommon: 28, common: 50 }, hot: { legendary: 6, epic: 14, rare: 25, uncommon: 30, common: 25 } };
const BADGE = {
  '400club': ['#ffc93c', 'ball'], '300yards': ['#f4a63a', 'ball'], '4TDs': ['#ffd76a', 'star'], '3TDs': ['#7fb2ff', 'star'], clean: ['#7cf0b0', 'shield'],
  '150rushing': ['#ffd76a', 'bolt'], '100rushing': ['#7fd3ff', 'bolt'], '150receiving': ['#ffd76a', 'target'], '100receiving': ['#7fd3ff', 'target'],
  hattrick: ['#ffd76a', 'crown'], multiTD: ['#b9a3ff', 'star2'], '10catches': ['#7cf0b0', 'glove'], explosive: ['#ff7a5a', 'bomb'], dualthreat: ['#7fd3ff', 'arrows'],
  sackparty: ['#ff7a5a', 'hammer'], sack: ['#ff9f7a', 'hammer'], picksix: ['#ffd76a', 'six'], pickedoff: ['#7fd3ff', 'hand'], tacklemachine: ['#c9d1dc', 'wall'],
  strip: ['#ff8a7a', 'fist'], lockdown: ['#7cf0b0', 'lock'], boom: ['#ff8a3d', 'flame'], W: ['#7cf0b0', 'trophy']
};
const ICON = {
  ball: '<ellipse cx="12" cy="12" rx="9" ry="5.6" transform="rotate(-35 12 12)" fill="currentColor"/><path d="M9.2 14.8l5.6-5.6M10.4 11.4l1 1M12 9.8l1 1M12.6 13l1 1" stroke="#000" stroke-opacity=".55" stroke-width="1.3" stroke-linecap="round"/>',
  star: '<path fill="currentColor" d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.3l-5.8 3 1.1-6.4-4.7-4.6 6.5-.9z"/>',
  star2: '<path fill="currentColor" d="M8 4l1.8 3.7 4 .6-2.9 2.8.7 4L8 13.2 4.4 15l.7-4-2.9-2.8 4-.6zM17 9l1.4 2.8 3 .5-2.2 2.1.5 3.1L17 16l-2.7 1.4.5-3.1-2.2-2.1 3-.5z"/>',
  shield: '<path fill="currentColor" d="M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z"/><path d="M8.5 12l2.4 2.4 4.6-5" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  bolt: '<path fill="currentColor" d="M13.5 2L4 14h6.5L9.5 22 20 9.5h-6.6z"/>',
  target: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>',
  crown: '<path fill="currentColor" d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
  glove: '<path fill="currentColor" d="M7 21v-6.5L4.3 9.8a1.6 1.6 0 0 1 2.7-1.6L9 11V4.5a1.5 1.5 0 0 1 3 0V10V3.5a1.5 1.5 0 0 1 3 0V10V5a1.5 1.5 0 0 1 3 0v9.5c0 3.6-2.4 6.5-6 6.5z"/>',
  bomb: '<circle cx="10" cy="14" r="7" fill="currentColor"/><path d="M14.5 8.5l2.5-2.5M17 6l1-1" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M19 3l.6 1.4L21 5l-1.4.6L19 7l-.6-1.4L17 5l1.4-.6z" fill="#ffd76a"/>',
  arrows: '<path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M4 16h13l-3-3M20 8H7l3 3"/>',
  hammer: '<path fill="currentColor" d="M3 7.5L8.5 2 13 6.5 11 8.5l9.5 9.5-2.5 2.5L8.5 11 6.5 13z"/>',
  six: '<circle cx="12" cy="12" r="10" fill="currentColor"/><text x="12" y="16.8" text-anchor="middle" font-size="14" font-weight="900" fill="#000" fill-opacity=".7" font-family="Inter,system-ui">6</text>',
  hand: '<path fill="currentColor" d="M6 12V6.5a1.5 1.5 0 0 1 3 0V11V4.5a1.5 1.5 0 0 1 3 0V11V5.5a1.5 1.5 0 0 1 3 0V12V8.5a1.5 1.5 0 0 1 3 0V15c0 4-2.7 7-6.5 7S5 19 5 16z"/>',
  wall: '<path fill="currentColor" d="M2 5h9v4H2zM13 5h9v4h-9zM2 11h4v4H2zM8 11h8v4H8zM18 11h4v4h-4zM2 17h9v3H2zM13 17h9v3h-9z"/>',
  fist: '<path fill="currentColor" d="M6 9a2 2 0 0 1 4 0V8a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v5c0 4-2.6 7-6.5 7S5 18 5 14v-2a2 2 0 0 1 1-1.7z"/>',
  lock: '<rect x="4.5" y="10" width="15" height="11" rx="2.5" fill="currentColor"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10" fill="none" stroke="currentColor" stroke-width="2.4"/>',
  flame: '<path fill="currentColor" d="M12 2c1 3.5-1.6 5.2-1.6 8 0 1.3.9 2.3 2 2.3 1.4 0 2-1.2 1.6-3 2.7 1.6 4 4.3 4 6.7A6 6 0 0 1 12 22a6 6 0 0 1-6-6c0-4.6 4.6-7.4 6-14z"/>',
  trophy: '<path fill="currentColor" d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V17h3v3H8v-3h3v-2.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3zm0 4H6v1a2 2 0 0 0 1 1.7zm10 0v2.7A2 2 0 0 0 18 8V7z"/>'
};
const TAGLABEL = { '400club': '400+ pass yds', '300yards': '300+ pass yds', '4TDs': '4+ TD passes', '3TDs': '3 TD passes', clean: 'Clean sheet: 2+ TD, no INT', '150rushing': '150+ rush yds', '100rushing': '100+ rush yds', '150receiving': '150+ rec yds', '100receiving': '100+ rec yds', hattrick: '3+ total TDs', multiTD: '2 total TDs', '10catches': '10+ catches', explosive: '50+ yd play', dualthreat: '50+ rush and 50+ rec yds', sackparty: '2+ sacks', sack: 'Sack', picksix: 'Pick-six', pickedoff: 'Interception', tacklemachine: '10+ tackles', strip: 'Forced fumble', lockdown: '3+ passes defended', boom: '30+ PPR', W: 'Team win' };
function quad(log, g, pos) {
  const s = g.s, k = log.isDef ? 'def' : POSG(pos);
  if (k === 'def') return [[s.totalTackles, 'TKL'], [s.sacks, 'SCK'], [s.interceptions, 'INT'], [s.passesDefended, 'PD']];
  if (k === 'qb') return [[s.passingYards, 'PYDS'], [s.passingTouchdowns, 'PTD'], [s.interceptions, 'INT'], [s.rushingYards, 'RUYD']];
  if (k === 'rb') return [[s.rushingYards, 'RUYD'], [s.rushingTouchdowns, 'RUTD'], [s.receptions, 'REC'], [s.receivingYards, 'RCYD']];
  return [[s.receptions, 'REC'], [s.receivingYards, 'YDS'], [s.receivingTouchdowns, 'TD'], [s.receivingTargets, 'TGT']];
}
// performance cards: every completed game of a set player, built per player and cached
const PERFC = new Map();
function perfOf(p) {
  if (PERFC.has(p.id)) return PERFC.get(p.id);
  const pr = Promise.all([HM.gamelog(p.id), HM.athlete(p.id).catch(() => null)]).then(([L, a]) => L.games.filter(g => g.res).map(g => {
    const fp = HM.gameFP(L, g);
    return { pid: p.id, eid: g.eid, name: p.name, last: a?.last || '', pos: a?.pos || p.pos, teamId: a?.teamId || p.teamId, week: g.week, date: g.date, ha: g.at === '@' ? '@' : 'vs', opp: g.opp, oppId: g.oppId, res: g.res, score: g.score,
      quad: quad(L, g, a?.pos || p.pos).map(([v, l]) => [v || 0, l]), tags: tagsOf(L, g).filter(t => BADGE[t]).slice(0, 5), fp, tier: tierFor(fp) };
  })).catch(e => { PERFC.delete(p.id); throw e; });
  PERFC.set(p.id, pr); return pr;
}
async function perfsFor(players) { return (await pmap(players, 6, p => perfOf(p))).filter(Boolean).flat(); }
// random packs draw performances from the league stars' games
let PPOOL = null;
async function perfPool() {
  if (PPOOL) return PPOOL;
  const pool = await getPool();
  PPOOL = await perfsFor(pool.filter(p => p.star)); return PPOOL;
}
function rollPerf(pp, odds) {
  let r = Math.random() * 100, tier = 'common';
  for (const t of ['legendary', 'epic', 'rare', 'uncommon']) { r -= odds[t]; if (r < 0) { tier = t; break; } }
  const order = ['legendary', 'epic', 'rare', 'uncommon', 'common'];
  for (let i = order.indexOf(tier); i < order.length; i++) { const c = pp.filter(p => p.tier === order[i]); if (c.length) return c[Math.floor(Math.random() * c.length)]; }
  return pp[Math.floor(Math.random() * pp.length)];
}
function badgeHTML(t) { const [c, ic] = BADGE[t]; return `<span class="pbd" style="--bc:${c}" title="${esc(TAGLABEL[t] || t)}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[ic]}</svg></span>`; }
function perfHead(p) {
  const q = Object.fromEntries(p.quad.map(([v, l]) => [l, v]));
  let key;
  if ('PYDS' in q) key = 'PYDS'; else if ('RUYD' in q) key = 'RUYD'; else if ('YDS' in q) key = 'YDS';
  else key = q.INT >= 1 ? 'INT' : q.SCK >= 1 ? 'SCK' : 'TKL';
  const names = { PYDS: 'Pass yards', RUYD: 'Rush yards', YDS: 'Rec yards', INT: q.INT === 1 ? 'Interception' : 'Interceptions', SCK: 'Sacks', TKL: 'Tackles' };
  const short = { PTD: 'TD', RUTD: 'TD', RCYD: 'Rec yds', RUYD: 'Rush yds', PYDS: 'Pass yds', SCK: 'Sacks', TKL: 'Tkl', TGT: 'Tgt', REC: 'Rec', INT: 'Int', PD: 'PD', TD: 'TD', YDS: 'Yds' };
  return { val: q[key], label: names[key], rest: p.quad.filter(([, l]) => l !== key).map(([v, l]) => [v, short[l] || l]) };
}
function perfCardHTML(p, opts = {}) {
  const t = TIER[p.tier], h = perfHead(p), tc1 = tc(p.teamId), tm = T(p.teamId), op = T(p.oppId);
  const date = new Date(p.date).toLocaleDateString([], { month: 'short', day: 'numeric' }).toUpperCase();
  return `<div class="pcard idle t-${p.tier}" data-puid="${esc(p.uid || '')}" style="--t1:${t.c1};--t2:${t.c2};--tg:${t.glow};--tc:${esc(tc1)}" role="button" tabindex="0" aria-label="${esc(p.name)} performance, week ${esc(p.week)}, ${t.name}">
  <div class="pc2">
   <div class="pc-top"><span class="pc-tier">${t.name}</span><span class="pc-pts"><b class="n">${p.fp}</b>PTS</span></div>
   <div class="pc-hero">${logo(p.teamId, 'pc-wm')}<span class="pc-fp n">${Math.round(p.fp)}</span>${face(p.pid, 'pc-ph')}
    <div class="pc-head"><b class="n">${esc(h.val)}</b><span>${esc(h.label)}</span></div></div>
   <div class="pc-name"><b>${esc(p.name)}</b><span>${esc(p.pos)} · ${esc(tm.nick || tm.abbr || '')}</span></div>
   <div class="pc-pills">${h.rest.map(([v, l]) => `<span><b class="n">${esc(v)}</b>${esc(l)}</span>`).join('')}</div>
   ${p.tags.length ? `<div class="pc-bd">${p.tags.slice(0, 5).map(badgeHTML).join('')}</div>` : '<div class="pc-bd"></div>'}
   <div class="pc-stub">
    <div class="pc-m">${logo(p.teamId, 'pc-lg')}<span class="pc-sc"><em class="${p.res === 'W' ? 'w' : p.res === 'L' ? 'lo' : ''}">${esc(p.res)}</em> ${esc(p.score)}</span>${logo(p.oppId, 'pc-lg')}</div>
    <div class="pc-meta"><span>WK ${esc(p.week)} · ${esc(p.ha)} ${esc(op.abbr || p.opp)}</span><span>${opts.pulled ? esc(opts.pulled) : date}</span></div>
   </div>
  </div><span class="pglare"></span></div>`;
}


/* ---------- stacking: performance cards boost player cards ---------- */
const STACK_MAX = 3;
const STACK = { common: { xp: .5, boost: .05 }, uncommon: { xp: .75, boost: .1 }, rare: { xp: 1, boost: .15 }, epic: { xp: 1.5, boost: .25 }, legendary: { xp: 2, boost: .4 } };
const stackedOn = puid => S.cards.find(c => (c.stack || []).includes(puid));
function stackRows(c) {
  return (c.stack || []).map(u => (S.perfs || []).find(p => p.uid === u)).filter(Boolean).map(p => {
    const match = p.pid === c.pid;
    return { p, match, xp: HM.r1(Math.max(0, p.fp) * STACK[p.tier].xp * (match ? 2 : 1)), boost: STACK[p.tier].boost * (match ? 2 : 1) };
  });
}
const stackBoost = c => Math.min(1, stackRows(c).reduce((a, r) => a + r.boost, 0));

/* ---------- game-day earnings: real events pay coins ---------- */
const EARN = { played: 5, passTD: 15, td: 25, rec: 3, big: 30, sack: 15, defInt: 25, pick6: 25, tackle: 1, win: 10, favWin: 50, favLoss: 10 };
function gameEarnings(log, g) {
  const s = g.s, items = [];
  const add = (n, per, label) => { if (n > 0) items.push([label, n * per]); };
  add(1, EARN.played, 'Played');
  if (log.isDef) {
    add(s.sacks, EARN.sack, `${s.sacks} sack${s.sacks === 1 ? '' : 's'}`);
    add(s.interceptions, EARN.defInt, `${s.interceptions} INT`);
    add(s.interceptionTouchdowns, EARN.pick6, 'Pick-six');
    add(s.totalTackles, EARN.tackle, `${s.totalTackles} tackles`);
  } else {
    add(s.passingTouchdowns, EARN.passTD, `${s.passingTouchdowns} TD pass${s.passingTouchdowns === 1 ? '' : 'es'}`);
    const td = (s.rushingTouchdowns || 0) + (s.receivingTouchdowns || 0);
    add(td, EARN.td, `${td} TD`);
    add(s.receptions, EARN.rec, `${s.receptions} catch${s.receptions === 1 ? '' : 'es'}`);
    if ((s.rushingYards || 0) >= 100) items.push(['100+ rush yds', EARN.big]);
    if ((s.receivingYards || 0) >= 100) items.push(['100+ rec yds', EARN.big]);
    if ((s.passingYards || 0) >= 300) items.push(['300+ pass yds', EARN.big]);
  }
  if (g.res === 'W') items.push(['Team win', EARN.win]);
  return items;
}
function cardEarn(c, log, g) {
  const items = gameEarnings(log, g), base = items.reduce((a, i) => a + i[1], 0);
  const mult = RAR[c.rar].mult * (1 + stackBoost(c));
  return { items, base, mult, total: Math.round(base * mult) };
}
async function settleCards() {
  S.earnPaid ||= {};
  const ids = [...new Set(S.cards.map(c => c.pid))], logs = {};
  await pmap(ids, 6, async id => { logs[id] = await HM.gamelog(id); });
  for (const c of S.cards) {
    const L = logs[c.pid]; if (!L) continue;
    const at = new Date(c.at).getTime();
    for (const g of L.games.filter(g => g.res && new Date(g.date).getTime() >= at)) {
      const k = c.uid + ':' + g.eid; if (S.earnPaid[k]) continue;
      const e = cardEarn(c, L, g);
      S.earnPaid[k] = e.total;
      (c.earned ||= 0); c.earned += e.total;
      earn(e.total, `${c.last || c.name} Wk ${g.week} ${g.at === '@' ? '@' : 'vs'} ${g.opp}: ${e.items.filter(i => i[0] !== 'Played').map(i => i[0]).join(', ') || 'played'}`, true);
    }
  }
  // favourite team: only games after you picked them
  const P = S.profile;
  if (P && P.fav && P.favAt) {
    S.favPaid ||= {};
    const tm = await HM.team(P.fav).catch(() => null);
    (tm ? tm.games : []).filter(g => g.done && new Date(g.date).getTime() >= new Date(P.favAt).getTime() && !S.favPaid[g.id]).forEach(g => {
      S.favPaid[g.id] = true;
      const me = g.home.id === P.fav ? g.home : g.away, op = g.home.id === P.fav ? g.away : g.home;
      if (me.win) earn(EARN.favWin, `${T(P.fav).abbr} beat ${op.abbr} ${me.score}-${op.score}`, true);
      else earn(EARN.favLoss, `${T(P.fav).abbr} played ${op.abbr} (loyalty)`, true);
    });
  }
  save();
}
function stackPicker(uid) {
  const c = S.cards.find(x => x.uid === uid); if (!c) return;
  if ((c.stack || []).length >= STACK_MAX) { toast(`This card already holds ${STACK_MAX} performances.`); return; }
  const free = (S.perfs || []).filter(p => !stackedOn(p.uid)).sort((a, b) => (b.pid === c.pid) - (a.pid === c.pid) || b.fp - a.fp);
  const m = $('#modal');
  m.innerHTML = `<div class="mbox" style="grid-template-columns:minmax(0,1fr)" role="dialog" aria-modal="true" aria-label="Stack a performance"><button class="x" data-close aria-label="Close">×</button>
   <div><h2>Stack on ${esc(c.name)}</h2><p class="sub">Stacking is permanent. A performance by ${esc(c.first || c.name.split(' ')[0])} himself counts double.</p>
   ${free.length ? `<div class="cards pcards" style="margin-top:14px">${free.map(p => { const match = p.pid === c.pid; return `<div class="spick" data-stackpick="${esc(p.uid)}" data-on="${esc(uid)}">${match ? '<span class="match">Same player ×2</span>' : ''}${perfCardHTML(p, { pulled: `+${HM.r1(Math.max(0, p.fp) * STACK[p.tier].xp * (match ? 2 : 1))} XP` })}<div class="pg">+${Math.round(STACK[p.tier].boost * (match ? 2 : 1) * 100)}% coins</div></div>`; }).join('')}</div>`
     : '<div class="empty"><p style="margin-top:0">No free performance cards.</p><a class="btn" href="#packs">Get Performance packs</a></div>'}</div></div>`;
  m.hidden = false;
}


/* ---------- booster tray: stack performance cards with a real moment ---------- */
function boosterTray(c) {
  const free = (S.perfs || []).filter(p => !stackedOn(p.uid)).sort((a, b) => (b.pid === c.pid) - (a.pid === c.pid) || b.fp - a.fp);
  const full = (c.stack || []).length >= STACK_MAX;
  const counts = Object.fromEntries(TIERS.map(t => [t.k, free.filter(p => p.tier === t.k).length]));
  const tile = p => {
    const m = p.pid === c.pid, xp = HM.r1(Math.max(0, p.fp) * STACK[p.tier].xp * (m ? 2 : 1)), bo = Math.round(STACK[p.tier].boost * (m ? 2 : 1) * 100), t = TIER[p.tier];
    return `<button class="bst" data-boost="${esc(p.uid)}" data-on="${esc(c.uid)}" data-t="${p.tier}" style="--t1:${t.c1};--t2:${t.c2};--tg:${t.glow}" ${full ? 'disabled' : ''} aria-label="Stack ${esc(t.name)} ${esc(p.name)} week ${esc(p.week)}">
     ${m ? '<i class="bx2">×2</i>' : ''}<em>${t.name}</em><b class="n">+${bo}%</b><span class="n">+${xp} XP</span><small>${esc(p.last || p.name)} · W${esc(p.week)}</small></button>`;
  };
  return `<div class="tray"><div class="ttabs"><button class="on" data-ttab="all">All <span>${free.length}</span></button>${TIERS.slice().reverse().filter(t => counts[t.k]).map(t => `<button data-ttab="${t.k}" style="--tg:${t.glow}">${t.name} <span>${counts[t.k]}</span></button>`).join('')}</div>
   ${free.length ? `<div class="bsts">${free.map(tile).join('')}</div>` : '<div class="empty" style="padding:18px"><p style="margin:0 0 10px">No boosters yet. Every Standard and Elite pack has one performance card.</p><a class="btn" href="#packs">Store</a></div>'}
   <p class="muted" style="font-size:13px;margin:8px 0 0">${full ? `This card is full (${STACK_MAX}/${STACK_MAX}).` : 'Tap a booster to stack it. Stacking is permanent; same-player boosters count double.'}</p></div>`;
}
function topPill(txt) {
  let el = $('#tpill'); if (!el) { el = document.createElement('div'); el.id = 'tpill'; document.body.appendChild(el); }
  el.innerHTML = `${esc(txt)} <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
}
function levelUp(lv) {
  const el = document.createElement('div'); el.className = 'lvup';
  el.innerHTML = `<small>Level up</small><b>Lv ${lv}</b><span>${tierOf(lv)}</span>`;
  document.body.appendChild(el); setTimeout(() => el.remove(), 2200);
}
let BOOSTING = false;
async function applyBooster(btn) {
  if (BOOSTING) return;
  const c = S.cards.find(x => x.uid === btn.dataset.on), p = (S.perfs || []).find(x => x.uid === btn.dataset.boost);
  if (!c || !p || stackedOn(p.uid) || (c.stack || []).length >= STACK_MAX) return;
  BOOSTING = true;
  try {
    const log = await HM.gamelog(c.pid).catch(() => null);
    const before = cardXP(c, log);
    const cardEl = $('.mbox .card'), RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (cardEl && !RM) {
      // bring the card into view first so the booster has somewhere to land
      const cr = cardEl.getBoundingClientRect();
      if (cr.top < 0 || cr.bottom > innerHeight) {
        const sc = $('.mbox').scrollHeight > $('.mbox').clientHeight + 4 ? $('.mbox') : $('#modal');
        sc.scrollTo({ top: 0, behavior: 'smooth' }); await new Promise(r => setTimeout(r, 420));
      }
      const r1 = btn.getBoundingClientRect(), r2 = cardEl.getBoundingClientRect();
      const g = btn.cloneNode(true); g.classList.add('ghost');
      Object.assign(g.style, { position: 'fixed', left: r1.left + 'px', top: r1.top + 'px', width: r1.width + 'px', height: r1.height + 'px', margin: 0, zIndex: 90 });
      document.body.appendChild(g); btn.style.visibility = 'hidden';
      const dx = r2.left + r2.width / 2 - (r1.left + r1.width / 2), dy = r2.top + r2.height / 2 - (r1.top + r1.height / 2);
      await g.animate([
        { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
        { transform: `translate(${dx * .5}px,${dy * .5 - 60}px) scale(1.15) rotate(-10deg)`, opacity: 1, offset: .45 },
        { transform: `translate(${dx}px,${dy}px) scale(.45) rotate(-24deg)`, opacity: .95, offset: .85 },
        { transform: `translate(${dx}px,${dy}px) scale(.1) rotate(-40deg)`, opacity: 0 }
      ], { duration: 720, easing: 'cubic-bezier(.45,0,.2,1)' }).finished;
      g.remove();
    }
    (c.stack ||= []).push(p.uid); save();
    const after = cardXP(c, log); XPC[c.uid] = after;
    buzz([25, 30, 40]);
    if (cardEl && !RM) {
      cardEl.style.setProperty('--tg', TIER[p.tier].glow);
      cardEl.classList.add('boosted');
      const b = document.createElement('span'); b.className = 'burst'; b.style.setProperty('--bc', TIER[p.tier].glow); cardEl.parentElement.style.position = 'relative'; cardEl.parentElement.appendChild(b);
      const fx = document.createElement('canvas'); fx.id = 'fx'; document.body.appendChild(fx);
      confetti(cardEl, p.tier === 'legendary' ? 'ice' : p.tier === 'epic' || p.tier === 'rare' ? 'gold' : 'chrome');
      setTimeout(() => fx.remove(), 2000);
      await new Promise(r => setTimeout(r, 650));
    }
    topPill('Booster card applied');
    if (after.lv > before.lv) levelUp(after.lv);
    await showCard(c.uid);
    fillXP(S.cards).then(() => checkAch());
    route(true);
  } finally { BOOSTING = false; }
}

/* ---------- views ---------- */
async function home() {
  const now = await HM.scoreboard();
  LIVE = now.games.some(g => g.state === 'in');
  const ref = refWeek(now);
  const curLabel = weekLabel(now, now.type, now.week);
  const calw = now.cal.find(c => c.type === now.type)?.weeks.find(w => w.value === now.week);
  const [stars, lead, stand] = await Promise.all([
    weekStars(ref.type, ref.week).catch(() => null),
    Promise.all(['passing', 'rushing', 'receiving', 'sacks', 'tackles', 'ints'].map(c => HM.leaders(c))),
    HM.standings().catch(() => null)
  ]);
  if (stars?.live) LIVE = true;
  const top = stars ? stars.players.slice(0, 10) : [];
  const max = top[0]?.fp || 1;
  const refLabel = weekLabel(now, ref.type, ref.week);
  const sameWeek = ref.week === now.week && ref.type === now.type;
  const left = packsLeft();
  const days = gameDays(now.games), dsel = pickDay(days), dayObj = days.find(d => d.k === dsel);
  const dayTeams = new Set((dayObj ? dayObj.games : []).flatMap(g => [g.home.id, g.away.id]));
  const seen = new Set();
  const playing = S.cards.filter(c => dayTeams.has(c.teamId)).sort((a, b) => RORDER.indexOf(a.rar) - RORDER.indexOf(b.rar)).filter(c => !seen.has(c.pid) && seen.add(c.pid)).slice(0, 12);
  await fillXP(playing);
  const dk = wkKey(now), dsc = await draftScores(now, lineup(dk)).catch(() => ({}));
  if (S.cards.length) { await fillXP(S.cards); checkAch({ draft: Object.values(dsc).reduce((a, b) => a + b, 0) }); }
  const star = top[0] ? await HM.athlete(top[0].id).catch(() => null) : null;
  const starPool = top[0] ? (await getPool().catch(() => [])).some(p => p.id === top[0].id) : false;
  const folHTML = await followingHTML().catch(() => '');
  return `
<section class="turf band"><span class="yard" style="left:3%">40</span><span class="yard" style="left:44%">50</span><span class="yard" style="right:3%">40</span><div class="wrap">
  <div class="weekhead"><div><h1>${esc(curLabel)}</h1><p class="sub">${esc(calw?.detail || '')}${now.byes.length ? ` · On bye: ${esc(now.byes.join(', '))}` : ''}</p></div><a class="chip" href="#scores">Every score</a></div>
  <div class="days" role="tablist">${days.map(d => `<button class="day" data-day="${d.k}" aria-pressed="${d.k === dsel}"><small>${esc(now.type === 2 ? 'W' + now.week : curLabel)} · ${esc(new Date(d.date).toLocaleDateString([], { month: 'short', day: 'numeric' }))}</small><b>${esc(new Date(d.date).toLocaleDateString([], { weekday: 'short' }))}</b>${d.games.some(g => g.state === 'in') ? '<span class="live">LIVE</span>' : ''}</button>`).join('')}</div>
  <div class="strip">${(dayObj ? dayObj.games : now.games).map(gameTile).join('') || '<div class="empty">No games this week.</div>'}</div>
</div></section>
${top[0] ? `<section class="showcase"><div class="wrap scg">
  <div class="stage"><div class="rays"></div><div class="spot"></div><div class="sc-card">${cardHTML({ pid: top[0].id, name: top[0].name, last: star?.last, pos: star?.pos || '', teamId: top[0].teamId, team: top[0].abbr, jersey: star?.jersey || '', rar: 'gold' })}</div><div class="floor"></div></div>
  <div class="sc-copy"><p class="kicker">${esc(refLabel)} player of the week</p><h2 class="sc-name">${esc(top[0].name)}</h2>
   <p class="sub">${esc(star?.posName || '')}${star?.teamName ? ' · ' + esc(star.teamName) : ''}</p>
   <div class="sc-pts"><b class="n" data-count>${top[0].fp}</b><span>PPR points</span></div>
   <p class="sc-line">${esc(top[0].parts.join(' · '))}</p>
   <div class="sc-btns"><a class="btn" href="#player-${esc(top[0].id)}">Player page</a>${starPool ? `<a class="btn ghost" href="#packs">He's in the packs</a>` : ''}</div></div>
</div></section>` : ''}
${folHTML}
${playing.length ? `<section class="band" style="padding-bottom:0"><div class="wrap"><div class="head"><h2>Your players ${dayObj ? esc(new Date(dayObj.date).toLocaleDateString([], { weekday: 'long' })) : 'this week'}</h2><a class="more" href="#collection">Collection</a></div>
  <div class="rowcards">${playing.map(c => `<div>${cardHTML(c, XPC[c.uid])}<div class="pg">${pgLine(c, dayObj)}</div></div>`).join('')}</div></div></section>` : ''}
<section class="band"><div class="wrap grid2">
  <div class="panel"><div class="head"><h2>${esc(refLabel)}${sameWeek && stars?.live ? ' so far' : ''}: top performers</h2><span class="muted">PPR points</span></div>
  ${top.length ? `<ol class="hot">${top.map((p, i) => `<li><span class="rk">${i + 1}</span>${avatar(p.id, p.teamId)}<div><a href="#player-${esc(p.id)}">${esc(p.name)}</a> ${tag(p.teamId, p.abbr)}<div class="ln">${esc(p.parts.join(' · '))}</div><div class="bar" style="--tc:${esc(tc(p.teamId))}"><i style="width:${Math.max(4, p.fp / max * 100).toFixed(1)}%"></i></div></div><span class="pts n">${p.fp}<small>pts</small></span></li>`).join('')}</ol>` : '<div class="empty">Box scores show up here once games kick off.</div>'}
  </div>
  <div><div class="panel"><div class="station" style="grid-template-columns:auto minmax(0,1fr)">${packBtn(dailyFree(), 'daily')}
    <div><h2>Daily pack</h2><p class="sub">${dailyFree() ? 'Free every day: 3 players + 1 performance. Everything else you earn.' : `Opened. Next free card in ${untilMidnight()}.`}</p>
    <div class="wallet sm"><span>${coinSVG}<b class="n">${fmtC(coins())}</b></span><small>coins</small></div>
    <p style="margin:10px 0 0;display:flex;gap:10px;flex-wrap:wrap">${canClaim() ? `<button class="btn" data-claim>Check in +${claimAmt()}</button>` : ''}<a class="btn ghost" href="#play">Earn coins</a></p></div></div>
  </div>
  <div class="panel" style="margin-top:20px"><div class="head"><h3>${esc(curLabel)} draft</h3><span class="n"><b>${HM.r1(Object.values(dsc).reduce((a, b) => a + b, 0))}</b> pts</span></div>
   ${slotsHTML(dk, now, dsc)}<a class="btn ghost" href="#draft" style="width:100%;margin-top:12px">${lineup(dk).some(Boolean) ? 'Manage lineup' : 'Draft five cards'}</a></div></div>
</div></section>
<section class="band" style="padding-top:0"><div class="wrap"><div class="head"><h2>League leaders</h2><a class="more" href="#leaders">Full leaderboards</a></div>
  <div class="grid3">${lead.map(L => `<div class="panel"><div class="head" style="margin-bottom:6px"><h3>${esc(HM.CATS[L.cat].unit)}</h3><a class="more" href="#leaders-${L.cat}">Top 25</a></div>
  <table class="mini"><tbody>${L.rows.slice(0, 5).map(r => `<tr class="click" data-go="player-${esc(r.id)}"><td class="l"><span class="pcell"><span class="muted rkm">${r.rank}</span>${avatar(r.id, r.teamId)}<a href="#player-${esc(r.id)}">${esc(r.short || r.name)}</a></span></td><td>${tag(r.teamId, r.team)}</td><td><b>${esc(r.vals[0])}</b></td></tr>`).join('')}</tbody></table></div>`).join('')}</div>
</div></section>
${stand ? `<section class="band" style="padding-top:0"><div class="wrap"><div class="head"><h2>Division races</h2><a class="more" href="#standings">Full standings</a></div>
  <div class="teams">${stand.map(d => `<div><h3>${esc(d.name)}</h3>${d.teams.map(t => `<a class="tl" href="#team-${esc(t.id)}" style="--tc:${esc(tc(t.id))}">${logo(t.id, 'tlg') || '<i></i>'}<b>${esc(t.nick)}</b><span class="n">${t.w}-${t.l}${t.t ? '-' + t.t : ''}</span></a>`).join('')}</div>`).join('')}</div>
</div></section>` : ''}`;
}

const markSVG = () => $('.mark svg')?.outerHTML || '';
const packArt = (kind = 'std', arg) => {
  const pl = kind === 'player' && arg ? (POOL || []).find(p => p.id === arg) : null;
  const tid = kind === 'team' ? arg : pl ? pl.teamId : null, tm = tid ? T(tid) : null;
  const emb = kind === 'team' && tm ? `<span class="pk-emb">${logo(tid, 'pk-logo')}</span>` : pl ? `<span class="pk-emb pk-pl">${face(pl.id, 'pk-face')}</span>` : `<span class="pm">${markSVG()}</span>`;
  const em = kind === 'team' && tm ? esc((tm.nick || tm.abbr).toUpperCase()) : pl ? esc(pl.name.toUpperCase()) : kind === 'elite' ? 'ELITE' : kind === 'daily' ? 'DAILY' : kind === 'perf' ? 'PERFORMANCE' : kind === 'team' ? 'PICK A TEAM' : kind === 'player' ? 'PICK A PLAYER' : esc(SEASON) + ' · SERIES 1';
  const tag = kind === 'team' ? 'Team pack' : kind === 'player' ? 'Player pack' : `${PACK[kind].cards} card${PACK[kind].cards > 1 ? 's' : ''}`;
  return `<span class="body"${tm ? ` style="--pc:${esc(tm.color)};--pc2:${esc(ta(tid))}"` : ''}></span><span class="crimp t"></span><span class="crimp b"></span><span class="tear"></span><span class="lbl">${emb}<b>CLUTCH&rsquo;R</b><em>${em}</em><span>${tag}</span></span>`;
};
const PGROUP = p => p.pos === 'QB' ? 'QB' : ['RB', 'FB'].includes(p.pos) ? 'RB' : ['WR', 'TE'].includes(p.pos) ? 'WR' : 'DEF';
const oddsTable = P => `<table class="mini odds"><tbody>${RORDER.slice().reverse().map(r => `<tr><td class="l">${RAR[r].name}</td><td>${P.odds[r]}%</td></tr>`).join('')}</tbody></table>`;
// owning: teams are bought; a player is yours once you hold his card (bought or pulled)
const TEAM_COST = 1500, PLAYER_COST = p => p && p.star ? 1200 : 600;
const ownsTeam = id => (S.teams || []).includes(id);
const ownsPlayer = pid => S.cards.some(c => c.pid === pid);
const buyBtn = (attr, id, cost, what) => coins() >= cost ? `<button class="btn" ${attr}="${esc(id)}">${coinSVG}${what} · ${fmtC(cost)}</button>` : `<button class="btn" disabled>Need ${fmtC(cost - coins())} more coins</button>`;
let BUYING = false;
async function buyTeam(id) {
  if (BUYING || ownsTeam(id)) return; const tm = T(id);
  if (!spend(TEAM_COST, `Bought the ${tm.name || tm.abbr}`)) { toast(`You need ${fmtC(TEAM_COST - coins())} more coins.`); return; }
  (S.teams ||= []).push(id); save(); confetti($('#modal .pack') || $('#pp'), 'gold'); toast(`The ${tm.nick || tm.abbr} are yours. Their Team packs are unlocked.`);
  await route(true); teamSheet(id);
}
async function buyPlayer(pid) {
  if (BUYING || ownsPlayer(pid)) return; BUYING = true;
  try {
    const pool = await getPool(); const p = pool.find(x => x.id === pid); if (!p) return;
    const a = await HM.athlete(pid).catch(() => null), cost = PLAYER_COST(p);
    if (!spend(cost, `Signed ${p.name}`)) { toast(`You need ${fmtC(cost - coins())} more coins.`); return; }
    S.cards.push({ uid: Date.now().toString(36) + 'b' + Math.random().toString(36).slice(2, 6), pid, name: p.name, last: a?.last || '', pos: p.pos, teamId: a?.teamId || p.teamId, team: a?.team || p.team, jersey: a?.jersey || '', rar: 'base', at: new Date().toISOString(), bought: 1 });
    save(); confetti($('#modal .pack') || $('#pp'), 'gold'); toast(`Signed ${p.name}. His card is in your collection and his Player packs are unlocked.`);
    await route(true); playerSheet(pid);
  } finally { BUYING = false; }
}
const costBtn = (kind, arg) => { const P = PACK[kind]; return coins() >= P.cost ? `<button class="btn" data-open="${kind}" data-arg="${esc(arg)}">${coinSVG}Open · ${fmtC(P.cost)}</button>` : `<button class="btn" disabled>Need ${fmtC(P.cost - coins())} more coins</button>`; };
function ownedTag(pid) { const c = S.cards.find(x => x.pid === pid); return c ? `<em class="own r-${c.rar}">${esc(RAR[c.rar].name)}</em>` : ''; }
async function teamSheet(id) {
  const pool = await getPool(); const tm = T(id), tp = pool.filter(p => p.teamId === id), own = ownsTeam(id);
  const nP = Math.min(3, tp.length), nG = PACK.team.cards - nP;
  const m = $('#modal');
  m.innerHTML = `<div class="mbox psheet" role="dialog" aria-modal="true" aria-label="${esc(tm.name)}"><button class="x" data-close aria-label="Close">×</button>
   <div class="ps-art"><button class="pack k-team${own ? '' : ' locked'}" ${own ? `data-open="team" data-arg="${esc(id)}"` : `data-buyteam="${esc(id)}"`} ${own && coins() < PACK.team.cost ? 'disabled' : ''} aria-label="${own ? 'Open' : 'Buy'} ${esc(tm.nick)}">${packArt('team', id)}${own ? '' : '<span class="lockb"><svg viewBox="0 0 24 24" width="20" height="20"><rect x="5" y="10" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></span>'}</button></div>
   <div>${own
    ? `<h2>${esc(tm.name)} pack</h2><p class="sub">You own this team. Each pack: ${nP} ${esc(tm.nick)} player card${nP === 1 ? '' : 's'} + ${nG} real ${esc(tm.nick)} game${nG === 1 ? '' : 's'} as performance cards. Games you don't own yet come first.</p>`
    : `<h2>Buy the ${esc(tm.nick || tm.name)}</h2><p class="sub">Own the ${esc(tm.name)} for good and unlock their Team packs (${fmtC(PACK.team.cost)} coins each): ${nP} ${esc(tm.nick)} player card${nP === 1 ? '' : 's'} + ${nG} real ${esc(tm.nick)} game${nG === 1 ? '' : 's'} per pack.</p>`}
   <p style="margin-top:12px">${own ? costBtn('team', id) : buyBtn('data-buyteam', id, TEAM_COST, 'Buy team')}</p>
   <h3>Players in their packs</h3><div class="psl">${tp.map(p => `<a class="psr" href="#player-${esc(p.id)}">${avatar(p.id, p.teamId)}<span><b>${esc(p.name)}</b><small>${esc(p.pos)}${p.star ? ' · League leader' : ''}</small></span>${ownedTag(p.id)}</a>`).join('')}</div>
   ${own ? `<h3 style="margin-top:16px">Card odds</h3>${oddsTable(PACK.team)}` : ''}</div></div>`;
  m.hidden = false;
}
async function playerSheet(pid) {
  const pool = await getPool(); const pl = pool.find(p => p.id === pid); if (!pl) return;
  const m = $('#modal');
  m.innerHTML = `<div class="mbox psheet" role="dialog" aria-modal="true" aria-label="${esc(pl.name)} pack"><button class="x" data-close aria-label="Close">×</button><div class="ps-art"><div class="sk" style="aspect-ratio:9/14;width:180px;margin:auto"></div></div><div><h2>${esc(pl.name)} pack</h2><p class="sub">Loading his games…</p></div></div>`;
  m.hidden = false;
  const games = await perfOf(pl).catch(() => []);
  if ($('#modal').hidden) return;
  const mine = S.cards.find(c => c.pid === pid), ownG = games.filter(g => (S.perfs || []).some(x => x.pid === g.pid && x.eid === g.eid)).length;
  const nG = Math.min(PACK.player.cards - 1, games.length), best = games.reduce((b, g) => !b || g.fp > b.fp ? g : b, null);
  const tiers = TIERS.map(t => [t, games.filter(g => g.tier === t.k).length]).filter(([, n]) => n);
  m.innerHTML = `<div class="mbox psheet" role="dialog" aria-modal="true" aria-label="${esc(pl.name)} pack"><button class="x" data-close aria-label="Close">×</button>
   <div class="ps-art"><button class="pack k-player${mine ? '' : ' locked'}" ${mine ? `data-open="player" data-arg="${esc(pid)}"` : `data-buyplayer="${esc(pid)}"`} ${mine && coins() < PACK.player.cost ? 'disabled' : ''} aria-label="${mine ? 'Open' : 'Sign'} ${esc(pl.name)}">${packArt('player', pid)}${mine ? '' : '<span class="lockb"><svg viewBox="0 0 24 24" width="20" height="20"><rect x="5" y="10" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></span>'}</button></div>
   <div>${mine
    ? `<h2>${esc(pl.name)} pack</h2><p class="sub">His player card at better odds + ${nG} of his real games this season as performance cards. Stack them on his card for double XP.</p>
   <p>You own his <b>${esc(RAR[mine.rar].name)}</b> card. A rarer pull upgrades it and keeps its XP; anything else pays ${coinSVG} duplicate coins.</p>`
    : `<h2>Sign ${esc(pl.name)}</h2><p class="sub">Get his Base card now. It levels up from his real games, and his Player packs unlock: his card at better odds + ${nG} of his real games, ${fmtC(PACK.player.cost)} coins each.</p>
   <p style="margin-top:12px">${buyBtn('data-buyplayer', pid, PLAYER_COST(pl), 'Sign player')}</p>`}
   <h3>His games</h3><p class="muted" style="margin-top:0">${games.length} completed game${games.length === 1 ? '' : 's'}${games.length ? ` · you own ${ownG}` : ''}${best ? ` · best: ${best.fp} pts, Wk ${esc(best.week)} ${esc(best.ha)} ${esc(best.opp)}` : ''}</p>
   ${tiers.length ? `<div class="tcount">${tiers.map(([t, n]) => `<span style="--t1:${t.c1}"><i></i>${n} ${esc(t.name)}</span>`).join('')}</div>` : ''}
   ${mine ? `<h3 style="margin-top:16px">Card odds</h3>${oddsTable(PACK.player)}` : ''}
   ${mine ? `<p class="muted" style="font-size:13px">The last game slot uses boosted odds toward his best performances.</p>
   <p style="margin-top:16px">${costBtn('player', pid)}</p>` : ''}</div></div>`;
}
function packBtn(left, kind = 'daily') {
  return `<button class="pack k-${kind}" ${left ? `data-open="${kind}"` : 'disabled'} aria-label="Open ${PACK[kind].name}">${packArt(kind)}</button>`;
}

async function scores(w, t) {
  const now = await HM.scoreboard();
  const type = +(t || now.type), week = +(w || now.week);
  const sb = (type === now.type && week === now.week) ? now : await HM.scoreboard(type, week);
  LIVE = sb.games.some(g => g.state === 'in');
  const chips = now.cal.filter(c => c.type >= 2).flatMap(c => c.weeks.map(x => `<a class="chip" href="#scores-w${x.value}-t${c.type}" aria-pressed="${x.value === week && c.type === type}">${esc(c.type === 3 ? x.label : 'Wk ' + x.value)}</a>`)).join('');
  const days = {};
  sb.games.forEach(g => { (days[dayName(g.date)] ||= []).push(g); });
  const body = Object.entries(days).map(([d, gs]) => `<h3 style="margin:26px 0 12px">${esc(d)}</h3><div class="grid3">${gs.map(scoreCard).join('')}</div>`).join('');
  return `<section class="turf band"><div class="wrap"><div class="weekhead"><div><h1>${esc(weekLabel(now, type, week))} scores</h1><p class="sub">${esc(now.cal.find(c => c.type === type)?.weeks.find(x => x.value === week)?.detail || '')}${sb.byes.length ? ` · On bye: ${esc(sb.byes.join(', '))}` : ''}</p></div></div>
  <div class="chips" id="wkchips">${chips}</div></div></section>
  <section class="band" style="padding-top:8px"><div class="wrap">${body || '<div class="empty">No games scheduled.</div>'}</div></section>`;
}
function scoreCard(g) {
  const n = Math.max(4, g.home.lines.length, g.away.lines.length);
  const qs = Array.from({ length: n }, (_, i) => i < 4 ? i + 1 : 'OT');
  const row = s => `<tr><td class="l">${tag(s.id, s.abbr)}<span class="muted" style="font-size:13px">${esc(s.rec)}</span></td>${g.state === 'pre' ? '' : qs.map((_, i) => `<td class="hide-s">${esc(s.lines[i] ?? '')}</td>`).join('') + `<td><b style="font-size:18px">${esc(s.score)}</b></td>`}</tr>`;
  return `<a class="panel" href="#game-${esc(g.id)}" style="text-decoration:none;display:block">
  <div class="head" style="margin-bottom:6px;font-size:14px">${status(g)}<span class="muted">${esc(g.tv)}</span></div>
  <table class="mini">${g.state === 'pre' ? '' : `<thead><tr><th></th>${qs.map(q => `<th class="hide-s">${q}</th>`).join('')}<th>T</th></tr></thead>`}<tbody>${row(g.away)}${row(g.home)}</tbody></table>
  ${g.leaders.length ? `<div style="margin-top:10px;font-size:13px">${g.leaders.map(l => `<div><span class="muted">${esc(l.cat)}</span> <b>${esc(l.name)}</b> <span class="muted">${esc(l.val)}</span></div>`).join('')}</div>` : ''}
  <div class="muted" style="font-size:13px;margin-top:8px">${esc(g.venue)}${g.state === 'in' && g.down ? ' · ' + esc(g.down) : ''}</div></a>`;
}

const GROUP = { passing: 'Passing', rushing: 'Rushing', receiving: 'Receiving', fumbles: 'Fumbles', defensive: 'Defense', interceptions: 'Interceptions', kickReturns: 'Kick returns', puntReturns: 'Punt returns', kicking: 'Kicking', punting: 'Punting' };
async function game(id) {
  const g = await HM.summary(id);
  LIVE = g.state === 'in';
  const [a, h] = g.teams;
  const n = Math.max(4, a.lines.length, h.lines.length);
  const qs = Array.from({ length: n }, (_, i) => i < 4 ? i + 1 : 'OT');
  const box = HM.boxPlayers(g).sort((x, y) => y.fp - x.fp).slice(0, 6);
  const statRows = a.stats.map(([label, av], i) => {
    const hv = h.stats[i]?.[1] ?? '';
    const an = HM.num(String(av).split(/[-/]/)[0]), hn = HM.num(String(hv).split(/[-/]/)[0]);
    const tot = an + hn;
    const bar = tot > 0 && !/possession|-/i.test(label) ? `<div class="tr"><i style="flex:${an};background:${esc(tc(a.id))}"></i><i style="flex:${hn};background:${esc(tc(h.id))}"></i></div>` : '';
    return `<div class="lab">${esc(label)}</div><b class="n">${esc(av)}</b><span></span><b class="n" style="text-align:right">${esc(hv)}</b>${bar}`;
  }).join('');
  const side = (t, r) => `<div class="side${r ? ' r' : ''}">${logo(t.id, 'hlogo')}<span class="ab">${esc(t.abbr)}</span><span class="nm">${esc(t.name)} · ${esc(t.rec)}</span></div>`;
  return `<section class="band" style="background:linear-gradient(90deg,color-mix(in srgb,${esc(tc(a.id))} 70%,#000) 0 50%,color-mix(in srgb,${esc(tc(h.id))} 70%,#000) 50%)"><div class="wrap">
    <div class="score">${side(a)}<div class="mid"><div class="big"><span${g.done && !a.win ? ' style="opacity:.6"' : ''}>${g.state === 'pre' ? '–' : esc(a.score)}</span> <span${g.done && !h.win ? ' style="opacity:.6"' : ''}>${g.state === 'pre' ? '' : esc(h.score)}</span></div><div>${g.state === 'in' ? '<span class="live">LIVE</span> ' : ''}${esc(g.state === 'pre' ? kick(g.date) : g.detail)}</div></div>${side(h, 1)}</div>
    <p class="sub" style="color:rgba(255,255,255,.75);text-align:center;margin-top:14px">${esc(g.venue)}${g.att ? ` · Attendance ${Number(g.att).toLocaleString()}` : ''}</p>
  </div></section>
  <section class="band"><div class="wrap grid2">
    <div>
      ${g.state !== 'pre' ? `<div class="panel" style="margin-bottom:20px"><div class="scroll"><table><thead><tr><th></th>${qs.map(q => `<th>${q}</th>`).join('')}<th>T</th></tr></thead><tbody>${[a, h].map(t => `<tr><td class="l">${tag(t.id, t.abbr)}</td>${qs.map((_, i) => `<td>${esc(t.lines[i] ?? '')}</td>`).join('')}<td><b>${esc(t.score)}</b></td></tr>`).join('')}</tbody></table></div></div>` : ''}
      ${box.length ? `<div class="panel" style="margin-bottom:20px"><div class="head"><h3>Top performers</h3><span class="muted">PPR points</span></div><ol class="hot">${box.map((p, i) => `<li><span class="rk">${i + 1}</span>${avatar(p.id, p.teamId)}<div><a href="#player-${esc(p.id)}">${esc(p.name)}</a> ${tag(p.teamId, p.abbr)}<div class="ln">${esc(p.parts.join(' · '))}</div></div><span class="pts n">${p.fp}<small>pts</small></span></li>`).join('')}</ol></div>` : ''}
      ${g.players.length ? `<div class="panel"><div class="head"><h3>Box score</h3><div class="chips" role="tablist">${g.players.map((p, i) => `<button class="chip" data-box="${i}" aria-pressed="${i === 0}">${esc(p.abbr)}</button>`).join('')}</div></div>
      ${g.players.map((p, i) => `<div data-boxp="${i}" ${i ? 'hidden' : ''}>${p.groups.map(gr => `<h3 style="font-size:18px;margin:16px 0 4px">${esc(GROUP[gr.name] || gr.name)}</h3><div class="scroll"><table><thead><tr><th>Player</th>${gr.labels.map(l => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>${gr.rows.map(r => `<tr><td class="l"><a href="#player-${esc(r.id)}">${esc(r.short)}</a></td>${r.stats.map(s => `<td>${esc(s)}</td>`).join('')}</tr>`).join('')}${gr.totals.length ? `<tr><td class="l muted">Team</td>${gr.totals.map(s => `<td class="muted">${esc(s)}</td>`).join('')}</tr>` : ''}</tbody></table></div>`).join('')}</div>`).join('')}</div>` : '<div class="empty">Box score appears at kickoff.</div>'}
    </div>
    <div>
      ${g.wp ? `<div class="panel" style="margin-bottom:20px"><div class="head"><h3>Win probability</h3><span class="wpk">${tag(h.id)}<span class="n">${esc(g.wp.pts[g.wp.pts.length - 1])}%</span></span></div><div class="fig wpfig" id="wpchart"></div><div class="wpleg"><span>${esc(h.abbr)} above the line</span><span>${esc(a.abbr)} below</span></div></div>` : ''}
      ${g.scoring.length ? `<div class="panel" style="margin-bottom:20px"><h3>Scoring plays</h3><ul class="plays">${g.scoring.map(p => `<li><span class="q">Q${esc(p.q > 4 ? 'OT' : p.q)} ${esc(p.clock)}</span><span>${tag(p.team, p.abbr)}${esc(p.text)}</span><span class="s n">${esc(p.away)}-${esc(p.home)}</span></li>`).join('')}</ul></div>` : ''}
      ${a.stats.length ? `<div class="panel"><h3>Team stats</h3><div class="cmp"><b>${esc(a.abbr)}</b><span></span><b style="text-align:right">${esc(h.abbr)}</b>${statRows}</div></div>` : ''}
    </div>
  </div></section>`;
}

async function leaders(cat) {
  cat = HM.CATS[cat] ? cat : 'passing';
  const L = await HM.leaders(cat);
  return `<section class="turf band"><div class="wrap"><div class="weekhead"><div><h1>League leaders</h1><p class="sub">Season totals for qualified players, updated through the latest game.</p></div></div>
  <div class="chips">${Object.entries(HM.CATS).map(([k, c]) => `<a class="chip" href="#leaders-${k}" aria-pressed="${k === cat}">${esc(c.label)}</a>`).join('')}</div></div></section>
  <section class="band"><div class="wrap"><div class="panel"><div class="scroll"><table><thead><tr><th>#</th><th class="l">Player</th><th>Team</th><th>GP</th>${L.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
  <tbody>${L.rows.map(r => `<tr class="click" data-go="player-${esc(r.id)}"><td class="muted">${r.tie ? 'T' : ''}${r.rank}</td><td class="l"><span class="pcell">${avatar(r.id, r.teamId)}<span><a href="#player-${esc(r.id)}">${esc(r.name)}</a> <span class="muted">${esc(r.pos)}</span></span></span></td><td>${tag(r.teamId, r.team)}</td><td>${esc(r.gp)}</td>${r.vals.map((v, i) => `<td>${i ? esc(v) : `<b>${esc(v)}</b>`}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div></div></section>`;
}

async function standings(conf) {
  const st = await HM.standings();
  const confs = [...new Set(st.map(d => d.conf))];
  const c = confs.find(x => x.toLowerCase() === (conf || '').toLowerCase()) || confs[0];
  const label = x => /american/i.test(x) ? 'AFC' : /national/i.test(x) ? 'NFC' : x;
  return `<section class="turf band"><div class="wrap"><div class="weekhead"><div><h1>Standings</h1><p class="sub">Numbers beside a team are its current playoff seed.</p></div></div>
  <div class="chips">${confs.map(x => `<a class="chip" href="#standings-${label(x).toLowerCase()}" aria-pressed="${x === c}">${esc(label(x))}</a>`).join('')}</div></div></section>
  <section class="band"><div class="wrap grid2" style="grid-template-columns:repeat(2,minmax(0,1fr))">${st.filter(d => d.conf === c).map(d => `<div class="panel"><h3>${esc(d.name)}</h3><div class="scroll"><table><thead><tr><th>Team</th><th>W</th><th>L</th><th>T</th><th>PCT</th><th>PF</th><th>PA</th><th>DIFF</th><th>HOME</th><th>ROAD</th><th>DIV</th><th>STRK</th></tr></thead>
  <tbody>${d.teams.map(t => `<tr class="click" data-go="team-${esc(t.id)}"><td class="l">${tag(t.id, t.abbr)}<a href="#team-${esc(t.id)}">${esc(t.nick)}</a>${t.seed ? `<span class="seed">${t.seed}</span>` : ''}</td><td>${t.w}</td><td>${t.l}</td><td>${t.t}</td><td>${esc(t.pct)}</td><td>${t.pf}</td><td>${t.pa}</td><td class="${String(t.diff).startsWith('-') ? 'lo' : 'w'}">${esc(t.diff)}</td><td>${esc(t.home)}</td><td>${esc(t.road)}</td><td>${esc(t.div)}</td><td>${esc(t.strk)}</td></tr>`).join('')}</tbody></table></div></div>`).join('')}</div></section>`;
}
const fixStandGrid = () => { const g = $('.grid2[style*="repeat(2"]'); if (g && innerWidth < 900) g.style.gridTemplateColumns = 'minmax(0,1fr)'; };

async function teamsView() {
  const st = await HM.standings();
  return `<section class="turf band"><div class="wrap"><h1>Teams</h1><p class="sub">All 32 clubs by division.</p></div></section>
  <section class="band"><div class="wrap teams">${st.map(d => `<div><h3>${esc(d.name)}</h3>${d.teams.map(t => `<a class="tl" href="#team-${esc(t.id)}" style="--tc:${esc(tc(t.id))}">${logo(t.id, 'tlg') || '<i></i>'}<b>${esc(t.name)}</b><span class="n muted">${t.w}-${t.l}${t.t ? '-' + t.t : ''}</span></a>`).join('')}</div>`).join('')}</div></section>`;
}

async function team(id) {
  const t = await HM.team(id);
  const col = tc(id);
  const res = g => {
    const me = g.home.id === id ? g.home : g.away, op = g.home.id === id ? g.away : g.home;
    if (g.state === 'pre') return `<span class="muted">${esc(kick(g.date))}</span>`;
    const w = me.win ? 'W' : op.win ? 'L' : 'T';
    return `<span class="${w === 'W' ? 'w' : w === 'L' ? 'lo' : ''}">${g.state === 'in' ? 'LIVE ' : w}</span> <span class="n">${esc(me.score)}-${esc(op.score)}</span>`;
  };
  return `<section class="band" style="background:linear-gradient(135deg,${esc(col)},color-mix(in srgb,${esc(col)} 55%,#000));color:#fff"><div class="wrap">
    ${logo(id, 'teamwm')}<h1 style="font-size:clamp(40px,8vw,72px);position:relative">${esc(t.name)}</h1><p class="sub" style="color:rgba(255,255,255,.85);font-size:18px">${esc(t.rec)} · ${esc(t.standing)}${t.bye ? ` · Bye in week ${esc(t.bye)}` : ''}</p></div></section>
  <section class="band"><div class="wrap grid2">
   <div class="panel"><h3>Schedule</h3><div class="scroll"><table><thead><tr><th>Wk</th><th class="l">Opponent</th><th>Result</th></tr></thead><tbody>${t.games.map(g => {
    const home = g.home.id === id, op = home ? g.away : g.home;
    return `<tr class="click" data-go="game-${esc(g.id)}"><td>${esc(g.week ?? '')}</td><td class="l">${home ? 'vs' : '@'} ${tag(op.id, op.abbr)}<a href="#team-${esc(op.id)}">${esc(T(op.id).nick || op.name)}</a></td><td>${res(g)}</td></tr>`;
   }).join('')}</tbody></table></div></div>
   <div class="panel"><h3>Roster</h3>${t.roster.map(gr => `<h3 style="font-size:18px;margin:14px 0 4px">${esc(gr.group)}</h3><table class="mini"><tbody>${gr.players.map(p => `<tr class="click" data-go="player-${esc(p.id)}"><td class="muted">${esc(p.jersey)}</td><td class="l"><a href="#player-${esc(p.id)}">${esc(p.name)}</a></td><td>${esc(p.pos)}</td><td class="muted">${p.exp === 0 ? 'R' : esc(p.exp)}</td></tr>`).join('')}</tbody></table>`).join('')}</div>
  </div></section>`;
}

/* ---------- performances: stat lines, tags, breakdowns ---------- */
const POSG = pos => ['QB'].includes(pos) ? 'qb' : ['RB', 'FB'].includes(pos) ? 'rb' : ['WR', 'TE'].includes(pos) ? 'wr' : 'def';
function trio(log, g, pos) {
  const s = g.s, k = log.isDef ? 'def' : POSG(pos);
  if (k === 'def') return [[s.totalTackles, 'tkl'], [s.sacks, s.sacks === 1 ? 'sack' : 'sacks'], [s.interceptions ? s.interceptions : s.passesDefended, s.interceptions ? 'int' : 'pd']];
  if (k === 'qb') return [[s.passingYards, 'yds'], [s.passingTouchdowns, 'td'], [s.interceptions, 'int']];
  if (k === 'rb') return [[s.rushingYards, 'rush'], [(s.rushingTouchdowns || 0) + (s.receivingTouchdowns || 0), 'td'], [s.receptions || 0, 'rec']];
  return [[s.receptions, 'rec'], [s.receivingYards, 'yds'], [(s.receivingTouchdowns || 0) + (s.rushingTouchdowns || 0), 'td']];
}
function tagsOf(log, g) {
  const s = g.s, t = [], fp = HM.gameFP(log, g);
  if (log.isDef) {
    if (s.sacks >= 2) t.push('sackparty'); else if (s.sacks >= 1) t.push('sack');
    if (s.interceptionTouchdowns) t.push('picksix'); else if (s.interceptions) t.push('pickedoff');
    if (s.totalTackles >= 10) t.push('tacklemachine');
    if (s.fumblesForced) t.push('strip');
    if (s.passesDefended >= 3) t.push('lockdown');
  } else {
    if (s.passingYards >= 400) t.push('400club'); else if (s.passingYards >= 300) t.push('300yards');
    if (s.passingTouchdowns >= 4) t.push('4TDs'); else if (s.passingTouchdowns >= 3) t.push('3TDs');
    if (s.passingYards && !s.interceptions && s.passingTouchdowns >= 2) t.push('clean');
    if (s.rushingYards >= 150) t.push('150rushing'); else if (s.rushingYards >= 100) t.push('100rushing');
    if (s.receivingYards >= 150) t.push('150receiving'); else if (s.receivingYards >= 100) t.push('100receiving');
    const td = (s.rushingTouchdowns || 0) + (s.receivingTouchdowns || 0);
    if (td >= 3) t.push('hattrick'); else if (td >= 2) t.push('multiTD');
    if (s.receptions >= 10) t.push('10catches');
    if ((s.longRushing || 0) >= 50 || (s.longReception || 0) >= 50 || (s.longPassing || 0) >= 60) t.push('explosive');
    if (s.rushingYards >= 50 && s.receivingYards >= 50) t.push('dualthreat');
  }
  if (fp >= 30) t.push('boom');
  if (g.res === 'W') t.push('W');
  return t;
}
function fpParts(log, g) {
  const s = g.s, r = HM.r1;
  if (log.isDef) return [['Tackles', s.totalTackles || 0], ['Sacks', (s.sacks || 0) * 4], ['Takeaways', (s.interceptions || 0) * 6 + (s.interceptionTouchdowns || 0) * 6], ['Pass defense', (s.passesDefended || 0) * 1.5]].map(([a, b]) => [a, r(b)]);
  return [['Passing', (s.passingYards || 0) * .04 + (s.passingTouchdowns || 0) * 4 - (s.interceptions || 0) * 2], ['Rushing', (s.rushingYards || 0) * .1 + (s.rushingTouchdowns || 0) * 6], ['Receiving', (s.receptions || 0) + (s.receivingYards || 0) * .1 + (s.receivingTouchdowns || 0) * 6]].map(([a, b]) => [a, r(b)]);
}
const tagHTML = t => `<span class="htag">#${esc(t)}</span>`;
const following = () => (S.follow ||= []);
function perfCard(a, log, g, compact) {
  const fp = HM.gameFP(log, g), tr = trio(log, g, a.pos), tags = tagsOf(log, g);
  return `<a class="perf${compact ? ' sm' : ''}" href="#perf-${esc(a.id)}-${esc(g.eid)}">${avatar(a.id, a.teamId)}
   <div class="pfb"><div class="pft">${esc(a.short || a.name)} · <span class="n">${fp} pts</span></div>
   <div class="pftrio">${tr.map(([v, l]) => `<span><b class="n">${esc(v ?? 0)}</b>${esc(l)}</span>`).join('')}</div>
   ${tags.length ? `<div class="htags">${tags.slice(0, compact ? 3 : 6).map(tagHTML).join('')}</div>` : ''}
   <div class="pfm">Wk ${esc(g.week)} ${g.at === '@' ? '@' : 'vs'} ${esc(g.opp)} · <span class="${g.res === 'W' ? 'w' : g.res === 'L' ? 'lo' : ''}">${esc(g.res)}</span> ${esc(g.score)}</div></div></a>`;
}

/* ---------- player page v2 ---------- */
let PSTAT = 'totals';
async function player(id) {
  const [a, log, pool] = await Promise.all([HM.athlete(id), HM.gamelog(id).catch(() => null), getPool().catch(() => [])]);
  a.short = a.name;
  const col = tc(a.teamId);
  const games = log ? log.games : [];
  const done = games.filter(g => g.res);
  const pts = done.map(g => HM.gameFP(log, g));
  const avg = pts.length ? HM.r1(pts.reduce((x, y) => x + y, 0) / pts.length) : 0;
  const best = pts.length ? Math.max(...pts) : 0;
  const last = done[done.length - 1];
  let wkRank = null, wkN = null;
  if (last) {
    try { const ws = await weekStars(2, last.week); const i = ws.players.findIndex(p => p.id === id); if (i >= 0) { wkRank = i + 1; wkN = last.week; } } catch (e) {}
  }
  const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const inPool = pool.find(p => p.id === id);
  const mine = S.cards.filter(c => c.pid === id);
  const fol = following().includes(id);
  const cols = log ? log.labels.map((l, i) => [l, i]) : [];
  // averages from the game log (per game), totals + ranks from ESPN's season summary
  const avgRows = log && done.length ? log.names.map((n, i) => [log.labels[i], n]).filter(([, n]) => !/Pct|yardsPer|avg|long|QBRating|adjQBR|QBR/i.test(n)).slice(0, 10)
    .map(([l, n]) => [l, HM.r1(done.reduce((x, g) => x + (g.s[n] || 0), 0) / done.length)]) : [];
  return `<section class="phead"><div class="wrap">
   <div class="ph1">${avatar(id, a.teamId).replace('class="avw"', 'class="avw xl"')}
    <div><h1>${esc(a.name)}</h1>
     <p class="phsub">${a.teamId ? `<a href="#team-${esc(a.teamId)}">${logo(a.teamId, 'tl16')} ${esc(T(a.teamId).nick || a.teamName)}</a> · ` : ''}${esc(a.pos)}${a.jersey ? ' · #' + esc(a.jersey) : ''}</p>
     <p class="phbio">${[a.age && `${a.age} yrs`, a.ht, a.wt, a.college, a.exp].filter(Boolean).map(esc).join(' · ')}</p></div></div>
   <div class="phbtns"><button class="pill${fol ? ' on' : ''}" data-follow="${esc(id)}">${fol ? 'Following' : 'Follow'}</button><button class="pill" data-compare="${esc(id)}">Compare</button>${inPool ? `<a class="pill" href="#packs">In the card set</a>` : ''}</div>
   <div class="rstrip"><div><b class="n">${last ? HM.gameFP(log, last) : '–'}</b><span>Last game</span></div><div><b class="n">${avg}</b><span>PPR avg</span></div><div><b class="n">${best || '–'}</b><span>Best game</span></div><div><b class="n">${wkRank ? `${wkRank}<sup>${ord(wkRank).replace(/\d+/, '')}</sup>` : '–'}</b><span>${wkN ? `Wk ${wkN} rank` : 'Week rank'}</span></div></div>
  </div></section>
  <section class="band"><div class="wrap">
   <div class="head"><h2>${esc(a.summaryTitle || 'Season')}</h2><div class="seg"><button data-pstat="totals" aria-pressed="${PSTAT === 'totals'}">Totals</button><button data-pstat="avg" aria-pressed="${PSTAT === 'avg'}">Per game</button></div></div>
   <div class="sgrid" ${PSTAT === 'totals' ? '' : 'hidden'} data-ps="totals">${a.summary.map(s => { const r = parseInt(String(s.rank).replace(/\D/g, '')) || 0; return `<div><span>${esc(s.abbr || s.label)}</span><b class="n">${esc(s.val)}</b><em class="${r === 1 ? 'gold' : ''}">${r === 1 ? trophySVG : ''}${esc(s.rank)}</em></div>`; }).join('')}</div>
   <div class="sgrid" ${PSTAT === 'avg' ? '' : 'hidden'} data-ps="avg">${avgRows.map(([l, v]) => `<div><span>${esc(l)}</span><b class="n">${v}</b><em>per game</em></div>`).join('')}</div>
   ${a.summary.length ? '<p class="muted" style="font-size:13px;margin:10px 0 0">League rank under each total, from ESPN.</p>' : ''}
  </div></section>
  ${done.length ? `<section class="band" style="padding-top:0"><div class="wrap"><div class="head"><h2>Recent performances</h2><span class="muted">PPR points</span></div><div class="fig rfig" id="fpchart"></div></div></section>` : ''}
  <section class="band" style="padding-top:0"><div class="wrap grid2">
   <div><div class="head"><h2>Feed</h2><span class="muted">${done.length} game${done.length === 1 ? '' : 's'}</span></div>
    ${done.length ? `<div class="feed">${done.slice().reverse().map(g => perfCard(a, log, g)).join('')}</div>` : '<div class="empty">No completed games yet.</div>'}</div>
   <div class="panel"><div class="head"><h3>CLUTCH'R card</h3>${inPool ? '<span class="muted">In the current set</span>' : ''}</div>
    ${mine.length ? `<div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${mine.map(c => cardHTML(c, cardXP(c, log))).join('')}</div>`
      : inPool ? `<div class="station"><div style="width:150px">${cardHTML({ pid: id, name: a.name, last: a.last, pos: a.pos, teamId: a.teamId, team: a.team, jersey: a.jersey, rar: 'base' })}</div><div><p>You don't own ${esc(a.first || a.name)} yet. Earn coins in Play and open packs.</p><a class="btn" href="#packs">Store</a></div></div>`
      : '<p class="muted">Cards exist for the league\'s top 60 right now. Stack big games and this player could make the set.</p>'}
   </div>
  </div></section>
  ${games.length ? `<section class="band" style="padding-top:0"><div class="wrap"><div class="panel"><h3>Game log</h3><div class="scroll"><table><thead><tr><th>Wk</th><th class="l">Opp</th><th>Result</th>${cols.map(([l]) => `<th>${esc(l)}</th>`).join('')}<th>PTS</th></tr></thead><tbody>${games.map(g => `<tr class="click" data-go="perf-${esc(id)}-${esc(g.eid)}"><td>${esc(g.week ?? '')}</td><td class="l">${g.at === '@' ? '@' : 'vs'} ${tag(g.oppId, g.opp)}</td><td><span class="${g.res === 'W' ? 'w' : g.res === 'L' ? 'lo' : ''}">${esc(g.res)}</span> ${esc(g.score)}</td>${cols.map(([, i]) => `<td>${esc(g.raw[i] ?? '')}</td>`).join('')}<td><b>${g.res ? HM.gameFP(log, g) : ''}</b></td></tr>`).join('')}</tbody></table></div></div></div></section>` : ''}`;
}
const trophySVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V17h3v3H8v-3h3v-2.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3zm0 4H6v1a2 2 0 0 0 1 1.7zm10 0v2.7A2 2 0 0 0 18 8V7z"/></svg>';
function drawFP(id) {
  const box = $('#fpchart'); if (!box) return;
  HM.gamelog(id).then(log => {
    const pts = log.games.filter(g => g.res).slice(-12).map(g => ({ w: g.week, at: g.at === '@' ? '@' : 'vs', opp: g.opp, eid: g.eid, fp: HM.gameFP(log, g) }));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); box.appendChild(svg);
    const avg = pts.reduce((a, p) => a + p.fp, 0) / (pts.length || 1);
    const draw = () => {
      const W = box.clientWidth, H = box.clientHeight; if (W < 40 || !pts.length) return;
      const top = 26, bot = 40, max = Math.max(10, ...pts.map(p => p.fp)), min = Math.min(0, ...pts.map(p => p.fp));
      const bw = W / pts.length, y = v => top + (H - top - bot) * (1 - (v - min) / (max - min));
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = `<line x1="0" x2="${W}" y1="${y(avg)}" y2="${y(avg)}" stroke="currentColor" stroke-dasharray="3 5" opacity=".35"/><text x="${W - 4}" y="${y(avg) - 5}" text-anchor="end" font-size="11" fill="currentColor" opacity=".55">avg ${HM.r1(avg)}</text>` + pts.map((p, i) => {
        const x = i * bw + bw * .12, w = bw * .76, t = y(Math.max(p.fp, 0)), b = y(Math.min(p.fp, 0)), hot = p.fp >= avg * 1.25;
        return `<a href="#perf-${esc(id)}-${esc(p.eid)}"><rect class="rb" style="--d:${i * 45}ms" x="${x}" y="${t}" width="${w}" height="${Math.max(2, b - t)}" rx="5" fill="var(--acc)" opacity="${hot ? 1 : .7}"><title>Wk ${p.w} ${p.at} ${esc(p.opp)}: ${p.fp} pts</title></rect>
         <text x="${x + w / 2}" y="${t - 7}" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">${p.fp}</text>
         <text x="${x + w / 2}" y="${H - 22}" text-anchor="middle" font-size="10" fill="currentColor" opacity=".55">${p.at}</text>
         <text x="${x + w / 2}" y="${H - 8}" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor" opacity=".8">${esc(p.opp)}</text></a>`;
      }).join('');
    };
    const ro = new ResizeObserver(draw); ro.observe(box);
  });
}

/* ---------- single performance ---------- */
async function perf(pid, eid) {
  const [a, log] = await Promise.all([HM.athlete(pid), HM.gamelog(pid)]);
  const g = log.games.find(x => x.eid === eid); if (!g) throw new Error('no game');
  const fp = g.res ? HM.gameFP(log, g) : null, tr = trio(log, g, a.pos), tags = tagsOf(log, g), parts = fpParts(log, g).filter(p => p[1]);
  const season = log.games.filter(x => x.res).map(x => HM.gameFP(log, x)), avg = season.length ? season.reduce((x, y) => x + y, 0) / season.length : 0;
  const rankIn = season.filter(v => v > (fp ?? -1)).length + 1;
  let wk = null; try { const ws = await weekStars(2, g.week); const i = ws.players.findIndex(p => p.id === pid); if (i >= 0) wk = { r: i + 1, n: ws.players.length }; } catch (e) {}
  const maxp = Math.max(1, ...parts.map(p => Math.abs(p[1])));
  const ownP = (S.perfs || []).find(x => x.pid === pid && x.eid === eid);
  return `<section class="phead"><div class="wrap">
   <div class="ph1">${avatar(pid, a.teamId).replace('class="avw"', 'class="avw xl"')}
    <div><p class="phsub" style="margin:0"><a href="#player-${esc(pid)}">${esc(a.name)}</a>${fp != null ? ` · <span class="n">${fp} pts</span>` : ''}</p>
     <div class="bigtrio">${tr.map(([v, l]) => `<span><b class="n" data-count>${esc(v ?? 0)}</b>${esc(l)}</span>`).join('')}</div>
     <p class="phbio">Week ${esc(g.week)} ${g.at === '@' ? '@' : 'vs'} ${esc(g.opp)} · <span class="${g.res === 'W' ? 'w' : g.res === 'L' ? 'lo' : ''}">${esc(g.res)}</span> ${esc(g.score)}</p></div></div>
   ${tags.length ? `<div class="htags lg">${tags.map(tagHTML).join('')}</div>` : ''}
   <div class="rstrip"><div><b class="n">${fp ?? '–'}</b><span>PPR points</span></div><div><b class="n">${fp != null ? `${rankIn}<sup>/${season.length}</sup>` : '–'}</b><span>His season</span></div><div><b class="n">${fp != null ? (fp - avg >= 0 ? '+' : '') + HM.r1(fp - avg) : '–'}</b><span>vs his avg</span></div><div><b class="n">${wk ? `${wk.r}<sup>/${wk.n}</sup>` : '–'}</b><span>That week</span></div></div>
  </div></section>
  <section class="band"><div class="wrap grid2">
   <div class="panel"><h3>Box score line</h3><div class="sgrid sm">${log.labels.map((l, i) => `<div><span>${esc(l)}</span><b class="n">${esc(g.raw[i] ?? '–')}</b></div>`).join('')}</div>
    <p style="margin:16px 0 0;display:flex;gap:10px;flex-wrap:wrap"><a class="btn ghost" href="#game-${esc(eid)}">Full game</a><button class="btn ghost" data-shareperf="${esc(pid)}|${esc(eid)}">Copy recap</button></p></div>
   ${ownP ? `<div class="panel ownp"><h3>In your collection</h3><div style="max-width:260px;margin:0 auto">${perfCardHTML(ownP, { pulled: 'Owned' })}</div></div>` : ''}
   <div class="panel"><h3>Points breakdown</h3>${parts.length ? parts.map(([k, v], i) => `<div class="brk"><span>${esc(k)}</span><div class="bar" style="--i:${i}"><i style="width:${Math.max(3, Math.abs(v) / maxp * 100)}%"></i></div><b class="n">${v}</b></div>`).join('') : '<p class="muted">No scoring stats.</p>'}
    <p class="muted" style="font-size:13px">PPR scoring, same as card XP.</p></div>
  </div></section>`;
}
async function perfRecap(pid, eid) {
  const [a, log] = await Promise.all([HM.athlete(pid), HM.gamelog(pid)]);
  const g = log.games.find(x => x.eid === eid); if (!g) return;
  const tr = trio(log, g, a.pos).map(([v, l]) => `${v ?? 0} ${l}`).join(', ');
  const txt = `${a.name}: ${tr} ${g.at === '@' ? '@' : 'vs'} ${g.opp} (${g.res} ${g.score}) — ${HM.gameFP(log, g)} PPR. ${tagsOf(log, g).map(t => '#' + t).join(' ')}`.trim();
  try { await navigator.clipboard.writeText(txt); toast('Recap copied'); } catch (e) { toast(txt); }
}

/* ---------- compare ---------- */
async function compare(a1, a2) {
  if (!a2) { setTimeout(() => openSearch(id => { location.hash = `compare-${a1}-${id}`; }, 'Compare with…'), 50); return `<section class="band"><div class="wrap"><div class="empty">Pick a second player to compare.</div></div></section>`; }
  const [A, B] = await Promise.all([HM.athlete(a1), HM.athlete(a2)]);
  const [LA, LB] = await Promise.all([HM.gamelog(a1).catch(() => null), HM.gamelog(a2).catch(() => null)]);
  const st = (L) => { const p = L ? L.games.filter(g => g.res).map(g => HM.gameFP(L, g)) : []; return { p, avg: p.length ? HM.r1(p.reduce((x, y) => x + y, 0) / p.length) : 0, best: p.length ? Math.max(...p) : 0, gp: p.length, boom: p.filter(v => v >= 20).length }; };
  const sa = st(LA), sb = st(LB);
  const ca = tc(A.teamId), cb = lum(tc(B.teamId) ) && tc(B.teamId) !== ca ? tc(B.teamId) : '#ffffff';
  const row = (lab, va, vb, hi = true) => { const na = HM.num(va), nb = HM.num(vb), wa = hi ? na > nb : na < nb, wb = hi ? nb > na : nb < na; return `<div class="crow"><b class="n${wa ? ' win' : ''}">${esc(va)}</b><span>${esc(lab)}</span><b class="n${wb ? ' win' : ''}">${esc(vb)}</b></div>`; };
  const mapA = Object.fromEntries(A.summary.map(s => [s.label, s.val])), shared = B.summary.filter(s => s.label in mapA);
  return `<section class="phead"><div class="wrap"><div class="vs">
    <a href="#player-${esc(a1)}" class="vsp">${avatar(a1, A.teamId).replace('class="avw"', 'class="avw xl"')}<b>${esc(A.name)}</b><span>${esc(A.pos)} · ${esc(T(A.teamId).abbr)}</span></a>
    <span class="vsx">VS</span>
    <a href="#player-${esc(a2)}" class="vsp">${avatar(a2, B.teamId).replace('class="avw"', 'class="avw xl"')}<b>${esc(B.name)}</b><span>${esc(B.pos)} · ${esc(T(B.teamId).abbr)}</span></a>
   </div><p style="text-align:center;margin:14px 0 0"><button class="pill" data-compare="${esc(a1)}">Swap second player</button></p></div></section>
  <section class="band"><div class="wrap grid2">
   <div class="panel"><h3>Fantasy</h3>${row('PPR per game', sa.avg, sb.avg)}${row('Best game', sa.best, sb.best)}${row('20+ point games', sa.boom, sb.boom)}${row('Games', sa.gp, sb.gp)}
    ${shared.length ? `<h3 style="margin-top:18px">Season</h3>${shared.map(s => row(s.label, mapA[s.label], s.val, !/interception|sack|fumble/i.test(s.label) || /def/i.test(B.pos))).join('')}` : '<p class="muted">Different positions — season stats don\'t line up, so compare the fantasy numbers.</p>'}</div>
   <div class="panel"><div class="head"><h3>Week by week</h3><span class="cleg"><i style="background:${esc(ca)}"></i>${esc(A.last || A.name)} <i style="background:${esc(cb)}"></i>${esc(B.last || B.name)}</span></div><div class="fig" id="cmpchart" style="height:240px"></div></div>
  </div></section>`;
}
function drawCompare(a1, a2) {
  const box = $('#cmpchart'); if (!box) return;
  Promise.all([HM.gamelog(a1), HM.gamelog(a2), HM.athlete(a1), HM.athlete(a2)]).then(([LA, LB, A, B]) => {
    const ser = L => Object.fromEntries(L.games.filter(g => g.res).map(g => [g.week, HM.gameFP(L, g)]));
    const sa = ser(LA), sb = ser(LB), weeks = [...new Set([...Object.keys(sa), ...Object.keys(sb)].map(Number))].sort((x, y) => x - y);
    const ca = tc(A.teamId), cb = tc(B.teamId) !== ca ? tc(B.teamId) : '#ffffff';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); box.appendChild(svg);
    const draw = () => {
      const W = box.clientWidth, H = box.clientHeight; if (W < 40 || weeks.length < 1) return;
      const max = Math.max(10, ...Object.values(sa), ...Object.values(sb)), x = i => 16 + i * (W - 32) / Math.max(1, weeks.length - 1), y = v => 12 + (H - 40) * (1 - Math.max(0, v) / max);
      const path = s => weeks.map((w, i) => s[w] == null ? null : [x(i), y(s[w])]).filter(Boolean).map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
      const dots = (s, c) => weeks.map((w, i) => s[w] == null ? '' : `<circle cx="${x(i)}" cy="${y(s[w])}" r="4" fill="${c}"><title>Wk ${w}: ${s[w]}</title></circle>`).join('');
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = weeks.map((w, i) => `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="currentColor" opacity=".55">${w}</text>`).join('')
        + `<path d="${path(sa)}" fill="none" stroke="${ca}" stroke-width="3" stroke-linejoin="round"/><path d="${path(sb)}" fill="none" stroke="${cb}" stroke-width="3" stroke-linejoin="round" stroke-dasharray="7 5"/>` + dots(sa, ca) + dots(sb, cb);
    };
    const ro = new ResizeObserver(draw); ro.observe(box);
  });
}

/* ---------- following on home ---------- */
async function followingHTML() {
  const ids = following().slice(0, 8); if (!ids.length) return '';
  const rows = await pmap(ids, 4, async id => { const [a, log] = await Promise.all([HM.athlete(id), HM.gamelog(id)]); const g = log.games.filter(x => x.res).pop(); return g ? { a: { ...a, short: a.name }, log, g } : null; });
  const ok = rows.filter(Boolean); if (!ok.length) return '';
  return `<section class="band" style="padding-bottom:0"><div class="wrap"><div class="head"><h2>Following</h2><span class="muted">Latest games</span></div><div class="feed hrow">${ok.map(r => perfCard(r.a, r.log, r.g, true)).join('')}</div></div></section>`;
}

async function perfCollection() {
  const L = (S.perfs || []).slice().sort((a, b) => b.fp - a.fp);
  const cnt = Object.fromEntries(TIERS.map(t => [t.k, L.filter(p => p.tier === t.k).length]));
  return `<section class="turf band"><div class="wrap"><div class="weekhead"><div><h1>Performances</h1><p class="sub">Real games, frozen on a card. ${L.length} owned · ${TIERS.filter(t => cnt[t.k]).map(t => `${cnt[t.k]} ${t.name}`).join(' · ') || 'none yet'}</p></div><a class="btn" href="#packs">Store</a></div>
   <div class="chips"><a class="chip" href="#collection" aria-pressed="false">Players ${S.cards.length}</a><a class="chip" href="#collection-perf" aria-pressed="true">Performances ${L.length}</a></div></div></section>
  <section class="band"><div class="wrap">${L.length ? `<div class="cards pcards">${L.map(p => perfCardHTML(p, { pulled: stackedOn(p.uid) ? `On ${(stackedOn(p.uid).last || stackedOn(p.uid).name).toUpperCase()}` : new Date(p.got).toLocaleDateString([], { month: 'short', day: 'numeric' }) })).join('')}</div>` : `<div class="empty"><p style="margin-top:0;font-size:18px">No performances yet.</p><p>Every pack has one performance card, and a Performance pack is all performances. Stack them on player cards for bonus XP and coins.</p><a class="btn" href="#packs">Store</a></div>`}</div></section>`;
}
async function packs() {
  const pool = await getPool();
  const by = {}; pool.forEach(p => { const k = ['QB', 'RB', 'WR', 'TE'].includes(p.pos) ? p.pos : 'Defense'; (by[k] ||= []).push(p); });
  const allT = Object.values(TEAMS).filter(t => t.id && pool.some(p => p.teamId === t.id)).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const myT = allT.filter(t => ownsTeam(t.id));
  const myP = pool.filter(p => ownsPlayer(p.id)).sort((a, b) => RORDER.indexOf(S.cards.find(c => c.pid === a.id).rar) - RORDER.indexOf(S.cards.find(c => c.pid === b.id).rar) || a.name.localeCompare(b.name));
  const tTile = (t, mine) => { const tp = pool.filter(p => p.teamId === t.id), own = tp.filter(p => ownsPlayer(p.id)).length, has = ownsTeam(t.id);
    return `<button class="tpk${has ? ' owned' : ''}" data-tpack="${esc(t.id)}" style="--tc:${esc(tc(t.id))}" aria-label="${esc(t.name)}${has ? ', owned' : ''}">${logo(t.id, 'tpl')}<b>${esc(t.abbr)}</b><small>${mine ? `${own}/${tp.length} cards` : has ? '✓ Owned' : `${coinSVG}${fmtC(TEAM_COST)}`}</small>${mine ? `<i style="width:${(own / tp.length * 100).toFixed(0)}%"></i>` : ''}</button>`; };
  const pTile = (p, mine) => `<button class="ppk" data-ppack="${esc(p.id)}"${mine ? '' : ` data-g="${PGROUP(p)}" data-s="${p.star ? 1 : 0}" data-o="${ownsPlayer(p.id) ? 1 : 0}" data-n="${esc((p.name + ' ' + p.team + ' ' + (T(p.teamId).nick || '')).toLowerCase())}"${p.star ? '' : ' hidden'}`}>${avatar(p.id, p.teamId)}<span><b>${esc(p.name)}</b><small>${esc(p.pos)} · ${esc(T(p.teamId).abbr || p.team)}</small></span>${ownsPlayer(p.id) ? ownedTag(p.id) : `<em class="price">${coinSVG}${fmtC(PLAYER_COST(p))}</em>`}</button>`;
  return `<section class="turf band"><div class="wrap"><div class="weekhead"><div><h1>Store</h1><p class="sub">Packs cost coins, and coins come from playing. You can own each player once: a better finish upgrades your card, anything else turns into coins.</p></div>
   <div class="wallet"><span>${coinSVG}<b class="n" data-count>${fmtC(coins())}</b></span><small>coins${S.bonus ? ` · ${S.bonus} pack ticket${S.bonus > 1 ? 's' : ''}` : ''}</small></div></div>
   <h2 class="sth">Random packs</h2><p class="sub sts">Any player in the set, from every team.</p>
   <div class="store">${['daily', 'std', 'perf', 'elite'].map(packTile).join('')}</div></div></section>
  <section class="band" id="mypacks"><div class="wrap">
   <h2 class="sth">Your team packs <span class="cost">${coinSVG}${fmtC(PACK.team.cost)}</span></h2><p class="sub sts">3 of the team's players + its own real games. Only teams you own.</p>
   ${myT.length ? `<div class="tgrid">${myT.map(t => tTile(t, true)).join('')}</div>` : `<div class="buyempty"><b>No teams yet.</b><span>Buy a team below to unlock its packs.</span><a class="btn ghost" href="#buyteams" data-jump="buyteams">Buy a team</a></div>`}
   <h2 class="sth">Your player packs <span class="cost">${coinSVG}${fmtC(PACK.player.cost)}</span></h2><p class="sub sts">His card at better odds + 3 of his real games. Only players you own.</p>
   ${myP.length ? `<div class="pgrid">${myP.map(p => pTile(p, true)).join('')}</div>` : `<div class="buyempty"><b>No players yet.</b><span>Sign a player below, or pull one from a random pack.</span><a class="btn ghost" href="#playerpacks" data-jump="playerpacks">Sign a player</a></div>`}
  </div></section>
  <section class="band" id="buyteams"><div class="wrap"><h2 class="sth">Buy a team <span class="cost">${coinSVG}${fmtC(TEAM_COST)}</span></h2><p class="sub sts">Yours for good. Unlocks that team's packs.</p>
   <div class="tgrid">${allT.map(t => tTile(t, false)).join('')}</div></div></section>
  <section class="band" id="playerpacks"><div class="wrap"><h2 class="sth">Sign a player</h2><p class="sub sts">Get his Base card and unlock his packs. League leaders ${fmtC(PLAYER_COST({ star: 1 }))} coins, everyone else ${fmtC(PLAYER_COST({}))}.</p>
   <div class="pfbar"><input id="psrch" type="search" placeholder="Search ${pool.length} players" autocomplete="off" aria-label="Search players in the set"><div class="chips" id="pfc">${[['star', 'Stars'], ['QB', 'QB'], ['RB', 'RB'], ['WR', 'WR/TE'], ['DEF', 'Defense'], ['mine', 'Owned'], ['all', 'All']].map(([k, l], i) => `<button class="chip" data-pf="${k}" aria-pressed="${i === 0}">${l}</button>`).join('')}</div></div>
   <div class="pgrid" id="pgrid">${pool.slice().sort((a, b) => (b.star - a.star) || a.name.localeCompare(b.name)).map(p => pTile(p, false)).join('')}</div>
   <p class="muted" id="pnone" hidden>No players match.</p></div></section>
  <section class="band"><div class="wrap grid3">
   <div class="panel"><h3>Earn coins</h3><table class="mini"><tbody>
    <tr><td class="l">Daily check-in</td><td class="n">${COIN.daily}–${COIN.daily + COIN.streakMax}</td></tr>
    <tr><td class="l">Correct pick</td><td class="n">${COIN.pick}</td></tr>
    <tr><td class="l">Perfect picks week</td><td class="n">${COIN.perfect}</td></tr>
    <tr><td class="l">Weekly draft, per point</td><td class="n">${COIN.draftPerPt}</td></tr>
    <tr><td class="l">Achievements</td><td class="n">100–1,000</td></tr></tbody></table><a class="btn ghost" href="#play" style="width:100%;margin-top:12px">Go play</a></div>
   <div class="panel"><h3>Duplicates</h3><p class="muted" style="margin-top:0">Pull a player you already own and the card converts.</p><table class="mini"><tbody>${RORDER.slice().reverse().map(r => `<tr><td class="l">${RAR[r].name}</td><td class="n">${coinSVG} ${DUPE[r]}</td></tr>`).join('')}</tbody></table><p class="muted" style="font-size:14px">A rarer finish of a player you own upgrades your card and keeps its XP.</p></div>
   <div class="panel"><h3>Leveling</h3><p class="muted" style="margin-top:0">Cards start at 0 XP and only earn from games played after you pull them. Rarity multiplies it: Chrome ×1.25, Gold ×1.5, Black Ice ×2.</p>
   <table class="mini"><tbody>${LV.map((x, i) => `<tr><td class="l">Lv ${i + 1} · ${tierOf(i + 1)}</td><td class="n">${x}</td></tr>`).join('')}</tbody></table></div>
  </div></section>
`;
}

async function collection(sort) {
  if (sort === 'perf') return perfCollection();
  sort = ['level', 'rarity', 'recent'].includes(sort) ? sort : 'level';
  const pool = await getPool().catch(() => []);
  const ids = [...new Set(S.cards.map(c => c.pid))];
  const logs = {};
  await pmap(ids, 6, async id => { logs[id] = await HM.gamelog(id); });
  setTimeout(() => checkAch(), 900);
  S.cards.forEach(c => { XPC[c.uid] = cardXP(c, logs[c.pid]); });
  const list = [...S.cards].sort(sort === 'recent' ? (a, b) => b.at.localeCompare(a.at) : sort === 'rarity' ? (a, b) => RORDER.indexOf(a.rar) - RORDER.indexOf(b.rar) || XPC[b.uid].xp - XPC[a.uid].xp : (a, b) => XPC[b.uid].xp - XPC[a.uid].xp);
  const owned = new Set(S.cards.map(c => c.pid));
  const got = pool.filter(p => owned.has(p.id)).length;
  const best = list.length ? Math.max(...list.map(c => XPC[c.uid].lv)) : 0;
  const wish = pool.filter(p => !owned.has(p.id) && following().includes(p.id));
  return `<section class="turf band"><div class="wrap"><div class="weekhead"><div><h1>Your collection</h1><p class="sub">${S.cards.length} card${S.cards.length === 1 ? '' : 's'} · ${(S.perfs || []).length} performance${(S.perfs || []).length === 1 ? '' : 's'}${best ? ` · Best card: Lv ${best}` : ''}</p></div>
   <a class="btn" href="#packs">Store</a></div>
   <div class="chips" style="margin-bottom:10px"><a class="chip" href="#collection" aria-pressed="true">Players ${S.cards.length}</a><a class="chip" href="#collection-perf" aria-pressed="false">Performances ${(S.perfs || []).length}</a></div>
   ${S.cards.length ? `<div class="chips">${['level', 'rarity', 'recent'].map(k => `<a class="chip" href="#collection-${k}" aria-pressed="${k === sort}">${k === 'level' ? 'Highest level' : k === 'rarity' ? 'Rarity' : 'Newest'}</a>`).join('')}</div>` : ''}</div></section>
  <section class="band"><div class="wrap">${list.length ? `<div class="cards">${list.map(c => cardHTML(c, XPC[c.uid])).join('')}</div>` : `<div class="empty"><p style="font-size:18px;margin-top:0">No cards yet.</p><p>Open today's free packs to start. Your collection is saved in this browser.</p><a class="btn" href="#packs">Get cards</a></div>`}
  ${wish.length ? `<h2 style="margin:40px 0 6px">Wishlist</h2><p class="sub" style="margin-bottom:16px">Players you follow who are in the set and not in your collection yet.</p><div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px">${wish.map(lockHTML).join('')}</div>` : ''}
  </div></section>`;
}

/* ---------- card detail ---------- */
// Real-style card sheet: the card, its packs, boosters to stack, and an action list
const ICO = {
  star: '<svg viewBox="0 0 24 24"><path d="m12 3 2.6 5.6 6.1.6-4.6 4.1 1.3 6L12 16.4 6.6 19.3l1.3-6L3.3 9.2l6.1-.6z" fill="currentColor"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  stats: '<svg viewBox="0 0 24 24"><path d="M5 20V11M12 20V4M19 20v-6" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>',
  coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor"/><path d="M12 7v10M9 9.5h4.5a1.8 1.8 0 0 1 0 3.6h-3a1.8 1.8 0 0 0 0 3.6H15" stroke="#000" stroke-width="1.6" fill="none" opacity=".55"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" fill="currentColor"/><path d="M4 21c.8-4.2 4-6.5 8-6.5s7.2 2.3 8 6.5z" fill="currentColor"/></svg>',
  swap: '<svg viewBox="0 0 24 24"><path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M3 11.5 21 3l-6.5 18-3-7.5z" fill="currentColor"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};
const TORD = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const serialOf = c => { const i = [...S.cards].sort((a, b) => new Date(a.at) - new Date(b.at)).findIndex(x => x.uid === c.uid); return '#' + String(i + 1).padStart(3, '0'); };
async function showCard(uid) {
  const c = S.cards.find(x => x.uid === uid); if (!c) return;
  const log = await HM.gamelog(c.pid).catch(() => null);
  const x = cardXP(c, log); XPC[c.uid] = x;
  const egames = log ? log.games.filter(g => g.res && new Date(g.date).getTime() >= new Date(c.at).getTime()).map(g => ({ g, e: cardEarn(c, log, g) })) : [];
  const boost = stackBoost(c), P = prof(), feat = (P.pins || []).includes(c.uid), tm = T(c.teamId);
  const pulled = new Date(c.at);
  const free = (S.perfs || []).filter(p => !stackedOn(p.uid)).sort((a, b) => (b.pid === c.pid) - (a.pid === c.pid) || b.fp - a.fp);
  const full = (c.stack || []).length >= STACK_MAX;
  const counts = Object.fromEntries(TIERS.map(t => [t.k, free.filter(p => p.tier === t.k).length]));
  const TUP = TIERS.slice().sort((a, b) => TORD.indexOf(a.k) - TORD.indexOf(b.k)); // common → legendary, like Real
  const tabK = TUP.slice().reverse().find(t => counts[t.k])?.k || 'legendary';
  const bTile = p => {
    const m = p.pid === c.pid, xp = HM.r1(Math.max(0, p.fp) * STACK[p.tier].xp * (m ? 2 : 1)), bo = Math.round(STACK[p.tier].boost * (m ? 2 : 1) * 100), t = TIER[p.tier];
    return `<button class="bst2" data-boost="${esc(p.uid)}" data-on="${esc(c.uid)}" data-t="${p.tier}" style="--t1:${t.c1};--t2:${t.c2};--tg:${t.glow}" ${full ? 'disabled' : ''}${p.tier === tabK ? '' : ' hidden'} aria-label="Stack ${esc(t.name)} ${esc(p.name)} week ${esc(p.week)}">${m ? '<i class="x2">×2</i>' : ''}<b>+${bo}%</b><span>+${xp} XP</span><em>${esc(stackTag(p))} · Wk ${esc(p.week)}</em><small>${esc(p.last || p.name.split(' ').slice(-1)[0])}</small></button>`;
  };
  const stacked = x.st;
  const packTile = (kind, own, cost, attr, lbl) => `<button class="cs-pk" ${attr}><span class="pack k-${kind}${own ? '' : ' locked'}">${packArt(kind, kind === 'team' ? c.teamId : c.pid)}${own ? '' : '<span class="lockb"><svg viewBox="0 0 24 24" width="16" height="16"><rect x="5" y="10" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></span>'}</span><b>${lbl}</b><small>${coinSVG}${fmtC(cost)}</small></button>`;
  const ownT = ownsTeam(c.teamId);
  const m = $('#modal');
  m.innerHTML = `<div class="mbox csheet" role="dialog" aria-modal="true" aria-label="${esc(c.name)} card"><button class="x" data-close aria-label="Close">×</button>
   <div class="cs-card">${cardHTML(c, x)}</div>
   <div class="cs-body">
    <div class="cs-title"><h2>${esc(c.name)} ${esc(SEASON)}</h2><p>${serialOf(c)} · ${esc(RAR[c.rar].name)} · ${esc(pulled.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }))} at ${esc(pulled.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</p></div>
    <div class="cs-sec"><div class="cs-packs">${packTile('player', true, PACK.player.cost, `data-ppack="${esc(c.pid)}"`, `${esc(c.last || c.name.split(' ').slice(-1)[0])} pack`)}${packTile('team', ownT, ownT ? PACK.team.cost : TEAM_COST, `data-tpack="${esc(c.teamId)}"`, ownT ? `${esc(tm.nick || tm.abbr)} pack` : `Unlock ${esc(tm.nick || tm.abbr)}`)}</div></div>
    <div class="cs-sec"><div class="cs-tabs" role="tablist">${TUP.map(t => `<button role="tab" data-ttab="${t.k}" class="${t.k === tabK ? 'on' : ''}" style="--tg:${t.glow}">${esc(t.name)}${counts[t.k] ? `<span>${counts[t.k]}</span>` : ''}</button>`).join('')}</div>
     ${free.length ? `<div class="cs-bst">${free.map(bTile).join('')}</div>${counts[tabK] ? '' : ''}` : '<div class="cs-empty">No boosters yet. Every pack has a performance card.</div>'}
     <p class="cs-hint">${full ? `This card is full: ${STACK_MAX} of ${STACK_MAX} stacked.` : `Press a booster to stack it (${(c.stack || []).length}/${STACK_MAX}). Same-player boosters count double. Open packs for more.`}</p>
     ${stacked.length ? `<div class="cs-stacked">${stacked.map(r => `<a class="cs-st" href="#perf-${esc(r.p.pid)}-${esc(r.p.eid)}" style="--t1:${TIER[r.p.tier].c1};--tg:${TIER[r.p.tier].glow}"><em>${esc(TIER[r.p.tier].name)}${r.match ? ' ×2' : ''}</em><b>${esc(stackTag(r.p))}</b><span>${esc(r.p.last || r.p.name)} · Wk ${esc(r.p.week)}</span><small>+${r.xp} XP · +${Math.round(r.boost * 100)}%</small></a>`).join('')}</div>` : ''}
    </div>
    <div class="cs-list">
     <button class="cs-row${feat ? ' on' : ''}" data-pin="${esc(c.uid)}">${feat ? ICO.x : ICO.star}<span>${feat ? 'Remove featured card' : 'Feature on profile'}</span></button>
     <details class="cs-row"><summary>${ICO.stats}<span>Card stats</span><em>Lv ${x.lv} · ${HM.r1(x.xp)} XP</em>${ICO.chev}</summary><div class="cs-more">
      <p><b>${tierOf(x.lv)}</b> · ${x.next ? `${HM.r1(x.next - x.xp)} XP to Lv ${x.lv + 1}` : 'max level'} · ×${x.mult} XP from ${esc(RAR[c.rar].name)}</p>
      ${x.rows.length || x.st.length ? `<table class="ledger"><tbody>${x.rows.map(r => `<tr><td class="l">Wk ${esc(r.g.week)} ${r.g.at === '@' ? '@' : 'vs'} ${esc(r.g.opp)} <span class="muted">${esc(r.g.res)} ${esc(r.g.score)}</span></td><td>${r.fp} pts</td><td><b>+${HM.r1(r.fp * x.mult)}</b></td></tr>`).join('')}${x.st.map(r => `<tr><td class="l">Stacked ${esc(r.p.name)} Wk ${esc(r.p.week)}${r.match ? ' ×2' : ''}</td><td>${r.p.fp} pts</td><td><b>+${r.xp}</b></td></tr>`).join('')}</tbody></table>` : '<p class="muted">XP lands when his next game goes final.</p>'}</div></details>
     <details class="cs-row"><summary>${ICO.coin}<span>Earnings</span><em class="gold">${fmtC(c.earned || 0)}</em>${ICO.chev}</summary><div class="cs-more">
      <p class="muted">Every game he plays after you pulled him pays out. Multiplier now ×${HM.r1(RAR[c.rar].mult * (1 + boost))} (${esc(RAR[c.rar].name)}${boost ? ` + ${Math.round(boost * 100)}% from stacks` : ''}).</p>
      ${egames.length ? `<table class="ledger"><tbody>${egames.slice().reverse().map(({ g, e }) => { const paid = S.earnPaid && S.earnPaid[c.uid + ':' + g.eid]; const amt = typeof paid === 'number' ? paid : e.total; return `<tr><td class="l">Wk ${esc(g.week)} ${g.at === '@' ? '@' : 'vs'} ${esc(g.opp)}<br><span class="muted">${esc(e.items.map(i => i[0]).join(' · '))}</span></td><td class="n"><b style="color:#ffc93c">+${amt}</b>${paid == null ? '<br><span class="muted" style="font-size:12px">pending</span>' : ''}</td></tr>`; }).join('')}</tbody></table>` : '<p class="muted">No games since you pulled him yet.</p>'}</div></details>
     <a class="cs-row" href="#player-${esc(c.pid)}">${ICO.user}<span>Player page</span>${ICO.chev}</a>
     <button class="cs-row" data-compare="${esc(c.pid)}">${ICO.swap}<span>Compare</span>${ICO.chev}</button>
     <button class="cs-row" data-shareimg="${esc(c.uid)}">${ICO.send}<span>Share</span>${ICO.chev}</button>
    </div>
   </div></div>`;
  m.hidden = false;
  requestAnimationFrame(() => $('.cs-tabs .on')?.scrollIntoView({ block: 'nearest', inline: 'center' }));
}

/* ---------- pack opening ---------- */
function roll(odds) { let r = Math.random() * 100; for (const k of ['ice', 'gold', 'chrome']) { r -= odds[k]; if (r < 0) return k; } return 'base'; }
let OPENING = false;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
async function openPack(kind, arg) {
  kind = PACK[kind] ? kind : 'std'; const PK = PACK[kind];
  if (OPENING) return;
  if ((kind === 'team' || kind === 'player') && !arg) return;
  if (kind === 'team' && !ownsTeam(arg)) { teamSheet(arg); return; }
  if (kind === 'player' && !ownsPlayer(arg)) { playerSheet(arg); return; }
  if (kind === 'daily' && !dailyFree()) { toast(`Today's free pack is opened. Next one in ${untilMidnight()}.`); return; }
  if (kind !== 'daily' && !(kind === 'std' && S.bonus) && coins() < PK.cost) { toast(`You need ${fmtC(PK.cost - coins())} more coins. Earn them in Play.`); return; }
  OPENING = true; closeModal();
  try { await openPackInner(kind, PK, arg); } catch (e) { console.error(e); toast("Couldn't open that pack right now. No coins were spent."); } finally { OPENING = false; }
}
async function openPackInner(kind, PK, arg) {
  const pool = await getPool();
  const at = new Date().toISOString();
  const ET = { legendary: 'ice', epic: 'gold', rare: 'chrome', uncommon: 'base', common: 'base' };
  const owns = pf => (S.perfs || []).some(x => x.pid === pf.pid && x.eid === pf.eid);
  // draw n distinct performances from a list; prefer games you don't own yet
  const drawPerfs = (list, n, oddsFor) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const left = list.filter(pf => !out.some(o => o.pid === pf.pid && o.eid === pf.eid)); if (!left.length) break;
      const fresh = left.filter(pf => !owns(pf));
      out.push(rollPerf(fresh.length ? fresh : left, PERF_ODDS[oddsFor(i)]));
    }
    return out;
  };
  let picks, perfs = [], label = PK.name, scopeP = pool, scopeG = null;
  if (kind === 'team') {
    const tp = shuffle(pool.filter(p => p.teamId === arg)); if (!tp.length) { toast('No players from that team are in the set yet.'); return; }
    picks = tp.slice(0, Math.min(3, tp.length));
    scopeP = tp; scopeG = await perfsFor(tp);
    perfs = drawPerfs(scopeG, PK.cards - picks.length, () => PK.perfOdds);
    label = `${T(arg).nick || T(arg).abbr} pack`;
  } else if (kind === 'player') {
    const pl = pool.find(p => p.id === arg); if (!pl) { toast("That player isn't in the card set."); return; }
    picks = [pl];
    scopeP = [pl]; scopeG = await perfOf(pl);
    perfs = drawPerfs(scopeG, PK.cards - 1, i => i === PK.cards - 2 ? 'hot' : 'base');
    label = `${pl.name} pack`;
  } else {
    picks = shuffle(pool).slice(0, PK.cards);
    const PPL = (PK.perf || []).some(Boolean) ? await perfPool().catch(() => []) : [];
    const slots = (PK.perf || []).map((ch, i) => ch && Math.random() < ch ? i : -1).filter(i => i >= 0 && PPL.length);
    perfs = drawPerfs(PPL, slots.length, i => PK.hotLast && i === slots.length - 1 ? 'hot' : PK.perfOdds);
    picks = picks.slice(0, PK.cards - perfs.length);
  }
  const ath = await Promise.all(picks.map(p => HM.athlete(p.id).catch(() => null)));
  const cards = [
    ...picks.map((p, i) => ({ uid: Date.now().toString(36) + i + Math.random().toString(36).slice(2, 6), pid: p.id, name: p.name, last: ath[i]?.last || '', pos: p.pos, teamId: ath[i]?.teamId || p.teamId, team: ath[i]?.team || p.team, jersey: ath[i]?.jersey || '', rar: roll(PK.odds), at })),
    ...perfs.map((pf, i) => ({ ...pf, type: 'perf', uid: 'p' + Date.now().toString(36) + i + Math.random().toString(36).slice(2, 6), got: at, rar: ET[pf.tier] }))
  ];
  if (kind === 'daily') S.dailyPack = today();
  else if (kind === 'std' && S.bonus) S.bonus--;
  else spend(PK.cost, `Opened ${label}`);
  // collection progress before this pack, for the animated bars on the summary
  const progRows = () => {
    const rows = [];
    const hasG = g => (S.perfs || []).some(x => x.pid === g.pid && x.eid === g.eid);
    if (kind === 'player') { const c = S.cards.find(x => x.pid === scopeP[0].id); rows.push({ k: 'card', label: `${scopeP[0].name} card`, have: c ? ORDR.indexOf(c.rar) + 1 : 0, total: 4, txt: c ? RAR[c.rar].name : 'Not owned' }); }
    else rows.push({ k: 'set', label: kind === 'team' ? `${T(arg).nick || T(arg).abbr} player cards` : 'Card set', have: scopeP.filter(p => S.cards.some(c => c.pid === p.id)).length, total: scopeP.length });
    if (scopeG) rows.push({ k: 'games', label: kind === 'team' ? `${T(arg).nick || T(arg).abbr} games` : `${scopeP[0].name} games`, have: scopeG.filter(hasG).length, total: scopeG.length });
    else rows.push({ k: 'perfs', label: 'Performance cards owned', have: (S.perfs || []).length, total: 0 });
    return rows;
  };
  const ORDR = ['base', 'chrome', 'gold', 'ice'];
  const progBefore = progRows();
  // one card per player: a better finish upgrades yours, anything else converts to coins
  const ORD = ['base', 'chrome', 'gold', 'ice'];
  let dupeCoins = 0;
  S.perfs ||= [];
  const outcome = cards.map(c => {
    if (c.type === 'perf') {
      if (S.perfs.some(x => x.pid === c.pid && x.eid === c.eid)) { const v = TIER[c.tier].dupe; dupeCoins += v; return { kind: 'dupe', coins: v }; }
      const { rar, type, ...keep } = c; S.perfs.push(keep); return { kind: 'new' };
    }
    const own = S.cards.find(x => x.pid === c.pid);
    if (!own) { S.cards.push(c); return { kind: 'new' }; }
    if (ORD.indexOf(c.rar) > ORD.indexOf(own.rar)) { const from = own.rar; own.rar = c.rar; c.uid = own.uid; c.at = own.at; return { kind: 'up', from }; }
    dupeCoins += DUPE[c.rar]; return { kind: 'dupe', coins: DUPE[c.rar] };
  });
  save(); updPill();
  const logs = await Promise.all(cards.map(c => HM.gamelog(c.pid).catch(() => null)));
  const N0 = cards.length;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(r => setTimeout(r, RM ? 0 : ms));
  // reveal order: rarest last, so the pack builds up to its best card
  { const rk = c => ORDR.indexOf(c.rar) * 2 + (c.type === 'perf' ? 1 : 0);
    const ix = cards.map((c, i) => i).sort((a, b) => rk(cards[a]) - rk(cards[b]) || a - b);
    const [c2, o2, l2] = [ix.map(i => cards[i]), ix.map(i => outcome[i]), ix.map(i => logs[i])];
    cards.splice(0, N0, ...c2); outcome.splice(0, N0, ...o2); logs.splice(0, N0, ...l2); }
  const ov = $('#ov');
  const N = cards.length, W = Math.round(Math.max(200, Math.min(innerWidth * 0.74, 320, (innerHeight - 300) / 1.4)));
  const RC = { base: '#b9b4ff', chrome: '#4fe3ff', gold: '#ffc23d', ice: '#a46bff' };
  const front = (c, i) => c.type === 'perf' ? perfCardHTML(c, { pulled: 'New' }) : cardHTML(c, cardXP(c, logs[i]));
  const outTxt = oc => oc.kind === 'new' ? '<em class="oc new">New</em>' : oc.kind === 'up' ? `<em class="oc up">Upgraded from ${esc(RAR[oc.from].name)}</em>` : `<em class="oc dupe">Duplicate · ${coinSVG}+${oc.coins}</em>`;
  const what = c => c.type === 'perf' ? `${esc(TIER[c.tier].name)} performance` : `${esc(RAR[c.rar].name)} player card`;
  const nPerf = cards.filter(c => c.type === 'perf').length;
  ov.className = 'ov rv'; ov.style.setProperty('--cw', W + 'px');
  ov.innerHTML = `<div class="rv-wash"></div><div class="rv-top"><span class="rv-lbl">${esc(label)}</span><div class="rv-pips">${cards.map(() => '<i></i>').join('')}</div><button class="rv-skip" id="rvskip">Skip</button></div>
   <div class="rv-hd" id="rvhd"><b>${N} cards inside</b><span>${N - nPerf} player card${N - nPerf === 1 ? '' : 's'}${nPerf ? ` + ${nPerf} performance${nPerf === 1 ? '' : 's'}` : ''}</span></div>
   <div class="rv-stage" id="rvst"><div class="rv-raysw"><div class="rv-rays"></div></div><div class="rv-deck" id="rvdeck">${cards.map((c, i) => `<div class="rv-card r-${c.rar}${c.type === 'perf' ? ' isperf' : ''}" data-i="${i}" style="--fi:${i - (N - 1) / 2}" aria-label="Card ${i + 1} of ${N}"><div class="rv-sh"><div class="rv-in"><div class="rv-back"><i class="rv-bfoil"></i><span class="rv-bmark">${markSVG()}</span><em>${c.type === 'perf' ? 'PERFORMANCE' : 'CLUTCH’R'}</em></div><div class="rv-front">${front(c, i)}</div></div></div></div>`).join('')}</div>
    <div class="rv-pack" id="rvpack"><div class="rv-glow"></div><div class="rv-body"><div class="pk-art k-${kind}">${packArt(kind, arg)}</div></div><div class="rv-strip"><div class="pk-art k-${kind}">${packArt(kind, arg)}</div></div><svg class="rv-cut" viewBox="0 0 100 4" preserveAspectRatio="none"><polyline id="rvcut" points="${Array.from({ length: 21 }, (_, k) => `${k * 5},${k % 2 ? 0.6 : 3.4}`).join(' ')}"/></svg><i class="rv-spark" id="rvspark"></i><div class="rv-finger" aria-hidden="true"></div></div></div>
   <div class="rv-res" id="rvres" aria-live="polite"></div>
   <div class="rv-foot"><p class="rv-hint" id="rvhint">Swipe across the top to tear it open</p><button class="btn rv-act" id="rvact">Tear it open</button></div><canvas id="fx"></canvas>`;
  ov.hidden = false; document.documentElement.classList.add('rv-lock');
  const pack = $('#rvpack'), strip = $('.rv-strip', ov), cut = $('#rvcut'), spark = $('#rvspark'), deck = $('#rvdeck'), act = $('#rvact'), hint = $('#rvhint');
  const els = $$('.rv-card', ov), pips = $$('.rv-pips i', ov);
  let phase = 'pack', cur = 0, busy = false;

  /* ---- phase 1: tear the pack (drag along the top; tap or button tears it automatically) ---- */
  const CUTL = (() => { try { return cut.getTotalLength() || 100; } catch (e) { return 100; } })(); // real length: Safari ignores pathLength for dashes
  cut.style.strokeDasharray = String(CUTL);
  const setTear = k => {
    k = Math.max(0, Math.min(1, k));
    cut.style.strokeDashoffset = String(CUTL * (1 - k));
    strip.style.transform = `translate(${k * 4}px,${-k * 10}px) rotate(${-k * 5}deg)`;
    pack.style.setProperty('--tk', k.toFixed(3));
    spark.style.left = (k * 100) + '%'; spark.style.opacity = k > 0 && k < 1 ? 1 : 0;
  };
  setTear(0);
  const torn = new Promise(done => {
    let x0 = null, dir = 0, k = 0, finished = false;
    const finish = () => { if (finished) return; finished = true; done(); };
    const auto = () => { if (finished || x0 !== null) return; const t0 = performance.now(); (function run(t) { const q = Math.min(1, (t - t0) / (RM ? 1 : 420)); setTear(q * q * (3 - 2 * q)); if (q < 1) requestAnimationFrame(run); else finish(); })(t0); };
    pack.addEventListener('pointerdown', e => { if (finished) return; x0 = e.clientX; dir = 0; pack.setPointerCapture?.(e.pointerId); pack.classList.add('drag'); });
    pack.addEventListener('pointermove', e => {
      if (x0 === null || finished) return;
      const dx = e.clientX - x0; if (!dir && Math.abs(dx) > 6) dir = Math.sign(dx);
      if (!dir) return;
      const nk = Math.max(k, (dx * dir) / (pack.offsetWidth * .85));
      if (Math.floor(nk * 8) > Math.floor(k * 8)) buzz(6);
      k = nk; setTear(k); if (k >= 1) finish();
    });
    const up = () => { if (x0 === null || finished) return; pack.classList.remove('drag'); const moved = dir !== 0; x0 = null; if (k > .55 || !moved) { if (moved) { const s0 = k, t0 = performance.now(); (function run(t) { const q = Math.min(1, (t - t0) / 180); setTear(s0 + (1 - s0) * q); if (q < 1) requestAnimationFrame(run); else finish(); })(t0); } else auto(); } else { k = 0; setTear(0); } };
    pack.addEventListener('pointerup', up); pack.addEventListener('pointercancel', up);
    act.onclick = auto;
  });
  await torn;
  phase = 'opening'; buzz([18, 40, 26]); hint.textContent = ''; act.hidden = true; $('#rvhd').classList.add('out');
  const best = cards.reduce((m, c) => ORDR.indexOf(c.rar) > ORDR.indexOf(m.rar) ? c : m, cards[0]);
  ov.style.setProperty('--rc', RC[best.rar]);
  ov.classList.add('torn');                                    // strip flies, rays + flash burst from the opening
  await wait(240); ov.classList.add('rise');                  // cards rise out of the top of the pack
  await wait(640); ov.classList.add('drop');                  // the pack falls away below
  await wait(420); ov.classList.add('fan'); pack.remove();    // the deck grows and fans out
  await wait(560); ov.classList.remove('fan'); ov.classList.add('deck');
  await wait(300);
  phase = 'deck';

  /* ---- phase 2: the deck — tap to flip, swipe to send it away ---- */
  const place = () => els.forEach((el, i) => {
    const k = i - cur; if (k < 0) { el.classList.remove('top'); el.style.pointerEvents = 'none'; return; }
    el.style.zIndex = String(N - k);
    el.style.transform = `translate3d(0,${k * 12}px,0) scale(${1 - k * .05})`;
    el.style.opacity = k > 3 ? 0 : 1;
    el.classList.toggle('top', k === 0);
  });
  const pip = () => pips.forEach((p, i) => p.className = i < cur ? 'done' : i === cur ? 'on' : '');
  const say = () => {
    const el = els[cur], open = el.classList.contains('open');
    hint.textContent = open ? (cur < N - 1 ? 'Swipe it away for the next card' : 'Swipe it away for your results') : `Card ${cur + 1} of ${N} · tap to flip`;
    act.hidden = false; act.textContent = open ? (cur < N - 1 ? 'Next card' : 'See results') : 'Flip';
  };
  place(); pip(); say();
  const flip = async el => {
    if (busy || el.classList.contains('open')) return; busy = true;
    const i = +el.dataset.i, c = cards[i], oc = outcome[i], big = c.rar === 'gold' || c.rar === 'ice';
    ov.style.setProperty('--rc', RC[c.rar]);
    if (c.rar !== 'base') { el.classList.add('charge', 'ch-' + c.rar); ov.classList.add('charging'); buzz(big ? [10, 30, 10, 30, 10] : 10); await wait(big ? 900 : 420); }
    el.classList.remove('charge'); ov.classList.remove('charging');
    el.classList.add('open'); buzz(c.rar === 'base' ? 10 : [24, 30, 40]);
    await wait(320);
    if (c.rar !== 'base') { ov.classList.add('lit', 'lit-' + c.rar); confetti(el, c.rar); if (c.rar === 'ice') { ov.classList.add('flash'); setTimeout(() => ov.classList.remove('flash'), 500); } }
    $('#rvres').innerHTML = `<span class="rv-r r-${c.rar}">${what(c)}</span><b>${esc(c.name)}${c.type === 'perf' ? ` <small>Wk ${esc(c.week)} ${esc(c.ha)} ${esc(c.opp)} · ${esc(c.fp)} pts</small>` : ''}</b>${outTxt(oc)}`;
    $('#rvres').classList.add('in');
    setTimeout(() => el.classList.add('settled'), RM ? 0 : 820); // leave 3D once flipped: Safari clips rounded corners properly again
    busy = false; say();
  };
  const fling = async (el, dir = 1, vy = 0) => {
    if (busy) return; busy = true;
    ov.classList.remove('lit', 'lit-chrome', 'lit-gold', 'lit-ice'); $('#rvres').classList.remove('in');
    el.style.transition = 'transform .38s cubic-bezier(.3,.6,.2,1), opacity .38s';
    el.style.transform = `translate3d(${dir * innerWidth * 1.15}px,${vy * 120}px,0) rotate(${dir * 28}deg)`; el.style.opacity = 0;
    buzz(6);
    await wait(260); cur++; pip();
    if (cur >= N) { busy = false; summary(); return; }
    place(); busy = false; say();
  };
  // drag the top card: follows the finger; flick or pull far enough to send it; otherwise it springs back
  let drag = null;
  deck.addEventListener('pointerdown', e => {
    const el = e.target.closest('.rv-card.top'); if (!el || busy || phase !== 'deck') return;
    drag = { el, x: e.clientX, y: e.clientY, t: performance.now(), dx: 0, dy: 0, vx: 0, lx: e.clientX, lt: performance.now() };
    el.setPointerCapture?.(e.pointerId); el.style.transition = 'none';
  });
  deck.addEventListener('pointermove', e => {
    if (!drag) return; const d = drag, now = performance.now();
    d.dx = e.clientX - d.x; d.dy = e.clientY - d.y; d.vx = (e.clientX - d.lx) / Math.max(1, now - d.lt); d.lx = e.clientX; d.lt = now;
    const open = d.el.classList.contains('open'), damp = open ? 1 : .35;
    d.el.style.transform = `translate3d(${d.dx * damp}px,${d.dy * .25 * damp}px,0) rotate(${d.dx * damp / 16}deg)`;
  });
  const release = () => {
    if (!drag) return; const d = drag; drag = null;
    const open = d.el.classList.contains('open'), far = Math.abs(d.dx) > W * .3 || Math.abs(d.vx) > .55, tap = Math.abs(d.dx) < 8 && Math.abs(d.dy) < 8;
    d.el.style.transition = 'transform .5s cubic-bezier(.2,1.5,.4,1)';
    if (tap) { place(); open ? fling(d.el, 1) : flip(d.el); return; }
    if (open && far) { fling(d.el, Math.sign(d.dx || 1), d.dy / 200); return; }
    place(); if (!open && far) flip(d.el);
  };
  deck.addEventListener('pointerup', release); deck.addEventListener('pointercancel', release);
  act.onclick = () => { if (phase !== 'deck' || busy) return; const el = els[cur]; el.style.transition = ''; el.classList.contains('open') ? fling(el, 1) : flip(el); };
  ov.onkeydown = e => { if (phase === 'deck' && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) { e.preventDefault(); act.click(); } };

  /* ---- phase 3: summary with animated collection progress ---- */
  let paid = false;
  const finish = () => { ov.hidden = true; ov.innerHTML = ''; ov.className = 'ov'; document.documentElement.classList.remove('rv-lock'); route(true); fillXP(S.cards).then(() => checkAch()); };
  function summary() {
    if (phase === 'sum') return; phase = 'sum';
    if (dupeCoins && !paid) { paid = true; earn(dupeCoins, `Duplicates from ${label}`); }
    const after = progRows();
    const nNew = outcome.filter(o => o.kind === 'new').length, nUp = outcome.filter(o => o.kind === 'up').length;
    const again = kind !== 'daily' && (kind === 'std' && S.bonus || coins() >= PK.cost);
    ov.classList.remove('lit', 'charging', 'deck', 'torn', 'rise', 'drop'); ov.classList.add('sum');
    pips.forEach(p => p.className = 'done');
    $('#rvskip').hidden = true; $('#rvhd').remove(); $('#rvst').remove(); $('#rvres').remove(); $('.rv-foot', ov).remove();
    ov.insertAdjacentHTML('beforeend', `<div class="rv-sum"><h2>Pack complete</h2>
      <div class="rv-chips">${nNew ? `<span>${nNew} new</span>` : ''}${nUp ? `<span>${nUp} upgraded</span>` : ''}${dupeCoins ? `<span class="c">${coinSVG}+${fmtC(dupeCoins)} from duplicates</span>` : ''}</div>
      <div class="rv-grid">${cards.map((c, i) => `<div class="rv-g" style="--i:${i}">${front(c, i)}${outTxt(outcome[i])}</div>`).join('')}</div>
      <div class="rv-prog"><h3>Collection progress</h3>${after.map((r, i) => { const b = progBefore[i]; const tot = r.total || Math.max(r.have, 1); return `<div class="rv-pr"><div><b>${esc(r.label)}</b><span>${r.txt ? esc(r.txt) : r.total ? `${r.have} / ${r.total}` : r.have}${r.have > b.have && r.k !== 'card' ? ` <em>+${r.have - b.have}</em>` : r.k === 'card' && r.have > b.have ? ' <em>up</em>' : ''}</span></div><i class="bar"><i class="was" style="width:${(b.have / tot * 100).toFixed(1)}%"></i><i class="now" style="--w:${(r.have / tot * 100).toFixed(1)}%"></i></i></div>`; }).join('')}</div>
      ${nPerf ? '<p class="rv-tip">Stack performance cards onto player cards from a card’s details for bonus XP and coins.</p>' : ''}
      <div class="rv-btns">${again ? `<button class="btn" id="rvagain">${coinSVG}Open another${kind === 'std' && S.bonus ? '' : ` · ${fmtC(PK.cost)}`}</button>` : ''}<button class="btn ${again ? 'ghost' : ''}" id="rvdone">Done</button></div></div>`);
    $('#rvdone').onclick = finish;
    const ag = $('#rvagain'); if (ag) ag.onclick = () => { finish(); setTimeout(() => openPack(kind, arg), 60); };
    requestAnimationFrame(() => ov.classList.add('sum-in'));
  }
  $('#rvskip').onclick = () => { if (phase === 'pack' || phase === 'opening') return; summary(); };
}

/* ---------- confetti ---------- */
function confetti(from, rar) {
  const cv = $('#fx'); if (!cv || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dpr = devicePixelRatio || 1; cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
  const r = from.getBoundingClientRect(), ox = r.left + r.width / 2, oy = r.top + r.height / 2;
  const pal = rar === 'gold' ? ['#ffe18a', '#fff6cf', '#c8921f', '#f7c600'] : rar === 'ice' ? ['#7cf6ff', '#b07cff', '#ff7ccf', '#ffe27c', '#7cffb0', '#fff'] : ['#ffffff', '#dfe6ec', '#aab4bd'];
  const n = rar === 'ice' ? 160 : rar === 'gold' ? 110 : 50;
  const ps = Array.from({ length: n }, () => { const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * (rar === 'chrome' ? 6 : 10); return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, w: 4 + Math.random() * 6, h: 3 + Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: pal[Math.floor(Math.random() * pal.length)], life: 1 }; });
  const t0 = performance.now();
  (function tick(t) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const k = (t - t0) / 1800;
    ps.forEach(p => { p.vy += .28; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.globalAlpha = Math.max(0, 1 - k); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); ctx.restore(); });
    if (k < 1) requestAnimationFrame(tick); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(t0);
}

/* ---------- motion helpers ---------- */
function countUp(el) {
  const node = [...el.childNodes].find(n => n.nodeType === 3 && /\d/.test(n.textContent)); if (!node) return;
  const raw = node.textContent.trim(), target = parseFloat(raw.replace(/,/g, '')); if (!isFinite(target)) return;
  const dec = (raw.split('.')[1] || '').length, comma = raw.includes(','), t0 = performance.now(), dur = 900;
  const fmt = v => comma ? v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : v.toFixed(dec);
  (function step(t) { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); node.textContent = fmt(target * e); if (k < 1) requestAnimationFrame(step); else node.textContent = raw; })(t0);
}
function enhance(quiet) {
  view.classList.toggle('quiet', !!quiet);
  ['.cards', '.rowcards', '.hot', '.strip'].forEach(sel => $$(sel, view).forEach(p => [...p.children].forEach((ch, i) => ch.style.setProperty('--i', i))));
  $$('.hot', view).forEach(h => $$('.bar i', h).forEach((b, i) => b.style.setProperty('--i', i)));
  if (quiet || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  $$('.hot .pts, .stat b, [data-count]', view).forEach(countUp);
  // cards deal in; separate from their CSS foil/idle animations so both run
  // cards deal in: transform/opacity only, first screenful only, short
  $$('.cards, .rowcards, .featgrid', view).forEach(p => [...p.children].slice(0, 6).forEach((ch, i) => ch.animate(
    [{ opacity: 0, transform: 'translate3d(0,24px,0) scale(.96)' }, { opacity: 1, transform: 'none' }],
    { duration: 420, delay: 40 + i * 45, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' })));
}

/* ---------- router ---------- */
const ROUTES = [
  [/^(home)?$/, home], [/^scores(?:-w(\d+)(?:-t(\d))?)?$/, scores], [/^game-(\d+)$/, game], [/^leaders(?:-(\w+))?$/, leaders],
  [/^standings(?:-(afc|nfc))?$/, standings], [/^teams$/, teamsView], [/^team-(\d+)$/, team], [/^player-(\d+)$/, player],
  [/^packs$/, packs], [/^play$/, play], [/^perf-(\d+)-(\d+)$/, perf], [/^compare-(\d+)(?:-(\d+))?$/, compare], [/^draft$/, draft], [/^profile$/, profile], [/^collection(?:-(\w+))?$/, collection]
];
const TAB = { home: '', scores: 'scores', game: 'scores', leaders: 'leaders', standings: 'standings', teams: 'teams', team: 'teams', player: 'none', packs: 'packs', draft: 'play', play: 'play', perf: 'none', compare: 'none', collection: 'collection', profile: 'profile' };
let seq = 0, lastHash = null;
/* private test link: #grant-<code> loads test coins into this browser once (only the code's hash ships) */
const GRANT_H = 'c7e37dd0718aa8f867b708e9be70da22b1aa7afac1760ff51e12ac477d2d7ff2', GRANT_AMT = 100000;
async function checkGrant() {
  const m = location.hash.match(/^#grant-([A-Za-z0-9]+)$/); if (!m || !crypto.subtle) return false;
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(m[1]));
  const hex = [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
  history.replaceState(null, '', location.pathname + location.search + '#home');
  if (hex !== GRANT_H) return true;
  if (S.granted) { toast('Test coins were already added on this device'); return true; }
  S.granted = Date.now(); earn(GRANT_AMT, 'Test coins');
  toast(`+${fmtC(GRANT_AMT)} test coins added`); return true;
}
async function route(quiet) {
  if (!quiet) $('.top')?.classList.remove('hide');
  if (/^#grant-/.test(location.hash) && await checkGrant()) return route(quiet);
  const h = decodeURIComponent(location.hash.slice(1));
  const my = ++seq;
  let fn = home, args = [];
  for (const [re, f] of ROUTES) { const m = h.match(re); if (m) { fn = f; args = m.slice(1); break; } }
  const name = (h.split('-')[0] || 'home');
  $$('.tabs a, .dock a').forEach(a => a.toggleAttribute('aria-current', a.dataset.tab === (TAB[name] ?? '')));
  const fresh = h !== lastHash; lastHash = h;
  let skT = null;
  if (!quiet) { skT = setTimeout(() => { if (my === seq) view.innerHTML = sk(); }, 140); prog(1); }
  LIVE = false;
  try {
    if (!TEAM_LIST.length) { TEAM_LIST = await HM.teams(); TEAM_LIST.forEach(t => { TEAMS[t.id] = t; }); }
    const html = await fn(...args);
    if (my !== seq) return;
    clearTimeout(skT);
    const y = scrollY;
    const swap = () => { view.innerHTML = html; if (!quiet && fresh) scrollTo(0, 0); prog(0); enhance(quiet); if (quiet) scrollTo(0, y); };
    if (!quiet && fresh && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const vt = document.startViewTransition(swap); vt.ready.catch(() => {}); vt.finished.catch(() => {}); await vt.updateCallbackDone.catch(() => {}); } else swap();
    document.title = (fn === home ? 'CLUTCH\u2019R — NFL stats & cards' : `${($('h1', view)?.textContent || 'CLUTCH\u2019R').trim()} — CLUTCH\u2019R`);
    if (fn === game) HM.summary(args[0]).then(drawWP).catch(() => {});
    if (fn === compare && args[1]) drawCompare(args[0], args[1]);
    if (fn === player) { const a = await HM.athlete(args[0]).catch(() => null); PTEAM = a?.teamId; drawFP(args[0]); }
    if (fn === standings) fixStandGrid();
    const on = $('#wkchips [aria-pressed=true]'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
  } catch (e) {
    if (my !== seq) return;
    clearTimeout(skT);
    prog(0);
    view.innerHTML = e instanceof HM.NotInPreview
      ? `<div class="wrap band"><div class="empty"><p style="font-size:18px;margin-top:0">This page loads live on the published site.</p><p>The preview carries real data for the current scores, the last four weeks of box scores, standings, leaders, all 32 teams and the top players.</p><a class="btn" href="#home">Back to home</a></div></div>`
      : `<div class="wrap band"><div class="empty"><p style="font-size:18px;margin-top:0">Couldn't reach the stats feed.</p><button class="btn" data-retry>Try again</button></div></div>`;
  }
}

function prog(on) {
  const b = $('#prog'); if (!b) return;
  if (on) { b.className = ''; void b.offsetWidth; b.className = 'run'; } else { b.className = 'done'; }
}
/* ---------- performance: animate only what's on screen ---------- */
const IO = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('inview', e.isIntersecting)), { rootMargin: '80px' }) : null;
function watchCards(root) { (root.querySelectorAll ? root.querySelectorAll('.card, .pcard') : []).forEach(el => { if (!el.__io) { el.__io = 1; IO ? IO.observe(el) : el.classList.add('inview'); } }); }
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches && n.matches('.card, .pcard')) watchCards(n.parentNode || document); else watchCards(n); } }))).observe(document.body, { childList: true, subtree: true });
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
/* ---------- events ---------- */
function filterPlayers() {
  const f = $('#pfc .chip[aria-pressed=true]')?.dataset.pf || 'star', q = ($('#psrch')?.value || '').trim().toLowerCase();
  let n = 0;
  $$('#pgrid .ppk').forEach(b => {
    const ok = q ? b.dataset.n.includes(q) : f === 'all' || (f === 'star' ? b.dataset.s === '1' : f === 'mine' ? b.dataset.o === '1' : b.dataset.g === f);
    b.hidden = !ok; if (ok) n++;
  });
  const none = $('#pnone'); if (none) none.hidden = n > 0;
}
document.addEventListener('input', e => { if (e.target.id === 'psrch') filterPlayers(); });
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.classList.add('gone'); }, true);
// header: solid once scrolled, slides away while scrolling down, back on any scroll up (one rAF per frame max)
let lastY = scrollY, scRaf = 0;
const topEl = $('.top');
addEventListener('scroll', () => {
  if (scRaf) return;
  scRaf = requestAnimationFrame(() => {
    scRaf = 0; const y = Math.max(0, scrollY), d = y - lastY;
    topEl.classList.toggle('scrolled', y > 8);
    if (d > 6 && y > 140) topEl.classList.add('hide'); else if (d < -6 || y < 60) topEl.classList.remove('hide');
    if (Math.abs(d) > 6) lastY = y;
  });
}, { passive: true });
document.addEventListener('click', e => {
  const t = e.target;
  const bt = t.closest('[data-buyteam]'); if (bt && !bt.disabled) { buyTeam(bt.dataset.buyteam); return; }
  const bp = t.closest('[data-buyplayer]'); if (bp && !bp.disabled) { buyPlayer(bp.dataset.buyplayer); return; }
  const jp = t.closest('[data-jump]'); if (jp) { e.preventDefault(); document.getElementById(jp.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const tpk = t.closest('[data-tpack]'); if (tpk) { teamSheet(tpk.dataset.tpack); return; }
  const ppk = t.closest('[data-ppack]'); if (ppk) { playerSheet(ppk.dataset.ppack); return; }
  const pf = t.closest('[data-pf]'); if (pf) { $$('#pfc .chip').forEach(c => c.setAttribute('aria-pressed', c === pf)); filterPlayers(); return; }
  const open = t.closest('[data-open]'); if (open && !open.disabled) { e.preventDefault(); openPack(open.dataset.open || 'daily', open.dataset.arg); return; }
  if (t.closest('[data-claim]')) { claimDaily(); return; }
  const pk = t.closest('[data-pick-g]');
  if (pk && !pk.disabled) { setPick(pk.dataset.pickG, pk.dataset.pickT, pk.dataset.wk); $$(`[data-pick-g="${pk.dataset.pickG}"]`).forEach(b => b.classList.toggle('on', b === pk)); const v = pk.parentElement.querySelector('.pv'); if (v) v.innerHTML = `<span class="pk">Picked ${esc(T(pk.dataset.pickT).abbr)}</span>`; return; }
  if (t.closest('[data-retry]')) { route(); return; }
  const day = t.closest('[data-day]'); if (day) { HOME_DAY = day.dataset.day; route(true); return; }
  const pick = t.closest('[data-pick]');
  if (pick) { const L = lineup(pick.dataset.k); L[+pick.dataset.i] = pick.dataset.pick || null; save(); $('#modal').hidden = true; route(true); return; }
  const slot = t.closest('[data-slot]'); if (slot) { pickSlot(slot.dataset.wk, +slot.dataset.slot); return; }
  if (t.closest('[data-close]') || t.id === 'modal') { closeModal(); return; }
  if (t.closest('[data-edit]')) { openEdit(); return; }
  if (t.closest('[data-search]')) { e.preventDefault(); openSearch(); return; }
  const sp = t.closest('[data-spick]'); if (sp) { const fn = SPICK; closeSearch(); if (fn) fn(sp.dataset.spick); return; }
  const fo = t.closest('[data-follow]'); if (fo) { const L = following(), id = fo.dataset.follow, i = L.indexOf(id); if (i >= 0) L.splice(i, 1); else L.push(id); save(); fo.classList.toggle('on', i < 0); fo.textContent = i < 0 ? 'Following' : 'Follow'; toast(i < 0 ? 'Following — his games show on Home' : 'Unfollowed'); return; }
  const cp = t.closest('[data-compare]'); if (cp) { const a1 = cp.dataset.compare; openSearch(id => { if (id !== a1) location.hash = `compare-${a1}-${id}`; }, 'Compare with…'); return; }
  const ps = t.closest('[data-pstat]'); if (ps) { PSTAT = ps.dataset.pstat; $$('[data-pstat]').forEach(b => b.setAttribute('aria-pressed', b === ps)); $$('[data-ps]').forEach(g => { g.hidden = g.dataset.ps !== PSTAT; }); return; }
  const shp = t.closest('[data-shareperf]'); if (shp) { const [a, b] = shp.dataset.shareperf.split('|'); perfRecap(a, b); return; }
  if (t.closest('[data-sclose]') || t.id === 'sv') { closeSearch(); return; }
  const stb = t.closest('[data-stack]'); if (stb) { stackPicker(stb.dataset.stack); return; }
  const bst = t.closest('[data-boost]'); if (bst && !bst.disabled) { applyBooster(bst); return; }
  const tt = t.closest('[data-ttab]'); if (tt) { const k = tt.dataset.ttab; $$('[data-ttab]').forEach(b => b.classList.toggle('on', b === tt)); $$('.bst,.bst2').forEach(b => { b.hidden = k !== 'all' && b.dataset.t !== k; }); return; }
  const gp = t.closest('[data-go-p]'); if (gp) { location.hash = 'player-' + gp.dataset.goP; return; }
  const spk = t.closest('[data-stackpick]');
  if (spk) { const c = S.cards.find(x => x.uid === spk.dataset.on), p = (S.perfs || []).find(x => x.uid === spk.dataset.stackpick);
    if (c && p && !stackedOn(p.uid) && (c.stack || []).length < STACK_MAX) { (c.stack ||= []).push(p.uid); save(); toast(`Stacked ${TIER[p.tier].name} ${p.name} Wk ${p.week} on ${c.last || c.name}`); fillXP(S.cards).then(() => checkAch()); showCard(c.uid); route(true); } return; }
  const si = t.closest('[data-shareimg]'); if (si) { const c = S.cards.find(x => x.uid === si.dataset.shareimg); if (c) shareImage(c); return; }
  if (t.closest('[data-share]')) { shareProfile(); return; }
  if (t.closest('[data-manage]')) { manageFeatured(); return; }
  const shf = t.closest('[data-shfmt]'); if (shf && SHARE) { SHARE.fmt = shf.dataset.shfmt; $$('[data-shfmt]').forEach(b => b.classList.toggle('on', b === shf)); drawShare(); return; }
  const sha = t.closest('[data-sh]'); if (sha) { shareAction(sha.dataset.sh); return; }
  const pin = t.closest('[data-pin]');
  if (pin) { const P = prof(); P.pins ||= []; const u = pin.dataset.pin; const i = P.pins.indexOf(u); if (i >= 0) P.pins.splice(i, 1); else { if (P.pins.length >= 6) { toast('You can feature up to 6 cards. Remove one first.'); return; } P.pins.push(u); } save(); topPill(P.pins.includes(u) ? 'Featured on your profile' : 'Removed from profile'); if ($('.csheet')) showCard(u); if ($('.mgr')) manageFeatured(); if (location.hash === '#profile') route(true); return; }
  const bx = t.closest('[data-box]');
  if (bx) { $$('[data-box]').forEach(b => b.setAttribute('aria-pressed', b === bx)); $$('[data-boxp]').forEach(p => { p.hidden = p.dataset.boxp !== bx.dataset.box; }); return; }
  const pcd = t.closest('.pcard[data-puid]'); if (pcd && pcd.dataset.puid && !t.closest('#ov')) { const p = (S.perfs || []).find(x => x.uid === pcd.dataset.puid); if (p) location.hash = `perf-${p.pid}-${p.eid}`; return; }
  const card = t.closest('.card[data-uid]');
  if (card && card.dataset.uid && !t.closest('#ov') && !t.closest('.mbox')) { showCard(card.dataset.uid); return; }
  const row = t.closest('tr[data-go]');
  if (row && !t.closest('a')) location.hash = row.dataset.go;
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeModal(); closeSearch(); }
  if (e.key === '/' && !e.target.closest('input,textarea,select')) { e.preventDefault(); openSearch(); }
  if (e.key === 'Enter' && e.target.matches('.card[data-uid]')) showCard(e.target.dataset.uid);
});
let tilted = null;
function untilt(c) { if (!c) return; c.classList.remove('active'); c.classList.add('idle'); ['--rx', '--ry', '--mx', '--my', '--px', '--py'].forEach(k => c.style.removeProperty(k)); }
document.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  const c = e.target.closest?.('.card:not(.lock), .pcard');
  if (tilted && tilted !== c) untilt(tilted);
  tilted = c; if (!c) return;
  const r = c.getBoundingClientRect(), x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
  c.classList.add('active'); c.classList.remove('idle');
  c.style.setProperty('--ry', ((x - .5) * 22).toFixed(1) + 'deg'); c.style.setProperty('--rx', (-(y - .5) * 22).toFixed(1) + 'deg');
  c.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); c.style.setProperty('--my', (y * 100).toFixed(1) + '%');
  c.style.setProperty('--px', ((x - .5) * 2).toFixed(2)); c.style.setProperty('--py', ((y - .5) * 2).toFixed(2));
});
document.addEventListener('pointerleave', () => { untilt(tilted); tilted = null; });
// phones: drag a card to tilt it
document.addEventListener('touchmove', e => {
  const c = e.target.closest?.('.card:not(.lock), .pcard'); if (!c || !c.closest('.mbox, .ownp')) return;
  const t = e.touches[0], r = c.getBoundingClientRect(), x = Math.min(1, Math.max(0, (t.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (t.clientY - r.top) / r.height));
  e.preventDefault(); c.classList.add('active'); c.classList.remove('idle');
  c.style.setProperty('--ry', ((x - .5) * 26).toFixed(1) + 'deg'); c.style.setProperty('--rx', (-(y - .5) * 26).toFixed(1) + 'deg');
  c.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); c.style.setProperty('--my', (y * 100).toFixed(1) + '%');
  c.style.setProperty('--px', ((x - .5) * 2).toFixed(2)); c.style.setProperty('--py', ((y - .5) * 2).toFixed(2));
}, { passive: false });
document.addEventListener('touchend', e => { const c = e.target.closest?.('.card'); if (c) setTimeout(() => untilt(c), 200); });
let toastT;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2600); }
addEventListener('hashchange', () => { closeModal(); closeSearch(); route(); });
if (!PREVIEW) setInterval(() => { if (LIVE && document.visibilityState === 'visible' && $('#ov').hidden && $('#modal').hidden) route(true); }, 30000);
if (PREVIEW && window.SNAP.__meta) {
  const b = $('#prevbar'); b.hidden = false;
  b.textContent = `Preview with real ESPN data captured ${new Date(window.SNAP.__meta.at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. The live site refreshes on its own.`;
}
applyAccent();
try { if (!sessionStorage.getItem('clutchr.splash') && !matchMedia('(prefers-reduced-motion: reduce)').matches) { sessionStorage.setItem('clutchr.splash', '1'); const sp = document.createElement('div'); sp.className = 'splash'; sp.innerHTML = `<div class="sp-in"><span class="mark">${$('.mark').innerHTML}</span><b>CLUTCH<i>&rsquo;</i>R</b></div>`; document.body.appendChild(sp); setTimeout(() => sp.classList.add('out'), 1100); setTimeout(() => sp.remove(), 1700); } } catch (e) {}
if (S.coins == null) { S.coins = 0; earn(COIN.welcome, 'Welcome bonus', true); }
updMe();
updPill();
route();
setTimeout(() => settle().then(() => updPill()).catch(() => {}), 1500);
}
