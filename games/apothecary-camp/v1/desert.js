// 營地與荒漠的插畫，每張 400×300
const Desert = (function () {
  let seed = 1;
  const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const f = n => n.toFixed(1);
  const sky = (id, a, b) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="300" fill="url(#${id})"/>`;
  const dune = (y, h, color) => `<path d="M0 ${y} Q70 ${y - h} 160 ${y - h * .2} T330 ${y - h * .5} T400 ${y} V300 H0Z" fill="${color}"/>`;
  function grains(y0, n, color) {
    let s = '';
    for (let i = 0; i < n; i++) s += `<circle cx="${f(R() * 400)}" cy="${f(y0 + R() * (300 - y0))}" r="${f(.5 + R() * 1.4)}" fill="${color}" opacity="${f(.25 + R() * .5)}"/>`;
    return s;
  }
  // 結界：遠處一道發亮的水紋
  const barrier = x => [0, 1, 2, 3].map(i => `<path class="glow" d="M${x + i * 7} 0 C${x - 20 + i * 9} 70 ${x + 30 + i * 5} 130 ${x - 4 + i * 8} 196" stroke="#bff4ff" stroke-width="${i ? 1 : 2.5}" fill="none" opacity="${.75 - i * .16}"/>`).join('');

  function camp(whiteness) {
    const hair = ['#4a3b33', '#9d948c', '#d8d4d0', '#f4f2f0'][whiteness];
    return sky('d_camp', '#d9a875', '#8c6a62') +
      `<path d="M300 0 C280 70 330 130 296 200 H400 V0Z" fill="#1c3650"/>` + barrier(298) +
      dune(196, 34, '#b98a5e') + dune(232, 22, '#a57a52') + grains(200, 120, '#e8c796') +
      // 帳篷
      '<path d="M26 238 L104 120 L186 238Z" fill="#6e4b52"/><path d="M104 120 L130 238 L186 238Z" fill="#553940"/><path d="M80 238 L104 160 L126 238Z" fill="#231a22"/><path d="M104 120 L104 104" stroke="#3a2b30" stroke-width="3"/><path d="M104 104 l22 7 l-22 7Z" fill="#8fd6cf"/>' +
      // 工作台與瓶罐
      '<rect x="204" y="214" width="70" height="7" fill="#4a3528"/><path d="M210 221 V244 M268 221 V244" stroke="#4a3528" stroke-width="5"/>' +
      '<path d="M214 214 v-16 h5 v-7 h6 v7 h5 v16Z" fill="#7fd0c8" opacity=".85"/><circle cx="243" cy="205" r="9" fill="#7a6bd0" opacity=".85"/><rect x="240" y="190" width="6" height="8" fill="#7a6bd0"/><path d="M256 214 q-2 -12 7 -12 q9 0 7 12Z" fill="#c9a25a"/>' +
      // 病人
      `<g transform="translate(176 238)"><path d="M-17 22 C-19 -8 -8 -22 4 -22 C18 -22 24 -2 24 22Z" fill="#39445c"/><circle cx="4" cy="-33" r="13" fill="#c99b7c"/><path d="M-10 -34 C-12 -54 22 -54 18 -32 C14 -44 6 -46 4 -40 C0 -46 -6 -42 -10 -34Z" fill="${hair}"/><path d="M-2 -33 h4 M9 -33 h4" stroke="#33261f" stroke-width="1.6"/></g>` +
      // 同伴
      '<g transform="translate(336 240)"><path d="M-14 24 C-14 -16 -6 -26 2 -26 C12 -26 16 -10 16 24Z" fill="#4a3550"/><circle cx="1" cy="-36" r="11" fill="#b98a6e"/><path d="M-11 -38 C-9 -54 15 -52 12 -37 C6 -44 -4 -42 -11 -38Z" fill="#2c211c"/></g>';
  }

  // 蟻巢：右側剖開的土丘，背景荒漠
  function nest() {
    let rocks = '';
    for (let i = 0; i < 9; i++) { const x = R() * 400, y = 214 + R() * 80, r = 2 + R() * 7; rocks += `<path d="M${f(x - r)} ${f(y)} L${f(x - r * .3)} ${f(y - r * .8)} L${f(x + r)} ${f(y - r * .2)} L${f(x + r * .6)} ${f(y + r * .4)}Z" fill="#7c5b43"/>`; }
    return sky('d_nest', '#e2b884', '#a77c66') + dune(180, 40, '#c39363') + dune(214, 18, '#ad805a') + grains(190, 160, '#ecd0a0') + rocks +
      '<path d="M158 226 C186 170 208 112 250 104 C292 112 318 170 352 226Z" fill="#6f5242"/><path d="M178 226 C200 178 220 128 250 122 C282 130 300 180 328 226Z" fill="#5a4136"/>' +
      '<ellipse cx="232" cy="162" rx="10" ry="12" fill="#1c1214"/><ellipse cx="204" cy="212" rx="13" ry="11" fill="#1c1214"/><ellipse cx="284" cy="206" rx="9" ry="10" fill="#1c1214"/>';
  }

  const SCENES = { camp0: () => camp(0), camp1: () => camp(1), camp2: () => camp(2), camp3: () => camp(3), nest };
  return name => {
    seed = 11 + name.length * 97;
    return `<svg viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg">${SCENES[name]()}</svg>`;
  };
})();
