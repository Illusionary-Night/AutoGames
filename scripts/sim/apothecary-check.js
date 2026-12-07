// 營地藥劑師：觀察場景取捨、結界規矩、各解法走得通、任何配方都有反應
// 用法：node scripts/sim/apothecary-check.js
const dir = '../../games/apothecary-camp/v1/';
const G = require(dir + 'game.js'), Nest = require(dir + 'nest.js');
const assert = (c, m) => { if (!c) throw new Error(m); };
const DT = 1 / 30;

// 蟻巢：每個時段挑一件，一趟最多幾件；同一時段能不能兩件都拿
const C = Nest.CFG, WIN = [C.W1, C.W2, C.W3];
const PAIRS = [['trail', 'wake'], ['coat', 'greed'], ['venom', 'trail']];
function at(o, target) {
  const now = Nest.things(o);
  return { trail: C.TRAIL, wake: now.ball, coat: C.WALL, greed: C.GEM, venom: C.PREY }[target] || { x: 200, y: 40 };
}
function play(pick) {
  const o = Nest.newScene();
  while (!o.done) { const p = pick(o); Nest.update(o, DT, { x: p.x, y: p.y, shut: !!p.shut, tap: false }); }
  return o;
}
let most = 0, leaks = 0;
const got = new Set();
for (const a of PAIRS[0]) for (const b of PAIRS[1]) for (const c of PAIRS[2]) {
  const o = play(s => { const w = WIN.findIndex(x => s.t >= x[0] && s.t < x[1]); return at(s, [a, b, c][w]); });
  most = Math.max(most, o.notes.length); o.notes.forEach(n => got.add(n));
}
for (let w = 0; w < 3; w++) for (const [x, y] of [PAIRS[w], [...PAIRS[w]].reverse()]) {
  for (let cut = .1; cut < 4; cut += .1) {
    const o = play(s => at(s, s.t >= WIN[w][0] && s.t < WIN[w][1] ? (s.t < WIN[w][0] + cut ? x : y) : null));
    if (o.notes.length > 1) { leaks++; break; }
  }
}
const stare = play(s => C.GEM), dodge = play(s => ({ ...C.GEM, shut: s.strike > 0 && s.strike < 1 }));
console.log(`蟻巢：一趟最多 ${most} 件，可得 ${[...got].join(',')}；同時段兩件都拿的組合 ${leaks}；盯寶石 ${stare.flags.join() || '無事'}／閉眼 ${dodge.flags.join() || '無事'}`);

// 解法
function trip(s, place, notes, picks) {
  assert(G.travel(s, place), '無法出發 ' + place);
  G.observed(s, notes);
  picks.forEach(p => assert(G.gather(s, p), '無法採 ' + p));
  G.goBack(s);
}
let s = G.newRun();
trip(s, 'forest', ['memory'], ['fruit']);
assert(!s.bag.includes('fruit') && s.inert.includes('fruit') && s.notes.includes('barrier'), '沒有容器時果子應失效');
s = G.newRun();
trip(s, 'desert', ['coat', 'trail'], ['safe']);
trip(s, 'forest', ['memory', 'shadow'], ['fruit', 'fur']);
assert(s.bag.includes('fruit') && s.bag.includes('fur'), '有容器時應帶得出來');
G.toBrew(s); assert(G.dose(s, ['fruit', 'fur'], 'dawn'), '配藥');
console.log('解法一（先荒漠取塗層，再進森林）：', s.result.title);
s = G.newRun();
trip(s, 'forest', ['memory'], ['meat']);
trip(s, 'desert', ['coat'], ['lure']);
trip(s, 'forest', [], ['fruit']);
G.toBrew(s); G.dose(s, ['fruit'], 'sleep');
console.log('解法二（用兔肉引開蟻群）：', s.result.title, '第', s.day, '天');
s = G.newRun();
trip(s, 'forest', ['memory'], ['fruit']);
assert(G.bring(s), '帶人進森林');
console.log('解法三（扶病人進森林）：', s.result.title);

// 任何配方、時機都有反應
const items = Object.keys(G.ITEMS);
const combos = [[]];
for (let i = 0; i < items.length; i++) {
  combos.push([items[i]]);
  for (let j = i + 1; j < items.length; j++) { combos.push([items[i], items[j]]); for (let k = j + 1; k < items.length; k++) combos.push([items[i], items[j], items[k]]); }
}
const titles = {};
for (const c of combos) for (const t of Object.keys(G.TIMES)) {
  const r = G.newRun(); r.bag = [...c]; G.toBrew(r);
  assert(G.dose(r, c, t) && r.result.text.length > 30 && !/undefined/.test(r.result.text), '配方沒有反應 ' + c);
  titles[r.result.title] = (titles[r.result.title] || 0) + 1;
}
console.log(`配方 ${combos.length} 組 × 3 時機都有反應：`, titles);

// 隨機亂走不會卡住
let seed = 3;
const R = n => (seed = (seed * 48271) % 2147483647) % n;
const NOTE_IDS = Object.keys(G.NOTES);
let ends = 0;
for (let g = 0; g < 20000; g++) {
  const r = G.newRun();
  let n = 0;
  while (r.phase !== 'end') {
    assert(n++ < 60, '卡住：' + JSON.stringify(r));
    if (r.phase === 'camp') {
      const a = R(5);
      if (a < 2) G.travel(r, a ? 'forest' : 'desert') || G.toBrew(r); else if (a === 2) G.bring(r) || G.toBrew(r); else G.toBrew(r);
    } else if (r.phase === 'watch') G.observed(r, NOTE_IDS.filter(() => R(4) === 0 ));
    else if (r.phase === 'gather') { const o = G.gatherOptions(r); if (!(o.length && R(3) && G.gather(r, o[R(o.length)].id))) G.goBack(r); }
    else if (r.phase === 'brew') G.dose(r, r.bag.slice(0, R(4)), Object.keys(G.TIMES)[R(3)]);
    else if (r.phase === 'result') R(2) ? G.revisit(r) || G.finish(r) : G.finish(r);
  }
  ends++;
}
console.log('隨機走完', ends, '局');
