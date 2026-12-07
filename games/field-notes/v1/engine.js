// 林緣博物誌：規則引擎（遊戲畫面與測試共用）
// 物種設定取自作者的《魔物圖鑑》；這裡只決定它們在棋盤上怎麼行動
(function (root) {
  const W = 11, H = 9, HP = 3, RANGE = 4;
  const MAP = [
    'TTTTTTTTTTT',
    'T....gF...T',
    'T.T...F...T',
    'T.....FF.FT',
    'Tgg.......T',
    'T..T..#...T',
    'T....g..T.T',
    'T.g.......T',
    'TTTTTTTTTTT',
  ];
  const DIRS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
  const CAMP = { x: 1, y: 7 };

  // 圖鑑條目。hint 是未發現時顯示的暗語
  const NOTES = {
    totem: { name: '圖藤', look: '藤蔓盤繞樹上，莖上有眼輪狀的洞口，三岔鋸齒葉。', items: {
      totem_fire: ['它看著的方向，不要走進去。', '當生物移動到正對眼輪的位置，會射出竹子般筆挺、尖端銳利的魔構物。'],
      totem_stone: ['小東西騙得過它嗎？', '它能分辨震動的大小。小石子落在眼前，毫無動靜。'],
      totem_long: ['有些刺出去之後不會馬上消失。', '刺槍圖藤的魔構物長而沉重，刺出後橫在原地，一段時間才收回回收。'],
      totem_fly: ['有些是射出去的。', '飛槍圖藤射出較短的魔構物，初速極大，射完需要一陣子才能再射。'],
    } },
    boar: { name: '山牙獸', look: '形似大山豬，毛皮粗厚呈棕色，雄性獠牙極大。', items: {
      boar_charge: ['外表笨重，別被騙了。', '攻擊性高，外表笨重卻十分敏捷，發現人就衝撞。'],
      boar_grass: ['躲在草裡有用嗎？', '嗅覺靈敏，草叢藏得住身形，藏不住氣味。'],
      boar_dig: ['地面隆起的地方，牠比你清楚。', '用嗅覺找出藏在土裡的藤戍藷，以獠牙刨開土壤、扯斷保護枝條。'],
      boar_lure: ['比起你，牠更在意什麼？', '特愛藤戍藷。挖出來的塊根一散出氣味，牠就顧不上別的。'],
      boar_hide: ['一槍夠嗎？', '毛皮以概念集中強化過，圖藤的一擊刺不穿，只能靠衝擊造成內傷。'],
      boar_down: ['那兩槍呢？', '接連觸發第二支魔構物，內傷累積，牠終於倒下。'],
    } },
    tuber: { name: '藤戍藷', look: '深綠色心形葉，匍匐莖，花淡紫或淺粉；塊根外黃內淡。', items: {
      tuber_crack: ['地上的裂紋底下有什麼？', '塊根生長處的土壤會微微推起，乾燥時出現突起的裂紋。'],
      tuber_guard: ['挖起來沒那麼容易。', '以大量堅硬莖條包住塊根，成熟時分泌黏液固化周圍土地，阻止氣味散發。'],
      tuber_eat: ['嚐嚐看。', '塊根儲存大量養分，吃了能恢復體力。'],
      tuber_poison: ['長得一樣，不代表一樣。', '毒藤戍藷較少見，黏液帶微毒，吃下後頭暈、嘔吐。'],
    } },
    slime: { name: '史萊姆', look: '圓潤的球形，霧狀微透明的薄膜，體內透出略深的核。', items: {
      slime_hide: ['有些草不是草。', '天生擬態，能把顏色與形狀完全融入周遭，躲避天敵或悄然捕食。'],
      slime_engulf: ['踩進去會怎樣？', '將目標整個包裹，反轉外膜成為食囊，分泌帶腐蝕概念的消化液。'],
      slime_color: ['牠吃了什麼，看得出來。', '外膜會隨攝取的食物改變顏色。'],
      slime_spear: ['尖銳的東西刺得穿牠嗎？', '能分解並吸收外來的概念。刺來的魔構物被整支吞了下去。'],
    } },
    goblin: { name: '哥布林', look: '皮膚青草綠到墨綠，鼻子高挺，耳朵大又長。', items: {
      goblin_see: ['有人替部落看著遠方。', '哨衛感官優秀，能偵測遠方來者，移動快速。'],
      goblin_dart: ['發現你之後，來的是誰？', '獵手戴部落面具、善於藏匿，用塗了迷魂藥的吹箭出手麻醉。'],
      goblin_hide: ['怎麼讓他看不見你？', '草叢能擋住哨衛的視線。'],
      goblin_gold: ['他們願意為什麼放下工作？', '黃金是神祭的祭品，部落拼命蒐羅，哨衛看到金子便離開崗位。'],
      goblin_fence: ['村子外圍長著什麼？', '在籬笆外撒下圖藤種子守衛部落，自己清楚每一株眼輪朝哪裡。'],
    } },
  };
  const ALL_NOTES = Object.values(NOTES).flatMap(s => Object.keys(s.items));

  function newGame() {
    return {
      turn: 0, hp: HP, over: false,
      player: { ...CAMP, dizzy: 0, numb: 0, digging: null },
      tuber: false, tuberPoison: false, gold: 1,
      tubers: [{ x: 4, y: 7 }, { x: 8, y: 5 }, { x: 2, y: 1, poison: true }, { x: 9, y: 1 }],
      drops: [], // { x, y, k: 'tuber'|'gold', poison }
      totems: [
        { x: 3, y: 5, d: 'right', kind: 'long', wait: 0, spear: 0 },
        { x: 2, y: 2, d: 'down', kind: 'long', wait: 0, spear: 0 },
        { x: 8, y: 6, d: 'left', kind: 'fly', wait: 0, spear: 0 },
        { x: 6, y: 8, d: 'up', kind: 'long', wait: 0, spear: 0 },
      ],
      boar: { x: 9, y: 7, stun: 0, dead: false, busy: 0 },
      slime: { x: 5, y: 6, hidden: true, color: '', rest: 0 },
      sentry: { x: 7, y: 4, dir: -1, seen: 0, lure: null },
      hunter: null,
    };
  }

  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const tile = (x, y) => inside(x, y) ? MAP[y][x] : 'T';
  const open = (x, y) => tile(x, y) === '.' || tile(x, y) === 'g';
  const same = (a, b) => a.x === b.x && a.y === b.y;
  const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

  // 圖藤眼輪正對的格子
  function sight(t) {
    const [dx, dy] = DIRS[t.d], out = [];
    for (let i = 1; i <= RANGE; i++) {
      const x = t.x + dx * i, y = t.y + dy * i;
      if (!open(x, y)) break;
      out.push({ x, y });
    }
    return out;
  }
  // 橫在地上的刺槍會擋路
  const speared = (s, x, y) => s.totems.some(t => t.spear > 0 && sight(t).some(c => c.x === x && c.y === y));
  const walkable = (s, x, y) => open(x, y) && !speared(s, x, y);

  // 往目標走一步（廣度優先），回傳下一格
  function toward(s, from, to) {
    const key = (x, y) => y * W + x, prev = new Map([[key(from.x, from.y), null]]), q = [from];
    while (q.length) {
      const c = q.shift();
      if (same(c, to)) {
        let n = c;
        while (prev.get(key(n.x, n.y)) && !same(prev.get(key(n.x, n.y)), from)) n = prev.get(key(n.x, n.y));
        return same(c, from) ? from : n;
      }
      for (const [dx, dy] of Object.values(DIRS)) {
        const x = c.x + dx, y = c.y + dy, k = key(x, y);
        if (!prev.has(k) && walkable(s, x, y)) { prev.set(k, c); q.push({ x, y }); }
      }
    }
    return from;
  }

  // 直線上是否看得到（不被樹石籬笆擋住）
  function lineClear(a, b, max) {
    if (a.x !== b.x && a.y !== b.y) return false;
    const d = dist(a, b);
    if (!d || d > max) return false;
    const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y);
    for (let i = 1; i < d; i++) if (!open(a.x + dx * i, a.y + dy * i)) return false;
    return true;
  }

  function step(s, action) {
    const ev = { log: [], notes: [], hits: [] };
    if (s.over) return ev;
    const say = t => ev.log.push(t);
    const learn = k => { if (!ev.notes.includes(k)) ev.notes.push(k); };
    const p = s.player;

    function hurt(why) {
      s.hp--; say(why); ev.hits.push({ x: p.x, y: p.y });
      if (s.hp <= 0) { s.over = true; say('你撐不住了，拖著身子退回營地。筆記保住了。'); }
    }

    // 某個東西移動進圖藤視線時觸發
    function trigger(who, pos) {
      for (const t of s.totems) {
        if (t.wait > 0 || t.spear > 0) continue;
        const line = sight(t), i = line.findIndex(c => same(c, pos));
        if (i < 0) continue;
        if (t.kind === 'long') { t.spear = 4; say('圖藤的眼輪猛然刺出一根長槍！'); learn('totem_long'); }
        else { t.wait = 4; say('咻——一根短槍從眼輪射出！'); learn('totem_fly'); }
        learn('totem_fire');
        ev.hits.push(...line.slice(0, i + 1));
        // 槍打中路徑上第一個身體，未必是觸發它的那個
        const si = line.findIndex(c => same(c, s.slime));
        const bi = s.boar.dead ? -1 : line.findIndex(c => same(c, s.boar));
        if (si >= 0 && si <= i && (bi < 0 || si <= bi)) {
          s.slime.hidden = false; t.spear = 0; t.wait = 4; s.slime.color = '銀';
          say('槍刺進一叢「草」裡就不見了。那叢草蠕動起來。'); learn('slime_hide'); learn('slime_spear');
          continue;
        }
        if (bi >= 0 && bi <= i) {
          const b = s.boar;
          // 同一瞬間的兩槍只算一次撞擊
          if (b.struck === s.turn) continue;
          b.struck = s.turn;
          if (b.stun > 0) { b.dead = true; say('第二槍。山牙獸晃了晃，轟然倒下。'); learn('boar_down'); }
          else { b.stun = 4; b.busy = 0; say('槍撞在山牙獸身上沒刺進去，但牠被撞得站不穩。'); learn('boar_hide'); }
          continue;
        }
        if (who === 'player') hurt('你被刺中了。');
      }
    }

    // ---- 玩家 ----
    if (p.numb > 0) { p.numb--; say('你全身麻痺，動不了。'); }
    else {
      let a = action;
      if (p.dizzy > 0 && a.k === 'move') {
        p.dizzy--;
        if (s.turn % 2 === 0) { const keys = Object.keys(DIRS); a = { k: 'move', d: keys[(keys.indexOf(a.d) + 1) % 4] }; say('天旋地轉，你走歪了。'); }
      }
      if (a.k !== 'dig') p.digging = null;
      if (a.k === 'move') {
        const [dx, dy] = DIRS[a.d], x = p.x + dx, y = p.y + dy;
        if (!s.slime.hidden && same(s.slime, { x, y })) say('史萊姆擋在那裡。');
        else if (!s.boar.dead && same(s.boar, { x, y })) say('山牙獸就在那裡。');
        else if (!walkable(s, x, y)) say(speared(s, x, y) ? '一根長槍橫在前面。' : '過不去。');
        else {
          p.x = x; p.y = y;
          for (const d of s.drops.filter(d => d.k === 'gold' && same(d, p))) { s.gold++; s.drops.splice(s.drops.indexOf(d), 1); say('撿回金塊。'); }
          if (s.slime.hidden && same(s.slime, p)) {
            s.slime.hidden = false; learn('slime_hide'); learn('slime_engulf');
            hurt('腳下的草突然合攏把你裹住！你掙扎著拔出腿，皮膚燒灼發痛。');
          }
          trigger('player', p);
        }
      } else if (a.k === 'stone' || a.k === 'gold' || a.k === 'drop') {
        const have = a.k === 'stone' || (a.k === 'gold' && s.gold > 0) || (a.k === 'drop' && s.tuber);
        if (!have) say('手上沒有。');
        else {
          let x = p.x, y = p.y;
          const [dx, dy] = DIRS[a.d];
          for (let i = 0; i < (a.k === 'drop' ? 2 : 3) && walkable(s, x + dx, y + dy); i++) { x += dx; y += dy; if (s.slime.hidden && same(s.slime, { x, y })) break; }
          const at = { x, y };
          ev.hits.push(at);
          if (a.k === 'gold') { s.gold--; s.drops.push({ x, y, k: 'gold' }); say('金塊落地，閃著光。'); }
          if (a.k === 'drop') { s.tuber = false; s.drops.push({ x, y, k: 'tuber', poison: s.tuberPoison }); say('你把塊根拋了出去。'); }
          if (a.k === 'stone') {
            say('石子落地。');
            if (s.totems.some(t => !t.spear && !t.wait && sight(t).some(c => same(c, at)))) learn('totem_stone');
            if (dist(at, s.sentry) <= 4) s.sentry.lure = at;
          }
          if (s.slime.hidden && same(at, s.slime)) { s.slime.hidden = false; say('那叢草把落下的東西整個包住了。它不是草。'); learn('slime_hide'); }
        }
      } else if (a.k === 'dig') {
        const t = s.tubers.find(t => same(t, p));
        if (!t) say('這裡的土沒什麼特別。');
        else if (s.tuber) say('手上已經有一顆了。');
        else if (p.digging !== t) { p.digging = t; learn('tuber_crack'); learn('tuber_guard'); say('土硬得像石頭，底下纏滿堅韌的莖。再挖一次。'); }
        else {
          s.tubers.splice(s.tubers.indexOf(t), 1); s.tuber = true; s.tuberPoison = !!t.poison; p.digging = null;
          say('挖出一顆塊根，濃烈的香氣一下子散開。');
        }
      } else if (a.k === 'eat') {
        if (!s.tuber) say('沒有東西可吃。');
        else {
          s.tuber = false;
          if (s.tuberPoison) { p.dizzy = 4; learn('tuber_poison'); say('入口微苦。你開始頭暈想吐。'); }
          else { s.hp = Math.min(HP, s.hp + 1); learn('tuber_eat'); say('鬆軟微甜，力氣回來了。'); }
        }
      }
    }

    const grass = tile(p.x, p.y) === 'g';

    // ---- 山牙獸 ----
    const b = s.boar;
    if (!b.dead && !s.over) {
      if (b.stun > 0) b.stun--;
      else {
        const loose = s.drops.filter(d => d.k === 'tuber' && dist(b, d) <= 7).sort((m, n) => dist(b, m) - dist(b, n))[0];
        const carried = s.tuber && dist(b, p) <= 6;
        const buried = s.tubers.filter(t => t.y > 3 && dist(b, t) <= 5).sort((m, n) => dist(b, m) - dist(b, n))[0];
        const near = dist(b, p) <= 2 || lineClear(b, p, 3);
        const moveTo = (goal, steps) => {
          for (let i = 0; i < steps && !s.over && !b.dead && !b.stun; i++) {
            const n = toward(s, b, goal);
            if (same(n, b)) return;
            if (same(n, p)) { learn('boar_charge'); if (tile(p.x, p.y) === 'g') learn('boar_grass'); hurt('山牙獸一頭撞上你！'); b.busy = 0; b.stun = 2; return; }
            b.x = n.x; b.y = n.y; trigger('boar', b);
          }
        };
        if (loose) {
          if (dist(b, p) <= 3) learn('boar_lure');
          if (same(b, loose)) {
            if (++b.busy >= 3) { s.drops.splice(s.drops.indexOf(loose), 1); b.busy = 0; say('山牙獸把塊根吃得一乾二淨。'); }
          } else { b.busy = 0; moveTo(loose, 1); }
        } else if (near && !carried) { b.busy = 0; learn('boar_charge'); say('山牙獸低頭衝了過來！'); if (grass) learn('boar_grass'); moveTo(p, 2); }
        else if (carried) { b.busy = 0; learn('boar_lure'); say('山牙獸嗅著塊根的氣味朝你逼近。'); moveTo(p, 1); }
        else if (buried) {
          if (same(b, buried)) {
            learn('boar_dig');
            if (++b.busy >= 3) { s.tubers.splice(s.tubers.indexOf(buried), 1); b.busy = 0; say('山牙獸刨開土壤，嚼起塊根。'); }
          } else { b.busy = 0; moveTo(buried, s.turn % 2 === 0 ? 1 : 0); }
        }
      }
    }

    // ---- 哥布林哨衛 ----
    const g = s.sentry;
    if (!s.over) {
      const gold = s.drops.find(d => d.k === 'gold' && lineClear(g, d, 6));
      if (gold || g.lure) {
        const goal = gold || g.lure;
        if (gold) learn('goblin_gold');
        if (same(g, goal)) {
          if (gold) { s.drops.splice(s.drops.indexOf(gold), 1); say('哨衛撿起金塊，笑得合不攏嘴。'); g.seen = -6; }
          g.lure = null;
        } else { const n = toward(s, g, goal); if (same(n, g)) g.lure = null; else if (!same(n, p)) { g.x = n.x; g.y = n.y; } }
      } else {
        // 巡邏：沿第 5 列來回
        if (g.y !== 4) { const n = toward(s, g, { x: g.x, y: 4 }); if (!same(n, p)) { g.x = n.x; g.y = n.y; } }
        else {
          if (!walkable(s, g.x + g.dir, g.y)) g.dir = -g.dir;
          const n = { x: g.x + g.dir, y: g.y };
          if (walkable(s, n.x, n.y) && !same(n, p)) { g.x = n.x; g.y = n.y; }
        }
      }
      if (g.seen < 0) g.seen++;
      const facing = p.y === g.y && Math.sign(p.x - g.x) === g.dir && lineClear(g, p, 4);
      if (facing && g.seen >= 0) {
        learn('goblin_see');
        if (grass) { learn('goblin_hide'); say('哨衛朝這邊張望，沒發現草裡的你。'); }
        else if (!s.hunter) { s.hunter = { x: 8, y: 3, life: 8 }; g.seen = -8; say('哨衛看見你了！一聲尖銳的哨音傳向村子。'); }
      }
      if (s.turn >= 2 && dist(p, { x: 8, y: 3 }) <= 3) learn('goblin_fence');
    }

    // ---- 哥布林獵手 ----
    const h = s.hunter;
    if (h && !s.over) {
      if (--h.life <= 0) { s.hunter = null; say('獵手收起吹箭，回村去了。'); }
      else if (lineClear(h, p, 4) && !grass && h.life < 7) {
        learn('goblin_dart'); p.numb = 2; s.hunter = null; hurt('頸側一刺。吹箭上的藥讓你四肢發麻。');
      } else { const n = toward(s, h, p); if (!same(n, p) && !grass) { h.x = n.x; h.y = n.y; } }
    }

    // ---- 史萊姆 ----
    const m = s.slime;
    if (!m.hidden && !s.over) {
      const food = s.drops.find(d => d.k === 'tuber' && dist(m, d) <= 4);
      if (food && same(m, food)) { s.drops.splice(s.drops.indexOf(food), 1); m.color = food.poison ? '紫' : '黃'; learn('slime_color'); say(`史萊姆包住塊根，身體慢慢染成${m.color}色。`); }
      else if (food && ++m.rest % 2 === 0) { const n = toward(s, m, food); if (!same(n, p)) { m.x = n.x; m.y = n.y; } }
    }

    for (const t of s.totems) { if (t.spear > 0 && --t.spear === 0) { t.wait = 1; } else if (t.wait > 0) t.wait--; }
    s.turn++;
    return ev;
  }

  const api = { W, H, HP, MAP, DIRS, CAMP, NOTES, ALL_NOTES, newGame, step, sight, tile, walkable, speared };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
