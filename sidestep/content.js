// Playback engine + in-page panel.
(() => {
  const S = globalThis.SS, host = location.hostname;
  const site = Object.keys(SIDESTEP_SITES).find(k => SIDESTEP_SITES[k].hosts.includes(host)) || 'web';
  if (globalThis.__sidestep) return; globalThis.__sidestep = true;
  const X = { caps: [], ...SIDESTEP_SITES[site] }; if (site === 'web') X.name = host.replace(/^www\./, '');
  const LINED = !['youtube', 'fandango'].includes(site);     // sites whose subtitle clock has to be matched to the video's
  if (!['youtube', 'prime'].includes(site) && window !== top) return;      // the main page runs the show and reaches into the player frame
  let settings = { ...S.DEFAULTS }, filter = null, shift = 0, key = null, video = null;
  let subs = {}, autos = [], hints = [], active = [], markCat = 'other', covDone = false, loading = 0, toastEnd = 0, hintTill = 0, capStatus = 'waiting', match = () => [], swears = 0, ear = null, canListen = false;
  let pending = null, didMute = false, didBlank = false, lastSkip = 0, twin = null;
  let tracks = [], subShift = null, align = S.makeAligner(), lastLine = '', seekAt = 0, maxD = 0, headerSeen = false, warned = false, header = { title: '', ep: '' };
  const TOUCH = navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
  const say = (touch, keys) => TOUCH ? touch : keys;
  let hookAlive = false, unmutedAt = -1e9, activeNative = [];
  // iPhones play full-screen video in Apple's own player, where a page can't cover the picture.
  const native = () => !!(video.webkitDisplayingFullscreen || (video.webkitPresentationMode && video.webkitPresentationMode !== 'inline'));
  let clock = { off: X.pageClock ? null : 0, dur: null };
  const pos = () => clock.off == null ? null : video.currentTime + clock.off;      // where we are in the movie
  const dur = () => clock.dur || video?.duration;
  const seekTo = t => { t = Math.max(0, isFinite(dur()) ? Math.min(t, dur()) : t); X.pageSeek ? cmd({ cmd: 'seek', t }) : (video.currentTime = t); };
  const log = []; const note = m => { log.push(Math.round(performance.now() / 1000) + 's ' + m); if (log.length > 40) log.shift(); };
  const store = chrome.storage.local;
  const alive = () => !!chrome.runtime?.id;

  // ---- which title is this?
  function identify() {
    const p = location.pathname, q = new URLSearchParams(location.search);
    if (site === 'youtube') {
      const id = q.get('v') || (/^\/(?:shorts|embed|live)\/([\w-]{11})/.exec(p) || [])[1];
      return id && (p === '/watch' || !q.get('v')) ? 'youtube:' + id : null;
    }
    if (site === 'fandango') {
      const m = /\/(?:play|watch)\/(?:[^/]*\/)*?(\d{3,})/.exec(p) || /\/details\/[^/]+\/(\d{3,})/.exec(p);
      return m ? 'fandango:' + m[1] : null;
    }
    if (site !== 'prime') {
      const m = X.id?.exec(p), n = X.byHeader && epNum();
      if (m) return site + ':' + m[1] + (n ? ':' + n : '');
      return X.loose ? looseId(p) : null;
    }
    const m = /\/(?:detail|dp|product|watch)\/([\w.-]{8,})/.exec(p);
    const n = epNum();
    const base = m ? m[1] : 't-' + header.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return base === 't-' ? null : 'prime:' + base + (n ? ':' + n : '');
  }
  // No known address pattern: use the page's path, plus the title when the path says nothing about what's playing.
  function looseId(p) {
    const slug = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), parts = p.split('/').filter(Boolean);
    if (!parts.length && site !== 'web') return null;
    const vague = !parts.length || /^(player?|watch|videos?|home|browse|premium|index\.\w+|live)$/i.test(parts[parts.length - 1]);
    const q = new URLSearchParams(location.search), qid = q.get('v') || q.get('id') || q.get('videoId') || '';
    const id = parts.map(s => s.replace(/[^\w.-]/g, '')).join('/').slice(-120) + (qid ? '/' + slug(qid) : vague ? '/' + slug(titleNow()) : '');
    return site + ':' + (site === 'web' ? host + '/' : '') + id.replace(/^\/+/, '');
  }
  const epNum = () => { const n = /S\D*(\d+)\D+?E\D*(\d+)/i.exec(header.ep); return n && 's' + n[1] + 'e' + n[2]; };      // "Season 1, Ep. 2 ..."
  function titleNow() {
    const pick = s => document.querySelector(s)?.textContent?.trim();
    if (site === 'youtube') return pick('ytd-watch-metadata h1') || pick('h2.ytVideoMetadataViewModelTitle') || document.title.replace(/^\(\d+\)\s*/, '').replace(/ - YouTube$/, '');
    if (LINED && header.title) return header.title + (header.ep && !header.title.includes(header.ep) ? ' – ' + header.ep : '');
    if (site !== 'prime' && LINED) return S.cleanTitle(document.title, X.name) || X.name;
    if (site === 'prime') {
      return document.title.replace(/^(Amazon\.com:|Prime Video:)\s*(Watch\s+)?/i, '').replace(/\s*\|\s*Prime Video$/, '');
    }
    return document.title.replace(/\s*[|-]\s*(Stream on )?Fandango.*$/i, '').replace(/^(Watch|Vudu\s*-)\s+/i, '');
  }
  // Prime only keeps its title bar in the page while the controls show, so remember it until the video changes.
  function readHeader() {
    const pick = list => { for (const q of list || []) { const t = document.querySelector(q)?.textContent?.replace(/\s+/g, ' ').trim(); if (t) return t; } return ''; };
    const t = pick(X.title), e = pick(X.ep);
    if (!t) return;
    headerSeen = true;
    if (t === header.title && (!e || e === header.ep)) return;
    header = { title: t, ep: e }; note('header ' + t + ' / ' + e);
    if (filter && !X.byHeader && (filter.title === X.name || filter.title === document.title)) { filter.title = titleNow(); save(); }
  }
  let lastDur = 0;
  function onDuration() {
    const d = video?.duration; if (!isFinite(d) || Math.abs(d - lastDur) < 5) return;     // small corrections while streaming
    lastDur = d;
    lastLine = ''; align = S.makeAligner();
    if (!X.byHeader) return;
    note('duration ' + video?.duration); header = { title: '', ep: '' }; headerSeen = warned = false; tracks = tracks.slice(-3); subShift = null;
  }
  const deep = (root, out, d = 0) => { for (const e of root.querySelectorAll('*')) { if (e.tagName === 'VIDEO') out.push(e); if (e.shadowRoot && e !== hostEl && d < 8) deep(e.shadowRoot, out, d + 1); } return out; };
  const videos = () => {
    let out = [...document.querySelectorAll('video')];
    if (site === 'apple' && !out.some(v => v.closest(X.box))) out = deep(document, []);      // older Apple player hides it in nested components
    if (site === 'fandango') for (const f of document.querySelectorAll('iframe')) try { out.push(...f.contentDocument.querySelectorAll('video')); } catch { /* another site's frame */ }
    return out;
  };
  function findVideo() {
    let best = null, area = 0;
    for (const v of videos()) {
      const r = v.getBoundingClientRect(), a = r.width * r.height * (v.paused ? 1 : 2) * (X.box && v.closest(X.box) ? 50 : 1);
      if (a > area && v.readyState > 0) { best = v; area = a; }
    }
    return best;
  }
  function adShowing() {
    if (site === 'youtube') return !!video?.closest('.html5-video-player')?.classList.contains('ad-showing');
    // Ads are played as very short videos, in the same player or in one laid over it.
    if (LINED && dur() > 0 && (dur() < 90 || (maxD > 600 && dur() < maxD * 0.5))) return true;
    if (LINED) return !!X.ads.length && [...document.querySelectorAll(X.ads.join())].some(e => e.textContent.trim() && e.getClientRects().length);
    // Fandango swaps each ad into the same video element and labels the clock "Ad 1 of 10".
    return !!document.querySelector('[class*="playback__AVOD"]') || (maxD > 600 && video?.duration < maxD * 0.5);
  }
  // A trailer on a movie's page shares the movie's id; don't run the movie's filter on it.
  const wrongCut = () => filter?.duration && isFinite(dur()) && dur() > 0 && !(X.pageClock && !clock.dur) && Math.abs(dur() - filter.duration) > filter.duration * 0.4;

  // ---- state
  // A mark made when subtitles ran 6 s behind the clock, played where they run 36 s behind (ads), belongs 30 s later.
  const moved = x => shift + (LINED && subShift != null && x.o != null ? subShift - x.o : 0);
  const catOn = c => settings.cats[c] !== false;
  function rebuild() {
    const n = Math.max(...[subs.manual, subs.asr, subs.cues, S.earCues(ear)].map(c => c?.length ? S.countSwears(c) : 0));
    if (n !== swears) { swears = n; match = S.buildMatcher(settings, undefined, swears); }
    const hits = arr => S.findHits(arr || [], match, settings.line);
    let list = [];
    if (settings.auto) {
      list = subs.yt ? S.combine(hits(subs.manual), hits(subs.asr)) : hits(subs.cues);
      if (ear?.words?.length) list = S.combine(S.earNames(S.findHits(S.earCues(ear), match), subs.asr?.length ? subs.asr : subs.manual || subs.cues || [], list, swears).map(h => ({ ...h, ear: true })), list);
    }
    autos = S.toMutes(list, settings.pad).map(x => ({ ...x, at: LINED ? subShift || 0 : shift }));
    hints = settings.hints ? S.findSounds((subs.yt ? [...(subs.manual || []), ...(subs.asr || [])].sort((a, b) => a.s - b.s) : subs.cues) || [], settings.hintAct).filter(x => catOn(x.c)).map(x => ({ ...x, at: LINED ? subShift || 0 : shift })) : [];
    const ign = new Set(filter?.ignored || []);
    // Everything in `active` is in the player's own clock.
    active = [...(filter?.segs || []).filter(x => catOn(x.c)).map(x => ({ ...x, at: moved(x) })), ...autos.filter(x => !ign.has(x.id)), ...hints.filter(x => !ign.has(x.id))]
      .map(x => ({ ...x, s: x.s + x.at, e: x.e + x.at }));
    activeNative = active.map(x => x.a === 'blank' ? { ...x, a: 'skip' } : x);
    render();
  }
  async function loadSettings() {
    settings = { ...S.DEFAULTS, ...(await store.get('settings')).settings };
    match = S.buildMatcher(settings, undefined, swears);
  }
  async function switchTo(k) {
    release();
    key = k; filter = null; twin = null; shift = 0; subs = {}; ear = null; autos = []; hints = []; active = []; covDone = false; hintTill = 0; pending = null; capStatus = 'waiting'; maxD = 0; note('title ' + k); look = null; looks = 0; year = null; keyAt = performance.now();
    subShift = null; lastLine = ''; align = S.makeAligner(); if (site !== 'prime') { tracks = []; if (!X.byHeader) header = { title: '', ep: '' }; }
    if (!k) return render();
    const all = await store.get(['f:' + k, 'shift:' + k, 'h:' + k]);
    if (key !== k) return;
    filter = all['f:' + k] || null; ear = all['h:' + k] || null; shift = all['shift:' + k] || 0;
    if (site === 'youtube') cmd({ cmd: 'scan', v: k.slice(8) });
    else { cmd({ cmd: 'replay' }); if (X.listed) cmd({ cmd: 'listed' }); }
    rebuild(); Promise.resolve(chrome.runtime.sendMessage({ cmd: 'pull' })).catch(() => {});
    if (!filter && site !== 'youtube') setTimeout(() => findTwin(k), 2500);
  }
  // The same movie can live at two addresses. Offer an existing filter with the same title.
  async function findTwin(k) {
    const n = titleNow().toLowerCase().trim(); if (!n || key !== k || filter) return;
    const all = await store.get(null);
    twin = Object.values(all).find(f => f?.segs?.length && f.key !== k && !f.key.startsWith('youtube') && f.title.toLowerCase().trim() === n) || null;
    if (twin) render();
  }
  async function save() {
    if (!alive()) return toast('Sidestep was updated. Reload this page.');
    filter.updated = Date.now();
    await store.set({ ['f:' + filter.key]: filter });
  }
  function ensureFilter() {
    filter ??= { key, title: titleNow(), url: site === 'youtube' ? 'https://www.youtube.com/watch?v=' + key.slice(8) : location.origin + location.pathname, duration: 0, segs: [], ignored: [] };
    if (!filter.duration && isFinite(dur()) && !(X.pageClock && !clock.dur)) filter.duration = Math.round(dur());
    return filter;
  }
  const cmd = m => document.dispatchEvent(new CustomEvent('sidestep-cmd', { detail: JSON.stringify(m) }));
  document.addEventListener('sidestep-data', e => {
    const m = JSON.parse(e.detail); hookAlive = true;
    if (m.type === 'yt' && key === 'youtube:' + m.v) {
      capStatus = m.status;
      const asr = m.asr ? S.parseJson3(m.asr) : [];
      asr.forEach(c => { c.words ??= [{ s: c.s, text: c.text }]; });
      subs = { yt: true, manual: m.manual ? S.parseJson3(m.manual) : [], asr };
      rebuild();
    }
    if (m.type === 'clock') { if ((m.off == null) !== (clock.off == null)) note('clock ' + m.off); clock = { off: m.off ?? (X.pageClock ? null : 0), dur: m.dur }; }
    if (m.type === 'subs' && site !== 'youtube') {
      const cues = S.parseSubs(m.text);
      if (!cues.length) return;
      if (site === 'fandango') return useCues(cues);
      if (m.id && !location.pathname.includes(m.id) && !location.pathname.replace(/[^a-z0-9]/gi, '').toLowerCase().includes(m.id)) return;                       // Hulu loads the next episode's early
      // Many sites send subtitles in short pieces: collect the pieces of one file into one track.
      const piece = !X.fullFile && cues[cues.length - 1].e - cues[0].s < 150 && !/<tt/.test(m.text.slice(0, 400));
      const id = piece ? m.url.replace(/[^/]*$/, f => f.replace(/\d+/g, '#')) : cues.length + ':' + cues[0].text + cues[cues.length - 1].s;
      let tr = tracks.find(t => t.id === id);
      if (tr && (!piece || tr.urls.has(m.url))) return;
      if (!tr) { note('subtitle ' + (piece ? 'pieces' : 'file, ' + cues.length + ' lines')); tr = { id, cues: [], urls: new Set() }; tracks.push(tr); if (tracks.length > 12) tracks.shift(); align = S.makeAligner(); }
      tr.urls.add(m.url); tr.cues.push(...cues); tr.cues.sort((a, b) => a.s - b.s); tr.idx = S.indexCues(tr.cues);
      if (subs.cues === tr.cues) rebuild();
      else if (X.fullFile && !piece && subShift == null) { subShift = 0; useCues(tr.cues); }       // same clock unless the on-screen lines say otherwise
    }
  });
  function useCues(cues) { subs.cues = cues; capStatus = 'ok'; rebuild(); }
  function calibrate(line) {
    if (!LINED || !tracks.length || line === lastLine) return;
    lastLine = line;
    if (!line.trim() || video.seeking || video.paused || performance.now() - seekAt < 1500) return;
    const p = pos(); if (p == null) return;
    const hit = align(tracks, line, p);
    if (!hit) return;
    const cues = tracks[hit.track].cues;
    if (subs.cues === cues && subShift != null && Math.abs(hit.off - subShift) < 0.15) return;
    note('subtitles lined up at ' + hit.off + ' s'); subShift = hit.off;
    if (filter) { let fill = false; for (const x of filter.segs) if (x.o == null && x.fresh === Math.round(dur())) { x.o = subShift; delete x.fresh; fill = true; } if (fill) save(); }
    useCues(cues);
  }
  // Whatever subtitle line is on screen right now (Prime, Fandango). Works even if ads have shifted the clock.
  function capEls() {
    if (site === 'youtube') return document.querySelectorAll('.ytp-caption-window-container');
    const root = X.capHost && document.querySelector(X.capHost)?.shadowRoot || document;
    for (const q of X.caps.length ? X.caps : SIDESTEP_CAPS) { const l = root.querySelectorAll(q); if (l.length) return [...l].filter(e => ![...l].some(o => o !== e && o.contains(e))); }
    return [];
  }
  function liveLine() {
    let t = '';
    for (const e of capEls()) t += (e.innerText || e.textContent) + ' ';
    if (site !== 'youtube') for (const tr of video.textTracks || []) if (tr.mode !== 'disabled' && tr.activeCues) for (const c of tr.activeCues) t += (c.text || '') + ' ';
    return t;
  }
  // Don't leave the word sitting on screen in the subtitles.
  let hidCaps = false;
  function hideCaps(on) {
    if (!on && !hidCaps) return;
    for (const e of capEls()) on ? e.style.setProperty('visibility', 'hidden', 'important') : e.style.removeProperty('visibility');
    hidCaps = on;
  }

  // ---- engine
  const now = () => pos() - shift;                    // clock used for new marks
  function effect(mute, blank) {
    if (mute && !video.muted) { video.muted = true; didMute = true; }
    if (!mute && didMute) { video.muted = false; didMute = false; unmutedAt = performance.now(); }
    if (blank) { video.style.setProperty('opacity', '0', 'important'); didBlank = true; }
    else if (didBlank) { video.style.removeProperty('opacity'); didBlank = false; }
  }
  function release() { if (video) { effect(false, false); hideCaps(false); } didMute = didBlank = false; }
  function tick() {
    if (!video || !key) return;
    const ad = adShowing(), line = ad ? '' : liveLine(); calibrate(line);
    if (!settings.enabled || ad || wrongCut()) return release();
    const bad = settings.auto && !!line && match(line).length > 0; hideCaps(bad);
    const t = pos();
    if (t == null) { if (performance.now() - lastSkip > 5000) release(); return; }     // Disney+ is mid-seek
    const now_ = native() ? activeNative : active, to = S.skipTarget(now_, t);
    if (to != null) {
      effect(true, true);                 // nothing leaks while the player is seeking
      if (!video.seeking && !video.paused && performance.now() - lastSkip > (X.pageSeek ? 1500 : 700)) {
        lastSkip = performance.now();
        seekTo(to + 0.02);
      }
      return;
    }
    let mute = false, blank = false;
    for (const x of active) if (t >= x.s && t < x.e) { if (x.a === 'mute') mute = true; if (x.a === 'blank') { blank = true; if (x.hint) mute = true; } }
    // Sound hints without a subtitle file to read ahead in: react to the line on screen and hold a few seconds.
    if (settings.hints && line && !hints.length && !(LINED ? subShift != null : subs.cues || subs.yt)) { const h = S.soundOf(line); if (h && catOn(h.c)) hintTill = t + 5; }
    if (t < hintTill && hintTill - t < 6) mute = blank = true;
    // No usable subtitle file (yet): mute for as long as the line with the word is on screen.
    if (!mute && bad && site !== 'youtube' && !(LINED ? subShift != null : subs.cues)) mute = true;
    effect(mute, blank);
  }
  // Phones may pause a video when a script turns its sound back on. Start it again.
  const onPause = () => { if (performance.now() - unmutedAt < 500) { unmutedAt = -1e9; video.play().catch(() => toast('Tap play to go on.', 4000)); } };
  const onSeek = () => { seekAt = performance.now(); lastLine = ''; align = S.makeAligner(); tick(); };
  function slow() {
    if (!alive()) return;
    const v = findVideo();
    if (v !== video) { release(); video?.removeEventListener('seeking', onSeek); video?.removeEventListener('durationchange', onDuration); video?.removeEventListener('pause', onPause);
      video = v; v?.addEventListener('seeking', onSeek); v?.addEventListener('durationchange', onDuration); v?.addEventListener('pause', onPause); if (v) { wire(v.ownerDocument.defaultView); note('video found'); } render(); }
    if (LINED && v) readHeader();
    const k = v ? identify() : null;
    if (k !== key) switchTo(k);
    if (v && site !== 'youtube' && !adShowing() && isFinite(dur())) maxD = Math.max(maxD, dur() || 0);
    if ((site === 'fandango' || X.tracks) && v && !adShowing()) {
      const list = [...v.textTracks].filter(t => /^(subtitles|captions)$/.test(t.kind));
      const tr = list.find(t => /^en/i.test(t.language)) || list.find(t => /english/i.test(t.label)) || list.find(t => !t.language && t.cues?.length);
      if (tr) {
        if (tr.mode === 'disabled') tr.mode = 'hidden';            // loads the lines without showing them
        const n = tr.cues?.length || 0, sig = n + ':' + (n ? tr.cues[0].startTime + tr.cues[n - 1].endTime : 0);
        if (n && sig !== subs.sig) { subs.sig = sig; if (LINED) subShift = 0; if (n < 50 || n % 50 === 0) note('text track, ' + n + ' lines');
          // Some players (Pluto TV) only keep the lines around the current spot, so remember the ones already seen.
          const all = subs.seen ??= new Map(), had = all.size;
          for (const c of tr.cues) if (c.text?.trim() && isFinite(c.endTime)) all.set(c.startTime.toFixed(2) + c.text, { s: c.startTime, e: c.endTime, text: c.text.replace(/<[^>]+>/g, ' ') });
          if (all.size !== had) useCues([...all.values()].sort((a, b) => a.s - b.s)); }
      }
    }
    if (key && site !== 'youtube' && settings.lookup && looks < 3 && !wrongCut() && !adShowing() && performance.now() - keyAt > (header.title ? 1500 : 6000)) findFilters();
    if (root && !hostEl.isConnected) mount();
    warnCoverage(); paintHead(); paintFab();
  }

  // ---- what is this title actually covered for?
  const GROUPS = { 'nudity or sex': ['sexual', 'nudity'], 'violence or gore': ['violence', 'gore'] };
  const coverage = () => Object.entries(GROUPS).filter(([, cs]) => cs.some(catOn)).map(([name, cs]) => ({ name, n: (filter?.segs || []).filter(x => cs.includes(x.c)).length }));
  function warnCoverage() {
    if (covDone || !key || site === 'youtube' || !settings.warn || !settings.enabled || adShowing() || wrongCut() || loading || performance.now() < toastEnd || pending) return;
    if (settings.lookup ? !look || look.busy : performance.now() - keyAt < 4000) return;
    covDone = true;
    if (filter?.seen) return;
    const no = coverage().filter(x => !x.n).map(x => x.name);
    if (filter?.imp) toast('A filter was found but isn’t running yet. ' + say('Tap the Sidestep button', 'Press Alt+0') + ' to line it up.', 9000);
    else if (no.length) toast('Not covered: nobody has marked ' + no.join(', ') + ' in this one.' + (settings.auto ? ' Only words in the subtitles are muted.' : ''), 9000);
  }

  // ---- marking
  function mark(a) {
    if (!video || !key) return toast('Start a video first.');
    if (adShowing()) return toast('That’s an ad. Wait for the video.');
    if (pos() == null) return toast('One second, the player is still loading.');
    if (X.byHeader && !headerSeen && !pending && !warned) { warned = true; return toast(say('Tap the video so ', 'Move the mouse so ') + X.name + ' shows the title, then mark again. That tells Sidestep which movie or episode this is.', 5000); }
    const t = Math.max(0, now());
    if (!pending) { pending = { a, s: t }; toast(S.ACTIONS[a] + ' starts at ' + S.fmt(t) + '. ' + say('Tap End where it ends.', 'Press the same key where it ends.'), 1e9); if (TOUCH) shown = false; return render(); }
    const p = pending; pending = null;
    if (p.a !== a) { toast('Cancelled the ' + S.ACTIONS[p.a].toLowerCase() + ' mark.'); return render(); }
    const s = Math.min(p.s, t), e = Math.max(p.s, t);
    if (e - s < 0.1) { toast('Start and end are the same spot. Mark cancelled.'); return render(); }
    addSeg(a, s, e); toast(S.ACTIONS[a] + ' saved: ' + S.fmt(s) + ' to ' + S.fmt(e));
  }
  // For previewing: you only know a scene is coming once it has started, so begin a few seconds back.
  function justSaw() {
    if (pending) return mark(pending.a);
    if (!video || !key) return toast('Start a video first.');
    mark('skip'); if (!pending) return;
    pending.s = Math.max(0, pending.s - settings.back); render();
    toast('Skipping from ' + S.fmt(pending.s) + '. ' + say('Tap End', 'Press Alt+4 again') + ' when the scene is over.', 1e9);
  }
  function addSeg(a, s, e) {
    ensureFilter().segs.push({ id: S.uid(), s: +s.toFixed(2), e: +e.toFixed(2), a, c: a === 'mute' ? 'language' : markCat, n: '', ...(!LINED ? {} : subShift != null ? { o: subShift } : { fresh: Math.round(dur()) }) });
    filter.segs.sort((x, y) => x.s - y.s); save(); rebuild();
  }
  function preview(x) { seekTo(x.s + (x.at ?? moved(x)) - 3); if (!X.pageSeek) video.play(); }

  const onKey = e => {
    if (hostEl && e.composedPath().includes(hostEl)) { e.stopImmediatePropagation(); if (e.code === 'Escape') toggle(false); if (!(e.altKey && /^Digit[0-4]$/.test(e.code))) return; }
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || !video) return;
    const act = { Digit0: () => toggle(), Digit1: () => mark('skip'), Digit2: () => mark('mute'), Digit3: () => mark('blank'), Digit4: justSaw }[e.code];
    if (act) { e.preventDefault(); e.stopImmediatePropagation(); act(); }
  };
  const wired = new WeakSet();
  function wire(w) { if (!wired.has(w)) { wired.add(w); w.addEventListener('keydown', onKey, true); } }
  wire(window);
  for (const n of ['keyup', 'keypress']) window.addEventListener(n, e => { if (hostEl && e.composedPath().includes(hostEl)) e.stopImmediatePropagation(); }, true);

  // ---- panel
  const h = (tag, props = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) k.startsWith('on') ? el.addEventListener(k.slice(2), v) : k in el && k !== 'list' ? (el[k] = v) : el.setAttribute(k, v);
    el.append(...kids.flat().filter(x => x != null && x !== false)); return el;
  };
  const CSS = `
  :host{all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none}
  *{box-sizing:border-box} .p,.t{pointer-events:auto;font:13px/1.45 "Segoe UI",system-ui,sans-serif;color:#eef1f4}
  .p{position:absolute;top:64px;right:16px;width:372px;max-height:calc(100vh - 150px);overflow:auto;background:#14191f;border:1px solid #323b46;border-radius:10px;box-shadow:0 12px 40px #000a;scrollbar-color:#46525f transparent}
  .t{position:absolute;left:50%;top:72px;transform:translateX(-50%);background:#14191f;border:1px solid #f0b429;border-radius:8px;padding:9px 14px;font-size:14px;pointer-events:none;max-width:80vw}
  header{display:flex;align-items:center;gap:8px;padding:12px 14px 10px;position:sticky;top:0;background:#14191f;z-index:2}
  header b{font-size:15px;flex:1} section{padding:12px 14px;border-top:1px solid #28303a} h3{font-size:13px;font-weight:600;margin:0 0 8px} p{margin:0;color:#a9b4c0}
  .name{color:#a9b4c0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-bottom:8px}
  button,select,input,textarea{font:inherit;color:inherit;background:#232b34;border:1px solid #3a4551;border-radius:6px;padding:5px 9px;min-height:30px}
  button{cursor:pointer} button:hover{background:#2e3843} button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #f0b429;outline-offset:1px}
  .on{background:#f0b429;border-color:#f0b429;color:#14191f;font-weight:600} .on:hover{background:#ffc94d}
  .quiet{background:none;border-color:transparent;color:#a9b4c0;padding:5px 7px} .quiet:hover{color:#fff}
  textarea{width:100%;resize:vertical;display:block}
  .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap} .mk button{flex:1} kbd{font:11px "Segoe UI",system-ui;opacity:.7;margin-left:5px}
  .bar{position:relative;height:14px;background:#232b34;border-radius:4px;margin:2px 0 10px;overflow:hidden;cursor:pointer}
  .bar i{position:absolute;top:0;bottom:0;min-width:2px} .skip{background:#ff7a59} .mute{background:#58b4e8} .blank{background:#b9a3f5} .bar .hd{background:#fff;width:2px}
  .seg{border:1px solid #28303a;border-radius:8px;padding:8px;margin-top:8px} .seg .row+.row{margin-top:6px} .seg input.tm{width:74px;text-align:center;font-variant-numeric:tabular-nums} select{flex:1;min-width:0;width:0}
  .dot{width:10px;height:10px;border-radius:3px;flex:none} .off{opacity:.5} .x{margin-left:auto}
  ul{list-style:none;margin:8px 0 0;padding:0;max-height:190px;overflow:auto} li{display:flex;align-items:center;gap:8px;padding:2px 0} li span{font-variant-numeric:tabular-nums;color:#a9b4c0;width:58px} li em{font-style:normal;flex:1} li.no em{text-decoration:line-through;opacity:.5}
  a{color:#f0b429}
  .fab{position:absolute;right:max(8px,env(safe-area-inset-right));top:38%;height:46px;min-width:46px;padding:0 13px;border-radius:23px;pointer-events:auto;touch-action:none;-webkit-user-select:none;user-select:none;font:600 15px/1 system-ui,sans-serif;color:#f0b429;background:#14191f;border:1px solid #f0b429;box-shadow:0 4px 14px #0008;display:flex;align-items:center;justify-content:center}
  .fab.idle{opacity:.45} .fab.end{background:#f0b429;color:#14191f} .fab svg{width:24px;height:24px}
  :host(.touch) .p{font-size:15px} :host(.touch) h3{font-size:15px} :host(.touch) button:not(.fab),:host(.touch) select{min-height:44px;min-width:44px} :host(.touch) input,:host(.touch) select,:host(.touch) textarea{font-size:16px;min-height:44px} :host(.touch) .seg input.tm{width:92px} :host(.touch) .bar{height:24px} :host(.touch) ul{max-height:none}
  @media (max-width:600px){.p{top:auto;bottom:0;left:0;right:0;width:auto;max-height:56vh;border-radius:14px 14px 0 0;padding-bottom:env(safe-area-inset-bottom)} .t{width:max-content;max-width:92vw}}
  @media (max-height:480px) and (min-width:601px){.p{top:0;right:0;bottom:0;max-height:none;width:380px;border-radius:0}}
  .note{background:#2b2413;border-radius:6px;padding:8px;margin-top:8px;color:#f6d990}`;
  let pasteOpen = false, pasteText = '', pasteOut = null;
  async function addCode() {
    try {
      const list = S.unpack(pasteText); if (!list.length) throw new Error('No usable filters in there.');
      for (const f of list) { const k = 'f:' + f.key, mine = (await store.get(k))[k]; await store.set({ [k]: { ...S.merge(mine, f), updated: Date.now() } }); }
      pasteText = ''; pasteOpen = false; render(); toast('Added filters for ' + list.length + (list.length === 1 ? ' video.' : ' videos.'));
    } catch (e) { toast(e.message, 5000); }
  }
  function paintPaste() {
    if (!pasteOut) return;
    if (/^\s*(SIDESTEP1:|\{)/.test(pasteText)) return pasteOut.replaceChildren(h('p', { style: 'margin:6px 0;color:#eef1f4' }, 'That’s a Sidestep share code.'), h('button', { className: 'on', onclick: addCode }, 'Add it'));
    const { segs, single } = S.parseList(pasteText), by = {}; for (const x of segs) by[x.c] = (by[x.c] || 0) + 1;
    pasteOut.replaceChildren(...(!pasteText.trim() ? [] : !segs.length ? [h('p', { style: 'margin-top:6px' }, 'No times found in that yet. They should look like 1:18 - 1:36.')] : [
      h('p', { style: 'margin-top:6px;color:#eef1f4' }, segs.length + (segs.length === 1 ? ' mark: ' : ' marks: ') + Object.entries(by).map(([c, n]) => n + ' ' + S.CATS[c].toLowerCase()).join(', ') + '.' + (single ? ' ' + single + ' had only a start time, so ' + (single === 1 ? 'it covers' : 'they cover') + ' 10 seconds.' : '')),
      h('ul', {}, segs.map(x => h('li', {}, h('span', { style: 'width:112px' }, S.fmt(x.s).replace(/\.0$/, '') + ' – ' + S.fmt(x.e).replace(/\.0$/, '')), h('em', {}, S.CATS[x.c] + (x.n ? ': ' + x.n.slice(0, 60) : ''))))),
      h('button', { className: 'on', style: 'margin-top:8px', onclick: () => {
        if (!video || !key) return toast('Start the movie first.');
        ensureFilter().imp = { src: 'Pasted list', title: titleNow(), timed: false, shot: '', ref: segs[0].s, refText: segs[0].n ? '“' + segs[0].n.slice(0, 120) + '”' : 'the first marked scene starts', segs };
        pasteText = ''; pasteOpen = false; save(); render(); panel.scrollTop = 0;
      } }, 'Add these')]));
  }
  let hostEl, root, panel, shown = false, toastEl, toastT, showAutos = false, head;
  function mount() {
    if (!hostEl) {
      hostEl = document.createElement('sidestep-panel'); root = hostEl.attachShadow({ mode: 'open' });
      if (TOUCH) hostEl.className = 'touch';
      try { const css = new CSSStyleSheet(); css.replaceSync(CSS); root.adoptedStyleSheets = [css]; } catch { root.append(h('style', {}, CSS)); }
    }
    const fs = document.fullscreenElement;
    (fs && fs.tagName !== 'VIDEO' ? fs : document.documentElement).append(hostEl);
  }
  document.addEventListener('fullscreenchange', () => hostEl && mount());
  function toast(msg, ms = 2600) {
    mount(); toastEl?.remove(); clearTimeout(toastT); toastEnd = performance.now() + Math.min(ms, 20000);
    toastEl = h('div', { className: 't', role: 'status' }, msg); root.append(toastEl);
    toastT = setTimeout(() => toastEl.remove(), Math.min(ms, 2 ** 30));
  }
  // Touch screens have no shortcuts: one small button opens the panel, and turns into "End" while a mark is open. Drag to move.
  let fab, fabWake = 0;
  function paintFab() {
    if (!TOUCH) return;
    const want = video && key && !shown && (!native() || pending);
    if (!want) { fab?.remove(); fab = null; return; }
    if (!hostEl) mount();
    if (!fab) {
      let y0 = null, moved = false;
      fab = h('button', { className: 'fab', onpointerdown: e => { y0 = e.clientY; moved = false; fab.setPointerCapture(e.pointerId); fabWake = performance.now(); },
        onpointermove: e => { if (y0 == null || (!moved && Math.abs(e.clientY - y0) < 8)) return; moved = true; settings.fabY = Math.min(88, Math.max(4, 100 * (e.clientY - 23) / innerHeight)); fab.style.top = settings.fabY + '%'; },
        onpointerup: () => { if (moved) store.set({ settings }); y0 = null; }, onclick: () => { if (moved) return; fabWake = performance.now(); pending ? mark(pending.a) : toggle(true); paintFab(); } });
      fabWake = performance.now(); root.append(fab);
    }
    const label = pending ? 'End ' + S.ACTIONS[pending.a].toLowerCase() : '';
    if (fab.dataset.l !== label) {
      fab.dataset.l = label; fab.setAttribute('aria-label', label || 'Open Sidestep');
      if (label) fab.replaceChildren(label);
      else { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', 'M2 16h4c3 0 2-8 6-8s3 8 6 8h4'); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2.5'); p.setAttribute('stroke-linecap', 'round'); s.append(p); fab.replaceChildren(s); }
    }
    fab.style.top = (settings.fabY ?? 38) + '%';
    fab.className = 'fab' + (pending ? ' end' : performance.now() - fabWake > 4000 ? ' idle' : '');
  }
  function toggle(on = !shown) { shown = on; mount(); render(); }
  function paintHead() { if (shown && head && dur() && pos() != null) head.style.left = 100 * pos() / dur() + '%'; }
  const CAP = {
    waiting: site === 'youtube' ? 'Reading captions…' : X.fullFile ? 'No subtitles read yet. Let it play for a moment, or turn English subtitles on.' : 'No subtitles read yet. Turn English subtitles on in the player and let a few lines play.',
    none: 'This video has no English captions, so only your own marks apply.', failed: 'Couldn’t read this video’s captions. Reload the page to try again.', ok: ''
  };
  function render() {
    paintFab();
    if (!shown) { panel?.remove(); panel = null; return; }
    if (!root) mount();
    const act = root.activeElement, caret = act?.tagName === 'TEXTAREA' && [act.selectionStart, act.selectionEnd], focus = act?.dataset.f, y = panel?.scrollTop || 0;
    const setS = async o => { settings = { ...settings, ...o }; await store.set({ settings }); };
    const D = isFinite(dur()) && dur() || 1;
    const segs = filter?.segs || [], ign = new Set(filter?.ignored || []);
    const upd = (x, o) => { const n = { ...x, ...o }; if (n.e - n.s < 0.05 || n.s < 0) { toast('The end has to come after the start.'); return render(); } Object.assign(x, n); filter.segs.sort((a, b) => a.s - b.s); save(); rebuild(); };
    const timeBox = (x, f) => {
      const nudge = d => h('button', { className: 'quiet', title: (d < 0 ? 'Earlier' : 'Later') + ' by 0.1 s', 'aria-label': (d < 0 ? 'Earlier' : 'Later') + ' by a tenth of a second', 'data-f': x.id + f + d, onclick: () => upd(x, { [f]: +(x[f] + d).toFixed(2) }) }, d < 0 ? '−' : '+');
      return [nudge(-0.1), h('input', { className: 'tm', value: S.fmt(x[f]), 'aria-label': f === 's' ? 'Start' : 'End', 'data-f': x.id + f, onchange: e => { const t = S.parseTime(e.target.value); t == null ? (toast('Write times like 1:02:03.5'), render()) : upd(x, { [f]: t }); } }), nudge(0.1)];
    };
    const sel = (opts, val, label, fn, f) => h('select', { 'aria-label': label, 'data-f': f, onchange: e => fn(e.target.value) }, Object.entries(opts).map(([k, v]) => h('option', { value: k, selected: k === val }, v)));
    const el = h('div', { className: 'p', role: 'dialog', 'aria-label': 'Sidestep' },
      h('header', {}, h('b', {}, 'Sidestep'),
        h('button', { className: settings.enabled ? 'on' : '', 'data-f': 'en', 'aria-pressed': settings.enabled, onclick: () => setS({ enabled: !settings.enabled }) }, settings.enabled ? 'Filtering' : 'Paused'),
        h('button', { className: 'quiet', onclick: () => chrome.runtime.sendMessage({ cmd: 'options' }) }, 'Settings'),
        h('button', { className: 'quiet', 'aria-label': 'Close', onclick: () => toggle(false) }, '✕')),
      newVer && h('section', { style: 'display:flex;align-items:center;gap:8px' }, h('span', { style: 'flex:1' }, 'Version ' + newVer + ' is out.'), h('button', { 'data-f': 'newver', onclick: () => chrome.runtime.sendMessage({ cmd: 'options' }) }, 'See update')),
      !key || !video ? h('section', {}, h('p', {}, 'Start a video and its filter shows up here.')) : [
        h('section', {},
          h('div', { className: 'name' }, filter?.title || titleNow()),
          h('div', { className: 'bar', title: 'Click to jump', onclick: e => { const r = e.currentTarget.getBoundingClientRect(); seekTo(D * (e.clientX - r.left) / r.width); } },
            active.map(x => h('i', { className: x.a, style: `left:${100 * x.s / D}%;width:${100 * (x.e - x.s) / D}%` })), head = h('i', { className: 'hd' })),
          h('div', { className: 'row mk' }, ['skip', 'mute', 'blank'].map((a, i) =>
            h('button', { className: pending?.a === a ? 'on' : '', 'data-f': 'mk' + a, onclick: () => mark(a) }, pending?.a === a ? 'End here' : S.ACTIONS[a], !TOUCH && h('kbd', {}, 'Alt+' + (i + 1))))),
          h('div', { className: 'row', style: 'margin-top:6px' }, h('button', { 'data-f': 'saw', title: 'Starts ' + settings.back + ' seconds back', onclick: justSaw }, pending ? 'End here' : 'Just saw something', !TOUCH && h('kbd', {}, 'Alt+4')),
            h('span', { style: 'color:#a9b4c0' }, 'Mark as'), h('span', { style: 'flex:1;display:flex;min-width:0' }, sel(S.CATS, markCat, 'Category for new skip and blank marks', v => { markCat = v; }, 'mcat'))),
          pending && h('p', { style: 'margin-top:8px' }, 'Started at ' + S.fmt(pending.s) + '. Play to the end of it, then press End here.'),
          wrongCut() && h('div', { className: 'note' }, 'This video’s length doesn’t match the saved filter, so the filter is not running. It may be a trailer.'),
          twin && !filter && h('div', { className: 'note' }, 'You have a filter for “' + twin.title + '” from ' + SIDESTEP_SITES[twin.key.split(':')[0]].name + '. Check the timing after you load it. ', h('button', { onclick: () => { filter = { ...structuredClone(twin), key, duration: 0, url: location.origin + location.pathname }; twin = null; save(); rebuild(); } }, 'Use it here'))),
        h('section', {}, h('h3', {}, 'Is this covered?'),
          filter?.seen ? h('p', {}, 'Someone previewed this and marked everything they found.') : coverage().map(x => h('p', {}, h('span', { style: 'color:' + (x.n ? '#8fd694' : '#ff9d85') }, x.n ? '✓ ' : '✕ '), x.name[0].toUpperCase() + x.name.slice(1) + (x.n ? ': ' + x.n + (x.n === 1 ? ' mark' : ' marks') : ': nothing marked'))),
          h('button', { style: 'margin-top:8px', 'data-f': 'seen', onclick: () => { ensureFilter().seen = !filter.seen; if (!filter.seen) delete filter.seen; save(); render(); } }, filter?.seen ? 'Undo' : 'I’ve previewed all of it')),
        filter?.imp && h('section', {}, h('h3', {}, 'Line up “' + filter.imp.title + '”'),
          h('p', {}, filter.imp.segs.length + (filter.imp.segs.length === 1 ? ' mark' : ' marks') + ' from ' + filter.imp.src.split(',')[0] + ', loaded but not running yet. Start times differ between services. Play to this moment and pause:'),
          h('p', { style: 'margin:8px 0;color:#eef1f4' }, S.fmt(filter.imp.ref) + ' in the filter: ' + filter.imp.refText),
          filter.imp.shot && h('img', { src: filter.imp.shot, alt: 'Picture of the moment to stop at', style: 'width:100%;border-radius:6px;margin-bottom:8px', onerror: e => e.target.remove() }),
          h('div', { className: 'row' }, h('button', { className: 'on', 'data-f': 'line', onclick: () => pos() == null ? toast('One second, the player is still loading.') : adoptImport(now() - filter.imp.ref) }, 'I’m at that moment'),
            h('button', { 'data-f': 'asis', onclick: () => adoptImport(0) }, 'Use its times as they are'),
            h('button', { className: 'quiet', onclick: () => { delete filter.imp; save(); render(); } }, 'Cancel'))),
        h('section', {}, h('h3', {}, 'Marks (' + segs.length + ')'),
          segs.length ? segs.map(x => h('div', { className: 'seg' + (catOn(x.c) ? '' : ' off') },
            h('div', { className: 'row' }, h('span', { className: 'dot ' + x.a }), timeBox(x, 's'), 'to', timeBox(x, 'e')),
            h('div', { className: 'row' }, sel(S.ACTIONS, x.a, 'Action', a => upd(x, { a }), x.id + 'a'), sel(S.CATS, x.c, 'Category', c => upd(x, { c }), x.id + 'c'),
              h('button', { 'data-f': x.id + 'p', title: 'Play from 3 seconds before', onclick: () => preview(x) }, 'Test'),
              h('button', { className: 'quiet', onclick: () => { filter.segs = filter.segs.filter(y => y !== x); save(); rebuild(); } }, 'Delete')),
            x.n && h('p', { style: 'margin-top:6px' }, x.n))) :
            h('p', {}, 'Nothing marked yet. Press Skip, Mute or Blank where the part starts, and again where it ends.')),
        h('section', {}, h('div', { className: 'row' }, h('h3', { style: 'margin:0;flex:1' }, settings.auto ? (ear?.words?.length ? 'Muted from captions and listening (' : 'Muted from captions (') + autos.filter(x => !ign.has(x.id)).length + ')' : 'Caption muting is off'),
          autos.length ? h('button', { className: 'quiet', 'data-f': 'sa', onclick: () => { showAutos = !showAutos; render(); } }, showAutos ? 'Hide list' : 'Show list') : null,
          h('button', { 'data-f': 'au', onclick: () => setS({ auto: !settings.auto }) }, settings.auto ? 'Turn off' : 'Turn on')),
          settings.auto && site === 'youtube' && earBox(h),
          settings.auto && CAP[capStatus] ? h('p', { style: 'margin-top:6px' }, CAP[capStatus]) : null,
          showAutos && autos.length ? h('ul', {}, autos.map(x => h('li', { className: ign.has(x.id) ? 'no' : '' }, h('span', {}, S.fmt(x.s)), h('em', {}, x.word),
            h('button', { className: 'quiet', onclick: () => preview(x) }, 'Test'),
            h('button', { className: 'quiet', onclick: () => { ensureFilter(); filter.ignored = ign.has(x.id) ? filter.ignored.filter(i => i !== x.id) : [...(filter.ignored || []), x.id]; save(); rebuild(); } }, ign.has(x.id) ? 'Mute' : 'Allow')))) : null),
        settings.hints && h('section', {}, h('h3', {}, 'Sound hints (' + hints.filter(x => !ign.has(x.id)).length + ')'),
          hints.length ? h('ul', {}, hints.map(x => h('li', { className: ign.has(x.id) ? 'no' : '' }, h('span', {}, S.fmt(x.s)), h('em', {}, x.word),
            h('button', { className: 'quiet', onclick: () => preview(x) }, 'Test'),
            h('button', { className: 'quiet', onclick: () => { ensureFilter(); filter.ignored = ign.has(x.id) ? filter.ignored.filter(i => i !== x.id) : [...(filter.ignored || []), x.id]; save(); rebuild(); } }, ign.has(x.id) ? 'Use' : 'Allow')))) : h('p', {}, 'None found in the subtitles so far. The [CC] or SDH subtitle track has the most sound descriptions.')),
        site !== 'youtube' && !filter?.imp && h('section', {}, h('div', { className: 'row' }, h('h3', { style: 'margin:0;flex:1' }, 'Community filters'),
          h('button', { className: 'quiet', 'data-f': 'imp', title: 'VideoSkip (.skp) or MovieContentFilter (.mcf)', onclick: pickImport }, 'Add a file'),
          h('button', { 'data-f': 'find', onclick: () => findFilters(true) }, look && !look.busy ? 'Look again' : 'Look now')),
          h('p', { style: 'margin-top:6px' }, !look ? 'Checks VideoSkip for filters, and two sites for jump scares.' : look.busy ? 'Looking for “' + JSON.parse(look.q).title + '”…' : look.error ? 'Couldn’t check: ' + look.error
            : look.several ? 'More than one match. Which is it?' : look.found && look.files.length ? (look.backup ? 'From Sidestep’s built-in backup, ' : 'Found for ') + look.title + ':' : 'Nobody has shared a filter for “' + JSON.parse(look.q).title + '” yet.'),
          look?.several && h('ul', {}, look.several.map(x => h('li', {}, h('em', {}, x.title), h('button', { 'data-f': 'y' + x.year, onclick: () => { year = x.year; findFilters(true); } }, 'This one')))),
          look?.files?.map(f => h('div', { className: 'seg' }, h('div', { className: 'row' }, h('span', { style: 'flex:1;min-width:0' }, f.filters || 'Filter file'), (filter?.file === f.id || filter?.scareFile === f.id) ? h('span', { style: 'color:#a9b4c0' }, 'Loaded') : h('button', { 'data-f': 'vs' + f.id, onclick: () => loadSkip(f) }, 'Load')),
            h('p', {}, ['by ' + (f.by || 'someone'), f.date, f.downloads && f.downloads + ' downloads'].filter(Boolean).join(', '))))),
        !filter?.imp && h('section', {}, h('div', { className: 'row' }, h('h3', { style: 'margin:0;flex:1' }, 'Paste a list or share code'), h('button', { className: 'quiet', 'data-f': 'pt', onclick: () => { pasteOpen = !pasteOpen; render(); } }, pasteOpen ? 'Close' : 'Open')),
          pasteOpen && [h('p', { style: 'margin:6px 0' }, 'Copy a list from a post or page and paste it here. Share codes work too. ', h('a', { href: 'https://search.brave.com/search?q=' + encodeURIComponent(query().title + ' movie timestamps to skip'), target: '_blank', rel: 'noopener' }, 'Search for one')),
            h('textarea', { 'data-f': 'pta', 'aria-label': 'Timestamp list', rows: 6, value: pasteText, placeholder: 'NUDITY\n1:18 - 1:36 what happens\n\n0:58:52-1:02:30 Violence', oninput: e => { pasteText = e.target.value; paintPaste(); } }),
            pasteOut = h('div', {})]),
        h('section', {}, h('div', { className: 'row' }, h('h3', { style: 'margin:0;flex:1' }, 'Sync ' + (shift > 0 ? '+' : '') + shift.toFixed(1) + ' s'),
          [-1, -0.1, 0.1, 1].map(d => h('button', { 'data-f': 'sh' + d, 'aria-label': 'Shift all marks by ' + d + ' seconds', onclick: () => { shift = +(shift + d).toFixed(1); store.set({ ['shift:' + key]: shift }); rebuild(); } }, (d > 0 ? '+' : '−') + Math.abs(d)))),
          h('p', { style: 'margin-top:6px' }, 'If everything fires early, press +. If late, press −.')),
        h('section', {}, h('div', { className: 'row' }, filter && (segs.length || ign.size || filter.seen) ? h('button', { 'data-f': 'share', onclick: async () => { await navigator.clipboard.writeText(S.toCode([S.clean(filter)])); toast('Share code copied. Paste it to anyone who has Sidestep.'); } }, 'Copy share code') : null,
          h('button', { className: 'quiet', 'data-f': 'rep', onclick: async () => { await navigator.clipboard.writeText(report()); toast('Problem report copied. Paste it into the chat with Claude.'); } }, 'Copy problem report')))
      ]);
    panel ? panel.replaceWith(el) : root.append(el); panel = el; el.scrollTop = y; paintHead(); if (pasteOpen) paintPaste();
    if (focus) { const f = root.querySelector(`[data-f="${CSS_escape(focus)}"]`); f?.focus(); if (caret && f?.setSelectionRange && f.tagName === 'TEXTAREA') f.setSelectionRange(...caret); }
  }
  const CSS_escape = s => s.replace(/["\\]/g, '\\$&');

  // ---- community filters
  let look = null, looks = 0, keyAt = 0;
  function query() {
    let t = header.title || titleNow(), ep = /S(?:eason)?\.?\s*(\d+)\D{0,8}?E(?:p(?:isode)?)?\.?\s*(\d+)/i, m = ep.exec(header.ep) || ep.exec(t);
    t = t.split(ep)[0].replace(/[\s–:•|-]+$/, '').trim();
    const y = /\((\d{4})\)$/.exec(t);
    return { title: t.replace(/\s*\(\d{4}\)$/, ''), year: y ? +y[1] : null, s: m ? +m[1] : null, e: m ? +m[2] : null };
  }
  const ask = m => chrome.runtime.sendMessage(m).then(a => { if (!a?.ok) throw new Error(a?.error || 'No answer.'); return a.r; });
  let year = null;
  async function findFilters(force) {
    const k = key, q = query(); q.year ??= year; q.scares = settings.scares;
    if (!q.title || q.title === X.name || (look?.q === JSON.stringify(q) && !force)) return;
    looks++; look = { q: JSON.stringify(q), busy: true }; render();
    try {
      const r = await ask({ cmd: 'lookup', q }); if (key !== k) return;
      look = { q: look.q, ...r }; note('exchange: ' + (r.found ? r.files.length + ' files' : 'none')); render();
      const best = r.found && r.files.find(f => !f.scare); if (best && settings.autoload && !filter) loadSkip(best, true);
    } catch (e) { if (key === k) { look = { q: look.q, error: e.message }; note('exchange: ' + e.message); render(); } }
  }
  async function loadSkip(f, auto) {
    const k = key; loading++;
    try {
      const text = await ask({ cmd: 'skipfile', id: f.id }); if (key !== k || (auto && filter)) return;
      let imp;
      if (f.scare) {
        const l = JSON.parse(text);
        imp = { src: f.by, title: 'Jump scares', timed: false, shot: '', ref: l[0][0], refText: 'the first jump scare happens (' + l[0][1].toLowerCase() + ')', segs: l.map(([t, n]) => ({ id: S.uid(), s: Math.max(0, t - 1.5), e: t + 3, a: 'skip', c: 'scary', n: n + ' jump scare' })) };
      } else if (/^lib/.test(f.id)) {
        const x = JSON.parse(text);
        imp = { src: 'Backup copy, by ' + x.by, title: look.title, timed: false, shot: '', ref: x.x[0][0], refText: 'the first marked scene starts' + (x.x[0][4] ? ' (' + x.x[0][4] + ')' : ''), segs: x.x.map(([s, e, a, c, n]) => ({ id: S.uid(), s, e, a, c, n })) };
      } else { imp = S.parseCommunity((look.title || 'filter') + '.skp', text, site); imp.src = 'VideoSkip' + (f.by ? ', by ' + f.by : ''); }
      imp.file = f.id;
      ensureFilter().imp = imp;
      if (imp.timed) { adoptImport(0); toast('Loaded a filter ' + imp.src.replace('VideoSkip, ', 'made ') + ' (' + imp.segs.length + ' marks).', 5000); }
      else { save(); render(); toast('Found a filter for this. ' + say('Tap the Sidestep button', 'Press Alt+0') + ' to line it up.', 6000); }
    } catch (e) { if (!auto) toast(e.message, 5000); else note('exchange: ' + e.message); } finally { loading--; }
  }
  function pickImport() {
    // iPhones grey out file types they don't know, so there any file can be picked.
    const f = h('input', { type: 'file', accept: TOUCH ? '' : '.skp,.mcf', style: 'display:none', onchange: async () => {
      f.remove();
      if (!f.files[0]) return;
      try { const imp = S.parseCommunity(f.files[0].name, await f.files[0].text(), site); ensureFilter().imp = imp; save(); render(); panel.scrollTop = 0; } catch (e) { toast(e.message, 5000); }
    } });
    root.append(f); f.click();
  }
  function adoptImport(by) {
    const { segs, src, file } = filter.imp; delete filter.imp;
    const slot = /^w(tj|js):/.test(file || '') ? 'scareFile' : 'file';
    if (file) { filter.segs = filter.segs.filter(x => x.f !== filter[slot] || !x.f); filter[slot] = file; }      // a newer or different file replaces the old one, never your own marks
    filter.segs.push(...segs.map(x => ({ ...x, ...(file ? { f: file } : {}), s: +Math.max(0, x.s + by).toFixed(2), e: +(x.e + by).toFixed(2), ...(LINED && subShift != null ? { o: subShift } : LINED ? { fresh: Math.round(dur()) } : {}) })).filter(x => x.e > x.s));
    filter.segs.sort((a, b) => a.s - b.s); filter.src = [...new Set([...(filter.src || '').split('; ').filter(Boolean), src])].join('; ').slice(0, 200); save(); rebuild(); toast(segs.length + ' marks added. Test a few before you rely on them.', 4000);
  }

  // Listening for words the captions got wrong. Runs on a computer; phones get the result from a backup file.
  const earLive = () => ear && /^(loading|listening)$/.test(ear.state) && Date.now() - (ear.beat || 0) < 60000;
  function earBox(h) {
    if (!canListen && !ear?.words?.length) return null;
    const n = ear?.words?.length || 0, live = earLive(), found = n + (n === 1 ? ' word' : ' words') + ' on the lists';
    const text = !ear ? 'Captions can miss or mishear swearing. Sidestep can listen to the video itself first.'
      : live && ear.state === 'loading' ? 'Getting the speech model, ' + Math.min(99, ear.load || 0) + '%. Only needed once.'
      : live ? 'Listened to ' + S.fmt(ear.upto || 0).replace(/\.\d$/, '') + (ear.dur ? ' of ' + S.fmt(ear.dur).replace(/\.\d$/, '') : '') + ', heard ' + found + '. You can start watching, but don’t get ahead of it.'
      : ear.state === 'done' ? 'Listened to all of it and heard ' + found + '.'
      : ear.state === 'error' ? ear.msg : 'Stopped at ' + S.fmt(ear.upto || 0).replace(/\.\d$/, '') + '. Heard ' + found + '.';
    return h('div', { style: 'margin:8px 0' }, h('p', { style: 'margin:0 0 6px' }, text),
      canListen && h('button', { 'data-f': 'ear', onclick: () => live ? chrome.runtime.sendMessage({ cmd: 'earclose' }) : listenNow() }, live ? 'Stop listening' : ear ? 'Listen again' : 'Listen for missed words'));
  }
  async function listenNow() {
    if (!isFinite(video?.duration)) return toast('Live videos can’t be listened to ahead of time.', 5000);
    video.pause(); toast('A small window will open and play this silently. Leave it open, but you can cover it up.', 7000);
    const r = await chrome.runtime.sendMessage({ cmd: 'listen', v: key.slice(8) }).catch(e => ({ error: e.message })); if (!r?.ok) toast('Couldn’t start listening: ' + (r?.error || 'reload the page and try again'), 6000);
  }

  // What the player looked like, for fixing problems. No account details; the address is cut to its path.
  function report() {
    const n = q => document.querySelectorAll(q).length;
    return 'Sidestep report\n' + JSON.stringify({
      version: chrome.runtime.getManifest().version, touch: TOUCH, screen: innerWidth + 'x' + innerHeight, browser: navigator.userAgent.slice(0, 160), pageHook: hookAlive, background: bgAlive, nativeFull: !!video && native(), site, path: location.pathname, key, title: key && titleNow(), enabled: settings.enabled, auto: settings.auto, swears, ear: ear && { ...ear, words: ear.words.length }, ad: !!video && adShowing(), wrongCut: !!wrongCut(),
      videos: videos().map(v => ({ use: v === video, w: Math.round(v.getBoundingClientRect().width), t: +v.currentTime.toFixed(1), d: v.duration, paused: v.paused, muted: v.muted, ready: v.readyState, player: !!(X.box && v.closest(X.box)), tracks: [...v.textTracks].map(t => [t.kind, t.language, t.label, t.mode, t.cues?.length ?? null]) })),
      captions: capStatus, lines: subs.cues?.length || 0, files: tracks.map(t => t.cues.length), offset: subShift, clock, shift, marks: filter?.segs || [], mutes: autos.length, hints: hints.length,
      seen: { captionText: capEls().length, caps: (X.caps || []).map(n), title: (X.title || []).map(n), episode: (X.ep || []).map(n), ads: (X.ads || []).map(n), captionish: [...new Set([...document.querySelectorAll('[class*="aption"],[class*="ubtitle"],[class*="cue" i]')].map(e => e.tagName + '.' + String(e.className?.baseVal ?? e.className).slice(0, 80)))].slice(0, 15), fandangoAd: n('[class*="playback__AVOD"]'), frames: [...document.querySelectorAll('iframe')].map(f => (f.src || '').split('?')[0].slice(0, 80)).filter(Boolean) }, log
    }, null, 1);
  }

  // ---- start
  chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m.cmd === 'panel' && (video || window === top)) { toggle(); reply(true); } });
  store.onChanged.addListener(async ch => {
    if (ch.settings) { await loadSettings(); rebuild(); }
    if (ch.update) seeUpdate(ch.update.newValue);
    if (key && ch['h:' + key]) { ear = ch['h:' + key].newValue || null; rebuild(); }
    const f = key && ch['f:' + key]; if (f && f.newValue?.updated !== filter?.updated) { filter = f.newValue || null; rebuild(); }
  });
  addEventListener('pagehide', release);
  // Ask the page script to answer. If this browser didn't start it, add it by hand.
  cmd({ cmd: 'ping' });
  setTimeout(() => {
    if (hookAlive || !alive()) return;
    const el = document.createElement('script'); el.src = chrome.runtime.getURL('hook.js'); el.onload = el.onerror = () => { el.remove(); cmd({ cmd: 'ping' }); if (key) { const k = key; key = null; switchTo(k); } };
    (document.head || document.documentElement).append(el);
  }, 1200);
  Promise.resolve(chrome.runtime.sendMessage({ cmd: 'canlisten' })).then(a => { canListen = !TOUCH && !!a?.ok; }, () => {});
  let newVer = null; const seeUpdate = u => { const a = (u?.latest || '').split('.'), b = chrome.runtime.getManifest().version.split('.'); let d = 0; for (let i = 0; i < 4 && !d; i++) d = (+a[i] || 0) - (+b[i] || 0); newVer = d > 0 ? u.latest : null; };
  store.get('update').then(x => seeUpdate(x.update));
  let bgAlive = null; Promise.resolve(chrome.runtime.sendMessage({ cmd: 'ping' })).then(a => { bgAlive = !!a?.ok; }, () => { bgAlive = false; });
  loadSettings().then(() => { setInterval(tick, 30); setInterval(slow, 500); slow(); });
})();
