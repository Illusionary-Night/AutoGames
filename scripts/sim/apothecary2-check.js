// 營地藥劑師 v2：時限、分析、各解法、森林配藥、隨機走訪
// 用法：node scripts/sim/apothecary2-check.js
const G = require('../../games/apothecary-camp/v2/game.js');
const assert = (c, m) => { if (!c) throw new Error(m); };
const stageName = s => G.STAGES[Math.min(3, G.stage(s))].name;

function trip(s, place, notes, picks, withPatient) {
  assert(G.travel(s, place, withPatient), '無法出發 ' + place);
  G.observed(s, notes);
  picks.forEach(p => assert(G.gather(s, p), '無法採 ' + p));
  if (!withPatient) G.goBack(s);
}
function report(name, s) { console.log(`${name}：${s.result.title}｜用了 ${s.elapsed} 天｜結束時${stageName(s)}`); }

let s = G.newRun();
trip(s, 'forest', ['memory'], ['fruit']);
assert(s.inert.includes('fruit') && s.notes.includes('barrier') && s.said.includes('同伴'), '無容器應失效並給提示');

s = G.newRun();
trip(s, 'desert', ['coat', 'trail'], ['safe']);
trip(s, 'forest', ['memory', 'shadow'], ['fruit', 'fur']);
assert(G.study(s, 'fruit') && G.study(s, 'fur'), '分析');
G.toBrew(s); G.dose(s, ['fruit', 'fur'], 'dawn'); report('先取塗層、分析兩樣', s);
assert(s.result.halted && G.next(s) && s.phase === 'end', '應結束');

s = G.newRun();
trip(s, 'forest', ['memory'], ['meat']);
trip(s, 'desert', ['coat'], ['lure']);
trip(s, 'forest', [], ['fruit']);
G.toBrew(s); G.dose(s, ['fruit'], 'sleep'); report('兔肉引蟻（三趟）', s);

for (const rest of [false, true]) {
  s = G.newRun();
  trip(s, 'forest', ['memory', 'shadow'], ['fruit', 'fur'], true);
  assert(G.toBrew(s) && G.dose(s, ['fruit', 'fur'], 'dawn') && s.phase === 'leave' && G.leave(s, rest), '森林配藥');
  report(`森林裡配藥、${rest ? '睡過再走' : '馬上走'}`, s);
}

// 在林裡配藥失敗，剩下靠靈子的素材回程一樣失效
s = G.newRun();
trip(s, 'forest', ['memory', 'shadow'], ['fur', 'fruit'], true);
G.toBrew(s); G.dose(s, ['fur'], 'dawn'); G.next(s);
assert(s.phase === 'camp' && !s.bag.includes('fruit') && s.inert.includes('fruit'), '回程應剝離');

// 現場解析要能在結界剝離之前看到提示
s = G.newRun();
G.travel(s, 'forest'); G.observed(s, []); G.gather(s, 'fruit');
assert(G.study(s, 'fruit') && s.phase === 'gather' && s.said.includes('衰退'), '現場解析');
G.goBack(s);
assert(s.inert.includes('fruit') && !G.study(s, 'fruit') && s.elapsed === 1.5, '失效物不能解析');

// 一直拖就全白，不可逆
s = G.newRun();
let n = 0;
while (s.phase !== 'end') { assert(n++ < 20, '沒有結束'); trip(s, 'desert', [], []); }
assert(s.result.lost && !G.toBrew(s) && !G.travel(s, 'forest'), '全白後不能再行動');
console.log(`空跑 ${n} 趟後：${s.result.title}（期限 ${G.LIMIT} 天）`);

let seed = 7;
const R = m => (seed = (seed * 48271) % 2147483647) % m;
const NOTE_IDS = Object.keys(G.NOTES), ends = {};
for (let g = 0; g < 30000; g++) {
  const r = G.newRun();
  let steps = 0;
  while (r.phase !== 'end') {
    assert(steps++ < 200, '卡住：' + JSON.stringify(r));
    if (r.phase === 'camp') {
      const a = R(6), items = [...r.bag, ...r.inert];
      if (a < 2) G.travel(r, a ? 'forest' : 'desert');
      else if (a === 2) G.travel(r, 'forest', true);
      else if (a === 3 && items.length) G.study(r, items[R(items.length)]) || G.toBrew(r);
      else G.toBrew(r);
    } else if (r.phase === 'watch') G.observed(r, NOTE_IDS.filter(() => R(4) === 0));
    else if (r.phase === 'gather') {
      const o = G.gatherOptions(r);
      if (o.length && R(3) && G.gather(r, o[R(o.length)].id)) continue;
      if (r.withPatient && R(2)) G.toBrew(r); else G.goBack(r);
    } else if (r.phase === 'brew') assert(G.dose(r, r.bag.slice(0, R(4)), Object.keys(G.TIMES)[R(3)]), '配藥失敗');
    else if (r.phase === 'leave') G.leave(r, R(2) === 0);
    else if (r.phase === 'result') { assert(!/undefined/.test(r.result.text), '文字缺漏'); G.next(r); }
  }
  ends[r.result.title] = (ends[r.result.title] || 0) + 1;
}
console.log('隨機 30000 局結局：', ends);
