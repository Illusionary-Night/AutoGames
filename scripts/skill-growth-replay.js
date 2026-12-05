// 用遊玩紀錄（SG-4 起）重現戰鬥。用法：
//   node scripts/skill-growth-replay.js <紀錄.txt>          逐行重打並比對回合與剩血
//   node scripts/skill-growth-replay.js <紀錄.txt> <出征號>  另外印出該次出征的完整戰鬥過程
const fs = require('fs');
const [file, show] = process.argv.slice(2);
// 依紀錄標頭的版本代號選引擎（沒有標頭時用最新版）
const version = (fs.readFileSync(file, 'utf8').match(/SG-([0-9]+)/) || [0, 6])[1];
const E = require(`../games/skill-growth/v${version}/engine.js`);
const byName = n => Object.keys(E.SKILLS).find(id => E.SKILLS[id].name === n);
let total = 0, ok = 0;
for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
  if (line[0] !== '#') continue;
  const parts = line.split('｜'), field = key => parts.find(p => p.startsWith(key + ' '))?.slice(key.length + 1);
  const [, no, title] = parts[0].match(/^#([0-9]+) (.+)$/);
  const enemy = Object.keys(E.ENEMIES).find(id => title.startsWith(E.ENEMIES[id].name));
  const loadout = (field('配置') || '').split('>').map(byName).filter(Boolean);
  const [end, maxHp] = field('剩血').split('/').map(Number), seed = +field('戰種');
  const job = Object.keys(E.JOBS || {}).find(j => E.JOBS[j].name === field('職業')) || null;
  const fights = !E.ENEMIES[enemy].area ? [E.battle(loadout, enemy, { hp: maxHp, maxHp, seed, job })] : E.huntFights(loadout, enemy, maxHp, seed, job);
  const turns = fights.map(f => f.stats.turns).join(','), left = fights.at(-1).stats.endHp;
  const match = turns === field('回合') && left === end;
  total++; if (match) ok++; else console.log(`不一致 #${no}：紀錄 回合 ${field('回合')} 剩血 ${end}，重打 回合 ${turns} 剩血 ${left}`);
  if (show === no) fights.forEach((f, i) => console.log(`--- 第 ${i + 1} 場\n` + f.log.map(l => '  '.repeat(l.depth) + l.text).join('\n')));
}
console.log(`重現 ${ok}／${total} 筆一致`);
