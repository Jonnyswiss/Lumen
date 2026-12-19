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
  // Sprachassistent: mit einem Hinweis-Satz vorweg (Whisper-«Prompt»), damit «Hey Lumen» als solches erkannt wird. max = höchstens so viele Wörter-Stücke.
  erkennenHinweis: async (pcm, sprache, hinweis, max) => {
    const asr = await laden(), tok = asr.tokenizer, id = t => tok.model.tokens_to_ids.get(t);
    const code = { german: 'de', french: 'fr', italian: 'it', english: 'en' }[sprache || 'german'] || 'de';
    const vorweg = tok.encode(' ' + String(hinweis || '').trim(), { add_special_tokens: false }).slice(-120);
    const r = await asr(pcm, { max_new_tokens: max || 60, decoder_input_ids: [id('<|startofprev|>'), ...vorweg, id('<|startoftranscript|>'), id('<|' + code + '|>'), id('<|transcribe|>'), id('<|notimestamps|>')] });
    let t = String(r.text || '').trim(); const h = String(hinweis || '').trim();
    if (h && t.startsWith(h)) t = t.slice(h.length).trim(); // der Hinweis selbst gehört nicht zum Ergebnis
    return t;
  },
  freigeben: async () => { if (!p) return; const x = p; p = null; try { (await x).dispose(); } catch {} }
};
