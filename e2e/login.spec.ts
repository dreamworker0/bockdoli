import { test, expect } from '@playwright/test';

test.describe('랜딩 페이지', () => {
    test('랜딩 페이지가 렌더링된다', async ({ page }) => {
        await page.goto('/');
        // 랜딩 페이지가 표시될 때까지 대기
        await expect(page.locator('body')).toBeVisible();
    });

    test('앱 제목이 표시된다', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByRole('heading', { name: '복돌이' })).toBeVisible({ timeout: 10000 });
    });

    test('기관 신청 버튼이 존재한다', async ({ page }) => {
        await page.goto('/');
        const applyBtn = page.getByRole('button', { name: '기관 신청하기' });
        await expect(applyBtn).toBeVisible({ timeout: 10000 });
    });

    test('로그인 버튼이 존재한다', async ({ page }) => {
        await page.goto('/');
        const loginBtn = page.getByRole('button', { name: '로그인' });
        await expect(loginBtn).toBeVisible({ timeout: 10000 });
    });
});

test.describe('로그인 페이지', () => {
    test('로그인 페이지가 렌더링된다', async ({ page }) => {
        await page.goto('/login');
        await expect(page.locator('body')).toBeVisible();
    });

    test('Google 로그인 버튼이 존재한다', async ({ page }) => {
        await page.goto('/login');
        const loginButton = page.getByRole('button', { name: 'Google로 로그인' });
        await expect(loginButton).toBeVisible({ timeout: 10000 });
    });

    test('앱 제목이 표시된다', async ({ page }) => {
        await page.goto('/login');
        const title = page.getByRole('heading', { name: '복돌이' });
        await expect(title).toBeVisible({ timeout: 10000 });
    });
});
