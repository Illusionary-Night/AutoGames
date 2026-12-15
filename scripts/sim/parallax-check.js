// 視差 v1 檢查：模擬三種玩法走完六天，確認規則不卡死、地圖會縮小、日記會被改寫。用法：node scripts/sim/parallax-check.js
const path = require('path');
const v1 = path.join(__dirname, '../../games/parallax/v1');
require(path.join(v1, 'content.js')); require(path.join(v1, 'engine.js'));
const P = globalThis.Parallax, C = globalThis.ParallaxContent;
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };

function run(strategy) {
  const st = P.create(); st.phase = 'day';
  let guard = 0;
  while (st.phase !== 'end' && guard++ < 500) {
    if (st.phase === 'night') { P.finishNight(st); continue; }
    if (st.phase === 'day') st.phase = 'play';
    if (strategy === 'rest' && st.eyes === 'open') P.toggleEyes(st);
    if (st.eyes === 'closed') { P.stay(st); if (strategy !== 'rest') P.toggleEyes(st); continue; }
    const ns = P.nodes(st); const pick = strategy === 'look' ? ns[guard % ns.length] : ns[0];
    const r = P.visit(st, pick);
    if (r.type === 'scene') P.choose(st, r.scene, strategy === 'look' ? 'look' : 'ignore');
    else if (st.refuse[pick] > 0) { /* 被擋下不耗時段；換下一個地方 */ if (guard % 7 === 0) { P.toggleEyes(st); } if (P.nodes(st).length) {} }
  }
  return st;
}
for (const s of ['look', 'ignore', 'rest']) {
  const st = run(s);
  ok(st.phase === 'end', `${s}：六天內走完`);
  ok(st.diary.length === 6, `${s}：日記 6 篇（實際 ${st.diary.length}）`);
  ok(P.nodes({ ...st, eyes: 'open' }).length < Object.keys(C.NODES).length, `${s}：地圖有縮小`);
  console.log(`${s.padEnd(7)} S${st.S} R${st.R} L${st.L} D${st.D}  地圖剩 ${P.nodes({ ...st, eyes: 'open' }).join('、')}`);
}
// 日記改寫：第 1 天的早餐在第 1 天與第 6 天內容不同
const a = P.create(); a.day = 1; const e = { day: 1, facts: ['breakfast_mom'] };
const first = P.entryLines(a, e).join('|'); a.day = 6; const last = P.entryLines(a, e).join('|');
ok(first !== last, '日記內容會隨時間改變'); console.log('第1天：', first, '\n第6天：', last.replace(/\n/g, ' / '));
// 文字階段齊全
for (const [n, list] of Object.entries(C.SCENES)) for (const sc of list) { ok(sc.open.length >= 1 && sc.closed.length >= 1, sc.id + ' 缺文字'); ok(sc.look && sc.ignore, sc.id + ' 缺選項'); }
// 第二章遠處會被擋、第四次後消失
const b = P.create(); b.day = 4; b.phase = 'play';
let last2; for (let i = 0; i < 4; i++) last2 = P.visit(b, 'store');
ok(last2.type === 'refuse' && b.gone.store, '擋四次後便利商店消失');
console.log(bad ? `失敗 ${bad} 項` : '全部通過'); process.exit(bad ? 1 : 0);
