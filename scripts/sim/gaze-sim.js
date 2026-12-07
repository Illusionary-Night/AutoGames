// 雲裡有東西：模擬玩家。用法：node scripts/sim/gaze-sim.js [局數]
// 只量結構（亂點與不預判會不會贏、閉眼有沒有用），量不到手感與好不好玩
const G = require('../../games/gaze-forest/v1/engine.js');
const games = +process.argv[2] || 1000;
let seed = 99;
const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const noise = k => (R() + R() + R() - 1.5) * 2 * k;
const DT = 1 / 30;

// aim: random / image（點影像）/ lead（預判）
const BOTS = {
  隨機亂點: { aim: 'random', blink: false },
  點看到的影像: { aim: 'image', blink: true },
  預判會閉眼: { aim: 'lead', blink: true },
  預判不閉眼: { aim: 'lead', blink: false },
};

// 預判：用看到的影像速度往前推 DELAY 秒，帶估計誤差
function target(s, bot, memo) {
  if (bot.aim === 'random') return { x: R() * 400, y: 120 + R() * 450 };
  const now = G.seen(s);
  if (bot.aim === 'image') return { x: now.x + noise(8), y: now.y + noise(8) };
  const prev = G.seen(s, G.CFG.DELAY + .15), lead = G.CFG.DELAY * memo.skill;
  return { x: now.x + (now.x - prev.x) / .15 * lead + noise(16), y: now.y + (now.y - prev.y) / .15 * lead + noise(16) };
}

for (const [name, bot] of Object.entries(BOTS)) {
  let wins = 0, strikes = 0, caught = 0, grabs = 0, time = 0, lost = 0;
  for (let g = 0; g < games; g++) {
    const s = G.newGame(g * 7919 + 3), gaze = { x: 200, y: 400 }, memo = { skill: 1 };
    let think = 0, shutFor = 0, dived = 0, want = { x: 200, y: 400 };
    while (!s.over) {
      think -= DT;
      let grab = false;
      if (think <= 0) {
        // 反應時間約 0.25 秒；出手時用剛才看到的資訊
        think = .2 + R() * .15;
        grab = s.cool <= 0 && R() < (bot.aim === 'random' ? 1 : .5);
        memo.skill = .7 + R() * .5;
        want = target(s, bot, memo);
      }
      if (s.falcon.dive > 0) dived += DT; else dived = 0;
      if (bot.blink && (dived > .3 || s.falcon.lock > .8)) shutFor = .5;
      shutFor -= DT;
      const k = Math.min(1, DT * 12);
      gaze.x += (want.x - gaze.x) * k; gaze.y += (want.y - gaze.y) * k;
      const ev = G.update(s, DT, { x: grab ? want.x : gaze.x, y: grab ? want.y : gaze.y, shut: shutFor > 0, grab });
      if (grab && shutFor <= 0) grabs++;
      strikes += ev.includes('strike'); lost += ev.includes('lost');
    }
    wins += s.won; caught += s.caught; time += s.t;
  }
  const per = n => (n / games).toFixed(1);
  console.log(`${name}　勝率 ${(wins / games * 100).toFixed(1)}%　抓到 ${per(caught)}　出手 ${per(grabs)}　被抓 ${per(strikes)}　躲掉 ${per(lost)}　時間 ${per(time)}s`);
}
