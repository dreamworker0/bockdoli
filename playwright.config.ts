import { defineConfig } from '@playwright/test';

// CI는 E2E_PORT로 빈 포트를 받는다 — 5173 고정이면 이미 떠 있는 다른 dev 서버를 재사용하거나 충돌한다.
const port = Number(process.env.E2E_PORT) || 5173;
const isCI = !!process.env.CI;

export default defineConfig({
    testDir: './e2e',
    timeout: 30000,
    retries: 1,
    use: {
        baseURL: `http://localhost:${port}`,
        headless: true,
        screenshot: 'only-on-failure',
    },
    webServer: {
        command: `npm run dev -- --port ${port} --strictPort`,
        port,
        // CI에서는 이미 떠 있는 서버(다른 브랜치·다른 리포일 수 있음)를 절대 재사용하지 않는다.
        reuseExistingServer: !isCI,
    },
});
