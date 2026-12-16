const w = lumenWord();
const el = document.getElementById('verse');
el.textContent = '„' + w.text + '“ ';
const r = document.createElement(w.bible ? 'a' : 'span');
r.className = 'ref'; r.textContent = w.ref;
if (w.bible) r.href = 'lumen://app/bibel.html' + w.bible;
el.append(r);
