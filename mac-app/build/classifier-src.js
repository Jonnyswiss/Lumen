import * as tf from '@tensorflow/tfjs';
import { load } from 'nsfwjs/core';
import { MobileNetV2Model } from 'nsfwjs/models/mobilenet_v2';
let modelP = null;
const getModel = () => modelP || (modelP = (async () => {
  try { await tf.setBackend('webgl'); } catch { await tf.setBackend('cpu'); }
  await tf.ready(); tf.enableProdMode();
  return load('MobileNetV2', { modelDefinitions: [MobileNetV2Model] });
})());
const SIZE = 224;
const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE;
const ctx = canvas.getContext('2d', { willReadFrequently: true });
let chain = Promise.resolve();
async function run({ id, bytes, type }) {
  try {
    if (/svg/.test(type)) return window.kfc.reply(id, { ok: true, scores: null });
    const bmp = await createImageBitmap(new Blob([bytes], { type }));
    ctx.clearRect(0, 0, SIZE, SIZE); ctx.drawImage(bmp, 0, 0, SIZE, SIZE); bmp.close();
    const preds = await (await getModel()).classify(canvas, 5);
    const p = Object.fromEntries(preds.map(x => [x.className, x.probability]));
    window.kfc.reply(id, { ok: true, scores: { porn: p.Porn || 0, hentai: p.Hentai || 0, sexy: p.Sexy || 0, neutral: p.Neutral || 0, drawing: p.Drawing || 0 } });
  } catch (e) { window.kfc.reply(id, { ok: false, error: String(e && e.message || e) }); }
}
function verdict(sc, strict) {
  const ex = sc.porn + sc.hentai;
  return strict ? (ex >= 0.3 || sc.sexy >= 0.45 || ex + sc.sexy >= 0.6) : (ex >= 0.55 || sc.sexy >= 0.85);
}
async function scoreCanvas() {
  const preds = await (await getModel()).classify(canvas, 5);
  const p = Object.fromEntries(preds.map(x => [x.className, x.probability]));
  return { porn: p.Porn || 0, hentai: p.Hentai || 0, sexy: p.Sexy || 0 };
}
// Video-Datei prüfen: viele Einzelbilder über die ganze Länge verteilt
async function runVideo({ id, video, strict }) {
  const v = document.createElement('video');
  v.muted = true; v.preload = 'auto'; v.src = video;
  try {
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('Format')); setTimeout(() => rej(new Error('Zeit')), 30000); });
    const d = v.duration;
    if (!isFinite(d) || d <= 0) throw new Error('Dauer');
    const n = Math.max(16, Math.min(120, Math.round(d / 15)));
    let bad = 0;
    for (let i = 0; i < n; i++) {
      v.currentTime = d * (i + 0.5) / n;
      await new Promise((res, rej) => { v.onseeked = res; setTimeout(() => rej(new Error('Seek')), 15000); });
      ctx.drawImage(v, 0, 0, SIZE, SIZE);
      if (verdict(await scoreCanvas(), strict)) { bad++; if (bad >= 2) break; }
    }
    window.kfc.reply(id, { ok: true, bad: bad >= (strict ? 1 : 2), badFrames: bad, frames: n });
  } catch (e) {
    window.kfc.reply(id, { ok: false, error: String(e.message || e) });
  } finally { v.removeAttribute('src'); v.load(); }
}
// Zwei Warteschlangen (19.12.): Standbilder laufender Videos kommen vor allen Seitenbildern dran,
// sonst wartet das erste Video auf YouTube hinter Dutzenden Vorschaubildern.
const eilig = [], normal = []; let laeuft = false;
async function abarbeiten() {
  if (laeuft) return; laeuft = true;
  try { for (let job; (job = eilig.shift() || normal.shift());) { await (job.video ? runVideo(job) : run(job)); } } finally { laeuft = false; }
}
window.kfc.onClassify(job => { (job.prio ? eilig : normal).push(job); chain = chain.then(abarbeiten); });
// Gleich beim Start das Modell laden und einmal rechnen lassen: Die erste Rechnung (Grafik-Shader) dauert sonst beim ersten Video Sekunden
getModel().then(m => { ctx.fillStyle = '#888'; ctx.fillRect(0, 0, SIZE, SIZE); return m.classify(canvas, 1); }).catch(() => {});
