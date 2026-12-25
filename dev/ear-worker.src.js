import { pipeline, env } from '@huggingface/transformers';
const base = new URL('./', self.location.href).href;
env.allowLocalModels = false; env.useWasmCache = false;
env.backends.onnx.wasm.wasmPaths = { mjs: base + 'ort.mjs', wasm: base + 'ort.wasm' };
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(8, Math.max(1, (navigator.hardwareConcurrency || 4) - 2)) : 1;
let asr, queue = Promise.resolve();
self.onmessage = e => { queue = queue.then(() => handle(e.data)).catch(err => self.postMessage({ type: 'error', message: String(err?.message || err) })); };
async function handle(m) {
  if (m.type === 'load') {
    const seen = {};
    asr = await pipeline('automatic-speech-recognition', m.model, { device: 'wasm', dtype: 'q8', progress_callback: p => {
      if (p.status !== 'progress' || !p.total) return;
      seen[p.file] = [p.loaded, p.total]; const v = Object.values(seen);
      self.postMessage({ type: 'loading', loaded: v.reduce((a, x) => a + x[0], 0), total: v.reduce((a, x) => a + x[1], 0) });
    } });
    self.postMessage({ type: 'ready', threads: env.backends.onnx.wasm.numThreads });
  }
  if (m.type === 'hear') {
    const t0 = performance.now(), en = /\.en/.test(asr.model.config._name_or_path || m.model || '');
    const r = await asr(m.audio, { return_timestamps: 'word', ...(en ? {} : { language: 'en', task: 'transcribe' }) });
    self.postMessage({ type: 'heard', id: m.id, took: (performance.now() - t0) / 1000, words: (r.chunks || []).map(c => [c.timestamp[0], c.timestamp[1], c.text.trim()]).filter(w => w[2] && Number.isFinite(w[0])) });
  }
}
