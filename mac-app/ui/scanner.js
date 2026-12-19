// Dokumente scannen (ab 1.96): Kamera (Mac-Kamera oder iPhone als Integrationskamera), Ränder erkennen,
// Ecken nachziehen, gerade rücken, mehrere Seiten, Farbe/Graustufen/Schwarzweiss, Text lokal erkennen
// und daraus ein durchsuchbares PDF machen. Alles bleibt auf dem Gerät.
// Am iPhone kann die App einen eigenen Scanner liefern (faehig.scanner === 'nativ'): dann kommen die Seiten von dort
// und hier geschieht nur noch Filter, Texterkennung (oder deren Ergebnis) und PDF.
import { PDFDocument, StandardFonts } from './pdfwerk.js';
import * as ocr from './ocr.js';

const t = s => (window.t ? window.t(s) : s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

// ---------------- Bildverarbeitung ----------------
// Dokument im Bild finden: helles Blatt auf dunklerem Grund. → [tl, tr, br, bl] in Bildpixeln oder null
export function randFinden(quelle, vw, vh) {
  const W = 200, H = Math.max(40, Math.round(W * vh / vw));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(quelle, 0, 0, W, H);
  return randAusPixeln(g.getImageData(0, 0, W, H).data, W, H, vw / W, vh / H);
}
export function randAusPixeln(px, W, H, sx = 1, sy = 1) {
  const n = W * H, grau = new Float32Array(n);
  for (let i = 0; i < n; i++) grau[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  const weich = unschaerfe(unschaerfe(grau, W, H), W, H);
  // Schwelle nach Otsu
  const hist = new Array(256).fill(0); for (let i = 0; i < n; i++) hist[Math.min(255, weich[i] | 0)]++;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, schwelle = 128;
  for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = n - wB; if (!wF) break; sB += i * hist[i]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; schwelle = i; } }
  const hell = new Uint8Array(n); for (let i = 0; i < n; i++) hell[i] = weich[i] > schwelle ? 1 : 0;
  // Grösste zusammenhängende helle Fläche
  const marke = new Int32Array(n), stapel = new Int32Array(n); let bestId = 0, bestN = 0, id = 0;
  for (let s = 0; s < n; s++) {
    if (!hell[s] || marke[s]) continue; id++; let k = 0, cnt = 0; stapel[k++] = s; marke[s] = id;
    while (k) { const p = stapel[--k]; cnt++; const x = p % W, y = (p / W) | 0;
      if (x > 0 && hell[p - 1] && !marke[p - 1]) { marke[p - 1] = id; stapel[k++] = p - 1; }
      if (x < W - 1 && hell[p + 1] && !marke[p + 1]) { marke[p + 1] = id; stapel[k++] = p + 1; }
      if (y > 0 && hell[p - W] && !marke[p - W]) { marke[p - W] = id; stapel[k++] = p - W; }
      if (y < H - 1 && hell[p + W] && !marke[p + W]) { marke[p + W] = id; stapel[k++] = p + W; } }
    if (cnt > bestN) { bestN = cnt; bestId = id; }
  }
  if (bestN < n * 0.1 || bestN > n * 0.97) return null;
  // Randpunkte der Fläche → konvexe Hülle → Viereck mit grösster Fläche
  const pts = [];
  for (let y = 0; y < H; y++) { let a = -1, b = -1; for (let x = 0; x < W; x++) if (marke[y * W + x] === bestId) { if (a < 0) a = x; b = x; } if (a >= 0) { pts.push([a, y]); if (b !== a) pts.push([b, y]); } }
  let hull = huelle(pts); if (hull.length < 4) return null;
  while (hull.length > 48) hull = hull.filter((_, i) => i % 2 === 0);
  const q = groesstesViereck(hull); if (!q) return null;
  if (flaeche(q) < n * 0.12) return null;
  // Am Bildrand klebend (ganzes Bild hell): kein sicherer Fund
  const amRand = q.filter(([x, y]) => x <= 1 || y <= 1 || x >= W - 2 || y >= H - 2).length;
  if (amRand >= 3) return null;
  return ordnen(q.map(([x, y]) => [(x + 0.5) * sx, (y + 0.5) * sy]));
}
function unschaerfe(a, W, H) {
  const o = new Float32Array(a.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) { s += a[yy * W + xx]; c++; } } o[y * W + x] = s / c; }
  return o;
}
function huelle(p) {
  p = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const kreuz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const u = [], l = [];
  for (const q of p) { while (l.length >= 2 && kreuz(l[l.length - 2], l[l.length - 1], q) <= 0) l.pop(); l.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (u.length >= 2 && kreuz(u[u.length - 2], u[u.length - 1], q) <= 0) u.pop(); u.push(q); }
  u.pop(); l.pop(); return l.concat(u);
}
const dreieck = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
export const flaeche = q => dreieck(q[0], q[1], q[2]) + dreieck(q[0], q[2], q[3]);
function groesstesViereck(h) {
  const n = h.length; let best = 0, q = null;
  for (let i = 0; i < n; i++) for (let k = i + 2; k < n; k++) {
    let bj = -1, bA = 0, bl = -1, bB = 0;
    for (let j = i + 1; j < k; j++) { const a = dreieck(h[i], h[j], h[k]); if (a > bA) { bA = a; bj = j; } }
    for (let l = k + 1; l < n + i; l++) { const a = dreieck(h[k], h[l % n], h[i]); if (a > bB) { bB = a; bl = l % n; } }
    if (bj >= 0 && bl >= 0 && bA + bB > best) { best = bA + bB; q = [h[i], h[bj], h[k], h[bl]]; }
  }
  return q;
}
// Reihenfolge oben links, oben rechts, unten rechts, unten links
export function ordnen(q) {
  const m = [q.reduce((s, p) => s + p[0], 0) / 4, q.reduce((s, p) => s + p[1], 0) / 4];
  const s = q.slice().sort((a, b) => Math.atan2(a[1] - m[1], a[0] - m[0]) - Math.atan2(b[1] - m[1], b[0] - m[0]));
  let start = 0; for (let i = 1; i < 4; i++) if (s[i][0] + s[i][1] < s[start][0] + s[start][1]) start = i;
  return [0, 1, 2, 3].map(i => s[(start + i) % 4]);
}
// Homographie: Zielrechteck (w×h) → Viereck im Quellbild
function homographie(q, w, h) {
  const src = [[0, 0], [w, 0], [w, h], [0, h]], A = [], B = [];
  for (let i = 0; i < 4; i++) { const [x, y] = src[i], [u, v] = q[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v); }
  const m = loesen(A, B); return m ? [...m, 1] : null;
}
function loesen(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null; [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
const abst = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// Viereck aus dem Bild gerade rücken → Canvas
export function entzerren(bild, q, maxSeite = 2400) {
  const sw = bild.width, sh = bild.height;
  let w = Math.max(abst(q[0], q[1]), abst(q[3], q[2])), h = Math.max(abst(q[0], q[3]), abst(q[1], q[2]));
  const f = Math.min(1, maxSeite / Math.max(w, h)); w = Math.max(8, Math.round(w * f)); h = Math.max(8, Math.round(h * f));
  const H = homographie(q, w, h); const out = document.createElement('canvas'); out.width = w; out.height = h;
  if (!H) { out.getContext('2d').drawImage(bild, 0, 0, w, h); return out; }
  const sc = document.createElement('canvas'); sc.width = sw; sc.height = sh;
  const sg = sc.getContext('2d', { willReadFrequently: true }); sg.drawImage(bild, 0, 0);
  const S = sg.getImageData(0, 0, sw, sh).data, og = out.getContext('2d'), O = og.createImageData(w, h), D = O.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const z = H[6] * x + H[7] * y + 1, u = (H[0] * x + H[1] * y + H[2]) / z, v = (H[3] * x + H[4] * y + H[5]) / z;
    const x0 = Math.floor(u), y0 = Math.floor(v), dx = u - x0, dy = v - y0, o = (y * w + x) * 4;
    if (x0 < 0 || y0 < 0 || x0 >= sw - 1 || y0 >= sh - 1) { D[o] = D[o + 1] = D[o + 2] = 255; D[o + 3] = 255; continue; }
    const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
    for (let c = 0; c < 3; c++) D[o + c] = (S[i00 + c] * (1 - dx) + S[i10 + c] * dx) * (1 - dy) + (S[i01 + c] * (1 - dx) + S[i11 + c] * dx) * dy;
    D[o + 3] = 255;
  }
  og.putImageData(O, 0, 0); return out;
}
// Aussehen: 'farbe' (Kontrast angehoben), 'grau', 'sw' (Schwarzweiss, wie kopiert)
export function aussehen(quelle, art) {
  const w = quelle.width, h = quelle.height, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(quelle, 0, 0);
  const img = g.getImageData(0, 0, w, h), d = img.data, n = w * h;
  const pz = (hist, p) => { let s = 0; const ziel = n * p; for (let i = 0; i < 256; i++) { s += hist[i]; if (s >= ziel) return i; } return 255; };
  const L = new Uint8ClampedArray(n); const hist = new Array(256).fill(0);
  for (let i = 0; i < n; i++) { const l = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; L[i] = l; hist[L[i]]++; }
  const lo = pz(hist, 0.02), hi = Math.max(lo + 20, pz(hist, 0.9));
  const str = v => Math.max(0, Math.min(255, (v - lo) * 255 / (hi - lo)));
  if (art === 'farbe') { for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) d[i * 4 + k] = str(d[i * 4 + k]); }
  else if (art === 'grau') { for (let i = 0; i < n; i++) { const v = str(L[i]); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; } }
  else { // örtliche Schwelle (Integralbild), damit Schatten nicht schwarz werden
    const I = new Float64Array((w + 1) * (h + 1)), r = Math.max(8, Math.round(Math.min(w, h) / 40));
    for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += L[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const x1 = Math.max(0, x - r), y1 = Math.max(0, y - r), x2 = Math.min(w, x + r + 1), y2 = Math.min(h, y + r + 1);
      const m = (I[y2 * (w + 1) + x2] - I[y1 * (w + 1) + x2] - I[y2 * (w + 1) + x1] + I[y1 * (w + 1) + x1]) / ((x2 - x1) * (y2 - y1));
      const v = L[y * w + x] < m * 0.88 ? 0 : 255, o = (y * w + x) * 4; d[o] = d[o + 1] = d[o + 2] = v;
    }
  }
  g.putImageData(img, 0, 0); return c;
}
export function drehen(quelle, grad) {
  const c = document.createElement('canvas'), q = grad % 180 !== 0;
  c.width = q ? quelle.height : quelle.width; c.height = q ? quelle.width : quelle.height;
  const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate(grad * Math.PI / 180); g.drawImage(quelle, -quelle.width / 2, -quelle.height / 2); return c;
}
export function verkleinern(quelle, max) {
  const f = Math.min(1, max / Math.max(quelle.width, quelle.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(quelle.width * f)); c.height = Math.max(1, Math.round(quelle.height * f));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(quelle, 0, 0, c.width, c.height); return c;
}
const jpeg = (c, q = 0.85) => c.toDataURL('image/jpeg', q);
const bytesVon = url => { const b = atob(url.split(',')[1]); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
export function bildLaden(url) { return new Promise((ok, nein) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => nein(new Error('Bild nicht lesbar')); i.src = url; }); }

// Durchsuchbares PDF: Seitenbild + unsichtbarer Text an der Stelle der erkannten Wörter
export async function pdfBauen(seiten) {
  const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.setCreator('Lumen'); pdf.setProducer('Lumen'); pdf.setTitle(seiten.titel || 'Scan');
  for (const s of seiten) {
    const img = await pdf.embedJpg(bytesVon(s.jpeg));
    // Breite wie A4 (595 pt), Höhe nach Seitenverhältnis; Ausweise bleiben klein
    const breite = s.klein ? 243 : 595, hoehe = breite * img.height / img.width;
    const p = pdf.addPage([breite, hoehe]); p.drawImage(img, { x: 0, y: 0, width: breite, height: hoehe });
    const f = breite / s.breite;
    for (const w of s.woerter || []) {
      let text = w.t; try { font.encodeText(text); } catch { text = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, ''); if (!text) continue; }
      // Schriftgrösse so, dass das unsichtbare Wort ungefähr die Breite des sichtbaren hat (Markieren und Suchen treffen)
      let gr = Math.max(2, w.h * f * 0.95); const b = font.widthOfTextAtSize(text, gr); if (b > 0) gr = Math.max(2, Math.min(gr * 1.6, gr * (w.w * f) / b));
      try { p.drawText(text, { x: w.x * f, y: hoehe - (w.y + w.h) * f + w.h * f * 0.15, size: gr, font, opacity: 0 }); } catch {}
    }
  }
  return await pdf.save();
}

