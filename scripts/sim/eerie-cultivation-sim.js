// 腹中諸物 v1 模擬。用法：node scripts/sim/eerie-cultivation-sim.js [局數] [起始種子]
// 模擬玩家只是代理指標，不代表好不好玩。
const E = require('../../games/eerie-cultivation/v1/engine.js');
const N = +process.argv[2] || 200, BASE = +process.argv[3] || 1000;

function actions(s) {
  const list = [{ type: 'rest' }];
  const offers = E.offers(s.seed, s.month);
  s.cells.forEach((o, cell) => {
    if (o) list.push({ type: 'cut', cell });
    else offers.forEach((id, offer) => list.push({ type: 'eat', offer, cell, id }));
  });
  return list;
}

// 行動後再原地推演 depth 個月（盤面照常運轉），以修為與人性評分
function score(s, a, depth) {
  let t = E.step(s, a);
  for (let d = 0; d < depth && !t.over; d++) t = E.step(t, { type: 'wait' });
  if (t.over && !t.over.win) return -1e6 + t.power;
  const h = t.human;
  return t.power - (h < 6 ? (6 - h) ** 2 * 3 : 0) + h * 1.5;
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

const bots = {
  '亂下': (s, r) => { const l = actions(s); return l[(r() * l.length) | 0]; },
  '眼前': s => best(s, 0),
  // 不看盤面的固定規則：人性低就靜坐，否則吞第一個有產出的，放在中間的空格
  '無腦規則': s => {
    const free = s.cells.map((o, i) => (o ? -1 : i)).filter(i => i >= 0);
    if (s.human <= 4 || !free.length) return { type: 'rest' };
    const offer = Math.max(0, E.offers(s.seed, s.month).findIndex(id => id !== 'bone' && id !== 'paper'));
    return { type: 'eat', offer, cell: free[(free.length / 2) | 0] };
  },
  '前瞻': s => best(s, 4),
  '前瞻・只吞無代價': s => best(s, 4, a => a.type !== 'eat' || E.ORGANS[a.id].cost === 0),
};

for (const [name, bot] of Object.entries(bots)) {
  let wins = 0, months = 0; const why = {}, eats = {}, power = { 6: [], 12: [], 18: [] }; let total = 0;
  for (let g = 0; g < N; g++) {
    let s = E.create(BASE + g); const r = E.rng(BASE * 7 + g), mine = [];
    while (!s.over) {
      const m = s.month, a = bot(s, r);
      if (a.type === 'eat') mine.push(E.offers(s.seed, m)[a.offer]);
      s = E.step(s, a);
      if (power[m]) power[m].push(s.power);
    }
    months += s.month; why[s.over.why] = (why[s.over.why] || 0) + 1;
    if (s.over.win) { wins++; mine.forEach(id => { eats[id] = (eats[id] || 0) + 1; total++; }); }
  }
  const mid = a => (a.length ? a.sort((x, y) => x - y)[a.length >> 1] : '-');
  console.log(`${name}：勝 ${(100 * wins / N).toFixed(0)}%　平均月數 ${(months / N).toFixed(1)}　結局 ${JSON.stringify(why)}`);
  console.log(`  天劫月修為中位 ${mid(power[6])} / ${mid(power[12])} / ${mid(power[18])}`);
  if (name === '前瞻') console.log('  勝局吞食占比 ' + Object.keys(E.ORGANS).map(id => `${E.ORGANS[id].name} ${(100 * (eats[id] || 0) / (total || 1)).toFixed(0)}%`).join('、'));
}
