// 飧仚 v27（裂身劫、因緣劫、肉芽／長舌／紙替身）模擬。用法：node scripts/sim/eerie-cultivation-v27-sim.js [局數] [起始種子] [deep]
// 模擬玩家只是代理指標，不代表好不好玩。
// v27 標準（動手跑之前定）：
//  A. 淺修眼前 25–60%、前瞻 ≥ 85%、固定規則 ≤ 20%
//  B. 深修前瞻 33–50%
//  C. 隱藏結局合計 ≤ 前瞻通關的 30%
//  D. 新劫不能是主要死因：深修前瞻裡，抽到因緣劫的局，因「緣分不足」而死 ≤ 25%
//  E. 肉芽、長舌、紙替身的前瞻吞食率都比 v26 高
// 看過結果後的調整（標準未改）：
//  第一版（肉芽免代價且相鄰 +2、長舌只加基礎修為）A、B、C、E 不過。改為肉芽免代價但相鄰維持 +1、長舌每次吸收 +5；
//  模擬玩家的評分補上因緣劫的要求（比照原本就有的萬身劫）。
//  定版結果（150 局）：淺修眼前 32%、前瞻 93%、固定規則 7%；深修前瞻 41%；隱藏結局占通關 15%／25%；深修因緣劫死 2/33。
//  吞食率 v26→v27 淺修：肉芽 22→46、長舌 13→21、紙替身 18→26；深修：28→47、16→21、33→33（紙替身深修未提高，E 只算部分通過）。
const E = require('../../games/eerie-cultivation/v27/engine.js');
const N = +process.argv[2] || 100, BASE = +process.argv[3] || 1000, DEEP = process.argv[4] === 'deep';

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
  // 狂吞與異事不推進月份：補一次原地運轉再比較
  if (a.type === 'gorge' || a.type === 'event') t = t.over ? t : E.step(t, { type: 'wait' });
  for (let d = 0; d < depth && !t.over; d++) t = E.step(t, { type: 'wait' });
  if (t.over && !t.over.win) return -1e6 + t.power;
  const nm = E.nextTrial(t.month, t.trials), kind = t.trials[nm], h = t.human;
  let v = t.power - (h < 6 ? (6 - h) ** 2 * 4 : 0) + h * 2 - (t.need[nm] - s.need[nm] || 0);
  if (kind === 'host') v += Math.min(6, t.cells.filter(E.isOrgan).length) * 6;
  if (kind === 'bond') v += Math.min(E.BONDS, E.bound(t.cells)) * 40 + E.pairs(t.cells).filter(p => E.BOUND.includes(p[2])).length * 15;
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
  '前瞻・不知孽': s => { const all = E.RECIPES.splice(0); E.RECIPES.push(...all.filter(x => !E.BLIGHTS.includes(x[2]))); const a = best(s, 4); E.RECIPES.splice(0, E.RECIPES.length, ...all); return a; },
};

