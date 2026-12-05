// 經歷成技 v2：輕量模擬（單一程序）。用法：node scripts/sim/skill-growth-v2-sim.js [局數]
const E = require('../../games/skill-growth/v2/engine.js');
const runs = +process.argv[2] || 20;

function randomLoadout(owned, R) {
  const pool = owned.slice(), out = [];
  while (pool.length && out.length < E.SLOTS) out.push(pool.splice(R() * pool.length | 0, 1)[0]);
  if (!out.some(id => E.SKILLS[id].type === 'act')) out[0] = owned.find(id => E.SKILLS[id].type === 'act');
  return out;
}

// 模擬玩家：每次出發前隨機試幾種配法，挑能清掉「經驗效率最高目標」的那組
function play(seed, tries, tally) {
  const g = E.newGame(seed), R = E.rng(seed * 7 + 1);
  let bossDay = null;
  while (!g.over) {
    while (g.pending) { const p = E.offer(g); E.take(g, p.length ? p[R() * p.length | 0].id : null); }
    const maxHp = E.maxHpAt(g.level), loads = [g.equipped, ...Array.from({ length: tries }, () => randomLoadout(g.owned, R))];
    const boss = loads.find(l => E.battle(l, 'dragon', { hp: maxHp, maxHp }).win);
    if (boss || g.day >= E.DAYS) { g.equipped = (boss || loads[0]).slice(); bossDay = g.day; E.challenge(g); continue; }
    let best = null;
    for (const id in E.ENEMIES) {
      const def = E.ENEMIES[id];
      if (!def.area || !E.canHunt(g, id)) continue;
      const value = def.xp * E.PACK / E.AREAS[def.area].days;
      if (best && value <= best.value) continue;
      const l = loads.find(x => { let hp = maxHp; for (let i = 0; i < E.PACK; i++) { const f = E.battle(x, id, { hp, maxHp }); if (!f.win) return false; hp = Math.min(maxHp, f.stats.endHp + Math.ceil(maxHp * E.REST)); } return true; });
      if (l) best = { id, value, l };
    }
    if (!best) {
      const id = Object.keys(E.ENEMIES).find(k => E.ENEMIES[k].area && E.canHunt(g, k));
      if (!id) { g.day = E.DAYS; continue; }
      best = { id, l: loads[0] };
    }
    g.equipped = best.l.slice(); E.hunt(g, best.id);
  }
  for (const id of g.owned) if (E.SKILLS[id].title) tally.title[id] = (tally.title[id] || 0) + 1;
  for (const e of g.history) if (e.kind === 'hunt') tally.area[e.enemy] = (tally.area[e.enemy] || 0) + 1;
  return { won: g.won, level: g.level, day: bossDay, hunts: g.history.filter(e => e.kind === 'hunt').length };
}

for (const [name, tries] of [['每次試 3 種配法', 3], ['每次試 20 種', 20], ['每次試 80 種', 80]]) {
  const tally = { title: {}, area: {} };
  const rs = Array.from({ length: runs }, (_, i) => play(500 + i, tries, tally));
  const mean = k => (rs.reduce((a, r) => a + r[k], 0) / runs).toFixed(1);
  console.log(`${name}：通關 ${Math.round(100 * rs.filter(r => r.won).length / runs)}%｜最終等級 ${mean('level')}｜狩獵次數 ${mean('hunts')}｜最後挑戰首領的天數 ${mean('day')}`);
  console.log('  各怪狩獵次數：' + Object.entries(tally.area).map(([k, v]) => `${E.ENEMIES[k].name} ${(v / runs).toFixed(1)}`).join('、'));
  console.log('  稱號技取得率：' + (Object.entries(tally.title).map(([k, v]) => `${E.SKILLS[k].name} ${Math.round(100 * v / runs)}%`).join('、') || '無'));
}
