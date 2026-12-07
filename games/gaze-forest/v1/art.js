// 程式繪製的生物造型試驗：每個函式回傳一張 SVG（400×300）
const Creatures = (function () {
  let seed = 7;
  const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const f = n => n.toFixed(1);

  // 沿著橢圓長出毛尖的輪廓
  function furBlob(cx, cy, rx, ry, rot, tufts, len) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const pt = (a, k) => {
      const x = Math.cos(a) * (rx + k), y = Math.sin(a) * (ry + k);
      return `${f(cx + x * c - y * s)} ${f(cy + x * s + y * c)}`;
    };
    let d = 'M' + pt(0, 0);
    for (let i = 0; i < tufts; i++) {
      const a = i / tufts * Math.PI * 2, b = (i + 1) / tufts * Math.PI * 2;
      const tip = a + (b - a) * (.55 + R() * .5), k = len * (.2 + R() * R() * 1.3);
      d += ` Q${pt(a + (b - a) * .3, k * .45)} ${pt(tip, k)} Q${pt(b, k * .1)} ${pt(b, 0)}`;
    }
    return d + 'Z';
  }

  const wrap = (defs, body) => `<svg viewBox="0 0 400 300" width="400" height="300" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>${body}</svg>`;
  const lin = (id, a, b, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const rad = (id, a, b) => `<radialGradient id="${id}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}" stop-opacity="0"/></radialGradient>`;

  // 獨角兔：深灰毛皮、血紅雙眸、額上寒光尖角；伏低蓄勢
  function rabbit() {
    seed = 11;
    const defs = lin('rb', '#6a6f7b', '#23252c') + lin('rh', '#ffffff', '#6f93ad', 1, 1) + rad('eye', '#ff2b2b', '#ff2b2b') + rad('ground', '#000', '#000');
    const leg = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
    return wrap(defs, `
      <ellipse cx="195" cy="252" rx="150" ry="18" fill="url(#ground)" opacity=".7"/>
      <path d="${furBlob(70, 178, 20, 18, 0, 14, 9)}" fill="#7b808c"/>
      ${leg('M215 215 C230 232 262 240 292 242 C302 244 300 254 288 253 L232 252 C214 246 204 232 200 220Z', '#1b1d22')}
      <path d="${furBlob(150, 180, 86, 56, -.12, 46, 8)}" fill="url(#rb)"/>
      <path d="${furBlob(116, 196, 48, 45, .3, 30, 7)}" fill="url(#rb)"/>
      ${leg('M100 220 C118 240 150 240 175 243 C190 246 186 256 170 255 L98 254 C78 250 78 230 90 216Z', '#33363f')}
      <path d="${furBlob(222, 187, 36, 42, -.3, 26, 7)}" fill="url(#rb)"/>
      <path d="M238 142 C214 96 160 70 112 74 C150 90 178 112 222 164Z" fill="#2a2c34"/>
      <path d="${furBlob(263, 163, 45, 38, .22, 30, 5)}" fill="url(#rb)"/>
      <path d="M248 134 C232 86 190 52 140 44 C174 70 196 102 224 150Z" fill="#4a4e59"/>
      <path d="M236 128 C220 94 194 70 168 58 C190 80 208 104 226 138Z" fill="#7a4a55"/>
      <path d="M296 160 C318 164 324 180 312 188 C298 197 280 194 268 190Z" fill="#555a66"/>
      <path d="M319 175 l-9 2 l5 6Z" fill="#1a1b20"/>
      <path d="M312 186 q-10 4 -20 1" stroke="#15161a" stroke-width="2" fill="none"/>
      <path d="M295 188 l3 9 l4 -9Z M306 188 l2 7 l4 -8Z" fill="#e9eef3"/>
      <path d="M277 134 C300 108 332 74 372 40 C346 84 318 122 295 144Z" fill="url(#rh)"/>
      <path d="M284 135 C308 106 336 74 366 46" stroke="#fff" stroke-width="1.5" fill="none" opacity=".9"/>
      <circle cx="283" cy="161" r="17" fill="url(#eye)" opacity=".75"/>
      <path d="M273 157 Q285 151 296 163 Q283 170 273 157Z" fill="#e3101d"/>
      <circle cx="288" cy="160" r="2" fill="#ffd9d9"/>
      <path d="M270 152 L300 160" stroke="#17181d" stroke-width="5" stroke-linecap="round"/>
      <path d="M317 173 q18 -9 36 -8 M319 177 q18 -1 35 5 M317 182 q14 7 27 18" stroke="#c3c9d4" stroke-width=".9" fill="none" opacity=".8"/>
      <path d="M304 178 q-20 -3 -40 4 M304 182 q-19 3 -36 15 M306 185 q-14 8 -24 22" stroke="#e4e9f1" stroke-width="1.1" fill="none" opacity=".9"/>
      <path d="M305 179 h.1 M308 183 h.1 M302 184 h.1" stroke="#22242a" stroke-width="2" stroke-linecap="round"/>
    `);
  }

  // 肩粗腕細的四肢，末端三根小趾
  function limb(x0, y0, mx, my, x1, y1, fill) {
    const dx = x1 - mx, dy = y1 - my, n = Math.hypot(dx, dy), ux = dx / n, uy = dy / n;
    let toes = '';
    for (const a of [-.7, 0, .7]) {
      const tx = ux * Math.cos(a) - uy * Math.sin(a), ty = ux * Math.sin(a) + uy * Math.cos(a);
      toes += `<path d="M${x1} ${y1} l${f(tx * 9)} ${f(ty * 9)}" stroke="${fill}" stroke-width="2.6" stroke-linecap="round"/>`;
    }
    return `<path d="M${x0 - 9} ${y0} Q${mx - 7} ${my} ${f(x1 + uy * 3)} ${f(y1 - ux * 3)} L${f(x1 - uy * 3)} ${f(y1 + ux * 3)} Q${mx + 7} ${my} ${x0 + 9} ${y0}Z" fill="${fill}"/>` + toes;
  }

  // 躍隱鼯：銀灰混淡棕、大眼、身後拖著老底片般的殘影
  function squirrelBody(fill, belly, face) {
    seed = 23;
    return `
      <path d="M-52 6 C-92 20 -120 -8 -160 6 C-182 14 -190 34 -168 36 C-140 40 -112 52 -84 40 C-68 32 -58 24 -46 18Z" fill="${fill}"/>
      <path d="M40 -22 L66 -76 C30 -58 -10 -54 -56 -72 L-44 -8 L-44 10 L-60 74 C-14 56 28 58 68 78 L40 24Z" fill="${belly}"/>
      ${limb(34, -14, 56, -44, 64, -72, fill)}${limb(34, 16, 56, 46, 66, 74, fill)}${limb(-38, -10, -40, -40, -56, -69, fill)}${limb(-38, 12, -42, 42, -59, 71, fill)}
      <path d="${furBlob(-4, 1, 56, 23, 0, 30, 6)}" fill="${fill}"/>
      <path d="M38 -22 L36 -42 L55 -28Z M38 22 L36 42 L55 28Z" fill="${fill}"/>
      <path d="${furBlob(52, 0, 27, 26, 0, 22, 5)}" fill="${fill}"/>
      ${face || ''}`;
  }
  function squirrel() {
    const defs = lin('sq', '#d6d3cf', '#a38a70') + lin('sm', '#bfa88e', '#7c6a5a') + rad('glow', '#8fe9ff', '#8fe9ff');
    const eye = y => `<circle cx="62" cy="${y}" r="9" fill="#1c1a22"/><circle cx="65" cy="${y - 3}" r="3.2" fill="#fff"/><circle cx="59" cy="${y + 3}" r="1.4" fill="#9fe8ff"/>`;
    const face = eye(-11) + eye(11) + '<path d="M78 -3 L83 0 L78 3Z" fill="#6b4a4a"/><path d="M-20 -6 C0 -10 20 -8 34 -2 M-20 7 C0 11 20 9 34 3" stroke="#fff" stroke-width="2" opacity=".45" fill="none"/>';
    let ghosts = '';
    [[62, 232, .12, .56], [112, 212, .2, .66], [168, 188, .34, .78]].forEach(([x, y, o, k]) => {
      ghosts += `<g transform="translate(${x} ${y}) rotate(-24) scale(${k})" opacity="${o}">${squirrelBody('#8fe9ff', '#5fb8d8')}</g>`;
    });
    seed = 5;
    let motes = '';
    for (let i = 0; i < 46; i++) { const t = R(); motes += `<circle cx="${f(40 + t * 210 + R() * 40 - 20)}" cy="${f(250 - t * 100 + R() * 60 - 30)}" r="${f(.6 + R() * 2)}" fill="#bff4ff" opacity="${f(.2 + t * .6)}"/>`; }
    return wrap(defs, `
      <ellipse cx="250" cy="150" rx="140" ry="110" fill="url(#glow)" opacity=".16"/>
      ${ghosts}${motes}
      <g transform="translate(262 140) rotate(-24) scale(1.08)">${squirrelBody('url(#sq)', 'url(#sm)', face)}</g>
    `);
  }

  function squirrelSprite() {
    const defs = lin('sq', '#d6d3cf', '#a38a70') + lin('sm', '#bfa88e', '#7c6a5a');
    const eye = y => `<circle cx="62" cy="${y}" r="9" fill="#1c1a22"/><circle cx="65" cy="${y - 3}" r="3.2" fill="#fff"/>`;
    return wrap(defs, `<g transform="translate(250 150)">${squirrelBody('url(#sq)', 'url(#sm)', eye(-11) + eye(11) + '<path d="M78 -3 L83 0 L78 3Z" fill="#6b4a4a"/>')}</g>`);
  }

  // 幽風隼：半透明淡青晶羽、修長、頭後一對向後延伸的晶角
  function falcon() {
    seed = 41;
    const defs = lin('fa', '#eaffff', '#4fb4c4') + lin('fb', '#bdf3f0', '#3a7f9e', 1, 1) + lin('fh', '#ffffff', '#7fe0da', 1, 0) + rad('halo', '#a8fff2', '#a8fff2');
    // 一側翅膀：一排細長的晶片
    let feathers = '';
    const lead = t => [14 + t * 170, -8 - Math.sin(t * 2.3) * 52 - t * 18];
    for (let i = 13; i >= 0; i--) {
      const t = i / 13, [x, y] = lead(t), len = 56 + Math.sin(t * Math.PI) * 30 + t * 24;
      const ang = 1.72 - t * 1.45, tx = x + Math.cos(ang) * len, ty = y + Math.sin(ang) * len;
      const nx = -Math.sin(ang) * 9, ny = Math.cos(ang) * 9, mx = x + (tx - x) * .55, my = y + (ty - y) * .55;
      feathers += `<path d="M${f(x)} ${f(y)} L${f(mx + nx)} ${f(my + ny)} L${f(tx)} ${f(ty)} L${f(mx - nx)} ${f(my - ny)}Z" fill="url(#${i % 2 ? 'fa' : 'fb'})" opacity="${f(.5 + R() * .28)}" stroke="#e8ffff" stroke-width=".8"/>`;
      feathers += `<path d="M${f(x)} ${f(y)} L${f(tx)} ${f(ty)}" stroke="#fff" stroke-width=".7" opacity=".55"/>`;
    }
    let arm = 'M10 -4';
    for (let i = 1; i <= 10; i++) { const [x, y] = lead(i / 10); arm += ` L${f(x)} ${f(y - 4)}`; }
    for (let i = 10; i >= 0; i--) { const [x, y] = lead(i / 10); arm += ` L${f(x)} ${f(y + 15 - i)}`; }
    const wing = feathers + `<path d="${arm}Z" fill="url(#fa)" opacity=".85" stroke="#fff" stroke-width="1"/>`;
    const horn = s => `<path d="M${s * 7} -40 C${s * 20} -50 ${s * 30} -34 ${s * 38} 4 C${s * 25} -20 ${s * 18} -30 ${s * 5} -30Z" fill="url(#fh)" opacity=".95"/>`;
    return wrap(defs, `
      <ellipse cx="200" cy="130" rx="190" ry="105" fill="url(#halo)" opacity=".18"/>
      <g transform="translate(200 118) scale(.7)">
        <g>${wing}</g><g transform="scale(-1 1)">${wing}</g>
        <path d="M-9 30 L-34 130 L-8 96 L0 148 L8 96 L34 130 L9 30Z" fill="url(#fb)" opacity=".7" stroke="#e8ffff" stroke-width=".8"/>
        <path d="M0 -42 C18 -28 21 6 11 38 L0 64 L-11 38 C-21 6 -18 -28 0 -42Z" fill="url(#fa)" stroke="#fff" stroke-width="1"/>
        <path d="M0 -20 L11 6 L0 52 L-11 6Z" fill="#fff" opacity=".35"/>
        ${horn(1)}${horn(-1)}
        <path d="M0 -62 C14 -58 17 -40 10 -28 L0 -22 L-10 -28 C-17 -40 -14 -58 0 -62Z" fill="url(#fa)" stroke="#fff" stroke-width="1"/>
        <path d="M-5 -34 L0 -20 L5 -34Z" fill="#2f5d70"/>
        <path d="M-12 -45 L-4 -41 M12 -45 L4 -41" stroke="#123a4a" stroke-width="3.5" stroke-linecap="round"/>
      </g>
    `);
  }

  return { rabbit, squirrel, squirrelSprite, falcon };
})();