const off = {}, ate = {}, picks = {};
for (const [name, bot] of Object.entries(bots)) {
  const tally = name === '前瞻';
  let bondFaced = 0, bondDied = 0; let fedBad = 0; const h16 = []; let rests = 0, slept = 0, late = 0, lateRest = 0, proxies = 0; let reach18 = 0, open = 0, reaps = 0, fed = 0; let wins = 0, gorges = 0, fuses = 0, lost = 0; const why = {}, power = { 6: [], 12: [], 18: [] }, kinds = {};
  for (let g = 0; g < N; g++) {
    let s = E.create(BASE + g, false, DEEP); const r = E.rng(BASE * 7 + g); let low = false;
    while (!s.over) {
      const m = s.month, a = bot(s, r);
      if (m === 16 && !s.event && a.type !== 'gorge') h16.push(s.human);
      if (m === 18 && !s.event && a.type !== 'gorge') { const res = actions(s).filter(x => x.type !== 'gorge').map(x => { const t = E.step(s, x); return !!(t.over && t.over.win); }); reach18++; if (res.includes(true) && res.includes(false)) open++; }
      if (s.reap[m] !== undefined && !s.event && a.type !== 'gorge') { reaps++; if (a.type === 'eat' && (a.cell === s.reap[m] || s.graph.adj[s.reap[m]].includes(a.cell))) fed++; }
      if (tally && s.event) { const k = s.event + '-' + a.pick; picks[k] = (picks[k] || 0) + 1; }
      if (tally && !s.event) { if (s.gorged === null) E.offers(s).forEach(id => off[id] = (off[id] || 0) + 1); if (a.type === 'eat' || a.type === 'gorge') { const id = E.offers(s)[a.offer]; ate[id] = (ate[id] || 0) + 1; } }
      s = E.step(s, a);
      if (a.type === 'rest') { rests++; if (a.sleep !== undefined) slept++; }
      if (m >= 10 && a.type !== 'gorge' && a.type !== 'event') { late++; if (a.type === 'rest') lateRest++; }
      if (s.last.events.some(e => e.proxy)) proxies++;
      s.last.events.forEach(e => { if (e.text.startsWith('師父伸手進來') && E.BLIGHTS.some(k => e.text.includes(E.ORGANS[k].name))) fedBad++; });
      if (a.type === 'gorge') gorges++;
      s.last.events.forEach(e => { if (e.fused) { fuses++; kinds[e.fused] = (kinds[e.fused] || 0) + 1; } });
      if (s.human <= E.LOST) low = true;
      if (a.type !== 'gorge' && a.type !== 'event' && power[m]) power[m].push(s.power);
    }
    if (s.trials[18] === 'bond' && s.month === 18) { bondFaced++; if (s.over.why === 'bond') bondDied++; }
    why[s.over.why] = (why[s.over.why] || 0) + 1; if (s.over.win) wins++; if (low) lost++;
  }
  const mid = a => (a.length ? a.sort((x, y) => x - y)[a.length >> 1] : '-');
  console.log(`${name}：勝 ${(100 * wins / N).toFixed(0)}%　${JSON.stringify(why)}`);
  console.log(`  走到因緣劫 ${bondFaced} 局，緣分不足 ${bondDied}`);
  console.log(`  第16月人性中位 ${h16.length ? h16.sort((x, y) => x - y)[h16.length >> 1] : '-'}　糾纏種類 ${Object.keys(kinds).length}　每局孽物 ${(E.BLIGHTS.reduce((t, k) => t + (kinds[k] || 0), 0) / N).toFixed(2)}　以孽餵師父 ${fedBad} 次`);
  console.log(`  第18月勝負未定 ${reach18 ? (100 * open / reach18).toFixed(0) : '-'}%　收成月餵餌 ${reaps ? (100 * fed / reaps).toFixed(0) : '-'}%`);
  console.log(`  靜坐中哄睡 ${rests ? (100 * slept / rests).toFixed(0) : '-'}%　第10月起靜坐 ${late ? (100 * lateRest / late).toFixed(0) : '-'}%　應劫 ${proxies} 次`);
  console.log(`  天劫月修為中位 ${mid(power[6])}/${mid(power[12])}/${mid(power[18])}　每局狂吞 ${(gorges / N).toFixed(1)}　糾纏 ${(fuses / N).toFixed(1)} ${JSON.stringify(kinds)}　曾失守 ${(100 * lost / N).toFixed(0)}%`);
}
console.log('前瞻吞食率 ' + Object.keys(off).sort((a, b) => (ate[a] || 0) / off[a] - (ate[b] || 0) / off[b]).map(id => `${E.ORGANS[id].name} ${(100 * (ate[id] || 0) / off[id]).toFixed(0)}%`).join('、'));
const ids = Object.keys(E.EVENTS);
console.log('前瞻異事選擇（淺深合計）：' + ids.map(id => `${E.EVENTS[id].title.slice(0, 6)} 甲${picks[id + '-a'] || 0}／乙${picks[id + '-b'] || 0}`).join('；'));
