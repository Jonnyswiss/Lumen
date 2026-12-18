// Lumen für Android: Handy-Bedienung für die Seiten der Mac-App (Leiste unten, Menü «⋯», Zurück-Taste)
(function () {
  const L = window.lumen; if (!L) return;
  const $ = id => document.getElementById(id);
  const seite = location.pathname.split('/').pop() || 'start.html';
  const SVG = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    start: '<path d="M3.5 10.5 12 4l8.5 6.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M12 13v5M10 15h4"/>',
    browser: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3"/>',
    tag: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    plan: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>',
    mehr: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    neu: '<path d="M12 5v14M5 12h14"/>', vor: '<path d="m9 18 6-6-6-6"/>', laden: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
    stern: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>', lesen: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
    ue: '<path d="M3 5h9M7.5 3v2M5 5c.6 3.2 2.6 5.8 5.5 7.2M10 5c-.7 3.6-3 6.6-6 8"/><path d="m12 21 4.5-10 4.5 10M13.5 18h6"/>',
    schild: '<path d="M12 3 4.5 6v5.5c0 4.4 3.2 8.2 7.5 9.5 4.3-1.3 7.5-5.1 7.5-9.5V6z"/>', schluessel: '<circle cx="7.2" cy="12" r="5"/><path d="M12 12h9M18 12v3M15 12v2"/>',
    uhr: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', dl: '<path d="M12 4v11m0 0-4-4m4 4 4-4"/><path d="M5 20h14"/>',
    suche: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>', zahnrad: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'
  };

  // Zurück-Taste von Android: Lumen-Seiten schliessen wie der Pfeil oben links
  window.__lumenZurueck = () => { L.ui('closeToBrowser'); };

  if (seite === 'browser.html') browserLeiste();
  if (seite === 'werkzeuge.html') werkzeuge();
  if (seite === 'einstellungen.html') handySchutz();

  function browserLeiste() {
    let tabs = [], inner = null;
    const nav = document.createElement('nav'); nav.id = 'lumenNav';
    const knoepfe = [['start', 'Start', I.start], ['browser', 'Browser', I.browser], ['tag', 'Mein Tag', I.tag], ['plan', 'Mein Plan', I.plan], ['mehr', 'Mehr', I.mehr]];
    nav.innerHTML = knoepfe.map(([k, t, i]) => `<button data-k="${k}">${SVG(i)}<span>${t}</span></button>`).join('');
    document.body.append(nav);
    nav.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const k = b.dataset.k;
      if (k === 'start') L.ui('home');
      if (k === 'browser') {
        if (inner) L.ui('closeToBrowser');
        const a = tabs.find(t => t.active);
        if (!a || !a.url) setTimeout(() => { $('addr').focus(); $('addr').select(); }, 150);
      }
      if (k === 'tag') L.ui('openDiary');
      if (k === 'plan') L.ui('seite', 'programm');
      if (k === 'mehr') L.ui('seite', 'werkzeuge');
    };
    const markieren = () => {
      const a = tabs.find(t => t.active);
      const n = inner && inner.name;
      const k = n === 'tagebuch' ? 'tag' : n === 'programm' ? 'plan' : n ? 'mehr' : (!a || !a.url) ? 'start' : 'browser';
      for (const b of nav.querySelectorAll('button')) b.classList.toggle('on', b.dataset.k === k);
    };
    L.on('tabs', t => { tabs = t || []; markieren(); });
    L.on('inner', i => { inner = i; markieren(); });

    // Menü «⋯»: alles, was am Mac in der Leiste oben steht
    const mehr = document.createElement('button'); mehr.id = 'lumenMehr'; mehr.className = 'icon'; mehr.title = 'Mehr'; mehr.innerHTML = SVG(I.mehr);
    $('toolbar').append(mehr);
    const sheet = document.createElement('div'); sheet.id = 'lumenSheet'; sheet.className = 'hidden';
    document.body.append(sheet);
    const zu = () => sheet.classList.add('hidden');
    sheet.onclick = e => { if (e.target === sheet) zu(); };
    const tun = id => { zu(); const el = $(id); if (el) el.click(); };
    mehr.onclick = () => {
      const a = tabs.find(t => t.active);
      const r = [['newTab', 'Neuer Tab', I.neu], ['forward', 'Vorwärts', I.vor], ['reload', 'Neu laden', I.laden], ['star', a && a.bookmarked ? 'Gemerkt' : 'Merken', I.stern],
        ['reader', 'Lesemodus', I.lesen], ['ueBtn', 'Übersetzen', I.ue], ['wbBtn', 'Werbeblocker', I.schild], ['pwBtn', 'Passwörter', I.schluessel],
        ['hist', 'Verlauf', I.uhr], ['dl', 'Downloads', I.dl], ['sucheBtn', 'Suchen', I.suche], ['settings', 'Einstellungen', I.zahnrad]];
      sheet.innerHTML = '<div class="box"><div class="griff"></div><div class="reihe">' + r.map(([id, t, i]) => `<button data-id="${id}">${SVG(i)}${t}</button>`).join('') + '</div>' +
        (tabs.length ? '<h3>Offene Tabs</h3><div class="tabs">' + tabs.map(t => `<div class="tabz${t.active ? ' on' : ''}" data-t="${t.id}"><span></span><button data-x="${t.id}" title="Schliessen">×</button></div>`).join('') + '</div>' : '') + '</div>';
      sheet.querySelectorAll('.tabz span').forEach((s, i) => { s.textContent = tabs[i].title || tabs[i].url || 'Startseite'; });
      sheet.querySelectorAll('.reihe button').forEach(b => { b.onclick = () => tun(b.dataset.id); });
      sheet.querySelectorAll('.tabz').forEach(d => { d.onclick = e => { if (e.target.dataset.x) { L.ui('closeTab', +e.target.dataset.x); zu(); return; } zu(); L.ui('activate', +d.dataset.t); }; });
      sheet.classList.remove('hidden');
    };

    // Platz oben und unten an Android melden, damit die Seiten dazwischen passen
    const melden = () => {
      const h = document.querySelector('header'), ov = !$('ov').classList.contains('hidden');
      window.__lumenAndroid({ k: 'insets', top: h ? h.getBoundingClientRect().height : 58, bottom: ov ? 0 : nav.getBoundingClientRect().height });
    };
    new ResizeObserver(melden).observe(document.body);
    new MutationObserver(melden).observe($('ov'), { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('load', melden); setTimeout(melden, 300);
  }

  // Einstellungen: «Schutz auf diesem Handy» (Wächter, Löschschutz, Systemfilter, Akku)
  function handySchutz() {
    const A = window.lumenAndroid; if (!A) return;
    const box = document.createElement('section'); box.id = 'handySchutz';
    const ziel = document.querySelector('.sub') || document.querySelector('h1');
    if (!ziel) return;
    ziel.after(box);
    const zeilen = [
      ['waechter', 'Lumen-Wächter', 'Sperrt gesperrte Apps und andere Browser, setzt Zeitlimits durch und schützt Lumen vor dem Abschalten.', 'Einschalten', 'Unter «Bedienungshilfen» → «Lumen-Wächter» einschalten.'],
      ['admin', 'Löschschutz', 'Lumen lässt sich nicht einfach löschen. Entfernen geht nur mit dem Antrag.', 'Einschalten', ''],
      ['filter', 'Filter für das ganze Handy', 'Gesperrte Seiten sind auch in anderen Apps gesperrt. Läuft nur auf dem Handy, nichts geht an einen Server.', 'Einschalten', ''],
      ['akku', 'Im Hintergrund weiterlaufen', 'Damit das Handy Lumen nicht zum Stromsparen beendet.', 'Erlauben', '']
    ];
    const zeichnen = async () => {
      const st = (await A('status')) || {};
      box.innerHTML = '<h2>Schutz auf diesem Handy</h2><p class="h2s">Diese Teile braucht Lumen auf Android. Einschalten geht jederzeit, ausschalten nur mit dem Antrag.</p>' +
        zeilen.map(([k, t, d, b, h]) => `<div class="hs"><span class="hsP ${st[k] ? 'an' : ''}">${st[k] ? '✓' : '!'}</span><div><b>${t}</b><small>${d}${h && !st[k] ? '<br>' + h : ''}</small></div>${st[k] ? '<em>aktiv</em>' : `<button data-a="${k}">${b}</button>`}</div>`).join('') +
        (st.filter ? '<p class="h2s" style="margin-top:8px">Tipp für die Vertrauensperson: In den Android-Einstellungen unter «VPN» bei Lumen «Durchgehend aktives VPN» und «Verbindungen ohne VPN blockieren» einschalten. <button class="link" data-a="vpnEinstellungen">VPN-Einstellungen öffnen</button></p>' : '') +
        (st.privatesDns ? '<p class="warnung">«Privates DNS» ist fest eingestellt. Dann geht die Namensauflösung am Filter vorbei. Bitte unter Netzwerk → Privates DNS auf «Automatisch» stellen. <button class="link" data-a="dnsEinstellungen">Öffnen</button></p>' : '');
      for (const b of box.querySelectorAll('button[data-a]')) b.onclick = async () => { await A(b.dataset.a); setTimeout(zeichnen, 800); };
    };
    const css = document.createElement('style');
    css.textContent = '#handySchutz{margin:0 0 18px}#handySchutz .hs{display:flex;gap:12px;align-items:center;background:var(--card);border:1px solid var(--bd);border-radius:14px;padding:12px 14px;margin-bottom:8px}' +
      '#handySchutz .hs b{display:block;font-size:14px}#handySchutz .hs small{color:var(--mut);font-size:12px}#handySchutz .hs>div{flex:1}' +
      '#handySchutz .hsP{flex:none;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:#fbefd6;color:#8a6416;font-weight:700}#handySchutz .hsP.an{background:#e3eedf;color:#4f7a4a}' +
      '#handySchutz em{font-style:normal;color:#4f7a4a;font-size:12.5px}#handySchutz .warnung{background:#fdf0dc;border-radius:12px;padding:10px 12px;font-size:13px}#handySchutz .link{background:none;border:0;color:var(--acc);padding:0;font:inherit;text-decoration:underline}';
    document.head.append(css);
    zeichnen();
    setInterval(zeichnen, 3000); // nach der Rückkehr aus den Android-Einstellungen gleich aktuell
  }

  // «Mehr» (Alle Werkzeuge): Einstellungen gleich oben
  function werkzeuge() {
    const los = () => {
      if ($('lumenEinst')) return;
      const g = $('g'); if (!g) return;
      const d = document.createElement('div');
      d.innerHTML = `<div class="grp">Lumen</div><div class="grid"><div class="card" id="lumenEinst" role="button" tabindex="0"><span class="tile gold">${SVG(I.zahnrad)}</span><div><b>Einstellungen</b><small>Schutz, Darstellung, Zeiten</small></div></div></div>`;
      g.parentNode.insertBefore(d, g);
      $('lumenEinst').onclick = () => L.ui('seite', 'einstellungen');
    };
    if (document.readyState === 'complete') los(); else window.addEventListener('load', los);
    setTimeout(los, 600);
  }
})();
