// 經歷成技 v4：輕量平衡檢查（單一程序、數秒）。用法：node scripts/sim/skill-growth-v4-check.js [抽樣組數]
const E = require('../../games/skill-growth/v4/engine.js');
const samples = +process.argv[2] || 8000, level = 14, hp = E.maxHpAt(level);
const all = Object.keys(E.SKILLS), R = E.rng(12345);
const byName = list => list.split('>').map(n => all.find(id => E.SKILLS[id].name === n));
const rate = (l, lv, n = 200) => {
  let w = 0;
  for (let i = 0; i < n; i++) if (E.battle(l, 'dragon', { hp: E.maxHpAt(lv), maxHp: E.maxHpAt(lv), seed: 1000 + i }).win) w++;
  return Math.round(100 * w / n);
};

const seen = {}, won = {}, good = [];
let valid = 0, wins = 0;
for (let i = 0; i < samples; i++) {
  const pool = all.slice(), l = [];
  while (l.length < E.SLOTS) l.push(pool.splice(R() * pool.length | 0, 1)[0]);
  if (!l.some(id => E.SKILLS[id].type === 'act') || l.some(id => E.missing(l, id).length)) continue;
  valid++;
  const r = E.battle(l, 'dragon', { hp, maxHp: hp, seed: i });
  l.forEach(id => seen[id] = (seen[id] || 0) + 1);
  if (r.win) { wins++; good.push(l); l.forEach(id => won[id] = (won[id] || 0) + 1); }
}
console.log(`Lv${level} 打古龍：有效配置 ${valid} 組，單場勝率 ${(100 * wins / valid).toFixed(1)}%`);
console.log('含該技能勝率前 10：' + all.filter(id => seen[id] > 20).map(id => [E.SKILLS[id].name, 100 * (won[id] || 0) / seen[id]]).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n, v]) => `${n} ${v.toFixed(0)}%`).join('、'));
good.slice(0, 40).map(l => [rate(l, level, 40), l]).sort((a, b) => b[0] - a[0]).slice(0, 5).forEach(([w, l]) => console.log(`  ${w}%  ${l.map(id => E.SKILLS[id].name).join('>')}`));

for (const [name, list] of [['全被動毒龜（v3 通關版）', '放血>毒膚>黏液身>護心>瘟疫'], ['毒盾（v2 通關版）', '服毒架盾>菌絲共生>盾擊>護心>壁壘'], ['龜守', '架盾>鏽蝕盾>黏液身>壁壘>護心'], ['回血護盾', '治癒>聖盾>護心>溢流聖者>反震'], ['血盾', '看破>鱗粉>押命斬>血池>以血為盾'], ['毒引爆', '毒刃>引爆>淬毒>護心>瘟疫'], ['自毒刃', '服毒架盾>斬擊>毒血刃>菌絲共生>護心'], ['會心連擊', '三連刺>看破>四葉草>致命節奏>吸血']])
  console.log(`${name}：Lv10 勝率 ${rate(byName(list), 10)}%｜Lv14 ${rate(byName(list), 14)}%｜Lv20 ${rate(byName(list), 20)}%`);

for (const id in E.ENEMIES) if (E.ENEMIES[id].area && E.AREAS[E.ENEMIES[id].area].tier === 1) {
  let clear = 0;
  for (let i = 0; i < 100; i++) if (E.huntFights(['slash', 'guard'], id, 50, i * 7).filter(f => f.win).length === 3) clear++;
  process.stdout.write(`${E.ENEMIES[id].name} ${clear}%　`);
}
console.log('（起始配置全清率）');
