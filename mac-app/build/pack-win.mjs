// Baut Lumen für Windows (x64): node build/pack-win.mjs  → out/Lumen-win32-x64/
// Läuft auf dem Windows-Rechner von GitHub (Symbol und Versionsangaben in Lumen.exe brauchen Windows).
import { packager } from '@electron/packager';
import { flipFuses, FuseVersion, FuseV1Options } from '@electron/fuses';
import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.LUMEN_OUT || path.join(APP, 'out');
const VERSION = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8')).version;
const out = await packager({ dir: APP, out: OUT, platform: 'win32', arch: 'x64', overwrite: true, asar: false,
  name: 'Lumen', executableName: 'Lumen', appVersion: VERSION, buildVersion: VERSION, appCopyright: 'Lumen',
  icon: path.join(APP, 'build', 'Lumen.ico'), prune: true,
  ignore: [/^[\/\\]build($|[\/\\])/, /^[\/\\]node_modules($|[\/\\])/, /^[\/\\]out($|[\/\\])/, /^[\/\\]ki-motor($|[\/\\])/], electronVersion: '45.8.1',
  win32metadata: { CompanyName: 'Lumen', ProductName: 'Lumen', FileDescription: 'Lumen', OriginalFilename: 'Lumen.exe', InternalName: 'Lumen' } });
// Sicherheit wie am Mac: keine Steuerung über NODE_OPTIONS oder --inspect; «Als Node laufen» bleibt für den Wächter an
for (const dir of out) {
  await flipFuses(path.join(dir, 'Lumen.exe'), {
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: true,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false
  });
}
console.log(out);
