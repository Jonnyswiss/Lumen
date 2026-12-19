// Diktieren: Whisper-Modell (onnx-community/whisper-base, Apache-2.0/MIT) und ONNX-Laufzeit in ui/diktat/ legen.
// Wird beim Bauen geholt (nicht im Git), fest auf eine Version und Prüfsummen gebunden. Die App lädt nie etwas nach.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
export async function diktatVorbereiten(APP) {
  const ZIEL = path.join(APP, 'ui', 'diktat'), REV = '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c';
  const DATEIEN = {
    'config.json': 'f4d0608f7d918166da7edb3e188de5ef1bfe70d9802e785d271fd88111e9cf4b',
    'generation_config.json': '61070cf8de25b1e9256e8e102ded49d8d24a8369ed36ef84fdf21549e68125a0',
    'preprocessor_config.json': 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d',
    'tokenizer.json': '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566',
    'tokenizer_config.json': '2e036e4dbacfdeb7242c7d4ec4149f4a16e86026048f94d1637e3a8ee9c6a573',
    'onnx/encoder_model_quantized.onnx': '5862993336bf33acd23736071aae2b32261d3b1b2f37780194460d4ef974dd46',
    'onnx/decoder_model_merged_quantized.onnx': 'fa3ef9902734ce5ae6f9ef2bdb2ba9a6c4b5785b09f4f420ce036573dc9d090b'
  };
  const hash = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  for (const [name, soll] of Object.entries(DATEIEN)) {
    const f = path.join(ZIEL, 'whisper-base', name);
    if (fs.existsSync(f) && hash(f) === soll) continue;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    let ok = false;
    for (let v = 1; v <= 4 && !ok; v++) {
      try {
        const r = await fetch(`https://huggingface.co/onnx-community/whisper-base/resolve/${REV}/${name}`);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const b = Buffer.from(await r.arrayBuffer());
        if (crypto.createHash('sha256').update(b).digest('hex') !== soll) throw new Error('Prüfsumme stimmt nicht');
        fs.writeFileSync(f, b); ok = true;
      } catch (e) { console.warn('Diktat-Modell', name, 'Versuch', v, e.message); await new Promise(r => setTimeout(r, 2000 * v)); }
    }
    if (!ok) throw new Error('Diktat-Modell konnte nicht geholt werden: ' + name);
  }
  const ort = path.join(APP, 'node_modules', 'onnxruntime-web', 'dist');
  fs.mkdirSync(path.join(ZIEL, 'ort'), { recursive: true });
  for (const n of ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']) fs.copyFileSync(path.join(ort, n), path.join(ZIEL, 'ort', n));
}