// ---------------- Oberfläche ----------------
const CSS = `
.scn{position:fixed;inset:0;z-index:80;background:var(--bg);display:grid;grid-template-columns:1fr 340px;grid-template-rows:auto 1fr}
.scn .kopf{grid-column:1/3;display:flex;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid var(--bd);background:var(--card)}
.scn .kopf b{font:600 18px Fraunces,Georgia,serif}.scn .kopf .r{margin-left:auto;display:flex;gap:8px}
.scn .kopf button{padding:5px 12px;font-size:13px}
.scn .cam{position:relative;background:#26241f;overflow:hidden;display:grid;place-items:center;min-height:0}
.scn video,.scn .still{max-width:100%;max-height:100%;display:block}
.scn .ueber{position:absolute;inset:0;pointer-events:none}
.scn .ueber.zieh{pointer-events:auto;cursor:crosshair}
.scn .chips{position:absolute;top:12px;left:14px;right:14px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.scn .chip{background:rgba(0,0,0,.55);color:#fff;border-radius:20px;padding:5px 12px;font-size:12.5px;border:0}
.scn .chip.on{background:#f1c25b;color:#2b2a28;font-weight:800}
.scn select.chip{appearance:none;cursor:pointer}
.scn .unten{position:absolute;bottom:18px;left:0;right:0;display:flex;justify-content:center;align-items:center;gap:22px}
.scn .ausl{width:64px;height:64px;border-radius:50%;border:4px solid #fff;background:rgba(255,255,255,.25);padding:0}
.scn .ausl:hover{background:rgba(255,255,255,.45)}.scn .ausl:focus-visible{outline:3px solid #f1c25b}
.scn .leer{color:#e9e2d4;text-align:center;max-width:380px;line-height:1.6;padding:20px}
.scn .leer button{margin-top:12px}
.scn .seite2{background:var(--card);border-left:1px solid var(--bd);padding:16px 18px;display:flex;flex-direction:column;gap:12px;overflow:auto}
.scn .lbl{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);font-weight:800;margin-bottom:-6px}
.scn .titel{font:600 20px Fraunces,Georgia,serif;border:1px solid transparent;border-radius:8px;padding:3px 6px;margin:-3px -6px;background:transparent;width:calc(100% + 12px)}
.scn .titel:hover,.scn .titel:focus{border-color:var(--bd);background:#fff}
.scn .seiten{display:flex;gap:10px;flex-wrap:wrap}
.scn .sk{width:66px;height:88px;border:1px solid var(--bd);border-radius:6px;background:#fff center/contain no-repeat;position:relative;box-shadow:0 2px 6px rgba(0,0,0,.08);cursor:pointer;padding:0}
.scn .sk span{position:absolute;bottom:-17px;left:0;right:0;text-align:center;font-size:11px;color:var(--mut)}
.scn .sk.plus{border-style:dashed;display:grid;place-items:center;color:var(--acc);font-size:22px;box-shadow:none;background:none}
.scn .seg{display:flex;background:#f3ede2;border-radius:10px;padding:3px}
.scn .seg button{flex:1;border:0;background:none;color:var(--fg);padding:5px 0;border-radius:8px;font-size:12.5px}
.scn .seg button.on{background:#fff;font-weight:800;box-shadow:0 1px 3px rgba(0,0,0,.1)}
.scn .info{background:#f8f4ec;border:1px solid var(--bd);border-radius:10px;padding:9px 11px;font-size:12.5px;color:#5a5446;line-height:1.5}
.scn .ziel{display:flex;flex-direction:column;gap:6px}
.scn .ziel label{display:flex;gap:9px;align-items:center;border:1px solid var(--bd);border-radius:10px;padding:8px 10px;font-size:13.5px;cursor:pointer}
.scn .ziel label.on{border-color:var(--acc);background:#fff8ea}.scn .ziel small{color:var(--mut);display:block;font-size:12px}
.scn .ziel input{accent-color:var(--acc)}
.scn .los{margin-top:auto;padding:10px}
.scn .menu{position:absolute;background:#26304f;color:#fff;border-radius:10px;padding:4px;display:flex;gap:2px;z-index:3}
.scn .menu button{background:none;border:0;color:#fff;font-size:12.5px;padding:5px 9px;border-radius:7px}.scn .menu button:hover{background:#3a4673}
.scn .zustand{position:absolute;inset:0;background:rgba(251,244,232,.92);display:grid;place-items:center;z-index:5;text-align:center;font-size:15px}
.scn .zustand .bal{width:220px;height:6px;border-radius:3px;background:#eadfcd;margin:12px auto 0;overflow:hidden}.scn .zustand .bal i{display:block;height:100%;background:var(--acc);width:0;transition:width .3s}
.scn .hilfe{position:absolute;bottom:96px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.55);color:#fff;border-radius:20px;padding:6px 14px;font-size:13px;white-space:nowrap}
@media (prefers-reduced-motion:reduce){.scn .zustand .bal i{transition:none}}
`;

