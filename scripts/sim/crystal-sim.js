// 結界之內：四種模擬玩家。用法：node scripts/sim/crystal-sim.js [局數]
// 只量結構（難度、撤退是否有意義），量不到好不好玩
const E = require('../../games/crystal-expedition/v1/engine.js');
const games = +process.argv[2] || 4000;

let seed = 12345;
const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const ALL = new Set(E.ALL_NOTES);

const worth = (s, r) => {
  const spWeight = s.sp <= 6 ? 2 : 1;
  return (r.sp || 0) * spWeight + (r.item ? (s.bag.length < s.bagSize ? E.ITEMS[r.item].value : 1) : 0) - (r.curse ? 5 : 0) - (r.slow ? 2 : 0)
    - ((r.sp || 0) <= -s.sp ? 100 : 0);
};

// 熟知後果：選期望值最高的選項
function expert(s, notes) {
  let best = { score: -E.FLEE_COST * (s.sp <= 6 ? 2 : 1) - (s.sp <= E.FLEE_COST ? 100 : 0), a: { k: 'flee' } };
  E.ENCOUNTERS[s.enc].options.forEach((o, i) => {
    let spent = 0;
    if (o.need) {
      const it = s.bag.find(k => E.ITEMS[k].tag === o.need);
      if (!it) return;
      spent = E.ITEMS[it].value;
    }
    for (const pin of o.stat && o.pin && s.sp > E.PIN_COST + 3 ? [false, true] : [false]) {
      let score;
      if (o.stat) {
        const p = E.chance(o.target - E.modifier(s, o, notes, pin));
        score = p * worth(s, o.ok) + (1 - p) * worth(s, o.fail) - (pin ? E.PIN_COST : 0);
      } else score = worth(s, o.result);
      score -= spent;
      if (score > best.score) best = { score, a: { k: 'option', i, pin } };
    }
  });
  return best.a;
}

function randomChoice(s) {
  const opts = E.ENCOUNTERS[s.enc].options.map((o, i) => [o, i]).filter(([o]) => !o.need || s.bag.some(k => E.ITEMS[k].tag === o.need));
  if (R() < .15) return { k: 'flee' };
  return { k: 'option', i: opts[R() * opts.length | 0][1], pin: R() < .3 };
}

// 何時回頭
const POLICIES = {
  亂選: { turn: () => R() < .25, pick: randomChoice, tidy: false },
  第2層回頭: { turn: s => s.depth >= 2, pick: expert, tidy: true },
  走到最深: { turn: () => false, pick: expert, tidy: true },
  熟手: { turn: s => E.value(s) >= E.GOAL + 1 && s.sp - s.depth * 2 - E.exitCost(s) < 6 || s.sp - s.depth * 2 - E.exitCost(s) < 3, pick: expert, tidy: true },
};

for (const race of Object.keys(E.RACES)) {
  console.log('==', E.RACES[race].name);
  for (const [name, p] of Object.entries(POLICIES)) {
    let falcon = 0, pass = 0, dead = 0, score = 0, depth = 0;
    for (let g = 0; g < games; g++) {
      const s = E.newRun(race, g * 7919 + 17), notes = new Set(name === '亂選' ? [] : ALL);
      for (let n = 0; n < 200 && s.mode !== 'over'; n++) {
        if (p.tidy && s.sp <= 5) { const i = s.bag.findIndex(k => E.ITEMS[k].eat); if (i >= 0) { E.act(s, { k: 'use', i }, notes); continue; } }
        let a;
        if (s.pending) {
          const low = s.bag.map((k, i) => [E.ITEMS[k].value, i]).sort((x, y) => x[0] - y[0])[0];
          if (E.ITEMS[s.pending].value > low[0]) { E.act(s, { k: 'drop', i: low[1] }, notes); a = { k: 'take' }; } else a = { k: 'skip' };
        } else if (s.mode === 'path') a = p.turn(s) ? { k: 'back' } : { k: 'path', i: R() * s.paths.length | 0 };
        else if (s.mode === 'return') a = { k: 'back' };
        else if (s.mode === 'encounter') a = p.pick(s, notes);
        else if (E.exitCost(s) >= s.sp) {
          const food = s.bag.findIndex(k => E.ITEMS[k].eat);
          const worst = s.bag.map((k, i) => [E.ITEMS[k].value / E.ITEMS[k].load, i]).sort((x, y) => x[0] - y[0])[0];
          a = food >= 0 && s.sp < s.max ? { k: 'use', i: food } : worst ? { k: 'drop', i: worst[1] } : { k: 'exit' };
        } else a = { k: 'exit' };
        E.act(s, a, notes);
      }
      if (s.mode !== 'over') throw new Error('沒有結束：' + s.mode + ' ' + JSON.stringify(s));
      falcon += s.seen.some(k => E.ENCOUNTERS[k].who.includes('falcon')); dead += s.dead; pass += s.score >= E.GOAL; score += s.score; depth += s.deepest;
    }
    const pct = n => (n / games * 100).toFixed(1) + '%';
    console.log(`${name.padEnd(6)} 通過 ${pct(pass)}　死亡 ${pct(dead)}　平均研究值 ${(score / games).toFixed(1)}　最深 ${(depth / games).toFixed(1)}　遇到幽風隼 ${pct(falcon)}`);
  }
}
