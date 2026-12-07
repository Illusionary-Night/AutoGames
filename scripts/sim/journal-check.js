// 水晶森林手記：走遍所有選法，檢查沒有死路、筆記都拿得到。用法：node scripts/sim/journal-check.js
const S = require('../../games/crystal-journal/v1/story.js');
const all = Object.keys(S.NOTES);

function explore(known) {
  const got = new Set(), shown = new Set(), endings = {};
  let paths = 0;
  const seen = new Set();
  const clone = r => ({ ...r, flags: new Set(r.flags), done: new Set(r.done), notes: new Set(r.notes) });
  (function walk(run) {
    const key = [run.scene, [...run.flags].sort(), [...run.done].sort(), [...run.notes].sort()].join('|');
    if (seen.has(key)) return;
    seen.add(key);
    run.notes.forEach(n => got.add(n));
    if (run.scene === 'end') {
      paths++;
      const e = ['solved', 'guess', 'wrong'].find(x => run.flags.has(x));
      endings[e] = (endings[e] || 0) + 1;
      return;
    }
    const list = S.choices(run);
    if (!list.length) throw new Error('死路：' + run.scene + ' ' + [...run.flags]);
    for (const { i } of list) {
      shown.add(run.scene + ':' + i);
      const next = clone(run);
      S.choose(next, i);
      walk(next);
    }
  })(S.newRun(known));
  return { got, shown, endings, paths };
}

const total = Object.values(S.SCENES).reduce((n, s) => n + s.choices.length, 0);
for (const [name, known] of [['第一次玩', []], ['手記寫滿後', all]]) {
  const r = explore(known);
  console.log(`${name}：出現過的選項 ${r.shown.size}/${total}　可拿到筆記 ${r.got.size}/${all.length}　結局`, r.endings);
  const missing = all.filter(n => !r.got.has(n));
  if (missing.length) console.log('  拿不到：', missing.join(','));
}
