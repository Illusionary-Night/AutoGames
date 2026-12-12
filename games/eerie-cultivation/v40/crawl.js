// 爬行目的地的呈現對比，只在網址帶 ?crawl= 時載入（對比頁 crawl.html 用）。不存檔、不上傳。
// crawl=a 現行藍字｜b 底緣小牌｜c 盤面虛線箭頭｜d 球緣指向
(() => {
  const way = (/[?&]crawl=([a-d])/.exec(location.search) || [])[1] || 'a';
  TM.send = () => {}; store.set = () => {};
  const css = document.createElement('style');
  css.textContent = `
    body[data-crawl]:not([data-crawl="a"]) .cell .go { display:none; }
    body[data-crawl]:not([data-crawl="a"]) .cell.going .pos { display:block; }
    #crawl { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; z-index:4; overflow:visible; }
    #crawl path.line { fill:none; stroke:#e8584a; stroke-width:2.5; stroke-linecap:round; stroke-dasharray:3 7; animation:creep 1s linear infinite; filter:drop-shadow(0 0 3px #000); }
    #crawl circle { fill:none; stroke:#e8584a; stroke-width:1.5; stroke-dasharray:4 4; }
    #crawl path.head { fill:#e8584a; filter:drop-shadow(0 0 3px #000); }
    @keyframes creep { to { stroke-dashoffset:-20; } }
    #crawl .tag rect { fill:#5a120d; stroke:#c8503f; } #crawl .tag text { fill:#ffd9c9; font:700 11px var(--serif); text-anchor:middle; }
  `;
  document.head.appendChild(css);
  document.body.dataset.crawl = way;

  // 擺一個有好幾件孽緣要爬的盤面：換著位置試，直到至少三件有目的地
  let s = E.create(5, false, false); s.over = { win: false, why: 'ghost' }; s.power = 900; s.month = 17; s = E.step(s, { type: 'host' });
  const ids = ['tumor', 'devil', 'hungry', 'pus', 'curse', 'blank', 'grass', 'bone', 'mouth'];
  const open = s.cells.map((o, i) => (o && o.id === 'closed' ? null : i)).filter(i => i !== null);
  hide();
  for (let k = 1; k < 60; k++) {
    s.cells.forEach((o, i) => { if (!o || o.id !== 'closed') s.cells[i] = null; });
    ids.forEach((id, n) => { let j = open[(n * (k + 4) + k * k) % open.length]; while (s.cells[j]) j = open[(open.indexOf(j) + 1) % open.length]; s.cells[j] = { id, age: 1, eaten: 0, boost: 0, born: n + 1 }; });
    g = s; g.cells.g = g.graph; delete $('grid').dataset.layout; $('grid').innerHTML = ''; render();
    if ($('grid').querySelectorAll('.go').length >= 3) break;
  }

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.id = 'crawl'; $('body').appendChild(svg);
  setInterval(() => {
    const box = $('body').getBoundingClientRect(), cells = [...$('grid').children];
    const at = i => { const r = cells[i].getBoundingClientRect(); return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top, r: r.width / 2 }; };
    let out = '';
    cells.forEach((b, i) => {
      const go = b.querySelector('.go');
      if (!go) return;
      const to = go.textContent.slice(1), j = cells.findIndex((_, k) => E.at(k) === to);
      if (j < 0) return;
      if (way === 'a') return;
      const a = at(i), z = at(j), d = Math.hypot(z.x - a.x, z.y - a.y), ux = (z.x - a.x) / d, uy = (z.y - a.y) / d;
      const tri = (x, y, n) => `<path class="head" d="M${x + ux * n} ${y + uy * n}L${x - uy * n * .8} ${y + ux * n * .8}L${x + uy * n * .8} ${y - ux * n * .8}Z"/>`;
      if (way === 'b') { out += `<g class="tag"><rect x="${a.x - 26}" y="${a.y + a.r - 9}" width="52" height="17" rx="8"/><text x="${a.x}" y="${a.y + a.r + 3.5}">爬向 ${to}</text></g>`; return; }
      if (way === 'd') { out += tri(a.x + ux * (a.r + 2), a.y + uy * (a.r + 2), 10); return; }
      const x1 = a.x + ux * a.r, y1 = a.y + uy * a.r, x2 = z.x - ux * (z.r + 8), y2 = z.y - uy * (z.r + 8);
      out += `<path class="line" d="M${x1} ${y1}L${x2} ${y2}"/>${tri(x2, y2, 8)}<circle cx="${z.x}" cy="${z.y}" r="${z.r + 3}"/>`;
    });
    if (svg.dataset.html !== out) { svg.dataset.html = out; svg.innerHTML = out; }
  }, 120);
})();
