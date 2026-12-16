import { packager } from '@electron/packager';
for (const arch of ['arm64','x64']) {
  const out = await packager({ dir: '/tmp/work/app', out: '/tmp/work/out', platform: 'darwin', arch, overwrite: true, asar: false,
    name: 'Lumen', appBundleId: 'ch.lumen.app', appVersion: '1.2.0', appCategoryType: 'public.app-category.utilities',
    icon: '/tmp/work/app/build/Lumen.icns', prune: true,
    ignore: [/^\/build($|\/)/, /^\/node_modules($|\/)/], electronVersion: '45.7.0', protocols: [{ name: 'Web', schemes: ['http', 'https'] }] });
  console.log(out);
}
