// Lumen – vorhandenen PDF-Text bearbeiten (ohne Server, alles auf dem Mac).
// Liest den Inhaltsstrom einer Seite, findet jede Glyphe mit Lage, Schrift und Farbe,
// entfernt gewählte Glyphen so, dass alles andere exakt an seinem Platz bleibt,
// und setzt den neuen Text in der Originalschrift (wenn ihre Zeichen reichen) oder einer Ersatzschrift.
import { Font as StdFont, Encodings as StdEnc } from '@pdf-lib/standard-fonts';
import { PDFName, PDFDict, PDFArray, PDFNumber, PDFRef, PDFRawStream, PDFStream, decodePDFRawStream, rgb } from 'pdf-lib';

// ---------- Inhaltsstrom lesen ----------
const WS = new Set([0, 9, 10, 12, 13, 32]);
const DELIM = new Set([40, 41, 60, 62, 91, 93, 123, 125, 47, 37]);
function lesen(b) {
  const ops = []; let args = [], argStart = -1, i = 0; const n = b.length;
  const stack = [];
  const push = (v, s) => { if (stack.length) stack[stack.length - 1].push(v); else { if (argStart < 0) argStart = s; args.push(v); } };
  while (i < n) {
    const c = b[i];
    if (WS.has(c)) { i++; continue; }
    if (c === 37) { while (i < n && b[i] !== 10 && b[i] !== 13) i++; continue; }
    const s = i;
    if (c === 40) { // (literal)
      let tiefe = 1, out = []; i++;
      while (i < n && tiefe) {
        let ch = b[i++];
        if (ch === 92) { const e = b[i++];
          if (e === 110) out.push(10); else if (e === 114) out.push(13); else if (e === 116) out.push(9); else if (e === 98) out.push(8); else if (e === 102) out.push(12);
          else if (e === 13) { if (b[i] === 10) i++; } else if (e === 10) {}
          else if (e >= 48 && e <= 55) { let v = e - 48; for (let k = 0; k < 2 && b[i] >= 48 && b[i] <= 55; k++) v = v * 8 + b[i++] - 48; out.push(v & 255); }
          else out.push(e);
          continue; }
        if (ch === 40) tiefe++; else if (ch === 41) { tiefe--; if (!tiefe) break; }
        out.push(ch);
      }
      push({ s: Uint8Array.from(out) }, s); continue;
    }
    if (c === 60 && b[i + 1] !== 60) { // <hex>
      i++; let h = ''; while (i < n && b[i] !== 62) { if (!WS.has(b[i])) h += String.fromCharCode(b[i]); i++; } i++;
      if (h.length % 2) h += '0'; const u = new Uint8Array(h.length / 2); for (let k = 0; k < u.length; k++) u[k] = parseInt(h.substr(k * 2, 2), 16);
      push({ s: u }, s); continue;
    }
    if (c === 60 || c === 62) { i += 2; push({ d: c === 60 ? '<<' : '>>' }, s); continue; } // Dicts nur überspringen
    if (c === 91) { i++; if (!stack.length && argStart < 0) argStart = s; stack.push([]); continue; }
    if (c === 93) { i++; const a = stack.pop() || []; if (stack.length) stack[stack.length - 1].push(a); else { args.push(a); } continue; }
    if (c === 123 || c === 125) { i++; continue; }
    if (c === 47) { i++; let nm = ''; while (i < n && !WS.has(b[i]) && !DELIM.has(b[i])) nm += String.fromCharCode(b[i++]); push({ n: nm }, s); continue; }
    let t = ''; while (i < n && !WS.has(b[i]) && !DELIM.has(b[i])) t += String.fromCharCode(b[i++]);
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) || /^[+-]?\d*\.?\d*$/.test(t) && t !== '' && /\d/.test(t)) { push(parseFloat(t), s); continue; }
    if (t === 'true' || t === 'false' || t === 'null') { push(t, s); continue; }
    if (stack.length) { stack[stack.length - 1].push(t); continue; }
    // Operator
    ops.push({ op: t, args, s: argStart < 0 ? s : argStart, e: i });
    args = []; argStart = -1;
    if (t === 'ID') { // Inline-Bild: Binärdaten bis EI überspringen
      while (i < n) { if ((WS.has(b[i])) && b[i + 1] === 69 && b[i + 2] === 73 && (i + 3 >= n || WS.has(b[i + 3]))) { i += 3; break; } i++; }
      ops[ops.length - 1].e = i;
    }
  }
  return ops;
}

// ---------- Matrizen ----------
const mul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
const app = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const I = [1, 0, 0, 1, 0, 0];

