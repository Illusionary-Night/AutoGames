// 飧仚 v40（詭道之後：沒有收成，師父塞孽緣；前 18 個月與 v39 相同；走進天門的無盡模式：碎丹田、重修、天上收成與異事；前 18 個月與 v37 相同）規則引擎。
// 丹田是由種子生成的不規則連結圖。頁面與 scripts/sim 共用。所有隨機只由種子決定。
(function (root) {
  const SIZE = 4, CELLS = 16, MONTHS = 18, HMAX = 12, HSTART = 10, LOST = 4;
  const TRIAL_MONTHS = [6, 12, 18], EVENT_MONTHS = [4, 9, 15], REAP_MONTHS = [14, 16, 17];
  // 孽物：纏壞了的組合。師父吞了同樣會受傷
  const BLIGHTS = ['tumor', 'devil', 'pus', 'blank', 'hungry', 'curse', 'fiend', 'glutton', 'pact', 'chaos', 'sink', 'veins', 'echo', 'debt'], CURSE = 25;
  // 混沌：相鄰的每一對，每月攪在一起的機率；娘的記憶、前人和它自己不會被攪出來
  const CHAOS = .25, NO_CHAOS = ['chaos', 'infant', 'self', 'reunion', 'elder'];
  const HEIR_HARVEST = 7, REVENGE_MARGIN = [500, 450, 400, 350];   // 結局門檻：「收」夠多＝同流合汙；修為超出末劫的量，師父受傷越多次要求越低＝反其道而行
  const BAIT = ['demon', 'elder', 'corpse', 'shadow', 'miasma', ...BLIGHTS], CHOKE = 40;   // 師父吞到這些會傷到自己
  const NEEDS = { shallow: { 6: 45, 12: 220, 18: 520 }, deep: { 6: 70, 12: 330, 18: 800 } };
  // 深修：第 13 月起，運轉後腹中詭物達 CROWD 件，再扣 1 人性
  const CROWD = 10, crowded = (deep, month, cells) => deep && month >= 13 && cells.filter(isOrgan).length >= CROWD;
  // 丹田逐步擴大：開局只有 OPEN0 處，到了這些月再多開。未開的球是 closed（不是空位、不是詭物，不算鄰居）
  const OPEN0 = 8, GROW = { 5: 12, 9: 16 }, openAt = m => (m >= 9 ? 16 : m >= 5 ? 12 : OPEN0);
  // 道行流失：第 8–12 月逢雙月、第 13 月起每月，人性 −1
  const drain = m => (m > 12 || (m >= 8 && m % 2 === 0) ? 1 : 0);

  // from：從第幾月起可能出現
  const ORGANS = {
    grass:  { name: '靈草', glyph: '草', cost: -1, weight: 3, from: 1, text: '吞下時人性 +1。修為 2，每在體內 2 月再 +1，最多 5。' },
    eye:    { name: '鬼眼', glyph: '眼', cost: 1, weight: 3, from: 1, text: '修為 1，每個相鄰空位 +1.5。它要看得見。' },
    mouth:  { name: '第二張嘴', glyph: '嘴', cost: 1, weight: 3, from: 1, every: 4, verb: '胡話', text: '每個相鄰詭物 +3，最多算 3 個。每 4 月說胡話，人性 −1。' },
    bud:    { name: '肉芽', glyph: '芽', cost: 0, weight: 3, from: 1, every: 3, verb: '分芽', text: '修為 2，每個相鄰肉芽再 +1。每 3 月在旁邊分出一個肉芽。' },
    embryo: { name: '道胎', glyph: '胎', cost: 1, weight: 2, from: 1, text: '修為等於它在你體內的月數，最多 9。' },
    keep:   { name: '娘的髮簪', glyph: '簪', cost: 0, weight: 2, from: 1, every: 2, verb: '回憶', text: '修為 1。每 2 月，若旁邊有 2 個以上空位，人性 +2。只有最早那支帶著娘的記憶；它被纏掉之後，其餘的都是後娘的髮簪（修為 1，沒有回憶），但一樣能纏。纏掉後娘的髮簪，不影響最早那支。' },
    demon:  { name: '心魔', glyph: '魔', cost: 1, weight: 3, from: 7, every: 3, verb: '低語', text: '修為 6。每 3 月人性 −1。' },
    mirror: { name: '銅鏡', glyph: '鏡', cost: 1, weight: 2, from: 7, text: '修為等於鄰居中最高者（不照銅鏡）。' },
    corpse: { name: '屍丹', glyph: '丹', cost: 1, weight: 2, from: 7, every: 3, verb: '炸開', text: '第 3 月炸開：修為 +36，連旁邊的孽物和死肉一起炸乾淨，然後消失。' },
    bone:   { name: '佛骨', glyph: '骨', cost: 0, weight: 2, from: 7, every: 3, verb: '誦經', text: '每個鄰居 +1。鄰居的週期效果不扣人性。每 3 月人性 +1。' },
    tongue: { name: '長舌', glyph: '舌', cost: 1, weight: 2, from: 7, every: 2, verb: '吞食', text: '修為 3。每 2 月吃掉一個鄰居，永久獲得它的修為 +5；嚼掉孽物時再多 8 點，並讓你人性 +2。能和它纏在一起的（肉芽、嘴）它不吃。銅鏡只能嚼到倒影，永久只 +5。' },
    paper:  { name: '紙替身', glyph: '紙', cost: 0, weight: 4, from: 9, text: '修為 1。人性將歸零時燒掉它，人性回到 4；心劫時人性在 4 以下，它也替你答。師父的手碰得到它時會先抓它，被紙邊割傷，末劫門檻 −20。' },
    bowl:   { name: '空碗', glyph: '碗', cost: 0, weight: 2, from: 4, every: 2, verb: '盛著', text: '修為 1。每 2 月人性 +1，但每個相鄰詭物修為 −1。它什麼也不裝，所以旁邊的東西都吃不飽。' },
    thread: { name: '紅繩', glyph: '繩', cost: 1, weight: 2, from: 5, text: '修為 1，每個相鄰詭物再 +1。繞在它旁邊的兩件詭物，一次運轉就纏在一起（不用等兩次）。包括你不想讓它們纏的那種。' },
    stink:  { name: '腐臭', glyph: '臭', cost: 1, weight: 2, from: 6, every: 3, verb: '熏', text: '修為 3。相鄰的詭物沾了臭味，沒人下得了口：長舌、餓鬼吃不了它們，師父也最後才摘它們。每 3 月人性 −1。' },
    // 以下只能由兩件詭物纏成，或由異事帶入
    treasure: { name: '聚寶盆', glyph: '盆', cost: 0, fused: true, every: 3, verb: '聚寶', text: '修為 2。每 3 月在旁邊的空位聚出一件隨機詭物（不扣人性，不會是孽緣）。' },
    miasma: { name: '屍瘴', glyph: '瘴', cost: 0, fused: true, text: '修為 6。師父吞了它會嘔血。' },
    face:   { name: '人面', glyph: '面', cost: 0, fused: true, every: 4, verb: '認親', text: '修為 4，每個鄰居再 +3。每 4 月叫你一聲，人性 −1。' },
    ghost:  { name: '屍胎', glyph: '孕', cost: 0, fused: true, text: '修為 6，每在體內一月再 +1，最多 18。' },
    idol:   { name: '笑佛', glyph: '佛', cost: 0, fused: true, every: 2, verb: '微笑', text: '修為 10。鄰居不扣人性。每 2 月人性 −1。' },
    self:   { name: '另一個你', glyph: '我', cost: 0, fused: true, every: 2, verb: '代你記得', text: '修為 3。每 2 月人性 +2。' },
    maw:    { name: '無底胃', glyph: '胃', cost: 0, fused: true, text: '修為 5，每個相鄰空位 +3。它很餓。' },
    eyes:   { name: '千瞳', glyph: '瞳', cost: 0, fused: true, text: '修為等於體內詭物數量 +2。' },
    elder:  { name: '前人', glyph: '灰', cost: 0, fused: true, every: 3, verb: '想活過來', text: '修為 7。每 3 月想活過來，人性 −1。' },
    zhi:     { name: '人芝', glyph: '芝', cost: 0, fused: true, every: 3, verb: '喊疼', text: '修為 9。每 3 月喊疼，人性 −1。' },
    fungus:  { name: '菌人', glyph: '菌', cost: 0, fused: true, every: 3, verb: '落孢', text: '修為 5。每 3 月在旁邊長出一株靈草。' },
    slander: { name: '讒口', glyph: '讒', cost: 0, fused: true, every: 2, verb: '搬弄', text: '每個鄰居 +3。每 2 月人性 −1。' },
    infant:  { name: '嬰靈', glyph: '嬰', cost: 0, fused: true, every: 3, verb: '喚娘', text: '修為 5，每在體內一月再 +1，最多 14。每 3 月人性 +1。哄它睡時，人性也 +1。' },
    shadow:  { name: '紙影', glyph: '影', cost: 0, fused: true, text: '修為 6。師父分不出它是真是假，吞下去會嘔血。' },
    whisper: { name: '心聲', glyph: '聲', cost: 0, fused: true, every: 2, verb: '附和', text: '修為 12。每 2 月人性 −1。' },
    relic:   { name: '舍利', glyph: '舍', cost: 0, fused: true, every: 2, verb: '放光', text: '修為 5。鄰居的週期效果不扣人性。每 2 月人性 +1。' },
    masks:   { name: '千面', glyph: '相', cost: 0, fused: true, every: 3, verb: '齊聲喚你', text: '修為 8，每個鄰居再 +4。每 3 月人性 −1。' },
    truth:   { name: '真我', glyph: '真', cost: 0, fused: true, every: 2, verb: '反問', text: '修為 14。鄰居的週期效果不扣人性。每 2 月人性 +1。' },
    usurp:   { name: '奪舍', glyph: '奪', cost: 0, fused: true, every: 2, verb: '搶你的身子', text: '修為 24。每 2 月人性 −2。' },
    lotus:   { name: '蓮臺', glyph: '蓮', cost: 0, fused: true, every: 2, verb: '開了一瓣', text: '修為 6。每 2 月人性 +1。' },
    quilt:   { name: '百衲衣', glyph: '衲', cost: 0, fused: true, text: '修為等於體內不同種類的詭物數 ×3。湊得越雜越強。' },
    lamp:    { name: '命燈', glyph: '燈', cost: 0, fused: true, every: 1, verb: '燃著', text: '沒有修為。每月人性 +1，燃滿 6 個月就滅了。' },
    // 第二層：兩件已經纏成的東西再纏
    gestate: { name: '胎中胎', glyph: '孕', cost: 0, fused: true, every: 3, verb: '胎動', text: '修為 14，每在體內一月再 +1，最多 30。每 3 月人性 +1。' },
    monk:    { name: '肉身佛', glyph: '禪', cost: 0, fused: true, every: 2, verb: '入定', text: '修為 16。鄰居不扣人性、長舌也咬不動。每 2 月人性 +1。' },
    grove:   { name: '人林', glyph: '林', cost: 0, fused: true, every: 2, verb: '抽芽', text: '修為 = 相鄰靈草數 ×3。每 2 月在旁邊長出一株靈草。每 4 月林子裡有人喊疼，人性 −1。' },
    void:    { name: '無間洞', glyph: '洞', cost: 0, fused: true, every: 3, verb: '空得發慌', text: '修為 = 丹田裡每個空位 ×4，最多 24。每 3 月人性 −1。' },
    doll:    { name: '替身偶', glyph: '偶', cost: 0, fused: true, text: '修為 8。人性將歸零時燒掉它，人性回到 8（比紙替身多 4）；心劫時人性在 4 以下，它也替你答。' },
    gu:      { name: '蠱心', glyph: '蠱', cost: 0, fused: true, every: 1, verb: '啃心', text: '修為 30。每月人性 −1。' },
    reunion: { name: '團圓', glyph: '圓', cost: 0, fused: true, every: 2, verb: '喚你回家', text: '修為 10。每 2 月人性 +3。' },
    palace:  { name: '蓮宮', glyph: '宮', cost: 0, fused: true, every: 2, verb: '落花', text: '修為 14。每 2 月人性 +1，並在旁邊長出一株靈草。' },
    // 孽物。tell：剛纏上時的徵兆
    matchmaker: { name: '紅娘', glyph: '媒', cost: 0, fused: true, every: 1, verb: '牽線', text: '修為 6，每個鄰居再 +3，最多算 4 個。每月把一件詭物往它的搭檔挪一格，只牽能合成好東西的。旁邊的糾纏快一倍，每 4 月人性 −1。' },
    tumor:  { name: '肉瘤', glyph: '瘤', cost: 0, fused: true, blight: true, every: 3, verb: '蔓延', tell: '纏住的地方硬得像石頭', text: '沒有修為。每 3 月把旁邊一個空格長成死肉，再也不能用。' },
    devil:  { name: '魔胎', glyph: '孽', cost: 0, fused: true, blight: true, every: 2, verb: '踢你', tell: '胎動忽然停了，另一種動靜接了上來', text: '修為 4。每 2 月人性 −2。' },
    pus:    { name: '膿眼', glyph: '膿', cost: 0, fused: true, blight: true, tell: '纏住的地方滲出黃水', text: '沒有修為。相鄰詭物的修為各 −3。' },
    blank:  { name: '白簪', glyph: '忘', cost: 0, fused: true, blight: true, tell: '你忽然想不起娘的聲音', text: '修為 2。它醒著的時候，靜坐恢復不了人性。' },
    hungry: { name: '餓鬼', glyph: '餓', cost: 0, fused: true, blight: true, every: 1, verb: '啃食', tell: '纏住的地方傳來磨牙聲', text: '沒有修為。每月吃掉一個鄰居（膿眼太臭，它不吃），佛骨也照吃，什麼都不留下。' },
    fiend:  { name: '惡胎', glyph: '惡', cost: 0, fused: true, blight: true, every: 2, verb: '作祟', tell: '纏住的地方傳來兩種心跳', text: '修為 20。它醒著時，腹中詭物每月各自亂挪一格，每件修為 +2。每 2 月人性 −2。' },
    glutton: { name: '饕餮', glyph: '饕', cost: 0, fused: true, blight: true, every: 1, verb: '吞食', tell: '纏住的地方整個陷了下去', text: '修為 6，每吃掉一個鄰居再永久 +5，最多 30。每月吃掉一個鄰居，佛骨也照吃。它醒著時，你不能靜坐和哄睡，但狂吞不另扣人性。' },
    pact:   { name: '死契', glyph: '契', cost: 0, fused: true, blight: true, every: 2, verb: '催契', tell: '紙上多了一行你的名字', text: '修為 22。它醒著時，吞下、靜坐、剜除、發作、糾纏的人性加減全部相反。每 2 月下一次天劫門檻 +25。' },
    chaos:  { name: '混沌', glyph: '沌', cost: 0, fused: true, blight: true, tell: '纏住的地方分不出哪邊是哪邊了', text: '修為 12。它醒著時，相鄰的每一對詭物每月有四分之一機會攪成任意一件詭物，照樣扣 1 人性。' },
    curse:  { name: '催命紙', glyph: '催', cost: 0, fused: true, blight: true, every: 2, verb: '催命', tell: '紙上自己多了一行硃砂字', text: '修為 1。每 2 月下一次天劫門檻 +25。' },
  };
  const RECIPES = [['eye', 'mouth', 'face'], ['embryo', 'corpse', 'ghost'], ['bone', 'demon', 'idol'], ['keep', 'paper', 'self'], ['bud', 'tongue', 'maw'], ['eye', 'mirror', 'eyes'],
    ['grass', 'corpse', 'zhi'], ['grass', 'bud', 'fungus'], ['mouth', 'tongue', 'slander'], ['embryo', 'keep', 'infant'], ['mirror', 'paper', 'shadow'], ['demon', 'mouth', 'whisper'], ['corpse', 'bone', 'relic'],
    ['grass', 'bone', 'lotus'], ['thread', 'mirror', 'quilt'], ['face', 'mirror', 'masks'], ['ghost', 'embryo', 'gestate'], ['idol', 'bone', 'monk'], ['zhi', 'grass', 'grove'], ['maw', 'bowl', 'void'], ['shadow', 'self', 'doll'], ['slander', 'whisper', 'gu'], ['infant', 'keep', 'reunion'], ['lotus', 'fungus', 'palace'], ['idol', 'self', 'truth'], ['ghost', 'elder', 'usurp'],
    ['bud', 'mouth', 'tumor'], ['embryo', 'demon', 'devil'], ['eye', 'corpse', 'pus'], ['keep', 'tongue', 'blank'], ['corpse', 'tongue', 'hungry'], ['paper', 'demon', 'curse'], ['bowl', 'mirror', 'treasure'], ['thread', 'paper', 'matchmaker'], ['tumor', 'devil', 'fiend'], ['hungry', 'pus', 'glutton'], ['curse', 'blank', 'pact'], ['tumor', 'pus', 'chaos'], ['stink', 'corpse', 'miasma']];
  // ── 鬼線（詭道結局之後，師父住進肚子）。專用的詭物與異事不列舉：一般的清單、異聞錄與事蹟都看不到它們 ──
  const unlisted = (obj, entries) => Object.entries(entries).forEach(([k, v]) => Object.defineProperty(obj, k, { value: v }));
  const GHOST = { period: 3, limit: 9, power: 6, black: 1.5, need: [700, 1700, 2800], aim: 1.2, cut: 2, pinFor: 6, pinWait: 4, human: 8, curse: 120, events: [3, 7, 10, 14] };
  unlisted(ORGANS, {
    meal:   { name: '藥飯', glyph: '飯', cost: 0, fused: true, ghost: true, text: '修為 4。餵他的時候端給他吃掉，就不欠債。' },
    decoy:  { name: '假徒兒', glyph: '徒', cost: 0, fused: true, ghost: true, text: '修為 5。他下一口一定先吞它，吞完多停三個月。' },
    parrot: { name: '學舌', glyph: '學', cost: 0, fused: true, ghost: true, text: '修為 6。每兩個月跟他吵一架，那個月他忘了數。' },
    tower:  { name: '石塔', glyph: '塔', cost: 0, fused: true, ghost: true, text: '修為 2。鎮物。貼著它的師父長不出去。' },
    censer: { name: '香爐', glyph: '爐', cost: 0, fused: true, ghost: true, text: '修為 4。鎮物。它旁邊的球他也進不去。' },
  });
  // ── 詭道之後：師父塞進來的孽緣，每件改一條規則 ──
  unlisted(ORGANS, {
    sink:  { name: '墜胎', glyph: '墜', cost: 0, fused: true, blight: true, ghost: true, tell: '', text: '修為 8。它醒著時，詭物每月往下沉一格；沉到底、下面沒有空位的，每件修為 +3。' },
    veins: { name: '亂脈', glyph: '脈', cost: 0, fused: true, blight: true, ghost: true, tell: '', text: '修為 8。它醒著時，每月有三條血脈拔開重接；每件詭物每個鄰居修為 +1。' },
    echo:  { name: '回聲', glyph: '迴', cost: 0, fused: true, blight: true, ghost: true, tell: '', text: '修為 6。它醒著時，所有週期效果發作兩次，好的壞的都是。' },
    debt:  { name: '借命', glyph: '借', cost: 0, fused: true, blight: true, ghost: true, tell: '', text: '修為 4。它醒著時，人性歸零不會死，改成記帳：每欠 1 點記 30 修為，每個月底利滾利加兩成，下一道雷落下前收走。' },
  });
  // 第 19 月起每三個月餵一次；第 24、30、36 月雷劫；同時改規則的孽緣最多 cap 件
  // 詭道之後：丹田撐大成 cells 格；進去時和 meals 這幾個月底各發顛一次，亂吃 first 件一階孽緣、1 件尋常詭物，隔一次再多一件改規則的
  const FEAST = { pool: ['fiend', 'glutton', 'pact', 'chaos', 'sink', 'veins', 'echo', 'debt'], small: ['tumor', 'devil', 'pus', 'blank', 'hungry', 'curse'], first: 3, meals: [20, 23, 26, 29, 32], start: 19, end: 36, cells: 24, veins: 54, smite: .8, need: { 24: 250, 30: 1200, 36: 2500 }, human: 12, debt: 30, interest: .2 };
  // 他在旁邊的時候，有些東西纏出來不一樣
  const GHOST_RECIPES = [['grass', 'embryo', 'meal'], ['embryo', 'mouth', 'decoy'], ['mouth', 'eye', 'parrot'], ['bone', 'bone', 'tower'], ['grass', 'bone', 'censer']];
  const SPOIL = 3;
  const BOUND = RECIPES.map(r => r[2]).filter(id => !BLIGHTS.includes(id)), BONDS = 2, PAPERCUT = 20, ROT_MEAL = 8;
  const bound = cells => cells.filter(o => o && BOUND.includes(o.id)).length;
  const recipeOf = (a, b, ghost) => { const hit = ([x, y]) => (x === a && y === b) || (x === b && y === a), r = (ghost && GHOST_RECIPES.find(hit)) || RECIPES.find(hit); return r && r[2]; };

  const TRIALS = {
    thunder: { name: '雷劫', text: '只看修為。' },
    gnaw:    { name: '蝕劫', text: '修為達標後，劫火仍會劈掉你修為最高的一件詭物。' },
    heart:   { name: '心劫', text: '修為達標，且人性至少 4。' },
    host:    { name: '萬身劫', text: '修為達標，且體內至少有 6 件詭物。' },
    split:   { name: '裂身劫', text: '修為達標後，劫雷劈在標出的那一處（第 7 月起顯示）：那顆球與相連球上的詭物全毀。睡著的躲得過。' },
    bond:    { name: '因緣劫', text: '修為達標，且體內至少有 2 件糾纏長成的詭物（孽物不算）。' },
  };

  const EVENTS = {
    skin:  { title: '師父要借你一塊皮', text: '他磨著刀，笑得很慈祥。「為師只要一格，不疼的。」', a: ['讓他割', '人性 −1，修為 +35。一個空格永久成疤。'], b: ['護住身子', '他記下了。下一劫門檻 +20。'] },
    soil:  { title: '觀裡那塊土', text: '土是溫的。它說：種下去，長出來的才是仙。', a: ['把自己埋進去', '人性 −3。體內每件詭物修為永久 +1。'], b: ['爬出來', '人性 +1。指甲縫裡的土洗不掉。'] },
    name:  { title: '門外有人喊你乳名', text: '「阿禾。」很久沒有人這樣叫你了。那聲音帶著哼歌的調子，而會哼歌的那個娘，死了十一年。', a: ['應一聲', '人性 +3。修為最低的那件詭物跟著聲音走了。'], b: ['捂住耳朵', '人性 −1，修為 +20。喊聲持續到天亮。'] },
    ash:   { title: '蒲團上的一捧灰', text: '灰裡有人很客氣地問你好。是上一個坐在這裡的人。', a: ['和水吞下', '人性 −1。體內多了一位「前人」。'], b: ['掃到門外', '人性 +1。灰自己爬了回來，又被你掃出去。'] },
    altar: { title: '神龕空了很久', text: '今夜龕裡坐著什麼，朝你伸出手。', a: ['獻上一件', '失去修為最高的詭物，換它的 5 倍修為。'], b: ['低頭不看', '人性 −1。你知道它還在看你。'] },
    charm: { title: '師父遞來一張黃符', text: '他說是平安符。硃砂還沒乾，那個字你不認得，卻覺得眼熟。', a: ['貼在肚皮上', '人性 −1。下一次收成，師父的手會被燙回去，最後一劫門檻 −30。'], b: ['燒了它', '人性 +1，修為 +10。灰落進嘴裡，有點甜。'] },
    bone:  { title: '後山土裡露出半截骨頭', text: '白得發亮，像剛被誰啃過。它在土裡輕輕念著什麼。', a: ['吞下去', '人性 −3。腹中空格長出一件佛骨。'], b: ['埋回去', '人性 +2。'] },
    hunger: { title: '夜裡，肚子裡傳來咀嚼聲', text: '不是你餓。是它們餓了，而且有一個被餓得最厲害。', a: ['餵它們一頓', '人性 −1。修為最低的一件被分食，其餘每件永久修為 +2。'], b: ['讓它們忍著', '人性 +1，修為 −10。它們記下了這筆帳。'] },
    child: { title: '山下來了個孩子', text: '他背著一小袋米，站在山門口，不敢進來。師父還沒看見他。', a: ['替他躲過師父', '人性 +2。下一劫門檻 +25（師父在找他）。'], b: ['指給師父看', '人性 −2，修為 +40。師父賞你的。'] },
    early: { title: '悶雷提早滾到頭頂', text: '末劫本該在三個月後。雷卻在觀頂打轉，像在問你要不要現在就走。師父還沒收完。', a: ['把雷引下來', '末劫提前到本月，只看修為，門檻剩七成五。撐過就走，撐不過就死。'], b: ['裝作沒聽見', '人性 +1。雷悻悻地滾遠了。'] },
    lamp:  { title: '夜路上有一盞燈', text: '沒有人提著它。燈油淺得見底，火苗卻穩得不像話。', a: ['提回去', '人性 −2。腹中空格多一盞命燈：每月人性 +1，燃滿 6 個月就滅。'], b: ['吹熄它', '人性 +1，修為 +10。黑暗裡有人輕輕嘆了口氣。'] },
    glass: { title: '水缸裡的你慢了半拍', text: '你停下了，它還在動。', a: ['對它笑', '修為 +30，人性 −2。'], b: ['蓋上缸蓋', '下一劫門檻 +20，人性 +2。蓋子底下有指節敲擊聲。'] },
    // ── 天上的異事（無盡模式；每一劫一次，出在預告之後、劈下之前）──
    strings:  { sky: true, title: '提線', text: '紅線從上面垂下來，繫住你的手指。輕輕一提，你的手自己抬起來了。', a: ['順著它', '人性 −2。這一劫少劈一道。'], b: ['咬斷', '人性 +2。這一劫多斷兩條血脈。'] },
    blocks:   { sky: true, title: '擲筊', text: '面前落下兩片半月形的木頭。有個聲音讓你問一件事。', a: ['擲出去', '這一劫的落點全部重抽。'], b: ['不問', '人性 +1。'] },
    offering: { sky: true, title: '供桌', text: '三炷香，一桌飯。底下有人朝你磕頭，求的事你做不到。', a: ['受了這炷香', '修為 +100，人性 −2。'], b: ['掀桌', '人性 +2。下一劫門檻 +50。'] },
    comb:     { sky: true, title: '梳頭', text: '一隻很大的手替你梳頭。梳得很輕，輕得不像任何一個娘。', a: ['讓它梳', '人性 +4。修為最高的一件睡到下次運轉（不產出，也劈不到它）。'], b: ['躲開', '修為 +60。'] },
    shroud:   { sky: true, title: '壽衣', text: '樑上垂著一件快縫好的壽衣。針腳很密，尺寸剛好。', a: ['穿上', '這一劫少劈一道。下一劫門檻 +60。'], b: ['拆線', '修為 +100。這一劫多劈一道。'] },
  };

  // ── 無盡模式 ──
  const GHOST_EVENTS = ['g_pupil', 'g_move', 'g_birthday', 'g_teach', 'g_will', 'g_mirror'];
  // 只有走到門前的四個結局能走進天門；進去以後沒有終點，每 SKY.cycle 個月一劫
  const SKY = { cycle: 6, first: 200, ratio: 1.22, balls: 3, veins: 4, regrow: 70, floor: 1, mend: 4, carry: .3, keep: 6, reapCut: 2, kinds: ['thunder', 'heart', 'host', 'bond'], bonds: 1 };
  const SKY_GATE = ['human', 'half', 'husk', 'proxy'];
  const SKY_EVENTS = Object.keys(EVENTS).filter(id => EVENTS[id].sky);
  const canAscend = s => !!(s.over && s.over.win && !s.sky && !s.tutorial && s.month === MONTHS && SKY_GATE.includes(s.over.why));
  const skyHost = k => Math.min(12, 5 + Math.ceil(k / 3));
  const trialMonth = s => MONTHS + SKY.cycle * s.sky.k;
  const openCell = (cells, i) => !(cells[i] && cells[i].id === 'closed');
  const edgesOf = adj => adj.flatMap((l, i) => l.filter(j => j > i).map(j => [i, j]));
  const cloneGraph = g => ({ ...g, pos: g.pos.map(p => p.slice()), adj: g.adj.map(a => a.slice()) });
  const shuffled = (r, l) => { for (let k = l.length - 1; k > 0; k--) { const m = (r() * (k + 1)) | 0; [l[k], l[m]] = [l[m], l[k]]; } return l; };
  const sever = (adj, a, b) => { adj[a] = adj[a].filter(x => x !== b); adj[b] = adj[b].filter(x => x !== a); };
  const turns = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const crossed = (a, b, c, d) => turns(a, b, c) * turns(a, b, d) < 0 && turns(c, d, a) * turns(c, d, b) < 0;
  // 球 i 連上最近、不交叉、不穿過別顆球的幾顆
  function link(graph, cells, i, want) {
    const { pos, adj } = graph, far = j => Math.hypot(pos[j][0] - pos[i][0], pos[j][1] - pos[i][1]);
    const through = j => pos.some((p, k) => { if (k === i || k === j || !openCell(cells, k)) return false; const a = pos[i], b = pos[j], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) < 10.5; });   // 筋有粗細，離別的球心至少 10.5
    let made = 0;
    for (const j of pos.map((p, j) => j).filter(j => j !== i && openCell(cells, j) && !adj[i].includes(j) && adj[j].length < 5).sort((a, b) => far(a) - far(b))) {
      if (made >= want) break;
      if (edgesOf(adj).some(([a, b]) => a !== i && a !== j && b !== i && b !== j && crossed(pos[i], pos[j], pos[a], pos[b])) || through(j)) continue;
      adj[i].push(j); adj[j].push(i); made++;
    }
    return made;
  }
  // 這一劫要劈哪裡：一道打修為最高的，其餘盡量分散；另斷幾條血脈
  function doom(s, r) {
    const { pos, adj } = s.graph, live = pos.map((p, i) => i).filter(i => openCell(s.cells, i)), out = outputs(s.cells);
    const n = Math.max(1, Math.min(live.length - SKY.keep, SKY.balls + Math.floor(s.sky.k / 2)));
    const balls = [live.slice().sort((a, b) => out[b] - out[a] || a - b)[0]];
    while (balls.length < n) {
      const far = i => Math.min(...balls.map(m => Math.hypot(pos[i][0] - pos[m][0], pos[i][1] - pos[m][1])));
      const rest = live.filter(i => !balls.includes(i)).sort((a, b) => far(b) - far(a) || a - b);
      balls.push(rest[(r() * Math.min(3, rest.length)) | 0]);
    }
    return { balls, veins: shuffled(r, edgesOf(adj).filter(([a, b]) => !balls.includes(a) && !balls.includes(b))).slice(0, SKY.veins) };
  }
  const nearVein = (graph, p) => Math.min(99, ...edgesOf(graph.adj).map(([x, y]) => { const a = graph.pos[x], b = graph.pos[y], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }));
  // 長回一顆球（位置和血脈都和原本不同）；盡量避開別的球和已經接好的血脈；全部長回時把血脈補回原本的數量
  function regrowOne(s, r) {
    const { graph, cells } = s, gone = graph.pos.map((p, i) => i).filter(i => !openCell(cells, i));
    if (!gone.length) return -1;
    const i = gone[(r() * gone.length) | 0];
    let spot = graph.pos[i], room = -1;
    for (let t = 0; t < 200 && room < 1; t++) {
      const a = r() * 2 * Math.PI, d = Math.sqrt(r()) * 42, p = [+(50 + d * Math.cos(a)).toFixed(1), +(50 + d * Math.sin(a)).toFixed(1)];
      const gap = Math.min(99, ...graph.pos.filter((q, j) => j !== i && openCell(cells, j)).map(q => Math.hypot(q[0] - p[0], q[1] - p[1])));
      const fit = Math.min(gap / 18, nearVein(graph, p) / 10.5);
      if (fit > room) { room = fit; spot = p; }
    }
    graph.pos[i] = spot; cells[i] = null;
    link(graph, cells, i, 2 + (r() < .5 ? 1 : 0));
    if (gone.length === 1) for (let t = 0; t < 60 && edgesOf(graph.adj).length < s.sky.veins; t++) {
      const few = shuffled(r, graph.pos.map((q, j) => j)).sort((a, b) => graph.adj[a].length - graph.adj[b].length);
      link(graph, cells, few[t % 5], 1);
    }
    return i;
  }
  // 血脈每月接回幾條，直到和還活著的球數相稱（全部長齊時等於原本的數量）。先接血脈最少的球
  function mend(s, r) {
    const { graph, cells } = s, live = graph.pos.map((p, i) => i).filter(i => openCell(cells, i));
    const goal = Math.round(s.sky.veins * live.length / CELLS), have = edgesOf(graph.adj).length;
    let made = 0;
    for (const i of shuffled(r, live.slice()).sort((a, b) => graph.adj[a].length - graph.adj[b].length)) {
      if (made >= SKY.mend || have + made >= goal) break;
      made += link(graph, cells, i, 1);
    }
    return made;
  }
  // 開始第 k 劫：定下題目與門檻，天上那位定下這一輪伸手的月份和位置
  function skyCycle(s) {
    const k = s.sky.k, T = trialMonth(s), r = sub(s.seed, 7000 + k);
    s.sky.need += k === 1 ? SKY.first : Math.round(SKY.first * SKY.ratio ** (k - 1));
    // 長得越肥收得越狠：上一劫超出門檻的部分，有一份疊到這一劫上
    if (k > 1) s.sky.need += Math.floor(Math.max(0, s.power - s.need[T - SKY.cycle]) * SKY.carry);
    s.trials[T] = SKY.kinds[(k - 1) % SKY.kinds.length];
    s.need[T] = s.sky.need;
    const live = s.graph.pos.map((p, i) => i).filter(i => openCell(s.cells, i));
    s.reap = { [T - 3]: live[(r() * live.length) | 0] };
    s.sky.marks = null;
  }
  // 進到新的月份：預告落點、天上的異事
  function skyMonth(s) {
    const T = trialMonth(s), k = s.sky.k;
    if (s.month === T - 2) s.sky.marks = doom(s, sub(s.seed, 7100 + k));
    if (s.month === T - 1) s.event = shuffled(sub(s.seed, 7200 + Math.floor((k - 1) / SKY_EVENTS.length)), SKY_EVENTS.slice())[(k - 1) % SKY_EVENTS.length];
  }

  function fit(s, say) {
    const r = sub(s.seed, 8200 + s.month), n = s.guest.meals++, any = list => list[(r() * list.length) | 0];
    const menu = Array.from({ length: FEAST.first }, () => any(FEAST.small));
    menu.push(offers(s)[0]);
    if (n % 2) menu.push(any(FEAST.pool));
    say('你發顛了。回過神的時候，嘴裡還在嚼。', { kind: 'omen', fit: true });
    for (const id of menu) {
      const free = s.cells.map((o, i) => (o ? -1 : i)).filter(i => i >= 0);
      if (!free.length) { say('肚子裡塞不下了，剩下的掉在地上', { kind: 'omen', fit: true }); break; }
      const i = any(free);
      s.cells[i] = make(s, id);
      say(`你吞下了${ORGANS[id].name}，落在 ${at(i)}`, { cell: i, birth: true, fit: true, kind: ORGANS[id].blight ? 'bad' : 'omen' });
    }
  }
  const canHost = s => !!(s.over && s.over.why === 'ghost' && !s.sky && !s.ghost && !s.guest && !s.tutorial);
  const ghostStage = s => (s.ghost.host.length >= 6 ? 3 : s.ghost.host.length >= 3 ? 2 : 1);
  const nextNeedMonth = s => Object.keys(s.trials).map(Number).sort((a, b) => a - b).find(m => m >= s.month);
  // 師父下一口要吞哪裡：沿著沒被封住的血脈。誘餌與徒弟優先，其次最會長的詭物，再其次出路最多的空球
  function hostTarget(s, taken = s.ghost.host) {
    const { cells } = s, adj = cells.g.adj, kind = j => (cells[j] && !cells[j].asleep ? cells[j].id : null);
    const stuck = i => adj[i].some(j => kind(j) === 'tower'), guard = j => adj[j].some(k => kind(k) === 'censer');
    const pinned = j => s.ghost.pins.some(p => p.cell === j && p.until > s.month);
    const front = [...new Set(taken.filter(i => !stuck(i)).flatMap(i => adj[i]))].filter(j => !taken.includes(j) && openCell(cells, j) && !pinned(j) && !guard(j) && !WARDS.includes(kind(j)));
    const out = outputs(cells), score = j => (isOrgan(cells[j]) ? (cells[j].id === 'decoy' ? 2000 : 0) + (cells[j].pupil ? 1000 : 0) + 100 + out[j] : adj[j].filter(k => !taken.includes(k)).length);
    return front.sort((a, b) => score(b) - score(a) || a - b)[0];
  }
  function hostGrow(s, say, label) {
    const G = s.ghost, n = 1 + G.debt;
    G.debt = 0; G.count = GHOST.period;
    for (let k = 0; k < n; k++) {
      const j = hostTarget(s);
      if (j === undefined) { say('他往外頂了頂，哪裡都過不去', { kind: 'good' }); return; }
      const o = s.cells[j], bait = !!o && o.id === 'decoy';
      say(isOrgan(o) ? `他把${label(j)}吞了` : `他長到了 ${at(j)}`, { cell: j, kind: 'bad' });
      s.cells[j] = { id: 'master' }; G.host.push(j);
      if (bait) { G.count = GHOST.period + 3; say('他抱著假徒兒教了起來，多停三個月', { kind: 'good' }); return; }
    }
  }
  // 師父召來的事。瘋到第三段就不打招呼了
  const OMENS = { curse: '磨刀聲', meat: '「張嘴。」', hurry: '數指頭的聲音' };
  function summon(s, id, say) {
    const m = nextNeedMonth(s);
    if (id === 'curse' && m) { s.need[m] += GHOST.curse; say(`他的咒落下了。下一劫門檻 +${GHOST.curse}`, { kind: 'bad' }); }
    if (id === 'meat') { const j = s.ghost.host.flatMap(i => s.cells.g.adj[i]).find(j => !s.cells[j]); if (j === undefined) say('他想塞東西，找不到空位'); else { s.cells[j] = { id: 'scar' }; say(`一塊爛肉塞進了 ${at(j)}`, { cell: j, kind: 'bad' }); } }
    if (id === 'hurry') { if (m && m > s.month + 1) { s.trials[m - 1] = s.trials[m]; s.need[m - 1] = s.need[m]; delete s.trials[m]; delete s.need[m]; say(`他數得快了。下一劫提早到第 ${m - 1 - MONTHS} 月`, { kind: 'bad' }); } else say('他數到一半，停了'); }
  }

  // 引導局：固定地形與每月供物，12 個月、兩次雷劫、第 10 月一次收成；不會死（前人帶路）
  const TUTORIAL = { 1: ['elder', 'grass', 'embryo'], 2: ['eye', 'grass', 'bud'], 3: ['mouth', 'embryo', 'grass'], 4: ['bud', 'embryo', 'grass'], 5: ['mouth', 'embryo', 'eye'], 6: ['embryo', 'eye', 'bud'],
    7: ['embryo', 'grass', 'eye'], 8: ['eye', 'embryo', 'bud'], 9: ['embryo', 'eye', 'mouth'], 10: ['embryo', 'eye', 'mouth'], 11: ['grass', 'embryo', 'eye'], 12: ['embryo', 'eye', 'grass'] };
  const GUIDE = { seed: 165, months: 12, events: { 4: 'bone', 9: 'glass' }, reap: { 10: 5 }, need: { 6: 103, 12: 360 } };

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const sub = (seed, k) => rng((seed ^ Math.imul(k + 1, 0x9E3779B1)) >>> 0);

  // 球池：每一種放 weight 顆球，端上來的球就拿出池子，所以剛出現過的比較不會馬上再來，很久沒出現的遲早輪到。
  // 補球：剩下的球不到整池的 REFILL 時，每一種補回原本的顆數。新解鎖的詭物在那個月放進池子。
  // 另外兩條：上兩個月都端過的，這個月休息；DRY 個月沒端過的，這一次臨時多 2 顆。
  // 只由種子與月份決定：從第 1 個月照順序抽到這個月
  const REFILL = 1 / 3, DRY = 5, bags = new Map();
  function offers(s, month = s.month) {
    if (s.tutorial && TUTORIAL[month]) return TUTORIAL[month];
    let bag = bags.get(s.seed);
    if (!bag) { if (bags.size > 200) bags.clear(); bags.set(s.seed, (bag = { balls: {}, drawn: [] })); }
    while (bag.drawn.length < month) {
      const m = bag.drawn.length + 1, r = sub(s.seed, m), out = [];
      const open = Object.keys(ORGANS).filter(id => !ORGANS[id].fused && ORGANS[id].from <= m);
      open.forEach(id => { if (bag.balls[id] === undefined) bag.balls[id] = ORGANS[id].weight; });
      const total = () => open.reduce((t, id) => t + bag.balls[id], 0), full = open.reduce((t, id) => t + ORGANS[id].weight, 0);
      if (total() < full * REFILL || open.filter(id => bag.balls[id]).length < 3) open.forEach(id => { bag.balls[id] = ORGANS[id].weight; });
      const had = k => bag.drawn[bag.drawn.length - k] || [], tired = id => had(1).includes(id) && had(2).includes(id);
      const dry = id => m - Math.max(ORGANS[id].from - 1, bag.drawn.reduce((last, o, i) => (o.includes(id) ? i + 1 : last), 0)) > DRY;
      const weight = id => (tired(id) ? 0 : bag.balls[id] + (dry(id) ? 2 : 0));
      while (out.length < 3) {
        const pool = open.filter(id => weight(id) && !out.includes(id));
        let x = r() * pool.reduce((t, id) => t + weight(id), 0), i = 0;
        while ((x -= weight(pool[i])) >= 0) i++;
        out.push(pool[i]); if (bag.balls[pool[i]]) bag.balls[pool[i]]--;
      }
      bag.drawn.push(out);
    }
    return bag.drawn[month - 1].slice();
  }

  // 聚寶盆每次聚出的東西：只由種子、月份、這只盆決定。7 成基礎詭物（目前月份已出現的）、3 成合成物；不會是孽緣、前人、娘的合成物
  const NO_DROP = ['elder', 'reunion', 'treasure', 'self', 'infant'];
  function treasureDrop(s, o) {
    const r = sub(s.seed, 5000 + s.month * 64 + (o.born % 64)), fused = r() >= .7;
    const pool = Object.keys(ORGANS).filter(id => fused ? ORGANS[id].fused && !ORGANS[id].blight && !NO_DROP.includes(id) : !ORGANS[id].fused && ORGANS[id].from <= s.month);
    if (fused) return pool[(r() * pool.length) | 0];
    let x = r() * pool.reduce((t, id) => t + ORGANS[id].weight, 0), i = 0;
    while ((x -= ORGANS[pool[i]].weight) >= 0) i++;
    return pool[i];
  }

  const EARLY = .75, EARLY_CHANCE = .3;   // 雷劫提前：門檻比例、第 15 月異事換成它的機率
  function create(seed, tutorial = false, deep = false) {
    seed >>>= 0;
    const r = sub(seed, 100), ev = Object.keys(EVENTS).filter(id => id !== 'early' && !EVENTS[id].sky), events = {};
    EVENT_MONTHS.forEach(m => { events[m] = ev.splice((r() * ev.length) | 0, 1)[0]; });
    if (sub(seed, 300)() < EARLY_CHANCE) events[15] = 'early';
    // 裂身劫與因緣劫只在深修（引導局是淺修）
    const trials = { 6: 'thunder', 12: ['gnaw', 'heart', 'split'][(r() * (deep && !tutorial ? 3 : 2)) | 0], 18: ['heart', 'host', 'bond'][(r() * (deep && !tutorial ? 3 : 2)) | 0] };
    const strike = (sub(seed, 400)() * CELLS) | 0;   // 裂身劫的落點
    const graph = makeGraph(seed), rr = sub(seed, 200), nodes = Array.from({ length: CELLS }, (_, i) => i), reap = {};
    REAP_MONTHS.forEach(m => { reap[m] = nodes.splice((rr() * nodes.length) | 0, 1)[0]; });   // 師父瞄準的節點
    const s = { seed, tutorial, deep, month: 1, power: 0, human: deep ? HSTART : HMAX, graph, strike, grew: 0, cells: withGraph(Array.from({ length: CELLS }, (_, i) => (graph.order.indexOf(i) < OPEN0 ? null : { id: 'closed' })), graph), reap, need: { ...NEEDS[deep ? 'deep' : 'shallow'] }, trials, events,
      event: null, gorged: null, spent: false, shield: false, bonds: {}, serial: 0, harvest: 0, blood: 0, peakBlight: 0, over: null, history: [] };
    if (tutorial) Object.assign(s, { events: { ...GUIDE.events }, trials: { 6: 'thunder', 12: 'thunder' }, need: { ...GUIDE.need, 18: s.need[18] }, reap: { ...GUIDE.reap } });
    return s;
  }

  // ── 地形：16 顆圓球隨機撒在橢圓內，只連「兩點之間沒有第三點擋住」的點對（Gabriel 圖，連線不交叉），再補到連通且每點至少 2 個鄰居 ──
  const D2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
  function cross(a, b, c, d) { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; }
  function makeGraph(seed) {
    const r = sub(seed, 300), R = 42, MIN = 19, pts = [];
    for (let k = 0; k < CELLS; k++) { const ang = r() * 2 * Math.PI, rad = Math.sqrt(r()); pts.push([50 + R * rad * Math.cos(ang), 50 + R * rad * Math.sin(ang)]); }
    // 互相推開，讓圓球不重疊也不擠成一團
    for (let it = 0; it < 120; it++) {
      for (let i = 0; i < CELLS; i++) for (let j = i + 1; j < CELLS; j++) {
        const dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1], d = Math.hypot(dx, dy) || .01;
        if (d < MIN) { const k = (MIN - d) / 2 / d; pts[i][0] -= dx * k; pts[i][1] -= dy * k; pts[j][0] += dx * k; pts[j][1] += dy * k; }
      }
      for (const p of pts) { const d = Math.hypot(p[0] - 50, p[1] - 50); if (d > R) { p[0] = 50 + (p[0] - 50) * R / d; p[1] = 50 + (p[1] - 50) * R / d; } }
    }
    // 編號：先依高度分成四列，每列由左到右，讓編號大致有閱讀順序
    pts.sort((p, q) => p[1] - q[1]);
    const P = []; for (let k = 0; k < 4; k++) P.push(...pts.slice(k * 4, k * 4 + 4).sort((p, q) => p[0] - q[0]));
    const adj = P.map(() => new Set()), link = (i, j) => { adj[i].add(j); adj[j].add(i); }, unlink = (i, j) => { adj[i].delete(j); adj[j].delete(i); };
    const edgeCount = () => adj.reduce((n, s) => n + s.size, 0) / 2;
    const connected = () => { const seen = new Set([0]), st = [0]; while (st.length) for (const j of adj[st.pop()]) if (!seen.has(j)) { seen.add(j); st.push(j); } return seen.size === CELLS; };
    // 只連兩點之間沒有第三點擋住的點對（Gabriel 圖：連線不交叉）
    for (let i = 0; i < CELLS; i++) for (let j = i + 1; j < CELLS; j++) if (P.every((m, k) => k === i || k === j || D2(P[i], m) + D2(P[j], m) >= D2(P[i], P[j]))) link(i, j);
    const edges = () => { const e = []; adj.forEach((s, i) => s.forEach(j => { if (i < j) e.push([i, j]); })); return e; };
    const shuffle = l => { for (let k = l.length - 1; k > 0; k--) { const m = (r() * (k + 1)) | 0; [l[k], l[m]] = [l[m], l[k]]; } return l; };
    // 拆到目標邊數（26–28，平均度數約 3.25–3.5）；每點至少 2、至多 5 個鄰居，保持連通
    const target = 26 + ((r() * 3) | 0);
    for (const [i, j] of shuffle(edges())) {
      if (edgeCount() <= target && adj.every(s => s.size <= 5)) break;
      const over = adj[i].size > 5 || adj[j].size > 5;
      if (edgeCount() <= target && !over) continue;
      if (adj[i].size <= 2 || adj[j].size <= 2) continue;
      unlink(i, j); if (!connected()) link(i, j);
    }
    const crossing = (i, j) => edges().some(([a, b]) => a !== i && a !== j && b !== i && b !== j && cross(P[i], P[j], P[a], P[b]));
    const pairs = []; for (let i = 0; i < CELLS; i++) for (let j = i + 1; j < CELLS; j++) if (!adj[i].has(j)) pairs.push([D2(P[i], P[j]), i, j]);
    pairs.sort((x, y) => x[0] - y[0]);
    for (const [, i, j] of pairs) { if (edgeCount() >= target && adj.every(s => s.size >= 2)) break; if (adj[i].size < 5 && adj[j].size < 5 && (edgeCount() < target || adj[i].size < 2 || adj[j].size < 2) && !crossing(i, j)) link(i, j); }
    // 開闢順序：從連得最多的球往外長，已開的區域永遠連通
    const hub = adj.reduce((k, a, i) => (a.size > adj[k].size ? i : k), 0), order = [hub], seen = new Set(order), front = [...adj[hub]];
    front.forEach(j => seen.add(j));
    while (order.length < CELLS) { const j = front.splice((r() * front.length) | 0, 1)[0]; order.push(j); for (const k of adj[j]) if (!seen.has(k)) { seen.add(k); front.push(k); } }
    return { pos: P.map(p => p.map(v => +v.toFixed(1))), adj: adj.map(s => [...s].sort((x, y) => x - y)), order };
  }
  function widen(graph, seed) {
    const r = sub(seed, 8300), pos = graph.pos.map(p => p.slice()), R = 46, MIN = 16.5;
    // 新球放在離別人最遠的地方，再互相推開
    while (pos.length < FEAST.cells) {
      let best = null, far = -1;
      for (let k = 0; k < 60; k++) { const a = r() * 2 * Math.PI, d = R * Math.sqrt(r()), p = [50 + d * Math.cos(a), 50 + d * Math.sin(a)], m = Math.min(...pos.map(q => D2(p, q))); if (m > far) { far = m; best = p; } }
      pos.push(best);
    }
    for (let it = 0; it < 200; it++) {
      for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
        const dx = pos[j][0] - pos[i][0], dy = pos[j][1] - pos[i][1], d = Math.hypot(dx, dy) || .01;
        if (d < MIN) { const k = (MIN - d) / 2 / d; pos[i][0] -= dx * k; pos[i][1] -= dy * k; pos[j][0] += dx * k; pos[j][1] += dy * k; }
      }
      for (const p of pos) { const d = Math.hypot(p[0] - 50, p[1] - 50); if (d > R) { p[0] = 50 + (p[0] - 50) * R / d; p[1] = 50 + (p[1] - 50) * R / d; } }
    }
    const P = pos.map(p => p.map(v => +v.toFixed(1))), adj = P.map((p, i) => new Set(graph.adj[i] || [])), edges = () => { const e = []; adj.forEach((s, i) => s.forEach(j => { if (i < j) e.push([i, j]); })); return e; };
    const pairs = []; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) if (!adj[i].has(j)) pairs.push([D2(P[i], P[j]), i, j]);
    pairs.sort((x, y) => x[0] - y[0]);
    let n = edges().length;
    for (const [, i, j] of pairs) {
      const lonely = adj[i].size < 2 || adj[j].size < 2;
      if (!lonely && (n >= FEAST.veins || adj[i].size >= 7 || adj[j].size >= 7)) continue;
      if (edges().some(([a, b]) => a !== i && a !== j && b !== i && b !== j && cross(P[i], P[j], P[a], P[b]))) continue;
      adj[i].add(j); adj[j].add(i); n++;
    }
    return { ...graph, pos: P, adj: adj.map(s => [...s].sort((x, y) => x - y)) };
  }
  const withGraph = (cells, g) => { cells.g = g; return cells; };
  const nb = (cells, i) => cells.g.adj[i];
  function neighbors(i) {
    const x = i % SIZE, y = (i / SIZE) | 0, out = [];
    if (y > 0) out.push(i - SIZE);
    if (x < SIZE - 1) out.push(i + 1);
    if (y < SIZE - 1) out.push(i + SIZE);
    if (x > 0) out.push(i - 1);
    return out;
  }
  const isOrgan = o => !!o && o.id !== 'scar' && o.id !== 'closed' && o.id !== 'master';
  const make = (s, id) => ({ id, age: 0, eaten: 0, boost: 0, born: ++s.serial, ...(id === 'keep' && s.spent ? { fake: true } : {}) });
  const organsAt = (cells, i) => nb(cells, i).filter(j => isOrgan(cells[j]));
  const emptyAt = (cells, i) => nb(cells, i).filter(j => !cells[j]);

  function baseOutput(cells, i) {
    const o = cells[i], full = organsAt(cells, i).length, free = emptyAt(cells, i).length;
    switch (o.id) {
      case 'grass': return Math.min(5, 2 + Math.floor(cells[i].age / 2));
      case 'eye': return 1 + Math.floor(1.5 * free);
      case 'mouth': return 3 * Math.min(3, full);
      case 'bud': return 2 + organsAt(cells, i).filter(j => cells[j].id === 'bud').length;
      case 'embryo': return Math.min(9, o.age + 1);
      case 'keep': return 1;
      case 'bowl': return 1;
      case 'thread': return 1 + full;
      case 'lotus': return 6;
      case 'stink': return 3;
      case 'treasure': return 2;
      case 'fiend': return 20;
      case 'glutton': return Math.min(30, 6 + 5 * o.eaten);
      case 'pact': return 22;
      case 'chaos': return 12;
      case 'sink': return 8;
      case 'veins': return 8;
      case 'echo': return 6;
      case 'debt': return 4;
      case 'matchmaker': return 6 + 3 * Math.min(4, full);
      case 'miasma': return 6;
      case 'gestate': return Math.min(30, 14 + o.age);
      case 'monk': return 16;
      case 'grove': return 3 * organsAt(cells, i).filter(j => cells[j].id === 'grass').length;
      case 'void': return Math.min(24, 4 * cells.filter(x => !x).length);
      case 'doll': return 8;
      case 'gu': return 30;
      case 'reunion': return 10;
      case 'meal': return 4;
      case 'decoy': return 5;
      case 'parrot': return 6;
      case 'tower': return 2;
      case 'censer': return 4;
      case 'palace': return 14;
      case 'quilt': return 3 * new Set(cells.filter(isOrgan).map(o => o.id)).size;
      case 'demon': return 6;
      case 'bone': return full;
      case 'tongue': return 3 + o.eaten;
      case 'paper': return 1;
      case 'face': return 4 + 3 * full;
      case 'ghost': return Math.min(18, 6 + o.age);
      case 'idol': return 10;
      case 'self': return 3;
      case 'maw': return 5 + 3 * free;
      case 'eyes': return 2 + cells.filter(isOrgan).length;
      case 'elder': return 7;
      case 'zhi': return 9;
      case 'fungus': return 5;
      case 'slander': return 3 * full;
      case 'infant': return Math.min(14, 5 + o.age);
      case 'shadow': return 6;
      case 'whisper': return 12;
      case 'relic': return 5;
      case 'masks': return 8 + 4 * full;
      case 'truth': return 14;
      case 'usurp': return 24;
      case 'devil': return 4;
      case 'blank': return 2;
      case 'curse': return 1;
      default: return 0;
    }
  }
  function outputs(cells) {
    const out = cells.map((o, i) => (isOrgan(o) && !o.asleep && o.id !== 'mirror' ? baseOutput(cells, i) + o.boost : 0));
    cells.forEach((o, i) => {
      if (o && o.id === 'mirror' && !o.asleep) out[i] = o.boost + Math.max(0, ...organsAt(cells, i).filter(j => cells[j].id !== 'mirror').map(j => out[j]));
    });
    cells.forEach((o, i) => { if (o && o.id === 'bowl' && !o.asleep) organsAt(cells, i).forEach(j => { out[j] = Math.max(0, out[j] - 1); }); });
    // 膿眼讓周圍的東西都做不了事
    cells.forEach((o, i) => { if (o && o.id === 'pus' && !o.asleep) organsAt(cells, i).forEach(j => { out[j] = Math.max(0, out[j] - 3); }); });
    // 惡胎踢得大家都醒著
    if (rule(cells, 'fiend')) cells.forEach((o, i) => { if (isOrgan(o) && !o.asleep) out[i] += 2; });
    // 墜胎：沉到底的比較肥。亂脈：鄰居越多越肥
    if (rule(cells, 'sink')) cells.forEach((o, i) => { if (isOrgan(o) && !o.asleep && !nb(cells, i).some(j => !cells[j] && cells.g.pos[j][1] > cells.g.pos[i][1])) out[i] += 3; });
    if (rule(cells, 'veins')) cells.forEach((o, i) => { if (isOrgan(o) && !o.asleep) out[i] += organsAt(cells, i).length; });
    // 師父旁邊的黑脈：養分多；收了他做徒弟的那件再翻倍
    if (cells.g && cells.g.ghost) cells.forEach((o, i) => { if (!out[i]) return; if (nb(cells, i).some(j => cells[j] && cells[j].id === 'master')) out[i] = Math.floor(out[i] * GHOST.black); if (o.pupil) out[i] *= 2; });
    return out;
  }
  // 二階孽緣改掉規則：醒著才算數
  const rule = (cells, id) => cells.some(o => o && o.id === id && !o.asleep);
  const flip = cells => (rule(cells, 'pact') ? -1 : 1);
  const gorgeExtra = cells => (rule(cells, 'glutton') ? 0 : 2);
  // 吞下這一件的人性變化。詭道之後，狂吞另扣的那幾點不跟著死契反轉（否則每月狂吞就是白賺人性）
  const eatDelta = (s, id, extra) => { const f = flip(s.cells); return -(ORGANS[id].cost * f + extra * (s.guest ? 1 : f)) || 0; };
  const WARDS = ['bone', 'idol', 'relic', 'truth', 'monk', 'tower', 'censer'];   // 鎮得住鄰居、長舌咬不動
  const guarded = (cells, i) => organsAt(cells, i).some(j => !cells[j].asleep && WARDS.includes(cells[j].id));
  const stinky = (cells, j) => organsAt(cells, j).some(k => !cells[k].asleep && cells[k].id === 'stink');   // 腐臭的鄰居：沒人下得了口
  const preyOf = (cells, i) => organsAt(cells, i).find(j => !cells[j].asleep && !WARDS.includes(cells[j].id) && !stinky(cells, j) && !partner(cells, j, 'tongue'));
  const strongest = cells => { const out = outputs(cells); let k = -1; cells.forEach((o, i) => { if (isOrgan(o) && !o.asleep && (k < 0 || out[i] > out[k])) k = i; }); return k; };

  // 肚子裡最早的那支髮簪才是娘的
  const fakeKeep = (cells, i) => !!cells[i].fake || cells.some(o => o && o.id === 'keep' && !o.fake && o.born < cells[i].born);
  const partner = (cells, i, id) => recipeOf(id, cells[i].id, cells.g.ghost);
  // 娘的合成物（另一個你、嬰靈）同時只能有一件，疊不起來
  const MOM = ['self', 'infant'];
  const prime = (cells, i) => isOrgan(cells[i]) && !cells[i].asleep && cells[i].id !== 'bud';
  const victimOf = (cells, target) => {
    const paper = [target, ...nb(cells, target)].find(j => prime(cells, j) && cells[j].id === 'paper');
    if (paper !== undefined) return paper;   // 紙人像人，他先抓它
    // 沾了腐臭的最後才摘：先挑不臭的；都臭才摘臭的
    if (prime(cells, target) && !stinky(cells, target)) return target;
    let k = -1; for (const j of nb(cells, target)) if (prime(cells, j) && !stinky(cells, j) && (k < 0 || cells[j].born > cells[k].born)) k = j;
    if (k >= 0) return k;
    if (prime(cells, target)) return target;
    for (const j of nb(cells, target)) if (prime(cells, j) && (k < 0 || cells[j].born > cells[k].born)) k = j;
    return k;
  };

  // 相鄰且能纏在一起的配對（每件詭物一次只纏一個）
  function pairs(cells) {
    const used = new Set(), out = [];
    cells.forEach((o, i) => {
      if (!isOrgan(o) || o.asleep || used.has(i)) return;
      const ok = k => { const r = partner(cells, k, o.id); return r && !(MOM.includes(r) && (cells.some(x => x && x.id === r) || out.some(p => p[2] === r))); };
      const j = organsAt(cells, i).find(k => !used.has(k) && !cells[k].asleep && ok(k));
      if (j !== undefined) { used.add(i); used.add(j); out.push([i, j, recipeOf(o.id, cells[j].id, cells.g.ghost), `${o.born}-${cells[j].born}`]); }
    });
    return out;
  }

  // 紅娘牽線：挑一對隔著空格的搭檔（只算能合成好東西的），把其中一件往另一件挪一格。已經在糾纏中的不拆
  function matchMove(cells, rot = false, moved) {
    const busy = new Set(); pairs(cells).forEach(p => { busy.add(p[0]); busy.add(p[1]); });
    const distFrom = src => { const d = new Array(cells.length).fill(Infinity); d[src] = 0; const q = [src]; for (let h = 0; h < q.length; h++) for (const k of nb(cells, q[h])) if (d[k] === Infinity) { d[k] = d[q[h]] + 1; q.push(k); } return d; };
    const live = []; cells.forEach((o, i) => { if (isOrgan(o) && !o.asleep) live.push(i); });
    const cand = [];
    for (const a of live) for (const b of live) {
      if (cells[a].born >= cells[b].born) continue;
      const r = recipeOf(cells[a].id, cells[b].id, cells.g.ghost);
      if (rot ? !(r && BLIGHTS.includes(r) && BLIGHTS.includes(cells[a].id) && BLIGHTS.includes(cells[b].id)) : (!r || BLIGHTS.includes(r) || MOM.includes(r) && cells.some(x => x && x.id === r))) continue;
      const d = distFrom(b); if (d[a] > 1 && d[a] < Infinity) cand.push([d[a], cells[a].born, a, b]);
    }
    cand.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    for (const [, , a, b] of cand) for (const [m, t] of [[a, b], [b, a]]) {
      if (busy.has(m) || (moved && moved.has(cells[m].born))) continue;
      const d = distFrom(t), k = emptyAt(cells, m).find(e => d[e] < d[m]);
      if (k !== undefined) return { m, k, t };
    }
    return null;
  }

  // action：{type:'event', pick:'a'|'b'}｜{type:'gorge', offer, cell}｜{type:'eat', offer, cell}｜{type:'rest'}｜{type:'cut', cell}｜{type:'wait'}
  function legal(s, a) {
    if (a.type === 'ascend') return canAscend(s);
    if (a.type === 'host') return canHost(s);
    if (s.over) return false;
    if (a.type === 'wait') return true;
    if (s.event) return a.type === 'event' && (a.pick === 'a' || a.pick === 'b');
    if (a.type === 'eat' || a.type === 'gorge') {
      if (a.type === 'gorge' && s.gorged !== null) return false;
      return [0, 1, 2].includes(a.offer) && a.offer !== s.gorged && a.cell >= 0 && a.cell < s.cells.length && !s.cells[a.cell];
    }
    if (a.type === 'cut') return isOrgan(s.cells[a.cell]);
    const G = s.ghost;
    if (a.type === 'feed') return !!G && !G.debt;   // 欠著的時候不能再餵
    if (a.type === 'aim') return !!G && !G.aimed && G.host.length > 1 && !!(s.trials[s.month] || s.trials[s.month + 1]);
    if (a.type === 'pin') return !!G && !G.wait && !G.host.includes(a.cell) && openCell(s.cells, a.cell) && !G.pins.some(p => p.cell === a.cell && p.until > s.month) && G.host.some(i => s.graph.adj[i].includes(a.cell));
    return a.type === 'rest' && !rule(s.cells, 'glutton') && (a.sleep === undefined || isOrgan(s.cells[a.sleep]));
  }

  const LABELS = '甲乙丙丁戊己庚辛壬癸子丑寅卯辰午未申酉戌亥乾坤艮';   // 位置標記；前 16 個是凡間的丹田（略過和己太像的巳），其餘是詭道之後撐大的
  const at = i => LABELS[i];

  function step(state, a, blind = false) {   // trials 與 need 會被「雷劫提前」改寫，下面一併複製
    if (!legal(state, a)) throw new Error('不合法的行動');
    const s = { ...state, cells: withGraph(state.cells.map(o => o && { ...o }), state.graph), need: { ...state.need }, trials: { ...state.trials }, bonds: { ...state.bonds }, history: state.history.slice() };
    s.grew = 0;
    if (s.sky) { s.sky = { ...s.sky }; s.graph = cloneGraph(s.graph); s.cells.g = s.graph; }
    if (s.guest) { s.guest = { ...s.guest }; s.graph = cloneGraph(s.graph); s.cells.g = s.graph; }
    if (s.ghost) { s.ghost = { ...s.ghost, stage: ghostStage(state), host: s.ghost.host.slice(), pins: s.ghost.pins.map(p => ({ ...p })) }; s.graph = cloneGraph(s.graph); s.cells.g = s.graph; }
    const ev = [], say = (text, o = {}) => ev.push({ text, ...o });
    // 畫面分段播放用：每個階段結束時記下盤面快照與事件切點，不影響規則
    let cut = 0;
    const marks = [], mark = (name, extra) => marks.push({ name, upto: (cut = ev.length), cells: withGraph(s.cells.map(o => o && { ...o }), s.graph), power: s.power, human: s.human, ...extra });
    const nm = i => `${s.cells[i].id === 'keep' && fakeKeep(s.cells, i) ? '後娘的髮簪' : ORGANS[s.cells[i].id].name}(${at(i)})`;
    const before = { power: s.power, human: s.human };
    let waste = 0;   // 超過人性上限而白白浪費的點數
    const log = gain => {
      s.last = { gain, dp: s.power - before.power, dh: s.human - before.human, wasted: waste, events: ev, action: a, marks };
      s.history.push({ month: state.month, action: a, offers: offers(state), event: state.event, gain, power: s.power, human: s.human, events: ev.map(e => e.text) });
    };
    let burned = false;
    const die = () => {
      if (s.human > 0) return;
      // 借命：先記帳，下一道雷收（利息在每個月底算）
      if (rule(s.cells, 'debt')) { const owed = (1 - s.human) * FEAST.debt; s.debt = (s.debt || 0) + owed; s.human = 1; say(`借命借你一口氣，記帳 ${owed}（共欠 ${s.debt}）`, { kind: 'bad' }); return; }
      const p = s.cells.findIndex(o => o && o.id === 'paper'), q = s.cells.findIndex(o => o && o.id === 'doll');
      if (q >= 0) { say('替身偶替你燒了，人性回到 8', { cell: q, kind: 'good' }); s.cells[q] = null; s.human = 8; s.harvest++; burned = true; }
      else if (p >= 0) { say('紙替身替你燒了，人性回到 4', { cell: p, kind: 'good' }); s.cells[p] = null; s.human = 4; s.harvest++; burned = true; }
      else if (s.tutorial) { s.human = 1; say('你猛地咬住舌頭，硬是撐住了。', { kind: 'omen', held: true }); }
      else { s.human = 0; s.over = { win: false, why: s.ghost ? 'ghost_lost' : 'beast' }; }
      if (s.over && !s.sky && !s.ghost && !s.guest && s.month > 12 && s.power >= s.need[MONTHS]) s.over.why = 'ghost';   // @結局別名：道行夠深時化詭，只換結局不改規則
    };
    const nextNeed = d => { s.need[nextTrial(s.month, s.trials)] += d; };
    // 腹中造成的人性加減都走這裡（死契醒著時整個反過來）
    const hum = n => { const d = n * flip(s.cells); s.human += d; return d; };
    const sg = d => (d > 0 ? '+' + d : '−' + -d);

    if (a.type === 'ascend') {
      s.graph = cloneGraph(s.graph); s.cells.g = s.graph;
      s.sky = { k: 1, from: s.power, need: s.power, bank: 0, idle: 0, veins: edgesOf(s.graph.adj).length, first: s.over.why, marks: null };
      s.over = null; s.event = null; s.gorged = null; s.shield = false; s.misses = 0;
      s.cells.forEach(o => { if (o) delete o.asleep; });
      s.month = MONTHS + 1; skyCycle(s);
      say('你走進天門。', { kind: 'omen', gate: true });
      log(0);
      return s;
    }

    if (a.type === 'host') {
      s.graph = cloneGraph(s.graph); s.cells.g = s.graph;
      s.cells.forEach(o => { if (o) delete o.asleep; });
      s.guest = { meals: 0 };
      s.over = null; s.gorged = null; s.shield = false; s.misses = 0; s.human = FEAST.human; s.month = FEAST.start; s.event = null; s.reap = {}; s.bonds = {};
      s.graph = widen(s.graph, s.seed);
      const cells = s.cells.map(o => (o && o.id === 'closed' ? null : o));
      while (cells.length < FEAST.cells) cells.push(null);
      s.cells = withGraph(cells, s.graph);
      s.trials = {}; Object.entries(FEAST.need).forEach(([m, n]) => { s.trials[m] = 'thunder'; s.need[m] = s.power + n; });
      say('師父在你肚子裡住下了。從那天起，你管不住自己的嘴。', { kind: 'omen', gate: true });
      mark('widen');
      // 撐開的動靜招來天雷：原本養的東西劈掉八成，騰出地方給孽緣爬
      const r = sub(s.seed, 8400), held = shuffled(r, s.cells.map((o, i) => i).filter(i => isOrgan(s.cells[i])));
      say('撐開的聲音太大，天雷循聲劈了下來', { kind: 'bad' });
      for (const i of held.slice(0, Math.round(held.length * FEAST.smite)).sort((a, b) => a - b)) { say(`雷劈掉了${nm(i)}`, { cell: i, kind: 'bad', shatter: true }); s.cells[i] = null; }
      mark('smite');
      fit(s, say);
      mark('fit');
      before.human = s.human;   // 住下前人性已經歸零，不把回到起點算成增加
      log(0);
      return s;
    }
    if (a.type === 'aim') {
      const m = nextNeedMonth(s);
      s.need[m] = Math.round(s.need[m] * GHOST.aim); s.ghost.aimed = true;
      say('你把下一道雷指向他。這一劫的門檻高了兩成', { kind: 'omen' });
      log(0);
      return s;
    }

    if (a.type === 'event') {
      const id = s.event, e = EVENTS[id], A = a.pick === 'a';
      say(`${e.title}：你選擇「${e[a.pick][0]}」`, { kind: 'omen' });
      if (id === 'skin') { if (A) { s.human -= 1; s.power += 35; const k = s.cells.findIndex(o => !o); if (k >= 0) { s.cells[k] = { id: 'scar' }; say(`${at(k)} 成了一塊疤`, { cell: k, kind: 'bad' }); } } else nextNeed(20); }
      if (id === 'soil') { if (A) { s.human -= 3; s.cells.forEach(o => { if (isOrgan(o)) o.boost++; }); } else s.human += 1; }
      if (id === 'name') {
        if (A) { s.human += 3; const out = outputs(s.cells); let k = -1; s.cells.forEach((o, i) => { if (isOrgan(o) && (k < 0 || out[i] < out[k])) k = i; }); if (k >= 0) { say(`${nm(k)}走了`, { cell: k, kind: 'bad' }); s.cells[k] = null; } }
        else { s.human -= 1; s.power += 20; }
      }
      if (id === 'ash') { if (A) { s.human -= 1; const k = s.cells.findIndex(o => !o); if (k >= 0) { s.cells[k] = make(s, 'elder'); say(`前人在 ${at(k)} 睜開了眼`, { cell: k, kind: 'bad' }); } } else s.human += 1; }
      if (id === 'altar') { if (A) { const k = strongest(s.cells); if (k >= 0) { const v = outputs(s.cells)[k] * 5; say(`${nm(k)}被拿走了，修為 +${v}`, { cell: k, kind: 'bad' }); s.power += v; s.cells[k] = null; } } else s.human -= 1; }
      if (id === 'charm') { if (A) { s.human -= 1; s.shield = true; } else { s.human += 1; s.power += 10; } }
      if (id === 'bone') { if (A) { s.human -= s.tutorial ? 2 : 3; /* 引導局固定要吞，代價維持原本 */ const k = s.cells.findIndex(o => !o); if (k >= 0) { s.cells[k] = make(s, 'bone'); say(`佛骨在 ${at(k)} 坐了下來`, { cell: k, kind: 'good' }); } } else s.human += 2; }
      if (id === 'hunger') {
        if (A) {
          s.human -= 1; const out = outputs(s.cells); let k = -1; s.cells.forEach((o, i) => { if (isOrgan(o) && (k < 0 || out[i] < out[k])) k = i; });
          if (k >= 0) { say(`${nm(k)}被分食了`, { cell: k, kind: 'bad' }); s.cells[k] = null; s.cells.forEach(o => { if (isOrgan(o)) o.boost += 2; }); }
        } else { s.human += 1; s.power = Math.max(0, s.power - 10); }
      }
      if (id === 'early') {
        if (A) { s.early = s.month; s.trials[s.month] = 'thunder'; s.need[s.month] = Math.round(s.need[MONTHS] * EARLY); delete s.trials[MONTHS]; say(`末劫提前到本月運轉後，修為要到 ${s.need[s.month]}`, { kind: 'omen' }); }
        else s.human += 1;
      }
      if (id === 'child') { if (A) { s.human += 2; nextNeed(25); } else { s.human -= 2; s.power += 40; } }
      if (id === 'lamp') { if (A) { s.human -= 2; const k = s.cells.findIndex(o => !o); if (k >= 0) { s.cells[k] = make(s, 'lamp'); say(`命燈在 ${at(k)} 亮了起來`, { cell: k, kind: 'good' }); } } else { s.human += 1; s.power += 10; } }
      if (id === 'glass') { if (A) { s.power += 30; s.human -= 2; } else { s.human += 2; nextNeed(20); } }
      if (e.ghost) {
        const G = s.ghost, m = nextNeedMonth(s), grow1 = () => { const j = hostTarget(s); if (j !== undefined) { s.cells[j] = { id: 'master' }; G.host.push(j); } return j; };
        if (id === 'g_pupil') {
          if (A) { const out = outputs(s.cells), k = s.cells.map((o, i) => i).filter(i => isOrgan(s.cells[i]) && !WARDS.includes(s.cells[i].id)).sort((x, y) => out[y] - out[x] || x - y)[0]; if (k === undefined) say('你肚裡沒有他看得上的。他嘆了口氣'); else { s.cells[k].pupil = true; say(`${nm(k)}朝他磕了三個頭`, { cell: k }); } }
          else { G.count = Math.max(1, G.count - 1); say('他背過身去，提早開始數'); }
        }
        if (id === 'g_move') {
          if (A) { const j = hostTarget(s); if (j === undefined) say('他轉了一圈，沒地方可搬'); else { const gone = G.host.shift(); s.cells[gone] = null; s.cells[j] = { id: 'master' }; G.host.push(j); say(`他從 ${at(gone)} 搬到了 ${at(j)}`, { cell: j, from: gone, kind: 'omen' }); } }
          else { G.debt = 1; say('「那為師就地擴一擴。」'); }
        }
        if (id === 'g_birthday') {
          if (A) { const gift = Math.max(150, outputs(s.cells).reduce((x, y) => x + y, 0) * 2); s.power += gift; G.count = GHOST.period; say(`他笑得合不攏嘴，賞了你 ${gift} 修為`, { kind: 'good' }); }
          else summon(s, Object.keys(OMENS)[(sub(s.seed, 7800 + s.month)() * 3) | 0], say);
        }
        if (id === 'g_teach') { if (A) { s.power += 200; const j = grow1(); say(j === undefined ? '熱氣灌進來' : `熱氣灌進來；他胖到了 ${at(j)}`, { cell: j, kind: 'omen' }); } else say('他把本事又嚥回去了'); }
        if (id === 'g_will') {
          if (A) { G.count += 2; say('你一筆一筆記完。他睡著了', { kind: 'good' }); }
          else { const live = G.pins.findIndex(p => p.until > s.month); if (live >= 0) { say(`${at(G.pins[live].cell)} 的銀針掉了`, { kind: 'bad' }); G.pins.splice(live, 1); } else { G.wait = GHOST.pinWait; say('他拔走了你手裡那根針', { kind: 'bad' }); } }
        }
        if (id === 'g_mirror') {
          if (A) { if (m) s.need[m] += 150; if (G.host.length > 1) { const j = G.host.pop(); s.cells[j] = null; say(`「……這是誰？」他從 ${at(j)} 縮了回去`, { cell: j, kind: 'good' }); } else say('他看了很久，什麼也沒說'); }
          else say('「小氣。」');
        }
        if (G.host.length >= GHOST.limit) s.over = { win: false, why: 'ghost_full' };
      }
      const marks_ = s.sky && s.sky.marks;
      if (marks_) {
        const m = { balls: marks_.balls.slice(), veins: marks_.veins.slice() }, r = sub(s.seed, 7300 + s.sky.k);
        const spare = () => { if (m.balls.length > 1) m.balls.splice(1 + ((r() * (m.balls.length - 1)) | 0), 1); };
        const more = () => { const rest = s.graph.pos.map((p, i) => i).filter(i => openCell(s.cells, i) && !m.balls.includes(i)); if (rest.length) m.balls.push(rest[(r() * rest.length) | 0]); };
        if (id === 'strings') { if (A) { s.human -= 2; spare(); } else { s.human += 2; m.veins.push(...shuffled(r, edgesOf(s.graph.adj).filter(([x, y]) => !m.veins.some(v => v[0] === x && v[1] === y))).slice(0, 2)); } }
        if (id === 'blocks') { if (A) Object.assign(m, doom(s, r)); else s.human += 1; }
        if (id === 'offering') { if (A) { s.power += 100; s.human -= 2; } else { s.human += 2; nextNeed(50); } }
        if (id === 'comb') { if (A) { s.human += 4; const k = strongest(s.cells); if (k >= 0) { s.cells[k].asleep = true; say(`${nm(k)}睡著了`, { cell: k }); } } else s.power += 60; }
        if (id === 'shroud') { if (A) { spare(); nextNeed(60); } else { s.power += 100; more(); } }
        s.sky.marks = m;
      }
      s.event = null;
      if (s.human > HMAX) waste = s.human - HMAX;
      s.human = Math.min(HMAX, s.human); die(); log(0);
      return s;
    }

    const list = offers(s);
    if (a.type === 'eat' || a.type === 'gorge') {
      const id = list[a.offer], extra = a.type === 'gorge' ? gorgeExtra(s.cells) : 0;
      s.cells[a.cell] = make(s, id);
      const paid = eatDelta(s, id, extra);
      s.human += paid;
      say(`${a.type === 'gorge' ? '你忍不住又吞下' : '吞下'}${nm(a.cell)}${paid ? `，人性 ${sg(paid)}` : ''}`, { cell: a.cell, kind: a.type });
      if (a.type === 'gorge') { s.harvest++; s.gorged = a.offer; die(); log(0); return s; }
    } else if (a.type === 'rest') {
      if (a.sleep !== undefined) {
        const lull = s.cells[a.sleep];
        lull.asleep = true;
        if (lull.id === 'infant') { const d = hum(1); say(`你哼著不成調的歌，${nm(a.sleep)}打了個小小的嗝，睡著了。人性 ${sg(d)}`, { cell: a.sleep, kind: d > 0 ? 'good' : 'bad' }); }
        else say(`你哼著歌，把${nm(a.sleep)}哄睡了`, { cell: a.sleep });
      }
      const k = s.cells.findIndex(o => o && o.id === 'blank' && !o.asleep);
      if (k >= 0) say(`你靜坐，可是想不起自己的名字。${nm(k)}把它舔掉了`, { cell: k, kind: 'bad' });
      else { const d = hum(2); say(`你靜坐，默念自己的名字，人性 ${sg(d)}`, { kind: d > 0 ? 'good' : 'bad' }); }
    }
    else if (a.type === 'feed') {
      const k = s.cells.findIndex(o => o && o.id === 'meal');
      if (k >= 0) { say(`你把${nm(k)}端給他。他吃得乾乾淨淨，沒記帳`, { cell: k, kind: 'good' }); s.cells[k] = null; }
      else { s.ghost.debt = 1; say('你餵了他。他很滿意，記下一筆', { kind: 'bad' }); }
      s.ghost.bonus++; s.ghost.count = GHOST.period + 1;
    }
    else if (a.type === 'pin') { s.ghost.pins = s.ghost.pins.filter(p => p.until > s.month); s.ghost.pins.push({ cell: a.cell, until: s.month + GHOST.pinFor }); s.ghost.wait = GHOST.pinWait; say(`你一針封住了通往 ${at(a.cell)} 的血脈`, { cell: a.cell, kind: 'good' }); }
    else if (a.type === 'cut') { s.harvest++; const who = nm(a.cell); s.cells[a.cell] = null; const d = hum(-1); say(`你剜出了${who}，人性 ${sg(d)}`, { cell: a.cell, kind: d > 0 ? 'good' : 'bad' }); }

    mark('act');
    // 一、產出（同時結算）。人性低時詭物更賣力
    const lost = s.human <= LOST;
    const out = outputs(s.cells), bornAt = s.cells.map(o => o && o.born);
    let gain = out.reduce((x, y) => x + y, 0);
    if (s.ghost) gain += s.ghost.host.length * (GHOST.power + s.ghost.bonus);
    if (lost) gain = Math.floor(gain * 1.2);

    // 二、週期效果
    // 依「吞下的先後」從最早吞下的開始逐件發作（不看位置字母）；中途被吃掉、搬走的，輪到時找它現在的位置
    const acting = s.cells.filter(o => isOrgan(o) && !o.asleep).sort((x, y) => x.born - y.born).map(o => [-1, o]);
    acting.forEach(([, o]) => o.age++);
    const flush = name => { if (ev.length > cut) mark(name); };
    for (const [, o] of (rule(s.cells, 'echo') ? acting.flatMap(x => [x, x]) : acting)) {
      flush('effect');
      const i = s.cells.indexOf(o);
      if (i < 0) continue;
      const def = ORGANS[o.id];
      if (!def.every || o.age % def.every) continue;
      const safe = o.id !== 'idol' && guarded(s.cells, i);
      const lose = (text, n = 1) => { if (safe) say(`${nm(i)}${text}，被經聲壓住了`, { cell: i }); else { const d = hum(-n); say(`${nm(i)}${text}，人性 ${sg(d)}`, { cell: i, kind: d > 0 ? 'good' : 'bad' }); } };
      const gift = (text, n) => { const d = hum(n); say(`${nm(i)}${text}，人性 ${sg(d)}`, { cell: i, kind: d > 0 ? 'good' : 'bad' }); };
      if (o.id === 'matchmaker') {
        if (o.age % 4 === 0) lose('牽線牽到了你身上');
        const mv = matchMove(s.cells);
        if (mv) { const who = nm(mv.m), mate = nm(mv.t); s.cells[mv.k] = s.cells[mv.m]; s.cells[mv.m] = null; say(`${nm(i)}牽著${who.replace(/\(.\)$/, '')}往${mate}走，到了 ${at(mv.k)}`, { cell: mv.k, from: mv.m, kind: 'omen' }); }
      }
      if (o.id === 'devil') lose('在裡面踢你，一下比一下準', 2);
      if (o.id === 'tumor') { const j = emptyAt(s.cells, i)[0]; if (j !== undefined) { s.cells[j] = { id: 'scar' }; say(`${nm(i)}漫了開來，${at(j)}成了死肉`, { birth: true, cell: j, kind: 'bad' }); } }
      if (o.id === 'hungry') { const j = organsAt(s.cells, i).find(k => !s.cells[k].asleep && !stinky(s.cells, k) && s.cells[k].id !== 'pus'); if (j !== undefined) { say(`${nm(i)}把${nm(j)}啃得什麼也不剩`, { cell: j, kind: 'bad' }); s.cells[j] = null; } }
      if (o.id === 'fiend') lose('在你肚子裡亂踢，兩種心跳搶著響', 2);
      if (o.id === 'glutton') { const j = organsAt(s.cells, i).find(k => !s.cells[k].asleep && !stinky(s.cells, k)); if (j !== undefined) { o.eaten++; say(`${nm(i)}把${nm(j)}整個吞了，又大了一圈`, { cell: j, kind: 'bad' }); s.cells[j] = null; } }
      if (o.id === 'pact') { nextNeed(CURSE); say(`${nm(i)}在催命，下一劫門檻 +${CURSE}`, { cell: i, kind: 'bad' }); }
      if (o.id === 'curse') { nextNeed(CURSE); say(`${nm(i)}在催命，下一劫門檻 +${CURSE}`, { cell: i, kind: 'bad' }); }
      if (o.id === 'zhi') lose('喊起疼來');
      if (o.id === 'slander') lose('搬弄起你和師父的是非');
      if (o.id === 'whisper') lose('附和了你心裡最壞的那句');
      if (o.id === 'masks') lose('千張臉齊聲喚你');
      if (o.id === 'usurp') lose('要搶你的身子', 2);
      if (o.id === 'infant') gift('朝你伸出小手，喊了一聲娘。你下意識把肚子護緊了些', 1);
      if (o.id === 'gestate') gift('胎裡的胎動了一下', 1);
      if (o.id === 'monk') gift('閉著眼入了定', 1);
      if (o.id === 'reunion') gift('喚你回家', 3);
      if (o.id === 'palace') { gift('落下一瓣花', 1); const j = emptyAt(s.cells, i)[0]; if (j !== undefined) { s.cells[j] = make(s, 'grass'); say(`${nm(i)}落花處長出一株靈草(${at(j)})`, { birth: true, cell: j }); } }
      if (o.id === 'grove') {
        const j = emptyAt(s.cells, i)[0]; if (j !== undefined) { s.cells[j] = make(s, 'grass'); say(`${nm(i)}抽出一株靈草(${at(j)})`, { birth: true, cell: j }); }
        if (o.age % 4 === 0) lose('林子裡有人喊疼');
      }
      if (o.id === 'void') lose('空得發慌');
      if (o.id === 'gu') lose('啃了一口你的心');
      if (o.id === 'stink') lose('熏得你頭昏腦脹');
      if (o.id === 'bowl') gift('盛住了一點安靜', 1);
      if (o.id === 'treasure') { const j = emptyAt(s.cells, i)[0]; if (j !== undefined) { const id = treasureDrop(s, o); s.cells[j] = make(s, id); say(`${nm(i)}聚出了一件東西：${ORGANS[id].name}(${at(j)})`, { birth: true, cell: j, kind: 'good' }); } }
      if (o.id === 'lotus') gift('開了一瓣', 1);
      if (o.id === 'lamp') { gift('燈火晃了晃，你想起了自己的名字', 1); if (o.age >= 6) { say(`${nm(i)}燃盡了，滅了`, { cell: i, kind: 'omen' }); s.cells[i] = null; } }
      if (o.id === 'relic') gift('放出一點溫光', 1);
      if (o.id === 'truth') gift('反問你一句，你答上了', 1);
      if (o.id === 'fungus') { const j = emptyAt(s.cells, i)[0]; if (j !== undefined) { s.cells[j] = make(s, 'grass'); say(`${nm(i)}落下孢子，長出一株靈草(${at(j)})`, { birth: true, cell: j }); } }
      if (o.id === 'mouth') lose('說起胡話');
      if (o.id === 'demon') lose('貼著你的心口低語');
      if (o.id === 'face') lose('喊了你一聲爹');
      if (o.id === 'elder' && !s.tutorial) lose('想借你的身子活過來');
      if (o.id === 'idol') lose('笑了');
      if (o.id === 'tongue') {
        const j = preyOf(s.cells, i);
        if (j !== undefined) { const rot = ORGANS[s.cells[j].id].blight, meal = (s.cells[j].id === 'mirror' ? 0 : out[j]) + 5 + (rot ? ROT_MEAL : 0); if (rot) gift('嚼掉了爛的那塊', 2); s.harvest++; say(`${nm(i)}把${nm(j)}捲進去嚼了，修為永久 +${meal}${s.cells[j].id === 'mirror' ? '（只嚼到倒影）' : ''}`, { cell: j, kind: 'bad' }); o.eaten += meal; s.cells[j] = null;
          // 詭道之後：同一條舌頭吞到第三件孽緣就撐壞，吞過的修為還留在牠身上
          if (rot && s.guest && (o.rot = (o.rot || 0) + 1) >= SPOIL) { const who = nm(i); s.cells[i] = { ...make(s, 'hungry'), boost: o.boost + o.eaten }; say(`${who}吃壞了，撐成一隻餓鬼`, { cell: i, kind: 'bad', blight: true }); }
        }
      }
      if (o.id === 'bud') { const j = emptyAt(s.cells, i)[0]; if (j !== undefined) { s.cells[j] = make(s, 'bud'); say(`${nm(i)}裂開，擠出一個新芽(${at(j)})`, { birth: true, cell: j }); } }
      if (o.id === 'corpse') {
        gain += 36; say(`${nm(i)}炸開了，修為 +36`, { cell: i, kind: 'omen' });
        for (const j of nb(s.cells, i)) { const t = s.cells[j]; if (t && !t.asleep && (t.id === 'scar' || (ORGANS[t.id] && ORGANS[t.id].blight))) { say(`${t.id === 'scar' ? `${at(j)} 的死肉` : nm(j)}被一起炸乾淨了`, { cell: j, kind: 'good' }); s.cells[j] = null; } }
        s.cells[i] = null;
      }
      if (o.id === 'bone') gift('自己念起經', 1);
      if (o.id === 'self') gift('替你記著你是誰', 2);
      if (o.id === 'keep') {
        if (fakeKeep(s.cells, i)) { /* 舊簪：沒有回憶 */ }
        else if (emptyAt(s.cells, i).length >= 2) gift('讓你想起娘梳頭的樣子', 2);
      }
    }

    flush('effect');
    // 孽緣互相牽引：能互相合成的一階孽緣，每月有一件往搭檔挪一格
    // 詭道之後每一件都爬（各挪一次）
    const moved = new Set();
    for (let att, n = 0; (n === 0 || s.guest) && (att = matchMove(s.cells, true, moved)); n++) {
      moved.add(s.cells[att.m].born); const who = nm(att.m), mate = nm(att.t); s.cells[att.k] = s.cells[att.m]; s.cells[att.m] = null; say(`${who.replace(/\(.\)$/, '')}循著孽緣往${mate}爬，到了 ${at(att.k)}`, { cell: att.k, from: att.m, kind: 'bad' }); flush('effect'); }
    // 惡胎醒著：每一件各自亂挪一格（去哪裡由種子、月份和吞下的先後決定）
    if (rule(s.cells, 'fiend')) {
      // 詭道之後只踢和牠相鄰的：牠養在哪、誰離牠遠一點，還是玩家能決定的事
      const near = s.guest && new Set(s.cells.flatMap((o, i) => (o && o.id === 'fiend' && !o.asleep ? organsAt(s.cells, i).map(j => s.cells[j]) : [])));
      for (const o of s.cells.filter(o => isOrgan(o) && !o.asleep && (!near || near.has(o))).sort((x, y) => x.born - y.born)) {
        const i = s.cells.indexOf(o), free = emptyAt(s.cells, i);
        if (!free.length) continue;
        const j = free[(sub(s.seed, 6000 + s.month * 64 + (o.born % 64))() * free.length) | 0], who = nm(i).replace(/\(.\)$/, '');
        s.cells[j] = o; s.cells[i] = null; say(`${who}被踢到了 ${at(j)}`, { cell: j, from: i, kick: true, kind: 'omen' });
      }
      flush('effect');
    }
    // 墜胎醒著：從最底下的開始，各自往下沉一格
    if (rule(s.cells, 'sink')) {
      const y = i => s.graph.pos[i][1];
      for (const o of s.cells.filter(o => isOrgan(o) && !o.asleep).sort((a, b) => y(s.cells.indexOf(b)) - y(s.cells.indexOf(a)))) {
        const i = s.cells.indexOf(o), j = emptyAt(s.cells, i).filter(k => y(k) > y(i)).sort((a, b) => y(b) - y(a))[0];
        if (j === undefined) continue;
        const who = nm(i).replace(/\(.\)$/, '');
        s.cells[j] = o; s.cells[i] = null; say(`${who}往下沉到了 ${at(j)}`, { cell: j, from: i, kick: true, kind: 'omen' });
      }
      flush('effect');
    }
    // 三、糾纏：能纏的兩件相鄰滿兩次運轉就合而為一
    const bonds = {};
    for (const [i, j, result, key] of pairs(s.cells)) {
      flush('fuse');
      const n = (s.bonds[key] || 0) + 1;
      const bad = ORGANS[result].blight;
      const fast = [i, j].some(k => organsAt(s.cells, k).some(m => (s.cells[m].id === 'thread' || s.cells[m].id === 'matchmaker') && !s.cells[m].asleep));
      if (n < (fast ? 1 : 2)) { bonds[key] = n; say(`${nm(i)}和${nm(j)}纏在了一起……${bad ? ORGANS[result].tell : ''}`, { cell: i, other: j, kind: bad ? 'bad' : 'omen', result }); continue; }
      const a1 = nm(i), a2 = nm(j), boost = s.cells[i].boost + s.cells[j].boost;
      // 娘的記憶只能纏一次
      // 只有帶著娘的記憶的那支（最早的、還沒被降級的）被纏掉，記憶才算用掉；纏掉後來的普通舊簪不影響它
      if ([i, j].some(k => s.cells[k].id === 'keep' && !fakeKeep(s.cells, k))) { s.spent = true; s.cells.forEach(o => { if (o && o.id === 'keep') o.fake = true; }); }
      s.cells[i] = { ...make(s, result), boost }; s.cells[j] = null;
      say(`${a1}與${a2}長成了一個東西——${ORGANS[result].name}。人性 ${sg(hum(-1))}`, { cell: i, mate: j, fused: result, blight: bad, kind: 'fuse' });
    }
    flush('fuse');
    // 睡著的那件，糾纏進度暫停不歸零
    const asleep = s.cells.find(o => o && o.asleep);
    if (asleep) for (const [key, n] of Object.entries(state.bonds)) if (key.split('-').includes(String(asleep.born))) bonds[key] = n;
    s.bonds = bonds;
    // 混沌醒著：相鄰的每一對，有機會攪成任意一件
    if (!blind && rule(s.cells, 'chaos')) {
      const r = sub(s.seed, 6500 + s.month), pool = Object.keys(ORGANS).filter(id => !NO_CHAOS.includes(id)), used = new Set();
      const can = i => isOrgan(s.cells[i]) && !s.cells[i].asleep && s.cells[i].id !== 'chaos' && !used.has(i);
      for (let i = 0; i < s.cells.length; i++) {
        if (!can(i)) continue;
        for (const j of organsAt(s.cells, i)) {
          if (j < i || !can(j) || r() >= CHAOS) continue;
          const result = pool[(r() * pool.length) | 0], a1 = nm(i), a2 = nm(j), boost = s.cells[i].boost + s.cells[j].boost;
          if ([i, j].some(k => s.cells[k].id === 'keep' && !fakeKeep(s.cells, k))) { s.spent = true; s.cells.forEach(o => { if (o && o.id === 'keep') o.fake = true; }); }
          s.cells[i] = { ...make(s, result), boost }; s.cells[j] = null; used.add(i); used.add(j);
          say(`混沌一攪，${a1}與${a2}變成了${ORGANS[result].name}。人性 ${sg(hum(-1))}`, { cell: i, mate: j, fused: result, blight: ORGANS[result].blight, wild: true, kind: 'fuse' });
          break;
        }
      }
      flush('fuse');
    }

    // 師父收成：抓瞄準的那一格；落空就抓相連、最晚出現的
    const row = s.reap[s.month], who = s.sky ? '上面那位' : '師父', due = s.sky ? trialMonth(s) : MONTHS, dueName = s.sky ? '下一劫' : '最後一劫';
    if (row !== undefined && s.shield) { s.shield = false; s.need[18] -= 30; say('師父的手剛伸進來，就被黃符燙了回去。這一次他什麼也沒摘走。最後一劫門檻 −30', { row, kind: 'good' }); }
    else if (row !== undefined) {
      const k = victimOf(s.cells, row);
      if (k < 0) { s.misses = (s.misses || 0) + 1; s.human -= 3; say(`${who}在那附近摸了很久，沒摸到看得上眼的，扯走了一段腸子。人性 −3`, { row, kind: 'bad' }); }
      else {
        const id = s.cells[k].id; say(`${who}伸手進來，摘走了${nm(k)}${id === 'infant' ? '。它被拎出去的時候，還在喊娘' : ''}`, { cell: k, row, kind: 'bad' }); s.cells[k] = null;
        if (id === 'infant') s.harvest++;
        if (id === 'paper') { s.blood++; s.need[due] -= PAPERCUT; say(`紙邊割開了他的手指。${dueName}門檻 −${PAPERCUT}`, { row, kind: 'omen' }); }
        if (BAIT.includes(id)) { s.blood++; s.need[s.tutorial ? GUIDE.months : due] -= CHOKE; say(`他嚼了兩下就嘔出黑血。${s.tutorial ? '下一劫' : dueName}門檻 −${CHOKE}`, { row, kind: 'omen' }); }
      }
    }

    if (s.sky && row !== undefined) {
      const hit = ev.find(e => e.row !== undefined && e.cell !== undefined), at_ = hit ? hit.cell : row;
      s.graph = cloneGraph(s.graph); s.cells.g = s.graph;
      const lines = shuffled(sub(s.seed, 7400 + s.month), s.graph.adj[at_].slice()).slice(0, SKY.reapCut);
      lines.forEach(j => sever(s.graph.adj, at_, j));
      if (lines.length) say(`手收回去的時候，順便扯斷了 ${at(at_)} 的 ${lines.length} 條血脈`, { row, kind: 'bad' });
    }
    if (s.reap[s.month] !== undefined) mark('reap');
    if (s.guest && FEAST.meals.includes(s.month)) { fit(s, say); mark('fit'); }
    // 亂脈：拔開三條，再接三條
    if (s.guest && rule(s.cells, 'veins')) {
      const r = sub(s.seed, 6800 + s.month);
      shuffled(r, edgesOf(s.graph.adj)).slice(0, 3).forEach(([x, y]) => sever(s.graph.adj, x, y));
      let made = 0;
      for (const i of shuffled(r, s.graph.pos.map((p, i) => i).filter(i => openCell(s.cells, i)))) { if (made >= 3) break; made += link(s.graph, s.cells, i, 1); }
      say('血脈自己拔開，又接到別處去了', { kind: 'omen' });
      mark('regrow');
    }
    // 師父：召東西、數月份、長
    if (s.ghost) {
      const G = s.ghost;
      if (G.omen) { summon(s, G.omen, say); G.omen = null; }
      if (s.cells.some(o => o && o.id === 'parrot' && !o.asleep) && s.month % 2 === 0) say('學舌跟他吵了一個月，他忘了數', { kind: 'good' });
      else if (--G.count <= 0) hostGrow(s, say, nm);
      flush('host');
    }
    // 四、失守：人性低時，修為最高的詭物自己爬走
    if (s.human <= LOST) {
      const k = strongest(s.cells);
      if (k >= 0) { const j = emptyAt(s.cells, k)[0]; if (j !== undefined) { say(`${nm(k)}不聽話了，爬到了 ${at(j)}`, { cell: j, from: k, kind: 'bad' }); s.cells[j] = s.cells[k]; s.cells[k] = null; } }
    }

    // 利滾利：剜掉借命也賴不掉
    if (s.debt) { const due = Math.ceil(s.debt * (1 + FEAST.interest)); say(`欠債生利，${s.debt} 變 ${due}`, { kind: 'bad' }); s.debt = due; }
    if (drainAt(s, s.month)) { s.human -= 1; say('道行又深了一分，人性 −1', { kind: 'bad' }); }
    if (!s.guest && crowded(s.deep, s.month, s.cells) && (!(s.sky || s.ghost) || drainAt(s, s.month))) { s.human -= 1; say('腹中太擠，它們開始啃你，人性 −1', { kind: 'bad' }); }
    s.power += gain;
    if (s.human > HMAX) waste = s.human - HMAX;
    s.human = Math.min(HMAX, s.human);
    die();
    // 師父三次都空手：他改收別的
    if (s.sky) s.misses = 0;
    if (!s.over && s.misses === REAP_MONTHS.length) { say('師父的手第三次空著抽出來。他看著你，很久。「那就收你吧。」', { kind: 'bad' }); s.over = { win: false, why: 'empty' }; }

    flush('crawl');
    s.peakBlight = Math.max(s.peakBlight || 0, s.cells.filter(o => isOrgan(o) && BLIGHTS.includes(o.id)).length);   // 事蹟用：同時養過幾件孽緣
    mark('tally', { outs: out.map((v, i) => [bornAt[i], v]).filter(x => x[0] != null && x[1]) });   // 每件的產出，畫面用
    if (!s.over && s.ghost && s.ghost.host.length >= GHOST.limit) { say('他佔了你半個丹田。「養得不錯。」是你的嘴在說', { kind: 'bad' }); s.over = { win: false, why: 'ghost_full' }; }
    const kind = s.trials[s.month];
    if (!s.over && kind && s.ghost) {
      const G = s.ghost, need = s.need[s.month];
      if (s.power < need) s.over = { win: false, why: 'ghost_thunder' };
      else {
        say(`${TRIALS[kind].name}落下，你還站著`, { kind: 'omen' });
        if (G.aimed) for (let c = 0; c < GHOST.cut && G.host.length > 1; c++) { const j = G.host.pop(); s.cells[j] = null; say(`雷順著你指的方向劈下去，砍掉他在 ${at(j)} 的那一截`, { cell: j, kind: 'good', shatter: true }); }
        if (!Object.keys(s.trials).some(m => +m > s.month)) s.over = { win: true, why: G.host.length <= 2 ? 'ghost_seal' : G.host.length <= 4 ? 'ghost_share' : 'ghost_merge' };
      }
      G.aimed = false;
    }
    else if (!s.over && kind) {
      // 雷落之前先收帳
      const paid = s.guest ? s.debt || 0 : 0;
      if (paid) { s.power = Math.max(0, s.power - paid); s.debt = 0; say(`借命上門收帳，修為 −${paid}`, { kind: 'bad' }); }
      const need = s.need[s.month], count = s.cells.filter(isOrgan).length;
      const hosts = s.sky ? skyHost(s.sky.k) : 6, bonds_ = s.sky ? SKY.bonds : BONDS;
      if (kind === 'heart' && !burned && !s.tutorial && s.human <= 4 && s.power >= need) {   // 心劫：人性不夠時，紙替身／替身偶替你答
        const q = s.cells.findIndex(o => o && o.id === 'doll'), p = s.cells.findIndex(o => o && o.id === 'paper');
        if (q >= 0) { say('替身偶替你燒了，人性回到 8', { cell: q, kind: 'good' }); s.cells[q] = null; s.human = 8; s.harvest++; burned = true; }
        else if (p >= 0) { say('紙替身替你燒了，人性回到 4', { cell: p, kind: 'good' }); s.cells[p] = null; s.human = 4; s.harvest++; burned = true; }
      }
      const fail = s.power < need ? 'thunder' : kind === 'heart' && s.human < 4 ? 'heart' : kind === 'host' && count < hosts ? 'host' : kind === 'bond' && bound(s.cells) < bonds_ ? 'bond' : null;
      if (fail && !s.tutorial) s.over = { win: false, why: fail === 'thunder' && paid && s.power + paid >= need ? 'debt' : fail };
      else {
        const proxy = kind === 'heart' && burned;
        say(proxy ? '心劫問你是誰。紙替身燒剩的灰替你答了。劫退了' : `${TRIALS[kind].name}落下，你還站著`, { kind: 'omen', proxy });
        if (kind === 'gnaw') { const k = strongest(s.cells); if (k >= 0) { say(`劫火劈掉了${nm(k)}${s.cells[k].id === 'infant' ? '。它最後一聲是在叫你' : ''}`, { cell: k, kind: 'bad' }); s.cells[k] = null; } }
        if (kind === 'split') for (const k of [s.strike, ...nb(s.cells, s.strike)]) if (isOrgan(s.cells[k]) && !s.cells[k].asleep) { say(`裂身雷劈掉了${nm(k)}`, { cell: k, kind: 'bad' }); s.cells[k] = null; }
        if (s.sky) {
          // 劫落：碎球、斷脈
          const m = s.sky.marks || { balls: [], veins: [] };
          mark('trial');
          s.graph = cloneGraph(s.graph); s.cells.g = s.graph;
          m.veins.forEach(([x, y]) => sever(s.graph.adj, x, y));
          for (const i of m.balls) {
            if (!openCell(s.cells, i) || (s.cells[i] && s.cells[i].asleep)) continue;
            say(isOrgan(s.cells[i]) ? `劫打碎了${nm(i)}` : `劫打碎了${at(i)}位`, { cell: i, kind: 'bad', shatter: true });
            s.cells[i] = { id: 'closed' }; s.graph.adj[i].slice().forEach(j => sever(s.graph.adj, i, j));
          }
          mark('strike');
          s.sky.k++; s.sky.bank = 0; s.sky.idle = 0; s.sky.struck = s.month;
        }
        const holds = id => s.cells.some(o => o && o.id === id);
        const revenge = s.power - s.need[MONTHS] >= REVENGE_MARGIN[Math.min(3, s.blood || 0)], heir = s.human >= 4 && (s.harvest || 0) >= HEIR_HARVEST;
        if (s.guest) { if (s.month === FEAST.end) s.over = { win: true, why: 'guest' }; }
        else if (s.tutorial && s.month === GUIDE.months) s.over = { win: true, why: 'wake' };   // 夢醒，不是結局
        if (s.early === s.month) s.over = { win: true, why: 'early' };
        else if (s.month === MONTHS) s.over = { win: true, why: proxy ? 'proxy' : holds('reunion') ? 'reunion' : holds('elder') ? 'elder' : revenge ? 'revenge' : heir ? 'heir' : s.human >= 7 ? 'human' : s.human > LOST ? 'half' : 'husk' };
      }
    }
    if (kind && !(s.sky && !s.over)) mark('trial');
    // 每四個月他召一次東西；瘋到第三段不預告，當場發生
    if (s.ghost && !s.over && (s.month + 1 - MONTHS) % 4 === 0) {
      const id = Object.keys(OMENS)[(sub(s.seed, 7700 + s.month)() * 3) | 0];
      if (ghostStage(s) === 3) summon(s, id, say); else { s.ghost.omen = id; say(`聽見${OMENS[id]}`, { kind: 'omen' }); }
    }
    // 重修：修為每攢夠一份長回一顆；太久沒長也保底長一顆
    if (s.sky && !s.over && !kind) {
      s.sky.bank += gain; s.sky.idle++;
      let n = 0;
      const grow = () => { s.graph = n ? s.graph : cloneGraph(s.graph); s.cells.g = s.graph; const i = regrowOne(s, sub(s.seed, 7500 + s.month * 16 + n)); if (i >= 0) { n++; say(`丹田重修，${at(i)} 長回來了`, { cell: i, birth: true, kind: 'good', regrown: true }); } return i >= 0; };
      while (s.sky.bank >= SKY.regrow && grow()) s.sky.bank -= SKY.regrow;
      if (!n && s.sky.idle >= SKY.floor) grow();
      if (n) s.sky.idle = 0;
      const joined = mend(s, sub(s.seed, 7600 + s.month));
      if (joined) say(`血脈接回了 ${joined} 條`, { kind: 'good' });
      if (n || joined) mark('regrow');
    }
    log(gain);
    s.cells.forEach(o => { if (o) delete o.asleep; });
    if (!s.over) {
      s.month++; s.gorged = null; s.event = s.guest ? null : s.events[s.month] || null;
      if (s.sky) { if (kind) skyCycle(s); skyMonth(s); }
      if (s.ghost) {
        if (s.ghost.wait) s.ghost.wait--;
        const k = GHOST.events.indexOf(s.month - MONTHS);
        if (k >= 0) s.event = shuffled(sub(s.seed, 7600), GHOST_EVENTS.slice())[k];
      }
      // 引導局：師父瞄準的是前人當時所在的球
      if (s.tutorial && (s.month === 9 || s.month === 10)) { const k = s.cells.findIndex(o => o && o.id === 'elder'); if (k >= 0) s.reap = { 10: k }; }
      if (GROW[s.month]) {
        const opened = s.graph.order.slice(0, openAt(s.month)).filter(i => s.cells[i] && s.cells[i].id === 'closed');
        opened.forEach(i => { s.cells[i] = null; });
        s.grew = opened.length;
        if (opened.length) ev.push({ text: s.month === 5 ? `築基有成，丹田又開闢了 ${opened.length} 處` : `結丹有成，丹田又開闢了 ${opened.length} 處`, kind: 'omen', grew: true });
      }
    }
    return s;
  }

  const nextTrial = (month, trials) => (trials ? Object.keys(trials).map(Number) : TRIAL_MONTHS).find(m => m >= month);
  // 道行流失：凡間照月份表，天上每兩個月一次
  const drainAt = (s, m) => s.guest ? false : ((s.sky || s.ghost) && m > MONTHS ? (m % 2 === 0 ? 1 : 0) : drain(m));
  const api = { GHOST, GHOST_RECIPES, GHOST_EVENTS, OMENS, canHost, ghostStage, hostTarget, nextNeedMonth, SKY, SKY_GATE, canAscend, skyHost, trialMonth, drainAt, LABELS, GUIDE, BOUND, BONDS, PAPERCUT, bound, openAt, GROW, OPEN0, makeGraph, SIZE, CELLS, MONTHS, HMAX, HSTART, LOST, TRIAL_MONTHS, EVENT_MONTHS, ORGANS, RECIPES, CROWD, crowded, WARDS, REAP_MONTHS, BAIT, CHOKE, BLIGHTS, CURSE, fakeKeep, victimOf, NEEDS, TRIALS, EVENTS, TUTORIAL,
    drain, rng, offers, create, neighbors, isOrgan, outputs, FEAST, SPOIL, rule, flip, gorgeExtra, eatDelta, guarded, preyOf, strongest, pairs, recipeOf, legal, step, nextTrial, at };
  if (typeof module !== 'undefined') module.exports = api; else root.EC = api;
})(this);
