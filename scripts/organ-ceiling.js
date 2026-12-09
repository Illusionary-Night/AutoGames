// 物品強度上限表：每件詭物「單件、最佳擺法、一個月」最多能產出多少修為
// 用法：node scripts/organ-ceiling.js [版本資料夾，預設最新]
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'games', 'eerie-cultivation');
const ver = process.argv[2] || fs.readdirSync(root).filter(d => /^v\d+$/.test(d)).sort((a, b) => a.slice(1) - b.slice(1)).pop();
const E = require(path.join(root, ver, 'engine.js'));
const mk = (id, born, age = 18) => ({ id, age, eaten: 0, boost: 0, born });
// 取得各種丹田（淺修／深修、幾個種子）裡出現過的最大鄰居數
let graphs = [];
for (let seed = 1; seed <= 20; seed++) for (const deep of [false, true]) graphs.push(E.create(seed, false, deep).graph);
const FILL = ['keep', 'idol', 'grass', 'bone', 'eye'];
const rows = [];
for (const id of Object.keys(E.ORGANS)) {
  if (['scar', 'closed'].includes(id)) continue;
  let best = 0, where = '';
  for (const g of graphs) for (let i = 0; i < g.adj.length; i++) for (const f of FILL) {
    const deg = g.adj[i].length;
    for (let k = 0; k <= deg; k++) {
      const cells = g.adj.map(() => null); cells.g = g;
      cells[i] = mk(id, 1);
      g.adj[i].slice(0, k).forEach((j, n) => { cells[j] = mk(f, 2 + n, 18); });
      const o = E.outputs(cells)[i];
      if (o > best) { best = o; where = `${k} 個鄰居（${f}）`; }
    }
  }
  const def = E.ORGANS[id];
  rows.push([id, def.name, def.fused ? (def.blight ? '孽' : '合') : '基', best, where]);
}
rows.sort((a, b) => ({ 基: 0, 合: 1, 孽: 2 }[a[2]] - { 基: 0, 合: 1, 孽: 2 }[b[2]]) || a[3] - b[3]);
console.log(`# 單件產出上限（${ver}；鄰居用簡單填充物試過 ${FILL.join('、')}，隨全盤變化的物品只是約數）\n`);
console.log('| 類 | 詭物 | 上限 | 達成條件 |\n|---|---|---|---|');
rows.forEach(r => console.log(`| ${r[2]} | ${r[1]} | ${r[3]} | ${r[4]} |`));
console.log('\n註：只算「一個月的產出」。屍丹是第 3 月炸開一次 +36，不走一般產出；命燈、肉瘤、膿眼、餓鬼靠效果不靠產出。');
console.log('千面、人面、讒口這類看鄰居的，上限是丹田最多 5 個鄰居時的值；銅鏡、百衲衣看全盤，這裡只是約數。');
