// 本機工具：觀察模式（/）把上傳的紀錄放回原版遊戲介面逐步播放；統計圖表（/stats）每次開啟時重抓資料。
// 用法：node scripts/watch.js [plays.csv] [--open] [--stats]　不給檔名時讀 feedback/plays.url。只在本機 127.0.0.1 開放。
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const { source, parseCsv, who } = require('./stats.js');
const { replay } = require('./eerie-cultivation-replay.js');
const { build } = require('./stats-html.js');
const ROOT = path.join(__dirname, '..'), PORT = 8765;
const file = process.argv.slice(2).find(a => !a.startsWith('--'));

async function games() {
  const text = await source(file);
  if (text === null) throw new Error('找不到資料來源：給一個 CSV 檔名，或把網址存到 feedback/plays.url');
  const [head, ...rows] = parseCsv(text), out = [];
  let skipped = 0;
  for (const r of rows) {
    const d = Object.fromEntries(head.map((k, i) => [k, r[i] || '']));
    const code = /^EC-(\d+)[TDS]$/.exec(d.code);
    if (!code || d.status === 'test' || !+d.steps) continue;
    try {
      const record = d.record.replace(/^'/, ''), { s, steps } = replay(record);
      if (steps.some(x => x.illegal)) throw new Error('不合法');
      const bad = steps.findIndex(x => x.s.power !== x.rec.power || x.s.human !== x.rec.human);
      out.push({ player: who(d.playerId), author: /^true$/i.test(d.self), nth: +d.playerGame, version: +code[1], deep: d.mode === 'deep', tutorial: /^true$/i.test(d.tutorial),
        seed: +(record.match(/種子 (\d+)/) || [])[1], when: d.updated, result: s.over ? (s.over.win ? '通關' : '失敗') : '未完', why: s.over ? s.over.why : '', month: s.month,
        actions: steps.map(x => x.a), mismatch: bad >= 0 ? bad + 1 : 0 });
    } catch (e) { skipped++; }
  }
  return { games: out.reverse(), skipped };
}

const PAGE = `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<title>觀察模式</title>
<style>
  :root { color-scheme:dark; }
  .bar a { color:#c8903f; text-decoration:none; }
  * { box-sizing:border-box; }
  body { margin:0; height:100vh; display:flex; flex-direction:column; background:#101010; color:#efefef; font:13px/1.5 system-ui,"Microsoft JhengHei",sans-serif; }
  .bar { display:flex; gap:8px; align-items:center; flex-wrap:wrap; padding:6px 10px; background:#191919; border-bottom:1px solid #2c2c2c; }
  select, button { font:inherit; color:inherit; background:#222; border:1px solid #3a3a3a; border-radius:5px; padding:4px 9px; }
  button { cursor:pointer; } button:disabled { opacity:.4; cursor:default; }
  #range { flex:1; min-width:160px; }
  #what { flex-basis:100%; color:#ffd58a; } #what span { color:#9c9c9c; }
  iframe { flex:1; width:100%; border:0; }
</style>
</head>
<body>
<div class="bar">
  <a href="/stats">← 統計</a>
  <select id="who" aria-label="玩家"></select>
  <select id="game" aria-label="哪一局"></select>
  <button id="prev">◀ 上一步</button><button id="next">下一步 ▶</button><button id="play">自動播放</button>
  <input type="range" id="range" min="0" value="0">
  <span id="count"></span>
  <div id="what">讀取中……</div>
</div>
<iframe id="frame" title="遊戲畫面"></iframe>
<script>
const $ = id => document.getElementById(id);
let all = [], list = [], cur = null, step = 0, loaded = 0, timer = null;
const label = g => g.when.replace(/^\\d{4}\\//, '') + '　v' + g.version + (g.tutorial ? ' 引導' : g.deep ? ' 深修' : ' 淺修') + '　' + g.result + '（第 ' + g.month + ' 月）　' + g.player;
function pickPlayer() {
  list = all.filter(g => !$('who').value || g.player === $('who').value);
  $('game').innerHTML = list.map((g, i) => '<option value="' + i + '">' + label(g) + '</option>').join('');
  open(0);
}
function open(i) {
  stop(); cur = list[i]; step = 0;
  if (!cur) { $('what').textContent = '沒有可看的紀錄。'; return; }
  $('range').max = cur.actions.length; $('range').value = 0;
  const frame = $('frame');
  if (loaded === cur.version) return show();
  frame.onload = () => { loaded = cur.version; prepare(); show(); };
  frame.src = '/games/eerie-cultivation/v' + cur.version + '/index.html';
}
// 讓遊戲畫面只能看：擋掉點擊與鍵盤、關聲音、配方全部顯示名字
function prepare() {
  const w = $('frame').contentWindow;
  ['click', 'mousedown', 'pointerdown', 'keydown'].forEach(type => w.document.addEventListener(type, e => { e.stopPropagation(); e.preventDefault(); }, true));
  w.eval('soundMode = 0; codex = Object.keys(E.ORGANS);');
}
function show() {
  const w = $('frame').contentWindow, a = cur.actions[step];
  w.__watch = { seed: cur.seed, tutorial: cur.tutorial, deep: cur.deep, actions: cur.actions.slice(0, step) };
  w.eval('(() => { const x = window.__watch; clearTimers(); busy = false; let s = E.create(x.seed, x.tutorial, x.deep); for (const a of x.actions) s = E.step(s, a); g = s; sel = mode = hover = null; hide(); render(); })()');
  const info = w.eval('({ month: g.month, human: g.human, power: g.power, last: g.last ? g.last.events.map(e => e.text) : [], over: g.over, offers: E.offers(g).map(id => E.ORGANS[id].name), event: g.event ? { title: E.EVENTS[g.event].title, a: E.EVENTS[g.event].a[0], b: E.EVENTS[g.event].b[0] } : null, at: "ABCDEFGHIJKLMNOP" })');
  w.document.getElementById('say').innerHTML = info.last.slice(-4).map(t => '<div class="line">' + t + '</div>').join('') || '<div class="line muted">開局。</div>';
  // 標出這位玩家接下來做的事
  const doc = w.document, cell = i => doc.getElementById('grid').children[i], mark = el => el && el.classList.add('guide');
  let what = '';
  if (!a) what = info.over ? '結束：' + cur.result + '（' + cur.why + '）' : '紀錄到這裡為止';
  else if (a.type === 'event') what = '異事「' + info.event.title + '」→ 選了「' + info.event[a.pick] + '」';
  else if (a.type === 'eat' || a.type === 'gorge') {
    what = (a.type === 'gorge' ? '狂吞 ' : '吞 ') + info.offers[a.offer] + ' 放到 ' + info.at[a.cell];
    const card = doc.getElementById('offers').children[a.offer]; if (card) card.classList.add('on'); mark(cell(a.cell));
  } else if (a.type === 'cut') { what = '剜除 ' + info.at[a.cell]; mark(cell(a.cell)); mark(doc.getElementById('cut')); }
  else if (a.sleep !== undefined) { what = '靜坐，哄睡 ' + info.at[a.sleep]; mark(cell(a.sleep)); mark(doc.getElementById('lull')); }
  else { what = '靜坐'; mark(doc.getElementById('rest')); }
  $('what').innerHTML = '第 ' + info.month + ' 月　' + (a ? '接下來：' : '') + what + '　<span>（此刻人性 ' + info.human + '、修為 ' + info.power + '；這是他的第 ' + cur.nth + ' 局' + (cur.author ? '，作者標記' : '') + (cur.mismatch ? '；注意：第 ' + cur.mismatch + ' 步起與原紀錄不一致' : '') + '）</span>';
  $('count').textContent = step + ' / ' + cur.actions.length;
  $('range').value = step; $('prev').disabled = step === 0; $('next').disabled = step >= cur.actions.length;
}
function go(n) { if (!cur) return; step = Math.max(0, Math.min(cur.actions.length, n)); show(); }
function stop() { clearInterval(timer); timer = null; $('play').textContent = '自動播放'; }
$('who').onchange = pickPlayer;
$('game').onchange = e => open(+e.target.value);
$('prev').onclick = () => { stop(); go(step - 1); };
$('next').onclick = () => { stop(); go(step + 1); };
$('range').oninput = e => { stop(); go(+e.target.value); };
$('play').onclick = () => { if (timer) return stop(); if (step >= cur.actions.length) go(0); $('play').textContent = '暫停'; timer = setInterval(() => { go(step + 1); if (step >= cur.actions.length) stop(); }, 1200); };
document.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { stop(); go(step - 1); e.preventDefault(); } if (e.key === 'ArrowRight') { stop(); go(step + 1); e.preventDefault(); } });
fetch('/data').then(r => r.json()).then(d => {
  if (d.error) { $('what').textContent = d.error; return; }
  const asked = new URLSearchParams(location.search).get('who');   // 從統計頁帶玩家過來
  all = d.games;
  const players = [...new Set(all.map(g => g.player))];
  $('who').innerHTML = '<option value="">所有玩家</option>' + players.map(p => '<option value="' + p + '">' + p + '（' + all.filter(g => g.player === p).length + ' 局）</option>').join('');
  if (players.includes(asked)) $('who').value = asked;
  pickPlayer();
});
</script>
</body>
</html>`;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer(async (req, res) => {
  // 只回應本機名稱的請求
  if (!/^(127\.0\.0\.1|localhost):/.test(req.headers.host || '')) { res.statusCode = 403; return res.end(); }
  const url = decodeURIComponent(req.url.split('?')[0]);
  const send = (type, body) => { res.setHeader('content-type', type); res.setHeader('cache-control', 'no-store'); res.end(body); };
  if (url === '/') return send(TYPES['.html'], PAGE);
  if (url === '/stats') {
    try { return send(TYPES['.html'], (await build(file)).html); }
    catch (e) { res.statusCode = 500; return send('text/plain; charset=utf-8', '讀不到資料：' + e.message); }
  }
  if (url === '/data') {
    try { return send(TYPES['.json'], JSON.stringify(await games())); }
    catch (e) { return send(TYPES['.json'], JSON.stringify({ error: e.message })); }
  }
  // 靜態檔只開放 games 資料夾
  const target = path.resolve(ROOT, '.' + url), base = path.join(ROOT, 'games') + path.sep;
  if (!target.startsWith(base) || !fs.existsSync(target) || !fs.statSync(target).isFile()) { res.statusCode = 404; return res.end(); }
  send(TYPES[path.extname(target)] || 'application/octet-stream', fs.readFileSync(target));
});
const url = `http://127.0.0.1:${PORT}/${process.argv.includes('--stats') ? 'stats' : ''}`;
const browse = () => { if (process.argv.includes('--open')) cp.exec(process.platform === 'win32' ? `start "" "${url}"` : `open "${url}"`); };
server.on('error', e => {
  // 已經有一個開著：直接打開網頁就好
  if (e.code === 'EADDRINUSE') { console.log(`已經開著了：${url}`); return browse(); }
  console.error(e.message); process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`本機工具：${url}　（關掉這個視窗就結束）`);
  browse();
});
