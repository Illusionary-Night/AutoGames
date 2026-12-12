// 重播《腹中諸物》v2 起的遊玩紀錄並核對修為與人性。用法：node scripts/eerie-cultivation-replay.js <紀錄.txt>
const fs = require('fs');
let E;
// v36 起位置標記是天干地支（引擎的 LABELS）；更早的版本是 A–P，v2 是「甲1」這種
const cellOf = t => (E.LABELS ? E.LABELS.indexOf(t[0]) : /[A-P]/.test(t[0]) ? 'ABCDEFGHIJKLMNOP'.indexOf(t[0]) : '甲乙丙丁'.indexOf(t[0]) * 4 + (+t[1] - 1));

function parse(line) {
  const m = line.match(/^M(\d+) \[[^\]]*\] (.+?) → 修為(\d+) 人性(\d+)/);
  if (!m) return null;
  return { month: +m[1], what: m[2], power: +m[3], human: +m[4] };
}
function action(s, what) {
  let m;
  if (what === '走進天門') return { type: 'ascend' };   // v38 起
  if (what === '讓他住下') return { type: 'host' };      // v38 起：鬼線
  // v40 詭道之後：挑哪一碗、吐掉哪一格
  if ((m = what.match(/^挑碗 (甲|乙)(?: 吐 (\S+))?$/))) return { type: 'event', pick: m[1] === '甲' ? 'a' : 'b', ...(m[2] ? { drop: cellOf(m[2]) } : {}) };
  if (what === '餵他') return { type: 'feed' };
  if (what === '引劫') return { type: 'aim' };
  if ((m = what.match(/^封脈 (\S+)$/))) return { type: 'pin', cell: cellOf(m[1]) };
  if (what === '靜坐') return { type: 'rest' };
  if ((m = what.match(/^靜坐 眠 (\S+)$/))) return { type: 'rest', sleep: cellOf(m[1]) };
  if ((m = what.match(/^剜 (\S+)$/))) return { type: 'cut', cell: cellOf(m[1]) };
  if ((m = what.match(/^異事 .+→(.+)$/))) return { type: 'event', pick: E.EVENTS[s.event].a[0] === m[1] ? 'a' : 'b' };
  m = what.match(/^(狂吞|吞) (.+) @(\S+)$/);
  return { type: m[1] === '狂吞' ? 'gorge' : 'eat', offer: E.offers(s).findIndex(id => E.ORGANS[id].name === m[2]), cell: cellOf(m[3]) };
}
function replay(text, skip = () => false) {
  const lines = text.trim().split(/\r?\n/), head = lines[0];
  E = require(`../games/eerie-cultivation/v${head.match(/EC-(\d+)/)?.[1] || 2}/engine.js`);
  let s = E.create(+head.match(/種子 (\d+)/)[1], head.includes('引導'), head.includes('深修'));
  // 從首頁「詭道之後」進來的局帶著起始盤面
  const from = lines.find(l => l.startsWith('起盤 '));
  if (from) { s = JSON.parse(from.slice(3)); s.cells.g = s.graph; }
  const steps = [];
  for (const line of lines.slice(1)) {
    const rec = parse(line);
    if (!rec || (s.over && rec.what !== '走進天門' && rec.what !== '讓他住下')) continue;
    const a = action(s, rec.what);
    if (skip(rec, a)) continue;
    if (!E.legal(s, a)) { steps.push({ rec, illegal: true }); break; }
    s = E.step(s, a);
    steps.push({ rec, a, s });
  }
  return { s, steps };
}
module.exports = { replay };
if (require.main === module) {
  const { s, steps } = replay(fs.readFileSync(process.argv[2], 'utf8'));
  const bad = steps.filter(x => x.illegal || x.s.power !== x.rec.power || x.s.human !== x.rec.human);
  console.log(`重播 ${steps.length} 步，不一致 ${bad.length} 步；結果 ${s.over ? s.over.why : '進行中'}　修為 ${s.power}　人性 ${s.human}`);
  bad.slice(0, 3).forEach(x => console.log(x.rec, x.s && [x.s.power, x.s.human]));
}
