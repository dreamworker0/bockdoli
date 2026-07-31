# Brand, Social, and PWA Assets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기존 복돌이 SVG 브랜드를 기준으로 파비콘, 소셜 공유 이미지, iOS·Android PWA 설치 이미지를 완전하게 구성한다.

**Architecture:** `public/icons/icon-512.svg`를 단일 원본으로 유지하고 `scripts/generate-icons.ts`가 모든 PNG와 파생 SVG를 결정적으로 생성한다. 정적 HTML 메타데이터와 `public/manifest.json`은 생성된 자산을 직접 참조하며, 별도 런타임 코드나 새 패키지를 추가하지 않는다.

**Tech Stack:** TypeScript, Sharp, Vite 8, vite-plugin-pwa, Web App Manifest

## Global Constraints

- Node.js 22로 모든 생성·검증·빌드 명령을 실행한다.
- 새 npm 라이브러리를 추가하지 않는다.
- 기존 `public/icons/icon-512.svg`의 건물·근무표 마크 형태를 변경하지 않는다.
- canonical URL은 `https://bockdoli.web.app/`를 사용한다.
- 기존 PWA 스크린샷, 앱 내부 UI, Firebase 배포는 범위에서 제외한다.

---

### Task 1: 결정적 브랜드 자산 생성

**Files:**
- Modify: `scripts/generate-icons.ts`
- Create: `public/favicon.svg` (스크립트 생성)
- Create: `public/favicon-32x32.png` (스크립트 생성)
- Create: `public/apple-touch-icon.png` (스크립트 생성)
- Modify: `public/icons/icon-180.png` (스크립트 재생성)
- Modify: `public/icons/icon-192.png` (스크립트 재생성)
- Modify: `public/icons/icon-512.png` (스크립트 재생성)
- Create: `public/icons/icon-maskable-512.png` (스크립트 생성)
- Create: `public/og-image.png` (스크립트 생성)

**Interfaces:**
- Consumes: `public/icons/icon-512.svg`
- Produces: 브라우저·iOS·PWA·소셜 메타데이터가 참조할 정적 이미지 파일

- [ ] **Step 1: 현재 누락된 자산을 확인해 실패 기준을 기록한다**

Run:

```powershell
$required = @(
  'public/favicon.svg',
  'public/favicon-32x32.png',
  'public/apple-touch-icon.png',
  'public/icons/icon-maskable-512.png',
  'public/og-image.png'
)
$missing = $required | Where-Object { -not (Test-Path -LiteralPath $_) }
if ($missing.Count -eq 0) { throw 'Expected missing brand assets before implementation' }
$missing
```

Expected: 위 파일 중 하나 이상이 출력된다.

- [ ] **Step 2: 생성 스크립트를 확장한다**

`scripts/generate-icons.ts`가 다음 작업을 수행하게 한다.

```ts
import sharp from 'sharp';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const publicDir = join(scriptDir, '..', 'public');
const iconsDir = join(publicDir, 'icons');
const svgPath = join(iconsDir, 'icon-512.svg');
const svg = await readFile(svgPath);
const svgDataUrl = `data:image/svg+xml;base64,${svg.toString('base64')}`;

await mkdir(iconsDir, { recursive: true });
await copyFile(svgPath, join(publicDir, 'favicon.svg'));

for (const size of [180, 192, 512] as const) {
  const output = size === 180 ? 'icon-180.png' : `icon-${size}.png`;
  await sharp(svg).resize(size, size).png().toFile(join(iconsDir, output));
}

await sharp(svg).resize(32, 32).png().toFile(join(publicDir, 'favicon-32x32.png'));
await sharp(svg).resize(180, 180).png().toFile(join(publicDir, 'apple-touch-icon.png'));
```

같은 스크립트에서 maskable 아이콘은 512×512 전체를 기존 파란 그라데이션으로 채우고, 기존 SVG의 흰색 건물·근무표 도형을 중앙 80% 안전 영역 안에 배치한다. OG SVG는 1200×630으로 만들고 왼쪽에 360×360 브랜드 아이콘, 오른쪽에 `복돌이`와 `사회복지시설 교대근무 관리`를 배치한 뒤 Sharp로 PNG로 렌더링한다. `svgDataUrl`을 OG SVG의 `<image href="...">`에 사용하며, 워터마크나 추가 문구는 넣지 않는다.

- [ ] **Step 3: Node 22로 자산을 생성한다**

Run:

```powershell
& 'C:\Users\jongwon\.fnm\node-versions\v22.22.1\installation\npx.cmd' tsx scripts/generate-icons.ts
```

Expected: 생성 대상별 성공 로그가 출력되고 명령이 exit 0으로 끝난다.

- [ ] **Step 4: 생성된 이미지 크기를 검증한다**

Run:

```powershell
& 'C:\Users\jongwon\.fnm\node-versions\v22.22.1\installation\node.exe' -e "const sharp=require('sharp'); const expected={'public/favicon-32x32.png':[32,32],'public/apple-touch-icon.png':[180,180],'public/icons/icon-180.png':[180,180],'public/icons/icon-192.png':[192,192],'public/icons/icon-512.png':[512,512],'public/icons/icon-maskable-512.png':[512,512],'public/og-image.png':[1200,630]}; Promise.all(Object.entries(expected).map(async ([f,[w,h]])=>{const m=await sharp(f).metadata(); if(m.width!==w||m.height!==h) throw new Error(`${f}: ${m.width}x${m.height}`)})).then(()=>console.log('brand asset dimensions: OK'))"
```

Expected: `brand asset dimensions: OK`

