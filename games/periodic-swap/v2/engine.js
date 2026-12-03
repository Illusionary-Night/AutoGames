// 週期交換五子棋：規則引擎與電腦對手（遊戲畫面與模擬器共用）
(function (root) {
  const N = 15, CELLS = N * N;
  const PLAYERS = ['A', 'B'];
  const PRESETS = {
    short: { name: '短週期', F: 6, T: 10, O: 5 },
    mid: { name: '中週期', F: 6, T: 14, O: 7 },
    long: { name: '長週期', F: 10, T: 18, O: 9 },
  };

  // 所有長度 5 的連線
  const LINES = [], AT = Array.from({ length: CELLS }, () => []);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const ex = x + dx * 4, ey = y + dy * 4;
    if (ex < 0 || ex >= N || ey < 0 || ey >= N) continue;
    const cells = [0, 1, 2, 3, 4].map(i => (y + dy * i) * N + x + dx * i);
    cells.forEach(c => AT[c].push(LINES.length));
    LINES.push(cells);
  }
  const NEAR = Array.from({ length: CELLS }, (_, c) => {
    const out = [], x = c % N, y = c / N | 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const a = x + dx, b = y + dy;
      if ((dx || dy) && a >= 0 && a < N && b >= 0 && b < N) out.push(b * N + a);
    }
    return out;
  });
  const WEIGHT = [0, 1, 12, 120, 1200, 0];

  // 步數（moves）包含落子與交換：交換本身用掉一步。放棄交換不算步
  // rules = { F, T, O, first }；first 為第一個窗口的擁有者（0=A，預設；1=B，此時 F 須為奇數）。F 為 null 代表沒有交換窗口（模擬對照用）
  // 回傳第 n 步之後擁有交換窗口的玩家（0=A、1=B），沒有則 -1
  function windowAfter(rules, n) {
    if (rules.F == null) return -1;
    const first = rules.first || 0;
    if (n >= rules.F && (n - rules.F) % rules.T === 0) return first;
    const s = rules.F + rules.O;
    if (n >= s && (n - s) % rules.T === 0) return 1 - first;
    return -1;
  }
  function nextWindow(rules, n) {
    for (let m = Math.max(n, 1); m <= CELLS * 2; m++) { const p = windowAfter(rules, m); if (p >= 0) return { move: m, player: p }; }
    return null;
  }

  // 顏色：0=黑、1=白。玩家 A 走奇數步，B 走偶數步；swapped 時 A 持白。盤面上黑白必定交替出現
  function create(rules) {
    return {
      rules, board: new Int8Array(CELLS).fill(-1), moves: 0, swapped: 0, pending: false, winner: null, winLine: null,
      count: [new Int8Array(LINES.length), new Int8Array(LINES.length)], score: [0, 0], fours: [0, 0], history: [],
    };
  }
  const toMove = g => g.moves % 2;
  const colorOf = (g, p) => p ^ g.swapped;

  function lineValue(g, l, c) { return g.count[1 - c][l] ? 0 : WEIGHT[g.count[c][l]]; }
  function isFour(g, l, c) { return g.count[c][l] === 4 && !g.count[1 - c][l] ? 1 : 0; }

  function setStone(g, cell, c, delta) {
    g.board[cell] = delta > 0 ? c : -1;
    for (const l of AT[cell]) {
      for (let k = 0; k < 2; k++) { g.score[k] -= lineValue(g, l, k); g.fours[k] -= isFour(g, l, k); }
      g.count[c][l] += delta;
      for (let k = 0; k < 2; k++) { g.score[k] += lineValue(g, l, k); g.fours[k] += isFour(g, l, k); }
    }
  }

  // 落子。呼叫前須沒有待決定的交換窗口
  function play(g, cell) {
    if (g.winner !== null || g.pending || g.board[cell] >= 0) return false;
    const p = toMove(g), c = colorOf(g, p);
    setStone(g, cell, c, 1);
    g.moves++;
    g.history.push({ cell, color: c, player: p });
    const five = AT[cell].find(l => g.count[c][l] === 5);
    if (five !== undefined) { g.winner = p; g.winLine = LINES[five]; }
    else if (g.history.length === CELLS) g.winner = -1;
    else g.pending = windowAfter(g.rules, g.moves) >= 0;
    return true;
  }

  // 交換窗口的決定。決定者是下一個行動的人：
  // 交換會用掉這一步，接著由被交換的一方落子；放棄則決定者照常落子
  function decide(g, swap) {
    if (!g.pending) return false;
    g.pending = false;
    if (swap) swapStep(g);
    return true;
  }
  function swapStep(g) {
    g.swapped ^= 1;
    g.moves++;
    g.pending = windowAfter(g.rules, g.moves) >= 0;
  }
  // 只用於搜尋
  function undoSwapStep(g) {
    g.swapped ^= 1;
    g.moves--;
    g.pending = false;
  }

  // ---- 電腦對手 ----
  const WIN = 1e7;

  function candidates(g, limit) {
    if (!g.history.length) return [(CELLS - 1) / 2];
    const seen = new Uint8Array(CELLS), list = [];
    for (let c = 0; c < CELLS; c++) if (g.board[c] >= 0) for (const n of NEAR[c]) if (g.board[n] < 0 && !seen[n]) {
      seen[n] = 1;
      let v = 0;
      for (const l of AT[n]) for (let k = 0; k < 2; k++) if (!g.count[1 - k][l]) v += WEIGHT[g.count[k][l] + 1] || 20000;
      list.push([v, n]);
    }
    list.sort((a, b) => b[0] - a[0]);
    return list.slice(0, limit).map(x => x[1]);
  }

  // 從下一位落子者角度評分。下一個交換窗口越近，非窗口擁有者的優勢越不可靠
  function evaluate(g) {
    const p = toMove(g), c = colorOf(g, p);
    let adv = g.score[c] * 1.25 - g.score[1 - c];
    const w = nextWindow(g.rules, g.moves + 1);
    if (w) {
      const owner = w.player === p ? 1 : -1, dist = w.move - g.moves;
      if (adv * owner < 0) adv *= dist <= 3 ? -0.3 : dist <= 6 ? 0.5 : 0.85;
    }
    return adv;
  }

  function search(g, depth, alpha, beta, width) {
    if (g.winner !== null) return 0;
    const p = toMove(g), c = colorOf(g, p);
    if (g.fours[c]) return WIN + depth;
    if (depth <= 0) return evaluate(g);
    let best = -Infinity;
    for (const cell of candidates(g, width)) {
      play(g, cell);
      let v;
      if (g.winner !== null) v = g.winner === p ? WIN + depth : 0;
      else v = -afterMove(g, depth - 1, -beta, -Math.max(alpha, best), width);
      undo(g);
      if (v > best) best = v;
      if (best >= beta) break;
    }
    return best === -Infinity ? 0 : best;
  }

  // 交換這一步的價值（以決定者角度）；呼叫時 pending 須為 false
  function swapValue(g, depth, alpha, beta, width) {
    swapStep(g);
    const v = -afterMove(g, depth - 1, -beta, -alpha, width);
    undoSwapStep(g);
    return v;
  }

  // 若有待決定的窗口，下一個行動者取「放棄（接著落子）」與「交換」中較好者
  function afterMove(g, depth, alpha, beta, width) {
    if (!g.pending) return search(g, depth, alpha, beta, width);
    g.pending = false;
    let best = search(g, depth, alpha, beta, width);
    if (best < beta) best = Math.max(best, swapValue(g, depth, Math.max(alpha, best), beta, width));
    g.pending = true;
    return best;
  }

  // 只用於搜尋：復原最後一手（交換狀態由呼叫端自行復原）
  function undo(g) {
    const h = g.history.pop();
    setStone(g, h.cell, h.color, -1);
    g.moves--; g.winner = null; g.winLine = null; g.pending = false;
  }

  const AI_LEVELS = { easy: { name: '輕鬆', depth: 2, width: 8, noise: 0.35 }, normal: { name: '認真', depth: 4, width: 9, noise: 0.05 } };

  function chooseMove(g, level, R = Math.random) {
    const p = toMove(g), c = colorOf(g, p);
    if (g.fours[c]) for (let l = 0; l < LINES.length; l++) if (isFour(g, l, c)) return LINES[l].find(x => g.board[x] < 0);
    const scored = [];
    let best = -Infinity;
    for (const cell of candidates(g, level.width + 3)) {
      play(g, cell);
      const v = g.winner !== null ? 0 : -afterMove(g, level.depth - 1, -Infinity, Infinity, level.width);
      undo(g);
      scored.push([v, cell]);
      best = Math.max(best, v);
    }
    // 在接近最佳的手之間隨機挑選；必敗或必勝時不放寬
    const slack = Math.abs(best) >= WIN / 2 ? 0 : Math.abs(best) * level.noise + 3;
    const pool = scored.filter(x => x[0] >= best - slack);
    return pool[R() * pool.length | 0][1];
  }

  function chooseSwap(g, level) {
    g.pending = false;
    const keep = search(g, level.depth, -Infinity, Infinity, level.width);
    const swap = swapValue(g, level.depth, -Infinity, Infinity, level.width);
    g.pending = true;
    return swap > keep;
  }

  // 自訂時間軸。窗口要落在對手下完之後，因此 T 為偶數、O 為奇數；第一個窗口歸誰由 F 的奇偶決定
  const range = (from, to, step) => Array.from({ length: (to - from) / step + 1 }, (_, i) => from + i * step);
  const OPTIONS = { F: range(2, 20, 1), T: range(6, 30, 2) };
  const offsets = T => range(1, T - 1, 2);
  const validRules = (F, T, O) => OPTIONS.F.includes(F) && OPTIONS.T.includes(T) && offsets(T).includes(O);
  const makeRules = (F, T, O) => ({ F, T, O, first: F % 2 });

  const api = { makeRules, validRules, offsets, OPTIONS, N, CELLS, PLAYERS, PRESETS, AI_LEVELS, LINES, create, play, decide, toMove, colorOf, windowAfter, nextWindow, chooseMove, chooseSwap };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
