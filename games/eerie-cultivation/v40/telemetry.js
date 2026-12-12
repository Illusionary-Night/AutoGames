// 匿名遊玩紀錄上傳（各遊戲可沿用）。接收端見 feedback/collect.gs，判讀規則見 feedback/telemetry.md。
// 只在正式網站送出；本機開啟與自動測試不送。不收姓名、email 或任何個人資料，玩家可以關掉。
(function (root) {
  const ENDPOINT = 'https://script.google.com/macros/s/AKfycbzYDTgaZFpgW8PXHZCWkVXBdGqQMmFwHfb21Hx1GPjFoAqTwO-X_iVwuUposP6NPvVQTw/exec';
  const HOST = 'illusionary-night.github.io';
  const read = k => { try { return localStorage.getItem('autogames-' + k); } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem('autogames-' + k, v); } catch (e) {} };
  const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => (b % 36).toString(36)).join('');

  // 作者在網址後加 ?me=1 一次，之後自己的局會標記出來；?me=0 取消
  const me = /[?&]me=([01])/.exec(location.search);
  if (me) write('self', me[1]);

  const enabled = () => read('upload') !== 'off';
  const setEnabled = on => write('upload', on ? 'on' : 'off');
  // 開新局時呼叫：回傳這一局的編號與「這位玩家的第幾局」，由遊戲存進存檔裡
  function newGame(gameKey) {
    const n = +(read('count-' + gameKey) || 0) + 1;
    write('count-' + gameKey, String(n));
    return { gid: rand(), pn: n };
  }
  function playerId() {
    let id = read('player');
    if (!id) { id = rand(); write('player', id); }
    return id;
  }
  // 送出失敗就算了：遊戲不能因為網路問題卡住或報錯
  function send(ids, data) {
    if (!enabled() || !ids || !ids.gid || location.hostname !== HOST) return;
    const body = JSON.stringify({ gameId: ids.gid, playerId: playerId(), playerGame: ids.pn, self: read('self') === '1', ...data });
    try { fetch(ENDPOINT, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body }).catch(() => {}); } catch (e) {}
  }
  // 顯示給玩家看的短代號：匿名編號的前四碼，和統計頁的「玩家 xxxx」一致
  const playerCode = () => playerId().slice(0, 4);
  root.TM = { enabled, setEnabled, newGame, send, playerCode };
})(this);
