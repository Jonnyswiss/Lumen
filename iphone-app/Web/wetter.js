const $ = id => document.getElementById(id), W = window.lumen.wetter;
let map = null, marker = null, CODES = {}, cur = null;
const TAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const code = c => CODES[c] || ['', '🌡️'];
function karte(lat, lon) {
  if (!window.L) return;
  if (!map) {
    map = L.map('karte', { zoomControl: true }).setView([lat, lon], 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    L.Icon.Default.imagePath = 'karte/images/';
  } else map.setView([lat, lon], 12);
  if (marker) marker.remove();
  marker = L.marker([lat, lon]).addTo(map);
}
function zeige(r) {
  if (!r) return;
  CODES = r.codes || CODES; cur = r.ort;
  if (!r.ort) { $('leer').classList.remove('hidden'); $('inhalt').classList.add('hidden'); return; }
  $('leer').classList.add('hidden'); $('inhalt').classList.remove('hidden');
  $('ort').textContent = r.ort.name;
  karte(r.ort.lat, r.ort.lon);
  const d = r.daten; if (!d) { $('jTxt').textContent = 'Vorhersage gerade nicht erreichbar.'; return; }
  const c = d.current; const k = code(c.weather_code);
  $('jIc').textContent = c.is_day === 0 && c.weather_code <= 1 ? '🌙' : k[1];
  $('jT').textContent = Math.round(c.temperature_2m) + '°';
  $('jTxt').textContent = `${k[0]} · gefühlt ${Math.round(c.apparent_temperature)}° · Wind ${Math.round(c.wind_speed_10m)} km/h`;
  const std = $('std'); std.innerHTML = '';
  const now = new Date(c.time).getTime(), H = d.hourly;
  let n = 0;
  for (let i = 0; i < H.time.length && n < 12; i++) {
    const t = new Date(H.time[i]).getTime(); if (t < now - 3600e3 + 1) continue; n++;
    const el = document.createElement('div');
    el.innerHTML = '<span></span><i></i><b></b>';
    el.querySelector('span').textContent = H.time[i].slice(11, 13) + ' Uhr';
    el.querySelector('i').textContent = code(H.weather_code[i])[1];
    el.querySelector('b').textContent = Math.round(H.temperature_2m[i]) + '°';
    std.append(el);
  }
  const tage = $('tage'); tage.innerHTML = '<div class="label">7 Tage</div>';
  const D = d.daily;
  D.time.forEach((t, i) => {
    const el = document.createElement('div'); el.className = 't';
    const dt = new Date(t + 'T12:00');
    el.innerHTML = '<span></span><i></i><span></span><div class="bar"></div><span></span><em></em>';
    const sp = el.querySelectorAll('span');
    sp[0].textContent = i === 0 ? 'Heute' : TAG[dt.getDay()] + ' ' + dt.getDate() + '.';
    el.querySelector('i').textContent = code(D.weather_code[i])[1];
    sp[1].textContent = Math.round(D.temperature_2m_min[i]) + '°'; sp[2].textContent = Math.round(D.temperature_2m_max[i]) + '°';
    el.querySelector('em').textContent = D.precipitation_probability_max[i] != null ? D.precipitation_probability_max[i] + '%' : '';
    el.title = code(D.weather_code[i])[0];
    tage.append(el);
  });
}
function standort() {
  $('geoErr').textContent = '';
  if (!navigator.geolocation) { $('geoErr').textContent = 'Standort ist hier nicht verfügbar. Bitte einen Ort suchen.'; return; }
  $('hier').textContent = '📍 Suche Standort …';
  navigator.geolocation.getCurrentPosition(async p => {
    $('hier').textContent = '📍 Mein Standort';
    if (cur && cur.auto && Math.abs(cur.lat - p.coords.latitude) < 0.02 && Math.abs(cur.lon - p.coords.longitude) < 0.02) return;
    zeige(await W('setOrt', { lat: p.coords.latitude, lon: p.coords.longitude, auto: true }));
  }, err => {
    $('hier').textContent = '📍 Mein Standort';
    $('leer').classList.remove('hidden');
    $('geoErr').textContent = err.code === 1 ? 'Der Standort wurde nicht erlaubt. Du kannst ihn in den iPhone-Einstellungen unter Datenschutz → Ortungsdienste für Lumen einschalten, oder oben einen Ort suchen.' : 'Der Standort konnte nicht bestimmt werden. Bitte oben einen Ort suchen.';
    { const p = $('leer').querySelector('p'); if (p && p.id !== 'geoErr') p.style.display = 'none'; $('geoErr').className = ''; }
  }, { timeout: 15000, maximumAge: 10 * 60000 });
}
$('hier').onclick = standort;
let st = null;
$('q').oninput = () => {
  clearTimeout(st); const q = $('q').value.trim();
  if (q.length < 2) { $('treffer').classList.add('hidden'); return; }
  st = setTimeout(async () => {
    const r = await W('suche', q), box = $('treffer'); box.innerHTML = '';
    for (const x of r || []) {
      const b = document.createElement('button'); b.textContent = x.name + ' '; const sm = document.createElement('small'); sm.textContent = x.region; b.append(sm);
      b.onclick = async () => { box.classList.add('hidden'); $('q').value = ''; zeige(await W('setOrt', { lat: x.lat, lon: x.lon, name: x.name })); };
      box.append(b);
    }
    box.classList.toggle('hidden', !(r || []).length);
  }, 350);
};
W('get').then(r => { zeige(r); if (!r || !r.ort || r.ort.auto) standort(); });
document.getElementById('grossKarte').onclick = () => window.lumen.ui('openKarte');
