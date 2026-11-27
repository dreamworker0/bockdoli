import sharp from 'sharp';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const publicDir = join(scriptDir, '..', 'public');
const iconsDir = join(publicDir, 'icons');

await mkdir(iconsDir, { recursive: true });

// ── 브랜드 마크 (2026-11 통일) ─────────────────────────────────────
// 공유 이미지(scripts/share-card.svg)의 근무표 카드에서 따온 2×2 근무 칸:
// 주간(해) · 야간(달) / 휴무(—) · 주간(해). 배경도 공유 이미지와 같은 남색 그라데이션.
// 이 스크립트가 단일 원본이다 — public/icons/icon-512.svg 와 favicon.svg 를 직접 쓴다.
const BG_STOPS = `
      <stop offset="0%" stop-color="#112b59"/>
      <stop offset="100%" stop-color="#234f91"/>`;

const sun = (cx: number, cy: number) => `
    <rect x="${cx - 70}" y="${cy - 70}" width="140" height="140" rx="32" fill="#ffe8aa"/>
    <g transform="translate(${cx} ${cy})" stroke="#89500f" stroke-width="11" stroke-linecap="round">
      <circle r="23" fill="#89500f" stroke="none"/>
      <path d="M0-50v12M0 38v12M-50 0h12M38 0h12M-35-35l8.5 8.5M26.5 26.5l8.5 8.5M-35 35l8.5-8.5M26.5-26.5l8.5-8.5"/>
    </g>`;

const moon = (cx: number, cy: number) => `
    <rect x="${cx - 70}" y="${cy - 70}" width="140" height="140" rx="32" fill="#dce3ff"/>
    <path d="M${cx + 8} ${cy - 40}a40 40 0 1 0 32 62a44 44 0 0 1-32-62Z" fill="#4758a3"/>`;

const off = (cx: number, cy: number) => `
    <rect x="${cx - 70}" y="${cy - 70}" width="140" height="140" rx="32" fill="#edf1f5"/>
    <path d="M${cx - 26} ${cy}h52" stroke="#93a0b2" stroke-width="12" stroke-linecap="round"/>`;

// 512 캔버스 기준 칸 중심: 170 / 342 (칸 140, 간격 32, 바깥 여백 100)
const TILES = `${sun(170, 170)}${moon(342, 170)}${off(170, 342)}${sun(342, 342)}`;

// 작은 크기(파비콘 16~32px, 화면 헤더 로고)용 단순형 — 빛살을 빼고 칸·기호를 키운다.
// 32px에서 빛살이 뭉개져 해가 얼룩처럼 보였다.
const simpleTile = (cx: number, cy: number, fill: string, mark: string) => `
    <rect x="${cx - 80}" y="${cy - 80}" width="160" height="160" rx="36" fill="${fill}"/>${mark}`;
const SIMPLE_TILES = [
    simpleTile(164, 164, '#ffe8aa', `<circle cx="164" cy="164" r="42" fill="#89500f"/>`),
    simpleTile(348, 164, '#dce3ff', `<path d="M358 112a54 54 0 1 0 44 84a60 60 0 0 1-44-84Z" fill="#4758a3"/>`),
    simpleTile(164, 348, '#edf1f5', `<path d="M128 348h72" stroke="#93a0b2" stroke-width="20" stroke-linecap="round"/>`),
    simpleTile(348, 348, '#ffe8aa', `<circle cx="348" cy="348" r="42" fill="#89500f"/>`),
].join('');

const wrap = (rx: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">${BG_STOPS}
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${rx}" fill="url(#bg)"/>${body}
</svg>
`;

const iconSvg = wrap(112, TILES);
const smallSvg = wrap(112, SIMPLE_TILES);

// maskable: 배경을 꽉 채우고 내용은 안전 영역(가운데 80%) 안으로 축소한다.
const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">${BG_STOPS}
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <g transform="translate(61.44 61.44) scale(0.76)">${TILES}
  </g>
</svg>
`;

await writeFile(join(iconsDir, 'icon-512.svg'), iconSvg);
console.log('✅ icons/icon-512.svg generated');

// favicon.svg 는 브라우저 탭(16~32px)과 화면 헤더 로고(BrandLogo 작은 크기)에 쓰인다 → 단순형.
await writeFile(join(publicDir, 'favicon.svg'), smallSvg);
console.log('✅ favicon.svg generated');

const svg = Buffer.from(iconSvg);

await sharp(Buffer.from(smallSvg)).resize(32, 32).png().toFile(join(publicDir, 'favicon-32x32.png'));
console.log('✅ favicon-32x32.png generated');

await sharp(svg).resize(180, 180).png().toFile(join(publicDir, 'apple-touch-icon.png'));
console.log('✅ apple-touch-icon.png generated');

// 180은 /apple-touch-icon.png로만 배포한다 (icons/icon-180.png은 동일 바이트 중복이라 제거)
for (const size of [192, 512] as const) {
    const output = `icon-${size}.png`;
    await sharp(svg).resize(size, size).png().toFile(join(iconsDir, output));
    console.log(`✅ ${output} generated`);
}

await sharp(Buffer.from(maskableSvg)).png().toFile(join(iconsDir, 'icon-maskable-512.png'));
console.log('✅ icon-maskable-512.png generated');

// 공유 이미지는 폰트(Malgun Gothic)에 따라 결과가 달라진다 — 원본을 바꿨을 때만 다시 만든다:
//   npx tsx scripts/generate-icons.ts --og
if (process.argv.includes('--og')) {
    const ogSvg = await readFile(join(scriptDir, 'share-card.svg'));
    await sharp(ogSvg).png().toFile(join(publicDir, 'og-image.png'));
    console.log('✅ og-image.png generated');
}
