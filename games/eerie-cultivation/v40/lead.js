// 引導呈現的試作，只在網址帶 ?lead= 時載入（對比頁 lead.html 用）。不存檔、不上傳。
// lead=a 現行｜b 聚光｜c 用到才出現｜d 用到才出現＋第一口一點就吞；pro=late 序幕改在第一口之後
(() => {
  const way = (/[?&]lead=([a-d])/.exec(location.search) || [])[1] || 'a', late = /[?&]pro=late/.test(location.search);
  TM.send = () => {}; store.set = () => {};
  const css = document.createElement('style');
  css.textContent = `
    #tap { position:fixed; z-index:20; pointer-events:none; transform:translate(-50%,-100%); font:700 13px system-ui,"Microsoft JhengHei",sans-serif; color:#1a0d05; background:var(--candle); padding:1px 8px; border-radius:4px; white-space:nowrap; }
    #tap::after { content:''; position:absolute; left:50%; top:100%; margin-left:-6px; border:6px solid transparent; border-top-color:var(--candle); }
    body[data-way] .guide, body[data-way] .acts button.spot { outline:3px solid var(--candle); outline-offset:3px; box-shadow:0 0 20px var(--candle); }
    body.focus .app header, body.focus .col1, body.focus #say, body.focus #hint, body.focus #detail { opacity:.18; }
    body.focus #offers .offer:not(.guide):not(.on), body.focus .acts button:not(.spot) { opacity:.18; }
    body.focus #grid .cell:not(.guide) { opacity:.35; }
    body.grow .veil { visibility:hidden !important; }
    @media (max-width:900px) and (orientation:portrait) { body.grow #offers .offer:first-child:has(~ .veil) { grid-column:2; grid-row:1; } body.grow #offers .offer.veil { grid-row:1; grid-column:1; } body.grow #offers .offer.veil:nth-child(3) { grid-column:3; } }
    body.grow .fresh { animation:born 1.6s ease-out; }
    @keyframes born { 0% { box-shadow:0 0 0 3px var(--candle), 0 0 26px var(--candle); } 100% { box-shadow:0 0 0 0 transparent; } }
  `;
  document.head.appendChild(css);
  if (way !== 'a') document.body.dataset.way = way;
  if (way === 'b') document.body.dataset.pulse = '1';
  const tap = document.createElement('div'); tap.id = 'tap'; tap.textContent = '點這裡'; tap.hidden = true; document.body.appendChild(tap);

  const grown = way === 'c' || way === 'd';
  // 選擇器 → 第幾個操作起才看得到
  const FROM = [['#mvitals', 1], ['#offers .offer:nth-child(n+2)', 1], ['#detail', 2], ['#logpanel', 3], ['#logbtn', 3], ['#mmonth', 5], ['#codexbtn', 7], ['#help', 8], ['#menu', 8], ['#offers .ties', 13], ['#hint', 13], ['#say', 1]];
  const seen = new Map();
  let told = false;

  function dress() {
    if (!g || !g.tutorial || g.over) { tap.hidden = true; document.body.classList.remove('focus', 'grow'); return; }
    const n = g.history.length, open = !$('overlay').hidden;
    if (late && !told && n === 1 && !busy && !open) { told = true; const x = L.SCENES.prologue; showScene({ kicker: x[0], glyph: x[1], title: x[2], text: x[3], button: '繼續' }, render); return; }
    // 目標：還沒選東西時是卡片，選了之後是盤面上的格子
    const at = !busy && !open && ($('grid').querySelector('.cell.guide') || $('offers').querySelector('.offer.guide') || document.querySelector('.acts button.spot, [data-fork="refuse"]'));
    if (way !== 'a' && at) { const r = at.getBoundingClientRect(); tap.style.left = r.left + r.width / 2 + 'px'; tap.style.top = Math.max(22, r.top - 8) + 'px'; }
    tap.hidden = way === 'a' || !at;
    document.body.classList.toggle('focus', way === 'b' && !!at && !(guideStep() || {}).trap);
    document.body.classList.toggle('grow', grown);
    if (!grown) return;
    FROM.forEach(([q, from]) => document.querySelectorAll(q).forEach(el => {
      el.classList.toggle('veil', n < from);
      if (n < from) seen.set(q, false);
      else if (seen.get(q) === false) { seen.set(q, true); el.classList.add('fresh'); }
    }));
  }
  setInterval(dress, 60);

  // d：第一口不用選格子，點那捧灰就吞進去
  if (way === 'd') $('offers').addEventListener('click', ev => {
    if (g && g.tutorial && g.history.length === 0 && ev.target.closest('.offer:first-child')) { ev.stopPropagation(); audio(); act(SCRIPT.STEPS[0].allow[0]); }
  }, true);
  if (way === 'd') new MutationObserver(() => {
    const how = $('coach').querySelector('.how');
    if (g && g.history.length === 0 && how && how.dataset.d !== '1') { how.dataset.d = '1'; how.innerHTML = '點 <b>那捧灰</b>，把它吞下去'; }
  }).observe($('coach'), { childList: true, subtree: true });

  if (late) { const x = L.SCENES.prologue; if (!book.tales.includes('m0')) mark(book.tales, 'm0'); begin(E.GUIDE.seed, true, false); }
  else start(0, true, false);
})();
