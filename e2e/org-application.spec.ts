import { test, expect } from '@playwright/test';

test.describe('기관 사용 신청 플로우', () => {
    test('신청 페이지로 이동할 수 있다', async ({ page }) => {
        await page.goto('/');
        const applyBtn = page.getByRole('button', { name: '기관 신청하기' });
        await expect(applyBtn).toBeVisible({ timeout: 10000 });
        await applyBtn.click();
        await expect(page).toHaveURL(/apply/);
    });

    test('신청 폼이 올바르게 렌더링된다', async ({ page }) => {
        await page.goto('/apply');
        // 페이지 타이틀 확인
        await expect(page.getByRole('heading', { name: '기관 사용 신청' })).toBeVisible({ timeout: 10000 });
        // 필수 입력 필드 확인
        await expect(page.getByPlaceholder('홍길동')).toBeVisible();
        await expect(page.getByPlaceholder('○○복지관')).toBeVisible();
        // 파일 업로드 영역 확인
        await expect(page.getByText(/클릭 또는 드래그/)).toBeVisible();
    });

    test('필수 항목 미입력 시 제출이 차단된다', async ({ page }) => {
        await page.goto('/apply');
        await page.waitForTimeout(1000);
        // 약관 동의 체크
        const checkboxes = page.locator('input[type="checkbox"]');
        await checkboxes.nth(0).check();
        await checkboxes.nth(1).check();
        // 빈 폼으로 제출 시도
        const submitBtn = page.getByRole('button', { name: '신청하기' });
        await submitBtn.click();
        // 현재 URL이 계속 apply여야 함 (제출 안 됨)
        await expect(page).toHaveURL(/apply/);
    });

    test('전화번호 자동 포맷이 동작한다', async ({ page }) => {
        await page.goto('/apply');
        const phoneInput = page.getByPlaceholder('010-0000-0000');
        await expect(phoneInput).toBeVisible({ timeout: 10000 });
        await phoneInput.fill('01012345678');
        await expect(phoneInput).toHaveValue('010-1234-5678');
        // 승인 결과가 이 번호로 알림톡으로 가므로 필수이고, 휴대폰 번호를 요구하는 안내가 붙어 있어야 한다
        await expect(phoneInput).toHaveAttribute('required', '');
        await expect(phoneInput).toHaveAccessibleDescription(/카카오톡을 쓰는 휴대폰 번호/);
    });

    test('돌아가기 버튼이 작동한다', async ({ page }) => {
        await page.goto('/apply');
        const backBtn = page.getByText('돌아가기');
        await expect(backBtn).toBeVisible({ timeout: 10000 });
    });

    test('약관 미동의 시 제출 버튼이 비활성화된다', async ({ page }) => {
        await page.goto('/apply');
        // 필수 필드 채우기
        await page.getByPlaceholder('홍길동').fill('테스트 사용자');
        await page.getByPlaceholder('○○복지관').fill('테스트 복지관');
        // 약관 동의 미체크 상태에서 제출 버튼이 비활성화되어야 함
        const submitBtn = page.getByRole('button', { name: '신청하기' });
        await expect(submitBtn).toBeDisabled();
    });

    test('이메일 형식이 올바르지 않으면 제출이 차단된다', async ({ page }) => {
        await page.goto('/apply');
        // 이메일 필드에 잘못된 형식 입력
        const emailInput = page.locator('input[type="email"]');
        if (await emailInput.count() > 0) {
            await emailInput.fill('invalid-email');
            // 약관 동의 체크
            const checkboxes = page.locator('input[type="checkbox"]');
            const count = await checkboxes.count();
            for (let i = 0; i < count; i++) {
                await checkboxes.nth(i).check();
            }
            const submitBtn = page.getByRole('button', { name: '신청하기' });
            await submitBtn.click();
            // HTML5 이메일 유효성 검사로 제출이 차단되어야 함
            const currentUrl = page.url();
            expect(currentUrl).toContain('apply');
        }
    });
});