// ---------- Schriften ----------
const WINANSI = { 128: 0x20AC, 130: 0x201A, 131: 0x0192, 132: 0x201E, 133: 0x2026, 134: 0x2020, 135: 0x2021, 136: 0x02C6, 137: 0x2030, 138: 0x0160, 139: 0x2039, 140: 0x0152, 142: 0x017D, 145: 0x2018, 146: 0x2019, 147: 0x201C, 148: 0x201D, 149: 0x2022, 150: 0x2013, 151: 0x2014, 152: 0x02DC, 153: 0x2122, 154: 0x0161, 155: 0x203A, 156: 0x0153, 158: 0x017E, 159: 0x0178 };
const GLYPH = { space: 32, adieresis: 228, odieresis: 246, udieresis: 252, Adieresis: 196, Odieresis: 214, Udieresis: 220, germandbls: 223, eacute: 233, egrave: 232, ecircumflex: 234, agrave: 224, acircumflex: 226, ccedilla: 231, iacute: 237, igrave: 236, oacute: 243, ograve: 242, uacute: 250, ugrave: 249, quoteright: 0x2019, quoteleft: 0x2018, quotedblleft: 0x201C, quotedblright: 0x201D, quotedblbase: 0x201E, endash: 0x2013, emdash: 0x2014, bullet: 0x2022, ellipsis: 0x2026, Eacute: 201, Egrave: 200, Agrave: 192, hyphen: 45, period: 46, comma: 44, colon: 58, semicolon: 59, exclam: 33, question: 63, parenleft: 40, parenright: 41, slash: 47, zero: 48, one: 49, two: 50, three: 51, four: 52, five: 53, six: 54, seven: 55, eight: 56, nine: 57, quotesingle: 39, quotedbl: 34, ampersand: 38, percent: 37, at: 64, euro: 0x20AC, guillemotleft: 171, guillemotright: 187, degree: 176, section: 167 };
function glyphUni(nm) { if (GLYPH[nm] != null) return String.fromCodePoint(GLYPH[nm]); if (/^[A-Za-z]$/.test(nm)) return nm; const m = /^uni([0-9A-F]{4})$/.exec(nm); if (m) return String.fromCharCode(parseInt(m[1], 16)); return null; }
function utf16(u) { let s = ''; for (let k = 0; k + 1 < u.length; k += 2) s += String.fromCharCode((u[k] << 8) | u[k + 1]); return s; }
function hexBytes(h) { const u = new Uint8Array(h.length / 2); for (let k = 0; k < u.length; k++) u[k] = parseInt(h.substr(k * 2, 2), 16); return u; }
function toUnicodeLesen(text) {
  const map = new Map(); let laenge = 1;
  const cs = /begincodespacerange([\s\S]*?)endcodespacerange/.exec(text); if (cs) { const m = /<([0-9a-fA-F]+)>/.exec(cs[1]); if (m) laenge = m[1].length / 2; }
  for (const blk of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const m of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) { map.set(parseInt(m[1], 16), utf16(hexBytes(m[2]))); laenge = m[1].length / 2; }
  for (const blk of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]*>|\[[^\]]*\])/g)) {
      const lo = parseInt(m[1], 16), hi = parseInt(m[2], 16); laenge = m[1].length / 2;
      if (m[3][0] === '[') { const l = [...m[3].matchAll(/<([0-9a-fA-F]*)>/g)].map(x => utf16(hexBytes(x[1]))); for (let c = lo; c <= hi && c - lo < l.length; c++) map.set(c, l[c - lo]); }
      else { const d = hexBytes(m[3].slice(1, -1)); if (hi - lo > 10000) continue; for (let c = lo; c <= hi; c++) { const dd = d.slice(); dd[dd.length - 1] += c - lo; map.set(c, utf16(dd)); } }
    }
  }
  return { map, laenge };
}
function standardName(base) {
  const n = base.replace(/^[A-Z]{6}\+/, '').replace(/[ ,]/g, '-');
  const fett = /bold/i.test(n), kursiv = /italic|oblique/i.test(n);
  if (/^(Helvetica|Arial)/i.test(n)) return 'Helvetica' + (fett && kursiv ? '-BoldOblique' : fett ? '-Bold' : kursiv ? '-Oblique' : '');
  if (/^Times/i.test(n)) return 'Times-' + (fett && kursiv ? 'BoldItalic' : fett ? 'Bold' : kursiv ? 'Italic' : 'Roman');
  if (/^Courier/i.test(n)) return 'Courier' + (fett && kursiv ? '-BoldOblique' : fett ? '-Bold' : kursiv ? '-Oblique' : '');
  return null;
}
function streamText(ctx, obj) { try { const s = obj instanceof PDFRef ? ctx.lookup(obj) : obj; if (!s) return null; const raw = s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getContents(); return new TextDecoder('latin1').decode(raw); } catch { return null; } }
function num(o) { return o instanceof PDFNumber ? o.asNumber() : (typeof o === 'number' ? o : null); }

