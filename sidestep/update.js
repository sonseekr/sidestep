// Updates come from the public project page. On a computer "Update Sidestep" swaps the files and Sidestep restarts itself; on a phone it links the new file.
globalThis.SidestepUpdate = (() => {
  const RAW = 'https://raw.githubusercontent.com/sonseekr/sidestep/main/version.json', GET = 'https://github.com/sonseekr/sidestep/raw/main/downloads/';
  const mine = () => chrome.runtime.getManifest().version, perms = () => chrome.runtime.getManifest().permissions;
  const kind = () => perms().includes('offscreen') ? 'computer' : perms().includes('scripting') ? 'android' : 'orion';
  const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
  const file = () => GET + (kind() === 'orion' ? 'sidestep-orion.zip' : 'sidestep-android.crx');
  // What's the newest version online? Asks at most every six hours.
  async function check(force) {
    const { update } = await chrome.storage.local.get('update');
    if (!force && update && Date.now() - update.at < 6 * 36e5) return update;
    try {
      const r = await fetch(RAW, { cache: 'no-store' }), j = r.ok && await r.json(); if (!j || !/^\d+(\.\d+){1,3}$/.test(j.version)) return update;
      const u = { latest: j.version, notes: (Array.isArray(j.notes) ? j.notes : []).map(n => String(n).slice(0, 200)).slice(0, 8), at: Date.now() };
      await chrome.storage.local.set({ update: u }); return u;
    } catch { return update; }
  }
  // Have the files in the folder already been swapped for a newer version?
  async function onDisk() {
    if (kind() !== 'computer') return null;
    try { const v = (await (await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' })).json()).version; return newer(v, mine()) ? v : null; } catch { return null; }
  }
  return { check, onDisk, newer, mine, kind, file };
})();
if (typeof module !== 'undefined') module.exports = globalThis.SidestepUpdate;
