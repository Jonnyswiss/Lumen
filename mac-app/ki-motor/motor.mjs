// KI-Hilfe von Lumen: läuft als eigener Prozess (Electron utilityProcess), damit die App flüssig bleibt
// und der Speicher des Modells nach Gebrauch wieder frei wird. Alles bleibt auf dem Mac: llama.cpp mit Metal (Apple-Chip).
// Nachrichten von main.js: laden, vorwaermen, frage, stopp, entladen. Antworten: geladen, stueck, fertig, fehler.
import { getLlama, LlamaChatSession } from 'node-llama-cpp';

const port = process.parentPort;
let llama = null, model = null, ctx = null, seq = null, geladenPfad = '', kette = Promise.resolve();
const laufend = new Map();
const senden = m => { try { port.postMessage(m); } catch {} };

async function laden(pfad, kontext) {
  if (model && geladenPfad === pfad) return;
  await entladen();
  if (!llama) llama = await getLlama({ build: 'never', gpu: 'auto', logLevel: 'error' });
  model = await llama.loadModel({ modelPath: pfad, gpuLayers: 'auto' });
  ctx = await model.createContext({ contextSize: { max: kontext || 8192 }, sequences: 1, flashAttention: true });
  // Eine Sequenz bleibt bestehen: llama.cpp behält so den schon gerechneten Anfang (Anweisungen, bisheriges Gespräch)
  // und rechnet bei der nächsten Frage nur das Neue. Das macht vor allem die erste Antwort viel schneller.
  seq = ctx.getSequence();
  geladenPfad = pfad;
}
async function entladen() {
  try { if (seq) seq.dispose(); } catch {}
  try { if (ctx) await ctx.dispose(); } catch {}
  try { if (model) await model.dispose(); } catch {}
  seq = null; ctx = null; model = null; geladenPfad = '';
}

const verlaufAus = (system, verlauf) => {
  const v = [{ type: 'system', text: String(system || '') }];
  for (const x of verlauf || []) v.push(x.rolle === 'ki' ? { type: 'model', response: [String(x.text || '')] } : { type: 'user', text: String(x.text || '') });
  return v;
};

// Modell laden und die Anweisungen schon vorausrechnen, während die Person noch tippt
async function vorwaermen(m) {
  await laden(m.pfad, m.kontext);
  const s = new LlamaChatSession({ contextSequence: seq, autoDisposeSequence: false });
  try { s.setChatHistory(verlaufAus(m.system, [])); await s.preloadPrompt(''); } finally { try { s.dispose({ disposeSequence: false }); } catch {} }
}

async function frage(m) {
  const ac = new AbortController(); laufend.set(m.id, ac);
  let s = null;
  try {
    await laden(m.pfad, m.kontext);
    s = new LlamaChatSession({ contextSequence: seq, autoDisposeSequence: false });
    s.setChatHistory(verlaufAus(m.system, m.verlauf));
    let n = 0;
    await s.prompt(String(m.frage || ''), {
      signal: ac.signal, stopOnAbortSignal: true, maxTokens: m.max || 1200, temperature: m.temp ?? 0.6, topP: 0.9, minP: 0.05,
      repeatPenalty: { penalty: 1.08 }, budgets: { thoughtTokens: 0 },
      onTextChunk: t => { n++; senden({ typ: 'stueck', id: m.id, text: t }); }
    });
    senden({ typ: 'fertig', id: m.id, abgebrochen: ac.signal.aborted, stuecke: n });
  } catch (e) {
    senden({ typ: 'fehler', id: m.id, fehler: String((e && e.message) || e).slice(0, 300) });
  } finally {
    laufend.delete(m.id);
    try { if (s) s.dispose({ disposeSequence: false }); } catch {}
  }
}

port.on('message', e => {
  const m = e.data || {};
  if (m.typ === 'stopp') { const a = laufend.get(m.id); if (a) a.abort(); return; }
  if (m.typ === 'laden') { kette = kette.then(() => laden(m.pfad, m.kontext).then(() => senden({ typ: 'geladen', ok: true, gpu: llama && llama.gpu })).catch(err => senden({ typ: 'geladen', ok: false, fehler: String((err && err.message) || err).slice(0, 300) }))); return; }
  if (m.typ === 'vorwaermen') { kette = kette.then(() => vorwaermen(m)).catch(() => {}); return; }
  if (m.typ === 'frage') { kette = kette.then(() => frage(m)); return; }
  if (m.typ === 'entladen') { kette = kette.then(entladen).then(() => senden({ typ: 'entladen' })); }
});
senden({ typ: 'bereit' });
