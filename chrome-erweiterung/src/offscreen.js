import * as tf from '@tensorflow/tfjs';
import { load } from 'nsfwjs/core';
import { MobileNetV2Model } from 'nsfwjs/models/mobilenet_v2';

let modelPromise = null;
function getModel() {
  if (!modelPromise) {
    modelPromise = (async () => {
      try { await tf.setBackend('webgl'); } catch { await tf.setBackend('cpu'); }
      await tf.ready();
      tf.enableProdMode();
      return load('MobileNetV2', { modelDefinitions: [MobileNetV2Model] });
    })();
  }
  return modelPromise;
}

const SIZE = 224;
const canvas = document.createElement('canvas');
canvas.width = canvas.height = SIZE;
const ctx = canvas.getContext('2d', { willReadFrequently: true });

const cache = new Map();
const MAX_CACHE = 3000;

// Warteschlange: ein Bild nach dem anderen, damit der Browser flüssig bleibt
let chain = Promise.resolve();
function enqueue(fn) {
  const p = chain.then(fn, fn);
  chain = p.catch(() => {});
  return p;
}

async function toBitmap(src, dataUrl) {
  const res = await fetch(dataUrl || src, { credentials: 'include', cache: 'force-cache' });
  if (!res.ok) throw new Error('http ' + res.status);
  const blob = await res.blob();
  if (blob.type.includes('svg')) return null;
  return createImageBitmap(blob);
}

async function scoreOf(src, dataUrl) {
  const bmp = await toBitmap(src, dataUrl);
  if (!bmp) return null;
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.drawImage(bmp, 0, 0, SIZE, SIZE);
  bmp.close && bmp.close();
  const model = await getModel();
  const preds = await model.classify(canvas, 5);
  const p = Object.fromEntries(preds.map(x => [x.className, x.probability]));
  return { porn: p.Porn || 0, hentai: p.Hentai || 0, sexy: p.Sexy || 0, neutral: p.Neutral || 0, drawing: p.Drawing || 0 };
}

async function handleClassify(msg) {
  const key = msg.dataUrl ? null : msg.src;
  if (key && cache.has(key)) return cache.get(key);
  let result;
  try {
    const scores = await enqueue(() => scoreOf(msg.src, msg.dataUrl));
    result = { ok: true, scores };
  } catch (e) {
    result = { ok: false, error: String(e && e.message || e) };
  }
  if (key) {
    cache.set(key, result);
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  }
  return result;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.target !== 'offscreen') return false;
  if (msg.type === 'classify') { handleClassify(msg).then(sendResponse); return true; }
  return false;
});

getModel();
