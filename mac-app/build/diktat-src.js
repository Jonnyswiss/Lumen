// Diktieren: Whisper (transformers.js) läuft in der Lumen-Seite selbst, nur mit eingebauten Dateien aus ui/diktat/.
import { pipeline, env } from '@huggingface/transformers';
env.allowRemoteModels = false; env.allowLocalModels = true; env.useBrowserCache = false;
env.localModelPath = new URL('diktat/', location.href).href;
env.backends.onnx.wasm.wasmPaths = new URL('diktat/ort/', location.href).href;
env.backends.onnx.wasm.numThreads = 1;
let p = null;
const laden = () => p || (p = pipeline('automatic-speech-recognition', 'whisper-base', { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, device: 'wasm' }).catch(e => { p = null; throw e; }));
window.lumenWhisper = {
  laden,
  erkennen: async (pcm, sprache) => { const asr = await laden(); const r = await asr(pcm, { language: sprache || 'german', task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 }); return String(r.text || '').trim(); },
  freigeben: async () => { if (!p) return; const x = p; p = null; try { (await x).dispose(); } catch {} }
};
