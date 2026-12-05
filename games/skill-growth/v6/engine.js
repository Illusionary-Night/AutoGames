// 經歷成技 v6（首領與職業）：規則引擎（遊戲畫面與模擬器共用）
(function (root) {
  const SLOTS = 5, MAX_LEVEL = 20, PACK = 3, REST = 0.35, LESSON = 0.25, TURN_CAP = 30, CHAIN_CAP = 40, SAME_CAP = 6, SPREAD = 0.2, ENEMY_SPREAD = 0.15, BASE_CRIT = 0.05, LUCK_STEP = 0.05, BASE_HP = 50, HP_PER_LEVEL = 4;
  const TAGS = { hurt: '受傷', heal: '治療', poison: '毒', shield: '護盾', combo: '連擊', rage: '怒氣', luck: '暴擊' };
  const SCALE = { hurt: 20, heal: 15, poison: 15, shield: 25, combo: 8, rage: 4, luck: 3 };
  const DAMAGE = { slash: '斬', blunt: '鈍', blood: '血', poison: '毒', counter: '反擊', holy: '聖' };

  // 招式依裝備順序輪流施放；被動在指定時機觸發。dmg 為該技能造成傷害的類型
  const SKILLS = {};
  const add = (id, type, name, tags, text, extra = {}) => { SKILLS[id] = { type, name, tags, text, ...extra }; };
  const act = (id, name, tags, text, run, dmg, extra) => add(id, 'act', name, tags, text, { run, dmg, ...extra });
  const pas = (id, name, tags, text, on, run, dmg, extra) => add(id, 'pas', name, tags, text, { on, run, dmg, ...extra });

  act('slash', '斬擊', ['combo'], '造成 6 傷害。', b => b.hit(6), 'slash');
  act('flurry', '三連刺', ['combo'], '攻擊 3 次，每次 4 傷害。', b => { for (let i = 0; i < 3; i++) b.hit(4); }, 'slash');
  act('heavy', '蓄力重擊', ['hurt'], '自己失去 3 血，造成 15 傷害。', b => { b.selfHurt(3); b.hit(15); }, 'blunt');
  act('guard', '架盾', ['shield'], '獲得 8 護盾。', b => b.shield(8));
  act('bash', '盾擊', ['shield'], '造成等同目前護盾的傷害（至少 3）。', b => b.hit(Math.max(3, b.me.shield)), 'blunt');
  act('venom', '毒刃', ['poison', 'combo'], '造成 4 傷害，上 6 層毒。', b => { b.hit(4); b.poison(6); }, 'slash');
  act('mend', '治癒', ['heal'], '回復 8 血。', b => b.heal(8));
  act('sacrifice', '血祭斬', ['hurt'], '自己失去 6 血，造成 13 傷害，得 1 怒氣。', b => { b.selfHurt(6); b.hit(13); b.rage(1); }, 'blood');
  act('burst', '怒爆', ['rage'], '耗盡怒氣，造成 6 ＋ 怒氣×6 傷害。', b => { const r = b.me.rage; b.me.rage = 0; b.hit(6 + r * 6); }, 'blunt');
  act('catalyze', '催毒', ['poison'], '造成等同敵人毒層數的傷害（至少 2）。', b => b.hit(Math.max(2, b.foe.poison)), 'poison');
  act('crush', '盾牆碾壓', ['shield'], '耗盡護盾，造成護盾 1.5 倍的傷害（至少 3）。', b => { const s = b.me.shield; b.me.shield = 0; b.hit(Math.max(3, Math.ceil(s * 1.5))); }, 'blunt');
  act('taunt', '嘲諷', ['shield', 'hurt'], '獲得 16 護盾，敵人立刻多出手一次。', b => { b.shield(16); b.provoke(); }, 'counter');
  act('borrow', '借力打力', ['combo', 'hurt'], '造成敵人下一次攻擊總量七成的傷害（至少 4）。', b => b.hit(Math.max(4, b.intent())), 'counter');
  act('echo', '回聲', ['combo'], '重施上一個招式（沒有可重施的就造成 3 傷害）。', b => b.echo(), 'blunt');
  act('drink', '服毒架盾', ['poison', 'shield'], '自己中 3 層毒，獲得 18 護盾。', b => { b.selfPoison(3); b.shield(18); }, null, { leads: 'transfer' });
  act('allin', '押命斬', ['hurt'], '自己失去一半血量，造成失去量的傷害。', b => { const n = Math.floor(b.me.hp / 2); b.selfHurt(n); b.hit(n); }, 'blood');

  pas('blooddebt', '血債', ['hurt', 'rage'], '失去血量時，得 1 怒氣。', 'hurt', b => b.rage(1));
  pas('regrow', '回春', ['rage', 'heal'], '得到怒氣時，回復 2 血。', 'rage', b => b.heal(2));
  pas('overflow', '溢流', ['heal'], '治療超出血量上限時，超出的量轉為傷害。', 'overheal', (b, n) => b.damage(n), 'holy');
  pas('thorns', '荊棘', ['hurt'], '失去血量時，造成 5 傷害。', 'hurt', b => b.damage(5), 'counter');
  pas('toxicskin', '毒膚', ['hurt', 'poison'], '失去血量時，上 2 層毒。', 'hurt', b => b.poison(2));
  pas('followup', '追擊', ['combo'], '每攻擊命中 3 次，追加 7 傷害。', 'hit', b => { if (b.hits % 3 === 0) b.damage(7); }, 'slash');
  pas('coating', '淬毒', ['poison', 'combo'], '攻擊命中時，上 2 層毒。', 'hit', b => b.poison(2));
  pas('wall', '壁壘', ['shield'], '每回合開始，獲得 3 護盾。', 'turn', b => b.shield(3));
  pas('ward', '護心', ['shield', 'heal'], '獲得護盾時，回復 2 血。', 'shield', b => b.heal(2));
  pas('recoil', '反震', ['shield'], '護盾擋下傷害時，把擋下的量打回去。', 'block', (b, n) => b.damage(n), 'counter');
  pas('warcry', '戰意', ['combo', 'rage'], '每攻擊命中 2 次，得 1 怒氣。', 'hit', b => { if (b.hits % 2 === 0) b.rage(1); });
  pas('laststand', '背水', ['hurt'], '血量低於一半時，每次攻擊 ＋7 傷害。');
  pas('leech', '吸血', ['heal', 'combo'], '攻擊命中時，回復 2 血。', 'hit', b => b.heal(2));
  pas('ragewall', '怒盾', ['rage', 'shield'], '得到怒氣時，獲得 5 護盾。', 'rage', b => b.shield(5));
  pas('share', '痛覺同享', ['hurt'], '失去血量時，敵人受到一半的傷害。', 'hurt', (b, n) => b.damage(Math.ceil(n / 2)), 'counter');
  pas('lone', '一招鮮', ['combo'], '只裝備 1 個招式時，它可以每回合連續施放。');
  pas('countdown', '三拍子', ['rage', 'combo'], '每逢第 3 回合，招式施放兩次。');
  pas('transfer', '禍水東引', ['poison'], '回合開始時，把自己一半的毒轉給敵人。', 'turn', b => b.transferPoison());
  pas('bloodshield', '以血為盾', ['hurt', 'shield'], '被自己的招式或被動扣血時，獲得扣血量一半的護盾（毒傷不算）。', 'selfhurt', (b, n) => b.shield(Math.ceil(n / 2)));
  pas('hex', '咒療', ['heal'], '實際回血時，對敵造成等量的聖傷害。', 'healed', (b, n) => b.damage(n), 'holy');
  pas('turtle', '龜息', ['shield', 'rage'], '回合開始時若護盾達 10，得 1 怒氣並回 2 血。', 'turn', b => { if (b.me.shield >= 10) { b.rage(1); b.heal(2); } });
  pas('corrode', '鏽蝕盾', ['shield', 'poison'], '護盾擋下傷害時，上 2 層毒。', 'block', b => b.poison(2));
  pas('naked', '輕裝上陣', ['combo', 'hurt'], '沒有護盾時，招式每次命中 ＋4。');

  // v3 新增：把代價轉成資源、補強血／怒／治療路線
  act('bloodblade', '血刃', ['hurt'], '自己失去 4 血，造成本場累計自損量的傷害（至少 8）。', b => { b.selfHurt(4); b.hit(Math.max(8, b.selfTaken)); }, 'blood');
  act('roar', '怒吼', ['rage', 'shield'], '得 4 怒氣，獲得 8 護盾。', b => { b.rage(4); b.shield(8); });
  act('siphon', '生命虹吸', ['heal', 'combo'], '造成 7 傷害，回復 5 血。', b => { b.hit(7); b.heal(5); }, 'holy');
  act('detonate', '引爆', ['poison'], '耗盡敵人毒層，造成層數 4 倍的傷害（至少 3）。', b => { const n = b.foe.poison; b.foe.poison = 0; b.hit(Math.max(3, n * 4)); }, 'poison');
  pas('selfcut', '放血', ['hurt', 'rage'], '回合開始時，自己失去 2 血。', 'turn', b => b.selfHurt(2));
  pas('bloodpool', '血池', ['hurt', 'heal'], '被自己的招式或被動扣血時，回復一半（毒傷不算）。', 'selfhurt', (b, n) => b.heal(Math.ceil(n / 2)));
  pas('wrath', '怒火', ['rage', 'combo'], '招式命中傷害加上目前的怒氣。');
  pas('ragevenom', '怒毒', ['rage', 'poison'], '得到怒氣時，上 2 層毒。', 'rage', b => b.poison(2));
  pas('holyshield', '聖盾', ['heal', 'shield'], '實際回血時，獲得回血量一半的護盾（無條件進位）。', 'healed', (b, n) => b.shield(Math.ceil(n / 2)));
  pas('venomedge', '毒血刃', ['poison', 'combo'], '招式命中傷害加上自身毒層數的 3 倍。');
  pas('shards', '碎盾飛濺', ['shield'], '護盾消散時，把消散的量打向敵人。', 'decay', (b, n) => b.damage(n), 'blunt');
  pas('bulwark', '堅守', ['shield'], '你的護盾每回合只消散四分之一（原本一半）。');

  // 浮動與暴擊
  act('gamble', '孤注一擲', ['luck'], '造成 1～22 的隨機傷害；幸運會提高下限。', b => b.hit(b.pickRange(1, 22)), 'blunt');
  pas('keen', '看破', ['luck', 'combo'], '暴擊率 ＋20%。');
  pas('clover', '四葉草', ['luck'], '幸運 ＋3（每點：暴擊率 ＋5%、你的傷害下限提高、敵人傷害上限降低）。');
  pas('critheal', '會心回春', ['luck', 'heal'], '暴擊時回復 5 血。', 'crit', b => b.heal(5));
  pas('critvenom', '會心毒牙', ['luck', 'poison'], '暴擊時上 4 層毒。', 'crit', b => b.poison(4));
  pas('brutal', '致命節奏', ['luck', 'rage'], '暴擊傷害由 1.5 倍提高為 2.5 倍，暴擊時得 1 怒氣。', 'crit', b => b.rage(1));

  pas('chainer', '連段大師', ['combo'], '招式接續成立時，追加 8 斬傷害。', 'link', b => b.damage(8), 'slash');
  pas('flow', '行雲流水', ['combo', 'shield', 'heal'], '招式接續成立時，獲得 5 護盾並回復 3 血。', 'link', b => { b.shield(5); b.heal(3); });

  // 招式接續：上一個施放的是另一個符合條件的招式時，得到額外效果
  const link = (id, by, key, bonus, run) => {
    const s = SKILLS[id];
    s.link = { by, key };
    s.text += `接續〔${by === 'tag' ? TAGS[key] : DAMAGE[key] + '傷害'}〕：${bonus}`;
    s.run = run;
  };
  link('slash', 'dmg', 'slash', '傷害 ＋6。', b => b.hit(b.linked('slash') ? 12 : 6));
  link('guard', 'dmg', 'slash', '多得 6 護盾。', b => b.shield(b.linked('guard') ? 14 : 8));
  link('flurry', 'tag', 'shield', '多刺 2 次。', b => { const n = b.linked('flurry') ? 5 : 3; for (let i = 0; i < n; i++) b.hit(4); });
  link('bash', 'tag', 'shield', '傷害提高一半。', b => { const x = b.linked('bash') ? 1.5 : 1; b.hit(Math.ceil(Math.max(3, b.me.shield) * x)); });
  link('heavy', 'tag', 'shield', '不扣自己的血。', b => { if (!b.linked('heavy')) b.selfHurt(3); b.hit(15); });
  link('venom', 'dmg', 'slash', '多上 5 層毒。', b => { const x = b.linked('venom'); b.hit(4); b.poison(x ? 11 : 6); });
  link('catalyze', 'tag', 'poison', '傷害加倍。', b => { const x = b.linked('catalyze') ? 2 : 1; b.hit(Math.max(2, b.foe.poison) * x); });
  link('detonate', 'tag', 'poison', '引爆後保留一半毒層。', b => { const x = b.linked('detonate'), n = b.foe.poison; b.foe.poison = x ? Math.floor(n / 2) : 0; b.hit(Math.max(3, n * 4)); });
  link('burst', 'tag', 'rage', '只消耗一半怒氣。', b => { const x = b.linked('burst'), r = b.me.rage; b.me.rage = x ? Math.floor(r / 2) : 0; b.hit(6 + r * 6); });
  link('sacrifice', 'tag', 'heal', '傷害 ＋10。', b => { const x = b.linked('sacrifice'); b.selfHurt(6); b.hit(x ? 23 : 13); b.rage(1); });
  link('siphon', 'tag', 'hurt', '回血加倍。', b => { const x = b.linked('siphon'); b.hit(7); b.heal(x ? 10 : 5); });
  link('borrow', 'tag', 'shield', '傷害提高一半。', b => { const x = b.linked('borrow') ? 1.5 : 1; b.hit(Math.ceil(Math.max(4, b.intent() * 0.7) * x)); });
  link('crush', 'tag', 'shield', '倍率提高為 2 倍。', b => { const x = b.linked('crush') ? 2 : 1.5, n = b.me.shield; b.me.shield = 0; b.hit(Math.max(3, Math.ceil(n * x))); });
  link('mend', 'tag', 'shield', '多回 6 血。', b => b.heal(b.linked('mend') ? 14 : 8));
  link('roar', 'tag', 'hurt', '多得 2 怒氣。', b => { b.rage(b.linked('roar') ? 6 : 4); b.shield(8); });
  link('bloodblade', 'tag', 'hurt', '傷害 ＋12。', b => { const x = b.linked('bloodblade') ? 12 : 0; b.selfHurt(4); b.hit(Math.max(8, b.selfTaken) + x); });
  // 畫面用：這個招式在目前的輪轉順序下能否接續
  function linkState(loadout, id) {
    const L = SKILLS[id].link;
    if (!L) return null;
    const acts = loadout.filter(x => SKILLS[x].type === 'act'), i = acts.indexOf(id);
    if (acts.length < 2 || i < 0) return { ok: false };
    const prev = acts[(i - 1 + acts.length) % acts.length], p = SKILLS[prev];
    return { ok: L.by === 'tag' ? p.tags.includes(L.key) : p.dmg === L.key, prev };
  }

  // 稀有技能：單場達成壯舉才會出現
  const rare = (feat, check) => ({ rare: true, feat, check });
  pas('undying', '不滅', ['hurt', 'rage'], '每場一次，致命傷時保留 1 血並得 5 怒氣。', null, null, null, rare('以 8 血以下獲勝', s => s.win && s.endHp <= 8));
  pas('saint', '溢流聖者', ['heal', 'shield'], '治療超出上限時，超出量的一半轉為護盾（無條件進位）。', 'overheal', (b, n) => b.shield(Math.ceil(n / 2)), null, rare('單場溢出治療達 20', s => s.overheal >= 20));
  pas('plague', '瘟疫', ['poison'], '敵人的毒每回合只消散 1 層（原本消散五分之一）。', null, null, null, rare('讓敵人累積 14 層毒', s => s.maxPoison >= 14));
  pas('untouched', '無瑕', ['combo'], '血量全滿時，每次攻擊再追加一半傷害。', null, null, null, rare('對草原以外的敵人無傷獲勝', s => s.win && s.lost === 0 && s.tier > 1));

  // 進階技能：整局累積達標後，進入經歷欄位且很容易抽到
  const adv = (key, amount) => ({ adv: { key, amount } });
  pas('swordflow', '劍勢', ['combo'], '你的斬傷害每次 ＋2。', null, null, null, adv('d.slash', 450));
  pas('crusher', '碎甲', ['shield'], '你的鈍傷害無視敵人護盾，並打掉等量護盾。', null, null, null, adv('d.blunt', 250));
  pas('riposte', '反擊大師', ['hurt', 'shield'], '你的反擊傷害每次 ＋3。', null, null, null, adv('d.counter', 200));
  pas('toxicburst', '毒爆', ['poison', 'combo'], '攻擊命中時，若敵人有 8 層以上的毒，追加 4 毒傷害。', 'hit', b => { if (b.foe.poison >= 8) b.damage(4); }, 'poison', adv('d.poison', 250));
  pas('radiance', '聖光', ['heal'], '你的聖傷害提高一半。', null, null, null, adv('d.holy', 50));
  pas('bloodrite', '血儀', ['hurt', 'rage'], '被自己的招式或被動扣血時，對敵造成扣血量一半的血傷害（毒傷不算）。', 'selfhurt', (b, n) => b.damage(Math.ceil(n / 2)), 'blood', adv('h.self', 100));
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

  pas('grudge', '怨念', ['hurt', 'combo'], '敵人每次打掉你的血，招式命中傷害永久 ＋1（本場）。', 'wounded', b => b.frenzy(), null, title('witch', 8, '不祥之人'));
  act('oath', '騎士誓約', ['shield', 'combo'], '獲得 6 護盾，造成 8 ＋護盾一半的傷害。', b => { b.shield(6); b.hit(8 + Math.floor(b.me.shield / 2)); }, 'blunt', title('knight', 6, '亡者之誓'));

  // 首領戰利品：打倒對應首領後取得
  const loot = boss => ({ boss });
  pas('invert', '倒轉', ['poison', 'heal'], '自身毒發時改為回復等量血量。', null, null, null, loot('idol'));
  pas('mirrorplate', '鏡甲', ['shield', 'hurt'], '每回合第一次受到攻擊時，把該攻擊傷害的六成打回去。', 'attacked', (b, n) => { if (b.firstAttacked) b.damage(Math.ceil(n * 0.6)); }, 'counter', loot('mirror'));
  pas('glutton', '貪食', ['shield', 'heal'], '護盾消散時，回復等量血量。', 'decay', (b, n) => b.heal(n), null, loot('eater'));

  // 職業：改寫一條基本規則，一次只能選一個
  const JOBS = {
    fortress: { name: '極限防禦', rule: '護盾不會消散；招式本身不造成傷害；每回合出手後，造成目前護盾四分之一的傷害。', unlock: '單場戰鬥獲得 150 護盾', need: 150, key: 'shield' },
    blood: { name: '血法師', rule: '完全無法回血；每次失去血量（任何來源）都對敵造成一半的血傷害。', unlock: '整局累積自損 150', need: 150, key: 'self' },
    solo: { name: '獨奏者', rule: '只有排最前面的招式有效；它可以每回合連續施放，每逢偶數回合施放兩次。招式傷害降為八成。', unlock: '只裝備一個招式贏得 8 場', need: 8, key: 'solo' },
  };
  const jobProgress = (g, id) => ({ shield: g.bestShield, self: g.totals['h.self'], solo: g.soloWins })[JOBS[id].key];

  // 觸發條件提示：技能需要什麼、哪些技能能提供
  const GIVES = {
    hit: ['slash', 'flurry', 'heavy', 'bash', 'venom', 'sacrifice', 'burst', 'catalyze', 'crush', 'borrow', 'echo', 'allin', 'ambush', 'horn', 'ogrearm', 'bloodblade', 'siphon', 'detonate', 'oath', 'gamble'],
    shield: ['guard', 'taunt', 'drink', 'wall', 'ragewall', 'slimebody', 'bark', 'horn', 'spore', 'bloodshield', 'holyshield', 'saint', 'roar', 'oath'],
    heal: ['mend', 'regrow', 'ward', 'leech', 'siphon', 'thirst', 'antidote', 'turtle', 'bloodpool', 'critheal'],
    rage: ['sacrifice', 'blooddebt', 'warcry', 'roar', 'stance', 'antibody', 'turtle', 'undying', 'brutal'],
    selfhurt: ['heavy', 'sacrifice', 'allin', 'selfcut', 'bloodblade'],
    selfpoison: ['drink'],
    link: ['slash', 'guard', 'flurry', 'bash', 'heavy', 'venom', 'catalyze', 'detonate', 'burst', 'sacrifice', 'siphon', 'borrow', 'crush', 'mend', 'roar', 'bloodblade'],
    poison: ['venom', 'coating', 'toxicskin', 'sac', 'scales', 'corrode', 'ragevenom', 'transfer', 'critvenom'],
  };
  const WANTS = { followup: ['hit'], coating: ['hit'], leech: ['hit'], warcry: ['hit'], fang: ['hit'], wrath: ['hit', 'rage'], venomedge: ['hit', 'selfpoison'],
    recoil: ['shield'], corrode: ['shield'], stance: ['shield'], ward: ['shield'], turtle: ['shield'], shards: ['shield'], bulwark: ['shield'], bash: ['shield'], crush: ['shield'],
    regrow: ['rage'], ragewall: ['rage'], ragevenom: ['rage'], burst: ['rage'], overflow: ['heal'], saint: ['heal'], hex: ['heal'], holyshield: ['heal'],
    bloodshield: ['selfhurt'], bloodrite: ['selfhurt'], bloodpool: ['selfhurt'], transfer: ['selfpoison'], spore: ['selfpoison'],
    plague: ['poison'], toxicburst: ['poison', 'hit'], antidote: ['poison'], catalyze: ['poison'], detonate: ['poison'],
    critheal: ['hit'], critvenom: ['hit'], brutal: ['hit'], invert: ['selfpoison'], glutton: ['shield'], chainer: ['link'], flow: ['link'], riposte: ['d.counter'], swordflow: ['d.slash'], crusher: ['d.blunt'], radiance: ['d.holy'] };
  const WANT_TEXT = { hit: '會攻擊命中的招式', shield: '能產生護盾的技能', heal: '能回血的技能', rage: '能得到怒氣的技能', selfhurt: '讓自己扣血的招式或被動（毒傷不算）',
    selfpoison: '讓自己中毒的技能（或會上毒的敵人）', poison: '讓敵人中毒的技能', link: '帶接續效果的招式', 'd.counter': '反擊傷害', 'd.slash': '斬傷害', 'd.blunt': '鈍傷害', 'd.holy': '聖傷害' };
  const provides = (id, want) => want.startsWith('d.') ? SKILLS[id].dmg === want.slice(2) : GIVES[want].includes(id);
  // 回傳 loadout 中缺少的觸發來源
  function missing(loadout, id) {
    const others = loadout.filter(x => x !== id);
    return (WANTS[id] || []).filter(w => {
      if (w === 'hit' && !loadout.some(x => SKILLS[x].type === 'act')) return false;
      return !others.some(x => provides(x, w));
    });
  }

  const AREAS = {
    plain: { name: '草原', tier: 1 },
    forest: { name: '森林', tier: 1 },
    mine: { name: '礦坑', tier: 2 },
    swamp: { name: '毒沼', tier: 2 },
    field: { name: '古戰場', tier: 3 },
    abyss: { name: '深淵', tier: 4 },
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
    beetle: { area: 'mine', name: '硬殼蟲', hp: 46, xp: 9, note: '不斷補上硬殼。', pattern: [{ shield: 14 }, { atk: [9, 1] }] },
    frog: { area: 'swamp', name: '毒蛙', hp: 62, xp: 7, note: '攻擊附帶毒，毒無視護盾。', pattern: [{ atk: [5, 1], venom: 2 }, { atk: [8, 1] }] },
    moth: { area: 'swamp', name: '毒蛾', hp: 50, xp: 9, note: '連續撲打、撒毒。', pattern: [{ atk: [3, 3] }, { venom: 3 }] },
    witch: { area: 'swamp', name: '沼澤女巫', hp: 58, xp: 11, note: '先下咒，再重擊。', pattern: [{ venom: 3 }, { atk: [6, 1] }, { atk: [11, 1] }] },
    knight: { area: 'field', name: '亡靈騎士', hp: 108, xp: 22, note: '舉盾推進，間有空檔。', pattern: [{ shield: 14, atk: [7, 1] }, { atk: [18, 1] }, { wait: true }] },
    guard: { area: 'field', name: '盾衛', hp: 84, xp: 19, note: '會替自己架盾。', pattern: [{ shield: 14 }, { atk: [14, 1] }, { atk: [11, 1] }] },
    zealot: { area: 'field', name: '狂徒', hp: 100, xp: 18, note: '攻擊越來越強，拖不得。', pattern: [{ atk: [8, 1] }, { atk: [5, 2] }, { grow: 3 }] },
    doctor: { area: 'abyss', name: '瘟醫', hp: 120, xp: 28, note: '在牠面前，你的治療減半。', healHalf: true, pattern: [{ atk: [10, 1] }, { atk: [5, 3] }, { venom: 4 }] },
    ogre: { area: 'abyss', name: '惡鬼', hp: 150, xp: 30, note: '蓄力後的一擊極重。', pattern: [{ atk: [12, 1] }, { wait: true }, { atk: [30, 1] }, { grow: 2 }] },
    idol: { area: null, boss: true, name: '詛咒聖像', hp: 390, rule: 'curse', loot: 'invert', ruleText: '你的回血無效，並改為失去回血量的一半。', note: '被詛咒的聖像。', pattern: [{ atk: [9, 1] }, { atk: [6, 2] }, { wait: true }, { atk: [20, 1], venom: 2 }] },
    mirror: { area: null, boss: true, name: '鏡甲騎士', hp: 300, rule: 'mirror', loot: 'mirrorplate', ruleText: '牠單次最多受到 15 傷害；超出部分的一半反彈給你。毒發不受限制。', note: '鎧甲光亮如鏡。', pattern: [{ atk: [10, 1] }, { shield: 10, atk: [6, 1] }, { atk: [16, 1] }] },
    eater: { area: null, boss: true, name: '噬盾獸', hp: 420, rule: 'devour', loot: 'glutton', ruleText: '牠出手前吞掉你一半的護盾，每吞 8 點攻擊力 ＋1。', note: '以護盾為食。', pattern: [{ atk: [8, 1] }, { atk: [5, 2] }, { atk: [14, 1] }, { wait: true }] },
    dragon: { area: null, boss: true, name: '古龍（最終首領）', ruleText: '每次蓄力，攻擊力永久上升。', hp: 360, xp: 0, note: '連爪、蓄力、吐息、鱗甲；每次蓄力都變得更強。', pattern: [{ atk: [7, 3] }, { wait: true, grow: 2 }, { atk: [38, 1], venom: 3 }, { shield: 24, atk: [12, 1] }] },
  };

  const describe = m => [m.wait && '蓄力（不行動）', m.shield && `架盾 ${m.shield}`, m.atk && `攻擊 ${m.atk[0]}${m.atk[1] > 1 ? '×' + m.atk[1] : ''}`, m.venom && `上毒 ${m.venom}`, m.grow && `攻擊力 ＋${m.grow}`].filter(Boolean).join('、');
  const NEEDS = { ...Object.fromEntries(Object.entries(DAMAGE).map(([k, v]) => ['d.' + k, `${v}傷害`])), 'h.self': '自損血量', 'h.poison': '承受毒傷' };

  // 由裝備算出幸運與暴擊率
  function profile(loadout) {
    const luck = loadout.includes('clover') ? 3 : 0;
    return { luck, crit: Math.min(1, BASE_CRIT + luck * LUCK_STEP + (loadout.includes('keen') ? 0.2 : 0)) };
  }

  // 戰鬥由戰鬥種子決定：相同裝備、敵人、血量與種子，結果一定相同
  function battle(loadout, enemyId, { hp = BASE_HP, maxHp = BASE_HP, seed = 1, job = null } = {}) {
    const def = ENEMIES[enemyId], R = rng(seed), { luck, crit } = profile(loadout);
    const between = (lo, hi) => Math.round(Math.min(lo, hi) + R() * (hi - Math.min(lo, hi)));
    const mine = n => n > 0 ? Math.max(1, between(n * (1 - SPREAD + luck * LUCK_STEP), n * (1 + SPREAD))) : 0;
    const theirs = n => n > 0 ? between(n * (1 - ENEMY_SPREAD), n * (1 + ENEMY_SPREAD - luck * LUCK_STEP)) : 0;
    const me = { hp, shield: 0, poison: 0, rage: 0 };
    const foe = { hp: def.hp, shield: 0, poison: 0, power: 0 };
    const stats = { damage: Object.fromEntries(Object.keys(DAMAGE).map(k => [k, 0])), taken: { attack: 0, poison: 0, self: 0, curse: 0 }, finisher: null,
      lost: 0, healed: 0, overheal: 0, poisonDamage: 0, shieldGained: 0, rageGained: 0, hits: 0, maxPoison: 0, maxChain: 0, broke: false, tier: def.area ? AREAS[def.area].tier : 5, by: {}, crits: 0, links: 0 };
    const log = [];
    const has = id => loadout.includes(id);
    const actions = loadout.filter(id => SKILLS[id].type === 'act').slice(0, job === 'solo' ? 1 : SLOTS);
    let depth = 0, chain = 0, revived = false, type = 'blunt', turn = 0, ai = 0, lastTurnCast = false, attacksThisTurn = 0, step = 0, hitsThisTurn = 0, fury = 0, current = null, previous = null, provoking = false;
    let src = 'punch', said = 0, fired = {}, firedTurn = 0;
    const by = id => stats.by[id] || (stats.by[id] = { n: 0, dmg: 0, shield: 0, heal: 0 });
    const proc = id => { by(id).n++; };
    const over = () => me.hp <= 0 || foe.hp <= 0;
    const say = text => { said++; if (log.length < 600) log.push({ text, depth, hp: Math.max(0, me.hp), shield: me.shield, poison: me.poison, rage: me.rage, ehp: Math.max(0, foe.hp), eshield: foe.shield, epoison: foe.poison }); };

    function fire(event, n) {
      for (const id of loadout) {
        const s = SKILLS[id];
        if (s.on !== event || over()) continue;
        if (firedTurn !== turn) { fired = {}; firedTurn = turn; }
        if ((fired[id] || 0) >= SAME_CAP) continue;
        fired[id] = (fired[id] || 0) + 1;
        if (chain >= CHAIN_CAP) { if (!stats.broke) { stats.broke = true; say('連鎖達到上限：突破！'); } return; }
        chain++; stats.maxChain = Math.max(stats.maxChain, chain);
        depth++; const prev = type, from = src; type = s.dmg || type; src = id; const mark = said; say(`〔${s.name}〕觸發`); s.run(b, n); if (said > mark + 1) proc(id); type = prev; src = from; depth--;
      }
    }
    function loseHp(n, from) {
      if (n <= 0 || me.hp <= 0) return;
      me.hp -= n; stats.lost += n; stats.taken[from] += n;
      if (me.hp <= 0 && has('undying') && !revived) { proc('undying'); revived = true; me.hp = 1; say('〔不滅〕撐住了最後 1 血'); b.rage(5); }
      if (me.hp > 0 && from === 'self') fire('selfhurt', n);
      if (me.hp > 0 && from === 'attack') fire('wounded', n);
      if (me.hp > 0) fire('hurt', n);
      if (job === 'blood' && me.hp > 0 && !over()) { const from0 = src, t0 = type; src = 'job'; type = 'blood'; proc('job'); hurtFoe(Math.ceil(n / 2), 'blood'); src = from0; type = t0; }
    }
    function record(n, t) {
      const real = Math.min(n, Math.max(0, foe.hp));
      stats.damage[t] += real; by(src).dmg += real; foe.hp -= n;
      if (foe.hp <= 0 && !stats.finisher) stats.finisher = t;
    }
    function hurtFoe(n, t) {
      if (t === 'slash' && has('swordflow')) { proc('swordflow'); n += 2; }
      if (t === 'counter' && has('riposte')) { proc('riposte'); n += 3; }
      if (t === 'holy' && has('radiance')) { proc('radiance'); n += Math.ceil(n / 2); }
      let bounce = 0;
      if (def.rule === 'mirror' && n > 15) { bounce = Math.ceil((n - 15) / 2); n = 15; }
      const pierce = t === 'blunt' && has('crusher');
      if (pierce && foe.shield > 0) proc('crusher');
      const absorbed = Math.min(foe.shield, n), blocked = pierce ? 0 : absorbed;
      foe.shield -= absorbed; record(n - blocked, t);
      say(`敵人受到 ${n - blocked} ${DAMAGE[t]}傷害${blocked ? `（護盾擋下 ${blocked}）` : pierce && absorbed ? `（打掉護盾 ${absorbed}）` : ''}`);
      if (bounce) { say(`鏡甲反彈 ${bounce}`); loseHp(bounce, 'curse'); }
    }
    function enemyAttack(base, times) {
      for (let i = 0; i < times && !over(); i++) {
        if (has('stoneskin')) proc('stoneskin');
        const n = Math.max(0, theirs(base + foe.power) - (has('stoneskin') ? 2 : 0)), blocked = Math.min(me.shield, n);
        me.shield -= blocked;
        say(`你受到 ${n - blocked} 傷害${blocked ? `（護盾擋下 ${blocked}）` : ''}`);
        attacksThisTurn++;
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
      get firstAttacked() { return attacksThisTurn === 1; },
      linked(id) {
        const L = SKILLS[id].link, p = previous && SKILLS[previous];
        if (!p || previous === id || !(L.by === 'tag' ? p.tags.includes(L.key) : p.dmg === L.key)) return false;
        stats.links++; say(`接續〔${p.name}〕成立`); fire('link'); return true;
      },
      get selfTaken() { return stats.taken.self; },
      pickRange(lo, hi) { return between(lo + luck * 2, hi); },
      get firstHit() { return hitsThisTurn === 1; },
      // 招式攻擊：會觸發命中類被動
      hit(n) {
        if (over()) return;
        const plus = (id, x) => { if (has(id) && x > 0) { proc(id); n += x; } };
        plus('laststand', me.hp * 2 < maxHp ? 7 : 0);
        plus('naked', me.shield === 0 ? 4 : 0);
        plus('wrath', me.rage);
        plus('venomedge', me.poison * 3);
        n += fury;
        if (has('untouched') && me.hp === maxHp) { proc('untouched'); n += Math.ceil(n / 2); }
        n = mine(n);
        const critical = R() < crit;
        if (critical) {
          stats.crits++;
          if (has('keen')) proc('keen');
          if (has('clover')) proc('clover');
          n = Math.round(n * (has('brutal') ? 2.5 : 1.5)); say('暴擊！');
        }
        if (job === 'solo') n = Math.ceil(n * 0.8);
        stats.hits++; hitsThisTurn++;
        if (job !== 'fortress') hurtFoe(n, type);
        if (critical) fire('crit', n);
        fire('hit', n);
      },
      // 被動造成的傷害：不算命中
      damage(n) { if (n > 0 && !over()) hurtFoe(mine(n), type); },
      selfHurt(n) { say(`自己失去 ${n} 血`); loseHp(n, 'self'); },
      heal(n) {
        if (over()) return;
        if (job === 'blood') return;
        if (def.rule === 'curse') { if (n > 0) { const x = Math.ceil(n / 2); say(`詛咒：回血化為 ${x} 傷害`); loseHp(x, 'curse'); } return; }
        if (def.healHalf) n = Math.floor(n / 2);
        const real = Math.min(n, maxHp - me.hp), extra = n - real;
        me.hp += real; by(src).heal += real; stats.healed += real; stats.overheal += extra;
        say(`回復 ${real} 血${extra ? `，溢出 ${extra}` : ''}`);
        if (real > 0) fire('healed', real);
        if (extra > 0) fire('overheal', extra);
      },
      shield(n) { if (over() || n <= 0) return; me.shield += n; by(src).shield += n; stats.shieldGained += n; say(`獲得 ${n} 護盾`); fire('shield', n); },
      poison(n) { if (over()) return; foe.poison += n; stats.maxPoison = Math.max(stats.maxPoison, foe.poison); say(`敵人中毒 ＋${n}（共 ${foe.poison}）`); },
      selfPoison(n) { me.poison += n; say(`自己中毒 ＋${n}`); },
      transferPoison() { const n = Math.ceil(me.poison / 2); if (n > 0) { me.poison -= n; b.poison(n); } },
      rage(n) { if (over()) return; me.rage += n; stats.rageGained += n; say(`怒氣 ＋${n}（共 ${me.rage}）`); fire('rage', n); },
      frenzy() { fury++; say(`招式命中永久 ＋${fury}`); },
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
      src = id || 'punch'; proc(src);
      say(`你使出〔${id ? SKILLS[id].name : '揮拳'}〕`);
      if (id) SKILLS[id].run(b); else b.hit(2);
    }

    while (!over() && turn < TURN_CAP) {
      turn++; chain = 0; depth = 0; hitsThisTurn = 0; attacksThisTurn = 0;
      say(`── 第 ${turn} 回合 ──`);
      // 護盾消散：每個回合開始時流失一半
      if (turn > 1 && me.shield > 0 && job !== 'fortress') {
        if (has('bulwark')) proc('bulwark');
        const gone = Math.floor(me.shield / (has('bulwark') ? 4 : 2));
        if (gone > 0) { me.shield -= gone; say(`護盾消散 ${gone}`); fire('decay', gone); }
      }
      chain = 0; depth = 0;
      fire('turn');
      if (!over()) {
        // 只有一個招式（或只能揮拳）時，隔回合才能再出手
        const solo = actions.length <= 1;
        if (solo && lastTurnCast && !(actions.length === 1 && (has('lone') || job === 'solo'))) { lastTurnCast = false; say('你在調整呼吸（同一招不能連續施放）'); }
        else {
          if (solo && lastTurnCast && has('lone')) proc('lone');
          previous = current; current = actions.length ? actions[ai++ % actions.length] : null;
          lastTurnCast = true;
          cast(current);
          if (job === 'solo' && turn % 2 === 0 && !over()) { proc('job'); cast(current); }
          if (has('countdown') && turn % 3 === 0 && !over()) { proc('countdown'); say('〔三拍子〕再施放一次'); cast(current); }
        }
      }
      if (job === 'fortress' && !over() && me.shield >= 4) { chain = 0; depth = 0; src = 'job'; type = 'blunt'; proc('job'); hurtFoe(Math.floor(me.shield / 4), 'blunt'); }
      if (over()) break;
      chain = 0; depth = 0;
      if (def.rule === 'devour' && me.shield > 1) { const eat = Math.floor(me.shield / 2); me.shield -= eat; foe.power += Math.floor(eat / 8); say(`${def.name}吞掉 ${eat} 護盾`); }
      const m = def.pattern[step % def.pattern.length];
      say(`${def.name}：${describe(m)}`);
      foe.shield -= Math.floor(foe.shield / 2);
      if (m.shield) foe.shield += m.shield;
      if (m.grow) foe.power += m.grow;
      if (m.atk) enemyAttack(m.atk[0], m.atk[1]);
      step++;
      if (m.venom && !over()) { me.poison += m.venom; say(`你中毒 ＋${m.venom}`); }
      chain = 0; depth = 0;
      if (!over() && foe.poison > 0) {
        const p = foe.poison;
        src = 'tick';
        stats.poisonDamage += Math.min(p, foe.hp); record(p, 'poison'); say(`毒發：敵人失去 ${p} 血`);
        if (has('plague')) proc('plague');
        foe.poison -= has('plague') ? 1 : Math.ceil(foe.poison / 5);
        fire('venomtick', p);
      }
      if (!over() && me.poison > 0) {
        if (has('invert')) { proc('invert'); me.poison -= Math.ceil(me.poison / 5); src = 'invert'; say('倒轉：毒發化為治療'); b.heal(has('antibody') ? Math.ceil(me.poison / 2) : me.poison); continue; }
        if (has('antibody')) proc('antibody');
        const p = has('antibody') ? Math.ceil(me.poison / 2) : me.poison;
        me.poison -= Math.ceil(me.poison / 5); say(`毒發：你失去 ${p} 血`); loseHp(p, 'poison');
        if (has('antibody')) b.rage(1);
      }
    }
    const win = foe.hp <= 0 && me.hp > 0;
    say(win ? '勝利！' : me.hp <= 0 ? '你倒下了。' : `超過 ${TURN_CAP} 回合，撤退。`);
    Object.assign(stats, { win, turns: turn, endHp: Math.max(0, me.hp) });
    return { win, stats, log, maxFoe: def.hp };
  }

  // ---- 一局的流程（沒有期限，狀態可直接存成 JSON） ----
  function rng(seed) {
    return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const random = g => { const v = rng(g.rs)(); g.rs = g.rs + 0x6D2B79F5 | 0; return v; };
  // 前期好升、後期變難
  const xpNeed = level => Math.round(6 + 2 * (level - 1) + 0.6 * (level - 1) ** 2);
  const maxHpAt = level => BASE_HP + HP_PER_LEVEL * (level - 1);

  function newGame(seed) {
    return { v: 6, jobs: [], job: null, bestShield: 0, soloWins: 0, beaten: {}, seed, rs: seed | 0, runs: 0, level: 1, xp: 0, owned: ['slash', 'guard'], equipped: ['slash', 'guard'], weights: {},
      queue: [], pending: 0, picks: null, promise: null, defeated: [], presets: [null, null, null], seen: [],
      totals: Object.fromEntries(Object.keys(NEEDS).map(k => [k, 0])), kills: {}, feats: [], history: [], bestChain: 0, won: 0 };
  }

  const experience = s => {
    const raw = { hurt: s.lost, heal: s.healed + s.overheal, poison: s.poisonDamage, shield: s.shieldGained, combo: s.hits, rage: s.rageGained, luck: s.crits };
    return Object.fromEntries(Object.keys(TAGS).map(t => [t, { amount: raw[t], weight: Math.min(2, raw[t] / SCALE[t]) }]));
  };

  // 把多場戰鬥合併成一份摘要
  function summarize(fights) {
    const sum = { damage: Object.fromEntries(Object.keys(DAMAGE).map(k => [k, 0])), taken: { attack: 0, poison: 0, self: 0, curse: 0 }, exp: Object.fromEntries(Object.keys(TAGS).map(t => [t, { amount: 0, weight: 0 }])), chain: 0, by: {}, turns: 0, crits: 0, links: 0 };
    for (const f of fights) {
      const s = f.stats, e = experience(s);
      for (const k in DAMAGE) sum.damage[k] += s.damage[k];
      for (const k in sum.taken) sum.taken[k] += s.taken[k];
      for (const t in TAGS) { sum.exp[t].amount += e[t].amount; sum.exp[t].weight += e[t].weight / fights.length; }
      for (const id in s.by) { const to = sum.by[id] || (sum.by[id] = { n: 0, dmg: 0, shield: 0, heal: 0 }); for (const k in to) to[k] += s.by[id][k]; }
      sum.chain = Math.max(sum.chain, s.maxChain); sum.turns += s.turns; sum.crits += s.crits; sum.links += s.links;
    }
    return sum;
  }

  function absorb(g, fights) {
    const sum = summarize(fights);
    for (const t in TAGS) g.weights[t] = (g.weights[t] || 0) * 0.5 + sum.exp[t].weight;
    for (const k in DAMAGE) g.totals['d.' + k] += sum.damage[k];
    g.totals['h.self'] += sum.taken.self; g.totals['h.poison'] += sum.taken.poison;
    if (sum.taken.poison >= 10) g.weights.poison += 0.5;
    g.bestChain = Math.max(g.bestChain, sum.chain);
    for (const f of fights) for (const id in SKILLS) { const s = SKILLS[id]; if (s.rare && !g.owned.includes(id) && !g.feats.includes(id) && s.check(f.stats)) g.feats.push(id); }
    return sum;
  }

  // 職業解鎖
  function qualify(g, loadout, fights) {
    const oneAct = loadout.filter(x => SKILLS[x].type === 'act').length === 1;
    for (const f of fights) { g.bestShield = Math.max(g.bestShield, f.stats.shieldGained); if (oneAct && f.win) g.soloWins++; }
    const got = Object.keys(JOBS).filter(id => !g.jobs.includes(id) && jobProgress(g, id) >= JOBS[id].need);
    g.jobs.push(...got);
    return got;
  }

  // 同一種怪越打經驗越少；首次打倒另有獎勵
  const worth = (def, prior) => def.xp * Math.max(0.25, 1 - 0.08 * prior) + (prior === 0 ? def.xp * 2 : 0);
  function huntXp(g, enemyId, kills = PACK, dealt = 0) {
    const def = ENEMIES[enemyId], prior = g.kills[enemyId] || 0;
    let xp = 0;
    for (let i = 0; i < kills; i++) xp += worth(def, prior + i);
    return { full: Math.round(xp), partial: Math.floor(dealt * def.xp * Math.max(0.25, 1 - 0.08 * (prior + kills))) };
  }

  // 進階技能：累積達標立即取得（舊存檔讀入時也會補發）
  function grant(g) {
    const got = Object.keys(SKILLS).filter(id => SKILLS[id].adv && !g.owned.includes(id) && unlocked(g, id));
    g.owned.push(...got);
    if (g.picks && g.picks.some(p => got.includes(p.id))) g.picks = null;
    return got;
  }

  // 第一次敗給某敵人（且至少削掉牠 LESSON 比例的血）：多一次三選一
  function learn(g, enemyId, dealt) {
    if (dealt < LESSON || g.defeated.includes(enemyId)) return false;
    g.defeated.push(enemyId); g.queue.push({ kind: 'defeat', enemy: enemyId }); return true;
  }
  const dealtTo = f => Math.max(0, Math.min(1, 1 - f.log.at(-1).ehp / f.maxFoe));

  function gain(g, xp) {
    let ups = 0;
    g.xp += xp;
    while (g.level < MAX_LEVEL && g.xp >= xpNeed(g.level)) { g.xp -= xpNeed(g.level); g.level++; ups++; g.queue.push({ kind: 'level', level: g.level }); }
    if (g.level >= MAX_LEVEL) g.xp = 0;
    return ups;
  }

  function record(g, entry) { g.history.push(entry); if (g.history.length > 600) g.history.shift(); }

  const canHunt = g => !g.pending;

  // 一次狩獵的所有戰鬥；紀錄中的戰鬥種子可用來重現
  function huntFights(loadout, enemyId, maxHp, seed, job = null) {
    const fights = [];
    let hp = maxHp;
    for (let i = 0; i < PACK; i++) {
      const f = battle(loadout, enemyId, { hp, maxHp, seed: seed + i, job });
      fights.push(f);
      if (!f.win) break;
      hp = Math.min(maxHp, f.stats.endHp + Math.ceil(maxHp * REST));
    }
    return fights;
  }
  const newSeed = g => random(g) * 1e9 | 0;

  // 狩獵：連打 PACK 隻，場間回復部分血量。沒打倒的那隻按削減血量給部分經驗
  function hunt(g, enemyId) {
    if (!canHunt(g)) return null;
    const def = ENEMIES[enemyId], maxHp = maxHpAt(g.level), loadout = g.equipped.slice(), seed = newSeed(g);
    const job = g.job, fights = huntFights(loadout, enemyId, maxHp, seed, job), kills = fights.filter(f => f.win).length;
    g.runs++;
    const failed = kills < PACK, dealt = failed ? dealtTo(fights.at(-1)) : 0;
    const sum = absorb(g, fights), advs = grant(g), jobs = qualify(g, loadout, fights);
    const lesson = failed && learn(g, enemyId, dealt);
    const earned = huntXp(g, enemyId, kills, dealt);
    g.kills[enemyId] = (g.kills[enemyId] || 0) + kills;
    const titles = Object.keys(SKILLS).filter(id => { const t = SKILLS[id].title; return t && !g.owned.includes(id) && (g.kills[t.enemy] || 0) >= t.need; });
    g.owned.push(...titles);
    const partial = earned.partial, xp = earned.full + partial;
    const ups = gain(g, xp);
    g.pending = g.queue.length;
    const entry = { kind: 'hunt', job, seed, crits: sum.crits, links: sum.links, n: g.runs, enemy: enemyId, kills, loadout, turns: fights.map(f => f.stats.turns), endHp: fights.at(-1).stats.endHp, maxHp, damage: sum.damage, taken: sum.taken, by: sum.by, chain: sum.chain, level: g.level, titles, advs, xp };
    record(g, entry);
    return { fights, kills, failed, xp, partial, lesson, ups, titles, advs, jobs, summary: sum, entry };
  }

  // 首領戰：隨時可挑戰，輸了沒有懲罰。首次打倒取得戰利品技能與經驗
  function challenge(g, bossId = 'dragon') {
    if (!canHunt(g)) return null;
    const def = ENEMIES[bossId], maxHp = maxHpAt(g.level), loadout = g.equipped.slice(), job = g.job;
    const seed = newSeed(g), f = battle(loadout, bossId, { hp: maxHp, maxHp, seed, job });
    g.runs++;
    const sum = absorb(g, [f]), advs = grant(g), jobs = qualify(g, loadout, [f]);
    const lesson = !f.win && learn(g, bossId, dealtTo(f));
    let xp = 0, ups = 0;
    const rewards = [];
    if (f.win) {
      if (!g.beaten[bossId]) {
        xp = 60;
        if (def.loot) { g.owned.push(def.loot); rewards.push(def.loot); }
      }
      g.beaten[bossId] = (g.beaten[bossId] || 0) + 1;
      if (bossId === 'dragon') g.won++;
      ups = gain(g, xp);
    }
    g.pending = g.queue.length;
    const entry = { kind: 'boss', job, seed, crits: sum.crits, links: sum.links, n: g.runs, enemy: bossId, win: f.win, loadout, turns: [f.stats.turns], endHp: f.stats.endHp, maxHp, bossLeft: Math.max(0, f.log.at(-1).ehp), damage: sum.damage, taken: sum.taken, by: sum.by, chain: sum.chain, level: g.level, titles: [], advs };
    record(g, entry);
    return { fights: [f], lesson, advs, jobs, rewards, xp, ups, summary: sum, entry };
  }

  const unlocked = (g, id) => !SKILLS[id].adv || g.totals[SKILLS[id].adv.key] >= SKILLS[id].adv.amount;

  function pickWeighted(items, weight, R) {
    let r = R() * items.reduce((a, x) => a + weight(x), 0);
    for (const x of items) if ((r -= weight(x)) <= 0) return x;
    return items.at(-1);
  }

  // 三選一：兩格依經歷、一格隨機；有未領的壯舉時，稀有技能取代一格
  function offer(g) {
    if (!g.pending) return null;
    if (g.picks) return g.picks;
    const picks = [], R = () => random(g);
    const left = () => Object.keys(SKILLS).filter(id => { const s = SKILLS[id]; return !s.rare && !s.title && !s.adv && !s.boss && !g.owned.includes(id) && !picks.some(p => p.id === id); });
    if (g.promise && !g.owned.includes(g.promise.id)) picks.push({ id: g.promise.id, why: 'combo', from: g.promise.from });
    const feats = g.feats.filter(id => !g.owned.includes(id));
    if (feats.length) picks.push({ id: feats[R() * feats.length | 0], why: 'feat' });
    const score = id => SKILLS[id].tags.reduce((a, t) => a + (g.weights[t] || 0) ** 2, 0);
    while (picks.length < 2) {
      const pool = left().filter(id => score(id) > 0.04);
      if (!pool.length) break;
      const id = pickWeighted(pool, score, R);
      const tag = SKILLS[id].tags.reduce((a, t) => (g.weights[t] || 0) > (g.weights[a] || 0) ? t : a);
      picks.push({ id, why: 'exp', tag });
    }
    while (picks.length < 3 && left().length) { const pool = left(); picks.push({ id: pool[R() * pool.length | 0], why: 'random' }); }
    return g.picks = picks;
  }

  function take(g, id) {
    const picks = offer(g);
    if (!picks || (id && !picks.some(p => p.id === id))) return false;
    record(g, { kind: 'pick', source: g.queue.shift(), options: picks, chosen: id || null });
    if (picks.some(p => p.why === 'combo')) g.promise = null;
    if (id) {
      g.owned.push(id); g.feats = g.feats.filter(x => x !== id);
      if (g.equipped.length < SLOTS) g.equipped.push(id);
      if (SKILLS[id].leads) g.promise = { id: SKILLS[id].leads, from: id };
    }
    g.pending = g.queue.length; g.picks = null;
    return true;
  }

  // ---- 可貼給開發者的紀錄（含戰鬥種子，可重現） ----
  function exportText(g) {
    const nm = id => id === 'punch' ? '揮拳' : id === 'tick' ? '敵毒發' : id === 'job' ? '職業效果' : SKILLS[id].name, WHY = { exp: '經', random: '隨', feat: '壯', adv: '進', combo: '配' };
    const dmg = d => Object.entries(DAMAGE).filter(([k]) => d[k]).map(([k, v]) => v + d[k]).join(' ') || '無';
    const skills = e => e.loadout.map(id => { const x = e.by[id] || { n: 0, dmg: 0, shield: 0, heal: 0 }; return `${nm(id)}${x.n}次${x.dmg ? `/傷${x.dmg}` : ''}${x.shield ? `/盾${x.shield}` : ''}${x.heal ? `/回${x.heal}` : ''}`; }).join(' ');
    const lines = [`【經歷成技紀錄 SG-6】種子 ${g.seed}`, `出征 ${g.runs} 次・Lv${g.level}・首領擊敗 ${Object.entries(g.beaten).map(([k, v]) => `${ENEMIES[k].name}${v}`).join('、') || '無'}・已解鎖職業 ${g.jobs.map(x => JOBS[x].name).join('、') || '無'}・最長連鎖 ${g.bestChain}`];
    for (let i = 0; i < g.history.length; i++) {
      const e = g.history[i];
      if (e.kind === 'pick') { lines.push(`  ${e.source.kind === 'level' ? `升級 Lv${e.source.level}` : `敗給${ENEMIES[e.source.enemy].name}的領悟`}：${e.options.map(p => `[${WHY[p.why]}]${nm(p.id)}`).join(' / ')} → ${e.chosen ? nm(e.chosen) : '不拿'}`); continue; }
      lines.push(`#${e.n} ${ENEMIES[e.enemy].name}${e.kind === 'boss' ? (e.win ? ' 勝' : ` 敗（剩 ${e.bossLeft}）`) : ` ${e.kills}/${PACK}`}｜戰種 ${e.seed}${e.job ? `｜職業 ${JOBS[e.job].name}` : ''}｜配置 ${e.loadout.map(nm).join('>')}｜回合 ${e.turns.join(',')}｜剩血 ${e.endHp}/${e.maxHp}｜傷害 ${dmg(e.damage)}｜失血 攻${e.taken.attack} 毒${e.taken.poison} 自${e.taken.self}${e.taken.curse ? ` 反${e.taken.curse}` : ''}｜暴擊 ${e.crits}｜接續 ${e.links}｜技能 ${skills(e)}${e.titles.length ? `｜稱號技 ${e.titles.map(nm).join('、')}` : ''}${(e.advs || []).length ? `｜進階技 ${e.advs.map(nm).join('、')}` : ''}`);
    }
    lines.push(`目前職業：${g.job ? JOBS[g.job].name : '無'}`, `目前裝備：${g.equipped.map(nm).join('>')}`, `持有：${g.owned.map(nm).join('、')}`);
    return lines.join('\n');
  }

  const api = { JOBS, jobProgress, huntXp, linkState, profile, huntFights, grant, LESSON, SLOTS, MAX_LEVEL, PACK, REST, TAGS, DAMAGE, NEEDS, SKILLS, AREAS, ENEMIES, WANT_TEXT, provides, missing, describe, battle, experience, newGame, hunt, challenge, canHunt, offer, take, unlocked, xpNeed, maxHpAt, exportText, rng };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
