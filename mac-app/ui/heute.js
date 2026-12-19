// Seite «Heute»: Kirchenjahr, Heilige des Tages, Lesungen und Evangelium (alles offline)
(async function () {
  const $ = id => document.getElementById(id);
  let ar = 'katholisch';
  try { const api = window.lumen && window.lumen.look ? window.lumen : window.lumenLook; const l = api && await api.look('get'); if (l && ['christlich', 'ohne'].includes(l.ausrichtung)) ar = l.ausrichtung; } catch {}
  document.addEventListener('lumen-ausrichtung', e => { if (e.detail !== ar) location.reload(); });
  const p = new URLSearchParams(location.search), d = p.get('d') ? new Date(p.get('d') + 'T12:00') : new Date();
  const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  $('datum').textContent = d.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (ar === 'ohne') return gedanke(d);
  if (ar === 'christlich') { document.title = 'Lumen – Bibellese'; $('note').textContent = 'Bibeltexte: Allioli-Übersetzung (gemeinfrei), eingebaut und offline. Die Abschnitte folgen einer verbreiteten Leseordnung, so liest du in drei Jahren durch die ganze Bibel.'; }
  if (window.lumenKirchenjahr) {
    const kj = window.lumenJahr ? lumenJahr(d, ar) : lumenKirchenjahr(d), C = { w: '#fff', r: '#c0493a', g: '#5f9b4f', v: '#7b4f9e', ro: '#e7a3b8', s: '#222' };
    $('titel').textContent = kj.fest && kj.fest !== 'Sonntag' ? kj.fest : kj.zeit;
    if (ar === 'christlich' && !(kj.fest && kj.fest !== 'Sonntag')) $('titel').textContent = 'Bibellese für heute';
    const i = document.createElement('i'); i.style.background = C[kj.farbCode] || '#fff';
    const parts = ar === 'katholisch' ? [kj.zeit, 'Farbe: ' + kj.farbe] : [kj.zeit]; if (kj.fasten) parts.push(kj.fasten); if (kj.extra) parts.push(kj.extra);
    const tr = window.t || (x => x);
    $('kj').append(i, parts.map(x => /^Farbe: /.test(x) ? tr('Farbe:') + ' ' + tr(x.slice(7)) : tr(x)).join(' · '));
  }
  const h = (window.LUMEN_HEILIGE || {})[(d.getMonth() + 1) + '-' + d.getDate()];
  if (h && ar === 'katholisch') { $('heilig').style.display = ''; $('hName').textContent = h[0]; $('hText').textContent = h[1]; }

  const L = (window.LUMEN_LESUNGEN || {})[iso], box = $('lesungen');
  const NAMES = ar === 'katholisch' ? { l1: 'Erste Lesung', ps: 'Antwortpsalm', l2: 'Zweite Lesung', ev: 'Evangelium' } : { l1: 'Lesung', ps: 'Psalm', l2: 'Zweite Lesung', ev: 'Evangelium' };
  if (!L) {
    box.innerHTML = '<div class="les"><div class="label">Lesungen</div><p class="leer">Für diesen Tag sind noch keine Lesungen eingebaut. Ein Update von Lumen bringt neue Jahre mit. Bis dahin: </p></div>';
    if (ar === 'katholisch') { const a = document.createElement('a'); a.href = 'https://www.vaticannews.va/de/tagesevangelium.html'; a.textContent = 'Tagesevangelium online lesen'; box.querySelector('.leer').append(a); }
    else box.querySelector('.leer').textContent = 'Für diesen Tag ist noch keine Bibellese eingebaut. Ein Update von Lumen bringt neue Jahre mit.';
    return;
  }
  let IDX = []; try { IDX = await (await fetch('bibel/index.json')).json(); } catch {}
  const cache = {};
  const book = async b => cache[b] || (cache[b] = await (await fetch(`bibel/${b}.json`)).json());
  for (const [lab, cit, b, ranges] of L.r) {
    const sec = document.createElement('div'); sec.className = 'les ' + lab;
    sec.innerHTML = '<div class="label"></div><h3><span></span></h3><div class="text"></div>';
    sec.querySelector('.label').textContent = NAMES[lab] || 'Lesung';
    sec.querySelector('h3 span').textContent = cit;
    const t = sec.querySelector('.text');
    box.append(sec);
    if (!b || !ranges || !ranges.length) { t.textContent = 'Text bitte in der Bibel nachschlagen.'; t.classList.add('leer'); continue; }
    try {
      const data = await book(b), chap = new Map(data.map(([c, vs]) => [c, vs]));
      let shown = 0, seen = new Set();
      for (const [c1, v1, c2, v2] of ranges) {
        for (let c = c1; c <= c2; c++) for (const [v, txt] of (chap.get(c) || [])) {
          if ((c === c1 && v < v1) || (c === c2 && v > v2) || seen.has(c + ':' + v)) continue;
          seen.add(c + ':' + v);
          const s = document.createElement('sup'); s.textContent = c1 !== c2 ? c + ',' + v : v; t.append(s, txt + ' '); shown++;
        }
      }
      if (!shown) { t.textContent = 'Text bitte in der Bibel nachschlagen.'; t.classList.add('leer'); }
      const bk = IDX[b - 1];
      if (bk) { const a = document.createElement('a'); a.href = 'bibel.html#' + encodeURIComponent(bk[2]) + '/' + ranges[0][0] + '/' + ranges[0][1]; a.textContent = 'In der Bibel'; sec.querySelector('h3').append(a); }
    } catch { t.textContent = 'Text konnte nicht geladen werden.'; t.classList.add('leer'); }
  }

  // «Ohne Konfession»: Gedanke für heute mit Frage und einer Minute Stille
  function gedanke(d) {
    document.title = 'Lumen – Gedanke für heute';
    const g = window.lumenGedanke ? lumenGedanke(d) : null, kj = window.lumenJahr ? lumenJahr(d, 'ohne') : null;
    $('titel').textContent = g ? g.titel : 'Gedanke für heute';
    if (kj) $('kj').textContent = [kj.fest, kj.zeit, kj.extra].filter(Boolean).join(' · ');
    $('note').textContent = 'Die Zitate stammen aus der Bibel (Allioli-Übersetzung, gemeinfrei). Sie sind hier als alte Lebensweisheit gedacht, die Menschen seit Jahrhunderten begleitet.';
    if (!g) return;
    const box = $('lesungen');
    box.innerHTML = `<div class="heilig" style="display:block"><div class="label">Gedanke für heute</div><p class="text" style="font-style:italic;font-size:20px;margin:8px 0 6px" id="gZ"></p><p style="font-size:13px;color:var(--mut);margin:0 0 14px"><a id="gR" href="#"></a></p><p id="gT"></p></div>
      <div class="les"><div class="label">Frage für heute</div><p class="text" id="gF"></p></div>
      <div class="les ev" style="text-align:center"><div class="label">1 Minute Stille</div><p style="color:var(--mut);font-size:14px;margin:6px 0 14px">Schliesse die Augen, atme ruhig und denk an die Frage. Lumen sagt dir, wann die Minute um ist.</p>
      <div id="kreis" style="width:120px;height:120px;margin:0 auto 14px;border-radius:50%;border:2px solid var(--acc);display:grid;place-items:center;font:600 28px Fraunces,Georgia,serif;transition:transform 4s ease-in-out">60</div><button id="still">Stille beginnen</button></div>`;
    $('gZ').textContent = '«' + g.zitat + '»'; $('gT').textContent = g.text; $('gF').textContent = g.frage;
    const m = /^(\d? ?[A-ZÄÖÜ][a-zäöü]*) (\d+),(\d+)/.exec(g.ref); $('gR').textContent = 'Bibel, ' + g.ref; if (m) $('gR').href = 'bibel.html#' + encodeURIComponent(m[1]) + '/' + m[2] + '/' + m[3];
    let t = null;
    $('still').onclick = () => {
      if (t) return; let n = 60; $('still').disabled = true;
      t = setInterval(() => { n--; $('kreis').textContent = n || '✓'; $('kreis').style.transform = `scale(${n % 8 < 4 ? 1.12 : 1})`;
        if (!n) { clearInterval(t); t = null; $('still').disabled = false; $('still').textContent = 'Noch einmal'; $('kreis').style.transform = ''; } }, 1000);
    };
  }
})();
