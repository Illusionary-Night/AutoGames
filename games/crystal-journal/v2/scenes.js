// 場景插畫：背景加上 art.js 的生物造型，每張 400×300
const Scenes = (function () {
  let seed = 1;
  const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const f = n => n.toFixed(1);
  const place = (svg, x, y, w, cls) => `<g class="${cls || ''}">` +
    svg.replace('viewBox="0 0 400 300" width="400" height="300"', `x="${x}" y="${y}" width="${w}" height="${w * .75}" viewBox="0 0 400 300" overflow="visible"`) + '</g>';

  function sky(top, bottom) {
    const id = "s_sky" + top.slice(1);
    return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>
      <radialGradient id="s_fruit"><stop offset="0" stop-color="#e8f4ff"/><stop offset=".35" stop-color="#5d9dff"/><stop offset="1" stop-color="#3c78ff" stop-opacity="0"/></radialGradient></defs>
      <rect width="400" height="300" fill="url(#${id})"/>`;
  }
  function trunks(color, n, top) {
    let s = '';
    for (let i = 0; i < n; i++) {
      const x = R() * 400, y = top + R() * 90, w = 8 + R() * 16;
      s += `<path d="M${f(x - w)} 300 L${f(x - w * .35)} ${f(y)} L${f(x)} ${f(y - 30)} L${f(x + w * .35)} ${f(y)} L${f(x + w)} 300Z" fill="${color}"/>`;
    }
    return s;
  }
  function leaves(cx, cy, rx, ry, n) {
    let s = '';
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28, d = Math.sqrt(R()), x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d, k = 4 + R() * 6;
      s += `<path d="M${f(x)} ${f(y - k)} L${f(x + k * .3)} ${f(y - k * .3)} L${f(x + k)} ${f(y)} L${f(x + k * .3)} ${f(y + k * .3)} L${f(x)} ${f(y + k)} L${f(x - k * .3)} ${f(y + k * .3)} L${f(x - k)} ${f(y)} L${f(x - k * .3)} ${f(y - k * .3)}Z" fill="${['#8fb8bd', '#a9cfd0', '#6c95a3'][i % 3]}" opacity="${f(.45 + R() * .45)}"/>`;
    }
    return s;
  }
  const fruit = (x, y, k = 1) => `<circle class="glow" cx="${x}" cy="${y}" r="${13 * k}" fill="url(#s_fruit)"/><circle cx="${x}" cy="${y}" r="${4.5 * k}" fill="#79b4ff"/>`;
  const cloud = (x, y, k, o) => `<g class="drift" fill="#dbe9f5" opacity="${o}">` +
    [[0, 0, 22], [-24, 6, 16], [24, 5, 17], [-8, -11, 16], [13, -8, 15], [-38, 10, 9], [40, 10, 10]].map(([dx, dy, r]) => `<circle cx="${x + dx * k}" cy="${y + dy * k}" r="${r * k}"/>`).join('') + '</g>';
  const butterfly = (x, y, a, k, delay) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${k})"><g class="flit" style="animation-delay:${delay}s">
    <path d="M0 0 C-6 -16 -24 -18 -19 -5 C-17 2 -8 3 0 0 C-14 4 -16 15 -7 13 C-3 12 -1 6 0 0Z" fill="#3f8cff"/>
    <path d="M0 0 C6 -16 24 -18 19 -5 C17 2 8 3 0 0 C14 4 16 15 7 13 C3 12 1 6 0 0Z" fill="#63a9ff"/>
    <path d="M0 -6 L0 8 M0 -6 l-4 -6 M0 -6 l4 -6" stroke="#12284a" stroke-width="1.6" fill="none"/></g></g>`;
  const ground = (y, color) => `<path d="M0 ${y} Q100 ${y - 16} 200 ${y} T400 ${y} V300 H0Z" fill="${color}"/>`;
  function grass(y0, n, color) {
    let s = `<g class="sway">`;
    for (let i = 0; i < n; i++) {
      const x = R() * 420 - 10, y = y0 + R() * (300 - y0), h = 14 + R() * 26;
      s += `<path d="M${f(x)} ${f(y)} q${f(-2 + R() * 4)} ${f(-h * .6)} ${f(8 + R() * 8)} ${f(-h)} q${f(-4)} ${f(h * .5)} ${f(-4)} ${f(h)}Z" fill="${color}" opacity="${f(.55 + R() * .45)}"/>`;
    }
    return s + '</g>';
  }
  const mainTree = () => `<path d="M150 300 C172 240 176 180 168 120 L120 70 M168 130 L240 62 M176 190 C220 160 262 150 318 112" stroke="#8d9aab" stroke-width="13" fill="none" stroke-linecap="round"/>
    <path d="M146 300 C176 240 172 170 168 120 L192 120 C190 190 196 250 214 300Z" fill="#8d9aab"/>`;

  const SCENES = {
    gate() {
      let ripples = '';
      for (let i = 0; i < 6; i++) ripples += `<path class="glow" d="M${250 + i * 8} 0 C${215 + i * 12} 90 ${290 + i * 6} 190 ${244 + i * 10} 300" stroke="#bff4ff" stroke-width="${i ? 1 : 3}" fill="none" opacity="${.7 - i * .1}"/>`;
      return sky('#e0b98a', '#8a6a63') + ground(232, '#b48d68') +
        `<path d="M262 0 C228 90 300 190 256 300 H400 V0Z" fill="#17304a"/>` +
        `<g transform="translate(262 0)">${trunks('#0f2034', 3, 120).replace(/M(-?[\d.]+)/g, 'M$1')}</g>` + ripples +
        `<g transform="translate(120 196)"><path d="M0 -34 C14 -34 18 -12 22 44 L-22 44 C-18 -12 -14 -34 0 -34Z" fill="#2b2f45"/><circle cy="-40" r="13" fill="#3b4160"/></g>` +
        `<g transform="translate(170 214) scale(.82)"><path d="M0 -34 C14 -34 18 -12 22 44 L-22 44 C-18 -12 -14 -34 0 -34Z" fill="#4a3550"/><circle cy="-40" r="13" fill="#5c4262"/></g>`;
    },
    tree() {
      return sky('#2f5578', '#101d2c') + trunks('#162a3f', 10, 110) + ground(268, '#0d1824') + mainTree() +
        leaves(150, 80, 100, 55, 90) + leaves(262, 66, 82, 46, 60) + leaves(318, 108, 48, 30, 24) +
        [[108, 108], [140, 66], [196, 98], [232, 52], [284, 86], [120, 44], [262, 108]].map(([x, y]) => fruit(x, y)).join('') +
        butterfly(52, 150, -20, .9, 0) + butterfly(78, 196, 25, .65, .3) + butterfly(34, 104, 10, .55, .6) + butterfly(356, 172, -35, .8, .2) + butterfly(344, 214, 15, .55, .5) +
        '<path d="M52 150 q40 -22 36 -44 q-18 -4 -50 14 M356 172 q-26 -14 -20 -36 q16 -8 44 4" stroke="#8fc2ff" stroke-width="1.2" stroke-dasharray="3 6" fill="none" opacity=".6"/>';
    },
    stage() {
      return sky('#2f5578', '#101d2c') + trunks('#162a3f', 10, 110) + ground(268, '#0d1824') + mainTree() +
        leaves(150, 80, 100, 55, 90) + leaves(252, 70, 70, 42, 50) + leaves(318, 122, 44, 28, 22) +
        [[108, 108], [140, 66], [196, 98], [232, 52], [284, 86], [120, 44], [262, 128]].map(([x, y]) => fruit(x, y)).join('');
    },
    canopy() {
      return sky('#3f6c93', '#17293d') + trunks('#1d344d', 5, 190) + leaves(60, 40, 120, 70, 80) + leaves(350, 60, 110, 80, 80) +
        '<path d="M-10 262 C90 236 200 238 410 192" stroke="#8d9aab" stroke-width="20" fill="none" stroke-linecap="round"/>' +
        fruit(60, 226, 1.4) + fruit(352, 232, 1.2) + leaves(330, 270, 90, 30, 40) +
        place(Creatures.squirrel(), 30, 20, 340, 'bob');
    },
    meadow() {
      return sky('#35607a', '#14303a') + trunks('#17303f', 8, 80) + ground(190, '#1f4a40') + grass(196, 120, '#4f9a72') +
        `<ellipse cx="96" cy="236" rx="40" ry="13" fill="#070d0c"/><circle class="glow" cx="86" cy="236" r="2.4" fill="#ff4040"/><circle class="glow" cx="100" cy="236" r="2.4" fill="#ff4040"/>` +
        // 蜷著睡的小獸
        `<g transform="translate(158 226)"><ellipse rx="27" ry="19" fill="#c6bcb0"/><path d="M-24 4 C-30 30 22 32 30 8 C20 20 -8 24 -14 6Z" fill="#a38a70"/><circle cx="17" cy="-8" r="13" fill="#d6d3cf"/><path d="M12 -19 l1 -10 l8 8Z" fill="#a38a70"/><path d="M14 -8 q4 4 9 0" stroke="#1c1a22" stroke-width="2" fill="none"/></g>` +
        '<g class="glow" fill="#bfe8ff" font-size="15" font-family="serif"><text x="190" y="200">z</text><text x="200" y="186">z</text></g>' +
        `<g transform="translate(400 0) scale(-1 1)">${place(Creatures.rabbit(), 6, 108, 220)}</g>` +
        grass(262, 60, '#2f7058');
    },
    sky() {
      return sky('#5f90bd', '#1c3a44') + cloud(262, 62, 1.35, .72) + trunks('#163240', 6, 170) + ground(226, '#1f4a40') + grass(232, 80, '#4f9a72') +
        `<g transform="rotate(-24 150 210)">${place(Creatures.rabbit(), 40, 90, 240)}</g>` + grass(272, 40, '#2f7058');
    },
    falcon() {
      return sky('#6aa0cc', '#1d3a50') + cloud(60, 60, .8, .35) + cloud(356, 110, .7, .3) + trunks('#163240', 7, 220) +
        place(Creatures.falcon(), -10, -6, 420, 'bob') +
        `<g transform="translate(206 190) rotate(24) scale(.24)"><g transform="translate(-200 -150)">${place(Creatures.rabbit(), 0, 0, 400)}</g></g>`;
    },
    feather() {
      return sky('#31506c', '#101d2c') + trunks('#162a3f', 8, 130) + ground(250, '#0f1f28') +
        `<defs><linearGradient id="s_fe" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eaffff"/><stop offset="1" stop-color="#4fb4c4"/></linearGradient><radialGradient id="s_ha"><stop offset="0" stop-color="#a8fff2" stop-opacity=".5"/><stop offset="1" stop-color="#a8fff2" stop-opacity="0"/></radialGradient></defs>
        <circle class="glow" cx="200" cy="140" r="120" fill="url(#s_ha)"/>
        <g class="bob"><g transform="translate(200 140) rotate(34)"><path d="M0 -100 L22 -56 L16 -40 L28 -20 L20 -4 L30 22 L18 34 L22 58 L0 78 L-18 52 L-12 40 L-26 18 L-16 6 L-24 -26 L-14 -38 L-20 -62Z" fill="url(#s_fe)" opacity=".82" stroke="#fff" stroke-width="1"/><path d="M0 -100 L0 108" stroke="#fff" stroke-width="2"/><path d="M0 -60 L20 -40 M0 -30 L-22 -8 M0 4 L26 24 M0 30 L-16 50" stroke="#fff" stroke-width=".8" opacity=".7"/></g></g>`;
    },
  };

  return name => {
    seed = 7 + name.length * 131;
    return `<svg viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg">${SCENES[name]()}</svg>`;
  };
})();
