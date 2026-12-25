// Looks one title up on the free VideoSkip exchange, only when you open it, by reading the same pages a visitor would.
// The exchange has no search, so: the A-Z page for the title's first letter > the title's page > the chosen file.
(() => {
  const BASE = 'https://videoskip.herokuapp.com/exchange/', KEEP = 6 * 3600e3;
  const un = s => s.replace(/<[^>]+>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const norm = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/^(the|a|an) /, '').trim();
  const brief = {}, mem = globalThis.chrome?.storage?.session || {        // not every browser has short-term storage
    get: async k => ({ [k]: brief[k] }), set: async o => { Object.assign(brief, o); }, clear: async () => { for (const k in brief) delete brief[k]; } };
  async function page(path, keep = KEEP) {
    const k = 'vs:' + path, hit = (await mem.get(k))[k];
    if (hit && Date.now() - hit.t < keep) return hit.h;
    const r = await fetch(BASE + path, { credentials: 'omit' });
    if (!r.ok) throw new Error('The VideoSkip exchange didn’t answer (' + r.status + ').');
    const h = await r.text();
    if (keep) await mem.set({ [k]: { t: Date.now(), h } }).catch(() => mem.clear());
    return h;
  }
  function parseList(h) {
    return [...h.matchAll(/<a[^>]+href="\/exchange\/(videos|series)\/(\d+)\/"[^>]*>([\s\S]*?)<\/a>/g)].map(m => {
      const t = un(m[3]), y = /\s*\((\d{4})\)$/.exec(t);
      return { series: m[1] === 'series', id: m[2], title: t.replace(/\s*\((\d{4}|series)\)$/, ''), year: y ? +y[1] : null };
    });
  }
  function parseEpisodes(h) {
    return parseList(h).filter(x => !x.series).map(x => { const m = /^S(\d+) E(\d+)/i.exec(x.title); return m && { id: x.id, s: +m[1], e: +m[2] }; }).filter(Boolean);
  }
  function parseVideo(h) {
    return [...h.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(m => m[1]).filter(b => /\/exchange\/skip\/\d+\//.test(b)).map(b => {
      const g = re => { const x = re.exec(b); return x ? un(x[1]) : ''; };
      return { id: g(/\/exchange\/skip\/(\d+)\//), by: g(/\/exchange\/user\/[^"]*"[^>]*>([\s\S]*?)<\/a>/), date: g(/<\/a>\s*on ([A-Z][a-z]+\.? \d+, \d{4})/), filters: g(/Filters:\s*<\/strong>([\s\S]*?)<\/p>/), downloads: +g(/(\d+) downloads?/) || 0 };
    });
  }
  const rank = l => l.sort((a, b) => b.filters.split(',').length - a.filters.split(',').length || b.downloads - a.downloads);
  const letters = t => { const f = s => /^[a-z]/i.test(s) ? s[0].toUpperCase() : 'misc', o = [f(t)], m = /^(?:the|a|an) (.+)/i.exec(t); if (m) o.push(f(m[1])); return [...new Set(o)]; };
  // Backup copy that ships with Sidestep, for when the exchange is down or has no file.
  let shelf;
  const library = async () => shelf ??= await (await fetch(chrome.runtime.getURL('library.json'))).json();
  const CAT = { sexual: 'Sexual content', nudity: 'Nudity', language: 'Language', violence: 'Violence', scary: 'Scary', drugs: 'Drugs', other: 'Other' };
  async function local(q) {
    const want = norm(q.title), hits = (await library()).map((x, i) => ({ x, i })).filter(({ x }) => norm(x.t) === want && (q.s ? x.s === q.s && x.e === q.e : !x.s && (!q.year || Math.abs(x.y - q.year) < 2)));
    if (!hits.length) return { found: false };
    const name = x => x.t + (x.s ? ' S' + x.s + ' E' + x.e : ' (' + x.y + ')');
    if (new Set(hits.map(({ x }) => name(x))).size > 1) return { found: false, several: hits.map(({ x }) => ({ year: x.y, title: name(x) })) };
    return { found: true, backup: true, title: name(hits[0].x), files: hits.map(({ x, i }) => ({ id: 'lib' + i, by: x.by, date: '', downloads: 0, filters: [...new Set(x.x.map(g => CAT[g[3]]))].join(', ') + ' (' + x.x.length + (x.x.length === 1 ? ' mark)' : ' marks)') })) };
  }
  // ---- jump scares. Both sites allow looking up a single film; nothing here downloads their lists of times in bulk.
  const WTJ = 'https://wheresthejump.com/', WJS = 'https://www.whenjumpscare.com/';
  const web = async u => { const r = await fetch(u, { credentials: 'omit' }); if (!r.ok) throw new Error('No answer (' + r.status + ').'); return r; };
  const parseIndex = h => [...h.matchAll(/<a[^>]+href="[^"]*\/subtitles\/([\w.%-]+\.srt)"[^>]*>([\s\S]*?)<\/a>/g)].map(m => { const t = un(m[2]), y = /\((\d{4})\)$/.exec(t); return { f: m[1], t: t.replace(/\s*\(\d{4}\)$/, ''), y: y ? +y[1] : null }; });
  async function scares(q) {
    if (q.s) return [];
    const want = norm(q.title), fits = (t, y) => norm(t) === want && (!q.year || !y || Math.abs(y - q.year) < 2), out = [];
    const a = (async () => {
      let { wtj } = await chrome.storage.local.get('wtj');
      if (!wtj || Date.now() - wtj.t > 14 * 86400e3) { wtj = { t: Date.now(), list: parseIndex(await (await web(WTJ + 'jump-scare-subtitle-files/')).text()) }; await chrome.storage.local.set({ wtj }); }
      return wtj.list.filter(x => fits(x.t, x.y)).map(x => ({ id: 'wtj:' + x.f, year: x.y, filters: 'Jump scares', by: 'Where’s The Jump, timed to the Blu-ray', date: '', downloads: 0, scare: true }));
    })();
    const b = (async () => ((await (await web(WJS + 'api/search?query=' + encodeURIComponent(q.title))).json()).results || []).filter(x => x.jumpscare_count > 0 && fits(x.title, x.release_date))
      .map(x => ({ id: 'wjs:' + x.id, year: x.release_date, filters: 'Jump scares (' + x.jumpscare_count + ')', by: 'WhenJumpScare', date: '', downloads: 0, scare: true })))();
    for (const r of await Promise.allSettled([a, b])) if (r.status === 'fulfilled') out.push(...r.value);
    const years = new Set(out.map(x => x.year).filter(Boolean));
    return out.map(x => years.size > 1 ? { ...x, filters: x.filters + ', ' + x.year + ' film' } : x);
  }
  // -> [[seconds, 'Major'|'Minor'], ...]
  async function scareTimes(id) {
    let m, list;
    if ((m = /^wtj:([\w.%-]+\.srt)$/.exec(id))) {
      const t = await (await web(WTJ + 'subtitles/' + m[1])).text(), sec = v => { const p = v.replace(',', '.').split(':'); return p[0] * 3600 + p[1] * 60 + +p[2]; };
      list = [...t.matchAll(/--> (\d+:\d+:\d+[.,]\d+)[^\n]*\n([^\n]*)/g)].map(m => [WTJ_AT(sec, m), /major/i.test(m[2]) ? 'Major' : 'Minor']);
    } else if ((m = /^wjs:(\d+)$/.exec(id))) {
      const link = new URL((await (await web(WJS + 'api/movie/' + m[1])).json()).movieLink); if (link.origin + '/' !== WJS) throw new Error('Unexpected address.');
      const seen = new Set(); list = [];
      for (const x of (await (await web(link.href)).text()).matchAll(/(Minor|Major) jumpscare at (\d+):(\d+):(\d+)/g)) if (!seen.has(x[0])) { seen.add(x[0]); list.push([x[2] * 3600 + x[3] * 60 + +x[4], x[1]]); }
    }
    if (!list?.length) throw new Error('No times found on that page.');
    return JSON.stringify(list.sort((a, b) => a[0] - b[0]));
  }
  const WTJ_AT = (sec, m) => sec(m[1]);      // the line warns for five seconds; the scare is where it ends
  async function lookup(q) {
    const [main, extra] = await Promise.allSettled([filters(q), q.scares ? scares(q) : []]), ex = extra.value || [];
    if (main.status === 'rejected') { if (!ex.length) throw main.reason; return { found: true, title: q.title, files: ex }; }
    const r = main.value;
    if (!ex.length || r.several) return r;
    return r.found ? { ...r, files: [...r.files, ...ex] } : { found: true, title: q.title, files: ex };
  }
  async function filters(q) {
    let r, err;
    try { r = await online(q); } catch (e) { err = e; }
    if (r && (r.several || (r.found && r.files.length))) return r;
    const b = await local(q).catch(() => ({ found: false }));
    if (b.found || b.several) return b;
    if (err) throw err;
    return r;
  }
  async function online(q) {
    const want = norm(q.title); if (!want) return { found: false };
    for (const l of letters(q.title)) {
      const list = parseList(await page('browsevideos/' + l + '/')).filter(x => norm(x.title) === want);
      let v;
      if (q.s) {
        const show = list.find(x => x.series); if (!show) continue;
        v = parseEpisodes(await page('series/' + show.id + '/')).find(x => x.s === q.s && x.e === q.e);
        if (!v) return { found: false };
        v.title = show.title + ' S' + q.s + ' E' + q.e;
      } else {
        const films = list.filter(x => !x.series);
        const same = q.year ? films.filter(x => Math.abs(x.year - q.year) < 2) : films, years = [...new Set(films.map(x => x.year))];
        if (!same.length || (!q.year && years.length > 1)) { if (films.length) return { found: false, several: years.map(y => ({ year: y, title: films[0].title + ' (' + y + ')' })) }; continue; }
        // The exchange sometimes lists one movie twice; look at every copy.
        const files = [];
        for (const x of [...new Map(same.map(x => [x.id, x])).values()].slice(0, 3)) files.push(...parseVideo(await page('videos/' + x.id + '/', 600e3)));
        return { found: true, title: same[0].title + (same[0].year ? ' (' + same[0].year + ')' : ''), files: rank(files) };
      }
      return { found: true, title: v.title, url: BASE + 'videos/' + v.id + '/', files: rank(parseVideo(await page('videos/' + v.id + '/', 600e3))) };
    }
    return { found: false };
  }
  async function file(id) {
    if (/^w(tj|js):/.test(id)) return scareTimes(id);
    const n = /^lib(\d+)$/.exec(id); if (n) return JSON.stringify((await library())[n[1]]);
    if (!/^\d+$/.test(id)) throw new Error('Bad file number.');
    const t = await page('skip/' + id + '/download/', 0);
    if (t.length > 3e6) throw new Error('That file is too big to be a filter.');
    return t;
  }
  globalThis.SidestepExchange = { lookup, file, parseIndex, parseList, parseEpisodes, parseVideo, letters, norm };
  if (typeof module !== 'undefined') module.exports = globalThis.SidestepExchange;
})();
