// 點對點直連（WebRTC）。連線資訊由玩家手動複製貼上，沒有自己的伺服器
(function (root) {
  // 公開的免費 STUN 服務，只用來查詢自己的對外位址；不使用付費的中繼（TURN）服務
  const CONFIG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
  const MAX_CODE = 2000, MAX_CANDIDATES = 8;
  const WAIT_LIMIT = 10 * 60 * 1000; // 加入者最多等房主 10 分鐘

  // ---- 連線碼：只保存建立資料通道必要的欄位，再從固定範本還原 SDP ----
  // P2.<base64url>，內容依序為：版本與類型、setup、ufrag、pwd、憑證指紋、位址清單
  const SETUPS = ['actpass', 'active', 'passive'];
  const hex = b => b.toString(16).padStart(2, '0');

  function packAddress(ip) {
    let m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.local$/i.exec(ip);
    if (m) return [2, ...m[1].replace(/-/g, '').match(/../g).map(x => parseInt(x, 16))];
    if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return [0, ...ip.split('.').map(Number)];
    if (!/^[0-9a-f:]+$/i.test(ip)) return null;
    const [head, tail] = ip.split('::').map(s => s ? s.split(':') : []);
    const groups = tail ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail] : head;
    return groups.length === 8 ? [1, ...groups.flatMap(g => { const v = parseInt(g, 16); return [v >> 8, v & 255]; })] : null;
  }

  function pack(desc) {
    const get = key => { const m = new RegExp('^a=' + key + ':(.+)$', 'm').exec(desc.sdp); if (!m) throw new Error('瀏覽器產生的連線資訊缺少 ' + key); return m[1].trim(); };
    const text = s => [s.length, ...new TextEncoder().encode(s)];
    const print = get('fingerprint').split(' ');
    if (print[0].toLowerCase() !== 'sha-256') throw new Error('不支援的憑證格式');
    const list = [];
    for (const line of desc.sdp.split(/\r?\n/)) {
      // a=candidate:<foundation> <component> <protocol> <priority> <ip> <port> typ <type>
      const p = line.startsWith('a=candidate:') ? line.split(' ') : null;
      if (!p || p[1] !== '1' || p[2].toLowerCase() !== 'udp' || (p[7] !== 'host' && p[7] !== 'srflx')) continue;
      const address = packAddress(p[4]), port = +p[5];
      if (address && list.length < MAX_CANDIDATES) list.push([address[0] | (p[7] === 'srflx' ? 4 : 0), ...address.slice(1), port >> 8, port & 255]);
    }
    if (!list.length) throw new Error('找不到可用的網路位址，請確認網路已連線。');
    return new Uint8Array([desc.type === 'offer' ? 0 : 1, SETUPS.indexOf(get('setup')), ...text(get('ice-ufrag')), ...text(get('ice-pwd')),
      ...print[1].split(':').map(x => parseInt(x, 16)), list.length, ...list.flat()]);
  }

  function unpack(bytes) {
    let i = 0;
    const take = n => { if (i + n > bytes.length) throw new Error('short'); return Array.from(bytes.slice(i, i += n)); };
    const one = () => take(1)[0];
    const text = () => { const s = String.fromCharCode(...take(one())); if (!/^[A-Za-z0-9+/=_-]+$/.test(s)) throw new Error('text'); return s; };
    const type = ['offer', 'answer'][one()], setup = SETUPS[one()];
    if (!type || !setup) throw new Error('type');
    const ufrag = text(), pwd = text(), print = take(32).map(hex).join(':').toUpperCase();
    const count = one();
    if (!count || count > MAX_CANDIDATES) throw new Error('count');
    const candidates = [];
    for (let n = 0; n < count; n++) {
      const flag = one(), family = flag & 3, srflx = flag & 4;
      let ip;
      if (family === 0) ip = take(4).join('.');
      else if (family === 1) ip = take(16).map(hex).join('').match(/.{4}/g).join(':');
      else if (family === 2) ip = take(16).map(hex).join('').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5') + '.local';
      else throw new Error('family');
      const [a, b] = take(2);
      const priority = (srflx ? 100 : 126) * 16777216 + (65535 - n) * 256 + 255;
      candidates.push(`a=candidate:${n + 1} 1 udp ${priority} ${ip} ${a * 256 + b} typ ${srflx ? 'srflx raddr 0.0.0.0 rport 0' : 'host'}`);
    }
    if (i !== bytes.length) throw new Error('long');
    const sdp = ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
      'a=ice-ufrag:' + ufrag, 'a=ice-pwd:' + pwd, 'a=fingerprint:sha-256 ' + print, 'a=setup:' + setup, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144',
      ...candidates, ''].join('\r\n');
    return { type, sdp };
  }

  const encode = desc => 'P2.' + btoa(String.fromCharCode(...pack(desc))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  function decode(code, type) {
    const text = code.replace(/\s+/g, '');
    const m = /^P2\.([A-Za-z0-9_-]+)$/.exec(text);
    if (!m || text.length > MAX_CODE) throw new Error('連線碼格式不對，請確認有完整複製，且雙方使用同一版遊戲。');
    let desc;
    try { desc = unpack(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))); }
    catch (e) { throw new Error('連線碼讀不出來，請確認有完整複製。'); }
    if (desc.type !== type) throw new Error(type === 'offer' ? '這不是邀請碼。' : '這不是回覆碼。');
    return desc;
  }

  // 等位址收集完成，才能把所有資訊放進一組連線碼
  const gathered = pc => new Promise(done => {
    if (pc.iceGatheringState === 'complete') return done();
    const timer = setTimeout(done, 4000);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(timer); done(); } });
  });

  // handlers = { open(), message(obj), close() }
  function create(handlers) {
    const pc = new RTCPeerConnection(CONFIG);
    let channel = null, closed = false, opened = false, answering = false, waiting = null;
    const stopWaiting = () => { clearInterval(waiting); waiting = null; };
    const lost = () => { if (!closed) { closed = true; stopWaiting(); pc.close(); handlers.close(); } };

    // 加入者送出回覆碼後，房主可能很久才貼上。底層連線若在這段時間判定失敗就無法恢復，
    // 所以持續補上房主的位址與佔位位址（192.0.2.x 為保留的文件用網段），讓它一直處於嘗試中
    function keepTrying(offer) {
      const real = offer.sdp.split(/\r?\n/).filter(l => l.startsWith('a=candidate:')).map(l => l.slice(2));
      const add = candidate => pc.addIceCandidate({ candidate, sdpMid: '0' }).catch(() => {});
      const started = Date.now();
      let n = 0;
      waiting = setInterval(() => {
        if (Date.now() - started > WAIT_LIMIT) return lost();
        n++;
        add(`candidate:90${n} 1 udp 1 192.0.2.${n % 250 + 1} 9 typ host`);
        real.forEach(line => add(line.replace(/ udp (\d+) /, (m, p) => ` udp ${p - n} `)));
      }, 5000);
    }
    function bind(ch) {
      channel = ch;
      ch.onopen = () => { opened = true; stopWaiting(); handlers.open(); };
      ch.onclose = lost;
      ch.onmessage = ev => {
        let data;
        try { data = JSON.parse(ev.data); } catch (e) { return; }
        if (data && typeof data === 'object') handlers.message(data);
      };
    }
    // 加入者在接通前的 failed 不立即放棄，由 keepTrying 的時限決定
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === 'closed' || (s === 'failed' && (opened || !answering))) lost();
    };
    pc.ondatachannel = ev => bind(ev.channel);

    return {
      // 房主：產生邀請碼
      async invite() {
        bind(pc.createDataChannel('game'));
        await pc.setLocalDescription(await pc.createOffer());
        await gathered(pc);
        return encode(pc.localDescription);
      },
      // 加入者：讀邀請碼，產生回覆碼
      async answer(code) {
        const offer = decode(code, 'offer');
        answering = true;
        await pc.setRemoteDescription(offer);
        // 讓加密握手由房主發起（加入者設為 passive）。否則加入者會在房主貼上前就開始握手，重試幾分鐘後放棄
        const reply = await pc.createAnswer();
        await pc.setLocalDescription({ type: reply.type, sdp: reply.sdp.replace('a=setup:active', 'a=setup:passive') });
        keepTrying(offer);
        await gathered(pc);
        return encode(pc.localDescription);
      },
      // 房主：讀回覆碼，完成連線
      async accept(code) { await pc.setRemoteDescription(decode(code, 'answer')); },
      send(data) { if (channel && channel.readyState === 'open') channel.send(JSON.stringify(data)); },
      close() { closed = true; stopWaiting(); pc.close(); },
    };
  }

  root.Net = { create };
})(this);