function schriftLaden(ctx, dict) {
  const g = k => dict.lookup(PDFName.of(k));
  const sub = String(g('Subtype') || '').replace('/', ''), base = String(g('BaseFont') || '').replace('/', '');
  const f = { base, sub, ok: true, zwei: false, breite: () => null, uni: () => null, code: new Map(), dict };
  const tu = dict.get(PDFName.of('ToUnicode'));
  let tum = null; if (tu) { const t = streamText(ctx, tu); if (t) tum = toUnicodeLesen(t); }
  if (sub === 'Type0') {
    const enc = String(g('Encoding') || '');
    if (!/Identity-[HV]/.test(enc)) f.ok = false; // andere CMaps: nur abdecken
    if (/Identity-V/.test(enc)) f.ok = false;
    f.zwei = true;
    const desc = g('DescendantFonts'); const cid = desc instanceof PDFArray ? ctx.lookup(desc.get(0)) : null;
    let dw = 1000; const w = new Map();
    if (cid instanceof PDFDict) {
      const d = num(cid.lookup(PDFName.of('DW'))); if (d != null) dw = d;
      const W = cid.lookup(PDFName.of('W'));
      if (W instanceof PDFArray) { const a = W.asArray().map(x => ctx.lookup(x) || x); for (let k = 0; k < a.length;) { const c0 = num(a[k]); const nx = a[k + 1]; if (nx instanceof PDFArray) { nx.asArray().forEach((v, j) => w.set(c0 + j, num(ctx.lookup(v) || v))); k += 2; } else { const c1 = num(nx), wv = num(a[k + 2]); if (c1 - c0 < 70000) for (let c = c0; c <= c1; c++) w.set(c, wv); k += 3; } } }
      const fd = cid.lookup(PDFName.of('FontDescriptor')); f.fd = fd instanceof PDFDict ? fd : null;
    }
    f.breite = c => (w.has(c) ? w.get(c) : dw);
    if (tum) { f.uni = c => tum.map.get(c) ?? null; for (const [c, u] of tum.map) if (!f.code.has(u)) f.code.set(u, c); }
  } else if (sub === 'Type1' || sub === 'TrueType' || sub === 'MMType1') {
    const fc = num(g('FirstChar')) ?? 0, W = g('Widths');
    const fd = g('FontDescriptor'); f.fd = fd instanceof PDFDict ? fd : null;
    const mw = f.fd ? num(f.fd.lookup(PDFName.of('MissingWidth'))) ?? 0 : 0;
    if (W instanceof PDFArray) { const a = W.asArray().map(x => num(ctx.lookup(x) || x)); f.breite = c => (c >= fc && c - fc < a.length ? a[c - fc] : mw); }
    // Codierung
    const enc = g('Encoding'); const tab = new Map();
    for (let c = 32; c < 256; c++) tab.set(c, String.fromCodePoint(WINANSI[c] || c));
    if (enc instanceof PDFDict) { const dif = enc.lookup(PDFName.of('Differences')); if (dif instanceof PDFArray) { let c = 0; for (const x of dif.asArray()) { const v = ctx.lookup(x) || x; if (v instanceof PDFNumber) c = v.asNumber(); else { const u = glyphUni(String(v).replace('/', '')); if (u) tab.set(c, u); c++; } } } }
    f.uni = c => (tum && tum.map.has(c) ? tum.map.get(c) : tab.get(c) ?? null);
    for (let c = 0; c < 256; c++) { const u = f.uni(c); if (u && !f.code.has(u)) f.code.set(u, c); }
    if (!(W instanceof PDFArray)) { // eine der 14 Standardschriften ohne Breitenliste: Breiten aus den Adobe-Metriken
      const std = standardName(base);
      if (std) { const m = StdFont.load(std); f.breite = c => { const u = f.uni(c); if (!u) return 0; const e = StdEnc.WinAnsi.canEncodeUnicodeCodePoint(u.codePointAt(0)) ? StdEnc.WinAnsi.encodeUnicodeCodePoint(u.codePointAt(0)) : null; return e ? m.getWidthOfGlyph(e.name) || 0 : 0; }; }
      else f.ok = false; // Vorschübe unbekannt: nur abdecken
    }
  } else f.ok = false; // Type3 u. a.
  f.untergruppe = /^[A-Z]{6}\+/.test(base);
  f.name = base.replace(/^[A-Z]{6}\+/, '');
  const fl = f.fd ? num(f.fd.lookup(PDFName.of('Flags'))) || 0 : 0;
  f.serif = !!(fl & 2) || /times|serif|georgia|garamond|roman|minion|cambria|book/i.test(f.name) && !/sans/i.test(f.name);
  f.mono = !!(fl & 1) || /courier|mono|consol/i.test(f.name);
  f.fett = /bold|black|heavy|semibold|demi/i.test(f.name) || (f.fd && (num(f.fd.lookup(PDFName.of('FontWeight'))) || 0) >= 600);
  f.kursiv = /italic|oblique/i.test(f.name) || !!(fl & 64);
  return f;
}

