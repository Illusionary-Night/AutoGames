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
    let { s, steps } = run;
    if (steps.length !== +d.steps || steps.some(x => x.illegal || x.s.power !== x.rec.power || x.s.human !== x.rec.human) || over !== !!s.over) { skipped.重播不符++; continue; }
    // 走進天門之後是另一種模式：一般統計只看到第 18 月為止，無盡只記撐過幾劫
    const gate = steps.findIndex(x => x.a && (x.a.type === 'ascend' || x.a.type === 'host'));
    let sky = null, ghost = null, ended = over;
    if (gate >= 0) {
      if (s.sky) sky = { depth: s.sky.k - 1, over, why: over ? s.over.why : '進行中' };
      else ghost = { over, why: over ? s.over.why : '進行中', host: s.ghost ? s.ghost.host.length : 0 };
      steps = steps.slice(0, gate); s = steps[gate - 1].s; ended = true;
    }
    games.push({ sky, ghost, version: +code[1], date: d.updated, mode: d.mode, player: d.playerId, self: /^true$/i.test(d.self), nth: +d.playerGame, over: ended, win: ended && !!s.over.win, why: ended ? s.over.why : '放棄', month: s.month, s, steps });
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

// 新手／老手：看這一局是該玩家的第幾局
const NEWBIE = 3, isNewbie = g => g.nth <= NEWBIE;

// 詭物收益：重算每一步各件詭物的產出（修為），人性則從事件文字歸給開頭寫到的那件詭物。
// 傳回 { item: {id: {games, months, power, human, cost}}, check: [對得上的步數, 總步數] }
//   power＝這件詭物產出的修為合計（含屍丹炸開）；months＝在體內且醒著的月數合計
//   human＝它在體內帶來的人性增減；cost＝取得它付的人性（吞下、糾纏）
function yields(list) {
  const item = {}, check = [0, 0];
  const of = id => item[id] || (item[id] = { games: 0, months: 0, power: 0, human: 0, cost: 0 });
  for (const g of list) {
    const E = require(`../games/eerie-cultivation/v${g.version}/engine.js`);
    const ids = Object.fromEntries(Object.entries(E.ORGANS).map(([id, o]) => [o.name, id]));
    ids['後娘的髮簪'] = 'keep';
    const isOrgan = o => !!o && o.id !== 'scar' && o.id !== 'closed', seen = new Set();
    let prev = E.create(g.s.seed, false, g.s.deep);
    for (const { a, s } of g.steps) {
      const events = s.last.events.map(e => e.text);
      if (a.type !== 'event') {
        // 行動做完、運轉之前的盤面
        const cells = prev.cells.map(o => (o ? { ...o, asleep: false } : o)); cells.g = prev.graph;
        if (a.type === 'eat' || a.type === 'gorge') cells[a.cell] = { id: s.history.at(-1).offers[a.offer], age: 0, eaten: 0, boost: 0, born: 1e9, ...(prev.spent ? { fake: true } : {}) };
        else if (a.type === 'cut') cells[a.cell] = null;
        else if (a.sleep !== undefined) cells[a.sleep].asleep = true;
        const out = E.outputs(cells), base = out.reduce((x, y) => x + y, 0);
        // 人性低時整體產出多兩成；用實際增加量判斷這一步有沒有加成
        const blast = events.filter(t => /炸開了，修為 \+36/.test(t)).length * 36, got = s.power - prev.power - blast;
        const factor = base && got === Math.floor(base * 1.2) ? 1.2 : 1;
        check[1]++; if (got === Math.floor(base * factor)) check[0]++;
        cells.forEach((o, i) => { if (!isOrgan(o)) return; seen.add(o.id); if (!o.asleep) { of(o.id).months++; of(o.id).power += out[i] * factor; } });
        if (blast) of('corpse').power += blast;
      }
      for (const t of events) {
        const born = /長成了一個東西——([^。]+)。人性 −(\d+)/.exec(t);
        if (born && ids[born[1]]) { of(ids[born[1]]).cost += +born[2]; seen.add(ids[born[1]]); continue; }
        const named = [...t.matchAll(/([\u4e00-\u9fff的]+?)\([^)]*\)/g)].map(m => m[1]);
        const find = n => ids[n] || ids[Object.keys(ids).find(k => n.endsWith(k))];
        const id = named.map(find).find(Boolean) || (/紙替身替你燒了/.test(t) ? 'paper' : /替身偶替你燒了/.test(t) ? 'doll' : null);
        if (!id) continue;
        const eat = /吞下[^，]+，人性 −(\d+)/.exec(t);
        if (eat) { of(id).cost += +eat[1]; continue; }
        if (/剜出了/.test(t)) continue;
        const back = /替你燒了，人性回到 (\d+)/.exec(t);
        if (back) { of(id).human += +back[1]; continue; }
        const m = /人性 ([+−])(\d+)/.exec(t);
        if (m) of(id).human += (m[1] === '+' ? 1 : -1) * +m[2];
      }
      prev = s;
    }
    seen.forEach(id => of(id).games++);
  }
  return { item, check };
}