// opt: { ziele: ['tresor','dokumente'], kategorien: [[id,name]], kat, faehig, api: { pruefen(dataURL)→bad?, kamera()→bool, nativ()?→{seiten:[dataURL], ocr?:[{text,woerter}]} } }
// → Promise<null | { ziel, pdf: Uint8Array, text, vorschau, seiten, titel, kat }>
export function scannen(opt) {
  return new Promise(fertig => {
    if (!document.getElementById('scn-css')) { const st = el('style'); st.id = 'scn-css'; st.textContent = CSS; document.head.appendChild(st); }
    const ziele = opt.ziele && opt.ziele.length ? opt.ziele : ['dokumente'];
    let art = localStorage.getItem('lumen-scan-aussehen') || 'farbe'; if (!['farbe', 'grau', 'sw'].includes(art)) art = 'farbe';
    let ziel = ziele[0], kat = opt.kat || 'sonstiges', auto = localStorage.getItem('lumen-scan-auto') !== '0';
    const seiten = []; // { roh: Canvas (entzerrt), grad }
    let strom = null, takt = null, still = null, ecken = null, stabil = 0, letzte = null, aus = false;
    const heute = new Date().toLocaleDateString(window.LUMEN_LOCALE || 'de-CH');
    const root = el('div', 'scn'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', t('Dokument scannen'));
    root.innerHTML = `<div class="kopf"><b>${t('Dokument scannen')}</b><div class="r"><button class="sec" data-a="datei">${t('Bild oder PDF wählen …')}</button><button class="sec" data-a="zu">${t('Abbrechen')}</button></div></div>
      <div class="cam"><div class="leer">${t('Kamera wird gestartet …')}</div></div>
      <div class="seite2"><input class="titel" aria-label="${t('Name des Dokuments')}" value="${t('Scan vom')} ${heute}">
        <div class="lbl">${t('Seiten')}</div><div class="seiten"></div>
        <div class="lbl">${t('Aussehen')}</div><div class="seg" role="radiogroup"><button data-art="farbe">${t('Farbe')}</button><button data-art="grau">${t('Graustufen')}</button><button data-art="sw">${t('Schwarzweiss')}</button></div>
        <div class="lbl">${t('Text')}</div><div class="info">${t('Lumen erkennt den Text beim Sichern, ganz auf diesem Gerät. So findest du den Brief später über die Suche.')}</div>
        ${ziele.length > 1 ? `<div class="lbl">${t('Ablegen in')}</div><div class="ziel">
          <label data-z="tresor"><input type="radio" name="scnziel" value="tresor"><div>${t('Dateitresor')}<select class="katw" style="display:block;margin-top:4px" aria-label="${t('Kategorie')}"></select><small>${t('verschlüsselt, mit Touch ID geschützt')}</small></div></label>
          <label data-z="dokumente"><input type="radio" name="scnziel" value="dokumente"><div>${t('Dokumente')}<small>${t('als normales PDF in einem Ordner deiner Wahl')}</small></div></label></div>` : ''}
        <button class="los" disabled>${t('Als durchsuchbares PDF sichern')}</button></div>`;
    document.body.appendChild(root);
    const $ = s => root.querySelector(s), cam = $('.cam'), titel = $('.titel'), los = $('.los');
    if (ziele.length > 1) {
      const sel = $('.katw'); for (const [id, name] of opt.kategorien || []) { const o = el('option'); o.value = id; o.textContent = name; sel.appendChild(o); } sel.value = kat;
      sel.addEventListener('change', () => { kat = sel.value; ziel = 'tresor'; zielZeigen(); });
      root.querySelectorAll('.ziel input').forEach(i => i.addEventListener('change', () => { ziel = i.value; zielZeigen(); }));
    }
    const zielZeigen = () => root.querySelectorAll('.ziel label').forEach(l => { const an = l.dataset.z === ziel; l.classList.toggle('on', an); l.querySelector('input').checked = an; });
    zielZeigen();
    const segZeigen = () => root.querySelectorAll('.seg button').forEach(b => { b.classList.toggle('on', b.dataset.art === art); b.setAttribute('aria-checked', b.dataset.art === art); b.setAttribute('role', 'radio'); });
    segZeigen();
    root.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => { art = b.dataset.art; localStorage.setItem('lumen-scan-aussehen', art); segZeigen(); seitenZeigen(); }));
    const vorher = document.activeElement;
    function schliessen(erg) {
      if (aus) return; aus = true; clearInterval(takt); if (strom) strom.getTracks().forEach(x => x.stop());
      document.removeEventListener('keydown', taste, true); root.remove(); try { vorher && vorher.focus(); } catch {} fertig(erg);
    }
    function taste(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (still) liveZeigen(); else if (!seiten.length || confirm(t('Scan verwerfen?'))) schliessen(null); }
      else if ((e.key === ' ' || e.key === 'Enter') && !still && strom && document.activeElement && !/INPUT|SELECT|BUTTON|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); ausloesen(); }
    }
    document.addEventListener('keydown', taste, true);
    $('[data-a="zu"]').addEventListener('click', () => { if (!seiten.length || confirm(t('Scan verwerfen?'))) schliessen(null); });
    $('[data-a="datei"]').addEventListener('click', () => {
      const inp = el('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,application/pdf'; inp.multiple = true;
      inp.onchange = async () => { for (const f of inp.files) await dateiAufnehmen(f); }; inp.click();
    });

    // ---- Seitenliste ----
    function seitenZeigen() {
      const box = $('.seiten'); box.innerHTML = '';
      seiten.forEach((s, i) => {
        const b = el('button', 'sk'); b.setAttribute('aria-label', t('Seite') + ' ' + (i + 1));
        if (!s.klein || s.klein.art !== art || s.klein.grad !== s.grad) { const k = aussehen(verkleinern(drehen(s.roh, s.grad), 200), art); s.klein = { url: jpeg(k, 0.8), art, grad: s.grad }; }
        b.style.backgroundImage = `url(${s.klein.url})`; b.innerHTML = `<span>${i + 1}</span>`;
        b.addEventListener('click', ev => seitenMenu(ev, i)); box.appendChild(b);
      });
      const p = el('button', 'sk plus', '＋'); p.title = t('Weitere Seite'); p.setAttribute('aria-label', t('Weitere Seite'));
      p.addEventListener('click', () => { if (still) liveZeigen(); }); box.appendChild(p);
      los.disabled = !seiten.length;
    }
    function seitenMenu(ev, i) {
      root.querySelectorAll('.menu').forEach(m => m.remove());
      const m = el('div', 'menu'); const r = ev.currentTarget.getBoundingClientRect();
      m.style.left = (r.left - root.getBoundingClientRect().left) + 'px'; m.style.top = (r.bottom + 4) + 'px';
      const knopf = (txt, fn) => { const b = el('button', null, t(txt)); b.addEventListener('click', () => { m.remove(); fn(); }); m.appendChild(b); };
      knopf('Drehen', () => { seiten[i].grad = (seiten[i].grad + 90) % 360; seitenZeigen(); });
      if (i > 0) knopf('Nach vorn', () => { const [s] = seiten.splice(i, 1); seiten.splice(i - 1, 0, s); seitenZeigen(); });
      knopf('Entfernen', () => { seiten.splice(i, 1); seitenZeigen(); });
      root.appendChild(m); setTimeout(() => document.addEventListener('click', function weg(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', weg); } }), 0);
    }
    seitenZeigen();

    // ---- Kamera ----
    async function kameraStarten(geraet) {
      if (strom) strom.getTracks().forEach(x => x.stop());
      try {
        if (opt.api.kamera && !(await opt.api.kamera())) throw new Error('verweigert');
        strom = await navigator.mediaDevices.getUserMedia({ video: { ...(geraet ? { deviceId: { exact: geraet } } : {}), width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false });
      } catch (e) {
        cam.innerHTML = `<div class="leer">${t('Lumen kann die Kamera nicht benutzen. Erlaube sie in den Systemeinstellungen unter Datenschutz › Kamera, oder wähle ein Bild oder PDF.')}<br><button class="sec">${t('Bild oder PDF wählen …')}</button></div>`;
        cam.querySelector('button').addEventListener('click', () => $('[data-a="datei"]').click()); return;
      }
      liveZeigen();
      // Kameras zur Auswahl (z. B. «iPhone von …» als Integrationskamera)
      try {
        const liste = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
        const sel = cam.querySelector('select.kamw'); if (sel && liste.length > 1) {
          sel.innerHTML = ''; const akt = strom.getVideoTracks()[0].getSettings().deviceId;
          for (const d of liste) { const o = el('option'); o.value = d.deviceId; o.textContent = (d.label || t('Kamera')).replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, ''); o.selected = d.deviceId === akt; sel.appendChild(o); }
          sel.hidden = false;
        }
      } catch {}
    }
    function liveZeigen() {
      still = null; ecken = null; stabil = 0; letzte = null;
      if (!strom) { cam.innerHTML = `<div class="leer">${t('Wähle ein Bild oder PDF, oder erlaube die Kamera.')}</div>`; return; }
      cam.innerHTML = `<video autoplay playsinline muted aria-label="${t('Kamerabild')}"></video><canvas class="ueber" aria-hidden="true"></canvas>
        <div class="chips"><span class="chip erk" aria-live="polite">${t('Halte das Blatt ins Bild')}</span><select class="chip kamw" hidden aria-label="${t('Kamera wählen')}"></select>
        <button class="chip autob" style="margin-left:auto" aria-pressed="${auto}">${auto ? t('Auto-Auslöser an') : t('Auto-Auslöser aus')}</button></div>
        <div class="unten"><button class="ausl" aria-label="${t('Aufnehmen')}" title="${t('Aufnehmen (Leertaste)')}"></button></div>`;
      const v = cam.querySelector('video'); v.srcObject = strom;
      cam.querySelector('.ausl').addEventListener('click', ausloesen);
      cam.querySelector('.autob').addEventListener('click', e => { auto = !auto; localStorage.setItem('lumen-scan-auto', auto ? '1' : '0'); e.target.textContent = auto ? t('Auto-Auslöser an') : t('Auto-Auslöser aus'); e.target.setAttribute('aria-pressed', auto); });
      const sel = cam.querySelector('select.kamw'); sel.addEventListener('change', () => kameraStarten(sel.value));
      clearInterval(takt); takt = setInterval(erkennenTakt, 350);
    }
    function erkennenTakt() {
      const v = cam.querySelector('video'), cv = cam.querySelector('canvas.ueber'); if (!v || !cv || !v.videoWidth || still) return;
      const q = randFinden(v, v.videoWidth, v.videoHeight); zeichnen(cv, v, q);
      const chip = cam.querySelector('.erk');
      if (q && letzte && q.every((p, i) => abst(p, letzte[i]) < v.videoWidth * 0.02)) stabil++; else stabil = q ? 1 : 0;
      letzte = q; ecken = q;
      if (chip) { chip.classList.toggle('on', !!q); chip.textContent = q ? (auto && stabil >= 2 ? t('Halte still … scanne') : t('Dokument erkannt')) : t('Halte das Blatt ins Bild'); }
      if (auto && q && stabil >= 5) { stabil = 0; ausloesen(); }
    }
    function zeichnen(cv, quelle, q, griffe) {
      const r = quelle.getBoundingClientRect(), cr = cam.getBoundingClientRect();
      cv.style.left = (r.left - cr.left) + 'px'; cv.style.top = (r.top - cr.top) + 'px'; cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
      const qw = quelle.videoWidth || quelle.naturalWidth || quelle.width, qh = quelle.videoHeight || quelle.naturalHeight || quelle.height;
      cv.width = Math.round(r.width * devicePixelRatio); cv.height = Math.round(r.height * devicePixelRatio);
      const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); if (!q) return;
      const f = cv.width / qw, fy = cv.height / qh; g.beginPath(); q.forEach(([x, y], i) => i ? g.lineTo(x * f, y * fy) : g.moveTo(x * f, y * fy)); g.closePath();
      g.fillStyle = 'rgba(241,194,91,.14)'; g.fill(); g.lineWidth = 3 * devicePixelRatio; g.strokeStyle = '#f1c25b'; g.stroke();
      if (griffe) for (const [x, y] of q) { g.beginPath(); g.arc(x * f, y * fy, 9 * devicePixelRatio, 0, 7); g.fillStyle = '#f1c25b'; g.fill(); g.lineWidth = 3 * devicePixelRatio; g.strokeStyle = '#fff'; g.stroke(); }
    }
    function ausloesen() {
      const v = cam.querySelector('video'); if (!v || !v.videoWidth) return;
      const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
      eckenAnpassen(c, ecken || randFinden(c, c.width, c.height));
    }
    // ---- Ecken von Hand ziehen ----
    function eckenAnpassen(bild, q) {
      clearInterval(takt);
      const w = bild.width, h = bild.height;
      still = bild; let e = q || [[w * 0.06, h * 0.06], [w * 0.94, h * 0.06], [w * 0.94, h * 0.94], [w * 0.06, h * 0.94]];
      cam.innerHTML = `<img class="still" alt="${t('Aufnahme')}"><canvas class="ueber zieh" aria-hidden="true"></canvas>
        <div class="chips"><span class="chip on">${q ? t('Ecken prüfen und bei Bedarf ziehen') : t('Ziehe die Ecken auf die Blattecken')}</span></div>
        <div class="unten"><button class="sec" data-a="neu">${t('Nochmals')}</button><button data-a="ok">${t('Seite übernehmen')}</button></div>`;
      const img = cam.querySelector('img'), cv = cam.querySelector('canvas');
      img.onload = () => zeichnen(cv, img, e, true); img.src = jpeg(verkleinern(bild, 1800), 0.9);
      let zieht = -1;
      const punkt = ev => { const r = img.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * w, (ev.clientY - r.top) / r.height * h]; };
      cv.addEventListener('pointerdown', ev => { const p = punkt(ev); let best = 1e9; e.forEach((c, i) => { const d = abst(c, p); if (d < best) { best = d; zieht = i; } }); if (best > Math.max(w, h) * 0.12) zieht = -1; else cv.setPointerCapture(ev.pointerId); });
      cv.addEventListener('pointermove', ev => { if (zieht < 0) return; const [x, y] = punkt(ev); e[zieht] = [Math.max(0, Math.min(w, x)), Math.max(0, Math.min(h, y))]; zeichnen(cv, img, e, true); });
      cv.addEventListener('pointerup', () => { zieht = -1; });
      cam.querySelector('[data-a="neu"]').addEventListener('click', liveZeigen);
      cam.querySelector('[data-a="ok"]').addEventListener('click', () => { seiten.push({ roh: entzerren(bild, ordnen(e)), grad: 0 }); seitenZeigen(); liveZeigen(); });
      cam.querySelector('[data-a="ok"]').focus();
    }
    // ---- Bilder oder PDF statt Kamera ----
    async function dateiAufnehmen(f) {
      if (f.size > 100 * 1024 * 1024) { alert(t('Die Datei ist zu gross.')); return; }
      const buf = new Uint8Array(await f.arrayBuffer());
      if (buf[0] === 0x25 && buf[1] === 0x50) { // PDF: Seiten als Bilder übernehmen
        const pdfjs = await import('./pdfjs/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = './pdfjs/pdf.worker.min.mjs';
        const d = await pdfjs.getDocument({ data: buf, isEvalSupported: false }).promise;
        for (let n = 1; n <= Math.min(d.numPages, 60); n++) { const p = await d.getPage(n), vp = p.getViewport({ scale: 2 }); const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: g, viewport: vp }).promise; seiten.push({ roh: c, grad: 0 }); }
        seitenZeigen(); return;
      }
      const url = URL.createObjectURL(new Blob([buf], { type: f.type || 'image/jpeg' }));
      try { const i = await bildLaden(url); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); eckenAnpassen(c, randFinden(c, c.width, c.height)); }
      catch { alert(t('Dieses Bild liess sich nicht öffnen.')); } finally { URL.revokeObjectURL(url); }
    }

    // ---- Sichern ----
    los.addEventListener('click', async () => {
      clearInterval(takt);
      const z = el('div', 'zustand', `<div><div class="zt">${t('Seiten werden vorbereitet …')}</div><div class="bal"><i></i></div></div>`); root.appendChild(z);
      const zt = z.querySelector('.zt'), bal = z.querySelector('.bal i');
      try {
        const fertigSeiten = [], texte = [];
        for (let i = 0; i < seiten.length; i++) {
          const c = aussehen(verkleinern(drehen(seiten[i].roh, seiten[i].grad), 2400), art), url = jpeg(c, art === 'sw' ? 0.8 : 0.85);
          zt.textContent = t('Seite wird geprüft …'); bal.style.width = Math.round((i / seiten.length) * 100) + '%';
          if (opt.api.pruefen && await opt.api.pruefen(jpeg(verkleinern(c, 900), 0.85))) { z.remove(); alert(t('Lumen hat diesen Scan nicht übernommen.')); return; }
          zt.textContent = t('Text wird erkannt …') + ' ' + (i + 1) + ' / ' + seiten.length;
          let r = { text: '', woerter: [] }; try { r = await ocr.erkennen(c); } catch (e) { console.warn('Texterkennung', e); }
          texte.push(r.text); fertigSeiten.push({ jpeg: url, breite: c.width, woerter: r.woerter, klein: seiten.length <= 2 && c.width / c.height > 1.45 && c.width / c.height < 1.75 });
        }
        zt.textContent = t('PDF wird erstellt …'); bal.style.width = '100%';
        fertigSeiten.titel = titel.value.trim() || t('Scan');
        const pdf = await pdfBauen(fertigSeiten);
        const vorschau = jpeg(verkleinern(await bildLaden(fertigSeiten[0].jpeg), 360), 0.8);
        schliessen({ ziel, pdf, text: texte.join('\n\n').slice(0, 200000), vorschau, seiten: fertigSeiten.length, titel: fertigSeiten.titel, kat });
      } catch (e) { console.error(e); z.remove(); alert(t('Der Scan konnte nicht gesichert werden.')); }
    });

    // ---- Start: eigener Scanner der App (iPhone) oder Kamera hier ----
    (async () => {
      if (opt.faehig && opt.faehig.scanner === 'nativ' && opt.api.nativ) {
        cam.innerHTML = `<div class="leer">${t('Scanner wird geöffnet …')}</div>`;
        try { const r = await opt.api.nativ(); for (const u of (r && r.seiten) || []) { const i = await bildLaden(u); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); seiten.push({ roh: c, grad: 0 }); } } catch {}
        seitenZeigen(); cam.innerHTML = `<div class="leer">${seiten.length ? t('Fertig gescannt. Prüfe die Seiten rechts.') : t('Nichts gescannt.')}</div>`; return;
      }
      kameraStarten();
    })();
  });
}
