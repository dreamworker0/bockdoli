/**
 * generate-screenshots.ts
 * PWA manifest용 스크린샷 자동 생성
 *
 * 사용법:
 *   1. 개발 서버 실행: npm run dev
 *   2. npx tsx scripts/generate-screenshots.ts
 *
 * 의존성:
 *   - @playwright/test (devDep — 이미 설치됨)
 *   - sharp (devDep)
 */
import { chromium, type Page } from '@playwright/test';
import sharp from 'sharp';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_URL = 'http://localhost:5173';
const OUTPUT_DIR = path.resolve(__dirname, '../public/icons');

interface ScreenshotConfig {
    viewport: { width: number; height: number };
    outputName: string;
    label: string;
}

const SCREENSHOTS: ScreenshotConfig[] = [
    {
        viewport: { width: 390, height: 844 },
        outputName: 'screenshot-mobile.webp',
        label: '모바일 뷰 (390×844)',
    },
    {
        viewport: { width: 1280, height: 800 },
        outputName: 'screenshot-desktop.webp',
        label: '데스크톱 뷰 (1280×800)',
    },
];

async function captureScreenshot(
    page: Page,
    config: ScreenshotConfig,
): Promise<void> {
    const { viewport, outputName, label } = config;

    console.log(`📸 캡처 중: ${label}...`);
    await page.setViewportSize(viewport);
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });

    // 애니메이션·데이터 로드 대기
    await page.waitForTimeout(2000);

    const pngBuffer = await page.screenshot({ type: 'png' });

    // WebP로 변환 (품질 85 — 파일 크기 최적화)
    const outPath = path.join(OUTPUT_DIR, outputName);
    await sharp(pngBuffer)
        .webp({ quality: 85 })
        .toFile(outPath);

    console.log(`  ✅ 저장: ${outPath}`);
}

async function main() {
    console.log('🚀 PWA 스크린샷 생성 시작\n');

    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
        locale: 'ko-KR',
        colorScheme: 'light',
    });
    const page = await context.newPage();

    for (const config of SCREENSHOTS) {
        await captureScreenshot(page, config);
    }

    await browser.close();
    console.log('\n✨ 완료! public/icons/ 에 스크린샷이 저장되었습니다.');
    console.log('💡 manifest.json의 screenshots 배열을 확인해주세요.');
}

main().catch((err) => {
    console.error('❌ 스크린샷 생성 실패:', err);
    process.exit(1);
});
