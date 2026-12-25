// The listener. Gets sound from the listening window, writes down the words with Whisper on this computer, and keeps only the ones on your lists.
const MODELS = { small: 'onnx-community/whisper-small.en_timestamped', base: 'onnx-community/whisper-base.en_timestamped' };
const HZ = 16000;
// This hidden page has no storage of its own, so the background script reads and writes for it.
const st = { get: () => chrome.runtime.sendMessage({ cmd: 'earsettings' }), set: o => chrome.runtime.sendMessage({ cmd: 'earsave', o }).catch(() => {}) };
let worker = null, loaded = '', job = null;

const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); const p = new Int16Array(a.buffer), f = new Float32Array(p.length); for (let i = 0; i < p.length; i++) f[i] = p[i] / 32768; return f; };
let writing = Promise.resolve();
const save = j => { const rec = { ...j.rec, beat: Date.now() }; return writing = writing.then(() => st.set({ ['h:' + j.key]: rec })); };

function start(model) {
  if (worker && loaded === model) return;
  worker?.terminate(); loaded = model;
  worker = new Worker('ear-worker.js', { type: 'module' });
  worker.onerror = e => fail(e.message || 'The speech engine didn’t start.');
  worker.onmessage = ({ data: m }) => {
    const j = job; if (!j) return;
    if (m.type === 'loading') { j.rec.load = Math.round(100 * m.loaded / Math.max(m.total, SIZE[model])); if (Date.now() - j.rec.beat0 > 700) { j.rec.beat0 = Date.now(); save(j); } }
    if (m.type === 'ready') { j.ready = true; j.rec.state = 'listening'; j.rec.load = 100; save(j); next(j); }
    if (m.type === 'heard') { heard(j, m); }
    if (m.type === 'error') fail(/fetch|network/i.test(m.message) ? 'Couldn’t download the speech model. Check your connection and try again.' : 'The speech engine stopped: ' + m.message);
  };
  worker.postMessage({ type: 'load', model: MODELS[model] });
}
const SIZE = { small: 249e6, base: 77e6 };

function sound(j, t, x) {
  const end = j.t0 + j.n / HZ;
  if (j.n && Math.abs(t - end) > 0.6) cut(j, true);          // a jump: what came before is its own piece
  if (!j.n) j.t0 = t;
  j.parts.push(x); j.n += x.length; j.rec.heardTo = t + x.length / HZ;
  while (j.n > 27 * HZ) cut(j);
}
// Whisper listens in pieces of up to 30 s. Cut in the quietest spot so no word is split.
function cut(j, all) {
  if (!j.n) return;
  const x = new Float32Array(j.n); let i = 0; for (const p of j.parts) { x.set(p, i); i += p.length; }
  let at = x.length;
  if (x.length > 27 * HZ) {
    const step = HZ / 20, wide = HZ / 5; let best = Infinity; at = 27 * HZ;
    for (let a = 17 * HZ; a + wide < 27 * HZ; a += step) { let e = 0; for (let k = a; k < a + wide; k += 4) e += x[k] * x[k]; if (e < best) { best = e; at = a + wide / 2; } }
  } else if (!all) return;
  let e = 0; for (let k = 0; k < at; k += 4) e += x[k] * x[k];
  const t = j.t0;
  if (Math.sqrt(e / (at / 4)) > 0.002 && at > HZ * 0.4) j.queue.push({ t, x: x.slice(0, at) }); else j.queue.push({ t, skip: at / HZ });
  j.parts = at < x.length ? [x.slice(at)] : []; j.n = x.length - at; j.t0 = t + at / HZ;
  next(j);
  if (all && j.n) cut(j, true);
}
function next(j) {
  if (!j.ready || j.busy || j !== job) return;
  const q = j.queue.shift();
  if (!q) { if (j.ended) done(j); return; }
  if (q.skip) { j.rec.upto = q.t + q.skip; return next(j); }
  j.busy = q; j.len = q.x.length / HZ;
  worker.postMessage({ type: 'hear', id: 1, audio: q.x }, [q.x.buffer]);
}
function heard(j, m) {
  const q = j.busy; j.busy = null; if (!q) return;
  let words = m.words.map(([s, e, text]) => ({ s: q.t + s, e: q.t + (e ?? s + 0.4), text }));
  j.delta = SS.earShift(words, j.asr, j.delta);
  words = words.map(w => ({ s: w.s + j.delta, e: w.e + j.delta, text: w.text }));
  for (const h of SS.findHits([{ s: q.t, e: q.t + j.len, words }], j.match)) j.rec.words.push([+h.s.toFixed(2), +h.e.toFixed(2), h.word]);
  j.rec.words.sort((a, b) => a[0] - b[0]);
  j.rec.upto = q.t + j.len; j.rec.speed = +(j.len / m.took).toFixed(1); save(j); next(j);
}
async function done(j) {
  if (j.closed) return; j.closed = true;
  j.rec.state = j.why === 'done' ? 'done' : 'stopped'; if (j.why === 'live') { j.rec.state = 'error'; j.rec.msg = 'Live videos can’t be listened to ahead of time.'; } if (j.why === 'blocked') { j.rec.state = 'error'; j.rec.msg = 'This video doesn’t let Sidestep hear its sound.'; }
  delete j.rec.beat0; await save(j); if (job === j) job = null; chrome.runtime.sendMessage({ cmd: 'earidle' }).catch(() => {});
}
async function fail(msg) {
  const j = job; worker?.terminate(); worker = null; loaded = ''; if (!j) return;
  j.closed = true; j.rec.state = 'error'; j.rec.msg = msg.slice(0, 200); await save(j); job = null;
  chrome.runtime.sendMessage({ cmd: 'earclose' }).catch(() => {}); chrome.runtime.sendMessage({ cmd: 'earidle' }).catch(() => {});
}
setInterval(() => { if (job && !job.closed) save(job); }, 10000);

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'sidestep-ear') return;
  const v = new URL(port.sender.url).searchParams.get('v'), key = 'youtube:' + v;
  const j = job = { key, port, parts: [], n: 0, t0: 0, queue: [], asr: [], delta: 0, rec: { v: 1, state: 'loading', load: 0, words: [], upto: 0, dur: 0, beat0: 0 } };
  const wait = st.get('settings').then(({ settings: s = {} }) => {
    j.match = SS.buildMatcher({ custom: s.custom || [], allow: s.allow || [], groups: Object.fromEntries(Object.keys(SIDESTEP_WORDS).map(k => [k, k !== 'censored'])) }, undefined, 99);
    j.rec.model = MODELS[s.earModel] ? s.earModel : SS.earDefault();
    if (worker && loaded === j.rec.model) { j.ready = true; j.rec.state = 'listening'; } else start(j.rec.model);
    save(j);
  });
  port.onMessage.addListener(m => wait.then(() => {
    if (j.closed) return;
    if (m.type === 'begin') { j.rec.dur = m.dur; chrome.runtime.sendMessage({ cmd: 'earbegan' }).catch(() => {}); save(j); }
    if (m.type === 'asr') j.asr = SS.parseJson3(m.asr).flatMap(c => c.words || []);
    if (m.type === 'sound') sound(j, m.t, bytes(m.pcm));
    if (m.type === 'end') end(j, m.why);
  }));
  port.onDisconnect.addListener(() => wait.then(() => end(j, 'stopped')));
});
function end(j, why) { if (j.ended || j.closed) return; j.ended = true; j.why = why; cut(j, true); next(j); }
