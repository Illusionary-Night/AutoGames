// 第一個交換窗口給先手或後手的比較（電腦自我對戰）。用法：node scripts/sim/periodic-swap-first-sim.js <週期> <F> <first 0|1> [局數]
const E = require('../../games/periodic-swap/v2/engine.js');

const [preset, F, first, games = 400] = [process.argv[2], +process.argv[3], +process.argv[4], process.argv[5] && +process.argv[5]];
const rules = { ...E.PRESETS[preset], F, first };
const level = E.AI_LEVELS.normal;

function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function run(seed) {
  const R = rng(seed), g = E.create(rules);
  let firstSwap = null;
  const swaps = [0, 0];
  E.play(g, 112);
  while (g.moves < 3) E.play(g, (5 + (R() * 5 | 0)) * 15 + 5 + (R() * 5 | 0));
  while (g.winner === null) {
    if (g.pending) {
      const owner = E.toMove(g), s = E.chooseSwap(g, level);
      if (firstSwap === null) firstSwap = s;
      if (s) swaps[owner]++;
      E.decide(g, s);
    } else E.play(g, E.chooseMove(g, level, R));
  }
  return { winner: g.winner, moves: g.moves, firstSwap, swaps };
}

const rs = Array.from({ length: games }, (_, i) => run(5000 + i));
const pct = (a, f) => a.length ? Math.round(100 * a.filter(f).length / a.length) + '%' : '—';
const lens = rs.map(r => r.moves).sort((a, b) => a - b);
const taken = rs.filter(r => r.firstSwap === true), passed = rs.filter(r => r.firstSwap === false);
const mean = k => (rs.reduce((a, r) => a + r.swaps[k], 0) / games).toFixed(2);
console.log([preset, `F=${F}`, `首窗=${'AB'[first]}`, `A勝 ${pct(rs, r => r.winner === 0)}`, `B勝 ${pct(rs, r => r.winner === 1)}`, `和 ${pct(rs, r => r.winner === -1)}`,
  `中位步數 ${lens[games >> 1]}`, `首窗交換 ${pct(rs.filter(r => r.firstSwap !== null), r => r.firstSwap)}`,
  `首窗擁有者勝率(交換/放棄) ${pct(taken, r => r.winner === first)}/${pct(passed, r => r.winner === first)}`, `每局交換次數 A ${mean(0)} B ${mean(1)}`].join('｜'));
