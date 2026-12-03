// 週期交換五子棋：電腦自我對戰。用法：node scripts/sim/periodic-swap-sim.js [每組局數] [easy|normal]
const E = require('../../games/periodic-swap/v1/engine.js');

const games = +process.argv[2] || 100;
const level = E.AI_LEVELS[process.argv[3] || 'normal'];

function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function run(rules, seed) {
  const R = rng(seed), g = E.create(rules);
  let windows = 0, swaps = 0, lastWindow = -99;
  // 開局：中央一子，接著在附近隨機兩手，讓各局不同
  E.play(g, 112);
  while (g.moves < 3) E.play(g, (5 + (R() * 5 | 0)) * 15 + 5 + (R() * 5 | 0));
  while (g.winner === null) {
    if (g.pending) {
      const s = E.chooseSwap(g, level);
      windows++; if (s) swaps++;
      lastWindow = g.moves;
      E.decide(g, s);
    }
    E.play(g, E.chooseMove(g, level, R));
  }
  return { winner: g.winner, moves: g.moves, windows, swaps, near: g.winner >= 0 && g.moves - lastWindow <= 3 };
}

const SETTINGS = [['無交換（對照）', { F: null }], ...Object.values(E.PRESETS).map(p => [`${p.name} F=${p.F} T=${p.T} O=${p.O}`, p])];
console.log(`每組 ${games} 局，電腦強度：${level.name}`);
console.log('設定｜A 勝｜B 勝｜和｜平均手數｜中位手數｜窗口交換率｜窗口後 3 手內結束');
for (const [name, rules] of SETTINGS) {
  const rs = Array.from({ length: games }, (_, i) => run(rules, 1000 + i));
  const pct = f => (100 * rs.filter(f).length / games).toFixed(0) + '%';
  const sum = k => rs.reduce((a, r) => a + r[k], 0);
  const lens = rs.map(r => r.moves).sort((a, b) => a - b);
  const w = sum('windows');
  console.log([name, pct(r => r.winner === 0), pct(r => r.winner === 1), pct(r => r.winner === -1),
    (sum('moves') / games).toFixed(1), lens[games >> 1], w ? (100 * sum('swaps') / w).toFixed(0) + '%' : '—',
    rules.F == null ? '—' : pct(r => r.near)].join('｜'));
}
