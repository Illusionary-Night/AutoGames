// 把遊玩數據畫成圖表網頁。平常雙擊 scripts/stats.cmd，由本機伺服器（watch.js）每次開啟時重抓資料。
// 也可以 node scripts/stats-html.js [plays.csv] 存成 feedback/stats.html（已列入 .gitignore，只放本機）。頁面裡玩家只以代號顯示（前四碼或你在 players.json 取的名字），不含完整編號。
const fs = require('fs'), path = require('path');
const { decided, load, picks, choices, yields, isNewbie, wilson, source, who } = require('./stats.js');
const ROOT = path.join(__dirname, '..');
const engine = v => require(`../games/eerie-cultivation/v${v}/engine.js`);
// 規則相同（引擎除第一行說明外一致）的版本合併看
// 引擎標了「@規則同 vNN」的版本（只改引導局等）和那一版合併
const rules = v => { const same = /@規則同 v(\d+)/.exec(fs.readFileSync(path.join(ROOT, 'games', 'eerie-cultivation', `v${v}`, 'engine.js'), 'utf8')); return same ? rules(+same[1]) : text(v); };
const text = v => fs.readFileSync(path.join(ROOT, 'games', 'eerie-cultivation', `v${v}`, 'engine.js'), 'utf8').replace(/\r\n/g, '\n').split('\n').slice(1).filter(l => !l.includes('@結局別名')).join('\n');

// 結果分類固定順序與顏色；其他敗因併成一類
const OUTCOMES = [['win', '通關'], ['beast', '化詭（人性歸零）'], ['thunder', '修為不足'], ['heart', '心劫'], ['other', '其他敗因'], ['quit', '中途放棄'], ['ghost', '詭道（不計勝負）']];
const kindOf = g => (!g.over ? 'quit' : g.win ? 'win' : ['beast', 'thunder', 'heart', 'ghost'].includes(g.why) ? g.why : 'other');

// 每位玩家各自的成績；first 是他的前 3 局
function byPlayer(list, authors) {
  const share = l => [l.filter(g => g.win).length, l.filter(decided).length];
  return [...new Set(list.map(g => g.player))].map(id => {
    const mine = list.filter(g => g.player === id);
    return { name: who(id), author: authors.has(id), games: mine.length, all: share(mine), first: share(mine.filter(g => g.nth <= 3)), later: share(mine.filter(g => g.nth > 3)), month: Math.round(10 * mine.reduce((t, g) => t + g.month, 0) / mine.length) / 10 };
  }).sort((a, b) => b.games - a.games);
}

function summarise(label, mode, list, authors) {
  const done = list.filter(decided), wins = done.filter(g => g.win).length, E = engine(list[0].version);
  const { item, fused } = picks(list);
  const outcomes = OUTCOMES.map(([k]) => list.filter(g => kindOf(g) === k).length);
  const months = Array.from({ length: 18 }, (_, i) => done.filter(g => !g.win && g.month === i + 1).length);
  const items = Object.entries(item).map(([id, x]) => ({ name: E.ORGANS[id].name, offered: x.offered, picked: x.picked, win: x.yes, lose: x.no })).sort((a, b) => b.picked / b.offered - a.picked / a.offered);
  const recipes = E.RECIPES.map(r => ({ name: E.ORGANS[r[2]].name, from: `${E.ORGANS[r[0]].name}＋${E.ORGANS[r[1]].name}`, games: fused[r[2]] || 0 }));
  const y = yields(list), earned = Object.entries(y.item).filter(([, x]) => x.games).sort((a, b) => b[1].power - a[1].power)
    .map(([id, x]) => ({ name: E.ORGANS[id].name, games: x.games, power: Math.round(x.power), per: x.months ? (x.power / x.months).toFixed(1) : '—', human: (x.human / x.games).toFixed(1), cost: (x.cost / x.games).toFixed(1) }));
  return { asked: choices(list), earned, check: y.check, label, mode, people: byPlayer(list, authors), games: list.length, done: done.length, wins, players: new Set(list.map(g => g.player)).size, interval: done.length ? wilson(wins, done.length) : '—', target: mode === 'deep' ? [20, 35] : [50, 70], outcomes, months, items, recipes };
}

