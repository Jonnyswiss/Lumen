import * as esbuild from 'esbuild';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const APP=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const N=[APP+'/node_modules'];
await esbuild.build({entryPoints:[APP+'/build/classifier-src.js'],bundle:true,format:'iife',outfile:APP+'/ui/classifier.js',minify:true,nodePaths:N,define:{'process.env.NODE_ENV':'"production"'},logLevel:'warning'});
await esbuild.build({entryPoints:[APP+'/build/content-preload-src.js'],bundle:true,format:'cjs',platform:'browser',external:['electron'],loader:{'.css':'text'},outfile:APP+'/ui/content-preload.js',logLevel:'warning'});
await esbuild.build({entryPoints:[APP+'/build/qr-src.js'],bundle:true,format:'iife',outfile:APP+'/ui/qr.js',minify:true,nodePaths:N,logLevel:'warning'});
console.log('ok');
await esbuild.build({entryPoints:[APP+'/build/mail-src.js'],bundle:true,platform:'node',format:'cjs',target:'node20',external:['electron'],outfile:APP+'/lib/mail-bundle.js',minify:true,nodePaths:N,logLevel:'warning'});
