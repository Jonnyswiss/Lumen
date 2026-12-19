// «Was soll in deine Seitenleiste?» (Aufräumen 19.12.): Werkzeuge antippen, alles andere bleibt unter «Alle Werkzeuge».
// Wird in der Einrichtung (wizard.html) und einmal nach dem Update (leiste.html) gebraucht.
(() => {
  const css = `.lw-gp{font:800 10.5px Nunito,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#a8781f;margin:12px 0 6px}
.lw-gg{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px}
.lw-t{display:flex;align-items:center;gap:8px;background:#fffdf9;border:1.5px solid #eadfcd;border-radius:12px;padding:7px 28px 7px 8px;font:700 12.5px Nunito,sans-serif;color:#26304f;position:relative;cursor:pointer;text-align:left;min-width:0}
.lw-t span.n{line-height:1.2;overflow-wrap:anywhere}
.lw-t .tile{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;flex:none}
.lw-t[aria-pressed=true]{border-color:#a8781f;background:#fff8e6}
.lw-t[aria-pressed=true]::after{content:'✓';position:absolute;right:7px;top:50%;transform:translateY(-50%);width:16px;height:16px;border-radius:50%;background:#a8781f;color:#fff;font-size:10px;line-height:16px;text-align:center}
.lw-t .gold{background:#f7ead0;color:#a8781f}.lw-t .sonne{background:#fbecc4;color:#b7811a}.lw-t .rot{background:#f6e1db;color:#a9503f}.lw-t .salbei{background:#e3eedf;color:#4f7a4a}.lw-t .blau{background:#e0eaf3;color:#3f6690}.lw-t .lila{background:#ebe3f2;color:#6c4f8e}.lw-t .terra{background:#f6e3d4;color:#b0602e}.lw-t .navy{background:#e3e6ef;color:#26304f}.lw-t .weiss{background:#fff;box-shadow:inset 0 0 0 1px #eadfcd;overflow:hidden}
.lw-t:focus-visible{outline:2px solid #a8781f;outline-offset:2px}`;
  if (!document.getElementById('lwCss')) { const st = document.createElement('style'); st.id = 'lwCss'; st.textContent = css; document.head.append(st); }
  const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  window.lumenLeisteWahl = (el, opt) => {
    const N = window.LUMEN_NAMEN, TON = window.LUMEN_TON;
    let gew = [...(opt.gewaehlt || window.LUMEN_LEISTE_STANDARD)];
    function zeichnen() {
      const gr = window.lumenThemen(opt.messenger || []);
      el.innerHTML = gr.map(([g, l]) => `<div class="lw-gp">${esc(g)}</div><div class="lw-gg">${l.map(([k]) =>
        `<button type="button" class="lw-t" data-k="${k}" aria-pressed="${gew.includes(k)}"><span class="tile ${TON[k]}">${window.lumenSvg(k, 15)}</span><span class="n">${esc(N[k])}</span></button>`).join('')}</div>`).join('');
      for (const b of el.querySelectorAll('.lw-t')) b.onclick = () => {
        const k = b.dataset.k; gew = gew.includes(k) ? gew.filter(x => x !== k) : [...gew, k];
        b.setAttribute('aria-pressed', String(gew.includes(k))); opt.onChange && opt.onChange(gew.slice());
      };
      opt.onChange && opt.onChange(gew.slice());
    }
    zeichnen();
    return { wahl: () => gew.slice(), messenger: m => { opt.messenger = m; const sicht = new Set(window.lumenThemen(m).flatMap(([, l]) => l.map(x => x[0]))); gew = [...new Set([...gew.filter(k => sicht.has(k)), ...(m || []).filter(x => !gew.includes(x) && opt.mitMessenger !== false)])]; zeichnen(); } };
  };
})();
