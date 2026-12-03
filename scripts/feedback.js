// 彙整 Google Forms 匯出的回饋。用法：node scripts/feedback.js [CSV 目錄] [輸出目錄]
// 輸出不含暱稱；自由文字提交前仍需人工檢查
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const inDir = process.argv[2] || path.join(root, 'feedback');
const outDir = process.argv[3] || path.join(root, 'feedback', 'summary');

const GAMES = { FL: 'front-line', RL: 'rune-lab', TL: 'theory-lab', PS: 'periodic-swap' };
const SCORES = [['上手難度', '容易開始'], ['回饋感', '明確的反應'], ['挫折與成就的節奏', '再試'], ['再玩意願', '再玩一次'], ['整體喜好', '整體']];
const FIELDS = { nick: '暱稱', code: '代號', order: '第幾個', like: '最喜歡', dislike: '最不喜歡' };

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

const files = fs.readdirSync(inDir).filter(f => f.toLowerCase().endsWith('.csv'));
if (!files.length) { console.log(`${inDir} 裡沒有 CSV。`); process.exit(0); }

const seen = new Set(), groups = new Map(), unknown = [];
for (const file of files) {
  const [head, ...rows] = parseCsv(fs.readFileSync(path.join(inDir, file), 'utf8'));
  const col = key => {
    const i = head.findIndex(h => h.includes(key));
    if (i < 0) throw new Error(`${file} 找不到含「${key}」的欄位`);
    return i;
  };
  const idx = Object.fromEntries(Object.entries(FIELDS).map(([k, v]) => [k, col(v)]));
  const scoreIdx = SCORES.map(([, key]) => col(key));
  for (const r of rows) {
    const key = r.join('\u0001');
    if (seen.has(key)) continue;
    seen.add(key);
    const raw = (r[idx.code] || '').normalize('NFKC').toUpperCase().replace(/\s/g, '');
    const m = /^([A-Z]{2})-?(\d+)([A-Z]*)$/.exec(raw);
    if (!m || !GAMES[m[1]]) { unknown.push(`${file}：代號「${r[idx.code]}」`); continue; }
    const id = `${GAMES[m[1]]}-v${m[2]}`;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push({ variant: m[3] || '—', nick: r[idx.nick].trim(), order: r[idx.order], scores: scoreIdx.map(i => Number(r[i]) || null), like: r[idx.like].trim(), dislike: r[idx.dislike].trim() });
  }
}

const mean = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : '—';
fs.mkdirSync(outDir, { recursive: true });
for (const [id, list] of groups) {
  const people = new Set(list.map(x => x.nick)).size;
  const out = [`# 回饋摘要：${id}`, '', `回答 ${list.length} 筆，來自 ${people} 位測試者。`, '', '| 面向 | 平均 | 最低 | 最高 | 筆數 |', '|---|---|---|---|---|'];
  SCORES.forEach(([label], i) => {
    const v = list.map(x => x.scores[i]).filter(x => x !== null);
    out.push(`| ${label} | ${mean(v)} | ${v.length ? Math.min(...v) : '—'} | ${v.length ? Math.max(...v) : '—'} | ${v.length} |`);
  });
  out.push('', '## 依代號尾碼（難度或模式）', '', '| 尾碼 | 筆數 | 整體喜好平均 |', '|---|---|---|');
  for (const v of [...new Set(list.map(x => x.variant))].sort()) {
    const sub = list.filter(x => x.variant === v);
    out.push(`| ${v} | ${sub.length} | ${mean(sub.map(x => x.scores[4]).filter(x => x !== null))} |`);
  }
  for (const [title, key] of [['最喜歡', 'like'], ['最不喜歡', 'dislike']]) {
    const texts = list.filter(x => x[key]).map(x => `- （${x.variant}，第 ${x.order} 個玩）${x[key].replace(/\s+/g, ' ')}`);
    out.push('', `## ${title}`, '', ...(texts.length ? texts : ['（無）']));
  }
  fs.writeFileSync(path.join(outDir, `${id}.md`), out.join('\n') + '\n');
  console.log(`${id}：${list.length} 筆（${people} 人）`);
}
if (unknown.length) console.log('無法對應的回答：\n' + unknown.join('\n'));
