// 經歷成技：搜尋打古龍最強的配置（單一程序、約十幾秒）。
// 用法：node scripts/sim/skill-growth-search.js [版本] [起點數] [古龍血量]
// 從隨機配置出發，反覆換掉一個技能或對調順序，直到沒有更好的。假設所有技能都拿得到。
const version = process.argv[2] || 5, starts = +process.argv[3] || 80;
const E = require(`../../games/skill-growth/v${version}/engine.js`);
if (process.argv[4]) E.ENEMIES.dragon.hp = +process.argv[4];
const level = 12, hp = E.maxHpAt(level), all = Object.keys(E.SKILLS), R = E.rng(2026), cache = new Map();
const acts = l => l.filter(i => E.SKILLS[i].type === 'act').length;

// 分數：勝率為主，其次削血量與速度
function score(l) {
  const key = l.join();
  if (cache.has(key)) return cache.get(key);
  let v = 0, wins = 0, turns = 0;
  for (let i = 0; i < 6; i++) {
    const r = E.battle(l, 'dragon', { hp, maxHp: hp, seed: 300 + i });
    if (r.win) { wins++; turns += r.stats.turns; v += 2 - r.stats.turns / 100; }
    else v += 1 - Math.max(0, r.log.at(-1).ehp) / E.ENEMIES.dragon.hp;
  }
  const out = { v, win: wins / 6, turns: wins ? turns / wins : 0 };
  cache.set(key, out); return out;
}

const peaks = new Map();
for (let s = 0; s < starts; s++) {
  const pool = all.slice(); let cur = [];
  while (cur.length < E.SLOTS) cur.push(pool.splice(R() * pool.length | 0, 1)[0]);
  for (let step = 0; step < 12; step++) {
    let best = cur;
    for (let i = 0; i < E.SLOTS; i++) {
      for (const id of all) if (!cur.includes(id)) { const l = cur.slice(); l[i] = id; if (score(l).v > score(best).v) best = l; }
      for (let j = i + 1; j < E.SLOTS; j++) { const l = cur.slice(); [l[i], l[j]] = [l[j], l[i]]; if (score(l).v > score(best).v) best = l; }
    }
    if (best === cur) break;
    cur = best;
  }
  peaks.set(cur.slice().sort().join(), cur);
}
const strong = [...peaks.values()].filter(l => score(l).win >= 5 / 6);
const count = {}, use = {};
for (const l of strong) { count[acts(l)] = (count[acts(l)] || 0) + 1; l.forEach(i => use[i] = (use[i] || 0) + 1); }
console.log(`v${version} 古龍血 ${E.ENEMIES.dragon.hp}，Lv${level}：${starts} 個起點 → 不同的局部最佳 ${peaks.size}，其中穩定勝利 ${strong.length}`);
console.log('穩定勝利配置的招式數：' + (Object.entries(count).map(([k, v]) => `${k}招 ${v}`).join('、') || '無'));
console.log('最常出現：' + Object.entries(use).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([i, n]) => `${E.SKILLS[i].name} ${Math.round(100 * n / strong.length)}%`).join('、'));
strong.sort((a, b) => score(b).v - score(a).v).slice(0, 8).forEach(l => console.log(`  ${score(l).turns.toFixed(1)} 回合  ${l.map(i => E.SKILLS[i].name).join('>')}`));
