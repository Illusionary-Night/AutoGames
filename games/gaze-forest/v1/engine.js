// 雲裡有東西：規則（畫面與模擬共用）
(function (root) {
  const CFG = {
    W: 400, H: 600, TIME: 90, GOAL: 5, LIVES: 3,
    DELAY: 1,        // 你看到的鼯是多久以前的牠
    CATCH: 30,         // 抓取判定半徑
    PERCH: .25,        // 停在枝上的平均秒數
    COOLDOWN: 1.1,      // 兩次出手的間隔
    LOOK: 120,         // 視線多近算「在注意牠」
    LOCK_UP: .9, LOCK_DOWN: .22, LOCK_SHUT: .8,
    DIVE: 1.0,         // 俯衝到抓中的時間
  };
  const BRANCHES = [[60, 190], [200, 150], [340, 200], [90, 320], [250, 290], [330, 380], [70, 450], [210, 420], [320, 500], [150, 530]];

  function random(s) {
    s.seed = s.seed + 0x6D2B79F5 | 0;
    let t = Math.imul(s.seed ^ s.seed >>> 15, 1 | s.seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function newGame(seed) {
    const s = { seed: seed | 0, t: 0, caught: 0, lives: CFG.LIVES, over: false, won: false, cool: 0,
      squirrel: { x: BRANCHES[0][0], y: BRANCHES[0][1], at: 0, move: null, wait: 1.2, angle: 0 },
      trail: [], falcon: { x: 320, y: 90, tx: 120, ty: 100, lock: 0, dive: 0, follow: false, phase: 4, rest: 0 } };
    return s;
  }

  // 鼯：在樹枝間沿弧線滑翔
  function moveSquirrel(s, dt) {
    const q = s.squirrel;
    if (!q.move) {
      q.wait -= dt;
      if (q.wait > 0) return;
      let to;
      do to = Math.floor(random(s) * BRANCHES.length); while (to === q.at || Math.hypot(BRANCHES[to][0] - q.x, BRANCHES[to][1] - q.y) < 110);
      const [x1, y1] = BRANCHES[to], mx = (q.x + x1) / 2, my = (q.y + y1) / 2, bend = (random(s) - .5) * 220;
      const n = Math.hypot(x1 - q.x, y1 - q.y);
      q.move = { x0: q.x, y0: q.y, cx: mx - (y1 - q.y) / n * bend, cy: my + (x1 - q.x) / n * bend, x1, y1, t: 0, dur: .9 + n / 330 + random(s) * .3 };
      q.at = to;
    }
    const m = q.move;
    m.t = Math.min(1, m.t + dt / m.dur);
    const u = 1 - m.t, x = u * u * m.x0 + 2 * u * m.t * m.cx + m.t * m.t * m.x1, y = u * u * m.y0 + 2 * u * m.t * m.cy + m.t * m.t * m.y1;
    if (Math.hypot(x - q.x, y - q.y) > .01) q.angle = Math.atan2(y - q.y, x - q.x);
    q.x = x; q.y = y;
    if (m.t >= 1) { q.move = null; q.wait = CFG.PERCH * (.5 + random(s)); }
  }

  // 玩家看到的鼯：DELAY 秒前的紀錄
  function seen(s, delay = CFG.DELAY) {
    const when = s.t - delay;
    for (let i = s.trail.length - 1; i >= 0; i--) if (s.trail[i].t <= when) return s.trail[i];
    return s.trail[0] || { x: s.squirrel.x, y: s.squirrel.y, angle: 0, t: 0 };
  }

  // 隼：平時巡弋，有時尾隨鼯；被注意就逼近視線
  function moveFalcon(s, dt, gaze, shut, events) {
    const f = s.falcon;
    if (f.dive > 0) {
      f.dive -= dt;
      f.x += (f.tx - f.x) * Math.min(1, dt * 5); f.y += (f.ty - f.y) * Math.min(1, dt * 5);
      if (shut) { f.shutFor = (f.shutFor || 0) + dt; } else f.shutFor = 0;
      if (f.shutFor >= .25) { f.dive = 0; f.lock = 0; f.rest = 3; events.push('lost'); leave(s); }
      else if (f.dive <= 0) { s.lives--; f.dive = 0; f.lock = 0; f.rest = 4; events.push('strike'); leave(s); }
      return;
    }
    f.rest = Math.max(0, f.rest - dt);
    f.phase -= dt;
    if (f.phase <= 0) {
      f.follow = !f.follow;
      f.phase = f.follow ? 5 + random(s) * 4 : 3 + random(s) * 3;
      if (!f.follow) leave(s);
    }
    const d = shut ? Infinity : dist(f, gaze);
    if (shut) f.lock -= CFG.LOCK_SHUT * dt;
    else if (d < CFG.LOOK && f.rest <= 0) f.lock += CFG.LOCK_UP * (1 - d / CFG.LOOK * .6) * dt;
    else f.lock -= CFG.LOCK_DOWN * dt;
    f.lock = Math.max(0, Math.min(1, f.lock));
    let tx = f.tx, ty = f.ty, speed = 40;
    if (f.follow) { tx = s.squirrel.x; ty = s.squirrel.y - 45; speed = 85; }
    if (f.lock > .5 && !shut) { tx = gaze.x; ty = gaze.y; speed = 45 + 60 * f.lock; }
    const n = Math.hypot(tx - f.x, ty - f.y);
    if (n > 1) { const k = Math.min(n, speed * dt) / n; f.x += (tx - f.x) * k; f.y += (ty - f.y) * k; }
    if (f.lock >= 1) { f.dive = CFG.DIVE; f.shutFor = 0; f.tx = gaze.x; f.ty = gaze.y; events.push('dive'); }
  }
  function leave(s) {
    s.falcon.tx = 40 + random(s) * 320; s.falcon.ty = 60 + random(s) * 90; s.falcon.follow = false; s.falcon.phase = 3 + random(s) * 3;
  }

  // input: { x, y 視線位置, shut 閉眼, grab 這一刻出手 }；回傳發生的事
  function update(s, dt, input) {
    const events = [];
    if (s.over) return events;
    s.t += dt;
    moveSquirrel(s, dt);
    s.trail.push({ t: s.t, x: s.squirrel.x, y: s.squirrel.y, angle: s.squirrel.angle });
    while (s.trail.length > 2 && s.trail[1].t < s.t - 2) s.trail.shift();
    s.cool = Math.max(0, s.cool - dt);
    if (input.grab && !input.shut && s.cool <= 0) {
      s.cool = CFG.COOLDOWN;
      if (Math.hypot(input.x - s.squirrel.x, input.y - s.squirrel.y) <= CFG.CATCH) {
        s.caught++; events.push('catch');
        // 受驚：立刻竄向別處
        s.squirrel.move = null; s.squirrel.wait = 0;
      } else events.push('miss');
    }
    moveFalcon(s, dt, input, !!input.shut, events);
    if (s.caught >= CFG.GOAL) { s.over = true; s.won = true; }
    else if (s.lives <= 0 || s.t >= CFG.TIME) s.over = true;
    return events;
  }

  const api = { CFG, BRANCHES, newGame, update, seen };
  if (typeof module !== 'undefined') module.exports = api; else root.Gaze = api;
})(this);
