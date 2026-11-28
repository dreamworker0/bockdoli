import { test, expect } from '@playwright/test';

test.describe('접근성 기본 검증', () => {
    test('랜딩 페이지에 h1 태그가 정확히 1개 존재한다', async ({ page }) => {
        await page.goto('/');
        const h1 = page.locator('h1');
        await expect(h1).toHaveCount(1);
    });

    test('모든 이미지에 alt 속성이 있다', async ({ page }) => {
        await page.goto('/');
        await page.waitForTimeout(2000);
        const images = page.locator('img');
        const count = await images.count();
        for (let i = 0; i < count; i++) {
            const alt = await images.nth(i).getAttribute('alt');
            // alt 속성이 존재해야 함 (빈 문자열은 데코레이션 이미지로 허용)
            expect(alt).not.toBeNull();
        }
    });

    test('버튼에 접근 가능한 텍스트가 있다', async ({ page }) => {
        await page.goto('/');
        await page.waitForTimeout(2000);
        const buttons = page.locator('button:visible');
        const count = await buttons.count();
        expect(count).toBeGreaterThan(0);
        for (let i = 0; i < count; i++) {
            const btn = buttons.nth(i);
            const text = await btn.textContent();
            const ariaLabel = await btn.getAttribute('aria-label');
            const title = await btn.getAttribute('title');
            // 텍스트, aria-label, title 중 최소 하나는 있어야 함
            const hasLabel = (text && text.trim().length > 0) || ariaLabel || title;
            expect(hasLabel).toBeTruthy();
        }
    });

    // 화면 낭독기가 읽는 "접근 가능한 이름"을 실제로 검사한다.
    // id·name·placeholder는 이름이 아니다(placeholder는 입력하면 사라지고 낭독도 보장되지 않는다).
    // 인정: <label for> 또는 감싸는 <label>(input.labels), aria-label, aria-labelledby가 가리키는 텍스트.
    test('입력 필드(체크박스 포함)에 접근 가능한 이름이 있다', async ({ page }) => {
        await page.goto('/apply');
        await page.waitForTimeout(2000);
        const controls = page.locator('input:visible, select:visible, textarea:visible');
        const count = await controls.count();
        expect(count).toBeGreaterThan(0);

        const unnamed: string[] = [];
        for (let i = 0; i < count; i++) {
            const result = await controls.nth(i).evaluate((el) => {
                const field = el as HTMLInputElement;
                if (field.type === 'hidden') return null;
                const fromLabels = Array.from(field.labels ?? []).some((l) => (l.textContent ?? '').trim().length > 0);
                const fromAriaLabel = (field.getAttribute('aria-label') ?? '').trim().length > 0;
                const fromLabelledBy = (field.getAttribute('aria-labelledby') ?? '')
                    .split(/\s+/)
                    .filter(Boolean)
                    .some((id) => (document.getElementById(id)?.textContent ?? '').trim().length > 0);
                if (fromLabels || fromAriaLabel || fromLabelledBy) return null;
                return field.outerHTML.slice(0, 160);
            });
            if (result) unnamed.push(result);
        }
        // 실패 시 어떤 요소인지 바로 보이도록 목록으로 비교
        expect(unnamed).toEqual([]);
    });
});
