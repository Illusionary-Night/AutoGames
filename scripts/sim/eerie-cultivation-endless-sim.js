// 飧仚 無盡模式（設計中）模擬。用法：node scripts/sim/eerie-cultivation-endless-sim.js [通關盤面數]
// 先用 v37 引擎打 18 個月，再從通關盤面接下去；無盡的規則（劈球、斷脈、重修、收成、題目）全部掛在引擎外面，不改遊戲。
// 只跑淺修、不含異事。機器人比熟手弱，存活輪數看相對差距，不要當成玩家會有的數字。
const E = require('../../games/eerie-cultivation/v37/engine.js');
const ENTRANTS = +process.argv[2] || 40, MAXK = 12, CYCLE = 6;

function actions(s) {
  if (s.event) return [{ type: 'event', pick: 'a' }, { type: 'event', pick: 'b' }];
  const list = [{ type: 'rest' }], offers = E.offers(s);
  s.cells.forEach((o, cell) => {
    if (E.isOrgan(o)) list.push({ type: 'cut', cell }, { type: 'rest', sleep: cell });
    else if (!o) offers.forEach((id, offer) => {
      if (offer === s.gorged) return;
      list.push({ type: 'eat', offer, cell });
      if (s.gorged === null) list.push({ type: 'gorge', offer, cell });
    });
  });
  return list;
}
let GOAL = {};   // 無盡裡下一劫的題目：機器人要知道才會去準備
function score(s, a, depth) {
  let t = E.step(s, a);
  if (a.type === 'gorge' || a.type === 'event') t = t.over ? t : E.step(t, { type: 'wait' });
  for (let d = 0; d < depth && !t.over; d++) t = E.step(t, { type: 'wait' });
  if (t.over && !t.over.win) return -1e6 + t.power;
  const nm = E.nextTrial(t.month, t.trials), kind = t.trials[nm], h = t.human;
  let v = t.power - (h < 6 ? (6 - h) ** 2 * 4 : 0) + h * 2 - (t.need[nm] - s.need[nm] || 0);
  if (kind === 'host') v += Math.min(6, t.cells.filter(E.isOrgan).length) * 6;
  if (GOAL.kind === 'host') v += Math.min(GOAL.n, t.cells.filter(E.isOrgan).length) * 15;
  if (GOAL.kind === 'bond') v += Math.min(GOAL.n, E.bound(t.cells)) * 80 + E.pairs(t.cells).filter(p => E.BOUND.includes(p[2])).length * 25;
  if (GOAL.kind === 'heart') v -= h < 6 ? (6 - h) ** 2 * 12 : 0;
  return v;
}
function best(s, depth, filter) {
  let pick = null, top = -Infinity;
  for (const a of actions(s)) {
    if (filter && !filter(a)) continue;
    const v = score(s, a, depth);
    if (v > top) { top = v; pick = a; }
  }
  return pick;
}

// ---- 丹田的劈與重修 ----
const cross = (a, b, c, d) => { const s = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };
const open = (s, i) => !(s.cells[i] && s.cells[i].id === 'closed');
const edgesOf = adj => adj.flatMap((l, i) => l.filter(j => j > i).map(j => [i, j]));
function link(s, i, want) {
  const { pos, adj } = s.graph;
  let made = 0;
  pos.map((p, j) => j).filter(j => j !== i && open(s, j) && !adj[i].includes(j) && adj[j].length < 5)
    .sort((a, b) => Math.hypot(pos[a][0] - pos[i][0], pos[a][1] - pos[i][1]) - Math.hypot(pos[b][0] - pos[i][0], pos[b][1] - pos[i][1]))
    .forEach(j => {
      if (made >= want || edgesOf(adj).some(([a, b]) => a !== i && a !== j && b !== i && b !== j && cross(pos[i], pos[j], pos[a], pos[b]))) return;
      adj[i].push(j); adj[j].push(i); made++;
    });
  return made;
}
const shuffle = (r, l) => { for (let k = l.length - 1; k > 0; k--) { const m = (r() * (k + 1)) | 0; [l[k], l[m]] = [l[m], l[k]]; } return l; };

