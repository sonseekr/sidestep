// Runs inside the page. Listens for the caption files the player itself downloads and hands the text to content.js.
(() => {
  if (window.__sidestepHook) return;
  window.__sidestepHook = true;
  const YT = /^(www|m)\.youtube\.com$/.test(location.hostname);
  const NF = location.hostname === 'www.netflix.com', DP = location.hostname === 'www.disneyplus.com', HU = location.hostname === 'www.hulu.com';
  const box = [];
  const emit = m => {
    const detail = JSON.stringify(m);
    document.dispatchEvent(new CustomEvent('sidestep-data', { detail }));
    // Fandango plays inside a same-site frame, but the panel lives in the main page.
    if (!YT && window !== top) try { top.document.dispatchEvent(new CustomEvent('sidestep-data', { detail })); } catch { /* other site */ }
  };
  const send = m => { box.push(m); if (box.length > 80) box.shift(); emit(m); };
  const origFetch = window.fetch;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const ytUrls = {};
  const subUrl = u => /\.(ttml2?|vtt|dfxp|webvtt|srt|ass)(\?|$)|subtitle|caption|timedtext/i.test(u);

  const flat = u => u.origin + u.pathname;
  function saw(url, getText) {
    try {
      const u = new URL(url, location.href);
      if (YT) { if (u.pathname === '/api/timedtext' && u.searchParams.get('v')) ytUrls[u.searchParams.get('v')] = u; return; }
      if (subUrl(u.pathname) || (NF && /nflxvideo\.net$/.test(u.hostname))) Promise.resolve(getText()).then(t => {
        if (t && t.length < 8e6 && /^\s*(\uFEFF)?(WEBVTT|<|\[Script Info|\d+\s*\r?\n\d+:\d+:\d+)/.test(t.slice(0, 60))) send({ type: 'subs', url: flat(u), text: t });
      }).catch(() => {});
    } catch { /* never break the page */ }
  }
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.addEventListener('load', () => saw(String(url), () => {
      const r = this.response;
      // Video chunks come through here too: look at the first byte before decoding anything.
      if (r instanceof ArrayBuffer && r.byteLength && ![60, 87, 239, 10, 32, 91, 48, 49].includes(new Uint8Array(r, 0, 1)[0])) return '';
      return typeof r === 'string' ? r : r instanceof ArrayBuffer ? new TextDecoder().decode(r) : r instanceof Blob ? r.text()
        : r instanceof Document ? new XMLSerializer().serializeToString(r) : '';
    }));
    return open.apply(this, arguments);
  };
  window.fetch = async function (input) {
    const res = await origFetch.apply(this, arguments);
    const url = input instanceof Request ? input.url : String(input);
    if (HU && url.includes('/v6/playlist')) res.clone().json().then(huluSubs).catch(() => {});
    if (YT ? url.includes('/api/timedtext') : subUrl(url.split('?')[0]) || /(ttml|vtt|xml)/.test(res.headers.get('content-type') || '')) { const c = res.clone(); saw(url, () => c.text()); }
    return res;
  };

  // Hulu lists its subtitle files up front, so the whole English file can be read even with subtitles off.
  async function huluSubs(j) {
    const v = j?.transcripts_urls?.webvtt, k = v && Object.keys(v).find(k => /^en/i.test(k)); if (!k) return;
    const id = (/^EAB::([\w-]+)/.exec(j.content_eab_id || '') || [])[1];
    send({ type: 'subs', url: flat(new URL(v[k], location.href)), id, text: await (await origFetch(v[k])).text() });
  }

  // Tubi writes the address of the whole subtitle file into the page, so subtitles can stay off.
  async function listed() {
    try {
      const h = await (await origFetch(location.href)).text(), flatten = s => s.toLowerCase().replace(/[^a-z0-9]/g, ''), slug = flatten(decodeURIComponent(location.pathname.split('/').filter(Boolean).pop()));
      for (const m of h.matchAll(/"subtitles":(\[[^\]]*\]),"title":("(?:[^"\\]|\\.)*")/g)) {
        if (flatten(JSON.parse(m[2])) !== slug) continue;                    // the page also lists other movies
        const s = JSON.parse(m[1]).find(s => /^en/i.test(s.lang)); if (!s) return;
        const url = s.url.replace(/^http:/, 'https:');
        return send({ type: 'subs', url, id: slug, text: await (await origFetch(url)).text() });
      }
    } catch { /* falls back to the file the player loads when subtitles are on */ }
  }

  // ---- Netflix and Disney+: the video element's clock isn't the movie's, and only the player itself may seek
  function nfPlayer() {
    try {
      const vp = window.netflix.appContext.state.playerApp.getAPI().videoPlayer, want = (/\/watch\/(\d+)/.exec(location.pathname) || [])[1];
      const all = vp.getAllPlayerSessionIds().filter(id => /^watch/.test(id)).map(id => vp.getVideoPlayerBySessionId(id)).filter(Boolean);
      return all.find(p => String(p.getMovieId?.()) === want) || all[all.length - 1] || null;
    } catch { return null; }
  }
  const dpPlayer = () => document.querySelector('disney-web-player')?.mediaPlayer || null;
  const dpVideo = () => [...document.querySelectorAll('disney-web-player video')].find(v => v.style.display !== 'none' && v.getClientRects().length) || null;
  let sentOff, sentDur, lastOff = null, settling = 0;
  const wired = new WeakSet();
  function tell(off, dur) {
    if ((off === sentOff || (off != null && sentOff != null && Math.abs(off - sentOff) < 0.02)) && dur === sentDur) return;
    sentOff = off; sentDur = dur; emit({ type: 'clock', off, dur });
  }
  function dpSample(v) {
    const i = dpPlayer()?.timeline?.info;
    if (!i || v !== dpVideo() || v.seeking || !isFinite(i.playheadPositionMs) || (settling && performance.now() < settling)) return;
    const off = i.playheadPositionMs / 1000 - v.currentTime, dur = i.programDurationMs > 0 ? i.programDurationMs / 1000 : null;
    if (lastOff != null && Math.abs(off - lastOff) < 0.06) tell(off, dur);     // two readings that agree
    lastOff = off;
  }
  const unsettle = () => { lastOff = null; settling = performance.now() + 5000; tell(null, sentDur); };
  if (DP) setInterval(() => {
    const v = dpVideo(); if (!v) return;
    if (!wired.has(v)) {
      wired.add(v);
      // Its playhead is only fresh inside the player's own timeupdate handler, so listen right after it.
      v.addEventListener('timeupdate', () => dpSample(v));
      v.addEventListener('seeking', unsettle); v.addEventListener('loadstart', unsettle);
      v.addEventListener('seeked', () => { settling = 0; });
    }
    if (v.paused) dpSample(v);
  }, 400);
  if (NF) setInterval(() => {
    const p = nfPlayer(), v = p && document.querySelector('.watch-video video');
    if (v && !v.seeking) { const off = p.getCurrentTime() / 1000 - v.currentTime; tell(Math.abs(off) < 0.3 ? 0 : +off.toFixed(2), p.getDuration() / 1000); }
  }, 300);
  function seek(t) {
    const p = NF ? nfPlayer() : DP ? dpPlayer() : null;
    if (!p) return;
    if (DP) unsettle();
    p.seek(Math.round(t * 1000));
  }

  // ---- YouTube: get the uploaded and the auto-generated English captions for one video
  const player = () => document.querySelector('#movie_player') || document.querySelector('#shorts-player');
  let job = 0;
  async function scan(v) {
    const me = ++job, stale = () => me !== job;
    let p, resp;
    for (;;) {
      if (stale()) return;
      p = player();
      try { resp = p.getPlayerResponse(); } catch { resp = null; }
      if (resp?.videoDetails?.videoId === v && !p.classList.contains('ad-showing') && p.querySelector('video')?.readyState > 1) break;
      await wait(400);
    }
    const tracks = (resp.captions?.playerCaptionsTracklistRenderer?.captionTracks || []).filter(t => /^en/i.test(t.languageCode));
    if (!tracks.length) return send({ type: 'yt', v, status: 'none' });
    for (let i = 0; i < 5 && !ytUrls[v]; i++) await wait(300);
    if (!ytUrls[v]) await nudge(p, v, stale);
    if (stale()) return;
    if (!ytUrls[v]) return send({ type: 'yt', v, status: 'failed' });
    const get = async t => {
      if (!t) return '';
      const u = new URL(t.baseUrl, location.href);
      for (const [k, x] of ytUrls[v].searchParams) if (!u.searchParams.has(k) && !['kind', 'lang', 'variant', 'tlang', 'name'].includes(k)) u.searchParams.set(k, x);
      u.searchParams.set('fmt', 'json3');
      try { return await (await origFetch(u)).text(); } catch { return ''; }
    };
    const [manual, asr] = await Promise.all([get(tracks.find(t => t.kind !== 'asr')), get(tracks.find(t => t.kind === 'asr'))]);
    if (!stale()) send({ type: 'yt', v, status: manual || asr ? 'ok' : 'failed', manual, asr });
  }
  // Captions are off, so the player hasn't fetched them. Flip them on for a moment (hidden), then put them back.
  async function nudge(p, v, stale) {
    // The phone site has no caption button, but its player takes the same command.
    const btn = p.querySelector('.ytp-subtitles-button'), viaApi = !btn && typeof p.toggleSubtitles === 'function';
    if (!btn && !viaApi) return;
    const on = () => viaApi ? !!p.isSubtitlesOn?.() : btn.getAttribute('aria-pressed') === 'true', flip = () => viaApi ? p.toggleSubtitles() : btn.click();
    const was = on(), css = document.createElement('style');
    css.textContent = '.ytp-caption-window-container{opacity:0!important}';
    document.documentElement.append(css);
    try {
      if (was) { flip(); await wait(200); }
      flip();
      for (let i = 0; i < 25 && !ytUrls[v] && !stale(); i++) await wait(200);
    } finally {
      if (on() !== was) flip();
      css.remove();
    }
  }
  document.addEventListener('sidestep-cmd', e => {
    const m = JSON.parse(e.detail);
    if (m.cmd === 'replay') { box.forEach(emit); if (sentOff !== undefined) emit({ type: 'clock', off: sentOff, dur: sentDur }); }
    if (m.cmd === 'seek') seek(m.t);
    if (m.cmd === 'listed') listed();
    if (m.cmd === 'ping') emit({ type: 'pong' });
    if (m.cmd === 'scan' && YT) scan(m.v);
  });
})();
