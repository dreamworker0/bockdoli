/**
 * 번들 크기 모니터링 스크립트
 * 빌드 후 dist/ 산출물을 계측해 예산 초과 시 경고 (postbuild에서 자동 실행)
 *
 * 지표가 4개인 이유:
 *   - initialJs : index.html이 직접 요청하는 JS 합계. 첫 로딩에 실제로 내려가는 양이라
 *                 사용자 체감과 가장 가까운 수치다. 전체 합계는 이걸 감춘다.
 *   - totalJs   : 모든 청크 합계. 지연 로딩분까지 포함한 전체 규모 추이.
 *   - css       : CSS 합계.
 *   - maxChunk  : 최대 단일 청크. 공용 청크에 무거운 라이브러리가 섞여 들어오는 것을 잡는다.
 *
 * 예산은 2026-08 실측(초기 394.8KB / 전체 2271.7KB / CSS 137.5KB / 최대 563.7KB)에
 * 약 10% 여유를 둔 값이다. 기본은 경고만 한다.
 * 2026-12: 전체 JS만 재설정 — firebase 13 등 의존성 업데이트로 2402.6KB(96%)가 됐다. 증가분은
 *   지연 로딩 청크라 첫 로딩에는 영향이 없어, 실측 +10%인 2650KB로 올렸다. 같은 때 Storage를
 *   firebase-db에서 떼어내 최대 청크는 591.6KB → 570.1KB로 줄였다(예산 620KB 유지).
 *   초기 로딩 JS 예산(440KB)은 회귀 가드라 손대지 않는다.
 * BUNDLE_BUDGET_STRICT=1 이면 예산 초과(또는 산출물 없음) 시 exit 1 — PR CI(ci.yml)에서만 켠다.
 * 배포·미리보기 워크플로는 경고 모드로 두어 번들 크기 때문에 긴급 배포가 막히지 않게 한다.
 *
 * ⚠️ initialJs가 특히 중요하다 — Firestore(약 560KB)를 로그인 이후로 지연시켜 확보한
 *    수치다. eager 모듈에서 lib/firebaseDb를 정적 import하면 즉시 되돌아가므로,
 *    이 예산이 그 회귀를 잡는 가드다.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const ASSETS_DIR = path.join(DIST_DIR, 'assets');

// 예산 설정 (바이트)
const BUDGETS = {
    initialJs: 440 * 1024,   // 초기 로딩 JS: 440KB
    totalJs: 2650 * 1024,    // 전체 JS: 2650KB (2026-12 재설정)
    css: 155 * 1024,         // CSS 전체: 155KB
    maxChunk: 620 * 1024,    // 최대 단일 청크: 620KB (firebase-db)
};

/** 예산 초과 시 빌드를 실패시킬지 (PR CI 전용) */
const STRICT = process.env.BUNDLE_BUDGET_STRICT === '1';

function formatSize(bytes) {
    return (bytes / 1024).toFixed(1) + ' KB';
}

/** index.html이 직접 참조하는 에셋 경로 (script src / link href) */
function getInitialAssets() {
    const htmlPath = path.join(DIST_DIR, 'index.html');
    if (!fs.existsSync(htmlPath)) return [];
    const html = fs.readFileSync(htmlPath, 'utf-8');
    return [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m => m[1]);
}

function getFileSizes(dir) {
    const result = { js: [], css: [] };
    const files = fs.readdirSync(dir);
    for (const file of files) {
        const filePath = path.join(dir, file);
        const stat = fs.statSync(filePath);
        if (!stat.isFile()) continue;
        const ext = path.extname(file).toLowerCase();
        if (ext === '.js') result.js.push({ name: file, size: stat.size });
        else if (ext === '.css') result.css.push({ name: file, size: stat.size });
    }
    return result;
}

/** 예산 대비 결과 한 줄 출력 후 초과 여부 반환 */
function report(label, actual, budget) {
    const pct = ((actual / budget) * 100).toFixed(0);
    const over = actual > budget;
    const mark = over ? '⚠️ ' : '✅';
    console.log(`   ${mark} ${label.padEnd(16)} ${formatSize(actual).padStart(10)} / ${formatSize(budget).padStart(10)}  (${pct}%)`);
    return over;
}

function main() {
    console.log('\n📦 번들 크기 리포트');
    console.log('─'.repeat(60));

    if (!fs.existsSync(ASSETS_DIR)) {
        console.warn('⚠️  dist/assets 디렉터리가 없습니다. 먼저 빌드를 실행하세요.');
        process.exit(STRICT ? 1 : 0);
    }

    const files = getFileSizes(ASSETS_DIR);
    const initialRefs = getInitialAssets();
    const initialSet = new Set(initialRefs.map(r => path.basename(r)));

    const initialJs = files.js.filter(f => initialSet.has(f.name));
    const initialJsTotal = initialJs.reduce((s, f) => s + f.size, 0);
    const totalJs = files.js.reduce((s, f) => s + f.size, 0);
    const totalCss = files.css.reduce((s, f) => s + f.size, 0);
    const largest = files.js.reduce((a, f) => (f.size > (a?.size ?? 0) ? f : a), null);

    // 초기 로딩 상세 (큰 순서)
    console.log(`\n🚀 초기 로딩 JS (${initialJs.length}개 — index.html이 직접 요청)`);
    initialJs.sort((a, b) => b.size - a.size)
        .forEach(f => console.log(`   ${formatSize(f.size).padStart(10)}  ${f.name}`));

    // 지연 로딩 상위 5개만 (전체 목록은 노이즈)
    const lazy = files.js.filter(f => !initialSet.has(f.name)).sort((a, b) => b.size - a.size);
    console.log(`\n💤 지연 로딩 JS (${lazy.length}개, 합계 ${formatSize(totalJs - initialJsTotal)}) — 상위 5개`);
    lazy.slice(0, 5).forEach(f => console.log(`   ${formatSize(f.size).padStart(10)}  ${f.name}`));

    console.log(`\n🎨 CSS (${files.css.length}개)`);
    files.css.sort((a, b) => b.size - a.size)
        .forEach(f => console.log(`   ${formatSize(f.size).padStart(10)}  ${f.name}`));

    // 예산 판정
    console.log('\n📊 예산 대비');
    const over = [
        report('초기 로딩 JS', initialJsTotal, BUDGETS.initialJs),
        report('전체 JS', totalJs, BUDGETS.totalJs),
        report('CSS', totalCss, BUDGETS.css),
        report('최대 단일 청크', largest ? largest.size : 0, BUDGETS.maxChunk),
    ].some(Boolean);

    if (largest) console.log(`      ↳ 최대 청크: ${largest.name}`);

    console.log('─'.repeat(60));
    if (over) {
        console.log('⚠️  예산을 초과한 항목이 있습니다. 번들 최적화를 검토하세요.\n');
        if (STRICT) {
            console.error('❌ BUNDLE_BUDGET_STRICT=1 — 예산 초과로 실패 처리합니다. 의도한 증가라면 BUDGETS를 근거와 함께 조정하세요.');
            process.exit(1);
        }
    } else {
        console.log('✅ 모든 번들 크기가 예산 이내입니다.\n');
    }
}

main();
