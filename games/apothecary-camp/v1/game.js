// 營地藥劑師：白了頭髮的尋寶人。規則與文字（畫面與檢查腳本共用）
(function (root) {
  const DAYS = 3, MAX_INGREDIENTS = 3, PICKS = 2;

  // 手記：只有親眼看過，素材的用途才會寫出來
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

  // need 任一條筆記到手，才知道它做得到什麼；spirit：過結界會失效
  const ITEMS = {
    fruit: { name: '思泉果', look: '深藍色的果子', spirit: true, need: ['memory'], use: '喚起記憶' },
    fur: { name: '殘靈毛', look: '一撮拖著影子的毛', spirit: true, need: ['shadow', 'lag'], use: '感覺起來慢半拍' },
    feather: { name: '晶羽', look: '淡青色的透明羽毛', spirit: true, need: ['glint', 'cloud'], use: '讓人覺得那裡沒什麼' },
    powder: { name: '夢鱗粉', look: '亮晶晶的粉末', need: ['avoid'], use: '滿足幸福；會上癮' },
    leaf: { name: '綠茸葉', look: '細長的綠葉', need: [], use: '接觸越久睡得越沉' },
    meat: { name: '獨角兔肉', look: '一包兔肉', need: [], use: '充飢' },
    ball: { name: '乾刺球', look: '乾硬的刺球', need: ['wake'], use: '缺養分就睡，碰到養分就醒' },
    gem: { name: '蠍甲寶石', look: '黃澄澄的寶石', need: ['greed'], use: '讓人只想靠近，忘了別的' },
    coating: { name: '巢壁塗層', look: '灰黑色的膠質', need: ['coat'], use: '留住靈子，可當容器' },
  };

  // 觀察之後能做的事；if 出現條件，get 取得的東西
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

  // phase: camp / watch / gather / brew / result / end
  const newRun = notes => ({ phase: 'camp', day: 1, notes: [...(notes || [])], bag: [], inert: [], place: null, picked: [],
    said: '', visits: 0, result: null });
  const daysLeft = s => Math.max(0, DAYS - s.day + 1);

  function patient(s) {
    return ['他坐在帳篷口，鬢角白了。問起同伴的名字，想了很久。',
      '白色爬上了半頭。他今天一直握著同伴的手，像在確認那是誰。',
      '幾乎全白了。他縮在角落，聽到腳步聲會齜牙。'][Math.min(2, s.day - 1)];
  }

  function travel(s, place) {
    if (s.phase !== 'camp' || !daysLeft(s) || !GATHER[place]) return false;
    s.place = place; s.phase = 'watch'; s.picked = []; s.said = '';
    return true;
  }
  function observed(s, notes) {
    if (s.phase !== 'watch') return;
    const fresh = notes.filter(n => !s.notes.includes(n));
    s.notes.push(...fresh);
    s.phase = 'gather';
    s.said = notes.length ? '你看清了：\n' + notes.map(n => '・' + NOTES[n][1]).join('\n') : '一切發生得太快，你什麼都沒看清楚。';
  }
  const gatherOptions = s => GATHER[s.place].filter(g => !s.picked.includes(g.id) && (!g.if || g.if(s)) && !(g.get === 'coating' && s.bag.includes('coating')));

  function gather(s, id) {
    if (s.phase !== 'gather' || s.picked.length >= PICKS) return false;
    const g = gatherOptions(s).find(x => x.id === id);
    if (!g) return false;
    s.picked.push(id);
    if (g.cost) s.bag.splice(s.bag.indexOf(g.cost), 1);
    s.bag.push(g.get);
    s.said = `收好了${known(s, g.get) ? ITEMS[g.get].name : ITEMS[g.get].look}。`;
    if (g.bitten) { s.day++; s.said += '\n手背一麻，你在沙上呆坐到天黑。回過神時，一天過去了。'; }
    return true;
  }

  function goBack(s) {
    if (s.phase !== 'gather') return false;
    s.said = '你回到營地。';
    if (s.place === 'forest' && !s.bag.includes('coating')) {
      const lost = s.bag.filter(i => ITEMS[i].spirit);
      if (lost.length) {
        s.bag = s.bag.filter(i => !ITEMS[i].spirit);
        s.inert.push(...lost);
        if (!s.notes.includes('barrier')) s.notes.push('barrier');
        s.said = `穿過結界時，${lost.map(i => ITEMS[i].look).join('、')}上的光「嗤」地被扯掉了。拿在手上的只剩一團沒有氣息的東西。`;
      }
    } else if (s.place === 'forest' && s.bag.some(i => ITEMS[i].spirit)) {
      s.said = '你把靠靈子的東西裹進塗層裡。穿過結界時，灰黑的膠質繃緊了一下——裡面的光還在。';
    }
    s.day++; s.phase = 'camp'; s.place = null;
    return true;
  }

  const canBring = s => s.phase === 'camp' && daysLeft(s) > 0 && s.notes.includes('memory');

  // 扶病人進森林當場吃
  function bring(s) {
    if (!canBring(s)) return false;
    s.phase = 'end';
    s.result = { title: '想起，又剝落', text: [
      '你扶他穿過結界。進去時毫無阻力。思泉樹下，他咬了一口果子，忽然放聲大哭，把同伴的名字、家鄉的路、荒漠裡的夜晚全說了出來。',
      '回程穿出結界的那一刻，他整個人晃了一下。附著在身上的靈子被硬生生剝走。',
      '他還記得自己哭過，不記得為什麼。同伴把你們在樹下聽到的話，一字一句寫了下來。他每天讀一遍。'].join('\n\n') };
    return true;
  }

  const toBrew = s => { if (s.phase !== 'camp') return false; s.phase = 'brew'; s.said = ''; return true; };
  const cancelBrew = s => { if (s.phase !== 'brew') return false; s.phase = 'camp'; return true; };
  const TIMES = { dawn: '清晨', sleep: '入睡前', midnight: '子時' };

  // 任何組合都有反應：先看記憶有沒有被喚起，再讓其他素材各自作用
  function dose(s, picks, time) {
    if (s.phase !== 'brew' || !TIMES[time] || picks.length > MAX_INGREDIENTS) return false;
    const has = i => picks.includes(i);
    const out = [], memory = has('fruit'), far = has('fur'), calm = has('powder'), sleep = has('leaf');
    let title;
    if (!picks.length) out.push('你坐在他旁邊，什麼也沒給。他看了你很久，問你是誰。');
    else if (memory) {
      if (far) {
        title = '隔著一段距離';
        out.push('他嚼著果子，眼睛慢慢睜大。畫面回來了，卻像隔著什麼——每一件事都晚半拍才到心裡，他來得及看清楚，再決定要不要接住。',
          '他叫出同伴的名字。過了很久，又說起荒漠裡發生的事，語氣像在講別人。他哭了，但沒有崩潰。');
      } else if (time === 'sleep' || sleep) {
        title = '夢裡認得';
        out.push('他睡著了，整夜喃喃自語。早上醒來，他叫出同伴的名字，問今天是不是該回家了。',
          '荒漠裡的事，他一點也想不起來。也許夢替他收著。');
      } else if (calm) {
        title = '笑著想起';
        out.push('記憶湧上來，他卻一直在笑。同伴、故鄉、死去的隊友，他用同一種快樂的語氣一一數過。', '同伴聽得臉色發白。');
      } else {
        title = '全部回來了';
        out.push('清醒的腦子接住了所有東西。他叫出同伴的名字，下一刻抱住頭尖叫——荒漠裡的事也一起回來了。', '他認得你們了。他再也沒有睡好過。');
      }
      if (far && calm) out.push('鱗粉讓他有點飄飄然，但那股慢半拍的距離感，似乎讓他沒那麼貪戀它。');
      else if (calm) out.push('之後幾天，他不時問還有沒有那種亮亮的粉。');
      if (has('feather')) out.push('有幾件事他說到一半，忽然覺得「那沒什麼」，就再也沒提起。');
    } else {
      if (calm) out.push('他笑瞇瞇地看著你們，不再為想不起來而痛苦。他也不再試著想起來。隔天，他主動伸手要那種粉。');
      if (sleep) out.push(has('ball') ? '他睡得很沉。早上同伴餵他一口熱粥，他嗆咳著醒來——但記得的事沒有變多。' : '他沉沉睡去，怎麼叫都叫不醒，直到第三天傍晚。醒來問你們是誰。');
      if (has('feather')) out.push('他不再為想不起名字而焦急。那件事在他眼裡「沒什麼」了。');
      if (has('gem')) out.push('他把寶石緊緊抱在懷裡，整天盯著。同伴叫他，他頭也不抬。');
      if (has('meat')) out.push('他吃得很香，氣色好了些。');
      if (has('coating')) out.push('塗層又苦又黏，他吐了出來。');
      if (far) out.push('他的反應整整慢了半拍，跟你們說話像隔著山谷。');
      if (has('ball') && !sleep) out.push('乾刺球泡開後只是一碗帶刺的水。');
      if (!out.length) out.push('什麼也沒發生。');
      title = calm ? '快樂地忘記' : '沒有想起';
    }
    const dud = s.inert.filter(i => i === 'fruit');
    if (!memory && dud.length) out.push('（那顆失了光的果子，吃起來只是果子。）');
    if (memory && s.day > DAYS + 1) out.push('只是拖得久了些，有些名字回不來了。');
    out.push('他的頭髮還是白的。這病的成因，依然沒有人知道。');
    picks.forEach(p => s.bag.splice(s.bag.indexOf(p), 1));
    s.visits++;
    s.phase = 'result';
    s.result = { title: title || '沒有想起', time: TIMES[time], text: out.join('\n\n') };
    return true;
  }

  // 回診：只能一次，多給一天
  function revisit(s) {
    if (s.phase !== 'result' || s.visits > 1) return false;
    s.phase = 'camp'; s.day = Math.max(s.day, DAYS); s.said = '三天後回診。你還能再出去一趟，再配一次。';
    return true;
  }
  const finish = s => { if (s.phase !== 'result') return false; s.phase = 'end'; return true; };

  const api = { DAYS, MAX_INGREDIENTS, PICKS, NOTES, ITEMS, TIMES, newRun, daysLeft, patient, known, travel, observed, gatherOptions, gather, goBack, canBring, bring, toBrew, cancelBrew, dose, revisit, finish };
  if (typeof module !== 'undefined') module.exports = api; else root.Game = api;
})(this);
