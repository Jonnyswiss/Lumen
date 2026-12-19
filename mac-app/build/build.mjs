import * as esbuild from 'esbuild';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const APP=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const N=[APP+'/node_modules'];
// Wischgesten: Kopie in ui/ui-preload.js aus lib/wischen.js nachführen (Sandbox-Preload kann keine eigenen Dateien laden)
{ const fs=await import('node:fs'); const up=APP+'/ui/ui-preload.js'; const t=fs.readFileSync(up,'utf8'); const w=fs.readFileSync(APP+'/lib/wischen.js','utf8');
  const a=t.indexOf('// WISCHEN-START'), b=t.indexOf('// WISCHEN-ENDE'); if(a<0||b<0) throw new Error('Wischen-Block fehlt in ui-preload.js');
  const kopf=t.slice(a,t.indexOf('\n',a)+1); fs.writeFileSync(up,t.slice(0,a)+kopf+w+t.slice(b)); }
await esbuild.build({entryPoints:[APP+'/build/classifier-src.js'],bundle:true,format:'iife',outfile:APP+'/ui/classifier.js',minify:true,nodePaths:N,define:{'process.env.NODE_ENV':'"production"'},logLevel:'warning'});
await esbuild.build({entryPoints:[APP+'/build/content-preload-src.js'],bundle:true,format:'cjs',platform:'browser',external:['electron'],loader:{'.css':'text'},outfile:APP+'/ui/content-preload.js',logLevel:'warning'});
await esbuild.build({entryPoints:[APP+'/build/pdfwerk-src.js'],bundle:true,format:'esm',platform:'browser',outfile:APP+'/ui/pdfwerk.js',minify:true,nodePaths:N,define:{'process.env.NODE_ENV':'"production"'},logLevel:'warning'});
await esbuild.build({entryPoints:[APP+'/build/qr-src.js'],bundle:true,format:'iife',outfile:APP+'/ui/qr.js',minify:true,nodePaths:N,logLevel:'warning'});
await esbuild.build({entryPoints:[APP+'/build/diktat-src.js'],bundle:true,format:'iife',outfile:APP+'/ui/diktat-whisper.js',minify:true,nodePaths:N,logLevel:'warning'});
{ const { diktatVorbereiten } = await import('./diktat-modell.mjs'); await diktatVorbereiten(APP); }
{ const { ocrVorbereiten } = await import('./ocr-vorbereiten.mjs'); ocrVorbereiten(APP); }
// KI-Hilfe: llama.cpp für Apple-Chip (das Modell selbst lädt erst, wer die KI einschaltet)
if (process.platform !== 'win32') { const { kiMotorVorbereiten } = await import('./ki-motor.mjs'); await kiMotorVorbereiten(APP, (process.env.LUMEN_KI_PLATTFORM || 'mac-arm64-metal').split(',')); }
console.log('ok');
await esbuild.build({entryPoints:[APP+'/build/mail-src.js'],bundle:true,platform:'node',format:'cjs',target:'node20',external:['electron'],outfile:APP+'/lib/mail-bundle.js',minify:true,nodePaths:N,logLevel:'warning'});
await esbuild.build({entryPoints:[APP+'/build/werbeblocker-src.js'],bundle:true,platform:'node',format:'cjs',target:'node20',outfile:APP+'/lib/werbeblocker-bundle.js',minify:true,nodePaths:N,logLevel:'warning'});