function plan(s, r, k, cfg) {
  const { pos, adj } = s.graph, live = pos.map((p, i) => i).filter(i => open(s, i)), out = E.outputs(s.cells);
  const n = Math.min(live.length - 6, cfg.balls + Math.floor(k / cfg.grow));
  const marked = [live.slice().sort((a, b) => out[b] - out[a])[0]];   // 一道打最強
  while (marked.length < n) {
    const far = i => Math.min(...marked.map(m => Math.hypot(pos[i][0] - pos[m][0], pos[i][1] - pos[m][1])));
    const rest = live.filter(i => !marked.includes(i)).sort((a, b) => far(b) - far(a));
    marked.push(rest[(r() * Math.min(3, rest.length)) | 0]);
  }
  const veins = shuffle(r, edgesOf(adj).filter(([a, b]) => !marked.includes(a) && !marked.includes(b))).slice(0, cfg.veins);
  return { marked, veins };
}
function strike(s, p, saved) {
  const { adj } = s.graph;
  const drop = (a, b) => { adj[a] = adj[a].filter(x => x !== b); adj[b] = adj[b].filter(x => x !== a); };
  p.veins.forEach(([a, b]) => drop(a, b));
  p.marked.forEach(i => { if (i === saved) return; s.cells[i] = { id: 'closed' }; adj[i].slice().forEach(j => drop(i, j)); });
}
function regrowOne(s, r) {
  const gone = s.graph.pos.map((p, i) => i).filter(i => !open(s, i));
  if (!gone.length) return false;
  const i = gone[(r() * gone.length) | 0], pos = s.graph.pos;
  let spot, room = -1;
  for (let t = 0; t < 200 && room < 19; t++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 42, p = [50 + d * Math.cos(a), 50 + d * Math.sin(a)];
    const gap = Math.min(99, ...pos.filter((q, j) => j !== i && open(s, j)).map(q => Math.hypot(q[0] - p[0], q[1] - p[1])));
    if (gap > room) { room = gap; spot = p; }
  }
  pos[i] = spot; s.cells[i] = null;
  link(s, i, 2 + (r() < .5 ? 1 : 0));
  if (gone.length === 1) for (let t = 0; t < 60 && edgesOf(s.graph.adj).length < s.veinCount; t++) link(s, shuffle(r, pos.map((q, j) => j)).sort((a, b) => s.graph.adj[a].length - s.graph.adj[b].length)[t % 5], 1);
  return true;
}

// ---- 一場無盡 ----
const KINDS = ['thunder', 'heart', 'host', 'bond'];
const need = (k, cfg, from) => { let v = cfg.anchor ? from : 520, g = cfg.gain; for (let i = 0; i < k; i++) { v += g; g *= cfg.ratio; } return Math.round(v); };

