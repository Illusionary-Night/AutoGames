// 水晶森林手記：劇情資料與推進規則（畫面與檢查腳本共用）
(function (root) {
  const NOTES = {
    avoid: ['夢粉蝶', '成群飛到某一根高枝前就掉頭。'],
    memory: ['思泉', '果實喚起塵封的記憶。'],
    lag: ['躍隱鼯', '看到的是牠稍早的樣子，本體已經不在那裡。'],
    motes: ['躍隱鼯', '吃下的記憶從毛皮排出來，殘影就是這麼來的。'],
    miss: ['獨角兔', '撲向殘影，刺了個空。'],
    push: ['綠茸海', '無風而動，把睡著的生物一路推向地洞。'],
    burrow: ['獨角兔', '守在洞裡，等草把獵物送上門。'],
    shadow: ['躍隱鼯', '高枝上有東西滑過，身後拖著一串影子。'],
    glint: ['天上', '有一朵雲閃了一下青光。越看，越覺得沒什麼好看的。'],
    rumor: ['幽風隼（傳聞）', '兔子看天時別跟著看。越想看清楚，牠越清楚你在哪。'],
    cloud: ['幽風隼', '看起來只是一朵雲，直到爪子落下。'],
    form: ['幽風隼', '半透明的青色晶羽，頭後一對晶角。'],
  };

  // 選項：if 出現條件；say 之後的敘述；note 記下的筆記；set 狀態；go 換場景（沒有 go 就留在原地，且只能選一次）
  const SCENES = {
    start: {
      art: 'gate', title: '委託',
      text: () => '導師在結界前停下腳步。「裡面有一棵思泉，果子結得正好，夢粉蝶卻一隻也不去。去看看為什麼。」\n\n結界像一層薄薄的水。你是——',
      choices: [
        { t: '精靈學徒', say: '你聽得見靈子流動的聲音。', set: ['elf'], go: 'tree' },
        { t: '瑟納利恩學徒', say: '在海邊長大的你，習慣朝魚將要游到的地方下手。', set: ['sena'], go: 'tree' },
      ],
    },
    tree: {
      art: 'tree', title: '思泉樹下', observe: true,
      text: () => '銀灰色的樹幹，滿樹藍寶石似的果實。騷動平息了。\n該到那根高枝上看看。',
      choices: [{ t: '爬上那根高枝', say: '樹皮很滑。你一寸一寸挪上去。', go: 'canopy' }],
    },
    canopy: {
      art: 'canopy', title: '樹冠',
      text: () => '一隻銀灰色的小獸蹲在枝頭，眼睛又大又亮。\n牠一動，身後就拖出一串老底片似的影子。',
      choices: [
        { t: '伸手抓住牠', if: (s, knows) => !knows('lag'), say: '手指穿過牠的尾巴，只抓到一團溫溫的靈子，轉眼散了。牠其實早就在兩步之外。', note: ['lag'] },
        { t: '朝牠將要到的地方伸手', if: (s, knows) => s.has('sena') || knows('lag'), say: '指尖掠過一撮實在的毛。毛在掌心裡冒出細碎的畫面，是不屬於你的記憶。牠受了驚，往外一躍。', note: ['lag', 'motes'], set: ['fur'], go: 'fall' },
        { t: '把半顆果子放在枝上，安靜等著', if: s => s.has('fruit'), say: '牠捧著果子啃了很久。毛間一粒一粒飄出光點，每一粒裡都有個陌生的畫面。吃飽後，牠往外一躍。', note: ['motes'], go: 'fall' },
        { t: '不打擾牠，慢慢退下去', say: '樹枝輕輕一晃，牠還是受了驚，往外一躍。', go: 'fall' },
      ],
    },
    fall: {
      art: 'meadow', title: '草海',
      enter: ['miss'],
      text: () => '這一躍沒搆到下一根枝。小獸摔進一片無風卻起伏的長葉裡，幾乎立刻睡著了。\n草叢邊竄出一道深灰色的影子，額上寒光一閃——刺中的是牠半拍前的殘影。兔子甩了甩角，重新伏低。',
      choices: [
        { t: '蹲下來，看草往哪裡擺', say: '葉子不是隨便晃的。它們一波一波，把小獸朝一個土洞送過去。', note: ['push'] },
        { t: '含著半顆果子提神，走進草裡抱起牠', if: s => s.has('fruit'), say: '睡意湧上來時，你嚼一口果子，回憶裡有人叫你的名字。你撐住了，抱著牠退了出來。', set: ['saved'], go: 'sky' },
        { t: '把那撮毛丟向另一邊，引開兔子', if: s => s.has('fur'), say: '毛團在空中拖出影子，兔子毫不猶豫撲了過去。你搶上幾步撈起小獸，在睡著之前跳回硬地。', set: ['saved'], go: 'sky' },
        { t: '直接走進草裡抱牠', say: '走到一半，眼皮重得抬不起來。你驚醒時跪在草裡，勉強爬回硬地。小獸已經被推遠了。', note: ['push'], set: ['lost'], go: 'sky' },
        { t: '站在原地看接下來會發生什麼', say: '草葉不急不徐，把牠送到洞口。洞裡亮起兩點紅光。', note: ['push', 'burrow'], set: ['lost'], go: 'sky' },
      ],
    },
    sky: {
      art: 'sky', title: '看天的兔子',
      text: () => '兔子忽然不動了。牠僵在草邊，仰著頭，渾身繃緊。\n你順著牠的方向——天上只有一朵雲。',
      choices: [
        { t: '跟著抬頭看清楚', say: '那只是雲。只是雲。你越看越覺得沒什麼好看的——\n肩上一陣劇痛。雲有爪子。', note: ['cloud', 'form'], set: ['hurt'], go: 'after' },
        { t: '趁兔子分心，靠近看牠', say: '深灰的毛在陰影裡幾乎全黑，眼睛紅得像要滴血。忽然，牠整個放鬆下來，好像想不起剛才在怕什麼。\n下一瞬，牠被提上了半空。', note: ['cloud', 'form'], go: 'after' },
        { t: '低下頭，一步一步數自己的腳步', if: (s, knows) => knows('rumor'), say: '一、二、三。身後有一聲短促的尖叫。你沒有回頭。\n數到四十，腳邊飄下一根淡青色、半透明的羽毛。', note: ['cloud'], set: ['feather'], go: 'after' },
      ],
    },
    after: {
      art: s => s.has('feather') ? 'feather' : 'falcon', title: '風過之後',
      text: s => (s.has('feather') ? '你把羽毛舉到眼前。光穿過它，碎成一小圈虹彩。' : '現在你看得見了：那從來不是雲。牠抓著兔子，無聲地升高，又變回一朵雲。')
        + (s.has('saved') ? '\n\n懷裡的小獸還在睡。路過思泉時，你把牠放回那根高枝。' : s.has('lost') ? '\n\n草海起伏如常，看不出剛才吞過什麼。' : ''),
      choices: [{ t: '回到結界外', go: 'report' }],
    },
    report: {
      art: 'gate', title: '回報',
      text: s => (s.has('hurt') ? '導師看了一眼你肩上的傷，先替你包紮，才開口。' : '導師還站在原地。') + '\n\n「所以，夢粉蝶為什麼不去那棵樹？」',
      choices: [
        { t: '「果子對牠們有害。」', say: '「那牠們何必每天飛過去，到了跟前才轉彎？」導師搖搖頭。「再想想。」', set: ['wrong'], go: 'end' },
        { t: '「天上的東西讓牠們不敢靠近。」', say: '「那東西可不挑樹。」導師搖搖頭。「再想想。」', set: ['wrong'], go: 'end' },
        { t: '「枝上住著那隻拖影子的小獸，蝶在避開牠。」', if: (s, knows) => !knows('avoid'), say: '「有意思。你怎麼知道蝶是衝著牠轉彎的？」你答不上來。「下次看仔細些。」', set: ['guess'], go: 'end' },
        { t: '「蝶都在牠住的那根枝前轉向。牠們避的是牠。」', if: (s, knows) => knows('avoid'), say: '導師沉默了一會兒。「別的生物被牠的影子騙得團團轉，蝶卻分得出來。」\n導師把這句話寫進冊子，署上你的名字。', set: ['solved'], go: 'end' },
      ],
    },
    end: {
      art: 'tree', title: '手記',
      text: s => s.has('solved') ? '你的第一條紀錄收進了圖鑑。' : '問題還懸著。森林沒有走，隨時可以再去看。',
      choices: [],
    },
  };

  const newRun = known => ({ scene: 'start', flags: new Set(), done: new Set(), notes: new Set(), known: new Set(known || []), said: '' });
  const knows = (run, id) => run.notes.has(id) || run.known.has(id);

  function choices(run) {
    return SCENES[run.scene].choices
      .map((c, i) => ({ c, i }))
      .filter(({ c, i }) => !run.done.has(run.scene + ':' + i) && (!c.if || c.if(run.flags, id => knows(run, id))));
  }

  function choose(run, i) {
    const pick = choices(run).find(x => x.i === i);
    if (!pick) return false;
    const c = pick.c;
    run.done.add(run.scene + ':' + i);
    (c.set || []).forEach(f => run.flags.add(f));
    (c.note || []).forEach(n => run.notes.add(n));
    run.said = c.say || '';
    if (c.go) {
      run.scene = c.go;
      (SCENES[c.go].enter || []).forEach(n => run.notes.add(n));
    }
    return true;
  }

  // 觀察場景結束：把看到的事帶回劇情
  function observed(run, notes, flags) {
    run.watched = true;
    notes.forEach(n => run.notes.add(n));
    flags.forEach(f => run.flags.add(f));
    const lines = notes.map(n => '・' + NOTES[n][1]);
    run.said = lines.length ? '你記下了：\n' + lines.join('\n') : '一切發生得太快，你什麼都沒看清楚。';
    if (flags.includes('fruit')) run.said += '\n\n剩下半顆果子收進了袋子。';
  }

  const api = { NOTES, SCENES, newRun, choices, choose, observed };
  if (typeof module !== 'undefined') module.exports = api; else root.Story = api;
})(this);
