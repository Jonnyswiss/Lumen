import { packager } from '@electron/packager';
import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.LUMEN_OUT || path.join(APP, 'out');
const VERSION = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8')).version;
for (const arch of ['arm64','x64']) {
  const out = await packager({ dir: APP, out: OUT, platform: 'darwin', arch, overwrite: true, asar: false,
    name: 'Lumen', appBundleId: 'ch.lumen.app', appVersion: VERSION, appCategoryType: 'public.app-category.utilities',
    icon: path.join(APP, 'build', 'Lumen.icns'), prune: true,
    ignore: [/^\/build($|\/)/, /^\/node_modules($|\/)/, /^\/out($|\/)/], electronVersion: '45.7.0',     // Damit macOS Lumen in der Liste "Standard-Webbrowser" anzeigt
    extendInfo: { NSAppleEventsUsageDescription: 'Lumen zeigt deine Termine aus dem Kalender im Lumen-Kalender an.', NSLocationUsageDescription: 'Lumen zeigt das Wetter und die Karte für deinen Standort an. Der Standort bleibt auf deinem Mac.', NSLocationWhenInUseUsageDescription: 'Lumen zeigt das Wetter und die Karte für deinen Standort an. Der Standort bleibt auf deinem Mac.', CFBundleURLTypes: [{ CFBundleURLName: 'Web-Adresse', CFBundleTypeRole: 'Viewer', CFBundleURLSchemes: ['http', 'https'] }], CFBundleDocumentTypes: [{ CFBundleTypeName: 'HTML-Dokument', CFBundleTypeRole: 'Viewer', LSHandlerRank: 'Alternate', LSItemContentTypes: ['public.html', 'public.xhtml'] }] } });
  console.log(out);
}
