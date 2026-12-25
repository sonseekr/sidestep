// Runs in the small listening window: plays the video silently at double speed and passes its sound to ear.js.
(() => {
  if (window !== top || location.hash !== '#sidestep-ear') return;
  globalThis.__sidestep = true;                                  // the normal filters stay out of this window
  const v0 = new URLSearchParams(location.search).get('v'), RATE = 2, OUT = 16000, BLOCK = 10;
  const port = chrome.runtime.connect({ name: 'sidestep-ear' });
  const post = m => { try { port.postMessage(m); } catch { /* window is closing */ } };
  let video, reader = null, track = null, over = false, buf = [], have = 0, sr = 48000, first = 0, due = 0, lag = Infinity, began = false, bad = 0;
  port.onDisconnect.addListener(() => { over = true; });
  document.addEventListener('sidestep-data', e => { const m = JSON.parse(e.detail); if (m.type === 'yt' && m.v === v0 && m.asr) post({ type: 'asr', asr: m.asr }); });

  const ad = () => !!document.querySelector('#movie_player')?.classList.contains('ad-showing');
  const b64 = a => { const b = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); };
  // Played at double speed with the pitch left to rise, the sound only needs reading back at half speed. Nothing is lost.
  function resample(x, ratio) {
    const n = Math.floor(x.length / ratio), out = new Int16Array(n), cut = Math.min(1, 1 / ratio), W = 12;
    for (let i = 0; i < n; i++) {
      const c = i * ratio; let sum = 0, w = 0;
      for (let k = Math.max(0, Math.ceil(c - W)); k <= Math.min(x.length - 1, c + W); k++) {
        const d = k - c, p = Math.PI * d * cut, h = (d ? Math.sin(p) / p : 1) * (0.5 + 0.5 * Math.cos(Math.PI * d / (W + 1))); sum += x[k] * h; w += h;
      }
      out[i] = Math.max(-32768, Math.min(32767, sum / w * 32767));
    }
    return out;
  }
  function flush() {
    if (have > sr / RATE * 0.3) {
      const x = new Float32Array(have); let i = 0; for (const b of buf) { x.set(b, i); i += b.length; }
      post({ type: 'sound', t: Math.max(0, first * RATE + lag), pcm: b64(resample(x, sr / RATE / OUT)) });
    }
    buf = []; have = 0; lag = Infinity;
  }
  function take(d) {
    if (over || !began || ad() || video.seeking || video.playbackRate !== RATE) { flush(); return; }
    if (d.sampleRate !== sr) { flush(); sr = d.sampleRate; }
    const n = d.numberOfFrames, x = new Float32Array(n), ch = new Float32Array(n);
    for (let c = 0; c < d.numberOfChannels; c++) { d.copyTo(ch, { planeIndex: c, format: 'f32-planar' }); for (let i = 0; i < n; i++) x[i] += ch[i] / d.numberOfChannels; }
    // Every piece of sound carries its own time. Pieces may be read late, never early, so the smallest difference to the video's clock is the true one.
    const ts = d.timestamp / 1e6;
    if (have && Math.abs(ts - due) > 0.08) flush();                                   // the sound stopped for a moment: start a new block
    if (!have) first = ts;
    due = ts + n / sr; lag = Math.min(lag, video.currentTime - due * RATE);
    buf.push(x); have += n;
    if (have / sr * RATE >= BLOCK) flush();
  }
  async function pump(t) {
    reader = new MediaStreamTrackProcessor({ track: t, maxBufferSize: 3000 }).readable.getReader();
    for (;;) { const { value, done } = await reader.read(); if (done) break; try { take(value); } finally { value.close(); } }
    if (track === t) track = null;
  }
  function finish(why) {
    if (over) return; flush(); over = true; post({ type: 'end', why }); video?.pause();
    setTimeout(() => chrome.runtime.sendMessage({ cmd: 'earclose' }).catch(() => {}), 500);
  }
  port.onMessage.addListener(m => { if (m.type === 'stop') finish('stopped'); });
  let scanned = false;
  const step = () => {
    if (over) return;
    const v = document.querySelector('#movie_player video'); if (!v) return;
    if (new URLSearchParams(location.search).get('v') !== v0) return finish('done');     // it moved on to the next video
    if (v !== video) { video = v; v.addEventListener('ended', () => { if (!ad() && began) finish('done'); }); }
    v.muted = true;
    if (v.paused && !v.ended) v.play().catch(() => {});
    if (ad() || v.readyState < 2) return;
    if (began && v.ended) return finish('done');
    if (!isFinite(v.duration)) return finish('live');
    if (!began) { v.preservesPitch = false; v.playbackRate = RATE; if (v.currentTime > 1) v.currentTime = 0; began = true; post({ type: 'begin', dur: v.duration }); }
    if (v.preservesPitch) v.preservesPitch = false;
    if (v.playbackRate !== RATE) v.playbackRate = RATE;
    if (!scanned) { scanned = true; document.dispatchEvent(new CustomEvent('sidestep-cmd', { detail: JSON.stringify({ cmd: 'scan', v: v0 }) })); }
    if (!track || track.readyState === 'ended') {
      let t; try { t = v.captureStream().getAudioTracks()[0]; } catch { return finish('blocked'); }
      if (t) { track = t; bad = 0; pump(t).catch(() => { track = null; }); } else if (++bad > 60) finish('blocked');
    }
    post({ type: 'at', t: v.currentTime });
  };
  setInterval(step, 500);
})();