// ---------- Seite auswerten: jede Glyphe mit Ort, Schrift, Farbe ----------
function seiteBytes(page) {
  const ctx = page.doc.context, c = page.node.Contents();
  const teile = []; const list = c instanceof PDFArray ? c.asArray().map(x => ctx.lookup(x)) : c ? [c] : [];
  for (const s of list) { const raw = s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getContents(); teile.push(raw, Uint8Array.of(10)); }
  const len = teile.reduce((a, b) => a + b.length, 0), out = new Uint8Array(len); let o = 0; for (const t of teile) { out.set(t, o); o += t.length; } return out;
}
function schriftenDerSeite(page) {
  const ctx = page.doc.context; const res = page.node.Resources(); const fonts = {};
  const fd = res && res.lookup(PDFName.of('Font'));
  if (fd instanceof PDFDict) for (const [k, v] of fd.entries()) { const d = ctx.lookup(v); if (d instanceof PDFDict) fonts[k.asString().slice(1)] = schriftLaden(ctx, d); }
  return fonts;
}
function farbe(args) { const a = args.filter(x => typeof x === 'number'); if (a.length === 1) return [a[0], a[0], a[0]]; if (a.length === 3) return a; if (a.length === 4) { const [c, m, y, k] = a; return [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)]; } return null; }

export function auswerten(page, bytes) {
  bytes = bytes || seiteBytes(page);
  const ops = lesen(bytes), fonts = schriftenDerSeite(page);
  const glyphen = [], showOps = [];
  let gs = { ctm: I, fill: [0, 0, 0], fillUnsicher: false, tf: null, tfs: 0, tc: 0, tw: 0, th: 1, tl: 0, ts: 0, tr: 0 }; const stack = [];
  let tm = I, tlm = I, imBT = false, formXObj = 0;
  ops.forEach((o, oi) => {
    const a = o.args;
    switch (o.op) {
      case 'q': stack.push({ ...gs }); break;
      case 'Q': if (stack.length) gs = stack.pop(); break;
      case 'cm': if (a.length === 6) gs.ctm = mul(a, gs.ctm); break;
      case 'g': case 'rg': case 'k': gs.fill = farbe(a) || gs.fill; gs.fillUnsicher = false; break;
      case 'sc': case 'scn': { const f = farbe(a); if (f) { gs.fill = f; gs.fillUnsicher = false; } else gs.fillUnsicher = true; break; }
      case 'cs': gs.fillUnsicher = !/Device(RGB|Gray|CMYK)/.test(a[0]?.n || ''); break;
      case 'BT': imBT = true; tm = tlm = I; break;
      case 'ET': imBT = false; break;
      case 'Tf': gs.tf = a[0]?.n; gs.tfs = a[1]; break;
      case 'Tc': gs.tc = a[0]; break; case 'Tw': gs.tw = a[0]; break; case 'Tz': gs.th = a[0] / 100; break; case 'TL': gs.tl = a[0]; break; case 'Ts': gs.ts = a[0]; break; case 'Tr': gs.tr = a[0]; break;
      case 'Td': tlm = mul([1, 0, 0, 1, a[0], a[1]], tlm); tm = tlm; break;
      case 'TD': gs.tl = -a[1]; tlm = mul([1, 0, 0, 1, a[0], a[1]], tlm); tm = tlm; break;
      case 'Tm': if (a.length === 6) { tlm = a.slice(); tm = tlm; } break;
      case 'T*': tlm = mul([1, 0, 0, 1, 0, -gs.tl], tlm); tm = tlm; break;
      case 'Do': formXObj++; break;
      case "'": case '"': case 'Tj': case 'TJ': {
        if (o.op === '"') { gs.tw = a[0]; gs.tc = a[1]; }
        if (o.op === "'" || o.op === '"') { tlm = mul([1, 0, 0, 1, 0, -gs.tl], tlm); tm = tlm; }
        const f = fonts[gs.tf]; const teile = o.op === 'TJ' ? (Array.isArray(a[0]) ? a[0] : []) : [a[a.length - 1]];
        const so = { oi, op: o.op, font: gs.tf, f, tfs: gs.tfs, th: gs.th, tc: gs.tc, tw: gs.tw, ts: gs.ts, aw: o.op === '"' ? a[0] : null, ac: o.op === '"' ? a[1] : null, elemente: [], sicher: !!(f && f.ok && gs.tfs) };
        teile.forEach((el, ei) => {
          if (typeof el === 'number') { const tx = -el / 1000 * gs.tfs * gs.th; tm = mul([1, 0, 0, 1, tx, 0], tm); so.elemente.push({ zahl: el }); return; }
          if (!el || !el.s) return;
          const b = el.s, codes = [];
          const zwei = f ? f.zwei : false;
          for (let k = 0; k < b.length; k += zwei ? 2 : 1) codes.push({ c: zwei ? (b[k] << 8) | (b[k + 1] || 0) : b[k], n: zwei ? 2 : 1 });
          const ge = [];
          for (const cd of codes) {
            const w0 = f ? (f.breite(cd.c) ?? 0) : 0;
            const tx = (w0 / 1000 * gs.tfs + gs.tc + (cd.n === 1 && cd.c === 32 ? gs.tw : 0)) * gs.th;
            const trm = mul(gs.ctm.length ? tm : tm, gs.ctm); // Textmatrix im Seitenraum
            const p0 = app(trm, 0, gs.ts), p1 = app(trm, tx, gs.ts);
            const hv = app([trm[0], trm[1], trm[2], trm[3], 0, 0], 0, gs.tfs); // Höhe der Schrift im Seitenraum
            const g = { op: showOps.length, el: so.elemente.length, code: cd.c, n: cd.n, tx, x0: p0[0], y0: p0[1], x1: p1[0], y1: p1[1], hx: hv[0], hy: hv[1], h: Math.hypot(hv[0], hv[1]), uni: f ? f.uni(cd.c) : null, font: gs.tf, fill: gs.fill, fillUnsicher: gs.fillUnsicher, unsichtbar: gs.tr === 3 || gs.tr === 7, trm, tfs: gs.tfs, idx: glyphen.length };
            glyphen.push(g); ge.push(g.idx);
            tm = mul([1, 0, 0, 1, tx, 0], tm);
          }
          so.elemente.push({ codes, glyphen: ge });
        });
        showOps.push(so);
        break;
      }
    }
  });
  return { bytes, ops, fonts, glyphen, showOps, formXObj };
}

