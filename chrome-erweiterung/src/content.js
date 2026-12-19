(() => {
  if (window.__lumen) return;
  window.__lumen = true;

  const root = document.documentElement;
  const MIN_SIZE = 72;          // kleinere Bilder (Icons) werden nicht geprüft
  const VIDEO_INTERVAL = 2500;  // ms zwischen zwei Video-Stichproben
  let cfg = { active: true, video: true, text: true, strictness: 'strict' };
  let ready = false;
  const queue = [];

  function verdict(s) {
    if (!s) return 'ok';
    const explicit = s.porn + s.hentai;
    // Kleidergeschäft: Produktfotos zeigen; Fotos mit Models in Unterwäsche (hoher «sexy»-Wert) bleiben verwischt
    if (cfg.shop && shopPage && cfg.strictness === 'strict') return (explicit >= 0.3 || s.sexy >= 0.85 || explicit + s.sexy >= 0.9) ? 'bad' : 'ok';
    if (cfg.strictness === 'strict') return (explicit >= 0.3 || s.sexy >= 0.45 || explicit + s.sexy >= 0.6) ? 'bad' : 'ok';
    return (explicit >= 0.55 || s.sexy >= 0.85) ? 'bad' : 'ok';
  }
  // Videobilder: Menschen im Bild (Gesichter, Arme) erreichen schnell einen mittleren «sexy»-Wert. Darum hier etwas höhere Schwellen als bei Bildern; Eindeutiges bleibt gesperrt.
  function videoVerdict(s) {
    if (!s) return 'ok';
    const explicit = s.porn + s.hentai;
    // Musik- und Tanzvideos (von der YouTube-Prüfung markiert): freizügige Kleidung schon ab mittlerer Wertung
    if (globalThis.__lumenYtStreng) return (explicit >= 0.25 || s.sexy >= 0.35 || explicit + s.sexy >= 0.5) ? 'bad' : 'ok';
    if (cfg.strictness === 'strict') return (explicit >= 0.35 || s.sexy >= 0.6 || explicit + s.sexy >= 0.75) ? 'bad' : 'ok';
    return (explicit >= 0.55 || s.sexy >= 0.85) ? 'bad' : 'ok';
  }
  // ---------- Online-Shop erkennen (Produktdaten, Warenkorb, Preise) ----------
  let shopPage = false;
  function detectShop() {
    if (shopPage || !cfg.shop || !document.body) return shopPage;
    let n = 0;
    const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent).join(' ').slice(0, 200000);
    if (/"@type"\s*:\s*\[?\s*"(Product|ProductGroup|Offer|AggregateOffer|ClothingStore|OnlineStore)"/.test(ld)) n += 2;
    if (document.querySelector('meta[property="og:type"][content*="product"],meta[property="product:price:amount"],[itemprop="price"],[itemtype*="schema.org/Product"],[itemtype*="schema.org/Offer"]')) n += 2;
    const txt = (document.body.innerText || '').slice(0, 80000);
    if (/(in den warenkorb|zum warenkorb|warenkorb|add to (cart|bag|basket)|shopping bag|ajouter au panier|aggiungi al carrello|jetzt kaufen|gr(ö|oe|ö)(ss|ß)e w(ä|ae)hlen|select (a )?size|zur kasse|checkout)/i.test(txt)) n += 1;
    if ((txt.match(/(CHF|EUR|€|\$|£|Fr\.)\s?\d+(?:[.,]\d{2}|\.–|\.-)|\d+[.,]\d{2}\s?(CHF|€|EUR|Fr\.)/g) || []).length >= 3) n += 1;
    if (n >= 2) {
      shopPage = true;
      // schon verwischte Bilder mit dem Shop-Massstab neu bewerten
      document.querySelectorAll('[data-kf="bad"]').forEach(el => { if (el.__kfScores) setState(el, verdict(el.__kfScores)); });
    }
    return shopPage;
  }
  const unknownVerdict = () => (cfg.strictness === 'strict' ? 'bad' : 'ok');

  function send(msg) {
    return new Promise(resolve => {
      try {
        chrome.runtime.sendMessage(msg, r => { void chrome.runtime.lastError; resolve(r); });
      } catch { resolve(null); }
    });
  }

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 224;
  const ctx = canvas.getContext('2d');
  function snapshot(el) {
    ctx.clearRect(0, 0, 224, 224);
    ctx.drawImage(el, 0, 0, 224, 224);
    return canvas.toDataURL('image/jpeg', 0.8); // wirft bei fremden, geschützten Bildern
  }

  // ---------- Bilder ----------
  function setState(el, state) {
    if (state === 'bad' && el.getAttribute('data-kf') !== 'bad') send({ type: 'imageHidden' });
    el.setAttribute('data-kf', state);
  }

  async function checkImage(img) {
    if (!cfg.active) return;
    const src = img.currentSrc || img.src;
    if (!src) return;
    if (!img.complete || !img.naturalWidth) {
      if (!img.__kfWait) {
        img.__kfWait = true;
        img.addEventListener('load', () => { img.__kfWait = false; checkImage(img); }, { once: true });
        img.addEventListener('error', () => { img.__kfWait = false; setState(img, 'ok'); }, { once: true });
      }
      return;
    }
    if (img.__kfSrc === src && img.hasAttribute('data-kf')) return;
    img.__kfSrc = src;
    if (img.naturalWidth < MIN_SIZE || img.naturalHeight < MIN_SIZE) { setState(img, 'ok'); return; }

    const msg = { type: 'classify', src };
    if (src.startsWith('data:')) msg.dataUrl = src;
    else if (src.startsWith('blob:')) { try { msg.dataUrl = snapshot(img); } catch { /* unten */ } }

    let r = msg.src.startsWith('blob:') && !msg.dataUrl ? null : await send(msg);
    if (!r || !r.ok) {
      // Zweiter Versuch: direkt aus der Seite lesen (geht nur bei gleicher Herkunft)
      try { r = await send({ type: 'classify', src, dataUrl: snapshot(img) }); } catch { r = null; }
    }
    if (img.__kfSrc !== src) return; // Bild hat inzwischen gewechselt
    img.__kfScores = r && r.ok ? r.scores : null;
    setState(img, r && r.ok ? verdict(r.scores) : unknownVerdict());
  }

  // ---------- Videos ----------
  const videos = new Set();
  // Livestreams: Was als Nächstes kommt, weiss niemand (auch kein Titel). Darum öfter prüfen, ohne Schonfrist
  // verwischen und stumm schalten, und bei wiederholten Treffern den Stream ganz anhalten.
  const LIVE_INTERVAL = 1200;           // ms zwischen zwei Stichproben bei Livestreams
  const LIVE_FREI = 3;                  // saubere Stichproben, bis ein verwischter Livestream wieder frei ist
  const LIVE_STOPP = 2;                 // so viele Treffer-Phasen …
  const LIVE_FENSTER = 10 * 60 * 1000;  // … innerhalb von 10 Minuten halten den Stream an
  function isLive(v) {
    if (v.duration === Infinity) return true;
    const h = location.hostname, p = location.pathname;
    if (/(^|\.)youtube\.com$/.test(h)) return !!v.closest('.html5-video-player.ytp-live');
    if (/(^|\.)twitch\.tv$/.test(h)) return !/^clips\./.test(h) && !/^\/(videos|clip)\//.test(p) && !/\/(clip|video)\//.test(p);
    if (/(^|\.)kick\.com$/.test(h)) return !/\/(videos?|clips?)(\/|$)/.test(p);
    return false;
  }
  function liveStumm(v) { if (!v.muted) { v.muted = true; v.__kfLiveStumm = true; } }
  function liveTon(v) { if (v.__kfLiveStumm) { v.__kfLiveStumm = false; v.muted = false; } }
  function liveTreffer(v) {
    setState(v, 'bad');
    liveStumm(v);
    if (v.__kfLivePhase) return;          // gleiche Treffer-Phase, nur einmal zählen
    v.__kfLivePhase = true;
    const jetzt = Date.now();
    v.__kfLiveHits = (v.__kfLiveHits || []).filter(t => jetzt - t < LIVE_FENSTER).concat(jetzt);
    if (v.__kfLiveHits.length >= LIVE_STOPP || (globalThis.__lumenYtStreng && globalThis.__lumenVideoBad)) liveStopp(v);
  }
  function liveStopp(v) {
    v.__kfLiveStop = true;
    try { v.pause(); } catch {}
    if (globalThis.__lumenYtStreng && globalThis.__lumenVideoBad) globalThis.__lumenVideoBad();
    else if (globalThis.__lumenLiveStop) globalThis.__lumenLiveStop();
  }
  async function sampleVideo(v, force) {
    if (!cfg.video || (v.__kfBusy && !force)) return;
    v.__kfBusy = true;
    try {
      const live = isLive(v);
      let r = null;
      if (v.readyState >= 2 && v.videoWidth) {
        try { r = await send({ type: 'classify', src: 'video-frame', dataUrl: snapshot(v) }); }
        catch {
          v.__kfTainted = true;
          // Ein fremder Livestream, dessen Bild sich nicht lesen lässt: Das Vorschaubild sagt nichts über das, was gerade läuft
          if (live) { liveStumm(v); setState(v, 'bad'); return; }
          r = v.poster ? await send({ type: 'classify', src: v.poster }) : null;
        }
      } else if (v.poster) {
        r = await send({ type: 'classify', src: v.poster });
      } else return;
      // Technischer Fehler bei der Prüfung: nochmals versuchen statt das Video zu verwischen
      if (!r || !r.ok) {
        v.__kfFail = (v.__kfFail || 0) + 1;
        if (live && v.__kfFail >= 4) { liveStumm(v); setState(v, 'bad'); }
        else if (v.__kfFail >= 4 && !v.hasAttribute('data-kf')) setState(v, unknownVerdict());
        return;
      }
      v.__kfFail = 0;
      const vd = videoVerdict(r.scores);
      if (live) {
        if (vd === 'bad') { v.__kfOk = 0; liveTreffer(v); return; }
        v.__kfOk = (v.__kfOk || 0) + 1;
        if (v.getAttribute('data-kf') !== 'bad' || v.__kfOk >= LIVE_FREI) { v.__kfLivePhase = false; setState(v, 'ok'); liveTon(v); }
        return;
      }
      if (vd === 'bad' && globalThis.__lumenYtStreng && globalThis.__lumenVideoBad) { setState(v, 'bad'); globalThis.__lumenVideoBad(); return; }
      // Ein laufendes, freigegebenes Video wird erst nach zwei auffälligen Bildern hintereinander verwischt
      if (vd === 'bad' && v.getAttribute('data-kf') === 'ok' && !v.__kfBad) { v.__kfBad = 1; return; }
      v.__kfBad = vd === 'bad' ? (v.__kfBad || 0) + 1 : 0;
      if (vd === 'bad') { v.__kfOk = 0; setState(v, 'bad'); }
      else {
        v.__kfOk = (v.__kfOk || 0) + 1;
        // nach einem Treffer erst nach zwei sauberen Stichproben wieder freigeben
        if (v.getAttribute('data-kf') !== 'bad' || v.__kfOk >= 2) setState(v, 'ok');
      }
    } finally { v.__kfBusy = false; }
  }
  function trackVideo(v) {
    if (videos.has(v)) return;
    videos.add(v);
    // Bild-im-Bild würde weiterlaufen, während die Seite verborgen ist und nicht mehr geprüft wird
    try { v.disablePictureInPicture = true; } catch {}
    for (const ev of ['loadeddata', 'seeked']) v.addEventListener(ev, () => sampleVideo(v));
    v.addEventListener('emptied', () => { v.__kfLiveStop = false; v.__kfLiveHits = []; v.__kfLivePhase = false; });
    // Wiedergabe erst freigeben, wenn das Bild geprüft und unbedenklich ist
    v.addEventListener('play', async () => {
      if (!cfg.video || v.__kfHold) return;
      if (v.__kfLiveStop && isLive(v)) { v.pause(); return; }
      if (v.getAttribute('data-kf') === 'ok') return;
      // Verwischter Livestream: darf verwischt und stumm weiterlaufen, bis wieder saubere Bilder kommen
      if (v.getAttribute('data-kf') === 'bad' && isLive(v)) { liveStumm(v); return; }
      v.__kfHold = true;
      const wasMuted = v.muted;
      v.pause();
      for (let i = 0; i < 40 && v.readyState < 2; i++) await new Promise(r => setTimeout(r, 150));
      for (let k = 0; k < 4 && !v.hasAttribute('data-kf'); k++) { await sampleVideo(v, true); if (!v.hasAttribute('data-kf')) await new Promise(r => setTimeout(r, 600)); }
      if (v.getAttribute('data-kf') !== 'ok' && v.getAttribute('data-kf') !== 'bad') await sampleVideo(v, true);
      v.__kfHold = false;
      if (v.getAttribute('data-kf') === 'ok') { v.muted = wasMuted; v.play().catch(() => {}); }
      else if (v.getAttribute('data-kf') === 'bad' && isLive(v) && !v.__kfLiveStop) { liveStumm(v); v.play().catch(() => {}); }
    });
    sampleVideo(v);
  }
  function videoRunde(nurLive) {
    if (!cfg.video || document.hidden) return;
    for (const v of videos) {
      if (!v.isConnected) { videos.delete(v); continue; }
      if (v.paused || v.ended) continue;
      if (isLive(v) === nurLive) sampleVideo(v);
    }
  }
  setInterval(() => videoRunde(false), VIDEO_INTERVAL);
  setInterval(() => videoRunde(true), LIVE_INTERVAL);


  // ---------- Texte: Themen-Erkennung ----------
  // Eindeutige Begriffe (Gewicht 5), sexuelle Themen (Gewicht 2), sachlicher Zusammenhang (senkt die Wertung).
  // Deutsch, Englisch, Französisch, Italienisch. Alles lokal.
  const B = '(?:^|[^\\p{L}])';
  const E = '(?=$|[^\\p{L}])';
  const rx = words => new RegExp(B + '(' + words.join('|') + ')' + E, 'giu');
  const EXPLICIT = rx(['porn\\p{L}*', 'porno\\p{L}*', 'pornogra\\p{L}*', 'xxx', 'hentai', 'nsfw', 'sex(?:video|film|cam|chat|kontakt|date|treff|shop|spielzeug|toy|tape)\\p{L}*',
    'camgirl\\p{L}*', 'onlyfans', 'fansly', 'blowjob\\p{L}*', 'handjob\\p{L}*', 'gangbang\\p{L}*', 'masturb\\p{L}*', 'selbstbefriedig\\p{L}*', 'onanie\\p{L}*',
    'orgasm\\p{L}*', 'orgasmus', 'dildo\\p{L}*', 'vibrator\\p{L}*', 'sextoy\\p{L}*', 'erotikfilm\\p{L}*', 'nacktbild\\p{L}*', 'nacktfoto\\p{L}*', 'nacktvideo\\p{L}*',
    'nudes', 'sexting', 'cumshot\\p{L}*', 'creampie', 'fick\\p{L}*', 'bumsen', 'pussy', 'titten', 'threesome', 'gruppensex', 'analsex', 'oralsex', 'sexstellung\\p{L}*',
    'stellungen im bett', 'kamasutra', 'swinger\\p{L}*', 'bdsm', 'fetisch\\p{L}*', 'fetish\\p{L}*', 'callgirl\\p{L}*', 'bordell\\p{L}*', 'strip-?club\\p{L}*',
    'sexarbeit\\p{L}*', 'prostituierte\\p{L}*', 'seitensprung\\p{L}*', 'sexdate\\p{L}*', 'one-night-stand\\p{L}*', 'hookup\\p{L}*', 'baise\\p{L}*', 'salope\\p{L}*',
    'scopa(?:re|ta)', 'sesso orale', 'pompino', 'fellation\\p{L}*', 'partouze\\p{L}*', 'échangis\\p{L}*', 'branlette\\p{L}*', 'spogliarell\\p{L}*', 'film porno\\p{L}*', 'milf', 'nackt(?:e|en|er)? frauen', 'nackt(?:e|en|er)? männer', 'oben-?ohne', 'topless', 'striptease', 'lapdance']);
  const SEXUAL = rx(['sex', 'sexy', 'sexuell\\p{L}*', 'sexual\\p{L}*', 'sexe', 'sexuel\\p{L}*', 'sesso', 'sessual\\p{L}*', 'libertin\\p{L}*', 'luxure', 'lussuria', 'seins', 'tette', 'puttan\\p{L}*', 'amante', 'amants?', 'coquin\\p{L}*', 'chaude?s?', 'lewd', 'sexleben', 'liebesleben', 'geschlechtsverkehr', 'erotik\\p{L}*', 'erotisch\\p{L}*', 'erotic\\p{L}*', 'érotique',
    'erotico', 'nackt\\p{L}*', 'naked', 'nude', 'nudity', 'nu(?:e|es)', 'nudo', 'nuda', 'escort\\p{L}*', 'prostitu\\p{L}*', 'rotlicht\\p{L}*', 'stripper\\p{L}*', 'affäre\\p{L}*',
    'liebhaber\\p{L}*', 'geliebte\\p{L}*', 'dessous', 'lingerie', 'reizwäsche', 'unterwäsche', 'bikini\\p{L}*', 'freizügig\\p{L}*', 'verführ\\p{L}*', 'seduc\\p{L}*',
    'séduction', 'lust', 'lüstern\\p{L}*', 'leidenschaftlich\\p{L}*', 'liebesnacht\\p{L}*', 'intim\\p{L}*', 'sinnlich\\p{L}*', 'playboy', 'sexsymbol\\p{L}*', 'busen', 'brüste',
    'boobs', 'tits', 'heiss\\p{L}*', 'hot', 'horny', 'geil\\p{L}*', 'flirt\\p{L}*', 'dating', 'nacht mit', 'im bett', 'zieht blank', 'blank zieht', 'hüllen fallen', 'lässt die hüllen fallen']);
  const CONTEXT = rx(['kirche\\p{L}*', 'glaube\\p{L}*', 'theolog\\p{L}*', 'keusch\\p{L}*', 'katechismus', 'enthaltsam\\p{L}*', 'papst', 'seelsorge\\p{L}*', 'beichte', 'sünde\\p{L}*',
    'bibel\\p{L}*', 'gebet\\p{L}*', 'aufklärung\\p{L}*', 'sexualkunde', 'sexualerziehung', 'prävention\\p{L}*', 'sucht\\p{L}*', 'abhängigkeit\\p{L}*', 'therapie\\p{L}*', 'missbrauch\\p{L}*',
    'kinderschutz\\p{L}*', 'jugendschutz\\p{L}*', 'opfer\\p{L}*', 'beratung\\p{L}*', 'hilfe', 'medizin\\p{L}*', 'gesundheit\\p{L}*', 'studie\\p{L}*', 'forschung\\p{L}*', 'gericht\\p{L}*',
    'urteil\\p{L}*', 'strafe', 'verurteil\\p{L}*', 'menschenhandel\\p{L}*', 'addiction', 'recovery', 'prevention', 'chastity', 'catholic', 'katholisch\\p{L}*', 'église', 'chiesa', 'catholique', 'cattolic\\p{L}*', 'théolog\\p{L}*', 'teolog\\p{L}*', 'prière', 'preghiera', 'confession', 'confessione', 'chasteté', 'castità', 'dépendance', 'dipendenza', 'prévention', 'prevenzione', 'thérapie', 'terapia', 'abus', 'abuso', 'church', 'bible', 'bibbia', 'prayer', 'therapy', 'research', 'recherche', 'ricerca']);
  const count = (re, t) => (t.match(re) || []).length;
  // „heiss", „hot", „lust" usw. zählen nur, wenn zugleich ein sexuelles Thema da ist
  // Suche nach Hilfe: «was hilft gegen …», «loskommen von …», «Sucht überwinden»
  const HELP_STARK = /(porno?sucht|pornografiesucht|sexsucht|porn(?:ography)? addiction|pornoabhängig\p{L}*|frei von porn\p{L}*|freiheit von porn\p{L}*|porno-?frei|porn-?free|loskommen|ausstieg|aufhören|aufhoeren|quit porn|stop porn|nofap|recovery|rückfall|keusch\p{L}*|reinheit|befrei\p{L}*|freedom from|break free|dépendance|dipendenza|addiction)/iu;
  const HART = new RegExp('(?:^|[^\\p{L}])(xxx|hentai|nsfw|camgirl\\p{L}*|onlyfans|fansly|blowjob\\p{L}*|handjob\\p{L}*|gangbang\\p{L}*|cumshot\\p{L}*|creampie|milf|dildo\\p{L}*|pussy|titten|threesome|gruppensex|analsex|oralsex|sexvideo\\p{L}*|sexfilm\\p{L}*|sexcam\\p{L}*|nacktbild\\p{L}*|nacktvideo\\p{L}*|nudes|striptease|lapdance|fick\\p{L}*|bumsen)(?=$|[^\\p{L}])', 'giu');
  const hartZahl = t => (t.match(HART) || []).length;
  const HELP = /(hilf\p{L}*|helfen|gegen|loskommen|los\s?werden|aufhören|aufhoeren|überwind\p{L}*|befrei\p{L}*|sucht\p{L}*|süchtig\p{L}*|abhängig\p{L}*|entzug\p{L}*|rückfall\p{L}*|ausstieg|ausweg|selbsthilfe|anonyme|therapie\p{L}*|beratung\p{L}*|keusch\p{L}*|reinheit|beichte|nofap|quit\p{L}*|stop(?:p(?:en)?)?|overcom\p{L}*|recover\p{L}*|addict\p{L}*|how to stop|break free|freedom from|aide|aiuto|arrêter|smettere|sortir de|uscire da|dépendance|dipendenza|help)/iu;
  const WEAK = /^(heiss\p{L}*|hot|lust|flirt\p{L}*|dating|im bett|nacht mit|intim\p{L}*|sinnlich\p{L}*|leidenschaftlich\p{L}*|bikini\p{L}*|unterwäsche|geil\p{L}*|chaude?s?|coquin\p{L}*|seins|amante|amants?)$/iu;
  // In Kleidergeschäften sind diese Wörter normale Warengruppen
  const SHOP_OK = /^(unterwäsche|dessous|lingerie|bikini\p{L}*)$/iu;
  function scoreText(t) {
    const ex = count(EXPLICIT, t);
    const all = [...t.matchAll(SEXUAL)].map(m => m[1].toLowerCase()).filter(w => !(shopPage && SHOP_OK.test(w)));
    const strong = all.filter(w => !WEAK.test(w)).length;
    const weak = all.length - strong;
    const ctx = count(CONTEXT, t);
    return { ex, sex: strong + (strong || ex ? weak : 0), ctx };
  }
  function topicVerdict(sc, strict) {
    // ernsthafte Auseinandersetzung: viel sachlicher Zusammenhang, wenig Eindeutiges
    if (sc.ctx >= 3 && sc.ex <= 2) return false;
    if (sc.ex >= 1) return true;
    return sc.sex >= (strict ? 2 : 4);
  }

  // Urteil über eine ganze Seite aus Text (ohne DOM, damit es getestet werden kann): true sperren, false offen, 'abschnitte' einzeln prüfen
  // SEITENURTEIL-START
  function seitenUrteil(head, body, q, strict) {
    const words = Math.max(1, body.split(/\s+/).length);
    const h = scoreText(head), b = scoreText(body);
    const ctx = h.ctx * 2 + b.ctx;
    const headHit = h.ex >= 1 || h.sex >= (strict ? 1 : 2);
    // Dichte im Text: Treffer pro 400 Wörter
    const density = (b.ex * 5 + b.sex * 2) / Math.max(1, words / 400);
    const serious = ctx >= 4 && h.ex === 0 && b.ex <= 2;
    if (serious) return false;
    // Wer Hilfe sucht, soll sie finden: Seite bleibt offen, solange sie nicht selbst voller expliziter Inhalte ist
    if (HELP.test(head + ' ' + q) && b.ex <= Math.max(8, words / 120)) return false;
    // Hilfeseiten (z. B. «Endlich frei von Pornos», «Pornosucht überwinden») nennen das Wort oft, zeigen aber nichts Eindeutiges.
    // Dann zählen nur harte Begriffe; das Wort «Porno» allein sperrt nicht.
    if (HELP_STARK.test(head + ' ' + q) && hartZahl(body) <= 3 && b.ctx >= 3 && h.ex <= 3) return false;
    if (headHit && (h.ex >= 1 || b.ex + b.sex >= 2)) return true;
    if (density < (strict ? 6 : 10)) return false;
    return 'abschnitte';
  }
  // SEITENURTEIL-ENDE

  // Ganze Seite prüfen: Titel, Beschreibung, Hauptüberschrift und Adresse zählen dreifach
  let textChecks = 0;
  function checkPage() {
    if (!cfg.text || window.top !== window || !document.body) return false;
    detectShop();
    const meta = (document.querySelector('meta[name="description"],meta[property="og:description"]') || {}).content || '';
    const h1 = [...document.querySelectorAll('h1')].map(h => h.innerText).join(' ');
    let path = location.pathname;
    try { path = decodeURIComponent(path); } catch {}
    const head = [document.title, meta, h1, path.replace(/[-_/.]+/g, ' ')].join(' \n ');
    const body = (document.body.innerText || '').slice(0, 200000);
    const strict = cfg.strictness === 'strict';
    let q = ''; try { q = new URLSearchParams(location.search).get('q') || new URLSearchParams(location.search).get('p') || ''; } catch {}
    const u = seitenUrteil(head, body, q, strict);
    if (u !== 'abschnitte') return u;
    // Liegen die Treffer nur in wenigen Abschnitten (z. B. ein Teaser auf einer Startseite),
    // werden nur diese Abschnitte ausgeblendet, nicht die ganze Seite.
    checkSections(document);
    const badLen = [...document.querySelectorAll('[data-kf-text="bad"]')].reduce((n, e) => n + (e.innerText || '').length, 0);
    return badLen / Math.max(1, body.length) > 0.3;
  }

  // Einzelne Abschnitte (Teaser, Absätze, Links) ausblenden
  const BLOCK_SEL = 'article,li,p,h1,h2,h3,h4,h5,figure,figcaption,blockquote,td,a,[class*="teaser"],[class*="card"],[class*="story"]';
  function checkSections(root) {
    if (!cfg.text || !root || !root.ownerDocument && root !== document) return;
    const strict = cfg.strictness === 'strict';
    const walker = document.createTreeWalker(root.body || root, NodeFilter.SHOW_TEXT);
    const hits = new Set();
    let n, budget = 20000;
    while ((n = walker.nextNode()) && budget-- > 0) {
      const t = n.nodeValue;
      if (!t || t.length < 3) continue;
      EXPLICIT.lastIndex = 0; SEXUAL.lastIndex = 0;
      if (!EXPLICIT.test(t) && !SEXUAL.test(t)) continue;
      const el = n.parentElement && n.parentElement.closest(BLOCK_SEL);
      if (el && !el.hasAttribute('data-kf-text')) hits.add(el);
    }
    for (const el of hits) {
      const box = el.closest('article,li,[class*="teaser"],[class*="card"],[class*="story"]') || el;
      const txt = (box.innerText || '').slice(0, 2000);
      const sc = scoreText(txt);
      const helpful = (sc.ctx >= 2 || HELP.test(txt)) && sc.ex <= 2;
      const bad = helpful || (sc.ctx >= 2 && sc.ex === 0) ? false : (sc.ex >= 1 || sc.sex >= (strict ? 1 : 2));
      if (bad) {
        box.setAttribute('data-kf-text', 'bad');
        box.querySelectorAll('a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); }, true));
        if (box.tagName === 'A') box.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); }, true);
      } else el.setAttribute('data-kf-text', 'ok');
    }
  }

  function checkText() {
    if (!cfg.text || window.top !== window || !document.body) return;
    if (++textChecks <= 30 && checkPage()) {
      if (window.__kfBlockPage) window.__kfBlockPage(); else location.replace(chrome.runtime.getURL('blocked.html') + '#text');
      return;
    }
    checkSections(document);
  }
  let textTimer = null;
  const scheduleText = () => { clearTimeout(textTimer); textTimer = setTimeout(checkText, 700); };

  // ---------- Beobachten ----------
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); checkImage(e.target); }
  }, { rootMargin: '800px' });

  function watch(el) {
    if (!ready) { queue.push(el); return; }
    if (el.tagName === 'IMG') { if (cfg.active) io.observe(el); }
    else if (el.tagName === 'VIDEO') { if (cfg.video) trackVideo(el); }
  }
  function scan(node) {
    if (node.nodeType !== 1) return;
    if (node.tagName === 'IMG' || node.tagName === 'VIDEO') watch(node);
    if (node.querySelectorAll) node.querySelectorAll('img,video').forEach(watch);
  }

  new MutationObserver(muts => {
    for (const m of muts) {
      if (m.type === 'attributes') {
        const el = m.target;
        if (el.tagName === 'IMG') { el.removeAttribute('data-kf'); el.__kfSrc = null; watch(el); }
        else if (el.tagName === 'VIDEO') { el.removeAttribute('data-kf'); el.__kfOk = 0; sampleVideo(el); }
      } else { m.addedNodes.forEach(scan); if (ready && m.addedNodes.length) scheduleText(); }
    }
  }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset'] });

  scan(root);

  send({ type: 'getPageConfig', host: location.hostname }).then(c => {
    if (c && !c.error) cfg = c;
    if (!cfg.active) root.setAttribute('data-kf-off', '');
    if (!cfg.video) root.setAttribute('data-kf-novideo', '');
    ready = true;
    queue.splice(0).forEach(watch);
    scan(root);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { detectShop(); scheduleText(); });
    else { detectShop(); scheduleText(); }
    window.addEventListener('load', () => detectShop());
  });
})();
