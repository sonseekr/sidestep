const S = SS, st = chrome.storage.local, $ = id => document.getElementById(id);
let settings, mt;
const say = m => { $('msg').textContent = m; clearTimeout(mt); mt = setTimeout(() => $('msg').textContent = '', 3500); };
const set = async o => { settings = { ...settings, ...(await st.get('settings')).settings, ...o }; await st.set({ settings }); };
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const check = (on, label, sub, fn) => { const i = el('input', { type: 'checkbox', checked: on, onchange: () => fn(i.checked) }); const s = el('span', {}, label); if (sub) s.append(el('span', { className: 'words' }, sub)); return el('label', { className: 'c' }, i, s); };
const lines = v => v.split('\n').map(x => x.trim()).filter(Boolean);

function groups() {
  $('groups').replaceChildren(...Object.entries(SIDESTEP_WORDS).map(([k, g]) =>
    check(settings.groups[k] ?? g.on, g.label, g.words.join(', ') + (g.skip ? '. Still plays: ' + g.skip.join(', ') : ''), v => set({ groups: { ...settings.groups, [k]: v } }))));
}
const filters = async () => Object.entries(await st.get(null)).filter(([k]) => k.startsWith('f:')).map(([, f]) => f).sort((a, b) => (b.updated || 0) - (a.updated || 0));
async function lib() {
  const fs = await filters();
  $('exp').disabled = !fs.length;
  $('lib').replaceChildren(...(fs.length ? fs.map(f => {
    const n = f.segs.length, del = el('button', { onclick: async () => {
      if (del.dataset.sure) { await st.remove(['f:' + f.key, 'shift:' + f.key]); return lib(); }
      del.dataset.sure = 1; del.textContent = 'Delete for good?'; setTimeout(() => { del.textContent = 'Delete'; delete del.dataset.sure; }, 3000);
    } }, 'Delete');
    return el('div', { className: 'item' }, el('div', {}, f.url ? el('a', { href: f.url, target: '_blank' }, f.title) : f.title,
      el('small', {}, `${f.key.startsWith('web:') ? f.key.slice(4).split('/')[0] : SIDESTEP_SITES[f.key.split(':')[0]]?.name}, ${n} mark${n === 1 ? '' : 's'}${f.src ? ', includes marks from ' + f.src : ''}`)),
      el('button', { onclick: async () => { await navigator.clipboard.writeText(S.toCode([S.clean(f)])); say('Share code copied.'); } }, 'Copy code'), del);
  }) : [el('p', {}, 'Nothing marked yet.')]));
}
// A backup is a normal filter file with settings and listening results added. Only known settings of the right kind are taken from it.
const HERE = ['enabled', 'fabY', 'earModel'];
function extras(text) {
  let j; try { j = JSON.parse(text); } catch { return null; }
  if (!j?.backup) return null;
  const put = {}, set = { ...settings }, kind = v => Array.isArray(v) ? 'list' : typeof v;
  for (const [k, v] of Object.entries(j.backup.settings || {})) if (!HERE.includes(k) && k in S.DEFAULTS && kind(v) === kind(S.DEFAULTS[k]))
    set[k] = kind(v) === 'list' ? v.map(String).slice(0, 2000) : kind(v) === 'object' ? Object.fromEntries(Object.entries(v).filter(([, on]) => typeof on === 'boolean')) : v;
  put.settings = settings = set;
  for (const [k, r] of Object.entries(j.backup.heard || {})) if (/^youtube:[\w-]{11}$/.test(k) && Array.isArray(r?.words))
    put['h:' + k] = { v: 1, state: 'done', dur: +r.dur || 0, upto: +r.upto || 0, words: r.words.filter(w => Array.isArray(w) && isFinite(w[0]) && isFinite(w[1])).map(w => [+w[0], +w[1], String(w[2]).slice(0, 60)]) };
  return { put };
}
async function backup() {
  const all = await st.get(null), o = JSON.parse(S.pack((await filters()).map(S.clean).filter(Boolean)));
  o.backup = { settings: Object.fromEntries(Object.entries(settings).filter(([k]) => !HERE.includes(k))), heard: {} };
  for (const [k, r] of Object.entries(all)) if (k.startsWith('h:') && r?.state === 'done') o.backup.heard[k.slice(2)] = { words: r.words, dur: r.dur, upto: r.upto };
  const name = 'sidestep-backup.json', text = JSON.stringify(o), file = new File([text], name, { type: 'application/json' });
  // On phones and tablets the share sheet offers iCloud Drive and other places. Elsewhere it's a download.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = el('a', { href: URL.createObjectURL(file), download: name }); a.click(); say('Backup saved to your downloads.');
}
async function imp(text) {
  try {
    if (/-*>\s*\d/.test(text)) throw new Error('That looks like a community filter. Open the movie first, then add it from the Sidestep panel.');
    const list = S.unpack(text), more = extras(text); if (!list.length && !more) throw new Error('No usable filters in there.');
    for (const f of list) { const k = 'f:' + f.key, mine = (await st.get(k))[k]; await st.set({ [k]: { ...S.merge(mine, f), updated: Date.now() } }); }
    if (more) { await st.set(more.put); say('Backup opened.'); lib(); return true; }
    say(`Imported ${list.length} video${list.length === 1 ? '' : 's'}.`); lib(); return true;
  } catch (e) { say(e.message); }
}
$('exp').onclick = async () => { const a = el('a', { href: URL.createObjectURL(new Blob([S.pack((await filters()).map(S.clean).filter(Boolean))], { type: 'application/json' })), download: 'sidestep-filters.json' }); a.click(); };
$('bakSave').onclick = backup; $('bakOpen').onclick = () => $('file').click();
$('impf').onclick = () => $('file').click();
$('file').onchange = async e => { const f = e.target.files[0]; if (f) await imp(await f.text()); e.target.value = ''; };
$('impc').onclick = async () => { if (await imp($('code').value)) $('code').value = ''; };
async function extra() {
  if (!chrome.scripting || !chrome.permissions?.getAll) { $('elsewhere').hidden = true; return; }
  const fixed = new Set(chrome.runtime.getManifest().host_permissions.map(h => h.split('/')[2])), { origins = [] } = await chrome.permissions.getAll();
  $('extra').replaceChildren(...origins.filter(o => !fixed.has(o.split('/')[2])).map(o => el('div', { className: 'item' }, el('div', {}, o.replace(/^https:\/\/|\/\*$/g, '')),
    el('button', { onclick: async () => { await chrome.permissions.remove({ origins: [o] }); extra(); } }, 'Stop using here'))));
}
// Shows whether a newer version is out and how to get it on this device.
async function updates(force) {
  const U = SidestepUpdate, got = await U.onDisk(), u = await U.check(force), kind = U.kind(), later = u && U.newer(u.latest, U.mine());
  $('ver').textContent = 'Version ' + U.mine() + '.'; $('upd').hidden = !got && !later; if (!got && !later) return u;
  const next = got || u.latest;
  $('updHead').textContent = got ? 'Version ' + next + ' is ready' : 'Version ' + next + ' is out';
  $('updNotes').replaceChildren(...(u?.latest === next ? u.notes : []).map(n => { const li = document.createElement('li'); li.textContent = n; return li; }));
  $('updHow').textContent = got ? 'The new files are in place. Restarting Sidestep also reloads your open video tabs.'
    : kind === 'computer' ? 'It installs the next time you sign in to Windows, if you’ve turned updates on. To turn them on or get it now, double-click “Update Sidestep” in your Sidestep folder.'
    : 'First save a private backup below, in case installing it clears your marks. Then download it and install it from the browser’s extensions page.';
  $('updGo').hidden = !got && kind === 'computer'; $('updGo').textContent = got ? 'Restart Sidestep' : 'Download it';
  $('updGo').onclick = () => got ? chrome.runtime.sendMessage({ cmd: 'restart' }) : window.open(U.file(), '_blank');
  return u;
}
$('updCheck').onclick = async () => { say('Checking…'); const u = await updates(true); say(!u || Date.now() - u.at > 60000 ? 'Couldn’t reach the update page. Try again later.' : $('upd').hidden ? 'You have the newest version.' : 'There’s a newer version.'); };
function show() {
  groups(); lib();
  $('cats').replaceChildren(...Object.entries(S.CATS).map(([k, v]) => check(settings.cats[k] !== false, v, '', on => set({ cats: { ...settings.cats, [k]: on } }))));
  for (const k of ['custom', 'allow']) if (document.activeElement !== $(k)) $(k).value = settings[k].join('\n');
  for (const k of ['pad', 'hintAct', 'back']) if (document.activeElement !== $(k)) $(k).value = settings[k];
  for (const k of ['lookup', 'autoload', 'scares', 'warn', 'hints', 'line']) $(k).checked = settings[k];
}
(async () => {
  $('built').textContent = 'Built in: ' + Object.entries(SIDESTEP_SITES).filter(([k]) => k !== 'web').map(([, s]) => s.name).join(', ') + '.'; extra();
  settings = { ...S.DEFAULTS, ...(await st.get('settings')).settings };
  show(); updates(); st.remove(['cloud', 'cloudState']);
  for (const k of ['custom', 'allow']) { $(k).onchange = () => set({ [k]: lines($(k).value) }); }
  $('pad').onchange = () => set({ pad: Math.min(2, Math.max(0, +$('pad').value || 0)) });
  $('listen').hidden = !chrome.offscreen; $('earModel').value = settings.earModel || S.earDefault(); $('earModel').onchange = () => set({ earModel: $('earModel').value });
  $('hintAct').onchange = () => set({ hintAct: $('hintAct').value });
  $('back').onchange = () => set({ back: Math.min(60, Math.max(0, +$('back').value || 0)) });
  for (const k of ['lookup', 'autoload', 'scares', 'warn', 'hints']) { $(k).onchange = () => set({ [k]: $(k).checked }); }
  $('line').onchange = () => set({ line: $('line').checked });
  st.onChanged.addListener(c => { if (c.settings) { settings = { ...S.DEFAULTS, ...c.settings.newValue }; if (!document.hasFocus() || !document.activeElement?.closest('#groups,#cats')) show(); } if (Object.keys(c).some(k => k.startsWith('f:'))) lib(); });
})();
