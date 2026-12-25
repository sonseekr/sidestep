// Pure logic: caption parsing, word matching, filter merging. No browser APIs, so it can be tested in Node.
(() => {
  const CATS = { language: 'Language', sexual: 'Sexual content', nudity: 'Nudity', violence: 'Violence', gore: 'Gore', scary: 'Scary', drugs: 'Drugs or alcohol', blasphemy: 'Blasphemy', other: 'Other' };
  const ACTIONS = { skip: 'Skip', mute: 'Mute', blank: 'Blank' };
  const DEFAULTS = { enabled: true, auto: true, groups: {}, custom: [], allow: [], cats: {}, line: false, pad: 0.12, lookup: true, autoload: true, scares: true, warn: true, hints: false, hintAct: 'blank', back: 10 };

  const fmt = t => {
    t = Math.max(0, Math.round(t * 10) / 10);
    const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = (t % 60).toFixed(1).padStart(4, '0');
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + s;
  };
  const parseTime = str => {
    const p = String(str).trim().split(':').map(Number);
    if (!p.length || p.length > 3 || p.some(n => !isFinite(n) || n < 0) || /^$/.test(String(str).trim())) return null;
    return p.reduce((a, n) => a * 60 + n, 0);
  };
  const decode = s => s.replace(/<(?:\w+:)?br\b[^>]*>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

  // ---- caption formats -> cues {s, e, text, words?: [{s, text}]} in seconds
  function parseJson3(text) {
    let j; try { j = JSON.parse(text); } catch { return []; }
    const out = [];
    for (const ev of j.events || []) {
      if (!ev.segs || ev.aAppend) continue;
      const s = ev.tStartMs / 1000, e = s + (ev.dDurationMs || 0) / 1000;
      const t = ev.segs.map(x => x.utf8 || '').join('');
      if (!t.trim()) continue;
      const timed = ev.segs.some(x => x.tOffsetMs);
      out.push({ s, e, text: t, words: timed || j.asr ? ev.segs.map(x => ({ s: s + (x.tOffsetMs || 0) / 1000, text: x.utf8 || '' })) : null });
    }
    return out;
  }
  function parseVtt(text) {
    const map = /X-TIMESTAMP-MAP=(.*)/.exec(text), mp = map && /MPEGTS:(\d+)/.exec(map[1]), lo = map && /LOCAL:([\d:.]+)/.exec(map[1]);
    const add = mp ? mp[1] / 90000 - (lo ? parseTime(lo[1]) || 0 : 0) : 0;
    const out = [], T = '((?:\\d+:)?\\d+:\\d+[.,]\\d+)';
    const re = new RegExp('^' + T + '[ \\t]+-->[ \\t]+' + T + '.*$');
    let cue = null;
    for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
      const m = re.exec(line);
      if (m) { cue = { s: parseTime(m[1].replace(',', '.')), e: parseTime(m[2].replace(',', '.')), text: '' }; out.push(cue); }
      else if (!line.trim()) cue = null;
      else if (cue) cue.text += (cue.text ? ' ' : '') + decode(line);
    }
    return out.filter(c => c.text.trim()).map(c => ({ ...c, s: c.s + add, e: c.e + add }));
  }
  function parseTtml(text) {
    const num = (n, d) => { const m = new RegExp(n + '="([\\d.]+)"').exec(text); return m ? +m[1] : d; };
    const mult = /frameRateMultiplier="(\d+)[ :](\d+)"/.exec(text);
    const fps = num('frameRate', 30) * (mult ? mult[1] / mult[2] : 1), tick = num('tickRate', 1);
    const time = v => {
      let m;
      if (!v) return null;
      if ((m = /^([\d.]+)t$/.exec(v))) return m[1] / tick;
      if ((m = /^([\d.]+)ms$/.exec(v))) return m[1] / 1000;
      if ((m = /^([\d.]+)s$/.exec(v))) return +m[1];
      if ((m = /^([\d.]+)f$/.exec(v))) return m[1] / fps;
      if ((m = /^(\d+):(\d+):(\d+):(\d+)$/.exec(v))) return m[1] * 3600 + m[2] * 60 + +m[3] + m[4] / fps;
      return parseTime(v);
    };
    const out = [], re = /<(?:\w+:)?p\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?p>/g;
    let m;
    while ((m = re.exec(text))) {
      const a = n => (new RegExp('\\b' + n + '="([^"]*)"').exec(m[1]) || [])[1];
      const s = time(a('begin')), e = time(a('end')), d = time(a('dur'));
      const t = decode(m[2]).replace(/\s+/g, ' ').trim();
      if (s != null && t) out.push({ s, e: e ?? s + (d ?? 3), text: t });
    }
    return out;
  }
  function parseAss(text) {
    const out = [], lang = /^Language:\s*(\w+)/mi.exec(text); if (lang && !/^en/i.test(lang[1])) return out;
    for (const m of text.matchAll(/^Dialogue:\s*[^,]*,([\d:.]+),([\d:.]+),(?:[^,]*,){6}(.*)$/gm)) {
      const t = m[3].replace(/\{[^}]*\}/g, '').replace(/\\[Nnh]/g, ' ').trim(); if (t) out.push({ s: parseTime(m[1]), e: parseTime(m[2]), text: t });
    }
    return out.sort((a, b) => a.s - b.s);
  }
  // "Watch War Room (2015) - Free Movies | Tubi" -> "War Room (2015)"
  function cleanTitle(t, name) {
    const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return t.split(/\s+[|•·]\s+/)[0].replace(new RegExp('\\s*(?:[-–—:]|on|at)\\s*(?:the )?' + n + '\\s*$', 'i'), '').replace(/\s+(?:online )?for free(?: online)?$/i, '').replace(/\s+[-–—]\s+(?:free movies|free tv.*|watch (?:full movie|online|on).*|official site)$/i, '')
      .replace(/^(?:Watch|Stream|Prime Video:|Amazon\.com:)\s+/i, '').replace(/\s+online$/i, '').trim();
  }
  function parseSubs(text) {
    text = text.replace(/^\uFEFF/, '');
    if (/^\s*WEBVTT/.test(text) || /^\s*\d+\s*\r?\n\d+:\d+:\d+[.,]\d+ -->/.test(text)) return parseVtt(text);
    if (/^\s*\[Script Info\]/i.test(text)) return parseAss(text);
    if (/<(?:\w+:)?tt[\s>]/.test(text.slice(0, 3000))) {
      const lang = /xml:lang="([^"]*)"/.exec(text);
      return lang && lang[1] && !/^(en|und)/i.test(lang[1]) ? [] : parseTtml(text);
    }
    return [];
  }

  // ---- matching
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const norm = s => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u00a0\n]/g, ' ');
  const wordSrc = w => { w = norm(w.trim().toLowerCase()); const star = w.endsWith('*'); return esc(star ? w.slice(0, -1) : w).replace(/\s+/g, "[\\s,.!?-]+") + (star ? "\\w*" : ''); };
  // Is God's name being used, or misused? Decided for each spot from the words around it and from what the video is about.
  const NAME = /^(?:oh my god|oh god|my god|good god|please god|god|lord|jesus|christ|jesus christ|hell|damned|god damn(?:ed|s|ing|ation))$/i;
  const FAITH = /(?<![\w])(?:bibles?|biblical|scriptures?|gospels?|pray(?:s|ed|ing|ers?)?|church(?:es)?|worship\w*|praise[sd]?|amen|hallelujah|alleluia|heaven(?:ly)?|holy(?!\s*(?:\[|\w\*|shit|crap|cow|moly|smoke|ship|hell))|disciples?|apostles?|prophets?|psalms?|proverbs|savior|saviour|salvation|sins?|sinners?|forgiv\w+|bless(?:ed|ing|ings)?|faith(?:ful)?|lord|resurrect\w*|creator|commandments?|angels?|moses|noah|abraham|pharaoh|israel(?:ites)?|jerusalem|bethlehem|nazareth|galilee|manger|crucif\w+|parables?|priests?|covenant|genesis|christians?|sunday school|pastor|almighty|god(?!\s*(?:\[|damn|awful|of (?:thunder|war|mischief)))|jesus)(?![\w])/gi;
  const BEFORE = /(?:^|[^\w'])(?:of|in|to|by|with|through|from|about|for|lord|king|baby|love|loves|loved|follow|follows|following|believe|believed|name|trust|praise|thank|worship|meet|met|named|called|when|did|does|know|knew|told|asked|saw)\s+$/i;
  const AFTER = /^\s+(?:loves?|loved|is|was|said|says|told|tells|died|rose|lives?|lived|came|comes|went|saw|healed|walked|wants?|wanted|knows?|knew|gave|gives|made|makes|has|had|will|would|can|could|taught|teaches|asked|answered|calls?|called|forgives?|forgave|helps?|helped|sent|and his)(?!\w)/i;
  function faithIn(text) {
    const at = [];
    for (const m of text.matchAll(FAITH)) {
      const w = m[0].toLowerCase(), prev = text.slice(Math.max(0, m.index - 12), m.index).toLowerCase();
      if (w === 'god' && /(?:oh|my|good|a|the|please|to|dear)\s+$/.test(prev)) continue;                   // "oh my God" says nothing about the subject
      if (w === 'jesus' && !BEFORE.test(prev) && !AFTER.test(text.slice(m.index + 5, m.index + 20))) continue;
      at.push([m.index, w]);
    }
    return at;
  }
  // A whole video about faith: enough such words, close enough together, and far more of them than swearing.
  function isFaith(text, swears = 0, at = faithIn(text)) {
    return at.length >= Math.max(4, 3 * swears) && new Set(at.map(x => x[1])).size >= 2 && at.length / Math.max(1, text.length / 5.5) >= 0.006;
  }
  function reverent(text, m, at, whole) {
    const w = m[0].toLowerCase().replace(/[\s,.!?-]+/g, ' '), i = m.index, end = i + m[0].length, prev = text.slice(Math.max(0, i - 14), i), next = text.slice(end, end + 16);
    if (whole) return true;
    const near = at.filter(x => (x[0] < i - 1 || x[0] >= end) && Math.abs(x[0] - i) < 280);
    const foul = (text.slice(Math.max(0, i - 280), end + 280).match(/\[\s*_+\s*\]|fuck|shit|goddamn/gi) || []).length;
    if (near.length >= Math.max(4, 4 * foul) && new Set(near.map(x => x[1])).size >= 2) return true;                           // a prayer or a church scene inside something else
    if (/^(?:jesus|christ|jesus christ)$/.test(w)) return BEFORE.test(prev) || AFTER.test(next) || /^'s(?! sake)/i.test(next);
    if (w === 'good god') return /(?:^|\s)(?:so|is|a|the|our|very|how|such a)\s+$/i.test(prev);
    if (w === 'my god') return /^\s+(?:is|has|will|shall|who|reigns)(?!\w)/i.test(next);
    if (w === 'god') return !(/(?:^|[.!?,]\s*|(?:oh|my|good|dear)\s+)$/i.test(prev) && /^(?:[,!.]|$)/.test(next));
    return false;
  }

  function buildMatcher(st, W = globalThis.SIDESTEP_WORDS, swears = 0) {
    const allowed = (st.allow || []).filter(w => w.trim()), list = [...(st.custom || [])], own = new Set((st.custom || []).map(w => w.trim().toLowerCase())); let censored = false;
    for (const [k, g] of Object.entries(W)) if ((st.groups?.[k] ?? g.on) && swears >= (g.needs || 0)) { list.push(...g.words); allowed.push(...(g.skip || [])); if (g.pattern) censored = true; }
    const alts = [...allowed, ...list].filter(w => w.replace('*', '').trim()).sort((a, b) => b.length - a.length).map(wordSrc);
    const parts = [];
    if (alts.length) parts.push('(?<![\\w])(?:' + alts.join('|') + ")(?!\\w)");
    // Captions often write "mother [ __ ]" or "bull [ __ ]": the first half belongs to the word.
    if (censored) parts.push('(?:(?<!\\w)(?:mother\\w*|bull|horse|dog|bat|dumb|jack|god|holy)[\\s-]+)?\\[\\s*_+\\s*\\]', '(?<!\\w)\\w+\\*{2,}\\w*', '(?<!\\w)\\w\\*\\w+');
    const re = parts.length ? new RegExp(parts.join('|'), 'gi') : null;
    const allow = allowed.length ? new RegExp('^(?:' + allowed.map(wordSrc).join('|') + ')$', 'i') : null;
    return text => {
      const out = [];
      if (!re) return out;
      const t = norm(text); let at = null, whole = false; const look = () => { if (!at) { at = faithIn(t); whole = isFaith(t, swears, at); } };
      for (const m of t.matchAll(re)) {
        if (allow && allow.test(m[0])) continue;
        const w = m[0].replace(/[\s,.!?-]+/g, ' ');
        if (/[.!?]/.test(m[0]) && /^(?:good|please) god$/i.test(w)) continue;                              // "...so good. God bless you"
        if (NAME.test(w) && !own.has(w.toLowerCase())) { look(); if (reverent(t, m, at, whole)) continue; }
        let i = m.index; const b = /^(?:god|holy)[\s-]+(?=\[)/i.exec(m[0]);
        if (b) { look(); if (whole) i += b[0].length; }                                                       // keep the name, mute only the bleep
        out.push({ i, end: m.index + m[0].length, word: t.slice(i, m.index + m[0].length) });
      }
      return out;
    };
  }
  // How many strong or bleeped swears are in this video? If there are some, divine names and words like "hell" are most likely swearing too.
  const HARD = { censored: true, strong: true };
  function countSwears(cues, W = globalThis.SIDESTEP_WORDS) {
    const m = buildMatcher({ groups: Object.fromEntries(Object.keys(W).map(k => [k, !!HARD[k]])) }, W);
    // "God damned them" or "by God. Damnation" is likely preaching, not swearing.
    return m(cues.map(c => c.text).join(' ')).filter(x => !/^god(\s+damn\w|\s*[,.!?-])/i.test(x.word)).length;
  }
  // Give every word a start/end time, then match over the running text so phrases can span caption lines.
  function findHits(cues, match, line) {
    const toks = [];
    for (const c of cues) {
      if (c.words) for (const w of c.words) { if (w.text.trim()) toks.push({ s: w.s, ...(w.e ? { till: w.e } : {}), text: w.text.trim(), exact: true, cs: c.s, ce: c.e }); }
      else {
        const t = c.text.replace(/\s+/g, ' ').trim(), len = c.e - c.s, re = /\S+/g; let m;
        while ((m = re.exec(t))) toks.push({ s: c.s + len * m.index / t.length, e: c.s + len * (m.index + m[0].length) / t.length, text: m[0], cs: c.s, ce: c.e });
      }
    }
    let str = ''; 
    toks.forEach((t, i) => {
      if (t.exact) { const n = toks[i + 1]; t.e = t.till ? Math.max(t.till, t.s + 0.15) : Math.min(n && n.s > t.s ? n.s : Infinity, t.s + 1); }
      t.i = str.length; str += t.text + ' '; t.j = str.length - 1;
    });
    const out = []; let k = 0;
    for (const h of match(str)) {
      while (toks[k].j <= h.i) k++;
      let l = k; while (l + 1 < toks.length && toks[l + 1].i < h.end) l++;
      const a = toks[k], b = toks[l];
      if (b.s - a.s > 4) continue;
      const exact = !!a.exact && !line;
      out.push({ s: line ? a.cs : a.s, e: line ? b.ce : b.e, cs: a.cs, ce: b.ce, word: h.word, exact });
    }
    return out;
  }
  function toMutes(hits, pad) {
    return hits.map(h => {
      // Estimated positions get a wider net. Words YouTube blanked out are timed loosely, so they get a bit more room too.
      const p = !h.exact ? pad + 0.45 : h.ear ? pad + 0.13 : /_/.test(h.word) ? Math.max(pad, 0.22) : pad;
      return { id: 'auto:' + h.s.toFixed(1) + ':' + h.word.toLowerCase(), s: Math.max(0, h.s - p), e: h.e + p, a: 'mute', c: 'language', word: h.word, auto: true };
    });
  }
  // Words found by listening. Each is kept on its own, so two neighbours never join into a phrase.
  const earCues = rec => (rec?.words || []).filter(w => isFinite(w[0]) && w[1] > w[0]).map(([s, e, text]) => ({ s, e, text, words: [{ s, e, text }, { s: e, e: e + 0.01, text: '\u00a6' }] }));
  // YouTube's words are timed very well. Compare the words both heard to correct the listener's clock.
  function earShift(words, asr, was = 0) {
    const flat = t => t.toLowerCase().replace(/[^a-z']/g, ''), d = []; let k = 0;
    for (const w of words) {
      const t = flat(w.text); if (t.length < 4) continue;
      while (k < asr.length && asr[k].s < w.s - 1.2) k++;
      let best = null; for (let i = k; i < asr.length && asr[i].s < w.s + 1.2; i++) if (flat(asr[i].text) === t && (best == null || Math.abs(asr[i].s - w.s) < Math.abs(best))) best = asr[i].s - w.s;
      if (best != null) d.push(best);
    }
    return d.length < 6 ? was : d.sort((a, b) => a - b)[d.length >> 1];
  }
  // The listener hears a name without knowing how it was meant. If the captions have it too, their reading decides.
  function earNames(heard, cues, seen, swears) {
    const text = norm(cues.map(c => c.text).join(' ')), whole = !!text && isFaith(text, swears);
    return heard.filter(h => {
      if (!NAME.test(h.word.replace(/\s+/g, ' '))) return true;
      if (whole) return false;
      const key = /jesus|christ|god|lord|hell|damned/i.exec(h.word)[0].toLowerCase();
      return !cues.some(c => c.s < h.e + 1 && c.e > h.s - 1 && c.text.toLowerCase().includes(key)) || seen.some(x => x.s < h.e + 1 && x.e > h.s - 1);
    });
  }
  const earDefault = () => (globalThis.navigator?.hardwareConcurrency || 4) >= 8 ? 'small' : 'base';
  // Uploaded captions know WHICH word; auto captions know exactly WHEN. Prefer the exact timing when both see it.
  function combine(manual, asr) {
    const free = new Set(asr), out = [...asr];
    for (const m of manual) {
      const x = [...free].find(a => a.s > m.cs - 0.8 && a.s < m.ce + 0.8);
      if (x) { free.delete(x); if (/^\[/.test(x.word)) out[out.indexOf(x)] = { ...x, word: m.word }; } else out.push(m);
    }
    return out.sort((a, b) => a.s - b.s);
  }

  // Sound descriptions in subtitles -> stretches to blank or skip, starting a little early and running a little long.
  const soundRe = l => new RegExp('(?<!\\w)(?:' + l.map(wordSrc).join('|') + ')(?!\\w)', 'i');
  let sounds;
  function soundOf(text, W = globalThis.SIDESTEP_SOUNDS) {
    sounds ??= { violence: soundRe(W.violence), sexual: soundRe(W.sexual), not: soundRe(W.not) };
    for (const m of norm(text).matchAll(/[\[(]([^\])]{2,80})[\])]/g)) {
      if (sounds.not.test(m[1])) continue;
      for (const c of ['violence', 'sexual']) if (sounds[c].test(m[1])) return { c, word: m[1].trim() };
    }
    return null;
  }
  function findSounds(cues, act) {
    const out = [];
    for (const q of cues) {
      const h = soundOf(q.text); if (!h) continue;
      const s = Math.max(0, q.s - 2), e = q.e + 4, p = out.findLast(x => x.c === h.c);
      if (p && s - p.e < 6) { p.e = Math.max(p.e, e); if (!p.word.includes(h.word)) p.word = (p.word + ', ' + h.word).slice(0, 80); } else out.push({ id: 'hint:' + q.s.toFixed(1), s, e, a: act, c: h.c, word: h.word, hint: true });
    }
    return out;
  }

  // Where playback should land if t is inside a skip (follows overlapping / back-to-back skips). null = not in one.
  function skipTarget(segs, t) {
    let to = null, cur = t;
    for (let again = true; again;) {
      again = false;
      for (const x of segs) if (x.a === 'skip' && cur >= x.s && cur < x.e) { cur = to = x.e; again = true; }
    }
    return to;
  }

  // ---- lining a subtitle file up with the player's clock (Prime plays a logo card, and sometimes ads, first)
  const key = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  function indexCues(cues) {
    const at = new Map(), idx = new Map();
    for (const c of cues) at.set(c.s, (at.get(c.s) || '') + key(c.text));
    for (const [s, k] of at) if (k) idx.set(k, [...(idx.get(k) || []), s]);
    return idx;
  }
  // Feed each on-screen line as it appears. Returns {track, off} once two lines in a row agree.
  function makeAligner() {
    let prev = null;
    return (tracks, line, t) => {
      const k = key(line); if (!k) return null;
      const now = tracks.map(tr => (tr.idx.get(k) || []).map(s => t - s));
      let hit = null;
      if (prev) now.forEach((offs, i) => { for (const a of offs) for (const b of prev[i] || []) if (Math.abs(a - b) < 0.35 && !hit) hit = { track: i, off: +Math.min(a, b).toFixed(2) }; });
      if (now.some(o => o.length)) prev = now;
      return hit;
    };
  }

  // ---- community filter files: VideoSkip (.skp) and MovieContentFilter (.mcf)
  const catOf = w => /blasph/.test(w) ? 'blasphemy' : /nud|topless|buttock|genital/.test(w) ? 'nudity' : /sex|kiss|coitus|adulter|prostit|promisc|masturb|objectif/.test(w) ? 'sexual'
    : /gor|blood|hemo|mutilat/.test(w) ? 'gore' : /vio|murder|punch|kick|chok|massacre|tortur|cruel|rape|war|weapon/.test(w) ? 'violence' : /pro|cur|hat|lang|swear|vulg|namecall|racis|slur/.test(w) ? 'language'
    : /alc|dru|smo|cigar|gambl|substance|stimul|depress|halluc/.test(w) ? 'drugs' : /fri|sca|int|fear|phob|ghost|death|vampir/.test(w) ? 'scary' : 'other';
  const LEVEL = { low: 1, medium: 2, high: 3 };
  function parseCommunity(name, text, site) {
    text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const seg = (s, e, a, c, n) => ({ id: uid(), s: +s.toFixed(2), e: +e.toFixed(2), a, c, n: n.slice(0, 200) }), segs = [];
    if (/^WEBVTT MovieContentFilter/.test(text)) {
      const get = k => (new RegExp('^' + k + ' (.+)$', 'm').exec(text) || [])[1]?.trim();
      for (const m of text.matchAll(/^([\d:.]+) --> ([\d:.]+)[^\n]*\n((?:[^\n]+\n?)+)/gm)) {
        const s = parseTime(m[1]), e = parseTime(m[2]); if (s == null || e == null || e <= s) continue;
        for (const line of m[3].split('\n')) {
          const [rule, ...note] = line.split('#'), [cat, sev, ch] = rule.trim().split('=');
          if (!cat || !sev || /^(commercial|advertBreak|consumerism|productPlacement|dispensable|idiocy|tedious)$/.test(cat)) continue;
          segs.push(seg(s, e, ch === 'audio' ? 'mute' : ch === 'video' ? 'blank' : 'skip', catOf(cat.toLowerCase()), cat + ' ' + (LEVEL[sev] || '') + (note.length ? ': ' + note.join('#').trim() : '')));
        }
      }
      if (!segs.length) throw new Error('That filter file has nothing in it that Sidestep can use.');
      const t = get('TITLE') || name.replace(/\.\w+$/, ''), ep = get('SEASON') ? ' S' + get('SEASON') + ' E' + get('EPISODE') : '';
      return { src: 'MovieContentFilter (CC BY-NC-SA 4.0)' + (get('SOURCE') ? ' ' + get('SOURCE') : ''), title: t + ep + (get('YEAR') ? ' (' + get('YEAR') + ')' : ''), ref: parseTime(get('START') || '') ?? segs[0].s, refText: get('START') ? 'the film itself starts, after the studio logos' : 'the first marked scene starts', segs };
    }
    if (/^WEBVTT/.test(text)) throw new Error('That’s a subtitle file, not a filter.');
    const body = text.split('data:image')[0], [cuts, tail] = [body.split('{')[0], body.includes('{') ? body.slice(body.indexOf('{')) : ''];
    const T = '(\\d+(?::\\d+){0,2}(?:[.,]\\d+)?)', at = v => parseTime(v.replace(',', '.'));
    let first = -1;
    for (const m of (cuts + '\n\n').matchAll(new RegExp('^' + T + '[ \\t]*-*>[ \\t]*' + T + '[ \\t]*\\n([^\\n]*)', 'gm'))) {
      if (first < 0) first = m.index;
      const s = at(m[1]), e = at(m[2]), raw = m[3].trim(), w = raw.toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '');
      if (s == null || e == null || e <= s || raw.includes('//') || /fast/.test(w)) continue;
      segs.push(seg(s, e, /aud|sou|spe|wor|mut/.test(w) ? 'mute' : /vid|ima|img|bla|blu/.test(w) ? 'blank' : 'skip', catOf(w), raw));
    }
    if (!segs.length) throw new Error('That isn’t a VideoSkip (.skp) or MovieContentFilter (.mcf) file.');
    const head = cuts.slice(0, first).trim().split('\n'), shot = at((head[0] || '').trim());
    let off = 0, known = false;
    // Known start-time differences between services. Disney+'s is left out: it describes a clock Sidestep doesn't use.
    try { const o = JSON.parse(tail.slice(0, tail.indexOf('}') + 1)), k = Object.keys(o).find(k => site && site !== 'disney' && (site === 'prime' ? /amazon|prime/ : site === 'fandango' ? /vudu|fandango/ : site === 'hbomax' ? /hbo|max/ : new RegExp(site)).test(k)); if (k && isFinite(o[k])) { off = +o[k]; known = true; } } catch { /* no list */ }
    if (off) segs.forEach(x => { x.s = Math.max(0, x.s + off); x.e += off; });
    const pic = /data:image\/jpeg;base64,[A-Za-z0-9+/=\s]+/.exec(text);
    return { src: 'VideoSkip', timed: known, shot: pic && pic[0].length < 400000 ? pic[0].replace(/\s/g, '') : '', title: name.replace(/\.\w+$/, '').replace(/ \[[a-z0-9-]*\]/, ''), ref: shot != null ? shot + off : segs[0].s, refText: shot != null ? head.slice(1).join(' ').trim().slice(0, 160) || 'the picture in the filter’s screenshot appears' : 'the first marked scene starts', segs };
  }

  // ---- lists people write by hand: "NUDITY / 1:18 - 1:36 A woman is seen...", "0:58:52–1:02:30: Nudity (High)", ...
  const WORDCAT = [['nudity', /\b(nud\w*|naked|topless|bare|breasts?|buttocks|butt|bra|underwear|no shirt|shirtless|bikini|genital\w*|revealing|undress\w*)\b/], ['sexual', /\b(sex\w*|intimate|intimacy|kiss\w*|making out|make out|suggestive|sensual|innuendo\w*|orgy|erotic|strip club|affair|romp|inappropriate|masturb\w*)\b/],
    ['gore', /\b(gore|gory|blood\w*|dismember\w*|guts|corpse|mutilat\w*|decapitat\w*|gross)\b/], ['violence', /\b(violen\w*|fight\w*|kill\w*|shoot\w*|shot|stab\w*|murder\w*|tortur\w*|beat\w*|punch\w*|weapons?|rape|assault\w*|attack\w*|abuse)\b/],
    ['blasphemy', /\b(blasphem\w*|sacrileg\w*|lord'?s name)\b/], ['language', /\b(language|profan\w*|curs\w*|cuss\w*|swear\w*|f-?word|slurs?|vulgar)\b/], ['drugs', /\b(drugs?|alcohol|drink\w*|smok\w*|cocaine|weed|marijuana)\b/], ['scary', /\b(scar[ey]\w*|jump ?scares?|frighten\w*|disturbing|creepy|horror|ghosts?|demon\w*)\b/]];
  const wordCat = t => { t = t.toLowerCase(); let best = null, at = 1e9; for (const [c, re] of WORDCAT) { const m = re.exec(t); if (m && m.index < at) { best = c; at = m.index; } } return best; };
  function parseList(text) {
    const T = '(\\d{1,3}:\\d{2}(?::\\d{2})?(?:[.]\\d+)?|\\d+\\s?h(?:rs?)?\\s?\\d+\\s?m(?:in)?(?:\\s?\\d+\\s?s(?:ec)?)?)';
    const range = new RegExp('(?<![\\d:])' + T + '\\s*(?:-+>?|[–—~→]|to|until|till|through)\\s*' + T + '(?![\\d:])', 'i'), one = new RegExp('(?<![\\d:])' + T + '(?![\\d:])', 'i');
    const sec = v => { const m = /^(\d+)\s?h\D*(\d+)\s?m\D*(\d+)?/i.exec(v); return m ? m[1] * 3600 + m[2] * 60 + +(m[3] || 0) : parseTime(v); };
    const out = []; let head = null, open = null, single = 0;
    const tidy = s => s.replace(/^[\s:;,.\-–—•*|()\[\]#>]+|[\s:;,\-–—|(\[]+$/g, '').trim();
    // "1:00 - 1:10, 2:00 - 2:20 kissing": give each range its own line, with the words that follow the last one.
    const many = new RegExp(range.source, 'gi');
    const lines = text.replace(/\r/g, '').split('\n').flatMap(l => {
      const ms = [...l.matchAll(many)]; if (ms.length < 2) return [l];
      const parts = ms.map((m, i) => l.slice(m.index, ms[i + 1]?.index)), pre = l.slice(0, ms[0].index);
      return parts.map((p, i) => pre + (/[A-Za-z]{3}/.test(p.replace(many, '')) ? p : ms[i][0] + ' ' + parts[parts.length - 1].replace(many, '')));
    });
    for (const raw of lines) {
      const line = raw.replace(/[*_`]{1,3}/g, '').trim(); if (!line) continue;
      const m = range.exec(line) || one.exec(line);
      if (!m) {
        const caps = line === line.toUpperCase() && /[A-Z]{3}/.test(line), short = line.length < 45, c = wordCat(line);
        if (open && !caps) { open.n = line.slice(0, 200); if (!open.fixed) open.c = c || open.c; open = null; }             // time on one line, words on the next
        else if (short && (caps || /:$/.test(line) || (c && line.split(/\s+/).length < 5))) { head = c || 'other'; open = null; }
        continue;
      }
      let s = sec(m[1]), e = m[2] != null ? sec(m[2]) : null; open = null;
      if (e != null && e < s && m[2].split(':').length === 2) e += Math.floor(s / 3600) * 3600;                             // "1:08:24 - 08:43"
      if (e == null) { single++; e = s + 8; s = Math.max(0, s - 2); }
      if (e < s) continue;
      if (e === s) e = s + 1;
      const n = tidy(line.slice(0, m.index) + ' ' + line.slice(m.index + m[0].length)), c = head && head !== 'other' ? head : wordCat(n) || head || 'other';
      const x = { id: uid(), s, e, a: 'skip', c, n: n.slice(0, 200), fixed: !!(head && head !== 'other') };
      out.push(x); if (!n) open = x;
    }
    for (const x of out) { delete x.fixed; if (x.c === 'language' || x.c === 'blasphemy') x.a = 'mute'; }
    return { segs: out.sort((a, b) => a.s - b.s), single };
  }

  // ---- sharing
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const CODE = 'SIDESTEP1:';
  const okUrl = (u, key) => { try { const x = new URL(u); if (x.protocol === 'https:' && key.startsWith('web:' + x.hostname + '/')) return true; return x.protocol === 'https:' && Object.values(globalThis.SIDESTEP_SITES).some(s => s.hosts.includes(x.hostname)); } catch { return false; } };
  const clean = f => {
    if (!f || typeof f.key !== 'string' || !/^[a-z]+:[\w.:/-]+$/.test(f.key) || !Object.hasOwn(globalThis.SIDESTEP_SITES, f.key.split(':')[0]) || !Array.isArray(f.segs)) return null;
    const segs = f.segs.slice(0, 5000).filter(x => x && isFinite(x.s) && isFinite(x.e) && x.s >= 0 && x.e > x.s && Object.hasOwn(ACTIONS, x.a))
      .map(x => ({ id: String(x.id || uid()).slice(0, 40), s: +x.s, e: +x.e, a: x.a, c: Object.hasOwn(CATS, x.c) ? x.c : 'other', n: String(x.n || '').slice(0, 200), ...(Number.isFinite(x.o) ? { o: x.o } : {}) }));
    return { key: f.key, title: String(f.title || f.key).slice(0, 200), url: okUrl(f.url, f.key) ? f.url : '', src: String(f.src || '').slice(0, 200),
      duration: +f.duration || 0, segs, ...(f.seen === true ? { seen: true } : {}), ignored: Array.isArray(f.ignored) ? f.ignored.map(String).slice(0, 5000) : [] };
  };
  const pack = filters => JSON.stringify({ format: 'sidestep', version: 1, filters }, null, 1);
  const toCode = filters => { const b = new TextEncoder().encode(JSON.stringify({ format: 'sidestep', version: 1, filters })); let s = ''; for (const c of b) s += String.fromCharCode(c); return CODE + btoa(s); };
  function unpack(text) {
    text = text.trim();
    let j;
    try {
      if (text.startsWith(CODE)) text = new TextDecoder().decode(Uint8Array.from(atob(text.slice(CODE.length).replace(/\s/g, '')), c => c.charCodeAt(0)));
      j = JSON.parse(text);
    } catch { throw new Error('That isn’t a complete Sidestep file or share code.'); }
    if (j?.format !== 'sidestep' || !Array.isArray(j.filters)) throw new Error('That isn’t a Sidestep file or share code.');
    return j.filters.map(clean).filter(Boolean);
  }
  function merge(mine, theirs) {
    if (!mine) return theirs;
    const by = new Map(theirs.segs.map(x => [x.id, x]));
    for (const x of mine.segs) by.set(x.id, x);
    return { ...theirs, ...mine, ...(mine.seen || theirs.seen ? { seen: true } : {}), segs: [...by.values()].sort((a, b) => a.s - b.s), ignored: [...new Set([...(mine.ignored || []), ...theirs.ignored])] };
  }

  globalThis.SS = { CATS, ACTIONS, DEFAULTS, fmt, parseTime, parseJson3, parseSubs, cleanTitle, buildMatcher, findHits, toMutes, soundOf, findSounds, combine, countSwears, isFaith, earNames, earCues, earShift, earDefault, skipTarget, indexCues, makeAligner, parseCommunity, parseList, uid, clean, pack, toCode, unpack, merge };
  if (typeof module !== 'undefined') module.exports = globalThis.SS;
})();
