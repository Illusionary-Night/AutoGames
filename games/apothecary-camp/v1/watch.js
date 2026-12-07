// 觀察場景的畫面與操作：兩個地點共用「看、出手、閉眼」
const Watch = (function () {
  const sprite = svg => { const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); return i; };
  const input = { x: 200, y: 160, shut: false, tap: false };
  let current = null;

  window.addEventListener('keydown', e => { if (e.code === 'Space' && current) { e.preventDefault(); input.shut = true; } });
  window.addEventListener('keyup', e => { if (e.code === 'Space' && current) { e.preventDefault(); input.shut = false; } });
  window.addEventListener('blur', () => { input.shut = false; });

  function glow(ctx, x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }

  // ---------- 思泉樹 ----------
  const forest = {
    engine: () => Observe, make: () => Observe.newScene(true), bg: () => Scenes('stage'),
    intro: '蝶、樹冠、天空，事情會同時發生。',
    cues: [['一大群蝶朝樹飛來。腳邊有張紙被風掀起。', [1046.5, 1318.5]], ['樹冠裡有什麼滑過。同時，一顆果子掉了下來。', [784, 196]], ['蝶群又來了。天上那朵雲好像閃了一下。', [1318.5, 1865]]],
    events: { dive: '它在看你。', strike: '肩上一痛。雲有爪子。', lost: '一陣風從頭頂掠過。' },
    heard: o => o.t >= Observe.CFG.W2[0] && o.t < Observe.CFG.W2[1] ? '高處有個聲音，同時是早一點的和晚一點的。' : '靈子流動的聲音，很安靜。',
    danger: o => o.dive > 0,
    draw(ctx, o, c, squirrel) {
      const OC = Observe.CFG, now = Observe.things(o), cl = OC.CLOUD;
      ctx.fillStyle = 'rgba(215,232,245,.5)';
      for (const [dx, dy, r] of [[0, 0, 15], [-17, 4, 11], [17, 3, 12], [-5, -8, 11], [9, -6, 10]]) { ctx.beginPath(); ctx.arc(cl.x + dx + Math.sin(c + dx) * 1.5, cl.y + dy, r, 0, 7); ctx.fill(); }
      if (o.t >= OC.W3[0] && o.t < OC.W3[1]) glow(ctx, cl.x + 5, cl.y - 3, 13 * Math.pow(Math.abs(Math.sin(c * 2.4)), 4) + 1, 'rgba(150,255,235,.95)');
      if (now.shadow && squirrel.complete) {
        glow(ctx, now.shadow.x, now.shadow.y, 44, 'rgba(150,235,255,.45)');
        for (const [lag, a] of [[48, .22], [24, .45], [0, 1]]) {
          ctx.save(); ctx.globalAlpha = a; ctx.translate(now.shadow.x - lag, now.shadow.y - lag * now.shadow.angle); ctx.rotate(now.shadow.angle);
          ctx.drawImage(squirrel, -250 * .31, -150 * .31, 124, 93); ctx.restore();
        }
      }
      now.butterflies.forEach((b, i) => {
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a * Math.PI / 180); ctx.scale(.55 * (.45 + .55 * Math.abs(Math.sin(c * 11 + i))), .55); ctx.fillStyle = '#5aa0ff';
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 11, -6, 11, 8, s * -.6, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(s * 7, 8, 7, 5, s * .6, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#12284a'; ctx.fillRect(-1.5, -10, 3, 22); ctx.restore();
      });
    },
    items(ctx, o, c) {
      const now = Observe.things(o);
      if (now.paper) {
        ctx.save(); ctx.translate(now.paper.x, now.paper.y); ctx.rotate(Math.sin(now.paper.a / 57) * .8); ctx.fillStyle = '#e8dcc0'; ctx.fillRect(-11, -8, 22, 16);
        ctx.strokeStyle = '#6b5a40'; ctx.lineWidth = 1; for (const y of [-3, 1, 5]) { ctx.beginPath(); ctx.moveTo(-7, y); ctx.lineTo(7, y); ctx.stroke(); } ctx.restore();
      }
      if (now.fruit) { glow(ctx, now.fruit.x, now.fruit.y, 24 + Math.sin(c * 9) * 4, 'rgba(110,170,255,.95)'); ctx.fillStyle = '#cfe6ff'; ctx.beginPath(); ctx.arc(now.fruit.x, now.fruit.y, 6, 0, 7); ctx.fill(); }
    },
    overlay(ctx, o) {
      if (!o.reading) return;
      ctx.fillStyle = o.reading === 'paper' ? 'rgba(232,220,192,.97)' : 'rgba(205,225,255,.92)'; ctx.fillRect(40, 70, 320, 160); ctx.fillStyle = '#2a2418';
      (o.reading === 'paper' ? ['不知誰留下的字，墨跡抖得厲害：', '「兔子看天的時候，不要跟著看。', '越想看清楚，牠越清楚你在哪。」'] : ['你撿起落果咬了一口。舌尖一涼，', '很小的時候的某個午後，', '誰在叫你回家。']).forEach((t, i) => ctx.fillText(t, 200, 128 + i * 28));
    },
  };

  // ---------- 蟻巢 ----------
  function ant(ctx, x, y, a, k, c) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(k, k);
    ctx.strokeStyle = '#120d10'; ctx.lineWidth = 1.4;
    for (const dx of [-5, 0, 5]) for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(dx, 0); ctx.lineTo(dx + Math.sin(c * 14 + dx + s) * 3, s * 9); ctx.stroke(); }
    ctx.fillStyle = '#2b2429';
    for (const [ex, rx, ry] of [[-9, 7, 5.5], [0, 4.5, 3.5], [8, 5, 4.5]]) { ctx.beginPath(); ctx.ellipse(ex, 0, rx, ry, 0, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#0a0709'; ctx.fillRect(-12, -5, 2, 10); ctx.fillRect(-7, -5, 2, 10);
    ctx.restore();
  }
  const nest = {
    engine: () => Nest, make: () => Nest.newScene(), bg: () => Desert('nest'),
    intro: '蟻巢、沙地、腳邊，事情會同時發生。',
    cues: [['一整隊工蟻湧出巢口。一顆乾硬的刺球正滾過來。', [196, 233]], ['巢壁塌了一角。腳邊的沙裡有什麼亮了一下。', [147, 1568]], ['蟻隊回來了。不遠處，一隻蟻咬住了沙鼠。', [233, 220]]],
    events: { pull: '好亮。再靠近一點就好……', strike: '沙裡彈起一條尾巴。你整條手臂都麻了。', lost: '你把眼睛閉緊，那股想要的念頭退了下去。' },
    heard: () => '沙粒摩擦的聲音，很多很多腳。',
    danger: o => o.strike > 0,
    draw(ctx, o, c) {
      const C = Nest.CFG, now = Nest.things(o);
      // 平時零星的蟻；出巢、回巢時成隊
      const count = now.march ? 12 : 2;
      for (let i = 0; i < count; i++) {
        const k = ((c * .16 + i / count) % 1), p = now.march < 0 ? 1 - k : k;
        const x = 204 - p * 190, y = 214 + Math.sin(p * 7) * 9 - Math.sin(p * 3.1) * 12;
        ant(ctx, x, y + (i % 2) * 5, now.march < 0 ? 0 : Math.PI, .9, c + i);
      }
      if (now.wall) {
        ctx.fillStyle = '#2a1c24'; ctx.beginPath(); ctx.ellipse(C.WALL.x, C.WALL.y, 30, 24, 0, 0, 7); ctx.fill();
        glow(ctx, C.WALL.x, C.WALL.y, 30 + Math.sin(c * 4) * 4, 'rgba(130,230,255,.75)');
        ctx.strokeStyle = '#6b6470'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(C.WALL.x, C.WALL.y, 29, 23, 0, 0, 7); ctx.stroke();
        ant(ctx, C.WALL.x - 4, C.WALL.y + 8, -.4, .7, c);
      }
    },
    items(ctx, o, c) {
      const C = Nest.CFG, now = Nest.things(o);
      if (now.prey) {
        ctx.fillStyle = '#e0bc8c'; ctx.beginPath(); ctx.ellipse(C.PREY.x, C.PREY.y, 16, 9, 0, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(C.PREY.x + 14, C.PREY.y - 7, 7, 0, 7); ctx.fill();
        ctx.strokeStyle = '#e0bc8c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(C.PREY.x - 15, C.PREY.y); ctx.quadraticCurveTo(C.PREY.x - 30, C.PREY.y + 4, C.PREY.x - 34, C.PREY.y - 6); ctx.stroke();
        ctx.fillStyle = '#2a1c18'; ctx.beginPath(); ctx.arc(C.PREY.x + 16, C.PREY.y - 8, 2, 0, 7); ctx.fill();
        ant(ctx, C.PREY.x - 6, C.PREY.y - 10, 1.1, 1.1, c * .2);
        glow(ctx, C.PREY.x, C.PREY.y - 6, 20, `rgba(190,130,255,${.3 + .3 * Math.abs(Math.sin(c * 3))})`);
      }
      if (now.ball) {
        const b = now.ball;
        ctx.fillStyle = 'rgba(90,60,60,.55)'; ctx.beginPath(); ctx.ellipse(332, 266, 34, 8, 0, 0, 7); ctx.fill();
        if (b.root > 0) {
          ctx.strokeStyle = '#8fbf6a'; ctx.lineWidth = 2;
          for (const s of [-1.4, -.5, .4, 1.3]) { ctx.beginPath(); ctx.moveTo(b.x, b.y + 8); ctx.quadraticCurveTo(b.x + s * 8, b.y + 12, b.x + s * 17 * b.root, b.y + 9 + 12 * b.root); ctx.stroke(); }
        }
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
        ctx.strokeStyle = b.root > .5 ? '#b5da7c' : '#e2b473'; ctx.lineWidth = 2.2;
        for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 21, Math.sin(a) * 21); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(0, 0, 9, 0, 5); ctx.stroke(); ctx.restore();
      }
      if (now.gem) {
        glow(ctx, C.GEM.x, C.GEM.y, 18 + 8 * Math.abs(Math.sin(c * 3)), 'rgba(255,215,90,.95)');
        ctx.fillStyle = '#ffe89a'; ctx.beginPath(); ctx.moveTo(C.GEM.x, C.GEM.y - 9); ctx.lineTo(C.GEM.x + 7, C.GEM.y); ctx.lineTo(C.GEM.x, C.GEM.y + 6); ctx.lineTo(C.GEM.x - 7, C.GEM.y); ctx.fill();
      }
      if (o.strike > 0) {
        const k = 1 - o.strike / C.STRIKE;
        ctx.strokeStyle = '#c9a25a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(C.GEM.x - 20, C.GEM.y + 20); ctx.quadraticCurveTo(C.GEM.x - 50, C.GEM.y - 90 * k, C.GEM.x + 10 * k, C.GEM.y - 55 * k); ctx.stroke();
        ctx.fillStyle = '#4a2c1c'; ctx.beginPath(); ctx.arc(C.GEM.x + 10 * k, C.GEM.y - 55 * k, 6, 0, 7); ctx.fill();
      }
    },
    overlay() {},
  };

  const PLACES = { forest, desert: nest };

  // root: 放畫面的元素；sound(freqs)：出聲；noteText(id)；done(notes)
  function start(root, place, { sound, noteText, done }) {
    const P = PLACES[place], E = P.engine();
    root.innerHTML = '<div class="watch"><canvas width="800" height="600"></canvas><div class="cover">' +
      `<p>${P.intro}<br><b>不可能全部看到。</b></p><p>看：移動滑鼠或手指，停在想看清楚的地方。<br>出手：點一下地上的東西。<br>閉眼：按住下面的按鈕或空白鍵。</p>` +
      '<button class="begin">開始觀察</button></div></div><button class="shut">閉眼（按住）</button><div class="said line">你找了個不顯眼的位置。</div>';
    const canvas = root.querySelector('canvas'), ctx = canvas.getContext('2d'), line = root.querySelector('.line'), shut = root.querySelector('.shut'), cover = root.querySelector('.cover');
    const bg = sprite(P.bg().replace('<svg ', '<svg width="800" height="600" ')), squirrel = sprite(Creatures.squirrelSprite());
    const w = current = { o: null, last: 0, clock: 0, wave: 0, touch: null, flash: 0 };
    input.shut = false; input.tap = false;
    const look = e => { const r = canvas.getBoundingClientRect(); input.x = (e.clientX - r.left) / r.width * 400; input.y = (e.clientY - r.top) / r.height * 300; return { x: input.x, y: input.y }; };
    canvas.addEventListener('pointerdown', e => { const p = look(e); if (e.pointerType === 'mouse') input.tap = true; else w.touch = { ...p, t: Date.now() }; });
    canvas.addEventListener('pointermove', look);
    canvas.addEventListener('pointerup', e => {
      if (e.pointerType === 'mouse' || !w.touch) return;
      const p = look(e);
      if (Math.hypot(p.x - w.touch.x, p.y - w.touch.y) < 14 && Date.now() - w.touch.t < 350) input.tap = true;
      w.touch = null;
    });
    const set = on => { input.shut = on; shut.classList.toggle('on', on); };
    shut.addEventListener('pointerdown', e => { e.preventDefault(); set(true); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => shut.addEventListener(n, () => set(false)));
    shut.addEventListener('contextmenu', e => e.preventDefault());
    root.querySelector('.begin').addEventListener('click', e => { e.stopPropagation(); cover.hidden = true; input.shut = false; input.tap = false; w.o = P.make(); sound([523.3]); });

    function draw() {
      const o = w.o || P.make(), C = E.CFG;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.drawImage(bg, 0, 0, 400, 300);
      P.draw(ctx, o, w.clock, squirrel);
      const v = ctx.createRadialGradient(input.x, input.y, 45, input.x, input.y, 170);
      v.addColorStop(0, 'rgba(4,7,12,0)'); v.addColorStop(1, `rgba(4,7,12,${place === 'forest' ? .6 : .5})`);
      ctx.fillStyle = v; ctx.fillRect(0, 0, 400, 300);
      P.items(ctx, o, w.clock);
      const k = Math.min(1, Math.max(0, ...Object.entries(o.dwell).filter(([key]) => !o.notes.includes(key)).map(([, t]) => t / C.DWELL)));
      if (k > 0) { ctx.strokeStyle = 'rgba(170,255,240,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(input.x, input.y, 22, -1.57, -1.57 + 6.28 * k); ctx.stroke(); }
      if (P.danger(o)) { ctx.fillStyle = 'rgba(255,190,90,.22)'; ctx.fillRect(0, 0, 400, 300); }
      ctx.textAlign = 'center'; ctx.font = '13px "Noto Serif TC","PMingLiU",serif';
      if (input.shut && w.o) { ctx.fillStyle = 'rgba(2,3,6,.96)'; ctx.fillRect(0, 0, 400, 300); ctx.fillStyle = '#8aa3bd'; ctx.fillText(P.heard(o), 200, 152); }
      else P.overlay(ctx, o);
      if (w.flash > 0) { ctx.fillStyle = `rgba(200,40,60,${w.flash})`; ctx.fillRect(0, 0, 400, 300); }
      if (w.o) { ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(0, 297, 400 * Math.max(0, 1 - o.t / C.END), 3); }
    }
    function frame(t) {
      if (current !== w) return;
      const dt = Math.min(.05, Math.max(0, (t - (w.last || t)) / 1000)); w.last = t; w.clock += dt;
      if (w.o && !w.o.done) {
        const C = E.CFG, events = E.update(w.o, dt, input);
        input.tap = false;
        const wave = [C.W1, C.W2, C.W3].filter(x => w.o.t >= x[0]).length;
        if (wave > w.wave) { w.wave = wave; line.textContent = P.cues[wave - 1][0]; sound(P.cues[wave - 1][1]); }
        for (const ev of events) {
          if (ev.startsWith('note:')) { line.textContent = '記下了：' + noteText(ev.slice(5)); sound([880, 1318.5]); }
          else if (P.events[ev]) { line.textContent = P.events[ev]; sound(ev === 'strike' ? [70, 62] : [233, 247]); if (ev === 'strike') w.flash = .7; }
        }
      }
      w.flash = Math.max(0, w.flash - dt * 1.3);
      draw();
      if (w.o && w.o.done) { current = null; input.shut = false; done(w.o.notes, w.o.flags); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  return { start };
})();
