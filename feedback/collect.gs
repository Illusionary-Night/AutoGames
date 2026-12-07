/** @OnlyCurrentDoc */
// 遊玩紀錄接收端（Google Apps Script）。貼進試算表的「擴充功能 → Apps Script」，部署成網頁應用程式。
// 一局一列：同一個 gameId 之後再送來時覆蓋原列，所以每個月送一次，中途離開的局也會留下。
const SHEET = 'plays';
const HEAD = ['gameId', 'firstSeen', 'updated', 'playerId', 'playerGame', 'self', 'code', 'mode', 'tutorial', 'seed', 'status', 'result', 'month', 'steps', 'power', 'human', 'need', 'record'];
const MAX_BODY = 20000;

function doPost(e) {
  const body = e && e.postData && e.postData.contents;
  if (!body || body.length > MAX_BODY) return reply('reject');
  let d;
  try { d = JSON.parse(body); } catch (err) { return reply('reject'); }
  if (!/^[a-z0-9]{8,40}$/.test(d.gameId) || !/^[A-Z]{2}-\d+[A-Z]?$/.test(d.code)) return reply('reject');

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = book.getSheetByName(SHEET);
    if (!sheet) { sheet = book.insertSheet(SHEET); sheet.appendRow(HEAD); sheet.setFrozenRows(1); }
    const last = sheet.getLastRow();
    const found = last > 1 && sheet.getRange(2, 1, last - 1, 1).createTextFinder(d.gameId).matchEntireCell(true).findNext();
    const row = found ? found.getRow() : last + 1;
    const old = found ? sheet.getRange(row, 1, 1, HEAD.length).getValues()[0] : null;
    // 網路延遲可能讓舊的一筆晚到，不要蓋掉較新的進度
    if (old && Number(d.steps) < Number(old[HEAD.indexOf('steps')])) return reply('stale');
    const now = new Date();
    const values = HEAD.map(k => k === 'firstSeen' ? (old ? old[1] : now) : k === 'updated' ? now : safe(d[k]));
    sheet.getRange(row, 1, 1, HEAD.length).setValues([values]);
    return reply('ok');
  } finally {
    lock.releaseLock();
  }
}

// 用瀏覽器打開部署網址時看到 ok，代表部署成功
function doGet() { return reply('ok'); }

function reply(text) { return ContentService.createTextOutput(text); }

// 只收字串、數字、布林；字串限長，且不讓它被試算表當成公式
function safe(v) {
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v !== 'string') return '';
  const s = v.slice(0, 15000);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}