function endless(start, seed, cfg) {
  const r = E.rng(seed * 31 + 5);
  const graph = { ...start.graph, pos: start.graph.pos.map(p => p.slice()), adj: start.graph.adj.map(a => [...a]) };
  const cells = start.cells.map(o => o && { ...o }); cells.g = graph;
  let s = { ...start, graph, cells, over: null, month: 19, event: null, gorged: null, trials: {}, need: {}, events: {}, reap: {} };
  s.veinCount = edgesOf(graph.adj).length;
  for (let k = 1; k <= MAXK; k++) { const m = 18 + CYCLE * k; s.trials[m] = 'thunder'; s.need[m] = need(k, cfg, start.power); }
  let marks = null, bank = 0, idle = 0, k = 1, lastPower = s.power;
  const log = { gains: [], balls: [], power0: s.power };
  let atTrial = s.power;
  while (k <= MAXK) {
    const m = s.month, trial = 18 + CYCLE * k;
    if (cfg.reap && (m - 18) % cfg.reap === 0) { const live = graph.pos.map((p, i) => i).filter(i => open(s, i)); s.reap[m] = live[(r() * live.length) | 0]; }
    if (m === trial - 2) marks = plan(s, r, k, cfg);
    const kd = KINDS[(k - 1) % 4];
    GOAL = { kind: kd, n: kd === 'host' ? Math.min(12, 5 + Math.ceil(k / 3)) : cfg.bond || Math.min(4, 1 + Math.ceil(k / 4)) };
    const avoid = a => !(marks && (a.type === 'eat' || a.type === 'gorge') && marks.marked.includes(a.cell));
    let a = best(s, 2, avoid) || best(s, 2), saved = -1;
    if (m === trial && marks && a.type !== 'gorge') {   // 劫落當月：落點上有值錢的就哄睡它
      const out = E.outputs(s.cells), top = marks.marked.filter(i => E.isOrgan(s.cells[i])).sort((x, y) => out[y] - out[x])[0];
      if (top !== undefined && out[top] >= 10) { const rest = { type: 'rest', sleep: top }, t = E.step(s, rest); if (!(t.over && !t.over.win)) { a = rest; saved = top; } }
    }
    const kind = KINDS[(k - 1) % 4], count = s.cells.filter(E.isOrgan).length;
    const was = s;
    s = E.step(s, a); s.misses = 0; s.veinCount = was.veinCount;
    if (s.over) return { ...log, k: k - 1, why: s.over.why === 'ghost' ? 'beast' : s.over.why };
    if (a.type === 'gorge') continue;
    if ((cfg.drain === 2 && m % 2) || cfg.drain === 0) s.human = Math.min(E.HMAX, s.human + 1);   // 道行流失改成每兩月一次
    if (m === trial) {
      const n = s.cells.filter(E.isOrgan).length;
      const fail = kind === 'heart' && s.human < 4 ? 'heart' : kind === 'host' && n < Math.min(12, 5 + Math.ceil(k / 3)) ? 'host' : kind === 'bond' && E.bound(s.cells) < (cfg.bond || Math.min(4, 1 + Math.ceil(k / 4))) ? 'bond' : null;
      if (fail) return { ...log, k: k - 1, why: fail };
      log.gains.push(s.power - atTrial); atTrial = s.power;
      log.balls.push(graph.pos.filter((p, i) => open(s, i)).length);
      strike(s, marks, saved); marks = null; bank = 0; idle = 0; lastPower = s.power; k++;
    } else {
      // 重修：修為每攢夠一份長回一顆；太久沒長也保底長一顆
      bank += s.power - lastPower; lastPower = s.power; idle++;
      let grew = false;
      while (bank >= cfg.regrow && regrowOne(s, r)) { bank -= cfg.regrow; grew = true; }
      if (!grew && idle >= cfg.floor && regrowOne(s, r)) grew = true;
      if (grew) idle = 0;
    }
  }
  return { ...log, k: MAXK, why: '撐滿' };
}

// ---- 先產生通關盤面（打前 18 月時 GOAL 是空的）----
const starts = [];
for (let seed = 5000; starts.length < ENTRANTS && seed < 5000 + ENTRANTS * 4; seed++) {
  let s = E.create(seed, false, false);
  while (!s.over) s = E.step(s, best(s, 3));
  if (s.over.win && s.month === 18) starts.push({ s, seed });
}
const mid = a => (a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : '-');
console.log(`通關盤面 ${starts.length} 個。進場修為中位 ${mid(starts.map(x => x.s.power))}，人性中位 ${mid(starts.map(x => x.s.human))}，詭物中位 ${mid(starts.map(x => x.s.cells.filter(E.isOrgan).length))}`);

const BASE = { balls: 4, grow: 2, veins: 4, gain: 500, ratio: 1.4, regrow: 100, floor: 2, drain: 1, reap: 3 };
const MIX = { gain: 200, ratio: 1.15, drain: 2, reap: 6, balls: 3, grow: 2 };
const RUNS = [
  ['合併版（門檻從 520 起）', MIX],
  ['合併版＋門檻從進場修為起算', { ...MIX, anchor: true }],
  ['合併版＋因緣只要 1 件', { ...MIX, bond: 1 }],
  ['合併版＋進場起算＋因緣 1 件', { ...MIX, anchor: true, bond: 1 }],
];
console.log('設定｜撐過 1／2／3／5／8 劫（%）｜中位劫數｜死因｜每劫修為增量中位（第 1、2、3 輪）｜劫前球數中位');
for (const [name, over] of RUNS) {
  const cfg = { ...BASE, ...over };
  const res = starts.map(x => endless(x.s, x.seed, cfg));
  const surv = n => Math.round(100 * res.filter(x => x.k >= n).length / res.length);
  const why = {}; res.forEach(x => { why[x.why] = (why[x.why] || 0) + 1; });
  console.log(`${name}｜${[1, 2, 3, 5, 8].map(surv).join('／')}｜${mid(res.map(x => x.k))}｜${Object.entries(why).sort((a, b) => b[1] - a[1]).map(([w, n]) => `${w} ${n}`).join('、')}｜${[0, 1, 2].map(i => mid(res.filter(x => x.gains[i] !== undefined).map(x => x.gains[i]))).join('／')}｜${mid(res.flatMap(x => x.balls))}`);
}
