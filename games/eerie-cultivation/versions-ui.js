/* 版本與更新：v27 起共用。清單在同資料夾的 versions.json，date 空著的版本還沒發佈。
   用到各版本頁面的 $、store、book、SAVE、overlay、choices、title。
   v30 發佈前，舊版只在玩家用過版本切換後才顯示（首頁的測試者看不到任何改變）。 */
(() => {
  const MINE = +SAVE.split('-v')[1], VERSION = 'eerie-cultivation-version', NEWS = 'eerie-cultivation-news', PREVIEW = 'eerie-cultivation-preview', FIRST = 30;
  if (window.self !== window.top) return;           // 觀察模式把遊戲放在框裡看，不插任何東西
  let versions = null;
  const published = () => versions.filter(x => x.date), latest = () => published()[0].v;
  // 玩家看到的版本名；資料夾與遊戲代號仍用流水號
  const named = n => (versions.find(x => x.v === n) || {}).name || n;
  const active = () => !!versions && (MINE >= FIRST || latest() >= FIRST || !!store.get(VERSION));
  const onTitle = () => !$('overlay').hidden && !!$('card').querySelector('.cover');
  const goto = n => { store.set(VERSION, n === latest() ? { auto: true } : { auto: false, pin: n }); location.href = `../v${n}/index.html`; };

  const style = document.createElement('style');
  style.textContent = '.release h4 { margin:14px 0 4px; } .release h4 small { margin-left:10px; font-weight:400; color:var(--muted); } .release ul { margin:0; padding-left:1.3em; } .switch { display:flex; gap:8px; flex-wrap:wrap; margin:8px 0; } .auto { display:block; margin:4px 0; } .card.home .foot button#versions { margin-left:10px; } .card.home .foot button#versions.ready { color:var(--hot); font-weight:700; }';
  document.head.appendChild(style);

  // 有「設置」的版本（v31 起）把入口放在設置裡，不在標題頁底部加連結
  const inSettings = typeof showSettings === 'function';
  function versionLink() {
    if (inSettings || !active() || !onTitle() || $('versions')) return;
    const foot = $('card').querySelector('.foot');
    if (!foot) return;
    const b = document.createElement('button'); b.id = 'versions'; b.type = 'button';
    b.textContent = latest() > MINE ? `有新版 v${named(latest())}` : `版本與更新（v${named(MINE)}）`;
    b.classList.toggle('ready', latest() > MINE);
    b.onclick = ev => { ev.stopPropagation(); show(); };
    foot.appendChild(b);
  }
  const notes = x => `<div class="release"><h4>v${x.name || x.v}${x.v === MINE ? '（這一版）' : ''}<small>${x.date || '尚未發佈'}</small></h4><ul>${x.notes.map(n => `<li>${n}</li>`).join('')}</ul></div>`;
  function show(ret) {
    const pref = store.get(VERSION) || { auto: true }, open = published().slice(0, 3).map(x => x.v);
    // 開過尚未發佈版本的人（試玩中），在舊版也能回去
    const preview = store.get(PREVIEW), back = preview > MINE && preview > latest() && versions.some(x => x.v === preview) ? preview : 0;
    overlay(`<h3>版本與更新</h3><label class="auto"><input type="checkbox" id="auto" ${pref.auto ? 'checked' : ''}> 從首頁進入時，自動跟上最新版</label>
      <div class="switch">${back ? `<button type="button" id="back">回到 v${named(back)}（試玩中，尚未發佈）</button>` : ''}${open.filter(n => n !== MINE).map(n => `<button type="button" data-v="${n}">切到 v${named(n)}${n === latest() ? '（最新）' : ''}</button>`).join('')}</div>
      <p class="muted small" style="font-size:13px">各版本的進行中紀錄分開存放；異聞錄共用。</p>
      <div class="pages">${versions.filter(x => x.date || x.v === MINE).map(notes).join('')}</div>`, 'book');
    $('auto').onchange = e => store.set(VERSION, e.target.checked ? { auto: true } : { auto: false, pin: MINE });
    $('card').querySelectorAll('[data-v]').forEach(x => { x.onclick = () => goto(+x.dataset.v); });
    if (back) $('back').onclick = () => { location.href = `../v${back}/index.html`; };
    choices([[ret ? '返回' : '回山門', '', ret || title]]);
  }
  // 每個新版本只主動跳一次：自己這版的更新內容，或「有更新的版本」
  function announce() {
    if (!active() || !onTitle()) return;
    const seen = store.get(NEWS) || 0, top = Math.max(latest(), MINE), mine = versions.find(x => x.v === MINE);
    if (seen >= top) return;
    store.set(NEWS, top);
    if (!book.played.length) return;
    if (latest() > MINE) {
      overlay(`<h3>有新版 v${named(latest())}</h3><div class="pages">${notes(published()[0])}</div>`, 'book');
      choices([['去新版', '', () => goto(latest())], ['留在這版', '', title]]);
    } else if (mine) {
      overlay(`<h3>這一版改了什麼</h3><div class="pages">${notes(mine)}</div>`, 'book');
      choices([['知道了', '', title]]);
    }
  }
  // 標題頁每次重畫（含切換上傳開關）後補上按鈕
  new MutationObserver(versionLink).observe($('card'), { childList: true, subtree: true });
  fetch('../versions.json', { cache: 'no-cache' }).then(r => r.json()).then(list => { versions = list; if (MINE > latest()) store.set(PREVIEW, MINE);
    if (inSettings) { window.VERSIONS = { show, newer: () => (latest() > MINE ? named(latest()) : 0) }; onVersions(); }
    versionLink(); announce(); }).catch(() => {});
})();
