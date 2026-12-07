// 水晶森林手記 v2：觀察場景能看到什麼，再接劇情檢查沒有死路。用法：node scripts/sim/journal2-check.js
const dir = '../../games/crystal-journal/v2/';
const O = require(dir + 'observe.js'), S = require(dir + 'story.js');
const C = O.CFG, DT = 1 / 30;

// 每個時段挑一個目標；視線瞬間移動，是比真人更理想的玩家
const WINDOWS = [C.W1, C.W2, C.W3];
const PLANS = [['蝶', '紙頁', '不看'], ['影子', '落果', '閉眼', '不看'], ['蝶', '雲', '不看']];
const REST = { x: 20, y: 150 };
function inputFor(o, plan) {
  const w = WINDOWS.findIndex(x => o.t >= x[0] && o.t < x[1]);
  const target = w < 0 ? '不看' : plan[w], now = O.things(o);
  const at = { 蝶: C.TURN, 紙頁: now.paper, 影子: now.shadow, 落果: now.fruit, 雲: C.CLOUD }[target] || REST;
  return { x: at.x, y: at.y, shut: target === '閉眼', tap: target === '紙頁' || target === '落果' };
}
function play(elf, pick) {
  const o = O.newScene(elf);
  while (!o.done) O.update(o, DT, pick(o));
  return o;
}
const results = new Map();
for (const elf of [true, false]) {
  let most = 0;
  const all = new Set();
  for (const a of PLANS[0]) for (const b of PLANS[1]) for (const c of PLANS[2]) {
    const o = play(elf, s => inputFor(s, [a, b, c]));
    most = Math.max(most, o.notes.length);
    o.notes.forEach(n => all.add(n));
    results.set(elf + '|' + [...o.notes].sort() + '|' + [...o.flags].sort(), { elf, notes: o.notes, flags: o.flags });
  }
  console.log(`${elf ? '精靈' : '瑟納利恩'}：依時段挑目標，一趟最多記下 ${most} 件；全部試過可得 ${[...all].join(',')}`);
}

// 同一時段兩邊都想拿：前半段看一個、後半段換另一個
let both = 0;
for (let w = 0; w < 3; w++) {
  const pairs = [['蝶', '紙頁'], ['影子', '落果'], ['蝶', '雲']][w];
  for (const [first, second] of [pairs, [...pairs].reverse()]) {
    for (let cut = .1; cut < 3.5; cut += .1) {
      const o = play(false, s => {
        const plan = ['不看', '不看', '不看'];
        plan[w] = s.t < WINDOWS[w][0] + cut ? first : second;
        return inputFor(s, plan);
      });
      if (o.notes.length > 1) { both++; console.log(`  時段 ${w + 1} 兩件都拿到：先${first} ${cut.toFixed(1)}s 再${second} → ${o.notes}`); break; }
    }
  }
}
console.log('同一時段能兩件都拿的組合：', both);
const stare = play(false, o => ({ x: C.CLOUD.x, y: C.CLOUD.y, shut: false, tap: false }));
const dodge = play(false, o => ({ x: C.CLOUD.x, y: C.CLOUD.y, shut: o.dive > 0 && o.dive < 1, tap: false }));
console.log('一直盯雲：', stare.flags.join(',') || '無事', '／俯衝時閉眼：', dodge.flags.join(',') || '無事');

// 劇情：接上每一種觀察結果走遍所有選法
let ends = 0, dead = 0;
const got = new Set(), seen = new Set();
const clone = r => ({ ...r, flags: new Set(r.flags), done: new Set(r.done), notes: new Set(r.notes) });
function walk(run, obs) {
  if (run.scene === 'tree' && !run.watched) { run = clone(run); S.observed(run, obs.notes, obs.flags); }
  const key = [run.scene, [...run.flags].sort(), [...run.done].sort(), [...run.notes].sort(), [...run.known]].join('|');
  if (seen.has(key)) return;
  seen.add(key);
  run.notes.forEach(n => got.add(n));
  if (run.scene === 'end') { ends++; return; }
  const list = S.choices(run);
  if (!list.length) { dead++; return; }
  for (const { i } of list) { const next = clone(run); S.choose(next, i); walk(next, obs); }
}
for (const known of [[], Object.keys(S.NOTES)]) {
  for (const obs of results.values()) {
    const run = S.newRun(known);
    S.choose(run, obs.elf ? 0 : 1);
    walk(run, obs);
  }
}
const missing = Object.keys(S.NOTES).filter(n => !got.has(n));
console.log(`劇情：結局 ${ends} 種狀態，死路 ${dead}，拿不到的手記 ${missing.join(',') || '無'}`);
