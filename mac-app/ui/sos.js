// Gemeinsam für den Notfall im Browser und im Tagebuch: Wenn-Dann-Pläne und Drang-Welle
// Erwartet: #sosPlans, #waveBtn, #wave, #waveCircle, #waveText, #waveTime, #waveAfter, #waveResult
function lumenPlans(plans, sel) {
  const box = document.getElementById('sosPlans'); if (!box) return;
  box.innerHTML = '';
  const picked = [...(sel.gefuehle || []), ...(sel.ausloeser || [])].map(x => x.toLowerCase());
  let list = (plans || []).filter(p => p.wenn && p.dann);
  const match = list.filter(p => picked.some(x => p.wenn.toLowerCase().includes(x) || x.includes(p.wenn.toLowerCase())));
  if (match.length) list = match;
  const wrap = box.closest('.plans');
  if (wrap) wrap.classList.toggle('hidden', !list.length);
  const h = wrap && wrap.querySelector('.plans-h');
  if (h) h.textContent = match.length ? 'Dein Plan für genau diese Situation' : 'Deine Wenn-Dann-Pläne';
  for (const p of list.slice(0, 4)) {
    const el = document.createElement('div'); el.className = 'plan' + (match.includes(p) ? ' match' : '');
    const a = document.createElement('span'); a.className = 'wenn'; a.textContent = 'Wenn ' + p.wenn + ',';
    const b = document.createElement('span'); b.className = 'dann'; b.textContent = 'dann ' + p.dann + '.';
    el.append(a, ' ', b); box.append(el);
  }
}

let waveTimer = null;
function lumenWave(send, before) {
  const $w = id => document.getElementById(id);
  if (!$w('waveBtn')) return;
  $w('wave').classList.add('hidden'); $w('waveBtn').classList.remove('hidden'); $w('waveResult').textContent = '';
  $w('waveBtn').onclick = () => {
    $w('waveBtn').classList.add('hidden'); $w('wave').classList.remove('hidden'); $w('waveAfter').classList.add('hidden');
    const steps = [
      [0, 'Setz dich hin. Spür deine Füsse auf dem Boden.'],
      [20, 'Nimm den Drang wahr, ohne ihm zu folgen. Wo spürst du ihn im Körper?'],
      [50, 'Stell ihn dir als Welle vor. Sie steigt, aber du stehst sicher.'],
      [80, 'Atme ruhig weiter. Die Welle erreicht ihren Höhepunkt.'],
      [110, 'Sie wird schon schwächer. Du musst nichts tun, nur da bleiben.'],
      [140, window.lumenAusrichtung === 'ohne' ? 'Du bist stärker als dieser Moment.' : 'Jesus, ich vertraue auf dich.'],
      [165, 'Die Welle läuft aus. Du bist noch da, und du bist frei.']];
    let t = 0; const total = 180;
    clearInterval(waveTimer);
    const tick = () => {
      const phase = t % 10; // 4 s ein, 6 s aus
      const inhale = phase < 4;
      $w('waveCircle').className = 'wave-c ' + (inhale ? 'in' : 'out');
      $w('waveCircle').textContent = inhale ? 'einatmen' : 'ausatmen';
      const st = steps.filter(s => s[0] <= t).pop(); $w('waveText').textContent = st[1];
      const left = total - t; $w('waveTime').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
      if (t >= total) {
        clearInterval(waveTimer);
        $w('waveCircle').className = 'wave-c'; $w('waveCircle').textContent = '✓';
        $w('waveText').textContent = 'Geschafft. Wie stark ist der Drang jetzt?';
        const box = $w('waveAfter'); box.classList.remove('hidden'); box.innerHTML = '';
        for (let i = 0; i <= 10; i++) {
          const b = document.createElement('button'); b.textContent = i;
          b.onclick = () => {
            send({ drangNachher: i });
            box.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
            const v = before();
            $w('waveResult').textContent = v ? `Vorher ${v}, jetzt ${i}. ` + (i < v ? 'Siehst du? Der Drang geht vorbei.' : 'Bleib dran, mach die Welle ruhig noch einmal.') : `Jetzt ${i} von 10.`;
            $w('waveBtn').textContent = 'Noch eine Welle begleiten'; $w('waveBtn').classList.remove('hidden');
          };
          box.append(b);
        }
      }
      t++;
    };
    tick(); waveTimer = setInterval(tick, 1000);
  };
}
