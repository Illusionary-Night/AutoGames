// 經歷技能肉鴿：規則引擎（遊戲畫面與模擬器共用）
(function (root) {
  const MAX_HP = 50, SLOTS = 5, LIVES = 3, TURN_CAP = 30, CHAIN_CAP = 40;
  const TAGS = { hurt: '受傷', heal: '治療', poison: '毒', shield: '護盾', combo: '連擊', rage: '怒氣' };
  // 一場戰鬥中累積到這個量，該標籤的經歷權重為 1
  const SCALE = { hurt: 20, heal: 15, poison: 15, shield: 25, combo: 8, rage: 4 };

  const DAMAGE = { slash: '斬', blunt: '鈍', blood: '血', poison: '毒', counter: '反擊', holy: '聖' };
  // 會造成傷害的技能所屬的傷害類型
  const SKILL_DAMAGE = { slash: 'slash', flurry: 'slash', venom: 'slash', followup: 'slash', heavy: 'blunt', bash: 'blunt', burst: 'blunt',
    sacrifice: 'blood', catalyze: 'poison', thorns: 'counter', recoil: 'counter', overflow: 'holy', toxicburst: 'poison', bloodrite: 'blood' };

  // 招式依裝備順序輪流施放；被動在指定時機觸發
  const act = (name, tags, text, run) => ({ type: 'act', name, tags, text, run });
  const pas = (name, tags, text, on, run) => ({ type: 'pas', name, tags, text, on, run });
  const SKILLS = {
    slash: act('斬擊', ['combo'], '造成 6 傷害。', b => b.hit(6)),
    flurry: act('三連刺', ['combo'], '攻擊 3 次，每次 3 傷害。', b => { for (let i = 0; i < 3; i++) b.hit(3); }),
    heavy: act('蓄力重擊', ['hurt'], '自己失去 3 血，造成 15 傷害。', b => { b.selfHurt(3); b.hit(15); }),
    guard: act('架盾', ['shield'], '獲得 8 護盾。', b => b.shield(8)),
    bash: act('盾擊', ['shield'], '造成等同目前護盾的傷害（至少 3）。', b => b.hit(Math.max(3, b.me.shield))),
    venom: act('毒刃', ['poison', 'combo'], '造成 3 傷害，上 4 層毒。', b => { b.hit(3); b.poison(4); }),
    mend: act('治癒', ['heal'], '回復 8 血。', b => b.heal(8)),
    sacrifice: act('血祭斬', ['hurt'], '自己失去 6 血，造成 13 傷害，得 1 怒氣。', b => { b.selfHurt(6); b.hit(13); b.rage(1); }),
    burst: act('怒爆', ['rage'], '耗盡怒氣，造成 4 ＋ 怒氣×4 傷害。', b => { const r = b.me.rage; b.me.rage = 0; b.hit(4 + r * 4); }),
    catalyze: act('催毒', ['poison'], '造成等同敵人毒層數的傷害（至少 2）。', b => b.hit(Math.max(2, b.foe.poison))),

    blooddebt: pas('血債', ['hurt', 'rage'], '失去血量時，得 1 怒氣。', 'hurt', b => b.rage(1)),
    regrow: pas('回春', ['rage', 'heal'], '得到怒氣時，回復 2 血。', 'rage', b => b.heal(2)),
    overflow: pas('溢流', ['heal'], '治療超出血量上限時，超出的量轉為傷害。', 'overheal', (b, n) => b.damage(n)),
    thorns: pas('荊棘', ['hurt'], '失去血量時，造成 3 傷害。', 'hurt', b => b.damage(3)),
    toxicskin: pas('毒膚', ['hurt', 'poison'], '失去血量時，上 2 層毒。', 'hurt', b => b.poison(2)),
    followup: pas('追擊', ['combo'], '每攻擊命中 3 次，追加 7 傷害。', 'hit', b => { if (b.hits % 3 === 0) b.damage(7); }),
    coating: pas('淬毒', ['poison', 'combo'], '攻擊命中時，上 1 層毒。', 'hit', b => b.poison(1)),
    wall: pas('壁壘', ['shield'], '每回合開始，獲得 3 護盾。', 'turn', b => b.shield(3)),
    ward: pas('護心', ['shield', 'heal'], '獲得護盾時，回復 2 血。', 'shield', b => b.heal(2)),
    recoil: pas('反震', ['shield'], '護盾擋下傷害時，把擋下的量打回去。', 'block', (b, n) => b.damage(n)),
    warcry: pas('戰意', ['combo', 'rage'], '每攻擊命中 2 次，得 1 怒氣。', 'hit', b => { if (b.hits % 2 === 0) b.rage(1); }),
    laststand: pas('背水', ['hurt'], '血量低於一半時，每次攻擊 ＋4 傷害。', null, null),
    leech: pas('吸血', ['heal', 'combo'], '攻擊命中時，回復 2 血。', 'hit', b => b.heal(2)),
    ragewall: pas('怒盾', ['rage', 'shield'], '得到怒氣時，獲得 3 護盾。', 'rage', b => b.shield(3)),
  };

  // 稀有技能：只有達成壯舉才會出現
  const rare = (skill, feat, check) => ({ ...skill, rare: true, feat, check });
  Object.assign(SKILLS, {
    undying: rare(pas('不滅', ['hurt', 'rage'], '每場一次，致命傷時保留 1 血並得 5 怒氣。', null, null), '以 8 血以下獲勝', s => s.win && s.endHp <= 8),
    saint: rare(pas('溢流聖者', ['heal', 'shield'], '治療超出上限時，超出的量也轉為護盾。', 'overheal', (b, n) => b.shield(n)), '單場溢出治療達 20', s => s.overheal >= 20),
    plague: rare(pas('瘟疫', ['poison'], '敵人的毒不再每回合減少。', null, null), '讓敵人累積 14 層毒', s => s.maxPoison >= 14),
    untouched: rare(pas('無瑕', ['combo'], '血量全滿時，每次攻擊再追加一半傷害。', null, null), '不損失任何血量獲勝', s => s.win && s.lost === 0),
  });

  // 進階技能：整局累積的傷害或承傷達標後，進入經歷欄位且很容易抽到
  const advanced = (skill, key, amount) => ({ ...skill, adv: { key, amount } });
  const NEEDS = { ...Object.fromEntries(Object.entries(DAMAGE).map(([k, v]) => ['d.' + k, `${v}傷害`])), 'h.self': '自損血量', 'h.poison': '承受毒傷' };
  Object.assign(SKILLS, {
    swordflow: advanced(pas('劍勢', ['combo'], '你的斬傷害每次 ＋2。', null, null), 'd.slash', 190),
    crusher: advanced(pas('碎甲', ['shield'], '你的鈍傷害無視敵人護盾，並打掉等量護盾。', null, null), 'd.blunt', 65),
    riposte: advanced(pas('反擊大師', ['hurt', 'shield'], '你的反擊傷害每次 ＋3。', null, null), 'd.counter', 50),
    toxicburst: advanced(pas('毒爆', ['poison', 'combo'], '攻擊命中時，若敵人有 8 層以上的毒，追加 4 毒傷害。', 'hit', b => { if (b.foe.poison >= 8) b.damage(4); }), 'd.poison', 90),
    radiance: advanced(pas('聖光', ['heal'], '你的聖傷害提高一半。', null, null), 'd.holy', 12),
    bloodrite: advanced(pas('血儀', ['hurt', 'rage'], '自己讓自己失血時，對敵造成兩倍的血傷害。', 'selfhurt', (b, n) => b.damage(n * 2)), 'h.self', 30),
    antibody: advanced(pas('抗毒體質', ['poison', 'heal'], '你受到的毒傷減半，毒發時得 1 怒氣。', null, null), 'h.poison', 28),
  });

  // pattern 依序循環。atk:[傷害, 次數]、shield、venom（讓玩家中毒）、grow（之後攻擊變強）
  const ENEMIES = [
    { name: '史萊姆', hp: 30, note: '單純的攻擊。', pattern: [{ atk: [4, 1] }] },
    { name: '野狼', hp: 42, note: '每次咬兩下。', pattern: [{ atk: [3, 2] }] },
    { name: '石像', hp: 55, note: '隔一回合才出手，但很痛。', pattern: [{ wait: true }, { atk: [15, 1] }] },
    { name: '毒蛙', hp: 62, note: '攻擊附帶毒，毒無視護盾。', pattern: [{ atk: [4, 1], venom: 2 }, { atk: [6, 1] }] },
    { name: '盾衛', hp: 65, note: '會替自己架盾。', pattern: [{ shield: 10 }, { atk: [10, 1] }, { atk: [8, 1] }] },
    { name: '瘟醫', hp: 80, note: '在牠面前，你的治療減半。', healHalf: true, pattern: [{ atk: [7, 1] }, { atk: [3, 3] }, { venom: 3 }] },
    { name: '狂徒', hp: 90, note: '每輪過後攻擊都更強，拖不得。', pattern: [{ atk: [6, 1] }, { atk: [4, 2] }, { grow: 3 }] },
    { name: '古龍（首領）', hp: 130, note: '連爪、蓄力、吐息、鱗甲。', pattern: [{ atk: [4, 3] }, { wait: true }, { atk: [22, 1] }, { shield: 14, atk: [6, 1] }] },
  ];

  const describe = m => [m.wait && '蓄力（不行動）', m.shield && `架盾 ${m.shield}`, m.atk && `攻擊 ${m.atk[0]}${m.atk[1] > 1 ? '×' + m.atk[1] : ''}`, m.venom && `上毒 ${m.venom}`, m.grow && `攻擊力 ＋${m.grow}`].filter(Boolean).join('、');

  // 戰鬥是完全確定的：相同裝備順序與敵人，結果一定相同
  function battle(loadout, enemyIndex) {
    const def = ENEMIES[enemyIndex];
    const me = { hp: MAX_HP, shield: 0, poison: 0, rage: 0 };
    const foe = { hp: def.hp, max: def.hp, shield: 0, poison: 0, power: 0 };
    const stats = { damage: Object.fromEntries(Object.keys(DAMAGE).map(k => [k, 0])), taken: { attack: 0, poison: 0, self: 0 }, finisher: null, lost: 0, healed: 0, overheal: 0, poisonDamage: 0, shieldGained: 0, rageGained: 0, hits: 0, maxPoison: 0, maxChain: 0, broke: false };
    const log = [];
    const has = id => loadout.includes(id);
    const actions = loadout.filter(id => SKILLS[id].type === 'act');
    let depth = 0, chain = 0, revived = false, type = 'blunt';
    const over = () => me.hp <= 0 || foe.hp <= 0;
    const say = text => { if (log.length < 600) log.push({ text, depth, hp: Math.max(0, me.hp), shield: me.shield, poison: me.poison, rage: me.rage, ehp: Math.max(0, foe.hp), eshield: foe.shield, epoison: foe.poison }); };

    function fire(event, n) {
      for (const id of loadout) {
        const s = SKILLS[id];
        if (s.on !== event || over()) continue;
        if (chain >= CHAIN_CAP) { if (!stats.broke) { stats.broke = true; say('連鎖達到上限：突破！'); } return; }
        chain++; stats.maxChain = Math.max(stats.maxChain, chain);
        depth++; const prev = type; type = SKILL_DAMAGE[id] || type; say(`〔${s.name}〕觸發`); s.run(b, n); type = prev; depth--;
      }
    }
    function loseHp(n, from) {
      if (n <= 0 || me.hp <= 0) return;
      me.hp -= n; stats.lost += n; stats.taken[from] += n;
      if (me.hp <= 0 && has('undying') && !revived) { revived = true; me.hp = 1; say('〔不滅〕撐住了最後 1 血'); b.rage(5); }
      if (me.hp > 0 && from === 'self') fire('selfhurt', n);
      if (me.hp > 0) fire('hurt', n);
    }
    // 記錄實際扣掉的血量與傷害類型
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
    const b = {
      me, foe,
      get hits() { return stats.hits; },
      // 招式攻擊：會觸發命中類被動
      hit(n) {
        if (over()) return;
        if (has('laststand') && me.hp * 2 < MAX_HP) n += 4;
        if (has('untouched') && me.hp === MAX_HP) n += Math.ceil(n / 2);
        stats.hits++; hurtFoe(n, type); fire('hit', n);
      },
      // 被動造成的傷害：不算命中
      damage(n) { if (n > 0 && !over()) hurtFoe(n, type); },
      selfHurt(n) { say(`自己失去 ${n} 血`); loseHp(n, 'self'); },
      heal(n) {
        if (over()) return;
        if (def.healHalf) n = Math.floor(n / 2);
        const real = Math.min(n, MAX_HP - me.hp), extra = n - real;
        me.hp += real; stats.healed += real; stats.overheal += extra;
        say(`回復 ${real} 血${extra ? `，溢出 ${extra}` : ''}`);
        if (extra > 0) fire('overheal', extra);
      },
      shield(n) { if (over() || n <= 0) return; me.shield += n; stats.shieldGained += n; say(`獲得 ${n} 護盾`); fire('shield', n); },
      poison(n) { if (over()) return; foe.poison += n; stats.maxPoison = Math.max(stats.maxPoison, foe.poison); say(`敵人中毒 ＋${n}（共 ${foe.poison}）`); },
      rage(n) { if (over()) return; me.rage += n; stats.rageGained += n; say(`怒氣 ＋${n}（共 ${me.rage}）`); fire('rage', n); },
    };

    let turn = 0, step = 0;
    while (!over() && turn < TURN_CAP) {
      turn++; chain = 0; depth = 0;
      say(`── 第 ${turn} 回合 ──`);
      fire('turn');
      if (!over()) {
        const id = actions.length ? actions[(turn - 1) % actions.length] : null;
        say(`你使出〔${id ? SKILLS[id].name : '揮拳'}〕`);
        type = SKILL_DAMAGE[id] || 'blunt';
        if (id) SKILLS[id].run(b); else b.hit(2);
      }
      if (over()) break;
      chain = 0; depth = 0;
      const m = def.pattern[step++ % def.pattern.length];
      say(`${def.name}：${describe(m)}`);
      if (m.shield) foe.shield += m.shield;
      if (m.grow) foe.power += m.grow;
      if (m.atk) for (let i = 0; i < m.atk[1] && !over(); i++) {
        const n = m.atk[0] + foe.power, blocked = Math.min(me.shield, n);
        me.shield -= blocked;
        say(`你受到 ${n - blocked} 傷害${blocked ? `（護盾擋下 ${blocked}）` : ''}`);
        if (blocked) fire('block', blocked);
        loseHp(n - blocked, 'attack');
      }
      if (m.venom && !over()) { me.poison += m.venom; say(`你中毒 ＋${m.venom}`); }
      chain = 0; depth = 0;
      if (!over() && foe.poison > 0) { stats.poisonDamage += Math.min(foe.poison, foe.hp); record(foe.poison, 'poison'); say(`毒發：敵人失去 ${foe.poison} 血`); if (!has('plague')) foe.poison--; }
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

  // 本場經歷：各標籤 0～2
  function experience(s) {
    const raw = { hurt: s.lost, heal: s.healed + s.overheal, poison: s.poisonDamage, shield: s.shieldGained, combo: s.hits, rage: s.rageGained };
    return Object.fromEntries(Object.keys(TAGS).map(t => [t, { amount: raw[t], weight: Math.min(2, raw[t] / SCALE[t]) }]));
  }
  // 舊經歷減半後加上新經歷，近期打法影響較大
  const accumulate = (old, exp) => Object.fromEntries(Object.keys(TAGS).map(t => [t, (old[t] || 0) * 0.5 + exp[t].weight]));

  const NEW_TOTALS = () => Object.fromEntries(Object.keys(NEEDS).map(k => [k, 0]));
  // 整局累積：各類傷害，以及自損與承受的毒傷
  function addTotals(totals, s) {
    const out = { ...totals };
    for (const k in DAMAGE) out['d.' + k] += s.damage[k];
    out['h.self'] += s.taken.self; out['h.poison'] += s.taken.poison;
    return out;
  }
  const unlocked = (id, totals) => !SKILLS[id].adv || totals[SKILLS[id].adv.key] >= SKILLS[id].adv.amount;

  function pickWeighted(items, weight, R) {
    const total = items.reduce((a, x) => a + weight(x), 0);
    let r = R() * total;
    for (const x of items) if ((r -= weight(x)) <= 0) return x;
    return items[items.length - 1];
  }

  // 三選一：兩格依經歷權重、一格隨機；達成壯舉時，稀有技能取代第一格。已解鎖的進階技能只出現在經歷欄位
  function offer(owned, weights, stats, R, totals) {
    const picks = [];
    const left = () => Object.keys(SKILLS).filter(id => !SKILLS[id].rare && unlocked(id, totals) && !owned.includes(id) && !picks.some(p => p.id === id));
    const feats = Object.keys(SKILLS).filter(id => SKILLS[id].rare && !owned.includes(id) && SKILLS[id].check(stats));
    if (feats.length) { const id = feats[R() * feats.length | 0]; picks.push({ id, why: 'feat', note: SKILLS[id].feat }); }
    const score = id => SKILLS[id].tags.reduce((a, t) => a + (weights[t] || 0) ** 2, 0) + (SKILLS[id].adv ? 4 : 0);
    while (picks.length < 2) {
      const pool = left().filter(id => score(id) > 0.04);
      if (!pool.length) break;
      const id = pickWeighted(pool, score, R);
      const tag = SKILLS[id].tags.reduce((a, t) => (weights[t] || 0) > (weights[a] || 0) ? t : a);
      picks.push(SKILLS[id].adv ? { id, why: 'adv' } : { id, why: 'exp', tag });
    }
    const basic = () => left().filter(id => !SKILLS[id].adv);
    while (picks.length < 3 && basic().length) { const pool = basic(); picks.push({ id: pool[R() * pool.length | 0], why: 'random' }); }
    return picks;
  }

  function rng(seed) {
    return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  const START = ['slash', 'guard'];
  const api = { DAMAGE, SKILL_DAMAGE, NEEDS, NEW_TOTALS, addTotals, unlocked, MAX_HP, SLOTS, LIVES, TAGS, SKILLS, ENEMIES, START, describe, battle, experience, accumulate, offer, rng };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
