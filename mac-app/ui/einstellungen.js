const I={wolke:'<path d="M7 18h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 9.1 4.5 4.5 0 0 0 7 18z"/><path d="M10 13.5l2-2 2 2M12 11.5V16"/>',schild:'<path d="M12 3 4.5 6v5.5c0 4.4 3.2 8.2 7.5 9.5 4.3-1.3 7.5-5.1 7.5-9.5V6z"/>',pinsel:'<path d="M4 20c2.5 0 4-1.5 4-3.5S9.5 13 11 13l7-7a1.4 1.4 0 0 0-2-2l-7 7c0 1.5-1 3-3 3S4 15.5 4 20z"/>',kacheln:'<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>',person:'<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1.5-4 4.3-6 7.5-6s6 2 7.5 6"/>',schluessel:'<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l2 2"/>',buch:'<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>',box:'<path d="M3.5 8 12 4l8.5 4v8L12 20l-8.5-4z"/><path d="M3.5 8 12 12l8.5-4M12 12v8"/>',mond:'<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',herz:'<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',finger:'<path d="M12 11v3M8.5 8.5a5 5 0 0 1 8.5 3.5c0 3-1 5-2 7M7 12c0 2.5.5 4.5 1.5 6.5M12 3a9 9 0 0 1 9 9M3 12a9 9 0 0 1 3-6.7"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8h.01"/>'};
document.body.innerHTML=document.body.innerHTML.replace(/I_(\w+)/g,(m,k)=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${I[k]}</svg>`);
// Einstellungs-Übersicht (Feinschliff 17.12.): alle Einstellungen an einem Ort
const k = window.lumen;
document.addEventListener('click', e => {
  if (e.target.closest('#vp')) { k.ui('openSettings'); return; }
  const b = e.target.closest('[data-ziel]'); if (!b) return;
  const z = b.dataset.ziel;
  if (z === 'status') k.ui('openStatus'); else k.ui('seite', z);
});
