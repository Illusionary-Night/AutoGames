// 腹中諸物 v2 模擬。用法：node scripts/sim/eerie-cultivation-v2-sim.js [局數] [起始種子] [deep]
// 模擬玩家只是代理指標，不代表好不好玩。
const E = require('../../games/eerie-cultivation/v2/engine.js');
const N = +process.argv[2] || 100, BASE = +process.argv[3] || 1000, DEEP = process.argv[4] === 'deep';

function actions(s) {
  if (s.event) return [{ type: 'event', pick: 'a' }, { type: 'event', pick: 'b' }];
  const list = [{ type: 'rest' }], offers = E.offers(s);
  s.cells.forEach((o, cell) => {
    if (E.isOrgan(o)) list.push({ type: 'cut', cell });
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
  // 狂吞與異事不推進月份：補一次原地運轉再比較
  if (a.type === 'gorge' || a.type === 'event') t = t.over ? t : E.step(t, { type: 'wait' });
  for (let d = 0; d < depth && !t.over; d++) t = E.step(t, { type: 'wait' });
  if (t.over && !t.over.win) return -1e6 + t.power;
  const nm = E.nextTrial(t.month), kind = t.trials[nm], h = t.human;
  let v = t.power - (h < 6 ? (6 - h) ** 2 * 4 : 0) + h * 2 - (t.need[nm] - s.need[nm] || 0);
  if (kind === 'host') v += Math.min(7, t.cells.filter(E.isOrgan).length) * 6;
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

const bots = {
  '亂下': (s, r) => { const l = actions(s); return l[(r() * l.length) | 0]; },
  '眼前': s => best(s, 0),
  '無腦規則': s => {
    if (s.event) return { type: 'event', pick: 'b' };
    const free = s.cells.map((o, i) => (o ? -1 : i)).filter(i => i >= 0);
    if (s.human <= 5 || !free.length) return { type: 'rest' };
    return { type: 'eat', offer: 0, cell: free[(free.length / 2) | 0] };
  },
  '前瞻': s => best(s, 4),
  '前瞻・不狂吞': s => best(s, 4, a => a.type !== 'gorge'),
};

for (const [name, bot] of Object.entries(bots)) {
  let wins = 0, gorges = 0, fuses = 0, lost = 0; const why = {}, power = { 6: [], 12: [], 18: [] }, kinds = {};
  for (let g = 0; g < N; g++) {
    let s = E.create(BASE + g, false, DEEP); const r = E.rng(BASE * 7 + g); let low = false;
    while (!s.over) {
      const m = s.month, a = bot(s, r);
      s = E.step(s, a);
      if (a.type === 'gorge') gorges++;
      s.last.events.forEach(e => { if (e.fused) { fuses++; kinds[e.fused] = (kinds[e.fused] || 0) + 1; } });
      if (s.human <= E.LOST) low = true;
      if (a.type !== 'gorge' && a.type !== 'event' && power[m]) power[m].push(s.power);
    }
    why[s.over.why] = (why[s.over.why] || 0) + 1; if (s.over.win) wins++; if (low) lost++;
  }
  const mid = a => (a.length ? a.sort((x, y) => x - y)[a.length >> 1] : '-');
  console.log(`${name}：勝 ${(100 * wins / N).toFixed(0)}%　${JSON.stringify(why)}`);
  console.log(`  天劫月修為中位 ${mid(power[6])}/${mid(power[12])}/${mid(power[18])}　每局狂吞 ${(gorges / N).toFixed(1)}　糾纏 ${(fuses / N).toFixed(1)} ${JSON.stringify(kinds)}　曾失守 ${(100 * lost / N).toFixed(0)}%`);
}