// Zeilen zu einem Text verbinden; Trennstriche am Zeilenende verschwinden, wenn klein weitergeht
export function trenner(vor, nach) { return /[A-Za-zÀ-ÿ]-$/.test(vor) && /^[a-zß-ÿ]/.test(nach) ? '' : ' '; }
function zeilenText(l) { let t = ''; l.forEach((z, i) => { if (!i) t = z; else { const s = trenner(t, z); t = (s ? t : t.slice(0, -1)) + s + z; } }); return t; }
// ---------- Zeilen und Absätze bilden ----------
export function absaetzeBilden(an) {
  const gl = an.glyphen.filter(g => !g.unsichtbar && g.h > 0 && g.uni !== null);
  // nur waagrechte Schrift (auch gespiegelt)
  const waag = gl.filter(g => Math.abs(g.y1 - g.y0) < 0.01 * Math.max(1, Math.abs(g.x1 - g.x0)) + 0.01);
  // Zeilen: gleiche Grundlinie, nah beieinander
  const sortiert = waag.slice().sort((a, b) => (Math.round(b.y0 * 2) - Math.round(a.y0 * 2)) || a.x0 - b.x0);
  const zeilen = [];
  for (const g of sortiert) {
    let z = null;
    for (let q = zeilen.length - 1, n = 0; q >= 0 && n < 60; q--, n++) { const c = zeilen[q]; if (Math.abs(c.y - g.y0) < g.h * 0.2 && g.x0 - c.x1 < g.h * 1.2 && g.x0 - c.x1 > -g.h * 0.5 && Math.abs(c.h - g.h) < g.h * 0.35) { z = c; break; } }
    if (z) { z.g.push(g); z.x1 = Math.max(z.x1, Math.max(g.x0, g.x1)); z.x0 = Math.min(z.x0, Math.min(g.x0, g.x1)); }
    else zeilen.push({ y: g.y0, h: g.h, x0: Math.min(g.x0, g.x1), x1: Math.max(g.x0, g.x1), g: [g] });
  }
  for (const z of zeilen) {
    z.g.sort((a, b) => a.x0 - b.x0);
    let t = '', last = null;
    for (const g of z.g) { if (last && g.x0 - last.x1 > g.h * 0.12 && !/\s$/.test(t) && !/^\s/.test(g.uni)) t += ' '; t += g.uni; last = g; }
    z.text = t.replace(/\s+/g, ' ').trim();
    const zahl = {}; for (const g of z.g) { const k = g.font + '|' + g.fill.map(v => v.toFixed(3)).join(','); zahl[k] = (zahl[k] || 0) + 1; }
    const k = Object.entries(zahl).sort((a, b) => b[1] - a[1])[0][0]; const vor = z.g.find(g => g.font + '|' + g.fill.map(v => v.toFixed(3)).join(',') === k);
    z.font = vor.font; z.fill = vor.fill; z.trm = vor.trm; z.tfs = vor.tfs; z.gemischt = Object.keys(zahl).length > 1;
  }
  const fid = k => (an.fonts[k] ? an.fonts[k].base : k); // gleiche Schrift unter verschiedenen Namen
  const zl = zeilen.filter(z => z.text).sort((a, b) => b.y - a.y || a.x0 - b.x0);
  // Absätze: gleiche Schrift und Grösse, regelmässiger Abstand, überlappend in x
  const abs = [];
  for (const z of zl) {
    const a = abs.find(a => { const l = a.zeilen[a.zeilen.length - 1]; const d = l.y - z.y; if (d <= 0 || d > z.h * 1.9) return false; if (Math.abs(l.h - z.h) > z.h * 0.1 || fid(l.font) !== fid(z.font)) return false; if (a.zeilen.length > 1 && Math.abs(d - a.abstand) > z.h * 0.2) return false; return z.x0 < a.x1 && z.x1 > a.x0 && Math.abs(z.x0 - a.x0) < z.h * 3; });
    if (a) { a.abstand = a.zeilen.length === 1 ? a.zeilen[0].y - z.y : a.abstand; a.zeilen.push(z); a.x0 = Math.min(a.x0, z.x0); a.x1 = Math.max(a.x1, z.x1); }
    else abs.push({ zeilen: [z], x0: z.x0, x1: z.x1, abstand: z.h * 1.2 });
  }
  for (const a of abs) {
    a.text = zeilenText(a.zeilen.map(z => z.text));
    a.y0 = a.zeilen[a.zeilen.length - 1].y - a.zeilen[0].h * 0.25; a.y1 = a.zeilen[0].y + a.zeilen[0].h * 0.85;
    const z0 = a.zeilen[0]; a.font = z0.font; a.fill = z0.fill; a.h = z0.h; a.trm = z0.trm; a.tfs = z0.tfs;
    const L = a.zeilen.map(z => z.x0), R = a.zeilen.map(z => z.x1), M = a.zeilen.map(z => (z.x0 + z.x1) / 2), sp = v => Math.max(...v) - Math.min(...v), tol = a.h * 0.3;
    a.ausrichtung = a.zeilen.length < 2 ? 'links' : sp(L) < tol && sp(R.slice(0, -1)) < tol && a.zeilen.length > 2 ? 'block' : sp(L) < tol ? 'links' : sp(M) < tol ? 'mitte' : sp(R) < tol ? 'rechts' : 'links';
  }
  return abs;
}

