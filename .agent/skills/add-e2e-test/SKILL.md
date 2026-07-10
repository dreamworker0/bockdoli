---
name: add-e2e-test
description: Playwright E2E 테스트를 추가하는 패턴 가이드
---

# E2E 테스트 추가 스킬

## 테스트 환경

- **프레임워크**: Playwright
- **설정 파일**: `playwright.config.js`
- **베이스 URL**: `http://localhost:5173` (Vite 개발 서버)
- **브라우저**: Chromium (기본)

## 디렉터리 구조

```
e2e/
├── login.spec.js            ← 로그인 플로우
├── navigation.spec.js       ← 페이지 네비게이션
├── org-application.spec.js  ← 기관 신청 플로우
├── terms-privacy.spec.js    ← 약관/개인정보 페이지
├── accessibility.spec.js    ← 접근성 검사
├── performance.spec.js      ← 성능 검사
└── responsive.spec.js       ← 반응형 검사
```

## 테스트 추가 절차

### 1. 기본 페이지 테스트

```javascript
// e2e/my-feature.spec.js
const { test, expect } = require('@playwright/test');

test.describe('기능 이름', () => {
    test('페이지가 올바르게 로드된다', async ({ page }) => {
        await page.goto('/target-path');
        await expect(page.locator('h1')).toContainText('페이지 제목');
    });

    test('주요 요소가 표시된다', async ({ page }) => {
        await page.goto('/target-path');
        await expect(page.locator('[data-testid="main-content"]')).toBeVisible();
    });
});
```

### 2. 폼 입력 테스트

```javascript
test('폼 제출이 동작한다', async ({ page }) => {
    await page.goto('/form-page');

    await page.fill('input[name="name"]', '테스트');
    await page.fill('input[name="email"]', 'test@test.com');
    await page.click('button[type="submit"]');

    // 성공 메시지 확인
    await expect(page.locator('.toast')).toContainText('저장되었습니다');
});
```

### 3. 네비게이션 테스트

```javascript
test('링크 클릭 시 올바른 페이지로 이동한다', async ({ page }) => {
    await page.goto('/');
    await page.click('a[href="/settings"]');
    await expect(page).toHaveURL(/.*settings/);
});
```

### 4. 반응형 테스트

```javascript
test('모바일에서 레이아웃이 올바르다', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');
    // 모바일 전용 요소 확인
    await expect(page.locator('.mobile-nav')).toBeVisible();
});
```

## 인증이 필요한 테스트

> ⚠️ 현재 E2E 테스트는 **비인증 페이지**만 대상으로 한다.
> 인증이 필요한 페이지 테스트는 Firebase Auth 에뮬레이터 설정이 필요하며, 현재 미지원.

비인증 페이지 범위:
- 로그인 페이지 (`/login`)
- 기관 신청 페이지 (`/apply`)
- 약관/개인정보 페이지 (`/terms`, `/privacy`)
- 공유 링크 페이지 (`/shared/:id`)

## 실행

```bash
# 사전 조건: 개발 서버가 실행 중이어야 함
npm run dev

# E2E 테스트 실행 (다른 터미널)
npm run test:e2e

# 특정 파일만 실행
npx playwright test e2e/my-feature.spec.js

# UI 모드로 디버깅
npx playwright test --ui
```

## 주의사항

1. **개발 서버 필수**: E2E 테스트 전 `npm run dev`가 실행 중이어야 한다
2. **JavaScript 사용**: E2E 테스트는 `.js` 파일로 작성 (Playwright 설정 기준)
3. **한글 설명**: `test.describe`/`test` 설명은 한글로 작성
4. **선택자**: `data-testid` 속성을 우선 사용, 없으면 CSS 선택자
5. **타임아웃**: 기본 30초, 느린 작업은 `test.setTimeout(60000)` 사용
6. **비인증 페이지만**: 인증이 필요한 페이지는 현재 E2E 대상에서 제외
