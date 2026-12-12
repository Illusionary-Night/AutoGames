// 腹中諸物 聲音系統（v21）：全部即時合成，不使用任何音檔。
// 設計：音樂是隨狀態變化的生成式配樂（羽調五聲、古琴式撥弦＋低頻持續音），人性越低越走音、越不協和；
//       音效分成介面、吞食、糾纏、師父收成、天劫、結局幾類，各有自己的音色。
// 用法：const A = EA.create(audioContext); A.setState({human, month, over}); A.cue(event); A.voice(id); A.ending(over)
// 所有發聲函式都吃明確的起始時間 t，所以同一份程式也能在 OfflineAudioContext 裡渲染出來做檢查。
(function (root) {
  const D = 73.416;                         // D2，全曲的根音
  const SCALE = [0, 2, 5, 7, 9];            // 羽調：D E G A B（半音數：0 2 5 7 9）
  const hz = (semi, oct = 0) => D * Math.pow(2, (semi + 12 * oct) / 12);
  const OBASE = .08, OTARGET = .2;   // 詭物聲音：每種先量好峰值再補償，讓它們響度一致
  const lerp = (a, b, k) => a + (b - a) * Math.max(0, Math.min(1, k));
  const trialSoon = m => [5, 11, 17].includes(m) || [6, 12, 18].includes(m);

  function create(ctx, opt = {}) {
    const rnd = opt.rnd || Math.random, sr = ctx.sampleRate;
    const master = ctx.createGain(), comp = ctx.createDynamicsCompressor(), sfx = ctx.createGain(), music = ctx.createGain();
    comp.threshold.value = -18; comp.knee.value = 14; comp.ratio.value = 6; comp.attack.value = .004; comp.release.value = .3;
    master.gain.value = .9; sfx.gain.value = .85; music.gain.value = .6;
    let musicBase = .6;
    const setMusic = v => { musicBase = v; music.gain.cancelScheduledValues(ctx.currentTime); music.gain.setTargetAtTime(v, ctx.currentTime, .05); };
    // 有東西開口時，配樂讓一下（約 −8 dB，0.9 秒內回來）
    const duck = (t, depth = .6, dur = .9) => { music.gain.cancelScheduledValues(t); music.gain.setTargetAtTime(musicBase * (1 - depth), t, .03); music.gain.setTargetAtTime(musicBase, t + dur, .35); };
    master.connect(comp); comp.connect(ctx.destination);
    // 殘響：一間很大、很潮的房間（腹腔）
    const conv = ctx.createConvolver(), verbIn = ctx.createGain(), verbOut = ctx.createGain(), sfxSend = ctx.createGain(), musSend = ctx.createGain();
    { const len = (sr * 3.4) | 0, buf = ctx.createBuffer(2, len, sr);
      for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const k = i / len; lp += ((rnd() * 2 - 1) - lp) * (.55 - .45 * k); d[i] = lp * Math.pow(1 - k, 2.4) * 2.2; } }
      conv.buffer = buf; }
    verbOut.gain.value = .55; sfxSend.gain.value = .22; musSend.gain.value = .55;
    sfx.connect(master); music.connect(master); sfx.connect(sfxSend); music.connect(musSend); sfxSend.connect(verbIn); musSend.connect(verbIn); verbIn.connect(conv); conv.connect(verbOut); verbOut.connect(master);

    // 共用素材
    const noiseBuf = ctx.createBuffer(1, sr * 2, sr); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1; }
    const pluckCache = new Map();
    function pluckBuffer(f, rev) {
      const key = f.toFixed(1) + (rev ? 'r' : '');
      if (pluckCache.has(key)) return pluckCache.get(key);
      const N = Math.max(2, Math.round(sr / f)), len = (sr * 3.2) | 0, buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
      for (let i = 0; i < N; i++) d[i] = rnd() * 2 - 1;
      for (let i = N; i < len; i++) d[i] = .5 * (d[i - N] + d[i - N + 1 < i ? i - N + 1 : i - N]) * .9972;
      let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(d[i])); for (let i = 0; i < len; i++) d[i] /= pk || 1;
      for (let i = 0; i < 64; i++) d[len - 1 - i] *= i / 64;
      if (rev) d.reverse();
      pluckCache.set(key, buf); return buf;
    }

    // ── 基本零件 ──
    const env = (g, t, a, peak, dur) => { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(Math.max(.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + Math.max(a + .01, dur)); };
    function osc(type, f0, f1, t, dur, vol, o = {}) {
      const s = ctx.createOscillator(), g = ctx.createGain(); s.type = type;
      s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + dur);
      if (o.detune) s.detune.value = o.detune;
      env(g, t, o.a || .006, vol, dur); s.connect(g); g.connect(o.dest || sfx); s.start(t); s.stop(t + dur + .05);
    }
    function noise(t, dur, vol, o = {}) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; s.playbackRate.value = o.rate || 1; f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
      f.frequency.setValueAtTime(o.f0 || 800, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t + dur);
      env(g, t, o.a || .005, vol, dur); s.connect(f); f.connect(g); g.connect(o.dest || sfx); s.start(t, rnd() * .8, Math.min(dur + .05, 1.9)); 
    }
    function vowel(f0, f1, f2, t, dur, vol, o = {}) {
      const s = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.type = 'sawtooth';
      s.frequency.setValueAtTime(f0, t); s.frequency.linearRampToValueAtTime(f0 * (o.glide || .82), t + dur);
      f.type = 'bandpass'; f.Q.value = o.q || 7; f.frequency.setValueAtTime(f1, t); f.frequency.linearRampToValueAtTime(f2, t + dur * .6); f.frequency.linearRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * (o.a || .25)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(o.dest || sfx); s.start(t); s.stop(t + dur + .05);
    }
    function pluck(f, t, vol, o = {}) {
      const s = ctx.createBufferSource(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
      s.buffer = pluckBuffer(f, o.rev); s.detune.value = o.cents || 0; lp.type = 'lowpass'; lp.frequency.value = o.bright || 2600;
      g.gain.value = vol; s.connect(lp); lp.connect(g); g.connect(o.dest || music); s.start(t, 0, o.len || 3);
    }
    function bell(f, t, vol, o = {}) {   // 寺鐘：非整數倍的泛音
      [[1, 1, 3.2], [2.76, .5, 2.2], [5.4, .28, 1.3], [8.93, .12, .7]].forEach(([m, v, d]) => osc('sine', f * m * (o.sour ? 1.02 : 1), f * m * (o.sour ? .985 : 1), t, d * (o.len || 1), vol * v, { a: .003, dest: o.dest }));
    }
    const knock = (t, vol = .16, f = 330) => { noise(t, .07, vol, { f0: f * 4, f1: f * 2, q: 3 }); osc('sine', f, f * .55, t, .09, vol * .8); };

    // ── 音樂 ──
    const S = { human: 12, month: 1, over: false, tension: 0 };
    let drone = null, nextPluck = 0, nextChoir = 0, degree = 2, lastBeat = 0;
    function startDrone(t) {
      const lp = ctx.createBiquadFilter(), g = ctx.createGain(); lp.type = 'lowpass'; lp.frequency.value = 380; g.gain.value = 0; g.connect(lp); lp.connect(music);
      const mk = (type, f, vol) => { const s = ctx.createOscillator(), v = ctx.createGain(); s.type = type; s.frequency.value = f; v.gain.value = vol; s.connect(v); v.connect(g); s.start(t); return v; };
      const root = mk('triangle', D, .5); mk('triangle', D * 1.004, .4);
      const fifth = mk('sine', D * 1.5, 0), tri = mk('sine', D * Math.SQRT2, 0), low = mk('sine', D / 2, .5);
      const nz = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = ctx.createGain(); nz.buffer = noiseBuf; nz.loop = true; nf.type = 'bandpass'; nf.frequency.value = 160; nf.Q.value = 2; ng.gain.value = 0; nz.connect(nf); nf.connect(ng); ng.connect(music); nz.start(t);
      const lfo = ctx.createOscillator(), ld = ctx.createGain(); lfo.frequency.value = .07; ld.gain.value = .012; lfo.connect(ld); ld.connect(g.gain); lfo.start(t);
      drone = { g, fifth, tri, low, ng, lp };
      applyDrone(t);
    }
    function applyDrone(t = ctx.currentTime) {
      if (!drone) return; const h = Math.max(0, Math.min(12, S.human)) / 12;
      const tc = .8;
      drone.g.gain.setTargetAtTime(S.over ? .0001 : .05 + (1 - h) * .02, t, tc);
      drone.fifth.gain.setTargetAtTime(.5 * h, t, tc);                 // 人性高：純五度
      drone.tri.gain.setTargetAtTime(.55 * Math.pow(1 - h, 1.4), t, tc);  // 人性低：增四度（魔鬼音程）
      drone.lp.frequency.setTargetAtTime(lerp(300, 620, 1 - h), t, tc);
      drone.ng.gain.setTargetAtTime(S.over ? 0 : S.tension * .06 + (1 - h) * .015, t, 1.2);
    }
    // 把 [from, to) 之間該響的音符排進去（即時播放每秒呼叫一次；離線渲染一次呼叫整段）
    function schedule(from, to) {
      const h = Math.max(0, Math.min(12, S.human)), low = 1 - h / 12;
      if (S.over) return;
      while (nextPluck < to) {
        const t = Math.max(nextPluck, from);
        degree = Math.max(0, Math.min(9, degree + [-2, -1, -1, 0, 1, 1, 2][(rnd() * 7) | 0]));
        const semi = SCALE[degree % 5], oct = 1 + ((degree / 5) | 0) + (rnd() < .2 ? 1 : 0);
        const wrong = h <= 7 && rnd() < (8 - h) / 9;                     // 走音的機率隨人性降低而升高
        const cents = wrong ? (rnd() < .5 ? -1 : 1) * (22 + rnd() * 30) : (rnd() - .5) * 6;
        pluck(hz(semi, oct), t, lerp(.13, .1, low), { cents, bright: lerp(2800, 1500, low) });
        if (h <= 5 && rnd() < .5) pluck(hz(semi + (rnd() < .5 ? 6 : 1), oct), t + .12 + rnd() * .1, .07, { cents: cents * 1.5, rev: h <= 3 && rnd() < .5 });
        nextPluck = t + lerp(5.2, 2.2, low) * (.7 + rnd() * .7);
      }
      while (nextChoir < to && h <= 6) {    // 人性低：遠處的人聲
        const t = Math.max(nextChoir, from), f = hz(SCALE[(rnd() * 5) | 0], 2 + (rnd() < .5 ? 0 : 1));
        const v = lerp(.015, .045, (6 - h) / 6);
        vowel(f, 420, 760, t, 4.5, v, { dest: music, glide: .97, a: .45, q: 4 }); vowel(f * 1.006, 520, 900, t + .3, 4.2, v * .8, { dest: music, glide: .97, a: .5, q: 4 });
        nextChoir = t + lerp(11, 5, (6 - h) / 6) * (.7 + rnd() * .6);
      }
      if (h > 6) nextChoir = Math.max(nextChoir, to);
    }
    function setState(s) {
      Object.assign(S, s); S.tension = trialSoon(S.month) ? (S.month % 6 === 0 ? 1 : .6) : 0;
      if (S.over) S.tension = 0; applyDrone();
    }
    let timer = null;
    function run(mode) {       // mode 2 才有音樂
      stop(); if (mode < 2) return;
      if (!drone) startDrone(ctx.currentTime); nextPluck = Math.max(nextPluck, ctx.currentTime + 1.5); nextChoir = Math.max(nextChoir, ctx.currentTime + 4);
      const tick = () => { schedule(ctx.currentTime, ctx.currentTime + 2.5); timer = setTimeout(tick, 1000); }; tick();
    }
    function stop() { clearTimeout(timer); timer = null; }

    // ── 音效 ──
    const wet = (t, v = .1) => { osc('sine', 1500, 300, t, .05, v); osc('sine', 420, 130, t + .06, .07, v); };
    const ORG = {
      eye: (t, v) => wet(t, v), eyes: (t, v) => [0, .11, .19, .34].forEach(d => wet(t + d, v * .8)),
      mouth: (t, v) => [0, .22, .4].forEach(d => vowel(105, 350, 1100, t + d, .2, v * 3)),
      tumor: (t, v) => noise(t, .5, v * 3, { f0: 220, f1: 80, q: 1.5 }), devil: (t, v) => { osc('sine', 70, 60, t, .14, v * 2); vowel(300, 1400, 2000, t + .2, .5, v * 2); },
      pus: (t, v) => [0, .16, .4].forEach(d => noise(t + d, .1, v * 2, { f0: 1100 - d * 900, f1: 300 })), blank: (t, v) => { osc('sine', 880, 870, t, .5, v * .4); osc('sine', 466, 460, t + .3, .9, v * .4); },
      hungry: (t, v) => [0, .09, .18, .27, .36].forEach(d => osc('square', 1900, 500, t + d, .04, v * .6)), curse: (t, v) => { noise(t, .45, v * 1.5, { f0: 3800, f1: 1200, q: 2 }); osc('sawtooth', 233, 220, t + .1, .9, v * .4); },
      face: (t, v) => { vowel(250, 700, 1300, t, .45, v * 3); vowel(250, 600, 900, t + .5, .7, v * 3); },
      tongue: (t, v) => { noise(t, .35, v * 3, { f0: 500, f1: 200 }); osc('triangle', 90, 210, t + .1, .35, v); },
      maw: (t, v) => { vowel(48, 200, 420, t, .9, v * 5); noise(t, .3, v * 2, { f0: 300, f1: 100 }); },
      bud: (t, v) => { noise(t, .12, v * 2.5, { f0: 900, f1: 400 }); osc('sine', 180, 320, t + .1, .15, v); },
      demon: (t, v) => { vowel(70, 1700, 2600, t, .8, v * 2.4); noise(t, .6, v, { f0: 3200, f1: 900 }); },
      bone: (t, v) => bell(660, t, v * .5, { len: .7 }), idol: (t, v) => { bell(330, t, v * .5, { len: .8 }); vowel(150, 500, 800, t + .2, .5, v * 2); },
      keep: (t, v) => { pluck(hz(9, 2), t, v * 2.5, { dest: sfx }); pluck(hz(7, 2), t + .35, v * 2, { dest: sfx }); },
      self: (t, v) => { osc('sine', 523, 520, t, .8, v * .5); osc('sine', 527, 524, t + .3, .8, v * .5); },
      embryo: (t, v) => { osc('sine', 70, 55, t, .14, v * 1.6); osc('sine', 70, 55, t + .18, .14, v); },
      ghost: (t, v) => vowel(520, 900, 1500, t, .6, v * 2), elder: (t, v) => vowel(82, 420, 620, t, 1, v * 3.4), corpse: (t, v) => osc('sine', 60, 110, t, .5, v * 1.5),
    };
    Object.assign(ORG, { zhi: ORG.ghost, fungus: ORG.bud, slander: ORG.mouth, infant: (t, v) => { const k = v * 3.2, br = { type: 'bandpass', f0: 3200, q: 1.2 };
      [0, .85].forEach((d, n) => { vowel(240, 300, 460, t + d, .14, k * .5, { glide: .95, q: 4 }); vowel(n ? 450 : 430, 700, 1800, t + d + .12, .55, k, { glide: .8, q: 5, a: .35 }); noise(t + d + .1, .55, k * .08, br); }); }, shadow: ORG.self, whisper: ORG.demon, relic: ORG.bone, masks: ORG.face, truth: ORG.idol, usurp: ORG.elder,
      bowl: (t, v) => { bell(520, t, v * .45, { len: .5 }); }, thread: ORG.bud, lotus: ORG.bone, quilt: ORG.face, lamp: ORG.keep,
      stink: ORG.tumor, fiend: ORG.devil, glutton: ORG.hungry, pact: ORG.curse, sink: ORG.ghost, veins: ORG.thread, echo: ORG.whisper, debt: ORG.curse, chaos: ORG.tumor, matchmaker: ORG.bud, treasure: ORG.bowl, miasma: ORG.tumor, gestate: ORG.ghost, monk: ORG.idol, grove: ORG.fungus, void: ORG.maw, doll: ORG.self, gu: ORG.demon, reunion: ORG.keep, palace: ORG.lotus });
    // 各詭物聲音在 OBASE 音量下量到的峰值（離線渲染），用來補償成一樣響
    const PEAK = { eye: .1, mouth: .069, bud: .112, embryo: .116, keep: .152, demon: .058, corpse: .129, bone: .086, tongue: .109, face: .098, maw: .124, eyes: .104, elder: .083, ghost: .044, idol: .087, self: .055, tumor: .038, devil: .144, pus: .09, blank: .049, hungry: .069, curse: .073, bowl: .077 };
    const normOf = id => { const f = ORG[id]; const base = Object.keys(PEAK).find(k => ORG[k] === f); return base ? OTARGET / PEAK[base] : 1.4; };
    // loud：1 是一般（懸停），事件 1.2，閒置 0.7
    const voice = (id, loud = 1, t = ctx.currentTime) => { if (!ORG[id]) return; ORG[id](t, OBASE * normOf(id) * loud); duck(t, .5, .8); };

    const CUES = {
      ui: t => { noise(t, .03, .1, { f0: 2400, f1: 1500, q: 4 }); osc('sine', 600, 380, t, .05, .05); },
      eat: t => { noise(t, .28, .24, { f0: 900, f1: 180, q: 1.2 }); osc('sine', 150, 55, t + .04, .22, .22); osc('sine', 95, 45, t + .2, .25, .14); },
      gorge: t => { CUES.eat(t); CUES.eat(t + .16); vowel(55, 180, 300, t, .8, .35, { glide: .7 }); noise(t + .1, .5, .12, { f0: 200, f1: 70 }); },
      fuse: t => { noise(t, .7, .26, { f0: 1200, f1: 280, q: 1.6 }); osc('sawtooth', 98, 49, t + .1, 1.4, .1); bell(740, t + .4, .05, { len: .9 }); osc('sine', 740, 1100, t + .3, 1.2, .04); },
      blight: t => { noise(t, .7, .26, { f0: 1000, f1: 200, q: 1.6 }); osc('sawtooth', 98, 46, t + .1, 1.4, .1); osc('sine', 466, 440, t + .2, 1.2, .08); osc('sine', 494, 466, t + .2, 1.2, .08); },
      bad: t => { noise(t, .2, .16, { f0: 1500, f1: 600, q: 2 }); osc('triangle', 130, 82, t, .35, .14); osc('sawtooth', 220, 207, t, .5, .04); },
      good: t => { bell(784, t, .07, { len: .7 }); osc('sine', 1175, 1170, t + .1, .8, .03); },
      omen: t => { osc('sine', 392, 390, t, 1.2, .07); osc('sine', 415, 413, t + .04, 1.2, .06); bell(196, t, .05, { len: 1 }); },
      harvest: t => { noise(t, .7, .2, { type: 'lowpass', f0: 900, f1: 200, q: .8, a: .15 }); [0, .09, .19, .3, .44].forEach(d => noise(t + d, .08, .1, { f0: 1800, f1: 900, q: 3 })); osc('sine', 62, 40, t + .72, .35, .28); },
      choke: t => { vowel(220, 800, 400, t, .5, .3, { glide: .5, q: 3 }); noise(t + .1, .5, .22, { f0: 600, f1: 150, q: 1.5 }); osc('sine', 80, 40, t + .5, .4, .2); },
      burn: t => { for (let i = 0; i < 14; i++) noise(t + i * .05 + rnd() * .03, .03, .08 * (1 - i / 18), { f0: 2500 + rnd() * 3000, f1: 1500, q: 5 }); noise(t, .9, .12, { type: 'highpass', f0: 1200, f1: 3000, a: .2 }); bell(880, t + .6, .04, { len: .6 }); },
      grow: t => { [0, 2, 5].forEach((s, i) => bell(hz(s + 14, 1), t + i * .22, .055, { len: .9 })); noise(t, 1, .08, { type: 'lowpass', f0: 300, f1: 1400, a: .5 }); },
      month: t => { knock(t, .12, 330); },
      thunder: t => { noise(t, 1.8, .22, { type: 'lowpass', f0: 600, f1: 60, q: .7, a: .02 }); osc('sine', 48, 28, t, 1.5, .24); noise(t, .12, .25, { type: 'highpass', f0: 2000, f1: 4000 }); },
      gnaw: t => { for (let i = 0; i < 18; i++) noise(t + i * .07, .05, .1, { f0: 3200 + rnd() * 1600, f1: 1800, q: 6 }); osc('sawtooth', 70, 40, t, 1.2, .1); },
      heart: t => { bell(110, t, .12, { len: 1.6 }); osc('sine', 62, 40, t, .3, .3); osc('sine', 58, 38, t + .22, .3, .22); },
      host: t => { [0, .15, .3, .5].forEach((d, i) => vowel(120 + i * 15, 500, 900, t + d, .9, .12, { glide: .9, a: .4 })); noise(t, 1.2, .1, { f0: 500, f1: 300, q: 1 }); },
    };
    const TRIAL_SOUND = { '雷劫': 'thunder', '蝕劫': 'gnaw', '心劫': 'heart', '萬身劫': 'host' };
    // 一則遊戲事件 → 聲音。e 是引擎 step 回傳的事件
    function cue(e, t = ctx.currentTime) {
      const kind = typeof e === 'string' ? e : e.kind, text = (e && e.text) || '';
      if (kind !== 'ui' && kind !== 'month') duck(t, .45, .9);
      if (e && e.grew) return CUES.grow(t);
      if (e && e.proxy) return CUES.burn(t);
      if (e && e.row !== undefined) return /嘔出黑血/.test(text) ? CUES.choke(t) : /燙了回去/.test(text) ? CUES.burn(t) : CUES.harvest(t);
      const tr = Object.keys(TRIAL_SOUND).find(k => text.includes(k + '落下')); if (tr) return CUES[TRIAL_SOUND[tr]](t);
      if (/替你燒了/.test(text)) return CUES.burn(t);
      if (e && e.fused) return e.blight ? CUES.blight(t) : CUES.fuse(t);
      (CUES[kind] || (tt => osc('triangle', 120, 100, tt, .12, .06)))(t);
    }
    function ending(over, t = ctx.currentTime) {
      S.over = true; applyDrone(t);
      if (over.win) {
        [0, 7, 12, 19].forEach((s, i) => pluck(hz(s, 2), t + .3 + i * .5, .2, { dest: music })); bell(hz(0, 3), t + 2.4, .12, { len: 2.4 });
        if (over.why === 'husk') { bell(hz(0, 3), t + 2.4, .08, { len: 2.4, sour: true }); }
      } else {
        osc('sine', 62, 40, t, .3, .35); osc('sine', 58, 38, t + .24, .3, .25);
        if (over.why === 'beast' || over.why === 'ghost') { noise(t + .6, 1.4, .3, { type: 'lowpass', f0: 400, f1: 50 }); osc('sawtooth', 55, 30, t + .6, 2, .12); }
        else { bell(hz(0, 2), t + .6, .12, { len: 2.5, sour: true }); noise(t + .5, 1.8, .15, { type: 'lowpass', f0: 800, f1: 60 }); }
      }
    }
    function heartbeat(t = ctx.currentTime) {   // 人性低時的心跳，由頁面計時呼叫
      const h = Math.max(0, S.human); if (S.over || h > 8) return; const v = .08 + (8 - h) * .025;
      osc('sine', 62, 40, t, .16, v); osc('sine', 55, 36, t + .2, .18, v * .7);
    }
    return { ctx, master, sfx, music, setMusic, duck, setState, schedule, run, stop, cue, voice, ending, heartbeat, cues: CUES, organs: ORG, state: S, startDrone, applyDrone, knock };
  }
  const api = { create };
  if (typeof module !== 'undefined') module.exports = api; else root.EA = api;
})(this);