// ---------- Glyphen entfernen, Lage aller anderen bleibt exakt ----------
function hex(codes) { return '<' + codes.map(c => c.c.toString(16).padStart(c.n * 2, '0')).join('') + '>'; }
const zahl = v => (Math.abs(v) < 1e-6 ? '0' : (+v.toFixed(4)).toString());
export function entfernen(an, weg) { // weg: Set von Glyphen-Indizes
  const ersatz = new Map(); let unsicher = 0;
  for (const so of an.showOps) {
    const betroffen = so.elemente.some(e => e.glyphen && e.glyphen.some(i => weg.has(i)));
    if (!betroffen) continue;
    const o = an.ops[so.oi];
    if (!so.sicher) { // Vorschübe unbekannt: ganze Anweisung entfernen, später prüfen
      unsicher++; ersatz.set(so.oi, o.op === "'" || o.op === '"' ? (o.op === '"' ? `${zahl(so.aw)} Tw ${zahl(so.ac)} Tc ` : '') + 'T*' : ''); continue;
    }
    const teile = []; let lauf = [], wegTx = 0;
    const leeren = () => { if (lauf.length) { teile.push(hex(lauf)); lauf = []; } };
    for (const e of so.elemente) {
      if (e.zahl != null) { if (wegTx) { teile.push(zahl(-wegTx * 1000 / (so.tfs * so.th))); wegTx = 0; } leeren(); teile.push(zahl(e.zahl)); continue; }
      e.codes.forEach((cd, k) => {
        const gi = e.glyphen[k];
        if (weg.has(gi)) { leeren(); wegTx += an.glyphen[gi].tx; }
        else { if (wegTx) { teile.push(zahl(-wegTx * 1000 / (so.tfs * so.th))); wegTx = 0; } lauf.push(cd); }
      });
    }
    leeren(); if (wegTx) teile.push(zahl(-wegTx * 1000 / (so.tfs * so.th)));
    const vor = o.op === '"' ? `${zahl(so.aw)} Tw ${zahl(so.ac)} Tc T* ` : o.op === "'" ? 'T* ' : '';
    ersatz.set(so.oi, `${vor}[${teile.join(' ')}] TJ`);
  }
  const b = an.bytes, out = []; let pos = 0; const enc = new TextEncoder();
  const sorted = [...ersatz.keys()].sort((x, y) => x - y);
  for (const oi of sorted) { const o = an.ops[oi]; out.push(b.subarray(pos, o.s), enc.encode(' ' + ersatz.get(oi) + ' ')); pos = o.e; }
  out.push(b.subarray(pos));
  const len = out.reduce((s, t) => s + t.length, 0), r = new Uint8Array(len); let p = 0; for (const t of out) { r.set(t, p); p += t.length; }
  return { bytes: r, unsicher };
}

