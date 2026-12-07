// 林緣博物誌：檢查每一條圖鑑是否真的看得到。用法：node scripts/sim/field-notes-check.js [局數]
// 只確認可達與有沒有程式錯誤，不代表好不好玩
const E = require('../../games/field-notes/v1/engine.js');

function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

const games = +process.argv[2] || 20000, R = rng(1);
const seen = {}, per = [];
const dirs = Object.keys(E.DIRS);
for (let g = 0; g < games; g++) {
  const s = E.newGame(), got = new Set();
  let heading = 'right';
  for (let t = 0; t < 150 && !s.over; t++) {
    if (R() < .35) heading = dirs[R() * 4 | 0];
    const r = R(), d = dirs[R() * 4 | 0];
    let a;
    if (s.tubers.some(x => x.x === s.player.x && x.y === s.player.y) && !s.tuber && R() < .8) a = { k: 'dig' };
    else if (r < .66) a = { k: 'move', d: heading };
    else if (r < .74) a = { k: 'wait' };
    else if (r < .84) a = { k: 'stone', d };
    else if (r < .88) a = { k: 'gold', d };
    else if (r < .93) a = { k: 'drop', d };
    else if (r < .96) a = { k: 'eat' };
    else a = { k: 'dig' };
    for (const n of E.step(s, a).notes) got.add(n);
  }
  for (const n of got) seen[n] = (seen[n] || 0) + 1;
  per.push(got.size);
}
for (const k of E.ALL_NOTES) console.log(k.padEnd(14), seen[k] ? (seen[k] / games * 100).toFixed(2) + '% 的局看得到' : '從未出現');
console.log(`共 ${E.ALL_NOTES.length} 條；亂走一局平均看到 ${(per.reduce((a, b) => a + b, 0) / games).toFixed(1)} 條，最多 ${Math.max(...per)} 條`);