// 異事抉擇：每個事件兩邊各被選幾次、選了之後的通關。回傳 [{id, title, seen, a:{label, n, win, done}, b:{…}}]，出現多的在前
function choices(list) {
  const found = {};
  for (const g of list) {
    const E = require(`../games/eerie-cultivation/v${g.version}/engine.js`);
    g.steps.forEach(({ a }, i) => {
      if (a.type !== 'event' || !i) return;
      const id = g.steps[i - 1].s.event, ev = E.EVENTS && E.EVENTS[id];
      if (!ev) return;
      const x = found[id] || (found[id] = { id, title: ev.title, seen: 0, a: { label: ev.a[0], n: 0, win: 0, done: 0 }, b: { label: ev.b[0], n: 0, win: 0, done: 0 } });
      const side = x[a.pick];
      x.seen++; side.n++;
      if (decided(g)) { side.done++; if (g.win) side.win++; }
    });
  }
  return Object.values(found).sort((p, q) => q.seen - p.seen);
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
    const sky = list.filter(g => g.sky);
    if (sky.length) out.push(`- 走進天門：${sky.length} 局，撐過劫數 ${tally(sky.map(g => `${g.sky.depth}劫`))}；結束原因 ${tally(sky.map(g => g.sky.why))}`);
    const ghost = games.filter(g => g.ghost);
    if (ghost.length) out.push(`- 詭道之後：${ghost.length} 局，結果 ${tally(ghost.map(g => g.ghost.why))}`);

    const E = require(`../games/eerie-cultivation/v${version}/engine.js`);
    const { item, fused } = picks(list);
    out.push('', '| 詭物 | 提供次數 | 被選比例 | 選了之後通關 | 沒選通關 |', '|---|---|---|---|---|');
    Object.entries(item).sort((a, b) => a[1].picked / a[1].offered - b[1].picked / b[1].offered).forEach(([id, x]) => {
      const w = ([k, n]) => (n ? `${pct(k / n)}（${n}）` : '—');
      out.push(`| ${E.ORGANS[id].name}${x.offered >= 30 && x.picked / x.offered < .08 ? ' ⚠' : ''} | ${x.offered} | ${pct(x.picked / x.offered)} | ${w(x.yes)} | ${w(x.no)} |`);
    });
    out.push('', '「選了／沒選之後通關」沒有控制月份與玩家程度，只用來找線索，不能直接當強弱。', '');
    // 新手與老手分開看被選比例
    const young = list.filter(isNewbie), old = list.filter(g => !isNewbie(g)), a = picks(young).item, b = picks(old).item;
    const share = x => (x ? `${pct(x.picked / x.offered)}（${x.offered}）` : '—');
    out.push(`### 新手（第 1–${NEWBIE} 局，${young.length} 局、${byPlayer(young).length} 人）與老手（${old.length} 局、${byPlayer(old).length} 人）`, '');
    out.push(winLine('新手通關率', young.filter(g => g.over)), winLine('老手通關率', old.filter(g => g.over)), '', '| 詭物 | 新手被選（提供次數） | 老手被選（提供次數） |', '|---|---|---|');
    Object.keys(item).sort((x, y) => item[y].picked / item[y].offered - item[x].picked / item[x].offered).forEach(id => out.push(`| ${E.ORGANS[id].name} | ${share(a[id])} | ${share(b[id])} |`));
    const asked = choices(list), side = (x, n) => `${x.label} ${pct(x.n / n)}（${x.n}）`, after = x => (x.done ? `${pct(x.win / x.done)}（${x.done}）` : '—');
    out.push('', '### 異事抉擇', '', '| 異事 | 遇到次數 | 甲 | 選甲後通關 | 乙 | 選乙後通關 |', '|---|---|---|---|---|---|');
    asked.forEach(e => out.push(`| ${e.title} | ${e.seen} | ${side(e.a, e.seen)} | ${after(e.a)} | ${side(e.b, e.seen)} | ${after(e.b)} |`));
    const y = yields(list), per = (v, n) => (n ? (v / n).toFixed(1) : '—');
    out.push('', '### 詭物收益（所有出現過的詭物，含合成物）', '', '| 詭物 | 出現局數 | 修為合計 | 每件每月修為 | 每局人性（在體內） | 每局取得代價 |', '|---|---|---|---|---|---|');
    Object.entries(y.item).filter(([, x]) => x.games).sort((p, q) => q[1].power - p[1].power).forEach(([id, x]) => out.push(`| ${E.ORGANS[id].name} | ${x.games} | ${Math.round(x.power)} | ${per(x.power, x.months)} | ${per(x.human, x.games)} | ${x.cost ? '−' + per(x.cost, x.games) : '0'} |`));
    out.push('', `收益是從紀錄重算的：${y.check[0]}／${y.check[1]} 步的修為合計和實際一致。人性是事件上寫的數字，超過上限被浪費掉的部分也算在內。`, '');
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

module.exports = { decided, load, report, picks, choices, yields, isNewbie, wilson, source, parseCsv, who };
if (require.main === module) (async () => {
  const text = await source(process.argv[2]);
  if (text === null) return console.log('給一個 CSV 檔名，或把 plays 分頁發佈的 CSV 網址存到 feedback/plays.url');
  console.log(report(load(text)));
})().catch(e => { console.error(e.message); process.exit(1); });
