// 飧仚 v38 無盡模式模擬（直接用引擎）。用法：node scripts/sim/eerie-cultivation-endless-sim.js [通關盤面數] [deep]
// 機器人比熟手弱，尤其不會規劃合成；存活劫數看相對差距，不要當成玩家會有的數字。
const E = require('../../games/eerie-cultivation/v38/engine.js');
const ENTRANTS = +process.argv[2] || 40, DEEP = process.argv[3] === 'deep', MAXK = 14;
let GOAL = null;   // 下一劫的題目：機器人要知道才會去準備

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
function score(s, a, depth) {
  let t = E.step(s, a);
  if (a.type === 'gorge' || a.type === 'event') t = t.over ? t : E.step(t, { type: 'wait' });
  for (let d = 0; d < depth && !t.over; d++) t = E.step(t, { type: 'wait' });
  if (t.over && !t.over.win) return -1e6 + t.power;
  const nm = E.nextTrial(t.month, t.trials), kind = t.trials[nm], h = t.human;
  let v = t.power - (h < 6 ? (6 - h) ** 2 * 4 : 0) + h * 2 - (t.need[nm] - s.need[nm] || 0);
  if (kind === 'host') v += Math.min(6, t.cells.filter(E.isOrgan).length) * 6;
  if (GOAL === 'host') v += Math.min(E.skyHost(s.sky.k), t.cells.filter(E.isOrgan).length) * 15;
  if (GOAL === 'bond') v += Math.min(1, E.bound(t.cells)) * 80 + E.pairs(t.cells).filter(p => E.BOUND.includes(p[2])).length * 25;
  if (GOAL === 'heart') v -= h < 6 ? (6 - h) ** 2 * 12 : 0;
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
function move(s) {
  if (!s.sky) return best(s, 3);
  const T = E.trialMonth(s), marks = s.sky.marks;
  GOAL = s.trials[T];
  if (s.event) return best(s, 2);
  let a = best(s, 2, x => !(marks && (x.type === 'eat' || x.type === 'gorge') && marks.balls.includes(x.cell))) || best(s, 2);
  if (s.month === T && marks && a.type !== 'gorge') {   // 劫落當月：落點上有值錢的就哄睡它
    const out = E.outputs(s.cells), top = marks.balls.filter(i => E.isOrgan(s.cells[i])).sort((x, y) => out[y] - out[x])[0];
    if (top !== undefined && out[top] >= 10) { const rest = { type: 'rest', sleep: top }, t = E.step(s, rest); if (!(t.over && !t.over.win)) a = rest; }
  }
  return a;
}

const res = [], mid = a => (a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : '-');
for (let seed = 5000; res.length < ENTRANTS && seed < 5000 + ENTRANTS * 12; seed++) {
  let s = E.create(seed, false, DEEP); GOAL = null;
  while (!s.over) s = E.step(s, move(s));
  if (!E.canAscend(s)) continue;
  const enter = s.power, gains = [], balls = []; let at = s.power;
  s = E.step(s, { type: 'ascend' });
  while (!s.over && s.sky.k <= MAXK) {
    const k = s.sky.k;
    s = E.step(s, move(s));
    if (s.sky.k > k) { gains.push(s.power - at); at = s.power; balls.push(s.cells.filter(c => !(c && c.id === 'closed')).length); }
  }
  res.push({ k: s.sky.k - 1, why: s.over ? s.over.why : '撐滿', gains, enter, balls });
}
const surv = n => Math.round(100 * res.filter(x => x.k >= n).length / res.length);
const why = {}; res.forEach(x => { why[x.why] = (why[x.why] || 0) + 1; });
console.log(`${DEEP ? '深修' : '淺修'}　通關進場 ${res.length} 局，進場修為中位 ${mid(res.map(x => x.enter))}`);
console.log(`撐過 1／2／3／5／8／11 劫（%）：${[1, 2, 3, 5, 8, 11].map(surv).join('／')}　中位 ${mid(res.map(x => x.k))} 劫`);
console.log(`死因：${Object.entries(why).sort((a, b) => b[1] - a[1]).map(([w, n]) => `${w} ${n}`).join('、')}`);
console.log(`每劫修為增量中位（第 1–5 輪）：${[0, 1, 2, 3, 4].map(i => mid(res.filter(x => x.gains[i] !== undefined).map(x => x.gains[i]))).join('／')}　劫後剩球中位 ${mid(res.flatMap(x => x.balls))}`);