- [ ] **Step 5: 결과 이미지를 육안 검토한다**

`public/icons/icon-maskable-512.png`와 `public/og-image.png`를 열어 마크가 잘리지 않고 한글 문구가 깨지지 않았는지 확인한다. 문제가 있으면 SVG 좌표나 글꼴 크기만 조정하고 Step 3~5를 반복한다.

- [ ] **Step 6: 자산 생성 변경을 커밋한다**

```powershell
git add scripts/generate-icons.ts public/favicon.svg public/favicon-32x32.png public/apple-touch-icon.png public/icons/icon-180.png public/icons/icon-192.png public/icons/icon-512.png public/icons/icon-maskable-512.png public/og-image.png
git commit -m "feat: 복돌이 브랜드 이미지 세트 생성"
```

---

### Task 2: Open Graph·Twitter·PWA 선언 연결

**Files:**
- Modify: `index.html`
- Modify: `public/manifest.json`
- Modify: `vite.config.js`

**Interfaces:**
- Consumes: Task 1에서 생성한 `/favicon.svg`, `/favicon-32x32.png`, `/apple-touch-icon.png`, `/icons/icon-maskable-512.png`, `/og-image.png`
- Produces: 브라우저, SNS 크롤러, PWA 설치 환경이 읽는 표준 메타데이터

- [ ] **Step 1: 현재 메타데이터 누락 검사를 실행한다**

Run:

```powershell
$html = Get-Content -Raw 'index.html'
$required = @('og:image', 'twitter:card', 'rel="canonical"', 'favicon-32x32.png')
$missing = $required | Where-Object { -not $html.Contains($_) }
if ($missing.Count -eq 0) { throw 'Expected missing metadata before implementation' }
$missing
```

Expected: 네 항목 중 하나 이상이 출력된다.

- [ ] **Step 2: `index.html`의 브랜드 메타데이터를 완성한다**

다음 값을 사용한다.

```html
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="icon" href="/favicon-32x32.png" type="image/png" sizes="32x32" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" />
<link rel="canonical" href="https://bockdoli.web.app/" />
<meta name="description" content="사회복지시설 교대근무 스케줄 관리 — AI 패턴 생성, 자동 정산, 실시간 알림" />
<meta property="og:type" content="website" />
<meta property="og:locale" content="ko_KR" />
<meta property="og:site_name" content="복돌이" />
<meta property="og:title" content="복돌이 | 사회복지시설 교대근무 관리" />
<meta property="og:description" content="사회복지시설 교대근무 스케줄 관리 — AI 패턴 생성, 자동 정산, 실시간 알림" />
<meta property="og:url" content="https://bockdoli.web.app/" />
<meta property="og:image" content="https://bockdoli.web.app/og-image.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="복돌이 — 사회복지시설 교대근무 관리" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="복돌이 | 사회복지시설 교대근무 관리" />
<meta name="twitter:description" content="사회복지시설 교대근무 스케줄 관리 — AI 패턴 생성, 자동 정산, 실시간 알림" />
<meta name="twitter:image" content="https://bockdoli.web.app/og-image.png" />
<meta name="twitter:image:alt" content="복돌이 — 사회복지시설 교대근무 관리" />
```

기존 data URL 파비콘, 중복 Apple Touch Icon, 512 아이콘을 재사용하던 startup image 링크는 제거한다. iOS splash 전용 규격이 아닌 정사각형 아이콘을 splash로 선언하지 않는다.

- [ ] **Step 3: PWA 매니페스트와 precache 자산을 갱신한다**

`public/manifest.json`의 maskable 항목을 다음처럼 변경한다.

```json
{
  "src": "/icons/icon-maskable-512.png",
  "sizes": "512x512",
  "type": "image/png",
  "purpose": "maskable"
}
```

`vite.config.js`의 `includeAssets`에는 다음 파일을 포함한다.

```js
includeAssets: [
  'favicon.svg',
  'favicon-32x32.png',
  'apple-touch-icon.png',
  'og-image.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
],
```

- [ ] **Step 4: 선언과 파일 연결을 검증한다**

Run:

```powershell
& 'C:\Users\jongwon\.fnm\node-versions\v22.22.1\installation\node.exe' -e "const fs=require('fs'); const m=JSON.parse(fs.readFileSync('public/manifest.json','utf8')); const paths=[...m.icons.map(x=>x.src),'/favicon.svg','/favicon-32x32.png','/apple-touch-icon.png','/og-image.png']; for(const p of paths){if(!fs.existsSync('public'+p)) throw new Error('Missing '+p)}; const mask=m.icons.find(x=>x.purpose==='maskable'); if(mask?.src!=='/icons/icon-maskable-512.png') throw new Error('maskable icon mismatch'); console.log('manifest assets: OK')"
```

Expected: `manifest assets: OK`

- [ ] **Step 5: Node 22 프로덕션 빌드를 실행한다**

Run:

```powershell
& 'C:\Users\jongwon\.fnm\node-versions\v22.22.1\installation\npm.cmd' run build
```

Expected: Vite 빌드와 번들 크기 검사가 exit 0으로 끝나며 `dist/og-image.png`, `dist/icons/icon-maskable-512.png`, `dist/manifest.json`이 존재한다.

- [ ] **Step 6: 최종 변경 범위를 확인하고 커밋한다**

Run:

```powershell
git diff --check
git status --short
```

기존 사용자 변경인 `functions/src/alimtalk.ts`는 이 작업의 커밋에 포함하지 않는다.

```powershell
git add index.html public/manifest.json vite.config.js
git commit -m "feat: OG 메타데이터와 PWA 아이콘 연결"
```
