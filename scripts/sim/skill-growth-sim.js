// 經歷技能肉鴿：輕量模擬（單一程序，數秒內完成）。用法：node scripts/sim/skill-growth-sim.js [局數]
// 比較「每場隨便配」與「每場試多種配法」的玩家，並檢查各技能是否出現在勝利配置中
const E = require('../../games/skill-growth/v1/engine.js');
const runs = +process.argv[2] || 200;

function randomLoadout(owned, R) {
  const pool = owned.slice(), out = [];
  while (pool.length && out.length < E.SLOTS) out.push(pool.splice(R() * pool.length | 0, 1)[0]);
  if (!out.some(id => E.SKILLS[id].type === 'act')) out[0] = owned.find(id => E.SKILLS[id].type === 'act');
  return out;
}

const ADV = Object.keys(E.SKILLS).filter(id => E.SKILLS[id].adv);
let unlockedCount = {};
function play(seed, tries, used) {
  const R = E.rng(seed);
  let owned = E.START.slice(), weights = {}, totals = E.NEW_TOTALS(), advs = 0, lives = E.LIVES, stage = 0, matched = 0, offers = 0, rares = 0, broke = 0;
  while (stage < E.ENEMIES.length && lives > 0) {
    let best = null, load = null;
    for (let i = 0; i < tries; i++) {
      const l = randomLoadout(owned, R), r = E.battle(l, stage);
      if (!best || r.win && (!best.win || r.stats.endHp > best.stats.endHp)) { best = r; load = l; }
    }
    if (best.stats.broke) broke++;
    if (best.win) { stage++; load.forEach(id => used[id] = (used[id] || 0) + 1); } else lives--;
    weights = E.accumulate(weights, E.experience(best.stats));
    totals = E.addTotals(totals, best.stats);
    const picks = E.offer(owned, weights, best.stats, R, totals);
    advs += picks.filter(p => p.why === 'adv').length;
    offers += picks.length; matched += picks.filter(p => p.why === 'exp').length; rares += picks.filter(p => p.why === 'feat').length;
    if (picks.length) owned.push(picks[R() * picks.length | 0].id);
  }
  for (const k in unlockedCount) if (E.unlocked(k, totals)) unlockedCount[k]++;
  return { stage, clear: stage === E.ENEMIES.length, matched, offers, rares, broke, advs };
}

for (const [name, tries] of [['隨便配（每場試 1 種）', 1], ['稍微試（每場試 5 種）', 5], ['認真試（每場試 80 種）', 80]]) {
  unlockedCount = Object.fromEntries(ADV.map(id => [id, 0]));
  const used = {}, rs = Array.from({ length: runs }, (_, i) => play(100 + i, tries, used));
  const sum = k => rs.reduce((a, r) => a + r[k], 0);
  const reach = E.ENEMIES.map((_, i) => Math.round(100 * rs.filter(r => r.stage > i).length / runs));
  console.log(`${name}：通關 ${Math.round(100 * sum('clear') / runs)}%｜各敵人通過率 ${reach.join('/')}｜經歷選項占 ${Math.round(100 * sum('matched') / sum('offers'))}%｜每局稀有出現 ${(sum('rares') / runs).toFixed(1)}｜撞到連鎖上限 ${sum('broke')} 場｜每局進階選項 ${(sum('advs') / runs).toFixed(1)}`);
  console.log('  整局解鎖率：' + ADV.map(id => `${E.SKILLS[id].name} ${Math.round(100 * unlockedCount[id] / runs)}%`).join('、'));
  if (tries === 80) console.log('勝利配置中使用次數：' + Object.keys(E.SKILLS).map(id => `${E.SKILLS[id].name} ${used[id] || 0}`).join('、'));
}
