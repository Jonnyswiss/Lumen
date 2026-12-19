import { packager } from '@electron/packager';
import { flipFuses, FuseVersion, FuseV1Options } from '@electron/fuses';
import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.LUMEN_OUT || path.join(APP, 'out');
const VERSION = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8')).version;
for (const arch of ['arm64','x64']) {
  const out = await packager({ dir: APP, out: OUT, platform: 'darwin', arch, overwrite: true, asar: false,
    name: 'Lumen', appBundleId: 'ch.lumen.app', appVersion: VERSION, appCategoryType: 'public.app-category.utilities',
    icon: path.join(APP, 'build', 'Lumen.icns'), prune: true,
    ignore: [/^\/build($|\/)/, /^\/node_modules($|\/)/, /^\/out($|\/)/, ...(arch === 'x64' ? [/^\/ki-motor($|\/)/] : [])], electronVersion: '45.8.1', // ki-motor (KI-Hilfe) nur mit Apple-Chip;     // Damit macOS Lumen in der Liste "Standard-Webbrowser" anzeigt
    extendInfo: { NSCameraUsageDescription: 'Lumen braucht die Kamera nur für Videotreffen in Zoom und Messengern, die du in Lumen öffnest, und zum Lesen von QR-Codes. Die Bilder bleiben auf deinem Mac.', NSMicrophoneUsageDescription: 'Lumen braucht das Mikrofon für Videotreffen und Anrufe in Zoom und Messengern, die du in Lumen öffnest, zum Diktieren und für den Sprachassistenten «Hey Lumen». Die Spracherkennung läuft auf deinem Mac, deine Stimme wird nicht gesendet.', NSAppleEventsUsageDescription: 'Lumen zeigt deine Termine aus dem Kalender im Lumen-Kalender an und trägt neue Termine dort ein, wenn du das möchtest. Wenn du die Kontakte verknüpfst, gleicht Lumen sie mit der Kontakte-App ab. Alles bleibt auf deinem Mac.', NSLocationUsageDescription: 'Lumen zeigt das Wetter und die Karte für deinen Standort an. Der Standort bleibt auf deinem Mac.', NSLocationWhenInUseUsageDescription: 'Lumen zeigt das Wetter und die Karte für deinen Standort an. Der Standort bleibt auf deinem Mac.', CFBundleURLTypes: [{ CFBundleURLName: 'Web-Adresse', CFBundleTypeRole: 'Viewer', CFBundleURLSchemes: ['http', 'https'] }], CFBundleDocumentTypes: [{ CFBundleTypeName: 'HTML-Dokument', CFBundleTypeRole: 'Viewer', LSHandlerRank: 'Alternate', LSItemContentTypes: ['public.html', 'public.xhtml'] }] } });
  // Sicherheit: Lumen lässt sich nicht über NODE_OPTIONS oder --inspect von aussen steuern.
  // «Als Node laufen» bleibt an, weil der Wächter (root) so gestartet wird.
  for (const dir of out) {
    await flipFuses(path.join(dir, 'Lumen.app'), {
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false
    });
  }
  console.log(out);
}