// ---------- neuen Text messen und setzen ----------
// Prüft, ob die Originalschrift alle Zeichen hat (eingebettete Teilschrift).
export function originalReicht(f, text) {
  if (!f || !f.ok) return false;
  for (const ch of text) { if (ch === ' ') continue; if (!f.code.has(ch)) return false; }
  return true;
}
export function messerOriginal(f) { const sp = f.code.has(' ') ? f.breite(f.code.get(' ')) : 250; return t => { let w = 0; for (const ch of t) w += ch === ' ' ? sp : f.breite(f.code.get(ch)) || 0; return w / 1000; }; }
export function umbrechen(text, breite, mess) { // mess(t) in Einheiten der Schriftgrösse × Grösse
  const absaetze = text.split('\n'), zeilen = [];
  for (const p of absaetze) {
    const w = p.split(/ +/); let z = '';
    for (const wort of w) { const t = z ? z + ' ' + wort : wort; if (mess(t) <= breite || !z) z = t; else { zeilen.push({ t: z, weich: true }); z = wort; } }
    zeilen.push({ t: z, weich: false });
  }
  return zeilen;
}
// Text-Anweisungen mit der Originalschrift (Seitenraum, ohne cm)
export function zeileOriginal(f, fontKey, tfs, trm, x, y, text, fill, wortAbstand) {
  const m = [trm[0], trm[1], trm[2], trm[3], x, y];
  const sp = f.code.has(' ') ? null : 250;
  const teile = []; let lauf = '';
  const nb = f.zwei ? 4 : 2;
  const extra = wortAbstand ? -wortAbstand * 1000 / tfs : 0;
  for (const ch of text) {
    if (ch === ' ' && (sp || extra)) { if (lauf) teile.push('<' + lauf + '>'); lauf = ''; if (sp) teile.push(zahl(-sp + extra)); else { teile.push('<' + f.code.get(' ').toString(16).padStart(nb, '0') + '>'); teile.push(zahl(extra)); } continue; }
    lauf += f.code.get(ch).toString(16).padStart(nb, '0');
  }
  if (lauf) teile.push('<' + lauf + '>');
  return `BT /${fontKey} ${zahl(tfs)} Tf ${fill.map(zahl).join(' ')} rg ${m.map(zahl).join(' ')} Tm [${teile.join(' ')}] TJ ET\n`;
}
export function inhaltSetzen(page, bytes) {
  const ctx = page.doc.context;
  const s = ctx.flateStream(bytes);
  page.node.set(PDFName.of('Contents'), ctx.register(s));
}
export { lesen as _lesen, seiteBytes };

