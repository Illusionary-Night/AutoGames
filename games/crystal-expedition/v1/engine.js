// 結界之內：規則與資料（遊戲畫面與模擬共用）
// 加一個物種 = 在 SPECIES、ITEMS、ENCOUNTERS 加資料，規則不用改
(function (root) {
  const DEPTH = 5, GOAL = 10, PIN_COST = 2, PIN_BONUS = 3, FLEE_COST = 3;

  const RACES = {
    elf: { name: '精靈', desc: '與元靈親近，感知敏銳。', sp: 15, bag: 5, stat: { 身手: 1, 感知: 2, 意志: 1 } },
    sena: { name: '瑟納利恩', desc: '離島來的貓首族人，身手好，慣於背漁獲。', sp: 15, bag: 6, stat: { 身手: 2, 感知: 1, 意志: 1 } },
  };

  // value 帶出結界後的研究值；load 出結界時要付的靈子；tag 用掉時能做什麼
  const ITEMS = {
    fruit: { name: '思泉果', value: 2, load: 1, tag: '食', eat: 4 },
    grass: { name: '綠茸葉', value: 2, load: 1, tag: '催眠' },
    tail: { name: '鼯的殘靈毛', value: 4, load: 2, tag: '誘餌' },
    scale: { name: '夢鱗粉', value: 4, load: 2, tag: '安撫' },
    horn: { name: '獨角', value: 6, load: 2, tag: '銳器' },
    gem: { name: '無主晶骸', value: 8, load: 4, tag: '靈', eat: 6 },
    feather: { name: '隼晶羽', value: 10, load: 3, tag: '隱匿' },
  };

  const SPECIES = {
    sea: { name: '綠茸海', notes: ['無風卻緩緩擺動的長葉，帶微弱催眠。', '在上面停留越久越睡得沉，最後被推向地洞。', '葉片擺動的方向聽獨角兔的指示。'] },
    tree: { name: '思泉', notes: ['結果期把木晶核存的靈子灌進果實。', '果實喚起塵封的記憶。', '樹冠常是躍隱鼯的棲所。'] },
    squirrel: { name: '躍隱鼯', notes: ['看到的是牠半秒到一秒前的位置。', '殘像是排出的記憶靈子，抓得到手感、抓不到本體。', '掉進綠茸海會睡著。'] },
    butterfly: { name: '夢粉蝶', notes: ['鱗粉使人感到滿足幸福。', '鱗粉帶慢性微毒。', '會避開有躍隱鼯的樹。'] },
    rabbit: { name: '獨角兔', notes: ['兇殘，會從暗處一擊貫穿。', '守在壺形地洞等綠茸海送來熟睡的獵物。', '高速時左右晃動，難以瞄準。'] },
    falcon: { name: '幽風隼', notes: ['你越注意牠，牠越清楚你在哪。', '獵物會把牠看成一團雲或一陣風。', '不靠視覺，鎖定的是意識本身。'] },
    lingjing: { name: '靈晶', notes: ['身上有晶骸寶石，同出一株母樹。', '獵獨角兔為食。', '離開結界就會急速衰老。'] },
    lurker: { name: '心靈潛伏者', notes: ['趁心神動盪時低語。', '以契約換取供養。', '簽了約的人格會忘記簽約這回事。'] },
  };

  // 結果：sp 靈子增減；item 取得；note [物種, 第幾條]
  const ENCOUNTERS = {
    meadow: { tier: 1, who: ['sea'], trace: '前方的草在沒有風的地方起伏。',
      text: '一整片及踝的長葉鋪到遠處，緩緩擺動。眼皮有點重。', options: [
        { label: '快步穿過去', stat: '意志', target: 6, ok: { text: '你一口氣走了過去。', note: ['sea', 0] }, fail: { sp: -3, text: '你不知不覺坐下，驚醒時腳邊就是一個黑洞。', note: ['sea', 1] } },
        { label: '蹲下割幾片葉子', stat: '意志', target: 8, ok: { item: 'grass', text: '趁清醒割下幾片，趕緊起身。', note: ['sea', 0] }, fail: { sp: -4, text: '手一鬆就睡著了。醒來半個身子已滑進土坑。', note: ['sea', 1] } },
        { label: '沿邊緣繞遠路', result: { sp: -1, text: '繞路耗了些體力。' } },
      ] },
    grove: { tier: 1, who: ['tree'], trace: '遠處有淡藍的光點掛在高處，聞起來像舊書頁。',
      text: '銀灰樹皮的大樹，星形葉間掛著藍寶石般的果實。', options: [
        { label: '爬上去摘果子', stat: '身手', target: 6, pin: false, ok: { item: 'fruit', text: '摘到一顆熟透的果子。', note: ['tree', 0] }, fail: { sp: -2, text: '枝間有影子竄過，你一分神就摔了下來。', note: ['tree', 2] } },
        { label: '聞著香氣靜坐回想', result: { sp: 2, text: '一段忘掉的往事浮上來，心神安定了。', note: ['tree', 1] } },
      ] },
    glide: { tier: 1, who: ['squirrel'], trace: '樹冠間有東西滑過，身後拖著一串影子。',
      text: '一隻小獸停在低枝上。你盯著牠，牠的輪廓像重曝的底片。', options: [
        { label: '朝牠撲過去', stat: '身手', target: 9, pin: true, ok: { item: 'tail', text: '指間抓住了一撮帶靈子的毛。', note: ['squirrel', 0] }, fail: { sp: -2, text: '你抓到一團消散的靈子，重重撞上樹幹。', note: ['squirrel', 1] } },
        { label: '不看影子，聽落枝聲再出手', stat: '感知', target: 8, pin: true, ok: { item: 'tail', text: '你朝影子前方伸手，正好撈到牠的尾巴。', note: ['squirrel', 0] }, fail: { text: '聲音停了，牠早已不在。', note: ['squirrel', 1] } },
        { label: '不打擾，走開', result: { text: '影子一節節淡去。' } },
      ] },
    flutter: { tier: 1, who: ['butterfly'], trace: '空氣裡有細細的亮粉，讓人莫名心情很好。',
      text: '一群湛藍翅膀的蝶繞著花打轉。你覺得就算停在這裡也很好。', options: [
        { label: '掩住口鼻收集鱗粉', stat: '意志', target: 7, ok: { item: 'scale', text: '你裝了一小撮，立刻退開。', note: ['butterfly', 0] }, fail: { sp: -3, text: '你笑著站了很久。回神時胸口發悶。', note: ['butterfly', 1] } },
        { label: '閉氣跑過', result: { sp: -1, text: '跑出蝶群時肺像要燒起來。', note: ['butterfly', 0] } },
        { label: '朝蝶群丟出誘餌', need: '誘餌', result: { item: 'scale', sp: 1, text: '蝶群紛紛避開那團殘像，落下一地鱗粉任你撿。', note: ['butterfly', 2] } },
      ] },
    burrow: { tier: 2, who: ['rabbit', 'sea'], trace: '草浪全朝同一個地方倒，旁邊堆著小土丘。',
      text: '長葉底下藏著洞口，深處有兩點紅光。', options: [
        { label: '下洞取那支掉落的角', stat: '身手', target: 9, pin: true, ok: { item: 'horn', text: '在紅眼撲來前你已抓著角爬出洞。', note: ['rabbit', 1] }, fail: { sp: -6, text: '暗處彈出的尖角貫穿你的側腹。', note: ['rabbit', 0] } },
        { label: '把催眠葉揉碎撒進洞', need: '催眠', result: { item: 'horn', text: '洞裡的呼吸變沉，你從容取走角。', note: ['sea', 2] } },
        { label: '遠遠繞開草浪', result: { sp: -2, text: '你花了很久繞過整片倒伏的草。', note: ['sea', 2] } },
      ] },
    fallen: { tier: 2, who: ['squirrel', 'sea'], trace: '樹冠的影子一路延伸到起伏的草地上方。',
      text: '一隻拖著影子的小獸正要滑過起伏的草地上空。', options: [
        { label: '擲石逼牠落進草裡', stat: '感知', target: 8, ok: { item: 'tail', text: '牠掉進草裡就睡著了，你撿起一撮毛。', note: ['squirrel', 2] }, fail: { sp: -2, text: '石子穿過殘像。', note: ['squirrel', 0] } },
        { label: '直接走進草裡等牠失手', stat: '意志', target: 9, ok: { item: 'tail', text: '牠終於失足，你搶在睡意前撿到。', note: ['squirrel', 2] }, fail: { sp: -5, text: '先睡著的是你。', note: ['sea', 1] } },
        { label: '放過牠', result: { sp: -1, text: '你貼著草地邊緣走。' } },
      ] },
    orchard: { tier: 2, who: ['tree', 'butterfly'], trace: '舊書頁的香氣裡混著亮粉。',
      text: '結著藍果的大樹上停滿藍翅的蝶，果實就在蝶群中央。', options: [
        { label: '伸手進蝶群摘果', stat: '意志', target: 9, ok: { item: 'fruit', text: '你忍住傻笑，摘了果子退出來。', note: ['tree', 0] }, fail: { sp: -4, text: '你抱著樹幹發了很久的呆。', note: ['butterfly', 1] } },
        { label: '用誘餌嚇走蝶群', need: '誘餌', result: { item: 'fruit', sp: 2, text: '蝶群散開，樹下乾乾淨淨。', note: ['butterfly', 2] } },
        { label: '讓自己沉浸一會兒', result: { sp: 3, item: 'scale', text: '很舒服。起身時衣服上沾滿鱗粉，但你說不出自己待了多久。', note: ['butterfly', 1], slow: 2 } },
      ] },
    patrol: { tier: 2, who: ['lingjing'], trace: '有腳步聲，枝葉間一閃一閃的反光。',
      text: '一名額上嵌著寶石的獵人攔住去路，打量你這個外來者。', options: [
        { label: '說明自己只是來做研究', stat: '意志', target: 8, ok: { item: 'fruit', text: '對方看了你很久，丟給你一顆果子，指了指出口方向。', note: ['lingjing', 0] }, fail: { sp: -5, text: '寶石亮起，一記靈魂衝擊讓你跪倒。', note: ['lingjing', 0] } },
        { label: '獻上獨角', need: '銳器', result: { item: 'gem', text: '獵人收下角，回贈一塊無主的晶骸。', note: ['lingjing', 1] } },
        { label: '躲進樹影', stat: '感知', target: 7, ok: { text: '反光漸漸遠去。', note: ['lingjing', 1] }, fail: { sp: -4, text: '一支晶矢釘在你肩上。' } },
      ] },
    whisper: { tier: 2, who: ['lurker'], trace: '四下無聲，你卻聽見有人叫你的名字。',
      text: '一個很像你自己的聲音說：累了吧？答應我一件小事，我讓你撐下去。', options: [
        { label: '堅定拒絕', stat: '意志', target: 7, ok: { text: '聲音嘆了口氣，沒了。', note: ['lurker', 0] }, fail: { sp: -4, text: '你拒絕了，但那些話在腦裡轉了很久。', note: ['lurker', 0] } },
        { label: '簽下契約', result: { sp: 6, curse: 1, text: '身體輕了起來。你不太記得剛才答應了什麼。', note: ['lurker', 1] } },
        { label: '用鱗粉讓心神安定', need: '安撫', result: { sp: 2, text: '心裡沒有縫隙，聲音找不到地方鑽。', note: ['lurker', 0] } },
      ] },
    sky: { tier: 3, who: ['falcon'], trace: '一陣風、一團雲。好像沒什麼值得注意的。',
      text: '你總覺得頭頂有什麼。越想看清楚，越覺得「那裡什麼都沒有」。', options: [
        { label: '抬頭盯住那團雲', stat: '感知', target: 10, pin: true, ok: { item: 'feather', text: '雲有爪子。你搶在俯衝時扯下一根晶羽。', note: ['falcon', 1] }, fail: { sp: -8, text: '你移開視線的瞬間，利爪已經扣進肩膀。', note: ['falcon', 0] } },
        { label: '低頭，完全不去想', stat: '意志', target: 7, ok: { text: '你數著自己的腳步走過。什麼也沒發生。', note: ['falcon', 0] }, fail: { sp: -6, text: '「別想」本身就是在想。', note: ['falcon', 2] } },
        { label: '放出誘餌', need: '誘餌', result: { sp: -1, text: '殘像飄了出去，那陣風毫不理會，仍朝你壓下來；你勉強滾開。', note: ['falcon', 2] } },
        { label: '用鱗粉讓意識散開', need: '安撫', result: { item: 'feather', text: '你恍惚得什麼都不在意。牠找不到你，掠過時落下一根羽毛。', note: ['falcon', 2] } },
      ] },
    hunt: { tier: 3, who: ['rabbit', 'falcon'], trace: '一隻兔子不停抬頭看天，又低下頭。',
      text: '一隻長角的兔子對著空無一物的天空戒備，渾身繃緊。', options: [
        { label: '等天上那位動手，撿現成的', stat: '意志', target: 7, ok: { item: 'horn', text: '兔子突然放鬆，下一瞬就被提上高空，角掉在你面前。', note: ['falcon', 1] }, fail: { sp: -6, text: '你也忍不住抬頭看了。', note: ['falcon', 0] } },
        { label: '趁兔子分心偷襲', stat: '身手', target: 8, pin: true, ok: { item: 'horn', text: '牠顧著天空，沒顧到你。', note: ['rabbit', 2] }, fail: { sp: -6, text: '牠左右一晃，反手給你一刺。', note: ['rabbit', 2] } },
        { label: '披上晶羽走過去', need: '隱匿', result: { item: 'gem', sp: 1, text: '兔與隼都忽略了你，你在兔穴口挖到一塊晶骸。', note: ['falcon', 1] } },
        { label: '悄悄退開', result: { sp: -2, text: '你退得很慢、很久。' } },
      ] },
    roots: { tier: 3, who: ['lingjing', 'tree'], trace: '地面隆起如城牆般的板根，透著強光。',
      text: '母樹的板根下有個小洞，裡頭散著脫落的晶骸。守衛正在換班。', options: [
        { label: '鑽進去撿晶骸', stat: '身手', target: 8, pin: true, ok: { item: 'gem', text: '你趕在守衛回頭前退出來。', note: ['lingjing', 0] }, fail: { sp: -7, text: '守衛的法術擦過，你連滾帶爬逃開。', note: ['lingjing', 2] } },
        { label: '用鱗粉讓守衛鬆懈', need: '安撫', result: { text: '鱗粉對守衛幾乎沒用，守衛只是看了你一眼。你識相地離開。', sp: -2, note: ['lingjing', 2] } },
        { label: '看看就走', result: { sp: 1, text: '母樹的光讓你精神一振。' } },
      ] },
  };

  const MAX_NOTE_BONUS = 2;
  const noteKey = (s, i) => s + ':' + i;
  const ALL_NOTES = Object.entries(SPECIES).flatMap(([k, v]) => v.notes.map((_, i) => noteKey(k, i)));
  const tierOf = depth => depth <= 1 ? 1 : depth <= 2 ? 2 : 3;

  function random(s) {
    s.seed = s.seed + 0x6D2B79F5 | 0;
    let t = Math.imul(s.seed ^ s.seed >>> 15, 1 | s.seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  const die = s => 1 + Math.floor(random(s) * 6);

  function pickPaths(s) {
    const pool = Object.keys(ENCOUNTERS).filter(k => ENCOUNTERS[k].tier === tierOf(s.depth + 1) && !s.seen.includes(k));
    const all = pool.length >= 2 ? pool : Object.keys(ENCOUNTERS).filter(k => ENCOUNTERS[k].tier === tierOf(s.depth + 1));
    const a = all[Math.floor(random(s) * all.length)];
    const rest = all.filter(k => k !== a);
    s.paths = rest.length ? [a, rest[Math.floor(random(s) * rest.length)]] : [a];
  }

  function newRun(raceId, seed) {
    const r = RACES[raceId];
    const s = { race: raceId, seed: seed | 0, sp: r.sp, max: r.sp, bagSize: r.bag, depth: 0, deepest: 0, bag: [], mode: 'path',
      back: false, paths: [], enc: null, seen: [], curse: 0, slow: 0, pending: null, score: 0, dead: false, log: ['你穿過結界。進來時毫無阻力。'] };
    pickPaths(s);
    return s;
  }

  // 對某個遭遇的研究加成：相關物種每記下兩條 +1
  function bonus(enc, notes) {
    const n = Math.max(...ENCOUNTERS[enc].who.map(k => SPECIES[k].notes.filter((_, i) => notes.has(noteKey(k, i))).length));
    return Math.min(MAX_NOTE_BONUS, Math.floor(n / 2));
  }
  function chance(need) {
    let n = 0;
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b >= need) n++;
    return n / 36;
  }
  function modifier(s, o, notes, pin) { return RACES[s.race].stat[o.stat] + bonus(s.enc, notes) + (pin ? PIN_BONUS : 0); }

  const load = s => s.bag.reduce((n, k) => n + ITEMS[k].load, 0);
  const value = s => s.bag.reduce((n, k) => n + ITEMS[k].value, 0);

  function hurt(s, n) {
    s.sp = Math.min(s.max, s.sp + n);
    if (s.sp <= 0) { s.sp = 0; s.mode = 'over'; s.dead = true; s.score = 0; s.log.push('靈子耗盡。懷裡的裝置亮了起來——樣本留在森林裡，筆記傳了回去。'); }
  }

  // 一段路結束後的下一步
  function advance(s) {
    if (s.mode === 'over') return;
    s.enc = null;
    if (!s.back) { if (s.depth >= DEPTH) { s.back = true; s.log.push('再往裡就是母樹。該回頭了。'); s.mode = 'return'; } else { s.mode = 'path'; pickPaths(s); } }
    else s.mode = s.depth <= 0 ? 'gate' : 'return';
  }

  function giveItem(s, id) {
    if (s.bag.length < s.bagSize) { s.bag.push(id); s.log.push(`取得「${ITEMS[id].name}」。`); }
    else { s.pending = id; s.log.push(`行囊滿了，「${ITEMS[id].name}」還在手上。`); }
  }

  function apply(s, r, out) {
    s.log.push(r.text);
    if (r.note) out.notes.push(noteKey(...r.note));
    if (r.curse) s.curse += r.curse;
    if (r.slow) s.slow += r.slow;
    if (r.sp) hurt(s, r.sp);
    if (s.mode !== 'over' && r.item) giveItem(s, r.item);
  }

  // 動作：path / back / option / flee / use / drop / take / skip / exit
  function act(s, a, notes) {
    const out = { notes: [], tried: null, roll: null };
    if (s.mode === 'over') return out;
    s.log = [];
    if (a.k === 'use') {
      const id = s.bag[a.i], it = id && ITEMS[id];
      if (it && it.eat) { s.bag.splice(a.i, 1); hurt(s, it.eat); s.log.push(`你用掉「${it.name}」，靈子回復了。`); }
      return out;
    }
    if (a.k === 'drop') { const [id] = s.bag.splice(a.i, 1); if (id) s.log.push(`丟下「${ITEMS[id].name}」。`); return out; }
    if (s.pending) {
      if (a.k === 'take' && s.bag.length < s.bagSize) { giveItem(s, s.pending); s.pending = null; }
      else if (a.k === 'skip') { s.log.push(`你放下了「${ITEMS[s.pending].name}」。`); s.pending = null; }
      else s.log.push('先決定手上的東西要不要帶。');
      return out;
    }
    if (s.mode === 'path' && a.k === 'path' && s.paths[a.i]) {
      s.depth++; s.deepest = Math.max(s.deepest, s.depth); s.enc = s.paths[a.i]; s.seen.push(s.enc); s.mode = 'encounter';
      hurt(s, tierOf(s.depth) === 3 ? -2 : -1);
    } else if (s.mode === 'path' && a.k === 'back') {
      s.back = true; s.log.push('你轉身往結界走。');
      s.mode = s.depth <= 0 ? 'gate' : 'return';
    } else if (s.mode === 'return' && a.k === 'back') {
      // 回程每層耗 1 靈子；契約與耽擱會讓回程更難
      s.depth--;
      hurt(s, (tierOf(s.depth + 1) === 3 ? -2 : -1) - (s.curse ? 1 : 0));
      if (s.mode === 'over') return out;
      const risk = s.slow > 0 ? .8 : .5;
      if (s.slow > 0) s.slow--;
      if (s.depth > 0 && random(s) < risk) {
        const pool = Object.keys(ENCOUNTERS).filter(k => ENCOUNTERS[k].tier === tierOf(s.depth));
        s.enc = pool[Math.floor(random(s) * pool.length)]; s.mode = 'encounter'; s.log.push('回程並不平靜。');
      } else { s.log.push('你往回走了一段。'); advance(s); }
    } else if (s.mode === 'encounter' && a.k === 'flee') {
      s.log.push('你施展影步，在位置模糊的瞬間脫身。');
      hurt(s, -FLEE_COST); advance(s);
    } else if (s.mode === 'encounter' && a.k === 'option') {
      const o = ENCOUNTERS[s.enc].options[a.i];
      if (!o) return out;
      if (o.need) {
        const i = s.bag.findIndex(k => ITEMS[k].tag === o.need);
        if (i < 0) return out;
        s.log.push(`用掉「${ITEMS[s.bag[i]].name}」。`); s.bag.splice(i, 1);
      }
      let result = o.result, branch = 'r';
      if (o.stat) {
        const pin = !!(a.pin && o.pin && s.sp > PIN_COST);
        if (pin) { s.sp -= PIN_COST; s.log.push('距釘先釘住了目標周圍。'); }
        const d1 = die(s), d2 = die(s), mod = modifier(s, o, notes, pin), pass = d1 + d2 + mod >= o.target;
        out.roll = { d1, d2, mod, target: o.target, pass };
        result = pass ? o.ok : o.fail; branch = pass ? 'ok' : 'fail';
      }
      out.tried = `${s.enc}:${a.i}:${branch}`;
      apply(s, result, out);
      advance(s);
    } else if (s.mode === 'gate' && a.k === 'exit') {
      const cost = load(s) + (s.curse ? 3 : 0);
      // 兩手空空時一定出得去，避免卡死
      if (cost >= s.sp && s.bag.length) s.log.push('結界濾析的力道超過你撐得住的量。得丟掉一些，或用掉補靈子的東西。');
      else {
        s.sp = Math.max(1, s.sp - cost); s.score = value(s); s.mode = 'over';
        if (s.curse) { out.notes.push(noteKey('lurker', 2)); s.log.push('有什麼東西扯著你不放，你卻完全想不起自己欠了誰。'); }
        s.log.push(`穿出結界時，附著的靈子被硬生生剝離（-${cost}）。你踏上荒漠的沙。`);
      }
    }
    return out;
  }

  const exitCost = s => load(s) + (s.curse ? 3 : 0);
  const api = { DEPTH, GOAL, PIN_COST, PIN_BONUS, FLEE_COST, RACES, ITEMS, SPECIES, ENCOUNTERS, ALL_NOTES, noteKey, tierOf,
    newRun, act, bonus, chance, modifier, load, value, exitCost };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
