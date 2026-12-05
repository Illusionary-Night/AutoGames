// 腹中諸物 v1 規則引擎。頁面與 scripts/sim 共用；除三選一外沒有亂數。
(function (root) {
  const SIZE = 4, CELLS = SIZE * SIZE, MONTHS = 18, HMAX = 12, HSTART = 10;
  const TRIALS = { 6: 60, 12: 230, 18: 530 };   // 該月結束時的累積修為門檻
  // 道行流失：第 7–12 月逢雙月、第 13 月起每月，人性 −1
  const drain = m => (m > 12 || (m > 6 && m % 2 === 0) ? 1 : 0);

  // cost：吞下時失去的人性
  const ORGANS = {
    grass:  { name: '靈草', glyph: '草', cost: 0, weight: 3, text: '每月修為 +2。無害，也僅此而已。' },
    eye:    { name: '鬼眼', glyph: '眼', cost: 1, weight: 3, text: '每月修為 +1，每個相鄰空位再 +1.5（無條件捨去）。它需要看得見。' },
    mouth:  { name: '第二張嘴', glyph: '嘴', cost: 1, weight: 3, text: '每個相鄰詭物每月修為 +2。每 3 個月說一次胡話，人性 −1。' },
    tongue: { name: '長舌', glyph: '舌', cost: 1, weight: 2, every: 2, text: '每 2 個月吃掉一個鄰居（依上、右、下、左），永久獲得它的產出 +2。吃屍丹或道胎也一樣。每月產出 2 加上累積所得。' },
    bud:    { name: '肉芽', glyph: '芽', cost: 1, weight: 3, every: 3, text: '每月修為 +2。每 3 個月在相鄰空位分出一個肉芽（依上、右、下、左）。' },
    demon:  { name: '心魔', glyph: '魔', cost: 1, weight: 2, every: 2, text: '每月修為 +6。每 2 個月人性 −1。' },
    embryo: { name: '道胎', glyph: '胎', cost: 1, weight: 2, text: '產出等於它在體內的月數，最多 9。愈早吞愈好。' },
    mirror: { name: '銅鏡', glyph: '鏡', cost: 1, weight: 2, text: '每月修為等於相鄰詭物中最高的產出（不照其他銅鏡）。' },
    corpse: { name: '屍丹', glyph: '丹', cost: 2, weight: 2, every: 3, text: '第 3 個月炸開：修為 +24，然後消失。' },
    bone:   { name: '佛骨', glyph: '骨', cost: 0, weight: 2, every: 3, text: '每個相鄰詭物每月修為 +1。相鄰詭物的週期效果不再扣人性，長舌也咬不動它。每 3 個月人性 +1。' },
    keep:   { name: '故人遺物', glyph: '念', cost: 0, weight: 2, every: 2, text: '每月修為 +1。每 2 個月，若至少有 2 個相鄰空位，人性 +2。' },
    paper:  { name: '紙替身', glyph: '紙', cost: 0, weight: 1, text: '每月修為 +1。人性將歸零時燒掉它，人性回到 4。' },
  };

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 某月的三個選項只由種子與月份決定，與玩家行動無關
  function offers(seed, month) {
    const r = rng((seed ^ Math.imul(month + 1, 0x9E3779B1)) >>> 0), pool = Object.keys(ORGANS), out = [];
    while (out.length < 3) {
      const total = pool.reduce((s, id) => s + ORGANS[id].weight, 0);
      let x = r() * total, i = 0;
      while ((x -= ORGANS[pool[i]].weight) >= 0) i++;
      out.push(pool.splice(i, 1)[0]);
    }
    return out;
  }

  function create(seed) {
    return { seed: seed >>> 0, month: 1, power: 0, human: HSTART, cells: Array(CELLS).fill(null), over: null, history: [] };
  }

  // 上、右、下、左
  function neighbors(i) {
    const x = i % SIZE, y = (i / SIZE) | 0, out = [];
    if (y > 0) out.push(i - SIZE);
    if (x < SIZE - 1) out.push(i + 1);
    if (y < SIZE - 1) out.push(i + SIZE);
    if (x > 0) out.push(i - 1);
    return out;
  }

  const organ = id => ({ id, age: 0, eaten: 0 });

  function baseOutput(cells, i) {
    const o = cells[i], n = neighbors(i);
    switch (o.id) {
      case 'grass': return 2;
      case 'keep': return 1;
      case 'bone': return n.filter(j => cells[j]).length;
      case 'paper': return 1;
      case 'eye': return 1 + Math.floor(1.5 * n.filter(j => !cells[j]).length);
      case 'mouth': return 2 * n.filter(j => cells[j]).length;
      case 'tongue': return 2 + o.eaten;
      case 'bud': return 2;
      case 'demon': return 6;
      case 'embryo': return Math.min(9, o.age + 1);
      default: return 0;
    }
  }

  // 以目前盤面計算每格本月產出（同時結算）
  function outputs(cells) {
    const out = cells.map((o, i) => (o && o.id !== 'mirror' ? baseOutput(cells, i) : 0));
    cells.forEach((o, i) => {
      if (o && o.id === 'mirror') out[i] = Math.max(0, ...neighbors(i).filter(j => cells[j] && cells[j].id !== 'mirror').map(j => out[j]));
    });
    return out;
  }

  const guarded = (cells, i) => neighbors(i).some(j => cells[j] && cells[j].id === 'bone');
  const preyOf = (cells, i) => neighbors(i).find(j => cells[j] && cells[j].id !== 'bone');
  const roomOf = (cells, i) => neighbors(i).find(j => !cells[j]);

  // action：{type:'eat', offer, cell}｜{type:'rest'}｜{type:'cut', cell}｜{type:'wait'}（只供推演）
  function legal(s, a) {
    if (s.over) return false;
    if (a.type === 'eat') return a.offer >= 0 && a.offer < 3 && !s.cells[a.cell] && a.cell >= 0 && a.cell < CELLS;
    if (a.type === 'cut') return !!s.cells[a.cell];
    return a.type === 'rest' || a.type === 'wait';
  }

  function step(state, a) {
    if (!legal(state, a)) throw new Error('不合法的行動');
    const s = { ...state, cells: state.cells.map(o => o && { ...o }), history: state.history.slice() };
    const ev = [], at = i => `${'甲乙丙丁'[(i / SIZE) | 0]}${(i % SIZE) + 1}`;
    const nm = i => `${ORGANS[s.cells[i].id].name}(${at(i)})`;
    let dh = 0;
    if (a.type === 'eat') {
      const id = offers(s.seed, s.month)[a.offer];
      s.cells[a.cell] = organ(id);
      dh -= ORGANS[id].cost;
      ev.push({ cell: a.cell, text: `吞下${nm(a.cell)}${ORGANS[id].cost ? `，人性 −${ORGANS[id].cost}` : ''}` });
    } else if (a.type === 'rest') {
      dh += 2; ev.push({ text: '靜坐，人性 +2' });
    } else if (a.type === 'cut') {
      ev.push({ cell: a.cell, text: `剜去${nm(a.cell)}，人性 −1` });
      s.cells[a.cell] = null; dh -= 1;
    }

    const out = outputs(s.cells);
    let gain = out.reduce((x, y) => x + y, 0);
    const acting = s.cells.map((o, i) => (o ? [i, o] : null)).filter(Boolean);
    acting.forEach(([, o]) => o.age++);
    for (const [i, o] of acting) {
      if (s.cells[i] !== o) continue;            // 已被吃掉
      const every = o.id === 'mouth' ? 3 : ORGANS[o.id].every;
      if (!every || o.age % every !== 0) continue;
      const safe = guarded(s.cells, i);
      const lose = why => { if (safe) ev.push({ cell: i, text: `${nm(i)}${why}，佛骨鎮住了` }); else { dh -= 1; ev.push({ cell: i, text: `${nm(i)}${why}，人性 −1`, bad: true }); } };
      if (o.id === 'mouth') lose('說了胡話');
      if (o.id === 'demon') lose('低語');
      if (o.id === 'tongue') {
        const j = preyOf(s.cells, i);
        if (j !== undefined) {
          const meal = out[j] + 2;
          const victim = nm(j);
          o.eaten += meal; s.cells[j] = null;
          ev.push({ cell: j, text: `${nm(i)}吃掉了${victim}，產出永久 +${meal}`, bad: true });
        }
      }
      if (o.id === 'bud') {
        const j = roomOf(s.cells, i);
        if (j !== undefined) { s.cells[j] = organ('bud'); ev.push({ cell: j, text: `${nm(i)}分出了新芽(${at(j)})` }); }
      }
      if (o.id === 'corpse') { gain += 24; ev.push({ cell: i, text: `${nm(i)}炸開，修為 +24` }); s.cells[i] = null; }
      if (o.id === 'bone') { dh += 1; ev.push({ cell: i, text: `${nm(i)}誦經，人性 +1` }); }
      if (o.id === 'keep' && neighbors(i).filter(j => !s.cells[j]).length >= 2) { dh += 2; ev.push({ cell: i, text: `${nm(i)}讓你想起自己是誰，人性 +2` }); }
    }

    if (drain(s.month)) { dh -= 1; ev.push({ text: '道行侵蝕，人性 −1' }); }

    s.power += gain;
    s.human = Math.min(HMAX, s.human + dh);
    if (s.human <= 0) {
      const p = s.cells.findIndex(o => o && o.id === 'paper');
      if (p >= 0) { ev.push({ cell: p, text: '紙替身替你燒了，人性回到 4' }); s.cells[p] = null; s.human = 4; }
      else { s.human = 0; s.over = { win: false, why: 'beast' }; }
    }
    const need = TRIALS[s.month];
    if (!s.over && need) {
      if (s.power < need) s.over = { win: false, why: 'thunder' };
      else if (s.month === MONTHS) s.over = { win: true, why: s.human >= 7 ? 'human' : s.human >= 3 ? 'half' : 'husk' };
      else ev.push({ text: `渡過天劫（需 ${need}）` });
    }
    s.last = { gain, dh: s.human - state.human, events: ev, action: a, offers: offers(state.seed, state.month) };
    s.history.push({ month: state.month, action: a, offers: s.last.offers, gain, power: s.power, human: s.human, events: ev.map(e => e.text) });
    if (!s.over) s.month++;
    return s;
  }

  const nextTrial = month => Object.keys(TRIALS).map(Number).find(m => m >= month);

  const api = { SIZE, CELLS, MONTHS, HMAX, HSTART, TRIALS, drain, ORGANS, rng, offers, create, neighbors, outputs, guarded, preyOf, roomOf, legal, step, nextTrial };
  if (typeof module !== 'undefined') module.exports = api; else root.EC = api;
})(this);
