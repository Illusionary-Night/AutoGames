// 換裝置帶進度（各遊戲可沿用）：把解鎖紀錄打包成一串文字，貼到另一個瀏覽器匯入。不用帳號與伺服器。
// 匯入的文字視為不可信：只收認得的欄位與形狀，其他一律丟掉。兩邊解鎖過的都保留。
(function (root) {
  const HEAD = 'SUNXIAN1.';
  const BOOK = 'eerie-cultivation-lore', CODEX = 'eerie-cultivation-v2-codex', PROXY = 'eerie-cultivation-proxy';
  const PLAYER = 'autogames-player', COUNT = 'autogames-count-eerie-cultivation', SELF = 'autogames-self';
  const LISTS = ['organs', 'endings', 'tales', 'played', 'long', 'seen'];

  const word = x => typeof x === 'string' && x.length > 0 && x.length <= 40 && !/[<>&"'\\]/.test(x) && x !== '__proto__';
  const words = x => (Array.isArray(x) ? x.filter(word).slice(0, 500) : []);
  const union = (a, b) => [...new Set([...words(a), ...words(b)])];
  const json = (s, k) => { try { return JSON.parse(s.getItem(k)); } catch (e) { return null; } };
  const object = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});

  function pack(storage) {
    const data = {
      book: object(json(storage, BOOK)), codex: words(json(storage, CODEX)), proxy: !!json(storage, PROXY),
      player: storage.getItem(PLAYER) || '', count: +storage.getItem(COUNT) || 0, self: storage.getItem(SELF) === '1',
    };
    return HEAD + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data))));
  }

  function unpack(text) {
    const s = String(text).replace(/\s+/g, '');
    if (!s.startsWith(HEAD) || s.length > 200000) return null;
    try {
      const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.slice(HEAD.length)), c => c.charCodeAt(0))));
      return data && typeof data === 'object' && data.book && typeof data.book === 'object' ? data : null;
    } catch (e) { return null; }
  }

  // 回傳 true 表示匯入成功；呼叫端接著重新載入頁面
  function apply(storage, text) {
    const data = unpack(text);
    if (!data) return false;
    const mine = object(json(storage, BOOK)), theirs = object(data.book), book = { ...mine };
    LISTS.forEach(k => { book[k] = union(mine[k], theirs[k]); });
    const a = object(mine.events), b = object(theirs.events);
    book.events = {};
    union(Object.keys(a), Object.keys(b)).forEach(id => { book.events[id] = union(a[id], b[id]); });
    book.unread = !!(mine.unread || theirs.unread);
    storage.setItem(BOOK, JSON.stringify(book));
    storage.setItem(CODEX, JSON.stringify(union(json(storage, CODEX), data.codex)));
    if (data.proxy || json(storage, PROXY)) storage.setItem(PROXY, 'true');
    // 沿用匯出那邊的玩家代號，統計裡仍算同一個人
    if (typeof data.player === 'string' && /^[0-9a-z]{16}$/.test(data.player)) storage.setItem(PLAYER, data.player);
    const count = Math.max(+storage.getItem(COUNT) || 0, Math.min(1e6, Math.floor(+data.count) || 0));
    if (count) storage.setItem(COUNT, String(count));
    if (data.self === true) storage.setItem(SELF, '1');
    return true;
  }

  const api = { pack, unpack, apply };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.XFER = api;
})(this);
