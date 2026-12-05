// 經歷成技 v3：輕量平衡檢查（單一程序、數秒）。用法：node scripts/sim/skill-growth-v3-check.js [抽樣組數]
// 隨機抽配置打古龍（假設技能全拿得到），看哪些技能在勝利配置中偏多或幾乎不出現
const E = require('../../games/skill-growth/v3/engine.js');
const samples = +process.argv[2] || 20000, level = 14, hp = E.maxHpAt(level);
const all = Object.keys(E.SKILLS), R = E.rng(12345);

const seen = {}, won = {};
let wins = 0, valid = 0;
const examples = [];
for (let i = 0; i < samples; i++) {
  const pool = all.slice(), l = [];
  while (l.length < E.SLOTS) l.push(pool.splice(R() * pool.length | 0, 1)[0]);
  if (!l.some(id => E.SKILLS[id].type === 'act')) continue;
  // 只保留觸發條件齊全的配置，比較接近會認真組的人
  if (l.some(id => E.missing(l, id).length)) continue;
  valid++;
  const r = E.battle(l, 'dragon', { hp, maxHp: hp });
  l.forEach(id => seen[id] = (seen[id] || 0) + 1);
  if (r.win) { wins++; l.forEach(id => won[id] = (won[id] || 0) + 1); examples.push([r.stats.endHp, r.stats.turns, l]); }
}
console.log(`Lv${level}（血 ${hp}）打古龍：有效配置 ${valid} 組，勝率 ${(100 * wins / valid).toFixed(1)}%`);
const rate = all.filter(id => seen[id] > 20).map(id => [E.SKILLS[id].name, 100 * (won[id] || 0) / seen[id]]).sort((a, b) => b[1] - a[1]);
console.log('含該技能的配置勝率 前 10：' + rate.slice(0, 10).map(([n, v]) => `${n} ${v.toFixed(0)}%`).join('、'));
console.log('後 10：' + rate.slice(-10).map(([n, v]) => `${n} ${v.toFixed(0)}%`).join('、'));
examples.sort((a, b) => b[0] - a[0]).slice(0, 5).forEach(([h, t, l]) => console.log(`  剩血 ${h} 回合 ${t}：${l.map(id => E.SKILLS[id].name).join('>')}`));

// 低階怪：起始配置能否全清
for (const id in E.ENEMIES) if (E.ENEMIES[id].area && E.AREAS[E.ENEMIES[id].area].tier === 1) {
  const g = E.newGame(1), r = E.hunt(g, id);
  process.stdout.write(`${E.ENEMIES[id].name} ${r.kills}/3　`);
}
console.log('');
// 先前試玩的兩套配置
for (const [name, list] of [['毒盾通關版', '服毒架盾>菌絲共生>盾擊>護心>壁壘'], ['龜守版', '架盾>鏽蝕盾>黏液身>壁壘>護心']]) {
  const l = list.split('>').map(n => all.find(id => E.SKILLS[id].name === n));
  const r = E.battle(l, 'dragon', { hp, maxHp: hp });
  console.log(`${name}：${r.win ? `勝 剩血 ${r.stats.endHp}` : `敗 龍剩 ${r.log.at(-1).ehp}`}（${r.stats.turns} 回合）`);
}
