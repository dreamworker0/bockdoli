import sharp from 'sharp';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const publicDir = join(scriptDir, '..', 'public');
const iconsDir = join(publicDir, 'icons');
const svgPath = join(iconsDir, 'icon-512.svg');

await mkdir(iconsDir, { recursive: true });

const svg = await readFile(svgPath);

await copyFile(svgPath, join(publicDir, 'favicon.svg'));
console.log('✅ favicon.svg generated');

await sharp(svg).resize(32, 32).png().toFile(join(publicDir, 'favicon-32x32.png'));
console.log('✅ favicon-32x32.png generated');

await sharp(svg).resize(180, 180).png().toFile(join(publicDir, 'apple-touch-icon.png'));
console.log('✅ apple-touch-icon.png generated');

// 180은 /apple-touch-icon.png로만 배포한다 (icons/icon-180.png은 동일 바이트 중복이라 제거)
for (const size of [192, 512] as const) {
    const output = `icon-${size}.png`;
    await sharp(svg).resize(size, size).png().toFile(join(iconsDir, output));
    console.log(`✅ ${output} generated`);
}

const maskableSvg = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#3b82f6"/>
      <stop offset="100%" stop-color="#1d4ed8"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <g transform="translate(61.44 61.44) scale(0.76)">
    <path d="M140 385h232M160 385V215l96-72 96 72v170"
          fill="none" stroke="white" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="220" y="300" width="72" height="85" rx="10" fill="white" opacity="0.9"/>
    <rect x="195" y="230" width="48" height="40" rx="8" fill="white" opacity="0.6"/>
    <rect x="269" y="230" width="48" height="40" rx="8" fill="white" opacity="0.6"/>
    <rect x="320" y="100" width="90" height="110" rx="14" fill="white" opacity="0.88"/>
    <line x1="338" y1="128" x2="392" y2="128" stroke="#3b82f6" stroke-width="5" stroke-linecap="round"/>
    <line x1="338" y1="148" x2="384" y2="148" stroke="#93c5fd" stroke-width="5" stroke-linecap="round"/>
    <line x1="338" y1="168" x2="376" y2="168" stroke="#93c5fd" stroke-width="5" stroke-linecap="round"/>
    <line x1="338" y1="188" x2="368" y2="188" stroke="#bfdbfe" stroke-width="5" stroke-linecap="round"/>
  </g>
</svg>`);

await sharp(maskableSvg).png().toFile(join(iconsDir, 'icon-maskable-512.png'));
console.log('✅ icon-maskable-512.png generated');

const ogSvg = await readFile(join(scriptDir, 'share-card.svg'));
await sharp(ogSvg).png().toFile(join(publicDir, 'og-image.png'));
console.log('✅ og-image.png generated');
