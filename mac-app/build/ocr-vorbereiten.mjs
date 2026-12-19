// Texterkennung (OCR): tesseract.js (Apache-2.0), WebAssembly-Kern und Sprachdaten (tessdata 4.0.0_best_int, Apache-2.0)
// für Deutsch, Französisch, Italienisch und Englisch nach ui/ocr/ kopieren. Kommt aus node_modules (fest in package-lock),
// nicht im Git. Lumen lädt zur Laufzeit nie etwas nach. Gemeinsam genutzt von Dateitresor, Scannen und PDF-Bearbeiter (ui/ocr.js).
import fs from 'node:fs'; import path from 'node:path';
export function ocrVorbereiten(APP) {
  const NM = path.join(APP, 'node_modules'), ZIEL = path.join(APP, 'ui', 'ocr');
  fs.mkdirSync(path.join(ZIEL, 'lang'), { recursive: true });
  const kopie = (von, nach) => fs.copyFileSync(path.join(NM, von), path.join(ZIEL, nach));
  kopie('tesseract.js/dist/tesseract.min.js', 'tesseract.min.js');
  kopie('tesseract.js/dist/worker.min.js', 'worker.min.js');
  // Nur die LSTM-Kerne (mit und ohne SIMD); die Datei .wasm.js enthält das WebAssembly selbst
  for (const k of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js']) kopie('tesseract.js-core/' + k, k);
  for (const l of ['deu', 'eng', 'fra', 'ita']) kopie(`@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`, `lang/${l}.traineddata.gz`);
  fs.writeFileSync(path.join(ZIEL, 'LIZENZEN.txt'), 'tesseract.js, tesseract.js-core: Apache License 2.0 (https://github.com/naptha/tesseract.js)\nTesseract-Sprachdaten (tessdata): Apache License 2.0 (https://github.com/tesseract-ocr/tessdata)\n');
}
