import * as esbuild from 'esbuild';
const N=['/tmp/work/app/node_modules'];
await esbuild.build({entryPoints:['/tmp/work/app/build/classifier-src.js'],bundle:true,format:'iife',outfile:'/tmp/work/app/ui/classifier.js',minify:true,nodePaths:N,define:{'process.env.NODE_ENV':'"production"'},logLevel:'warning'});
await esbuild.build({entryPoints:['/tmp/work/app/build/content-preload-src.js'],bundle:true,format:'cjs',platform:'browser',external:['electron'],loader:{'.css':'text'},outfile:'/tmp/work/app/ui/content-preload.js',logLevel:'warning'});
console.log('ok');