function groups(games, authors) {
  const sets = [];
  [...new Set(games.map(g => g.version))].sort((a, b) => b - a).forEach(v => {
    const same = sets.find(s => rules(s[0]) === rules(v));
    if (same) same.push(v); else sets.push([v]);
  });
  // 全版本：淺深仍分開（目標不同）；名稱與配方表用其中最新版本的引擎
  const every = sets.length < 2 && (!sets[0] || sets[0].length < 2) ? [] : ['deep', 'shallow'].map(mode => {
    const list = games.filter(g => g.mode === mode).sort((a, b) => b.version - a.version);
    return new Set(list.map(g => g.version)).size > 1 ? { ...summarise(`全版本 ${mode === 'deep' ? '深修' : '淺修'}`, mode, list, authors), mixed: true } : null;
  }).filter(Boolean);
  return every.concat(sets.flatMap(set => ['deep', 'shallow'].map(mode => {
    const list = games.filter(g => set.includes(g.version) && g.mode === mode);
    // 合併的版本寫成範圍（v10-12），只算這一組實際有資料的版本
    const vs = list.map(g => g.version), low = Math.min(...vs), high = Math.max(...vs);
    const label = `v${low}${high > low ? '-' + high : ''} ${mode === 'deep' ? '深修' : '淺修'}`;
    return list.length ? summarise(label, mode, list, authors) : null;
  })).filter(Boolean));
}

