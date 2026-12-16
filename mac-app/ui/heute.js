// Seite «Heute»: Kirchenjahr, Heilige des Tages, Lesungen und Evangelium (alles offline)
(async function () {
  const $ = id => document.getElementById(id);
  const p = new URLSearchParams(location.search), d = p.get('d') ? new Date(p.get('d') + 'T12:00') : new Date();
  const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  $('datum').textContent = d.toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (window.lumenKirchenjahr) {
    const kj = lumenKirchenjahr(d), C = { w: '#fff', r: '#c0493a', g: '#5f9b4f', v: '#7b4f9e', ro: '#e7a3b8', s: '#222' };
    $('titel').textContent = kj.fest && kj.fest !== 'Sonntag' ? kj.fest : kj.zeit;
    const i = document.createElement('i'); i.style.background = C[kj.farbCode] || '#fff';
    const parts = [kj.zeit, 'Farbe: ' + kj.farbe]; if (kj.fasten) parts.push(kj.fasten);
    $('kj').append(i, parts.join(' · '));
  }
  const h = (window.LUMEN_HEILIGE || {})[(d.getMonth() + 1) + '-' + d.getDate()];
  if (h) { $('heilig').style.display = ''; $('hName').textContent = h[0]; $('hText').textContent = h[1]; }

  const L = (window.LUMEN_LESUNGEN || {})[iso], box = $('lesungen');
  const NAMES = { l1: 'Erste Lesung', ps: 'Antwortpsalm', l2: 'Zweite Lesung', ev: 'Evangelium' };
  if (!L) {
    box.innerHTML = '<div class="les"><div class="label">Lesungen</div><p class="leer">Für diesen Tag sind noch keine Lesungen eingebaut. Ein Update von Lumen bringt neue Jahre mit. Bis dahin: </p></div>';
    const a = document.createElement('a'); a.href = 'https://www.vaticannews.va/de/tagesevangelium.html'; a.textContent = 'Tagesevangelium online lesen';
    box.querySelector('.leer').append(a); return;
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
})();
