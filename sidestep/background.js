// Toolbar button: open the panel on a supported page, otherwise open settings.
if (typeof importScripts === 'function') importScripts('sites.js', 'exchange.js', 'update.js');
const BUILT_IN = new Set(Object.values(SIDESTEP_SITES).flatMap(s => s.hosts));
chrome.action?.onClicked?.addListener(async tab => {
  let u; try { u = new URL(tab.url); } catch { /* no address */ }
  if (chrome.scripting && u?.protocol === 'https:' && !BUILT_IN.has(u.hostname)) {
    // Any other site: the browser asks once, then Sidestep runs there from now on.
    const origins = [u.origin + '/*'], had = await askFor(origins);
    if (had === 'no') return;
    await syncSites();
    if (had === 'new') return chrome.tabs.reload(tab.id);
  }
  try { await chrome.tabs.sendMessage(tab.id, { cmd: 'panel' }); } catch { u?.protocol === 'https:' && BUILT_IN.has(u.hostname) ? chrome.tabs.reload(tab.id) : options(); }
});
async function options() { try { await chrome.runtime.openOptionsPage(); } catch { chrome.tabs.create({ url: chrome.runtime.getURL('options.html') }); } }
// The prompt only opens straight from the click, so ask first and work out afterwards whether it was new.
async function askFor(origins) {
  const ok = chrome.permissions.request({ origins }), regs = await chrome.scripting.getRegisteredContentScripts();
  const known = regs.some(r => r.matches.includes(origins[0]));
  return await ok ? known ? 'old' : 'new' : 'no';
}
// Keep Sidestep running on the sites you allowed. The browser forgets these when an extension is updated.
let syncing = Promise.resolve();
const syncSites = () => syncing = syncing.then(async () => {
  const fixed = new Set(chrome.runtime.getManifest().host_permissions.map(h => h.split('/')[2])), { origins = [] } = await chrome.permissions.getAll();
  const matches = origins.filter(o => o.startsWith('https://') && !fixed.has(o.split('/')[2]));
  const ids = (await chrome.scripting.getRegisteredContentScripts()).map(r => r.id);
  if (ids.length) await chrome.scripting.unregisterContentScripts({ ids });
  if (!matches.length) return;
  const cs = chrome.runtime.getManifest().content_scripts, hook = cs[0], main = cs[cs.length - 1];
  await chrome.scripting.registerContentScripts([{ id: 'hook', matches, js: hook.js, runAt: 'document_start', world: 'MAIN', allFrames: true }, { id: 'main', matches, js: main.js, runAt: 'document_start', allFrames: true }]);
}).catch(e => console.warn('Sidestep sites:', e.message));
if (chrome.scripting && chrome.permissions) {
  chrome.runtime.onInstalled.addListener(syncSites);
  chrome.runtime.onStartup.addListener(syncSites);
  chrome.permissions.onRemoved.addListener(syncSites);
}
// Versions 0.10 and 0.11 could sync through GitHub. That's gone, so forget the key and sync data.
chrome.runtime.onInstalled.addListener(() => chrome.storage.local.remove(['cloud', 'cloudState']));
// Updates: on a computer, restart once the files in the folder are newer. Never while a video tab is open, except as the browser starts.
const videoTabs = () => chrome.tabs.query({ url: [...BUILT_IN].map(h => 'https://' + h + '/*') });
async function restart(reopen) { await chrome.storage.local.set({ restarted: { reopen: !!reopen } }); chrome.runtime.reload(); }
async function tick(starting) {
  await SidestepUpdate.check();
  if (!await SidestepUpdate.onDisk() || (await earState()).win) return;
  if (starting || !(await videoTabs()).length) restart();
}
if (chrome.alarms) {
  chrome.alarms.get('update').then(a => a || chrome.alarms.create('update', { periodInMinutes: 10 }));
  chrome.alarms.onAlarm.addListener(() => tick());
  chrome.runtime.onStartup.addListener(() => tick(true));
  chrome.runtime.onInstalled.addListener(async () => {
    const { restarted } = await chrome.storage.local.get('restarted'); if (!restarted) return;
    await chrome.storage.local.remove('restarted');
    for (const t of await videoTabs()) chrome.tabs.reload(t.id);          // open pages still run the old version
    if (restarted.reopen) options();
  });
}
// Listening: a small window plays the video silently while a hidden page writes down the words.
const earState = async () => (await chrome.storage.session.get('ear')).ear || {};
async function closeEar() { const { win } = await earState(); await chrome.storage.session.remove('ear'); if (win) await chrome.windows.remove(win).catch(() => {}); }
async function listen(v, tab) {
  if (!/^[\w-]{11}$/.test(v)) throw new Error('Open a video first.');
  if ((await earState()).win) { await closeEar(); await chrome.offscreen.closeDocument().catch(() => {}); }
  await chrome.offscreen.createDocument({ url: 'ear.html', reasons: ['WORKERS'], justification: 'Writes down the words of a video on this computer.' }).catch(e => { if (!/single offscreen/i.test(e.message)) throw e; });
  // It has to be in front for a moment, or the browser won't start the video. Then your own window comes back.
  const w = await chrome.windows.create({ url: 'https://www.youtube.com/watch?v=' + v + '#sidestep-ear', type: 'popup', width: 480, height: 400, focused: true });
  await chrome.storage.session.set({ ear: { win: w.id, back: tab?.windowId } });
  if (w.tabs?.[0]) await chrome.tabs.update(w.tabs[0].id, { muted: true });
}
chrome.windows?.onRemoved.addListener(async id => { if ((await earState()).win === id) chrome.storage.session.remove('ear'); });
chrome.runtime.onMessage.addListener((m, _s, reply) => {
  if (m.cmd === 'options') options();
  if (m.cmd === 'ping') reply({ ok: true });
  if (m.cmd === 'pull') SidestepUpdate.check();
  if (m.cmd === 'restart') restart(true);
  if (m.cmd === 'canlisten') reply({ ok: !!(chrome.offscreen && chrome.windows) });
  if (m.cmd === 'listen') { listen(m.v, _s.tab).then(() => reply({ ok: true }), e => reply({ ok: false, error: e.message })); return true; }
  if (m.cmd === 'earsettings') { chrome.storage.local.get('settings').then(reply); return true; }
  if (m.cmd === 'earsave') { chrome.storage.local.set(Object.fromEntries(Object.entries(m.o).filter(([k]) => k.startsWith('h:')))).then(() => reply({ ok: true })); return true; }
  if (m.cmd === 'earclose') closeEar();
  if (m.cmd === 'earbegan') earState().then(e => e.back && chrome.windows.update(e.back, { focused: true })).catch(() => {});
  if (m.cmd === 'earidle') chrome.offscreen?.closeDocument().catch(() => {});
  const job = m.cmd === 'lookup' ? SidestepExchange.lookup(m.q) : m.cmd === 'skipfile' ? SidestepExchange.file(m.id) : null;
  if (job) { job.then(r => reply({ ok: true, r }), e => reply({ ok: false, error: e.message })); return true; }
});