const PAGE = data => `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>飧仚 遊玩數據</title>
<style>
  :root { color-scheme:dark; --bg:#070505; --surface:#110c0c; --text:#e2d6c0; --muted:#a8978a; --line:#2e1d1c; --track:#1d1312; --paper:#c9b687; --blood:#9c201a; --hot:#e0463a; --candle:#c8903f; --serif:"Noto Serif TC","PMingLiU","MingLiU",serif;
    --s1:#c08a2e; --s2:#c63b2e; --s3:#3f9a78; --s4:#5b7fd0; --s5:#b85a9a; --s6:#8a9a3a; --s7:#8667c9; }
  * { box-sizing:border-box; }
  body { margin:0; min-height:100vh; background:radial-gradient(ellipse at 50% 0%,#1d0a0a,#070505 60%) fixed; color:var(--text); font:14px/1.6 system-ui,"Noto Sans TC","Microsoft JhengHei",sans-serif; }
  main { max-width:980px; margin:0 auto; padding:24px 16px 60px; }
  header { display:flex; gap:14px; align-items:baseline; flex-wrap:wrap; border-bottom:1px solid var(--line); padding-bottom:8px; margin-bottom:8px; }
  header a { margin-left:auto; color:var(--candle); text-decoration:none; border:1px solid var(--line); border-radius:3px; padding:4px 12px; font-size:13px; background:#170f0f; } header a:hover { border-color:var(--blood); }
  h1 { font:900 28px var(--serif); letter-spacing:.25em; color:var(--paper); text-shadow:0 0 24px var(--blood); margin:0; }
  h2 { font:700 15px var(--serif); letter-spacing:.2em; color:var(--paper); margin:0 0 4px; }
  .muted { color:var(--muted); font-size:12.5px; margin:0 0 10px; }
  .stale { border:1px solid var(--hot); background:#2a0d0b; border-radius:4px; padding:8px 12px; } .stale a { color:var(--candle); }
  .filters { display:flex; gap:6px; flex-wrap:wrap; margin:14px 0; }
  .filters button { font:inherit; color:var(--muted); background:#170f0f; border:1px solid var(--line); border-radius:3px; padding:5px 12px; cursor:pointer; }
  .filters button:hover { border-color:var(--blood); }
  .filters button.on { color:var(--text); border-color:var(--hot); box-shadow:0 0 12px #9c201a99, inset 0 0 10px #9c201a55; }
  input { accent-color:var(--blood); }
  select { font:inherit; color:var(--text); background:#170f0f; border:1px solid var(--line); border-radius:3px; padding:5px 10px; margin-right:14px; }
  tr[data-who] { cursor:pointer; } tr[data-who]:hover td { background:#2a1210; }
  section { background:linear-gradient(160deg,#140e0e,#0c0808); border:1px solid var(--line); border-radius:4px; padding:16px 18px; margin-bottom:12px; }
  .tiles { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; margin-bottom:12px; }
  .tiles section { margin:0; } .tiles b { display:block; font:900 30px/1.4 var(--serif); color:var(--paper); } .tiles span { color:var(--muted); font-size:12.5px; }
  .two { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.3fr); gap:12px; } .two section { margin-bottom:12px; }
  .donut { display:flex; gap:18px; align-items:center; flex-wrap:wrap; }
  .legend { margin:0; padding:0; list-style:none; flex:1; min-width:170px; }
  .legend li { display:flex; gap:8px; align-items:center; padding:2px 0; } .legend i { width:10px; height:10px; border-radius:2px; flex:none; } .legend em { margin-left:auto; font-style:normal; font-variant-numeric:tabular-nums; }
  .cols { display:grid; grid-template-columns:repeat(18,minmax(0,1fr)); gap:2px; height:150px; align-items:end; border-bottom:1px solid var(--line); }
  .col { height:100%; display:flex; flex-direction:column; justify-content:flex-end; align-items:center; }
  .col i { display:block; width:100%; max-width:22px; background:var(--s1); border-radius:4px 4px 0 0; } .col small { color:var(--muted); font-size:11px; }
  .axis { display:grid; grid-template-columns:repeat(18,minmax(0,1fr)); gap:2px; text-align:center; font-size:11px; color:var(--muted); }
  .axis .trial { color:var(--text); font-weight:700; }
  .rows div.row { display:grid; grid-template-columns:6.5em minmax(0,1fr) 9.5em; gap:10px; align-items:center; padding:3px 0; }
  .rows .track { height:12px; background:var(--track); border-radius:0 4px 4px 0; } .rows .track i { display:block; height:100%; background:var(--s1); border-radius:0 4px 4px 0; }
  .rows .num { color:var(--muted); font-size:12.5px; font-variant-numeric:tabular-nums; } .rows .num b { color:var(--text); display:inline-block; width:3.2em; }
  .rows .thin { opacity:.45; }
  .never { color:var(--muted); font-size:12.5px; margin:10px 0 0; }
  details { margin-top:10px; } summary { cursor:pointer; color:var(--muted); font-size:12.5px; }
  table { width:100%; border-collapse:collapse; margin-top:6px; font-size:12.5px; } th, td { text-align:right; padding:3px 6px; border-bottom:1px solid var(--line); } th:first-child, td:first-child { text-align:left; }
  #tip { position:fixed; pointer-events:none; background:#1b1010; color:var(--text); border:1px solid var(--blood); border-radius:3px; font-family:var(--serif); padding:5px 9px; font-size:12.5px; z-index:9; white-space:nowrap; }
  @media (max-width:760px) { .tiles { grid-template-columns:1fr 1fr; } .two { grid-template-columns:1fr; } }
</style>
</head>
<body>
<main>
  <header><h1>飧仚</h1><span class="muted" style="margin:0">遊玩數據</span><a href="/">觀察模式 →</a></header>
  <p class="stale" id="stale" hidden>這是存檔快照，重新整理<b>不會</b>抓新資料。要看即時內容：雙擊 <code>scripts/stats.cmd</code>，或在它開著時前往 <a href="http://127.0.0.1:8765/stats">http://127.0.0.1:8765/stats</a>。</p>
  <p class="muted" id="meta"></p>
  <label class="muted">看誰的資料 <select id="who"></select></label>
  <label class="muted" id="expbox">玩家經驗 <select id="exp"><option value="">全部</option><option value="new">新手（每人第 1–3 局）</option><option value="old">老手（第 4 局起）</option></select></label>
  <label class="muted" id="noauthorbox"><input type="checkbox" id="noauthor"> 不含作者的局</label>
  <div class="filters" id="filters"></div>
  <div id="view"></div>
</main>
<div id="tip" hidden></div>
<script>
const D = ${JSON.stringify(data).replace(/</g, '\\u003c')};
const $ = id => document.getElementById(id), pct = (a, b) => (b ? Math.round(100 * a / b) + '%' : '—');
const OUT = D.outcomeNames, color = i => 'var(--s' + (i + 1) + ')';
$('stale').hidden = !D.snapshot;
$('meta').textContent = (D.snapshot ? '存檔時間 ' : '剛剛抓取 ') + D.made + '　·　試算表共 ' + D.total + ' 列 ＝ 納入 ' + D.used + ' 局' + D.skipped.map(x => ' ＋ ' + x[0] + ' ' + x[1]).join('') + (D.snapshot ? '' : '　·　Google 發佈的資料可能比試算表晚幾分鐘');
function donut(values) {
  const total = values.reduce((a, b) => a + b, 0), R = 54, C = 2 * Math.PI * R, gap = values.filter(v => v).length > 1 ? 2 : 0;
  let at = 0;
  const arcs = values.map((v, i) => {
    if (!v) return '';
    const len = C * v / total, s = '<circle r="' + R + '" cx="70" cy="70" fill="none" stroke="' + color(i) + '" stroke-width="24" stroke-dasharray="' + Math.max(0.5, len - gap) + ' ' + C + '" stroke-dashoffset="' + -at + '" transform="rotate(-90 70 70)" data-tip="' + OUT[i] + '：' + v + ' 局（' + pct(v, total) + '）"/>';
    at += len; return s;
  }).join('');
  return '<div class="donut"><svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label="結果組成">' + arcs + '<text x="70" y="68" text-anchor="middle" font-size="26" font-weight="700" fill="currentColor">' + total + '</text><text x="70" y="88" text-anchor="middle" font-size="12" fill="var(--muted)">局</text></svg><ul class="legend">'
    + values.map((v, i) => (v ? '<li><i style="background:' + color(i) + '"></i>' + OUT[i] + '<em>' + v + '　' + pct(v, total) + '</em></li>' : '')).join('') + '</ul></div>';
}
function months(list) {
  const max = Math.max(1, ...list);
  return '<div class="cols">' + list.map((v, i) => '<div class="col" data-tip="第 ' + (i + 1) + ' 月：' + v + ' 局"><small>' + (v || '') + '</small><i style="height:' + (v ? Math.max(4, 85 * v / max) : 0) + '%"></i></div>').join('') + '</div><div class="axis">' + list.map((v, i) => '<span class="' + ([6, 12, 18].includes(i + 1) ? 'trial' : '') + '">' + (i + 1) + '</span>').join('') + '</div>';
}
const row = (name, share, head, note, thin, tip) => '<div class="row' + (thin ? ' thin' : '') + '" data-tip="' + tip + '"><span>' + name + '</span><div class="track"><i style="width:' + (100 * share) + '%"></i></div><span class="num"><b>' + head + '</b>' + note + '</span></div>';
let ALL = D.groups, one = null;           // one：目前只看的那位玩家
function draw(k) {
  const g = ALL[k];
  if (!g) { $('filters').innerHTML = ''; $('view').textContent = '這個條件下沒有紀錄。'; return; }
  $('filters').innerHTML = ALL.map((x, i) => '<button data-k="' + i + '" class="' + (i === k ? 'on' : '') + '">' + x.label + '（' + x.games + '）</button>').join('');
  $('filters').querySelectorAll('button').forEach(b => { b.onclick = () => draw(+b.dataset.k); });
  const found = g.recipes.filter(r => r.games).sort((a, b) => b.games - a.games), never = g.recipes.filter(r => !r.games);
  const most = Math.max(1, ...found.map(r => r.games));
  const tile = (label, value, note) => '<section><span>' + label + '</span><b>' + value + '</b><span>' + note + '</span></section>';
  $('view').innerHTML = (g.mixed ? '<p class="muted">這是不同版本合在一起的總覽，版本之間規則與難度不同。看整體玩了多少、選了什麼可以用；判斷難度要看單一版本。</p>' : '') + (g.done < 20 || g.players < 5 ? '<p class="muted">這一組只有 ' + g.done + ' 局完局、' + g.players + ' 位玩家，比例的誤差很大，先當線索看。</p>' : '')
    + '<div class="tiles">' + tile('局數', g.games, g.players + ' 位玩家') + tile('通關率', pct(g.wins, g.done), '目標 ' + g.target[0] + '–' + g.target[1] + '%')
    + tile('可能範圍（95%）', g.interval, '局數越多越窄') + tile('出現過的合成', found.length + ' / ' + g.recipes.length, '這一組裡至少一局長出來') + '</div>'
    + '<div class="two"><section><h2>結果組成</h2><p class="muted">每一局怎麼結束</p>' + donut(g.outcomes) + '</section>'
    + '<section><h2>敗在第幾月</h2><p class="muted">只算完局的敗局；粗體是天劫月</p>' + months(g.months) + '</section></div>'
    + (one ? history() : '<section><h2>依玩家</h2><p class="muted">代號是瀏覽器的匿名編號，同一人換瀏覽器會變成另一個。括號內是完局數。點一列只看那個人</p><table><tr><th>玩家</th><th>局數</th><th>通關率</th><th>各自前 3 局</th><th>第 4 局以後</th><th>平均走到第幾月</th></tr>'
    + g.people.map(p => '<tr data-who="' + p.name + '"><td>' + p.name + (p.author ? '（作者）' : '') + '</td><td>' + p.games + '</td>' + [p.all, p.first, p.later].map(x => '<td>' + pct(x[0], x[1]) + '（' + x[1] + '）</td>').join('') + '<td>' + p.month + '</td></tr>').join('') + '</table></section>')
    + '<section><h2>各詭物被選比例</h2><p class="muted">有送上門的月份裡，玩家選了它的比例。淡色是出現不到 10 次，不足為據</p><div class="rows">'
    + g.items.map(x => row(x.name, x.picked / x.offered, pct(x.picked, x.offered), '出現 ' + x.offered + ' 次', x.offered < 10, x.name + '：' + x.offered + ' 次裡選了 ' + x.picked + ' 次')).join('') + '</div>'
    + '<details><summary>看數字（含選與沒選之後的通關比例）</summary><table><tr><th>詭物</th><th>出現</th><th>選了</th><th>選了之後通關</th><th>沒選通關</th></tr>'
    + g.items.map(x => '<tr><td>' + x.name + '</td><td>' + x.offered + '</td><td>' + x.picked + '</td><td>' + pct(x.win[0], x.win[1]) + '（' + x.win[1] + '）</td><td>' + pct(x.lose[0], x.lose[1]) + '（' + x.lose[1] + '）</td></tr>').join('')
    + '</table><p class="muted">通關比例沒有控制月份與玩家程度，不能直接當作強弱。</p></details></section>'
    + '<section><h2>異事抉擇</h2><p class="muted">每個異事兩邊各被選了幾成；括號是次數。通關比例只算完局，次數少的列不足為據</p><table><tr><th>異事</th><th>遇到</th><th>甲</th><th>選甲後通關</th><th>乙</th><th>選乙後通關</th></tr>'
    + g.asked.map(e => '<tr><td>' + e.title + '</td><td>' + e.seen + '</td>' + [e.a, e.b].map(x => '<td>' + x.label + '　' + pct(x.n, e.seen) + '（' + x.n + '）</td><td>' + pct(x.win, x.done) + '（' + x.done + '）</td>').join('') + '</tr>').join('')
    + '</table></section>'
    + '<section><h2>詭物收益</h2><p class="muted">所有出現過的詭物（含合成物）。修為是它自己產出的；「在體內人性」是它發作帶來的增減；「取得代價」是吞下或糾纏扣的人性。後兩欄是有出現它的那些局的平均</p><table><tr><th>詭物</th><th>出現局數</th><th>修為合計</th><th>每件每月修為</th><th>在體內人性</th><th>取得代價</th></tr>'
    + g.earned.map(x => '<tr><td>' + x.name + '</td><td>' + x.games + '</td><td>' + x.power + '</td><td>' + x.per + '</td><td>' + x.human + '</td><td>' + (+x.cost ? '−' + x.cost : '0') + '</td></tr>').join('')
    + '</table><p class="muted">從紀錄重算，' + g.check[1] + ' 步裡有 ' + g.check[0] + ' 步的修為合計和實際一致。出現局數少的列不足為據。</p></section>'
    + '<section><h2>合成出現過的局數</h2><p class="muted">共 ' + g.games + ' 局</p><div class="rows">'
    + (found.map(r => row(r.name, r.games / most, r.games + ' 局', r.from, false, r.name + '＝' + r.from + '：' + r.games + ' / ' + g.games + ' 局')).join('') || '<p class="muted">還沒有任何合成。</p>') + '</div>'
    + '<p class="never">還沒出現（' + never.length + '）：' + never.map(r => r.name).join('、') + '</p></section>';
  $('view').querySelectorAll('tr[data-who]').forEach(tr => { tr.onclick = () => { $('who').value = tr.dataset.who; pick(); scrollTo(0, 0); }; });
}
// 這位玩家的每一局（不分版本與難度），新的在上
function history() {
  const done = one.list.filter(x => x.over && x.result.indexOf('詭道') < 0), wins = done.filter(x => x.win).length;
  return '<section><h2>逐局紀錄</h2><p class="muted">' + one.name + '：共 ' + one.list.length + ' 局，完局 ' + done.length + '、通關 ' + wins + '。不分版本與難度；第幾局是這個瀏覽器開過的局數（含引導局）。<a style="color:var(--candle)" href="/?who=' + encodeURIComponent(one.name) + '">到觀察模式看盤面 →</a></p><table><tr><th>第幾局</th><th>最後更新</th><th>版本</th><th>難度</th><th>結果</th><th>走到第幾月</th></tr>'
    + one.list.map(x => '<tr><td>' + x.nth + '</td><td>' + x.date + '</td><td>v' + x.version + '</td><td>' + (x.mode === 'deep' ? '深修' : '淺修') + '</td><td>' + x.result + '</td><td>' + x.month + '</td></tr>').join('') + '</table></section>';
}
document.addEventListener('mousemove', e => {
  const t = e.target.closest && e.target.closest('[data-tip]'), tip = $('tip');
  tip.hidden = !t; if (!t) return;
  tip.textContent = t.dataset.tip;
  tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 12) + 'px'; tip.style.top = (e.clientY + 14) + 'px';
});
const biggest = () => ALL.reduce((best, g, k) => (!g.mixed && (ALL[best].mixed || g.games > ALL[best].games) ? k : best), 0);
// 選擇記在網址的 # 後面，重新整理抓新資料時不會跳回全部
function pick() {
  one = D.players.find(p => p.name === $('who').value) || null;
  const set = $('exp').value ? D.exp[$('exp').value] : D;
  ALL = one ? one.groups : $('noauthor').checked ? set.others : set.groups;
  $('expbox').hidden = !!one;
  $('noauthorbox').hidden = !!one;
  location.replace('#' + encodeURIComponent(one ? one.name : ''));
  draw(ALL.length ? biggest() : 0);
}
$('who').innerHTML = '<option value="">全部玩家</option>' + D.players.map(p => '<option value="' + p.name + '">' + p.name + (p.author ? '（作者）' : '') + '　' + p.list.length + ' 局</option>').join('');
$('who').value = decodeURIComponent(location.hash.slice(1));
if (!$('who').value) $('who').value = '';
$('who').onchange = pick;
$('noauthor').onchange = pick;
$('exp').onchange = pick;
if (D.groups.length) pick(); else $('view').textContent = '還沒有可用的紀錄。';
</script>
</body>
</html>
`;

