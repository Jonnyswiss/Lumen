// Darstellung für alle Lumen-Seiten: Abendmodus (Kerzenlicht), Schriftgrösse, sanfte Animationen, Hintergrundbild der Startseite
(function () {
  const api = window.lumen && window.lumen.look ? window.lumen : window.lumenLook;
  if (!api) return;
  const page = location.pathname.split('/').pop();
  const ZOOM = { normal: 1, gross: 1.12, sehrgross: 1.25 };
  let look = null;
  const mins = hm => { const [h, m] = String(hm || '20:00').split(':').map(Number); return h * 60 + (m || 0); };
  function evening(l) {
    if (l.abend === 'immer') return true;
    if (l.abend !== 'auto') return false;
    const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), a = mins(l.abendAb), b = 6 * 60;
    return a > b ? (m >= a || m < b) : (m >= a && m < b);
  }
  function apply() {
    if (!look) return;
    const h = document.documentElement;
    h.classList.toggle('abend', evening(look));
    h.classList.toggle('anim', look.anim !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (page !== 'browser.html') h.style.zoom = String(ZOOM[look.schrift] || 1);
    if (page === 'start.html') {
      window.lumenName = look.anzeigeName || ''; if (window.lumenGruss) window.lumenGruss(window.lumenName);
      window.lumenUhrArt = look.uhr || 'digital'; if (window.lumenUhr) window.lumenUhr();
      document.body && document.body.classList.toggle('bild', !!look.bild);
      if (document.body) document.body.style.setProperty('--bild', look.bild ? `url("bilder/${look.bild}.jpg")` : 'none');
    }
  }
  const load = () => api.look('get').then(l => { look = l; apply(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  load();
  if (api.on) api.on('look-changed', l => { look = l; apply(); });
  else if (api.onChange) api.onChange(l => { look = l; apply(); });
  setInterval(apply, 60000);
})();
