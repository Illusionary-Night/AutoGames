// 營地藥劑師 v2：時限、分析、森林裡配藥（畫面與檢查腳本共用）
(function (root) {
  const MAX_INGREDIENTS = 3, PICKS = 2, TRIP = 1, STUDY = .5;
  // elapsed 到達這些天數就進入下一階段；第 4 階段（全白）不可逆
  const STAGES = [
    { until: 2.5, name: '鬢角白', sign: '他坐在帳篷口，偶爾把同伴的名字叫錯。' },
    { until: 4, name: '半白', sign: '他要看著同伴想很久，才認得出來。' },
    { until: 5.5, name: '大半白', sign: '他縮在角落，聽到腳步聲會齜牙。' },
    { until: Infinity, name: '全白', sign: '' },
  ];
  const LIMIT = STAGES[2].until;

  const NOTES = {
    memory: ['思泉果', '喚起塵封的記憶。'],
    avoid: ['夢粉蝶', '鱗粉讓人莫名滿足、什麼都好。聽說用久了會離不開。'],
    shadow: ['躍隱鼯', '身後拖著殘影；看到的是稍早的牠。'],
    lag: ['躍隱鼯', '閉眼聽得出：牠的聲息同時是早一點和晚一點的。'],
    glint: ['幽風隼', '越看越覺得那裡沒什麼好看的。'],
    cloud: ['幽風隼', '看起來只是雲，直到爪子落下。'],
    rumor: ['傳聞', '兔子看天時別跟著看。'],
    trail: ['黑紋軍蟻', '工蟻成隊出巢、回巢，中間有一段巢口沒人。'],
    coat: ['黑紋軍蟻', '巢壁塗了一層分泌物，裡頭的靈子濃得和外面的荒漠兩樣。'],
    venom: ['黑紋毒蟻', '外表像工蟻，咬一口獵物就呆住了。'],
    wake: ['刺滾球', '又乾又硬地滾著，碰到濕沙就醒過來扎根。'],
    greed: ['晶頂蠍', '沙裡的寶石光讓人只想靠近，忘了危險。'],
    barrier: ['結界', '穿出去時，靠靈子起作用的東西會失效。'],
  };

  // need：觀察到任一條，才知道用途；facts：分析得到的零碎特質
  const ITEMS = {
    fruit: { name: '思泉果', look: '深藍色的果子', spirit: true, need: ['memory'], use: '喚起記憶',
      facts: ['汁液像在翻找什麼舊的痕跡。', '周圍的靈子一淡，反應就衰退得很快。'] },
    fur: { name: '殘靈毛', look: '一撮拖著影子的毛', spirit: true, need: ['shadow', 'lag'], use: '感覺起來慢半拍',
      facts: ['用針去撥，反應總比觸碰晚一點才來。', '靈子只附在表面，很容易被扯走。'] },
    feather: { name: '晶羽', look: '淡青色的透明羽毛', spirit: true, need: ['glint', 'cloud'], use: '讓人覺得那裡沒什麼',
      facts: ['盯著它做紀錄，寫到一半就忘了要寫什麼。', '裡頭有東西流動，離開濃郁的環境就停了。'] },
    powder: { name: '夢鱗粉', look: '亮晶晶的粉末', need: ['avoid'], use: '滿足幸福；會上癮',
      facts: ['沾到指尖，心情無故變好。', '洗掉之後，莫名想再碰一次。'] },
    leaf: { name: '綠茸葉', look: '細長的綠葉', need: [], use: '接觸越久睡得越沉',
      facts: ['汁液讓指尖發麻，眼皮變重。', '貼得越久，那股重量越深。'] },
    meat: { name: '獨角兔肉', look: '一包兔肉', need: [], use: '充飢', facts: ['就是肉，很補。', '氣味很重。'] },
    ball: { name: '乾刺球', look: '乾硬的刺球', need: ['wake'], use: '缺養分就睡，碰到養分就醒',
      facts: ['硬得像石頭，裡面幾乎沒有動靜。', '滴了養液的那一角，慢慢張開了。'] },
    gem: { name: '蠍甲寶石', look: '黃澄澄的寶石', need: ['greed'], use: '讓人只想靠近，忘了別的',
      facts: ['要把眼睛從上面移開，很費力。', '看著它時，旁邊的聲音像是變遠了。'] },
    coating: { name: '巢壁塗層', look: '灰黑色的膠質', need: ['coat'], use: '留住靈子，可當容器',
      facts: ['乾得很慢，裹住的東西不透氣。', '裹在裡面的靈子，過很久都沒有變淡。'] },
  };

  const GATHER = {
    forest: [
      { id: 'fruit', t: '摘一顆藍色的果子', get: 'fruit' },
      { id: 'powder', t: '收一些蝶群落下的粉', get: 'powder' },
      { id: 'leaf', t: '到草海邊割幾片葉子', get: 'leaf' },
      { id: 'meat', t: '向林邊的獵人換一包兔肉', get: 'meat' },
      { id: 'fur', t: '朝那團影子的前方伸手，抓一撮毛', get: 'fur', if: s => knowsAny(s, ['shadow', 'lag']) },
      { id: 'feather', t: '不看天，在樹下摸索那種羽毛', get: 'feather', if: s => knowsAny(s, ['glint', 'cloud']) },
    ],
    desert: [
      { id: 'ball', t: '撿一顆滾到腳邊的刺球', get: 'ball' },
      { id: 'safe', t: '趁蟻隊離巢的空檔，刮下巢壁塗層', get: 'coating', if: s => knowsAny(s, ['coat']) && knowsAny(s, ['trail']) },
      { id: 'lure', t: '丟出兔肉引開蟻群，刮下巢壁塗層', get: 'coating', cost: 'meat', if: s => knowsAny(s, ['coat']) && s.bag.includes('meat') },
      { id: 'bare', t: '直接伸手進巢口刮塗層（一定會被咬，多耗一天）', get: 'coating', bitten: true, if: s => knowsAny(s, ['coat']) },
      { id: 'gem', t: '挖出沙裡那塊發光的寶石', get: 'gem', if: s => knowsAny(s, ['greed']) },
    ],
  };

  const knowsAny = (s, ids) => !ids.length || ids.some(n => s.notes.includes(n));
  const known = (s, item) => knowsAny(s, ITEMS[item].need);
  const stage = s => STAGES.findIndex(x => s.elapsed < x.until);
  const left = s => Math.max(0, LIMIT - s.elapsed);

  // phase: camp / watch / gather / brew / leave / result / end
  const newRun = (notes, studied) => ({ phase: 'camp', elapsed: 0, notes: [...(notes || [])], studied: [...(studied || [])],
    bag: [], inert: [], place: null, withPatient: false, picked: [], said: '', result: null, pending: null });

  // 回到營地時，若已全白就結束
  function atCamp(s) {
    s.phase = 'camp'; s.place = null; s.withPatient = false;
    if (stage(s) < 3) return;
    s.phase = 'end';
    s.result = { title: '全白', lost: true, text: '最後一綹黑髮也白了。他看著同伴，像看一個闖進來的陌生人，喉嚨裡發出低低的聲音。\n\n到了這一步，什麼藥都沒有用了。同伴守在帳篷外，一直沒有走。' };
  }

  function travel(s, place, withPatient) {
    if (s.phase !== 'camp' || !GATHER[place] || (withPatient && place !== 'forest')) return false;
    s.place = place; s.withPatient = !!withPatient; s.phase = 'watch'; s.picked = []; s.said = '';
    return true;
  }
  function observed(s, notes) {
    if (s.phase !== 'watch') return;
    s.notes.push(...notes.filter(n => !s.notes.includes(n)));
    s.phase = 'gather';
    s.said = notes.length ? '你看清了：\n' + notes.map(n => '・' + NOTES[n][1]).join('\n') : '一切發生得太快，你什麼都沒看清楚。';
  }
  // 觀察時受傷，多耗一天
  const stung = s => { s.elapsed += TRIP; };

  const gatherOptions = s => GATHER[s.place].filter(g => !s.picked.includes(g.id) && (!g.if || g.if(s)) && !(g.get === 'coating' && s.bag.includes('coating')));
  function gather(s, id) {
    if (s.phase !== 'gather' || s.picked.length >= PICKS) return false;
    const g = gatherOptions(s).find(x => x.id === id);
    if (!g) return false;
    s.picked.push(id);
    if (g.cost) s.bag.splice(s.bag.indexOf(g.cost), 1);
    s.bag.push(g.get);
    s.said = `收好了${known(s, g.get) ? ITEMS[g.get].name : ITEMS[g.get].look}。`;
    if (g.bitten) { s.elapsed += TRIP; s.said += '\n手背一麻，你在沙上呆坐到天黑。回過神時，一天過去了。'; }
    return true;
  }

  function strip(s) {
    if (s.bag.includes('coating')) return s.bag.some(i => ITEMS[i].spirit) ? '你把靠靈子的東西裹進塗層裡。穿過結界時，灰黑的膠質繃緊了一下——裡面的光還在。' : '';
    const lost = s.bag.filter(i => ITEMS[i].spirit);
    if (!lost.length) return '';
    s.bag = s.bag.filter(i => !ITEMS[i].spirit);
    s.inert.push(...lost);
    let hint = '';
    if (!s.notes.includes('barrier')) {
      s.notes.push('barrier');
      hint = '\n\n同伴看著那團東西，低聲說：「要嘛找個能把靈子關住的東西……要嘛，我們把他扶進去，在裡面配。」';
    }
    return `穿過結界時，${lost.map(i => ITEMS[i].look).join('、')}上的光「嗤」地被扯掉了。拿在手上的只剩沒有氣息的東西。` + hint;
  }

  function goBack(s) {
    if (s.phase !== 'gather') return false;
    s.said = (s.place === 'forest' && strip(s)) || '你回到營地。';
    s.elapsed += TRIP;
    atCamp(s);
    return true;
  }

  // 營地或採集現場都能解析；失效的東西解析不出什麼
  function study(s, item) {
    if ((s.phase !== 'camp' && s.phase !== 'gather') || s.studied.includes(item) || !s.bag.includes(item)) return false;
    s.studied.push(item);
    s.elapsed += STUDY;
    s.said = `你花了半天解析${known(s, item) ? ITEMS[item].name : ITEMS[item].look}：\n` + ITEMS[item].facts.map(f => '・' + f).join('\n');
    if (s.phase === 'camp') atCamp(s);
    return true;
  }

  const canBrew = s => s.phase === 'camp' || (s.phase === 'gather' && s.withPatient);
  const toBrew = s => { if (!canBrew(s)) return false; s.phase = 'brew'; s.said = ''; return true; };
  const cancelBrew = s => { if (s.phase !== 'brew') return false; s.phase = s.withPatient ? 'gather' : 'camp'; return true; };
  const TIMES = { dawn: '清晨', sleep: '入睡前', midnight: '子時' };
  const RECALL = ['大部分都回來了：名字、回家的路、荒漠裡的那些夜晚。', '有些事回不來了。他認得同伴，卻說不出故鄉叫什麼。', '找回來的很少。他記得同伴的臉，其他大多是空白。'];

  // 任何組合都有反應
  function react(s, picks, time) {
    const has = i => picks.includes(i);
    const out = [], memory = has('fruit'), far = has('fur'), calm = has('powder'), sleep = has('leaf');
    let title;
    if (!picks.length) out.push('你坐在他旁邊，什麼也沒給。他看了你很久，問你是誰。');
    else if (memory) {
      if (far) {
        title = '隔著一段距離';
        out.push('他嚼著果子，眼睛慢慢睜大。畫面回來了，卻像隔著什麼——每一件事都晚半拍才到心裡，他來得及看清楚，再決定要不要接住。', '他哭了，但沒有崩潰。');
      } else if (time === 'sleep' || sleep) {
        title = '夢裡認得';
        out.push('他睡著了，整夜喃喃自語。醒來時叫出同伴的名字，問今天是不是該回家了。', '荒漠裡的事，他想不起來。也許夢替他收著。');
      } else if (calm) {
        title = '笑著想起';
        out.push('記憶湧上來，他卻一直在笑。同伴、故鄉、死去的隊友，他用同一種快樂的語氣一一數過。', '同伴聽得臉色發白。');
      } else {
        title = '一下子湧回來';
        out.push('清醒的腦子一口接住了所有剩下的東西。他抱住頭尖叫——荒漠裡的事也一起回來了。', '他認得你們了。他再也沒有睡好過。');
      }
      if (far && calm) out.push('鱗粉讓他有點飄飄然，但那股慢半拍的距離感，似乎讓他沒那麼貪戀它。');
      else if (calm) out.push('之後幾天，他不時問還有沒有那種亮亮的粉。');
      if (has('feather')) out.push('有幾件事他說到一半，忽然覺得「那沒什麼」，就再也沒提起。');
    } else {
      if (calm) out.push('他笑瞇瞇地看著你們，不再為想不起來而痛苦。他也不再試著想起來，只是伸手要那種粉。');
      if (sleep) out.push(has('ball') ? '他睡得很沉。同伴餵他一口熱粥，他嗆咳著醒來——但記得的事沒有變多。' : '他沉沉睡去，怎麼叫都叫不醒。醒來問你們是誰。');
      if (has('feather')) out.push('他不再為想不起名字而焦急。那件事在他眼裡「沒什麼」了。');
      if (has('gem')) out.push('他把寶石緊緊抱在懷裡，整天盯著。同伴叫他，他頭也不抬。');
      if (has('meat')) out.push('他吃得很香，氣色好了些。');
      if (has('coating')) out.push('塗層又苦又黏，他吐了出來。');
      if (far) out.push('他的反應整整慢了半拍，跟你們說話像隔著山谷。');
      if (has('ball') && !sleep) out.push('乾刺球泡開後只是一碗帶刺的水。');
      if (s.inert.includes('fruit')) out.push('（那顆失了光的果子，吃起來只是果子。）');
      if (!out.length) out.push('什麼也沒發生。');
      title = calm ? '快樂地忘記' : '沒有想起';
    }
    return { memory, title: title || '沒有想起', text: out };
  }

  // 記憶被喚起：病情停住；找回多少看已經白到哪裡
  const halted = at => [RECALL[at], '白色停在原處，沒有再蔓延。已經白了的不會黑回來。這病的成因，依然沒有人知道。'];

  function dose(s, picks, time) {
    if (s.phase !== 'brew' || !TIMES[time] || picks.length > MAX_INGREDIENTS || picks.some(p => !s.bag.includes(p))) return false;
    const inForest = s.withPatient;
    if (inForest) s.elapsed += TRIP;
    const at = stage(s);
    if (at >= 3) { atCamp(s); return true; }
    const r = react(s, picks, time);
    picks.forEach(p => s.bag.splice(s.bag.indexOf(p), 1));
    if (inForest && r.memory) {
      s.pending = { r, at, time: TIMES[time] };
      s.phase = 'leave';
      return true;
    }
    if (!r.memory) s.elapsed += STUDY;
    s.phase = 'result';
    s.result = { title: r.title, time: TIMES[time], halted: r.memory,
      text: [...r.text, ...(r.memory ? halted(at) : ['過了半天，白色又往上爬了一些。'])].join('\n\n') };
    return true;
  }

  // 在森林裡想起來之後，何時帶他出結界
  function leave(s, rest) {
    if (s.phase !== 'leave') return false;
    const { r, at, time } = s.pending;
    if (rest) s.elapsed += STUDY;
    const after = rest
      ? ['你讓他在樹下睡了一覺。想起來的事，在夢裡一件件變成他自己的。', '出結界時他還是晃了一下，丟了一些邊角，但同伴的名字沒有丟。', ...halted(Math.min(2, at + 1))]
      : ['你趁他還清醒就扶他往外走。穿出結界的那一刻，他整個人一晃——剛想起來、還沒站穩的東西，連著靈子一起被剝走了。',
        '他記得自己哭過，不記得為什麼。同伴把在樹下聽到的話一字一句寫下來，他每天讀一遍。', '白色停住了。這病的成因，依然沒有人知道。'];
    s.phase = 'result';
    s.pending = null;
    s.result = { title: rest ? '睡過一覺才走' : '想起，又剝落', time, halted: true, text: [...r.text, ...after].join('\n\n') };
    return true;
  }

  // 沒有止住：回營地繼續想辦法；止住了：結束
  function next(s) {
    if (s.phase !== 'result') return false;
    if (s.result.halted) s.phase = 'end';
    else {
      const lost = s.withPatient ? strip(s) : '';
      s.said = ['這一劑沒有用。時間還在走。', lost].filter(Boolean).join('\n\n');
      atCamp(s);
    }
    return true;
  }

  const api = { MAX_INGREDIENTS, PICKS, STAGES, LIMIT, NOTES, ITEMS, TIMES, newRun, stage, left, known, travel, observed, stung, gatherOptions, gather, goBack, study, canBrew, toBrew, cancelBrew, dose, leave, next };
  if (typeof module !== 'undefined') module.exports = api; else root.Game = api;
})(this);