// ---------- Gesamter Ablauf für eine Seite ----------
// edits: [{ absatz, text, ausrichtung? }]; ersatz(f, text) -> Promise<pdf-lib Font> für Zeichen, die die Originalschrift nicht hat
// Jedes Zeichen kommt aus der Originalschrift, wenn sie es enthält; nur fehlende Zeichen aus der Ersatzschrift.
export async function seiteBearbeiten(pdf, index, edits, ersatz, hintergrund) {
  const page = pdf.getPage(index), an = auswerten(page), weg = new Set(), woerter = [], bericht = [];
  const alle = absaetzeBilden(an), links = Math.min(...alle.map(a => a.x0)), rand = Math.max(...alle.map(a => a.x1), ...edits.map(e => e.absatz.x1));
  const seiteRechts = Math.max(rand, page.getSize().width - Math.max(links, 18));
  for (const ed of edits) {
    const a = ed.absatz;
    const neu = ed.text.replace(/[ \t]*\n[ \t]*/g, '\n').replace(/[ \t]+/g, ' ').trim();
    const T = a.zeilen.map(z => z.text);
    let k = 0, pref = '';
    while (k < T.length) {
      let p = T[k];
      if (k) { const s = trenner(pref, T[k]); p = (s ? pref : pref.slice(0, -1)) + s + T[k]; }
      const weiter = k < T.length - 1 ? trenner(T[k], T[k + 1]) : null;
      const ok = weiter === null ? neu === p : weiter === ' ' ? neu.startsWith(p + ' ') : neu.startsWith(p.slice(0, -1)) && neu.length > p.length - 1;
      if (ok) { pref = weiter === '' ? p.slice(0, -1) : p; k++; } else break;
    }
    if (k === T.length && !ed.ausrichtung) continue; // nichts geändert
    if (k === T.length) { k = 0; pref = ''; }
    const rest = k ? neu.slice(pref.length + (trenner(T[k - 1], T[k]) === ' ' ? 1 : 0)) : neu;
    for (const z of a.zeilen.slice(k)) for (const g of z.g) weg.add(g.idx);
    const f = an.fonts[a.font];
    const fehlt = [...new Set([...rest].filter(ch => ch !== ' ' && ch !== '\n' && !(f && f.ok && f.code.has(ch))))].join('');
    const font = fehlt ? await ersatz(f, fehlt) : null;
    const skala = Math.hypot(a.trm[0], a.trm[1]) * a.tfs; // Seiteneinheiten pro em
    const spO = f && f.ok && f.code.has(' ') ? f.breite(f.code.get(' ')) / 1000 : (font ? font.widthOfTextAtSize(' ', 1) : 0.25);
    const mz = ch => (ch === ' ' ? spO : f && f.ok && f.code.has(ch) ? (f.breite(f.code.get(ch)) || 0) / 1000 : font.widthOfTextAtSize(ch, 1));
    const mess = t => { let w = 0; for (const ch of t) w += mz(ch); return w; };
    const einzeilig = a.zeilen.length === 1 && !neu.includes('\n');
    const breite = (einzeilig ? seiteRechts - a.x0 : a.x1 - a.x0) / skala + 0.01;
    const zeilen = umbrechen(rest, breite, mess);
    const ausr = ed.ausrichtung || (einzeilig && Math.abs(a.x1 - rand) < a.h * 0.5 && a.x0 > (links + rand) / 2 ? 'rechts' : a.ausrichtung);
    zeilen.forEach((zl, j) => {
      const alt = a.zeilen[k + j], y = a.zeilen[k].y - j * a.abstand, w = mess(zl.t) * skala;
      let x = alt && ausr === 'links' ? alt.x0 : a.x0, extra = 0;
      if (ausr === 'mitte') x = (a.x0 + a.x1) / 2 - w / 2;
      else if (ausr === 'rechts') x = a.x1 - w;
      else if (ausr === 'block' && zl.weich) { const l = (zl.t.match(/ /g) || []).length; if (l) extra = (a.x1 - a.x0 - w) / l; }
      // Läufe gleicher Schrift bilden, Position jedes Laufs berechnen
      let cx = x, lauf = '', laufOrig = null, lx = x;
      const fertig = () => { if (lauf) woerter.push({ orig: laufOrig, f, font, a, x: lx, y, t: lauf }); lauf = ''; };
      for (const ch of zl.t) {
        if (ch === ' ') { fertig(); cx += spO * skala + extra; lx = cx; continue; }
        const o = !!(f && f.ok && f.code.has(ch));
        if (lauf && o !== laufOrig) { fertig(); lx = cx; }
        if (!lauf) { laufOrig = o; lx = cx; }
        lauf += ch; cx += mz(ch) * skala;
      }
      fertig();
    });
    const zeilenNeu = k + zeilen.length;
    bericht.push({ text: a.text.slice(0, 40), fehlend: fehlt, ersatzName: font ? font.lumenName || font.name : null, zeilenNeu, zeilenAlt: a.zeilen.length, laenger: zeilenNeu > a.zeilen.length, unterKante: a.zeilen[k].y - (zeilen.length - 1) * a.abstand - a.h * 0.25 });
  }
  if (!weg.size) return { bericht, art: 'nichts' };
  const r = entfernen(an, weg);
  // prüfen: alle übrigen Glyphen stehen exakt wie vorher
  const nach = auswerten(page, r.bytes);
  const vorher = an.glyphen.filter(g => !weg.has(g.idx));
  const gleich = !r.unsicher && nach.glyphen.length === vorher.length && vorher.every((g, i) => { const h = nach.glyphen[i]; return h.code === g.code && Math.abs(h.x0 - g.x0) < 0.05 && Math.abs(h.y0 - g.y0) < 0.05; });
  const enc = new TextEncoder();
  let zusatz = '';
  if (!gleich) for (const { absatz: a } of edits) { const bg = hintergrund ? hintergrund(a) : [1, 1, 1]; zusatz += `${bg.map(zahl).join(' ')} rg ${zahl(a.x0 - 1)} ${zahl(a.y0 - 1)} ${zahl(a.x1 - a.x0 + 2)} ${zahl(a.y1 - a.y0 + 2)} re f\n`; }
  for (const w of woerter) if (w.orig) zusatz += zeileOriginal(w.f, w.a.font, w.a.tfs, w.a.trm, w.x, w.y, w.t, w.a.fill, 0);
  inhaltSetzen(page, concat([enc.encode('q\n'), gleich ? r.bytes : an.bytes, enc.encode('\nQ\n' + zusatz)]));
  for (const w of woerter) if (!w.orig) page.drawText(w.font.lumenSani ? w.font.lumenSani(w.t) : w.t, { x: w.x, y: w.y, size: w.a.h, font: w.font, color: rgb(...w.a.fill) });
  return { bericht, art: gleich ? 'entfernt' : 'abgedeckt' };
}
function concat(l) { const n = l.reduce((s, t) => s + t.length, 0), r = new Uint8Array(n); let p = 0; for (const t of l) { r.set(t, p); p += t.length; } return r; }
