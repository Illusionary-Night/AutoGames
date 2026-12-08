// 腹中諸物遊玩數據統計。判讀規則見 feedback/telemetry.md。
// 用法：node scripts/stats.js [plays.csv]　不給檔名時讀 feedback/plays.url（試算表 plays 分頁發佈的 CSV 網址）
const fs = require('fs'), path = require('path');
const { replay } = require('./eerie-cultivation-replay.js');

function parseCsv(text) {
  const rows = [[]]; let cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter(r => r.some(x => x.trim()));
}

// 匿名編號的顯示名稱：預設取前四碼；feedback/players.json（只在本機）可替特定編號取名
function who(id) {
  const file = path.join(__dirname, '..', 'feedback', 'players.json');
  const names = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  return names[id] || `玩家 ${String(id).slice(0, 4)}`;
}

const pct = x => `${Math.round(x * 100)}%`;
// Wilson 95% 區間
function wilson(k, n) {
  if (!n) return '—';
  const z = 1.96, p = k / n, d = 1 + z * z / n, mid = (p + z * z / (2 * n)) / d, half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return `${pct(Math.max(0, mid - half))}–${pct(Math.min(1, mid + half))}`;
}
const byPlayer = list => { const m = new Map(); list.forEach(g => m.set(g.player, [...(m.get(g.player) || []), g])); return [...m.values()]; };
// 詭道不算贏也不算輸
const decided = g => g.over && g.why !== 'ghost';
const rate = list => list.filter(g => g.win).length / list.length;
function winLine(label, list) {
  list = list.filter(decided);
  if (!list.length) return `- ${label}：沒有資料`;
  const groups = byPlayer(list), mean = groups.reduce((t, g) => t + rate(g), 0) / groups.length;
  return `- ${label}：${list.length} 局、${groups.length} 人；逐人平均 ${pct(mean)}；全部局 ${pct(rate(list))}（95% 區間 ${wilson(list.filter(g => g.win).length, list.length)}${groups.length < list.length ? '，同一人的局不獨立，實際區間更寬' : ''}）`;
}
const tally = list => Object.entries(list.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join('、') || '無';

function load(text, now = Date.now()) {
  const [head, ...rows] = parseCsv(text);
  const skipped = { 引導局: 0, 重播不符: 0, 還在玩: 0, 測試列: 0, 沒有行動: 0 }, games = [];
  for (const r of rows) {
    const d = Object.fromEntries(head.map((k, i) => [k, r[i] || '']));
    const code = /^EC-(\d+)[TDS]$/.exec(d.code);
    if (!code || d.status === 'test') { skipped.測試列++; continue; }
    if (/^true$/i.test(d.tutorial)) { skipped.引導局++; continue; }
    if (!+d.steps) { skipped.沒有行動++; continue; }
    const over = d.status === 'over';
    // 一天內還有更新的未完局，先不算成放棄
    if (!over && now - Date.parse(d.updated) < 864e5) { skipped.還在玩++; continue; }
    let run;
    try { run = replay(d.record.replace(/^'/, '')); } catch (e) { skipped.重播不符++; continue; }
    const { s, steps } = run;
    if (steps.length !== +d.steps || steps.some(x => x.illegal || x.s.power !== x.rec.power || x.s.human !== x.rec.human) || over !== !!s.over) { skipped.重播不符++; continue; }
    games.push({ version: +code[1], date: d.updated, mode: d.mode, player: d.playerId, self: /^true$/i.test(d.self), nth: +d.playerGame, over, win: over && !!s.over.win, why: over ? s.over.why : '放棄', month: s.month, s, steps });
  }
  return { games, skipped, total: rows.length };
}

// 詭物：以「某一局某一月有提供」為一次機會。回傳每種詭物的提供／被選次數，與出現過各種合成的局數
function picks(list) {
  const item = {}, fused = {};
  for (const g of list) {
    const months = new Map();
    g.s.history.forEach(h => {
      if (h.action.type === 'event') return;
      const m = months.get(h.month) || { offers: h.offers, picked: new Set() };
      if (h.action.type === 'eat' || h.action.type === 'gorge') m.picked.add(h.offers[h.action.offer]);
      months.set(h.month, m);
    });
    months.forEach(m => m.offers.forEach(id => {
      const x = item[id] || (item[id] = { offered: 0, picked: 0, yes: [0, 0], no: [0, 0] });
      const hit = m.picked.has(id); x.offered++; if (hit) x.picked++;
      if (decided(g)) { const side = hit ? x.yes : x.no; side[1]++; if (g.win) side[0]++; }
    }));
    new Set(g.steps.flatMap(x => x.s.last.events.filter(e => e.fused).map(e => e.fused))).forEach(id => { fused[id] = (fused[id] || 0) + 1; });
  }
  return { item, fused };
}

function report({ games, skipped, total }) {
  const out = [`# 遊玩數據`, '', `共 ${total} 列，納入 ${games.length} 局。排除：${Object.entries(skipped).map(([k, n]) => `${k} ${n}`).join('、')}。`];
  const keys = [...new Set(games.map(g => `${g.version} ${g.mode}`))].sort();
  for (const key of keys) {
    const [version, mode] = key.split(' '), list = games.filter(g => g.version === +version && g.mode === mode), done = list.filter(g => g.over);
    out.push('', `## v${version} ${mode === 'deep' ? '深修（目標 20–35%）' : '淺修（目標 50–70%）'}`, '');
    out.push(`- 完局率：${pct(done.length / list.length)}（${done.length}/${list.length}，目標 ≥ 60%）`);
    out.push(winLine('通關率（完局）', done), winLine('通關率（不含每人首局）', done.filter(g => g.nth > 1)), winLine('第 1–3 局', done.filter(g => g.nth <= 3)), winLine('第 4 局以後', done.filter(g => g.nth > 3)));
    out.push(`- 敗因：${tally(done.filter(g => decided(g) && !g.win).map(g => g.why))}`);
    out.push(`- 結束月份（敗局）：${tally(done.filter(g => decided(g) && !g.win).map(g => `第${g.month}月`))}`);
    if (done.some(g => !decided(g))) out.push(`- 詭道（不計勝負）：${done.filter(g => !decided(g)).length} 局`);
    out.push(`- 放棄時的月份：${tally(list.filter(g => !g.over).map(g => `第${g.month}月`))}`);

    const E = require(`../games/eerie-cultivation/v${version}/engine.js`);
    const { item, fused } = picks(list);
    out.push('', '| 詭物 | 提供次數 | 被選比例 | 選了之後通關 | 沒選通關 |', '|---|---|---|---|---|');
    Object.entries(item).sort((a, b) => a[1].picked / a[1].offered - b[1].picked / b[1].offered).forEach(([id, x]) => {
      const w = ([k, n]) => (n ? `${pct(k / n)}（${n}）` : '—');
      out.push(`| ${E.ORGANS[id].name}${x.offered >= 30 && x.picked / x.offered < .08 ? ' ⚠' : ''} | ${x.offered} | ${pct(x.picked / x.offered)} | ${w(x.yes)} | ${w(x.no)} |`);
    });
    out.push('', '「選了／沒選之後通關」沒有控制月份與玩家程度，只用來找線索，不能直接當強弱。', '');
    const all = E.RECIPES.map(r => r[2]);
    out.push(`- 合成出現過的局數：${all.filter(id => fused[id]).sort((a, b) => fused[b] - fused[a]).map(id => `${E.ORGANS[id].name} ${fused[id]}`).join('、') || '無'}`);
    out.push(`- 沒人合成出來：${all.filter(id => !fused[id]).map(id => E.ORGANS[id].name).join('、') || '無'}`);
  }
  return out.join('\n');
}

// CSV 來源：指定的檔案，或 feedback/plays.url
async function source(file) {
  const urlFile = path.join(__dirname, '..', 'feedback', 'plays.url');
  if (file) return fs.readFileSync(file, 'utf8');
  if (!fs.existsSync(urlFile)) return null;
  const res = await fetch(fs.readFileSync(urlFile, 'utf8').trim());
  if (!res.ok) throw new Error(`下載失敗：HTTP ${res.status}`);
  return res.text();
}

module.exports = { decided, load, report, picks, wilson, source, parseCsv, who };
if (require.main === module) (async () => {
  const text = await source(process.argv[2]);
  if (text === null) return console.log('給一個 CSV 檔名，或把 plays 分頁發佈的 CSV 網址存到 feedback/plays.url');
  console.log(report(load(text)));
})().catch(e => { console.error(e.message); process.exit(1); });
