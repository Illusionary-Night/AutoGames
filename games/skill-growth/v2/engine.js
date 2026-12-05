// 經歷成技 v2（地圖練級）：規則引擎（遊戲畫面與模擬器共用）
(function (root) {
  const SLOTS = 5, DAYS = 30, PACK = 3, REST = 0.35, LESSON = 0.25, TURN_CAP = 30, CHAIN_CAP = 40, BASE_HP = 50, HP_PER_LEVEL = 4;
  const TAGS = { hurt: '受傷', heal: '治療', poison: '毒', shield: '護盾', combo: '連擊', rage: '怒氣' };
  const SCALE = { hurt: 20, heal: 15, poison: 15, shield: 25, combo: 8, rage: 4 };
  const DAMAGE = { slash: '斬', blunt: '鈍', blood: '血', poison: '毒', counter: '反擊', holy: '聖' };

  // 招式依裝備順序輪流施放；被動在指定時機觸發。dmg 為該技能造成傷害的類型
  const SKILLS = {};
  const add = (id, type, name, tags, text, extra = {}) => { SKILLS[id] = { type, name, tags, text, ...extra }; };
  const act = (id, name, tags, text, run, dmg, extra) => add(id, 'act', name, tags, text, { run, dmg, ...extra });
  const pas = (id, name, tags, text, on, run, dmg, extra) => add(id, 'pas', name, tags, text, { on, run, dmg, ...extra });

  act('slash', '斬擊', ['combo'], '造成 6 傷害。', b => b.hit(6), 'slash');
  act('flurry', '三連刺', ['combo'], '攻擊 3 次，每次 3 傷害。', b => { for (let i = 0; i < 3; i++) b.hit(3); }, 'slash');
  act('heavy', '蓄力重擊', ['hurt'], '自己失去 3 血，造成 15 傷害。', b => { b.selfHurt(3); b.hit(15); }, 'blunt');
  act('guard', '架盾', ['shield'], '獲得 8 護盾。', b => b.shield(8));
  act('bash', '盾擊', ['shield'], '造成等同目前護盾的傷害（至少 3）。', b => b.hit(Math.max(3, b.me.shield)), 'blunt');
  act('venom', '毒刃', ['poison', 'combo'], '造成 3 傷害，上 4 層毒。', b => { b.hit(3); b.poison(4); }, 'slash');
  act('mend', '治癒', ['heal'], '回復 8 血。', b => b.heal(8));
  act('sacrifice', '血祭斬', ['hurt'], '自己失去 6 血，造成 13 傷害，得 1 怒氣。', b => { b.selfHurt(6); b.hit(13); b.rage(1); }, 'blood');
  act('burst', '怒爆', ['rage'], '耗盡怒氣，造成 4 ＋ 怒氣×4 傷害。', b => { const r = b.me.rage; b.me.rage = 0; b.hit(4 + r * 4); }, 'blunt');
  act('catalyze', '催毒', ['poison'], '造成等同敵人毒層數的傷害（至少 2）。', b => b.hit(Math.max(2, b.foe.poison)), 'poison');
  act('crush', '盾牆碾壓', ['shield'], '耗盡護盾，造成護盾 1.5 倍的傷害（至少 3）。', b => { const s = b.me.shield; b.me.shield = 0; b.hit(Math.max(3, Math.ceil(s * 1.5))); }, 'blunt');
  act('taunt', '嘲諷', ['shield', 'hurt'], '獲得 10 護盾，敵人立刻多出手一次。', b => { b.shield(10); b.provoke(); }, 'counter');
  act('borrow', '借力打力', ['combo', 'hurt'], '造成等同敵人下一次攻擊總量的傷害（至少 4）。', b => b.hit(Math.max(4, b.intent())), 'counter');
  act('echo', '回聲', ['combo'], '重施上一個招式（沒有可重施的就造成 3 傷害）。', b => b.echo(), 'blunt');
  act('drink', '服毒架盾', ['poison', 'shield'], '自己中 3 層毒，獲得 14 護盾。', b => { b.selfPoison(3); b.shield(14); }, null, { leads: 'transfer' });
  act('allin', '押命斬', ['hurt'], '自己失去一半血量，造成失去量 2 倍的傷害。', b => { const n = Math.floor(b.me.hp / 2); b.selfHurt(n); b.hit(n * 2); }, 'blood');

  pas('blooddebt', '血債', ['hurt', 'rage'], '失去血量時，得 1 怒氣。', 'hurt', b => b.rage(1));
  pas('regrow', '回春', ['rage', 'heal'], '得到怒氣時，回復 2 血。', 'rage', b => b.heal(2));
  pas('overflow', '溢流', ['heal'], '治療超出血量上限時，超出的量轉為傷害。', 'overheal', (b, n) => b.damage(n), 'holy');
  pas('thorns', '荊棘', ['hurt'], '失去血量時，造成 3 傷害。', 'hurt', b => b.damage(3), 'counter');
  pas('toxicskin', '毒膚', ['hurt', 'poison'], '失去血量時，上 2 層毒。', 'hurt', b => b.poison(2));
  pas('followup', '追擊', ['combo'], '每攻擊命中 3 次，追加 7 傷害。', 'hit', b => { if (b.hits % 3 === 0) b.damage(7); }, 'slash');
  pas('coating', '淬毒', ['poison', 'combo'], '攻擊命中時，上 1 層毒。', 'hit', b => b.poison(1));
  pas('wall', '壁壘', ['shield'], '每回合開始，獲得 3 護盾。', 'turn', b => b.shield(3));
  pas('ward', '護心', ['shield', 'heal'], '獲得護盾時，回復 2 血。', 'shield', b => b.heal(2));
  pas('recoil', '反震', ['shield'], '護盾擋下傷害時，把擋下的量打回去。', 'block', (b, n) => b.damage(n), 'counter');
  pas('warcry', '戰意', ['combo', 'rage'], '每攻擊命中 2 次，得 1 怒氣。', 'hit', b => { if (b.hits % 2 === 0) b.rage(1); });
  pas('laststand', '背水', ['hurt'], '血量低於一半時，每次攻擊 ＋4 傷害。');
  pas('leech', '吸血', ['heal', 'combo'], '攻擊命中時，回復 2 血。', 'hit', b => b.heal(2));
  pas('ragewall', '怒盾', ['rage', 'shield'], '得到怒氣時，獲得 3 護盾。', 'rage', b => b.shield(3));
  pas('share', '痛覺同享', ['hurt'], '失去血量時，敵人受到一半的傷害。', 'hurt', (b, n) => b.damage(Math.ceil(n / 2)), 'counter');
  pas('lone', '一招鮮', ['combo'], '只裝備 1 個招式時，招式每次命中 ＋6。');
  pas('countdown', '三拍子', ['rage', 'combo'], '每逢第 3 回合，招式施放兩次。');
  pas('transfer', '禍水東引', ['poison'], '回合開始時，把自己一半的毒轉給敵人。', 'turn', b => b.transferPoison());
  pas('bloodshield', '以血為盾', ['hurt', 'shield'], '自己讓自己失血時，獲得兩倍護盾。', 'selfhurt', (b, n) => b.shield(n * 2));
  pas('hex', '咒療', ['heal'], '實際回血時，對敵造成一半的聖傷害。', 'healed', (b, n) => b.damage(Math.ceil(n / 2)), 'holy');
  pas('turtle', '龜息', ['shield', 'rage'], '回合開始時若護盾達 12，得 1 怒氣並回 2 血。', 'turn', b => { if (b.me.shield >= 12) { b.rage(1); b.heal(2); } });
  pas('corrode', '鏽蝕盾', ['shield', 'poison'], '護盾擋下傷害時，上 2 層毒。', 'block', b => b.poison(2));
  pas('naked', '輕裝上陣', ['combo', 'hurt'], '沒有護盾時，招式每次命中 ＋4。');

  // 稀有技能：單場達成壯舉才會出現
  const rare = (feat, check) => ({ rare: true, feat, check });
  pas('undying', '不滅', ['hurt', 'rage'], '每場一次，致命傷時保留 1 血並得 5 怒氣。', null, null, null, rare('以 8 血以下獲勝', s => s.win && s.endHp <= 8));
  pas('saint', '溢流聖者', ['heal', 'shield'], '治療超出上限時，超出的量也轉為護盾。', 'overheal', (b, n) => b.shield(n), null, rare('單場溢出治療達 20', s => s.overheal >= 20));
  pas('plague', '瘟疫', ['poison'], '敵人的毒不再每回合減少。', null, null, null, rare('讓敵人累積 14 層毒', s => s.maxPoison >= 14));
  pas('untouched', '無瑕', ['combo'], '血量全滿時，每次攻擊再追加一半傷害。', null, null, null, rare('對草原以外的敵人無傷獲勝', s => s.win && s.lost === 0 && s.tier > 1));

  // 進階技能：整局累積達標後，進入經歷欄位且很容易抽到
  const adv = (key, amount) => ({ adv: { key, amount } });
  pas('swordflow', '劍勢', ['combo'], '你的斬傷害每次 ＋2。', null, null, null, adv('d.slash', 450));
  pas('crusher', '碎甲', ['shield'], '你的鈍傷害無視敵人護盾，並打掉等量護盾。', null, null, null, adv('d.blunt', 250));
  pas('riposte', '反擊大師', ['hurt', 'shield'], '你的反擊傷害每次 ＋3。', null, null, null, adv('d.counter', 200));
  pas('toxicburst', '毒爆', ['poison', 'combo'], '攻擊命中時，若敵人有 8 層以上的毒，追加 4 毒傷害。', 'hit', b => { if (b.foe.poison >= 8) b.damage(4); }, 'poison', adv('d.poison', 250));
  pas('radiance', '聖光', ['heal'], '你的聖傷害提高一半。', null, null, null, adv('d.holy', 50));
  pas('bloodrite', '血儀', ['hurt', 'rage'], '自己讓自己失血時，對敵造成兩倍的血傷害。', 'selfhurt', (b, n) => b.damage(n * 2), 'blood', adv('h.self', 100));
  pas('antibody', '抗毒體質', ['poison', 'heal'], '你受到的毒傷減半，毒發時得 1 怒氣。', null, null, null, adv('h.poison', 80));

  // 稱號技能：同一種怪打倒足夠數量後直接取得
  const title = (enemy, need, name) => ({ title: { enemy, need, name } });
  pas('slimebody', '黏液身', ['shield', 'hurt'], '失去血量時，獲得 3 護盾。', 'hurt', b => b.shield(3), null, title('slime', 9, '黏液愛好者'));
  pas('fang', '狼之先牙', ['combo'], '每回合第一次命中時，追加 4 斬傷害。', 'hit', b => { if (b.firstHit) b.damage(4); }, 'slash', title('wolf', 9, '獵狼人'));
  pas('stoneskin', '石膚', ['shield'], '敵人每次攻擊的傷害 −2。', null, null, null, title('golem', 8, '碎石者'));
  act('horn', '甲蟲角', ['shield', 'combo'], '獲得 6 護盾，造成 9 傷害。', b => { b.shield(6); b.hit(9); }, 'blunt', title('beetle', 8, '剝殼工'));
  pas('sac', '蛙毒囊', ['poison'], '每回合開始，上 1 層毒。', 'turn', b => b.poison(1), null, title('frog', 8, '毒沼住民'));
  pas('scales', '鱗粉', ['poison', 'shield'], '敵人每次攻擊你時，上 1 層毒。', 'attacked', b => b.poison(1), null, title('moth', 8, '撲蛾者'));
  pas('stance', '守衛架式', ['shield', 'rage'], '護盾擋下傷害時，得 1 怒氣。', 'block', b => b.rage(1), null, title('guard', 6, '破門人'));
  pas('frenzy', '狂性', ['rage', 'combo'], '每回合開始，招式命中傷害永久 ＋1（本場）。', 'turn', b => b.frenzy(), null, title('zealot', 6, '比狂徒更狂'));
  pas('antidote', '以毒攻毒', ['poison', 'heal'], '敵人毒發時，你回復毒傷的三分之一。', 'venomtick', (b, n) => b.heal(Math.ceil(n / 3)), null, title('doctor', 4, '反向庸醫'));
  act('ogrearm', '鬼力', ['hurt'], '造成等同血量上限三分之一的傷害。', b => b.hit(Math.ceil(b.maxHp / 3)), 'blunt', title('ogre', 4, '屠鬼者'));

  // 低階怪的稱號技能
  act('ambush', '偷襲', ['combo'], '造成 5 傷害；在第 1 回合施放時改為 18。', b => b.hit(b.turn === 1 ? 18 : 5), 'slash', title('goblin', 9, '哥布林剋星'));
  pas('quill', '刺毛', ['hurt', 'shield'], '敵人每次攻擊你時，造成 2 反擊傷害。', 'attacked', b => b.damage(2), 'counter', title('rat', 9, '捕鼠人'));
  pas('thirst', '夜行', ['heal', 'hurt'], '回合開始時若血量低於一半，回復 4 血。', 'turn', b => { if (b.me.hp * 2 < b.maxHp) b.heal(4); }, null, title('bat', 9, '洞窟常客'));
  pas('spore', '菌絲共生', ['poison', 'shield'], '回合開始時，獲得自身毒層數 2 倍的護盾。', 'turn', b => b.shield(b.me.poison * 2), null, title('mushroom', 9, '試菇人'));
  pas('bark', '樹皮', ['shield'], '第 1 回合開始時，獲得 14 護盾。', 'turn', b => { if (b.turn === 1) b.shield(14); }, null, title('sprout', 9, '伐木工'));

  const AREAS = {
    plain: { name: '草原', days: 1, tier: 1 },
    forest: { name: '森林', days: 1, tier: 1 },
    mine: { name: '礦坑', days: 1, tier: 2 },
    swamp: { name: '毒沼', days: 1, tier: 2 },
    field: { name: '古戰場', days: 2, tier: 3 },
    abyss: { name: '深淵', days: 3, tier: 4 },
  };
  // pattern 依序循環。atk:[傷害, 次數]、shield、venom（讓玩家中毒）、grow（之後攻擊變強）
  const ENEMIES = {
    slime: { area: 'plain', name: '史萊姆', hp: 30, xp: 3, note: '單純的攻擊。', pattern: [{ atk: [4, 1] }] },
    rat: { area: 'plain', name: '巨鼠', hp: 24, xp: 3, note: '小口連咬。', pattern: [{ atk: [2, 2] }] },
    goblin: { area: 'plain', name: '哥布林', hp: 34, xp: 4, note: '輕重交替。', pattern: [{ atk: [3, 1] }, { atk: [7, 1] }] },
    bat: { area: 'forest', name: '蝙蝠', hp: 28, xp: 4, note: '偶爾帶一點毒。', pattern: [{ atk: [4, 1] }, { venom: 1 }] },
    mushroom: { area: 'forest', name: '毒菇', hp: 36, xp: 4, note: '慢吞吞地撒孢子。', pattern: [{ wait: true }, { venom: 2 }, { atk: [4, 1] }] },
    sprout: { area: 'forest', name: '小樹靈', hp: 32, xp: 4, note: '長出薄薄的樹皮。', pattern: [{ shield: 4 }, { atk: [6, 1] }] },
    wolf: { area: 'forest', name: '野狼', hp: 40, xp: 5, note: '每次咬兩下。', pattern: [{ atk: [4, 2] }] },
    golem: { area: 'mine', name: '石像', hp: 56, xp: 9, note: '隔一回合才出手，但很痛。', pattern: [{ wait: true }, { atk: [18, 1] }] },
    beetle: { area: 'mine', name: '硬殼蟲', hp: 46, xp: 9, note: '不斷補上硬殼。', pattern: [{ shield: 12 }, { atk: [9, 1] }] },
    frog: { area: 'swamp', name: '毒蛙', hp: 62, xp: 7, note: '攻擊附帶毒，毒無視護盾。', pattern: [{ atk: [5, 1], venom: 2 }, { atk: [8, 1] }] },
    moth: { area: 'swamp', name: '毒蛾', hp: 50, xp: 9, note: '連續撲打、撒毒。', pattern: [{ atk: [3, 3] }, { venom: 3 }] },
    guard: { area: 'field', name: '盾衛', hp: 84, xp: 19, note: '會替自己架盾。', pattern: [{ shield: 14 }, { atk: [14, 1] }, { atk: [11, 1] }] },
    zealot: { area: 'field', name: '狂徒', hp: 100, xp: 18, note: '攻擊越來越強，拖不得。', pattern: [{ atk: [8, 1] }, { atk: [5, 2] }, { grow: 3 }] },
    doctor: { area: 'abyss', name: '瘟醫', hp: 120, xp: 28, note: '在牠面前，你的治療減半。', healHalf: true, pattern: [{ atk: [10, 1] }, { atk: [5, 3] }, { venom: 4 }] },
    ogre: { area: 'abyss', name: '惡鬼', hp: 150, xp: 30, note: '蓄力後的一擊極重。', pattern: [{ atk: [12, 1] }, { wait: true }, { atk: [30, 1] }, { grow: 2 }] },
    dragon: { area: null, name: '古龍（首領）', hp: 285, xp: 0, note: '連爪、蓄力、吐息、鱗甲。', pattern: [{ atk: [7, 3] }, { wait: true }, { atk: [38, 1], venom: 3 }, { shield: 24, atk: [12, 1] }] },
  };

  const describe = m => [m.wait && '蓄力（不行動）', m.shield && `架盾 ${m.shield}`, m.atk && `攻擊 ${m.atk[0]}${m.atk[1] > 1 ? '×' + m.atk[1] : ''}`, m.venom && `上毒 ${m.venom}`, m.grow && `攻擊力 ＋${m.grow}`].filter(Boolean).join('、');
  const NEEDS = { ...Object.fromEntries(Object.entries(DAMAGE).map(([k, v]) => ['d.' + k, `${v}傷害`])), 'h.self': '自損血量', 'h.poison': '承受毒傷' };

  // 戰鬥完全確定：相同裝備、敵人與起始血量，結果一定相同
  function battle(loadout, enemyId, { hp = BASE_HP, maxHp = BASE_HP } = {}) {
    const def = ENEMIES[enemyId];
    const me = { hp, shield: 0, poison: 0, rage: 0 };
    const foe = { hp: def.hp, shield: 0, poison: 0, power: 0 };
    const stats = { damage: Object.fromEntries(Object.keys(DAMAGE).map(k => [k, 0])), taken: { attack: 0, poison: 0, self: 0 }, finisher: null,
      lost: 0, healed: 0, overheal: 0, poisonDamage: 0, shieldGained: 0, rageGained: 0, hits: 0, maxPoison: 0, maxChain: 0, broke: false, tier: def.area ? AREAS[def.area].tier : 5 };
    const log = [];
    const has = id => loadout.includes(id);
    const actions = loadout.filter(id => SKILLS[id].type === 'act');
    let depth = 0, chain = 0, revived = false, type = 'blunt', turn = 0, step = 0, hitsThisTurn = 0, fury = 0, current = null, previous = null, provoking = false;
    const over = () => me.hp <= 0 || foe.hp <= 0;
    const say = text => { if (log.length < 600) log.push({ text, depth, hp: Math.max(0, me.hp), shield: me.shield, poison: me.poison, rage: me.rage, ehp: Math.max(0, foe.hp), eshield: foe.shield, epoison: foe.poison }); };

    function fire(event, n) {
      for (const id of loadout) {
        const s = SKILLS[id];
        if (s.on !== event || over()) continue;
        if (chain >= CHAIN_CAP) { if (!stats.broke) { stats.broke = true; say('連鎖達到上限：突破！'); } return; }
        chain++; stats.maxChain = Math.max(stats.maxChain, chain);
        depth++; const prev = type; type = s.dmg || type; say(`〔${s.name}〕觸發`); s.run(b, n); type = prev; depth--;
      }
    }
    function loseHp(n, from) {
      if (n <= 0 || me.hp <= 0) return;
      me.hp -= n; stats.lost += n; stats.taken[from] += n;
      if (me.hp <= 0 && has('undying') && !revived) { revived = true; me.hp = 1; say('〔不滅〕撐住了最後 1 血'); b.rage(5); }
      if (me.hp > 0 && from === 'self') fire('selfhurt', n);
      if (me.hp > 0) fire('hurt', n);
    }
    function record(n, t) {
      const real = Math.min(n, Math.max(0, foe.hp));
      stats.damage[t] += real; foe.hp -= n;
      if (foe.hp <= 0 && !stats.finisher) stats.finisher = t;
    }
    function hurtFoe(n, t) {
      if (t === 'slash' && has('swordflow')) n += 2;
      if (t === 'counter' && has('riposte')) n += 3;
      if (t === 'holy' && has('radiance')) n += Math.ceil(n / 2);
      const pierce = t === 'blunt' && has('crusher');
      const absorbed = Math.min(foe.shield, n), blocked = pierce ? 0 : absorbed;
      foe.shield -= absorbed; record(n - blocked, t);
      say(`敵人受到 ${n - blocked} ${DAMAGE[t]}傷害${blocked ? `（護盾擋下 ${blocked}）` : pierce && absorbed ? `（打掉護盾 ${absorbed}）` : ''}`);
    }
    function enemyAttack(base, times) {
      for (let i = 0; i < times && !over(); i++) {
        const n = Math.max(0, base + foe.power - (has('stoneskin') ? 2 : 0)), blocked = Math.min(me.shield, n);
        me.shield -= blocked;
        say(`你受到 ${n - blocked} 傷害${blocked ? `（護盾擋下 ${blocked}）` : ''}`);
        fire('attacked', n);
        if (blocked) fire('block', blocked);
        loseHp(n - blocked, 'attack');
      }
    }
    const nextAttack = () => { for (let k = 0; k < def.pattern.length; k++) { const m = def.pattern[(step + k) % def.pattern.length]; if (m.atk) return m.atk; } return [0, 0]; };
    const b = {
      me, foe, maxHp,
      get hits() { return stats.hits; },
      get turn() { return turn; },
      get firstHit() { return hitsThisTurn === 1; },
      // 招式攻擊：會觸發命中類被動
      hit(n) {
        if (over()) return;
        if (has('laststand') && me.hp * 2 < maxHp) n += 4;
        if (has('lone') && actions.length === 1) n += 6;
        if (has('naked') && me.shield === 0) n += 4;
        n += fury;
        if (has('untouched') && me.hp === maxHp) n += Math.ceil(n / 2);
        stats.hits++; hitsThisTurn++; hurtFoe(n, type); fire('hit', n);
      },
      // 被動造成的傷害：不算命中
      damage(n) { if (n > 0 && !over()) hurtFoe(n, type); },
      selfHurt(n) { say(`自己失去 ${n} 血`); loseHp(n, 'self'); },
      heal(n) {
        if (over()) return;
        if (def.healHalf) n = Math.floor(n / 2);
        const real = Math.min(n, maxHp - me.hp), extra = n - real;
        me.hp += real; stats.healed += real; stats.overheal += extra;
        say(`回復 ${real} 血${extra ? `，溢出 ${extra}` : ''}`);
        if (real > 0) fire('healed', real);
        if (extra > 0) fire('overheal', extra);
      },
      shield(n) { if (over() || n <= 0) return; me.shield += n; stats.shieldGained += n; say(`獲得 ${n} 護盾`); fire('shield', n); },
      poison(n) { if (over()) return; foe.poison += n; stats.maxPoison = Math.max(stats.maxPoison, foe.poison); say(`敵人中毒 ＋${n}（共 ${foe.poison}）`); },
      selfPoison(n) { me.poison += n; say(`自己中毒 ＋${n}`); },
      transferPoison() { const n = Math.ceil(me.poison / 2); if (n > 0) { me.poison -= n; b.poison(n); } },
      rage(n) { if (over()) return; me.rage += n; stats.rageGained += n; say(`怒氣 ＋${n}（共 ${me.rage}）`); fire('rage', n); },
      frenzy() { fury++; say(`狂性：招式命中 ＋${fury}`); },
      intent() { const [n, times] = nextAttack(); return n ? (n + foe.power) * times : 0; },
      // 嘲諷：敵人額外出手一次，不影響原本的行動順序
      provoke() { if (provoking || over()) return; provoking = true; const [n, times] = nextAttack(); if (n) { say(`${def.name}被激怒，立刻出手`); enemyAttack(n, times); } provoking = false; },
      echo() {
        const s = previous && previous !== 'echo' ? SKILLS[previous] : null;
        if (!s) return b.hit(3);
        say(`重施〔${s.name}〕`); const prev = type; type = s.dmg || type; s.run(b); type = prev;
      },
    };
    function cast(id) {
      type = (id && SKILLS[id].dmg) || 'blunt';
      say(`你使出〔${id ? SKILLS[id].name : '揮拳'}〕`);
      if (id) SKILLS[id].run(b); else b.hit(2);
    }

    while (!over() && turn < TURN_CAP) {
      turn++; chain = 0; depth = 0; hitsThisTurn = 0;
      say(`── 第 ${turn} 回合 ──`);
      fire('turn');
      if (!over()) {
        previous = current; current = actions.length ? actions[(turn - 1) % actions.length] : null;
        cast(current);
        if (has('countdown') && turn % 3 === 0 && !over()) { say('〔三拍子〕再施放一次'); cast(current); }
      }
      if (over()) break;
      chain = 0; depth = 0;
      const m = def.pattern[step % def.pattern.length];
      say(`${def.name}：${describe(m)}`);
      if (m.shield) foe.shield += m.shield;
      if (m.grow) foe.power += m.grow;
      if (m.atk) enemyAttack(m.atk[0], m.atk[1]);
      step++;
      if (m.venom && !over()) { me.poison += m.venom; say(`你中毒 ＋${m.venom}`); }
      chain = 0; depth = 0;
      if (!over() && foe.poison > 0) {
        const p = foe.poison;
        stats.poisonDamage += Math.min(p, foe.hp); record(p, 'poison'); say(`毒發：敵人失去 ${p} 血`);
        if (!has('plague')) foe.poison--;
        fire('venomtick', p);
      }
      if (!over() && me.poison > 0) {
        const p = has('antibody') ? Math.ceil(me.poison / 2) : me.poison;
        me.poison--; say(`毒發：你失去 ${p} 血`); loseHp(p, 'poison');
        if (has('antibody')) b.rage(1);
      }
    }
    const win = foe.hp <= 0 && me.hp > 0;
    say(win ? '勝利！' : me.hp <= 0 ? '你倒下了。' : `超過 ${TURN_CAP} 回合，撤退。`);
    Object.assign(stats, { win, turns: turn, endHp: Math.max(0, me.hp) });
    return { win, stats, log };
  }

  // ---- 一局的流程 ----
  function rng(seed) {
    return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  // 前期好升、後期變難
  const xpNeed = level => Math.round(6 + 2 * (level - 1) + 0.6 * (level - 1) ** 2);
  const maxHpAt = level => BASE_HP + HP_PER_LEVEL * (level - 1);

  function newGame(seed) {
    return { seed, R: rng(seed), day: 0, level: 1, xp: 0, owned: ['slash', 'guard'], equipped: ['slash', 'guard'], weights: {},
      queue: [], defeated: [], promise: null,
      totals: Object.fromEntries(Object.keys(NEEDS).map(k => [k, 0])), kills: {}, pending: 0, feats: [], history: [], bestChain: 0, over: false, won: false };
  }

  const experience = s => {
    const raw = { hurt: s.lost, heal: s.healed + s.overheal, poison: s.poisonDamage, shield: s.shieldGained, combo: s.hits, rage: s.rageGained };
    return Object.fromEntries(Object.keys(TAGS).map(t => [t, { amount: raw[t], weight: Math.min(2, raw[t] / SCALE[t]) }]));
  };

  // 把多場戰鬥合併成一份摘要
  function summarize(fights) {
    const sum = { damage: Object.fromEntries(Object.keys(DAMAGE).map(k => [k, 0])), taken: { attack: 0, poison: 0, self: 0 }, exp: Object.fromEntries(Object.keys(TAGS).map(t => [t, { amount: 0, weight: 0 }])), chain: 0, finishers: [] };
    for (const f of fights) {
      const s = f.stats, e = experience(s);
      for (const k in DAMAGE) sum.damage[k] += s.damage[k];
      for (const k in sum.taken) sum.taken[k] += s.taken[k];
      for (const t in TAGS) { sum.exp[t].amount += e[t].amount; sum.exp[t].weight += e[t].weight / fights.length; }
      sum.chain = Math.max(sum.chain, s.maxChain);
      if (s.finisher) sum.finishers.push(s.finisher);
    }
    return sum;
  }

  function absorb(g, fights) {
    const sum = summarize(fights);
    for (const t in TAGS) g.weights[t] = (g.weights[t] || 0) * 0.5 + sum.exp[t].weight;
    for (const k in DAMAGE) g.totals['d.' + k] += sum.damage[k];
    g.totals['h.self'] += sum.taken.self; g.totals['h.poison'] += sum.taken.poison;
    g.bestChain = Math.max(g.bestChain, sum.chain);
    for (const f of fights) for (const id in SKILLS) { const s = SKILLS[id]; if (s.rare && !g.owned.includes(id) && !g.feats.includes(id) && s.check(f.stats)) g.feats.push(id); }
    return sum;
  }

  const canHunt = (g, enemyId) => !g.over && !g.pending && g.day + AREAS[ENEMIES[enemyId].area].days <= DAYS;

  // 狩獵：連打 PACK 隻，場間回復部分血量。沒打倒的那隻按削減血量給部分經驗；
  // 同一種怪第一次打敗你（且你至少削掉牠 LESSON 比例的血）時，多一次三選一
  function hunt(g, enemyId) {
    if (!canHunt(g, enemyId)) return null;
    const def = ENEMIES[enemyId], maxHp = maxHpAt(g.level), loadout = g.equipped.slice(), fights = [];
    let hp = maxHp, kills = 0;
    const startDay = g.day + 1;
    for (let i = 0; i < PACK; i++) {
      const f = battle(loadout, enemyId, { hp, maxHp });
      fights.push(f);
      if (!f.win) break;
      kills++;
      hp = Math.min(maxHp, f.stats.endHp + Math.ceil(maxHp * REST));
    }
    const failed = kills < PACK;
    g.day = Math.min(DAYS, g.day + AREAS[def.area].days);
    const sum = absorb(g, fights);
    const dealt = failed ? Math.max(0, Math.min(1, 1 - fights.at(-1).log.at(-1).ehp / def.hp)) : 0;
    const lesson = failed && dealt >= LESSON && !g.defeated.includes(enemyId);
    if (failed && sum.taken.poison >= 10) g.weights.poison = (g.weights.poison || 0) + 1;
    if (lesson) { g.defeated.push(enemyId); g.queue.push({ kind: 'defeat', enemy: enemyId }); }
    g.kills[enemyId] = (g.kills[enemyId] || 0) + kills;
    const titles = Object.keys(SKILLS).filter(id => { const t = SKILLS[id].title; return t && !g.owned.includes(id) && (g.kills[t.enemy] || 0) >= t.need; });
    g.owned.push(...titles);
    const partial = Math.floor(dealt * def.xp), xp = kills * def.xp + partial;
    g.xp += xp;
    let ups = 0;
    while (g.xp >= xpNeed(g.level)) { g.xp -= xpNeed(g.level); g.level++; ups++; g.queue.push({ kind: 'level', level: g.level }); }
    g.pending = g.queue.length;
    const entry = { kind: 'hunt', day: startDay, enemy: enemyId, kills, loadout, turns: fights.map(f => f.stats.turns), endHp: fights.at(-1).stats.endHp, maxHp, damage: sum.damage, taken: sum.taken, chain: sum.chain, level: g.level, titles, xp, lesson };
    g.history.push(entry);
    return { fights, kills, failed, xp, partial, lesson, ups, titles, summary: sum, entry };
  }

  // 首領戰：贏了通關；輸了花 3 天養傷，天數用完則結束
  function challenge(g) {
    if (g.over || g.pending) return null;
    const maxHp = maxHpAt(g.level), loadout = g.equipped.slice(), last = g.day >= DAYS;
    const f = battle(loadout, 'dragon', { hp: maxHp, maxHp });
    const startDay = g.day;
    const sum = absorb(g, [f]);
    if (f.win) { g.over = true; g.won = true; }
    else if (last) g.over = true;
    else g.day = Math.min(DAYS, g.day + 3);
    const entry = { kind: 'boss', day: startDay, enemy: 'dragon', win: f.win, loadout, turns: [f.stats.turns], endHp: f.stats.endHp, maxHp, bossLeft: f.log.at(-1).ehp, damage: sum.damage, taken: sum.taken, chain: sum.chain, level: g.level, titles: [] };
    g.history.push(entry);
    return { fights: [f], summary: sum, entry };
  }

  const unlocked = (g, id) => !SKILLS[id].adv || g.totals[SKILLS[id].adv.key] >= SKILLS[id].adv.amount;

  function pickWeighted(items, weight, R) {
    let r = R() * items.reduce((a, x) => a + weight(x), 0);
    for (const x of items) if ((r -= weight(x)) <= 0) return x;
    return items.at(-1);
  }

  // 升級三選一：兩格依經歷、一格隨機；有未領的壯舉時，稀有技能取代第一格
  function offer(g) {
    if (!g.pending) return null;
    if (g.picks) return g.picks;
    const picks = [];
    const left = () => Object.keys(SKILLS).filter(id => { const s = SKILLS[id]; return !s.rare && !s.title && unlocked(g, id) && !g.owned.includes(id) && !picks.some(p => p.id === id); });
    if (g.promise && !g.owned.includes(g.promise.id)) picks.push({ id: g.promise.id, why: 'combo', from: g.promise.from });
    const feats = g.feats.filter(id => !g.owned.includes(id));
    if (feats.length) { const id = feats[g.R() * feats.length | 0]; picks.push({ id, why: 'feat' }); }
    const score = id => SKILLS[id].tags.reduce((a, t) => a + (g.weights[t] || 0) ** 2, 0) + (SKILLS[id].adv ? 3 : 0);
    while (picks.length < 2) {
      const pool = left().filter(id => score(id) > 0.04);
      if (!pool.length) break;
      const id = pickWeighted(pool, score, g.R);
      const tag = SKILLS[id].tags.reduce((a, t) => (g.weights[t] || 0) > (g.weights[a] || 0) ? t : a);
      picks.push(SKILLS[id].adv ? { id, why: 'adv' } : { id, why: 'exp', tag });
    }
    const basic = () => left().filter(id => !SKILLS[id].adv);
    while (picks.length < 3 && basic().length) { const pool = basic(); picks.push({ id: pool[g.R() * pool.length | 0], why: 'random' }); }
    return g.picks = picks;
  }

  function take(g, id) {
    const picks = offer(g);
    if (!picks || (id && !picks.some(p => p.id === id))) return false;
    g.history.push({ kind: 'pick', source: g.queue.shift(), options: picks, chosen: id || null });
    if (picks.some(p => p.why === 'combo')) g.promise = null;
    if (id && SKILLS[id].leads) g.promise = { id: SKILLS[id].leads, from: id };
    if (id) { g.owned.push(id); g.feats = g.feats.filter(x => x !== id); if (g.equipped.length < SLOTS) g.equipped.push(id); }
    g.pending = g.queue.length; g.picks = null;
    return true;
  }

  // ---- 可貼給開發者的紀錄 ----
  function exportText(g) {
    const nm = id => SKILLS[id].name, WHY = { exp: '經', random: '隨', feat: '壯', adv: '進', combo: '配' };
    const dmg = d => Object.entries(DAMAGE).filter(([k]) => d[k]).map(([k, v]) => v + d[k]).join(' ') || '無';
    const lines = [`【經歷成技紀錄 SG-2 修訂1】種子 ${g.seed}`, `第 ${g.day}/${DAYS} 天・Lv${g.level}・${g.over ? (g.won ? '通關' : '失敗') : '進行中'}・最長連鎖 ${g.bestChain}`];
    for (const e of g.history) {
      if (e.kind === 'pick') lines.push(`  ${e.source.kind === 'level' ? `升級 Lv${e.source.level}` : `敗給${ENEMIES[e.source.enemy].name}的領悟`}：${e.options.map(p => `[${WHY[p.why]}]${nm(p.id)}`).join(' / ')} → ${e.chosen ? nm(e.chosen) : '不拿'}`);
      else lines.push(`D${e.day} ${ENEMIES[e.enemy].name}${e.kind === 'boss' ? (e.win ? ' 勝' : ` 敗（龍剩 ${e.bossLeft}）`) : ` ${e.kills}/${PACK} 經驗${e.xp}`}｜配置 ${e.loadout.map(nm).join('>')}｜回合 ${e.turns.join(',')}｜剩血 ${e.endHp}/${e.maxHp}｜傷害 ${dmg(e.damage)}｜失血 攻${e.taken.attack} 毒${e.taken.poison} 自${e.taken.self}｜連鎖 ${e.chain}${e.titles.length ? `｜稱號技 ${e.titles.map(nm).join('、')}` : ''}`);
    }
    lines.push(`目前裝備：${g.equipped.map(nm).join('>')}`, `持有：${g.owned.map(nm).join('、')}`);
    return lines.join('\n');
  }

  const api = { LESSON, SLOTS, DAYS, PACK, REST, TAGS, DAMAGE, NEEDS, SKILLS, AREAS, ENEMIES, describe, battle, experience, newGame, hunt, challenge, canHunt, offer, take, unlocked, xpNeed, maxHpAt, exportText, rng };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
