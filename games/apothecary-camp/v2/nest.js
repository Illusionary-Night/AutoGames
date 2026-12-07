// 蟻巢觀察場景：和思泉樹同一套操作（看、出手、閉眼），三個時段各有兩件事
(function (root) {
  const CFG = {
    END: 24, DWELL: 2.2,
    W1: [3, 7], W2: [10, 14], W3: [17, 21],   // 蟻隊／刺球、巢壁／寶石光、毒蟻／回巢
    TRAIL: { x: 110, y: 205 }, MOUND: { x: 250, y: 150 }, WALL: { x: 262, y: 180 }, GEM: { x: 70, y: 255 }, PREY: { x: 330, y: 250 },
    PULL: 3.6, STRIKE: 1.3,
  };
  const inside = (w, t) => t >= w[0] && t < w[1];
  const near = (a, p, r) => Math.hypot(a.x - p.x, a.y - p.y) <= r;
  const newScene = () => ({ t: 0, notes: [], flags: [], dwell: {}, stare: 0, strike: 0, shutFor: 0, done: false });

  function things(o) {
    const t = o.t, out = { ball: null, wall: inside(CFG.W2, t), gem: inside(CFG.W2, t), prey: inside(CFG.W3, t), march: 0 };
    if (inside(CFG.W1, t)) {
      const k = (t - CFG.W1[0]) / (CFG.W1[1] - CFG.W1[0]), roll = Math.min(1, k / .45);
      // 滾到濕沙處停下、扎根
      out.ball = { x: 410 - 78 * roll, y: 252 - Math.abs(Math.sin(roll * 9)) * 20 * (1 - roll), a: roll * 12, root: Math.max(0, k - .45) / .55 };
      out.march = 1;     // 出巢
    }
    if (inside(CFG.W3, t)) out.march = -1;   // 回巢
    return out;
  }

  // input: { x, y, shut, tap }
  function update(o, dt, input) {
    const events = [];
    if (o.done) return events;
    o.t += dt;
    const add = id => { if (!o.notes.includes(id)) { o.notes.push(id); events.push('note:' + id); } };
    const grow = (key, on, id) => {
      o.dwell[key] = on ? (o.dwell[key] || 0) + dt : 0;
      if (on && o.dwell[key] >= CFG.DWELL) add(id);
    };
    const looking = !input.shut, now = things(o);
    grow('trail', looking && now.march !== 0 && near(input, CFG.TRAIL, 55), 'trail');
    grow('wake', looking && !!now.ball && near(input, now.ball, 55), 'wake');
    grow('coat', looking && now.wall && near(input, CFG.WALL, 55), 'coat');
    grow('venom', looking && now.prey && near(input, CFG.PREY, 50), 'venom');
    const atGem = looking && now.gem && near(input, CFG.GEM, 45);
    grow('greed', atGem, 'greed');
    if (o.strike > 0) {
      o.strike -= dt;
      o.shutFor = input.shut ? o.shutFor + dt : 0;
      if (o.shutFor >= .25) { o.strike = 0; o.stare = 0; events.push('lost'); }
      else if (o.strike <= 0) { o.strike = 0; o.stare = 0; o.flags.push('stung'); events.push('strike'); }
    } else {
      o.stare = Math.max(0, o.stare + (atGem ? dt : -dt * 2));
      if (o.stare >= CFG.PULL && !o.flags.includes('stung')) { o.strike = CFG.STRIKE; o.shutFor = 0; events.push('pull'); }
    }
    if (o.t >= CFG.END && o.strike <= 0) o.done = true;
    return events;
  }

  const api = { CFG, newScene, update, things };
  if (typeof module !== 'undefined') module.exports = api; else root.Nest = api;
})(this);
