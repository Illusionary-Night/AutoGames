// 視差 v1（垂直切片）：規則引擎（畫面與檢查腳本共用，不碰 DOM、沒有隨機）
(function (root) {
  const C = root.ParallaxContent || (typeof require === 'function' ? require('./content.js') && root.ParallaxContent : null);
  const DAYS = 6, SLOTS = 3, FORCE_CLOSE = 95;
  const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
  const tier = v => (v < 34 ? 0 : v < 67 ? 1 : 2);

  function create() {
    return { day: 1, slot: 0, eyes: 'open', S: 72, R: 30, L: 0, D: 0, loc: 'table', phase: 'title',
      seen: {}, refuse: {}, gone: {}, facts: [], diary: [], log: [], forced: false };
  }
  const chapter = day => (day <= 3 ? 1 : 2);

  function addFact(st, f) { if (!st.facts.includes(f)) st.facts.push(f); }
  // S、R 的變動只算 4 成：一局只有十八個行動，全選同一種做法會頂到極端，但不會第二章前就到底
  const SR = 0.4;
  function fx(st, d) { st.S = clamp(st.S + (d.S || 0) * SR); st.R = clamp(st.R + (d.R || 0) * SR); st.L = clamp(st.L + (d.L || 0)); st.D = clamp(st.D + (d.D || 0)); }
  function checkForce(st) { if (st.L >= FORCE_CLOSE && st.eyes === 'open') { st.eyes = 'closed'; st.forced = true; } }

  // 目前地圖上能去的地方：閉眼時哪裡也去不了
  function nodes(st) {
    if (st.eyes === 'closed') return [];
    return Object.keys(C.NODES).filter(k => !st.gone[k]);
  }
  function pickScene(st, node) {
    const list = C.SCENES[node].filter(s => s.minDay <= st.day);
    return list.find(s => !st.seen[s.id]) || list[list.length - 1];
  }
  function sceneText(st, sc) {
    if (st.eyes === 'closed') return sc.closed[Math.min(tier(st.D), sc.closed.length - 1)];
    return sc.open[Math.min(tier(st.L), sc.open.length - 1)];
  }
  function endSlot(st) {
    st.slot++;
    if (st.slot >= SLOTS) st.phase = 'night';
  }

  // 去某處。第二章想去遠處會被主角的自述擋下；第四次之後該處消失
  function visit(st, node) {
    if (st.eyes !== 'open') return null;
    const far = C.NODES[node].far;
    if (chapter(st.day) === 2 && far) {
      const n = st.refuse[node] || 0;
      st.refuse[node] = n + 1;
      if (n >= 3) st.gone[node] = true;
      addFact(st, 'blocked');
      st.log.push(`d${st.day} 想去${C.NODES[node].name}：${n + 1}`);
      const canInsist = st.R >= 50 && n <= 1;
      return { type: 'refuse', node, line: C.REFUSE[Math.min(n, 3)], canInsist };
    }
    return enter(st, node, 0);
  }
  function enter(st, node, extraL) {
    const sc = pickScene(st, node);
    st.seen[sc.id] = true; st.loc = node;
    if (extraL) { st.S = clamp(st.S - 10); st.L = clamp(st.L + extraL); }
    st.log.push(`d${st.day} 到${C.NODES[node].name}（${sc.id}）`);
    return { type: 'scene', node, scene: sc };
  }
  function insist(st, node) { return enter(st, node, 10); }

  function choose(st, sc, key) {
    const o = sc[key];
    fx(st, o.fx); st.L = clamp(st.L + 6); addFact(st, o.fact); // 睜眼看東西本身就耗眼力
    st.log.push(`d${st.day} ${key === 'look' ? '仔細看' : '別多想'} S${st.S} R${st.R} L${st.L}`);
    checkForce(st); endSlot(st);
    return o.res;
  }
  // 閉眼待著：恢復視力與穩定，但現實接觸度下降、更沉溺
  function stay(st) {
    if (st.eyes !== 'closed') return null;
    const sc = pickScene(st, st.loc);
    fx(st, { S: 3, R: -5, L: -20, D: 12 }); addFact(st, 'stay');
    st.log.push(`d${st.day} 閉眼待著 S${st.S} R${st.R} L${st.L} D${st.D}`);
    endSlot(st);
    return sceneText(st, sc);
  }
  function toggleEyes(st) {
    if (st.eyes === 'open') st.eyes = 'closed';
    else if (st.L < FORCE_CLOSE) st.eyes = 'open';
    st.forced = false;
    return st.eyes;
  }

  // 日記：舊的內容會隨時間與穩定度被悄悄改寫（不通知）
  function diaryVariant(st, entryDay) {
    const d = st.day - entryDay;
    return Math.min(2, (d >= 2 ? 1 : 0) + (d >= 1 && (d >= 4 || st.S < 40) ? 1 : 0));
  }
  function entryLines(st, entry) {
    const v = diaryVariant(st, entry.day);
    return ['start', ...entry.facts, 'end'].map(k => C.DIARY[k][v]).filter(Boolean);
  }
  function tonight(st) { return { day: st.day, facts: st.facts.slice() }; }
  function finishNight(st) {
    st.diary.push(tonight(st));
    st.day++; st.slot = 0; st.facts = [];
    if (st.day > DAYS) { st.phase = 'end'; return; }
    st.phase = 'day';
    st.L = clamp(st.L - 12); st.D = Math.max(st.D, (st.day - 1) * 6);
    st.eyes = 'open'; st.loc = 'table'; st.forced = false;
    if (st.day >= 6) for (const k of Object.keys(C.NODES)) if (C.NODES[k].far) st.gone[k] = true;
  }
  const quest = st => C.QUEST[Math.min(st.day, DAYS) - 1];
  const morning = st => C.MORNING[Math.min(st.day, DAYS) - 1];

  root.Parallax = { create, chapter, nodes, visit, insist, choose, stay, toggleEyes, sceneText, pickScene, diaryVariant, entryLines, tonight, finishNight, quest, morning, tier, DAYS, SLOTS };
})(typeof window !== 'undefined' ? window : globalThis);
