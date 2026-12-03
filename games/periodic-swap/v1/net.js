// 點對點直連（WebRTC）。連線資訊由玩家手動複製貼上，沒有自己的伺服器
(function (root) {
  // 公開的免費 STUN 服務，只用來查詢自己的對外位址；不使用付費的中繼（TURN）服務
  const CONFIG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
  const MAX_CODE = 20000;

  const toBase64 = bytes => btoa(String.fromCharCode(...bytes));
  const fromBase64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
  const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

  // 連線碼格式：PS1.<壓縮後> 或 PS0.<未壓縮>
  async function encode(desc) {
    const bytes = new TextEncoder().encode(JSON.stringify({ type: desc.type, sdp: desc.sdp }));
    if (typeof CompressionStream === 'undefined') return 'PS0.' + toBase64(bytes);
    return 'PS1.' + toBase64(await pipe(bytes, new CompressionStream('deflate-raw')));
  }
  async function decode(code, type) {
    const text = code.replace(/\s+/g, '');
    const m = /^PS([01])\.([A-Za-z0-9+/=]+)$/.exec(text);
    if (!m || text.length > MAX_CODE) throw new Error('連線碼格式不對，請確認有完整複製。');
    let desc;
    try {
      let bytes = fromBase64(m[2]);
      if (m[1] === '1') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
      desc = JSON.parse(new TextDecoder().decode(bytes));
    } catch (e) { throw new Error('連線碼讀不出來，請確認有完整複製。'); }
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
    let channel = null, closed = false;
    const lost = () => { if (!closed) { closed = true; pc.close(); handlers.close(); } };
    function bind(ch) {
      channel = ch;
      ch.onopen = () => handlers.open();
      ch.onclose = lost;
      ch.onmessage = ev => {
        let data;
        try { data = JSON.parse(ev.data); } catch (e) { return; }
        if (data && typeof data === 'object') handlers.message(data);
      };
    }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') lost(); };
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
        await pc.setRemoteDescription(await decode(code, 'offer'));
        await pc.setLocalDescription(await pc.createAnswer());
        await gathered(pc);
        return encode(pc.localDescription);
      },
      // 房主：讀回覆碼，完成連線
      async accept(code) { await pc.setRemoteDescription(await decode(code, 'answer')); },
      send(data) { if (channel && channel.readyState === 'open') channel.send(JSON.stringify(data)); },
      close() { closed = true; pc.close(); },
    };
  }

  root.Net = { create };
})(this);
