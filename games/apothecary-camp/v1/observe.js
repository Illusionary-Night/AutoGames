// 觀察場景：時間一直走，三個時段各有兩件同時發生的事（畫面與檢查腳本共用）
(function (root) {
  const CFG = {
    END: 27, DWELL: 2.2, BUSY: 3.2, GONE: 2,   // GONE：紙頁與落果只撿得到這麼久
    W1: [4, 7.5], W2: [12, 15.5], W3: [20, 23.5],   // 蝶／紙頁、影子／落果、蝶／雲
    TURN: { x: 250, y: 98, r: 55 }, CLOUD: { x: 346, y: 40, r: 42 },
    STARE: 5, DIVE: 1.3,
  };
  const inside = (w, t) => t >= w[0] && t < w[1];
  const near = (a, x, y, r) => Math.hypot(a.x - x, a.y - y) <= r;
  const lerp = (a, b, k) => a + (b - a) * Math.max(0, Math.min(1, k));

  const newScene = elf => ({ t: 0, elf: !!elf, notes: [], flags: [], busy: 0, reading: null, dwell: {}, stare: 0, dive: 0, shutFor: 0, done: false });

  // 這一刻場景裡的東西
  function things(o) {
    const t = o.t, out = { butterflies: [], shadow: null, paper: null, fruit: null };
    for (let i = 0; i < 9; i++) {
      // 平時零星飛過，時段內成群飛向高枝再掉頭
      const wave = [CFG.W1, CFG.W3].find(w => t >= w[0] - 1 && t < w[1] + .5);
      const side = i % 2 ? 1 : -1, phase = i * .73;
      if (wave) {
        const span = wave[1] - wave[0], k = ((t - wave[0] + 1 + i * .19) % (span * .62)) / (span * .62);
        const reach = Math.sin(k * Math.PI);   // 飛近、掉頭、飛遠
        out.butterflies.push({ x: lerp(side < 0 ? 40 : 400, CFG.TURN.x + side * 22, reach) + Math.sin(t * 5 + phase) * 6,
          y: lerp(150 + (i % 4) * 30, CFG.TURN.y + (i % 3) * 14 - 12, reach) + Math.cos(t * 6 + phase) * 5, a: side * (k < .5 ? -30 : 150) });
      } else if (i < 3) {
        out.butterflies.push({ x: 40 + ((t * 18 + i * 140) % 360), y: 190 + Math.sin(t * 2 + phase) * 24 + i * 12, a: 20 });
      }
    }
    if (inside(CFG.W2, t)) {
      const k = (t - CFG.W2[0]) / (CFG.W2[1] - CFG.W2[0]);
      out.shadow = { x: lerp(125, 265, k), y: 62 + Math.sin(k * Math.PI) * 26, angle: Math.cos(k * Math.PI) * .45 };
    }
    if (inside([CFG.W1[0], CFG.W1[0] + CFG.GONE], t) && !o.flags.includes('paper')) {
      const k = (t - CFG.W1[0]) / CFG.GONE;
      out.paper = { x: lerp(118, 10, k), y: 268 - Math.abs(Math.sin(k * 9)) * 22, a: k * 500 };
    }
    if (inside([CFG.W2[0], CFG.W2[0] + CFG.GONE], t) && !o.flags.includes('fruit')) {
      const k = t - CFG.W2[0];
      out.fruit = { x: 306 + Math.max(0, k - 1) * 50, y: k < .8 ? lerp(108, 268, (k / .8) ** 2) : 268 };
    }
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
    if (o.busy > 0) { o.busy -= dt; if (o.busy <= 0) o.reading = null; }
    const free = o.busy <= 0, looking = free && !input.shut, now = things(o);

    if (looking && input.tap) {
      if (now.paper && near(input, now.paper.x, now.paper.y, 30)) { o.flags.push('paper'); o.reading = 'paper'; o.busy = CFG.BUSY; add('rumor'); events.push('paper'); }
      else if (now.fruit && near(input, now.fruit.x, now.fruit.y, 30)) { o.flags.push('fruit'); o.reading = 'fruit'; o.busy = CFG.BUSY; add('memory'); events.push('fruit'); }
    }
    const wave = inside(CFG.W1, o.t) || inside(CFG.W3, o.t);
    grow('avoid', looking && wave && near(input, CFG.TURN.x, CFG.TURN.y, CFG.TURN.r), 'avoid');
    grow('shadow', looking && !!now.shadow && near(input, now.shadow.x, now.shadow.y, 62), 'shadow');
    grow('lag', free && input.shut && o.elf && inside(CFG.W2, o.t), 'lag');

    const atCloud = looking && near(input, CFG.CLOUD.x, CFG.CLOUD.y, CFG.CLOUD.r);
    grow('glint', atCloud && inside(CFG.W3, o.t), 'glint');
    if (o.dive > 0) {
      o.dive -= dt;
      o.shutFor = input.shut ? o.shutFor + dt : 0;
      if (o.shutFor >= .25) { o.dive = 0; o.stare = 0; events.push('lost'); }
      else if (o.dive <= 0) { o.dive = 0; o.stare = 0; o.flags.push('hurt'); add('cloud'); events.push('strike'); }
    } else {
      o.stare = Math.max(0, o.stare + (atCloud ? dt : -dt * 1.5));
      if (o.stare >= CFG.STARE && !o.flags.includes('hurt')) { o.dive = CFG.DIVE; o.shutFor = 0; events.push('dive'); }
    }
    if (o.t >= CFG.END && o.dive <= 0) o.done = true;
    return events;
  }

  const api = { CFG, newScene, update, things };
  if (typeof module !== 'undefined') module.exports = api; else root.Observe = api;
})(this);