// 抓資料並產生整頁
async function build(file, snapshot = false) {
  const text = await source(file);
  if (text === null) throw new Error('找不到資料來源：給一個 CSV 檔名，或把 plays 分頁發佈的 CSV 網址存到 feedback/plays.url');
  const { games, total, skipped } = load(text);
  // 作者：任何一局標過 self，或在 players.json 裡取名為「我」
  const authors = new Set(games.filter(g => g.self || who(g.player) === '我').map(g => g.player));
  const players = [...new Set(games.map(g => g.player))].map(id => {
    const mine = games.filter(g => g.player === id);
    const list = mine.slice().sort((a, b) => b.nth - a.nth).map(g => ({ nth: g.nth, date: g.date, version: g.version, mode: g.mode, over: g.over, win: g.win, month: g.month, result: !g.over ? '中途放棄' : g.win ? '通關' : OUTCOMES.find(o => o[0] === kindOf(g))[1] }));
    return { name: who(id), author: authors.has(id), list, groups: groups(mine, authors) };
  }).sort((a, b) => b.list.length - a.list.length);
  const data = { players, made: new Date().toLocaleString('zh-TW', { hour12: false }), total, used: games.length, snapshot, skipped: Object.entries(skipped).filter(x => x[1]).map(([k, n]) => [k === '還在玩' ? '一天內未完' : k, n]), outcomeNames: OUTCOMES.map(o => o[1]), groups: groups(games, authors), others: groups(games.filter(g => !authors.has(g.player)), authors), exp: Object.fromEntries([['new', games.filter(isNewbie)], ['old', games.filter(g => !isNewbie(g))]].map(([k, l]) => [k, { groups: groups(l, authors), others: groups(l.filter(g => !authors.has(g.player)), authors) }])) };
  return { html: PAGE(data), count: data.groups.length, used: games.length };
}
module.exports = { build };
if (require.main === module) (async () => {
  const { html, count, used } = await build(process.argv[2], true), out = path.join(ROOT, 'feedback', 'stats.html');
  fs.writeFileSync(out, html);
  console.log(`已寫到 ${out}（${count} 組、${used} 局）`);
})().catch(e => { console.error(e.message); process.exit(1); });
